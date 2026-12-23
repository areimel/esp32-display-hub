#include "HubServer.h"
#if FEATURE_HUB && defined(ARDUINO)
#include <Arduino.h>
#include <ESPmDNS.h>
#include <esp_http_server.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/semphr.h>
#include <lwip/sockets.h>

#include <atomic>

#include "HeaderScan.h"
#include "Log.h"
#include "Protocol.h"

namespace hub {
namespace {
constexpr uint8_t kSockets = 4;
constexpr uint32_t kBufferWaitMs = 4000;   // longer than an e-ink refresh
constexpr uint32_t kUpgradeMs = 5000;      // to send the whole upgrade request
constexpr uint32_t kMessageMs = 10000;     // for the app to send one whole message
constexpr uint32_t kStrangerMs = 2000;     // for anyone else: a stall here holds up the app too
constexpr char kAuthDenied[] = "{\"t\":\"denied\",\"reason\":\"auth\"}";
constexpr char kTooBig[] = "{\"t\":\"error\",\"msg\":\"strip: bad size\"}";

enum class Kind : uint8_t { Open, Close, Text, Binary };
struct Event {
  Kind kind;
  Link link;
  uint32_t len;
};
struct Out {
  Link link;
  bool close;
  char text[kMaxReply];
};
// Per socket, touched by the httpd task only.
struct Peer {
  int fd = -1;
  Link link = 0;
  HeaderScan scan;
  bool upgraded = false;
  uint32_t deadline = 0;  // 0: none
};

httpd_handle_t httpd = nullptr;
QueueHandle_t events = nullptr, outbox = nullptr;
SemaphoreHandle_t bufferFree = nullptr;
uint8_t* buffer = nullptr;
size_t bufferSize = 0;
std::atomic<Link> appLink{0};
Peer peers[kSockets];
uint32_t serial = 0;

// A link is a serial number plus the socket, so a reused socket is never mistaken for the old one.
int fdOf(Link link) { return int(link & 0xFF); }

Peer* peerFor(int fd) {
  for (Peer& p : peers)
    if (p.fd == fd) return &p;
  return nullptr;
}

bool post(Kind kind, Link link, uint32_t len = 0, TickType_t wait = pdMS_TO_TICKS(200)) {
  const Event e{kind, link, len};
  return xQueueSend(events, &e, wait) == pdTRUE;
}

int sockError() {
  return errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR ? HTTPD_SOCK_ERR_TIMEOUT
                                                                  : HTTPD_SOCK_ERR_FAIL;
}

int receive(httpd_handle_t, int fd, char* data, size_t len, int flags) {
  Peer* p = peerFor(fd);
  // A peer that trickles bytes would otherwise hold the only server task for ever.
  if (p && p->deadline && int32_t(millis() - p->deadline) >= 0) return HTTPD_SOCK_ERR_FAIL;
  const int n = recv(fd, data, len, flags);
  if (n < 0) return sockError();
  if (p && !p->upgraded && !p->scan.feed(data, size_t(n))) {
    LOG_W("hub: refused an upgrade with an Origin header");
    return HTTPD_SOCK_ERR_FAIL;
  }
  return n;
}

// The server calls no handler at the handshake, so the 101 going out is how a new link is seen.
int transmit(httpd_handle_t, int fd, const char* data, size_t len, int flags) {
  Peer* p = peerFor(fd);
  if (p && !p->upgraded && len >= 12 && memcmp(data, "HTTP/1.1 101", 12) == 0) {
    p->upgraded = true;
    p->deadline = 0;
    if (!post(Kind::Open, p->link)) return HTTPD_SOCK_ERR_FAIL;  // queued before the client can answer
  }
  const int n = send(fd, data, len, flags);
  return n < 0 ? sockError() : n;
}

void forgetSocket(void* context) {
  const Link link = Link(reinterpret_cast<uintptr_t>(context));
  for (Peer& p : peers) {
    if (p.link != link) continue;
    // Never dropped: the session would keep the slot for ever. The loop does not wait for this task.
    if (p.upgraded) post(Kind::Close, link, 0, portMAX_DELAY);
    p = Peer{};
  }
}

esp_err_t openSocket(httpd_handle_t handle, int fd) {
  Peer* p = peerFor(-1);
  if (!p || fd < 0 || fd > 0xFF) return ESP_FAIL;
  *p = Peer{};
  p->fd = fd;
  p->link = (++serial << 8) | uint32_t(fd);
  p->deadline = millis() + kUpgradeMs;
  httpd_sess_set_ctx(handle, fd, reinterpret_cast<void*>(uintptr_t(p->link)), forgetSocket);
  httpd_sess_set_recv_override(handle, fd, receive);
  httpd_sess_set_send_override(handle, fd, transmit);
  return ESP_OK;
}

// A last word from the server's own task before the socket is closed on an unread payload.
esp_err_t refuse(httpd_req_t* req, const char* reply) {
  httpd_ws_frame_t frame{};
  frame.type = HTTPD_WS_TYPE_TEXT;
  frame.payload = reinterpret_cast<uint8_t*>(const_cast<char*>(reply));
  frame.len = strlen(reply);
  httpd_ws_send_frame(req, &frame);
  return ESP_FAIL;
}

// One WebSocket message. Returning ESP_FAIL closes the socket, which is the only way to drop a
// payload that will not be read.
esp_err_t onMessage(httpd_req_t* req) {
  if (req->method == HTTP_GET) return ESP_FAIL;  // a plain request, not an upgrade
  Peer* p = peerFor(httpd_req_to_sockfd(req));
  if (!p) return ESP_FAIL;
  const uint32_t patience = p->link == appLink.load() ? kMessageMs : kStrangerMs;
  p->deadline = (millis() + patience) | 1;
  httpd_ws_frame_t frame{};
  if (httpd_ws_recv_frame(req, &frame, 0) != ESP_OK || !frame.final) return ESP_FAIL;
  const bool binary = frame.type == HTTPD_WS_TYPE_BINARY;
  if (!binary && frame.type != HTTPD_WS_TYPE_TEXT) return ESP_FAIL;
  if (binary && p->link != appLink.load()) return refuse(req, kAuthDenied);
  if (binary && frame.len > bufferSize) return refuse(req, kTooBig);
  if (!binary && frame.len > kMaxText) return ESP_FAIL;
  if (xSemaphoreTake(bufferFree, pdMS_TO_TICKS(kBufferWaitMs)) != pdTRUE) return ESP_FAIL;
  p->deadline = (millis() + patience) | 1;  // waiting for the buffer does not count
  frame.payload = buffer;
  esp_err_t result = frame.len ? httpd_ws_recv_frame(req, &frame, bufferSize) : ESP_OK;
  p->deadline = 0;
  if (result == ESP_OK && !post(binary ? Kind::Binary : Kind::Text, p->link, frame.len)) result = ESP_FAIL;
  if (result != ESP_OK) xSemaphoreGive(bufferFree);
  return result;
}

bool alive(Link link) {
  return httpd_ws_get_fd_info(httpd, fdOf(link)) == HTTPD_WS_CLIENT_WEBSOCKET &&
         Link(reinterpret_cast<uintptr_t>(httpd_sess_get_ctx(httpd, fdOf(link)))) == link;
}

void drain(void*) {
  static Out out;  // httpd task only; too big for its stack to be worth it
  while (xQueueReceive(outbox, &out, 0) == pdTRUE) {
    if (!alive(out.link)) continue;
    httpd_ws_frame_t frame{};
    frame.type = HTTPD_WS_TYPE_TEXT;
    frame.payload = reinterpret_cast<uint8_t*>(out.text);
    frame.len = strlen(out.text);
    // shutdown() rather than a queued close: the server then reads EOF and cleans up itself.
    if (out.close || httpd_ws_send_frame_async(httpd, fdOf(out.link), &frame) != ESP_OK)
      shutdown(fdOf(out.link), SHUT_RDWR);
  }
}

// A lost wake-up is harmless: it is only lost when others are pending, and each drains everything.
void enqueue(Link link, bool close, const char* text) {
  if (!httpd || !link) return;
  Out out{link, close, ""};
  snprintf(out.text, sizeof out.text, "%s", text);
  if (xQueueSend(outbox, &out, pdMS_TO_TICKS(50)) != pdTRUE) {
    LOG_W("hub: outgoing queue full");
    return;
  }
  httpd_queue_work(httpd, drain, nullptr);
}
}  // namespace

namespace server {
bool begin(uint16_t port, size_t maxMessage) {
  bufferSize = maxMessage;
  buffer = static_cast<uint8_t*>(malloc(maxMessage));
  events = xQueueCreate(16, sizeof(Event));
  outbox = xQueueCreate(8, sizeof(Out));
  bufferFree = xSemaphoreCreateBinary();
  if (!buffer || !events || !outbox || !bufferFree) {
    LOG_E("hub: not enough memory for the server");
    return false;
  }
  xSemaphoreGive(bufferFree);
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = port;
  config.stack_size = 5120;
  config.max_open_sockets = kSockets;
  config.lru_purge_enable = true;  // a forgotten or hostile socket never locks the app out
  config.recv_wait_timeout = 3;
  config.send_wait_timeout = 3;
  config.open_fn = openSocket;
  httpd_uri_t uri{};
  uri.uri = "/ws";
  uri.method = HTTP_GET;
  uri.handler = onMessage;
  uri.is_websocket = true;
  if (httpd_start(&httpd, &config) != ESP_OK || httpd_register_uri_handler(httpd, &uri) != ESP_OK) {
    LOG_E("hub: cannot listen on port %u", unsigned(port));
    return false;
  }
  return true;
}

void poll(Sink& sink, uint32_t waitMs) {
  if (!events) return;
  Event e;
  TickType_t wait = pdMS_TO_TICKS(waitMs);
  // Bounded, so a busy peer cannot keep the loop from its buttons.
  for (int i = 0; i < 8 && xQueueReceive(events, &e, wait) == pdTRUE; ++i, wait = 0) {
    switch (e.kind) {
      case Kind::Open: sink.opened(e.link); break;
      case Kind::Close: sink.closed(e.link); break;
      case Kind::Text: sink.text(e.link, reinterpret_cast<const char*>(buffer), e.len); break;
      case Kind::Binary: sink.binary(e.link, buffer, e.len); break;
    }
    if (e.kind == Kind::Text || e.kind == Kind::Binary) xSemaphoreGive(bufferFree);
  }
}

void send(Link link, const char* text) { enqueue(link, false, text); }
void close(Link link) { enqueue(link, true, ""); }
void setApp(Link link) { appLink.store(link); }

void advertise(uint16_t port, const char* id, const char* hostname, bool startResponder) {
  if (startResponder && !MDNS.begin(hostname)) {
    LOG_W("hub: mDNS did not start");
    return;
  }
  char name[32];
  snprintf(name, sizeof name, "Display Hub %s", id);
  MDNS.setInstanceName(name);
  MDNS.addService("displayhub", "tcp", port);
  MDNS.addServiceTxt("displayhub", "tcp", "id", id);
}
}  // namespace server
}  // namespace hub
#endif  // FEATURE_HUB && ARDUINO
