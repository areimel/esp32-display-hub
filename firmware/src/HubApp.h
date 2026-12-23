#pragma once
#if FEATURE_HUB
#include <stdint.h>

#include "Display.h"
#include "Gesture.h"
#include "HubServer.h"
#include "HubView.h"
#include "Session.h"
#include "Settings.h"

// Joins the protocol session to this board: sockets, NVS, the panel and the screens. Every
// method runs on the Arduino loop task, which is therefore the only one that touches the panel.
class HubApp : public hub::Port, public hub::Sink {
 public:
  void begin(Display& display);  // loads the pairing; no network yet
  void start();                  // listens and announces; call after WiFi is initialised
  void update(uint32_t now);     // handles messages (waiting up to 1 ms) and draws
  void button(uint8_t index, GestureEvent event);
  void setBattery(int percent, bool charging) { battery_ = percent, charging_ = charging; }
  bool paired() const { return session_.paired(); }
  void forgetPairing() { session_.forget(); }
  void pause();  // OTA: drop the app and show the updating screen
  void resume();

  // hub::Port
  void send(hub::Link link, const char* text) override { hub::server::send(link, text); }
  void close(hub::Link link) override { hub::server::close(link); }
  void random(uint8_t* out, size_t n) override;
  void saveToken(const char* token) override;
  void appChanged(hub::Link app) override;
  hub::Drawn strip(const hub::Strip& strip) override;
  void brightness(uint8_t value) override;
  void identify() override;
  hub::Status status() override;

  // hub::Sink
  void opened(hub::Link link) override;
  void closed(hub::Link link) override { session_.closed(link); }
  void text(hub::Link link, const char* data, size_t len) override;
  void binary(hub::Link link, const uint8_t* data, size_t len) override;

 private:
  HubModel model(uint32_t now);
  void refresh(uint32_t now);

  Display* display_ = nullptr;
  Settings settings_{"hub"};
  hub::Session session_;
  char id_[13] = "";
  HubModel drawn_;
  int battery_ = -1;
  bool charging_ = false;
  bool picture_ = false;  // the panel shows the app's picture, which stays when the app goes
  bool paused_ = false, firstFrame_ = false, owesShown_ = false;
  uint16_t owedSeq_ = 0;
  uint32_t identifyUntil_ = 0;  // 0: not identifying
  uint32_t restoreBy_ = 0;      // identify covered the picture: the app sends it again by then
  bool canvasMissing_ = false;  // logged once
};
#endif  // FEATURE_HUB
