#pragma once
#if FEATURE_HUB
#include <stddef.h>
#include <stdint.h>

#include "Pairing.h"  // Link

// The WebSocket transport. esp_http_server runs in its own task; that task only moves bytes.
// Everything it receives is queued and handled by whoever calls poll(), so the protocol, NVS and
// the panel are all used by that one task (the Arduino loop). No lock is needed around them.
//
// Receiving uses one buffer, allocated once. The httpd task takes it, fills it and queues it;
// poll() hands it back after the sink returns. Meanwhile httpd waits: TCP backpressure is the
// flow control, and nothing is ever allocated per incoming message.
//
// Sending goes through a queue that the httpd task drains, so only that task writes to sockets.
namespace hub {
struct Sink {
  virtual void opened(Link link) = 0;
  virtual void closed(Link link) = 0;
  virtual void text(Link link, const char* data, size_t len) = 0;
  virtual void binary(Link link, const uint8_t* data, size_t len) = 0;
};

namespace server {
bool begin(uint16_t port, size_t maxMessage);
// Handles what has arrived, waiting up to `waitMs` for the first event.
void poll(Sink& sink, uint32_t waitMs);
void send(Link link, const char* text);
void close(Link link);
// The authenticated link: only its binary messages are read into the buffer.
void setApp(Link link);
// Announces _displayhub._tcp. `startResponder` is false when OTA has already started mDNS.
void advertise(uint16_t port, const char* id, const char* hostname, bool startResponder);
}  // namespace server
}  // namespace hub
#endif  // FEATURE_HUB
