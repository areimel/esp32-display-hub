#include "HubApp.h"
#if FEATURE_HUB
#include <Arduino.h>
#include <WiFi.h>
#include <esp_mac.h>
#include <esp_random.h>

#include "Board.h"
#include "Log.h"
#include "Net.h"
#include "generated_config.h"

namespace {
constexpr size_t kMaxStrip = 8192;  // one buffer, allocated once; fits the boards without PSRAM
constexpr uint32_t kIdentifyMs = 2500;
constexpr uint32_t kRestoreMs = 10000;
constexpr char kTokenKey[] = "token";

void logHeap(const char* when) {
  LOG_I("heap %s: %u free, largest block %u", when, unsigned(ESP.getFreeHeap()),
        unsigned(ESP.getMaxAllocHeap()));
}
}  // namespace

void HubApp::begin(Display& display) {
  display_ = &display;
  uint8_t mac[6] = {};
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  hub::toHex(mac, sizeof mac, id_);
  char token[hub::kTokenChars + 1];
  settings_.getString(kTokenKey, token, sizeof token);
  const display::Screen& screen = board::screen();
  const hub::Panel panel{uint16_t(screen.width), uint16_t(screen.height), screen.round, screen.mono};
  session_.begin(*this, {id_, BOARD_LABEL, FIRMWARE_VERSION, panel, uint8_t(BOARD_BUTTON_COUNT), false,
                         kMaxStrip, nullptr}, token);
}

void HubApp::start() {
  WiFi.setSleep(false);  // modem sleep adds hundreds of ms to each frame and drops mDNS queries
  if (!hub::server::begin(AppConfig::HUB_PORT, kMaxStrip)) return;
  hub::server::advertise(AppConfig::HUB_PORT, id_, AppConfig::WIFI_HOSTNAME, !FEATURE_OTA);
  LOG_I("hub: id %s, port %u, %s", id_, unsigned(AppConfig::HUB_PORT),
        session_.paired() ? "paired" : "not paired");
  logHeap("at boot");
}

// With WiFi on, esp_fill_random draws from the radio's true random source.
void HubApp::random(uint8_t* out, size_t n) { esp_fill_random(out, n); }

void HubApp::saveToken(const char* token) {
  if (!settings_.putString(kTokenKey, token)) LOG_E("hub: could not save the pairing");
  else LOG_I("hub: %s", token[0] ? "paired" : "pairing forgotten");
}

void HubApp::appChanged(hub::Link app) {
  hub::server::setApp(app);
  owesShown_ = false;
  firstFrame_ = app != 0;
  if (app) logHeap("on connect");
}

void HubApp::opened(hub::Link link) { session_.open(link); }
void HubApp::text(hub::Link link, const char* data, size_t len) {
  session_.text(link, data, len, millis());
}
void HubApp::binary(hub::Link link, const uint8_t* data, size_t len) {
  session_.binary(link, data, len, millis());
}

hub::Drawn HubApp::strip(const hub::Strip& s) {
  if (paused_ || !display_->writeRows(int16_t(s.y), int16_t(s.rows), s.pixels))
    return hub::Drawn::Failed;
  picture_ = true;
  identifyUntil_ = restoreBy_ = 0;
  drawn_ = HubModel{};
  if (!s.last) return hub::Drawn::Now;
  if (firstFrame_) logHeap("after the first frame");
  firstFrame_ = false;
  if (!display_->mono()) return hub::Drawn::Now;
  display_->push();  // one refresh per frame; it may have to wait its turn
  owesShown_ = true;
  owedSeq_ = s.seq;
  return hub::Drawn::Later;
}

void HubApp::brightness(uint8_t value) { board::screen().setBrightness(value); }

void HubApp::identify() {
  identifyUntil_ = (millis() + kIdentifyMs) | 1;
  restoreBy_ = (millis() + kIdentifyMs + kRestoreMs) | 1;
}

hub::Status HubApp::status() {
  return {battery_, charging_, WiFi.status() == WL_CONNECTED ? int(WiFi.RSSI()) : 0};
}

void HubApp::button(uint8_t index, GestureEvent event) {
  static const char* const kNames[] = {"single", "double", "long"};
  if (event != GestureEvent::NONE) session_.button(index, kNames[uint8_t(event) - 1]);
}

HubModel HubApp::model(uint32_t now) {
  HubModel m;
  m.battery = battery_;
  m.charging = charging_;
  snprintf(m.id, sizeof m.id, "%s", id_);
  if (identifyUntil_ && int32_t(now - identifyUntil_) >= 0) identifyUntil_ = 0;
  if (const char* code = session_.pairingCode()) {
    m.screen = HubScreen::Pairing;
    snprintf(m.code, sizeof m.code, "%s", code);
  } else if (identifyUntil_) {
    m.screen = HubScreen::Identify;
  } else if (!picture_) {
    const WifiState wifi = net::wifiState();
    m.screen = wifi == WifiState::Connected    ? HubScreen::Waiting
               : wifi == WifiState::Connecting ? HubScreen::Connecting
                                               : HubScreen::Setup;
    snprintf(m.ip, sizeof m.ip, "%s", net::ipAddress());
  }
  return m;
}

void HubApp::refresh(uint32_t now) {
  // Drawing over a mono frame that still waits for its refresh would lose it.
  if (paused_ || owesShown_) return;
  if (restoreBy_ && int32_t(now - restoreBy_) >= 0) {
    restoreBy_ = 0;
    picture_ = false;  // the app went away before sending it again
  }
  const HubModel next = model(now);
  if (next.screen == HubScreen::None) {
    drawn_ = next;  // the app's picture stays
    return;
  }
  if (next == drawn_) return;
  if (!display_->resume()) {  // no memory for the canvas right now; try again next loop
    if (!canvasMissing_) logHeap("too low for a screen");
    canvasMissing_ = true;
    return;
  }
  canvasMissing_ = false;
  drawHub(*display_, drawn_ = next);
  // After identify the app sends the whole picture again; the other screens replace it.
  if (next.screen != HubScreen::Identify) picture_ = false;
}

void HubApp::update(uint32_t now) {
  hub::server::poll(*this, 1);
  now = millis();  // handling may have taken a while (an e-ink refresh)
  session_.tick(now);
  display_->tick(now);
  if (owesShown_ && !display_->pending()) {
    owesShown_ = false;
    session_.shown(owedSeq_);
  }
  refresh(now);
}

void HubApp::pause() {
  paused_ = true;
  owesShown_ = false;
  session_.dropAll();  // the app reconnects and sends a whole frame if the update fails
  if (!display_->resume()) return;
  HubModel m = model(millis());
  m.screen = HubScreen::Updating;
  drawHub(*display_, m);
  display_->pushNow();  // the transfer blocks loop(), so a rate-limited frame would never show
}

void HubApp::resume() {
  paused_ = false;
  picture_ = false;
  drawn_ = HubModel{};
}
#endif  // FEATURE_HUB
