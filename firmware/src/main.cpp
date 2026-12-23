// Wiring only: board -> gestures -> Display Hub (or, with `hub` off, a status screen), with
// WiFi provisioned over Improv Serial and optional OTA.
#include <Arduino.h>

#include "Board.h"
#include "Every.h"
#include "Gesture.h"
#include "Log.h"
#include "generated_config.h"
#if FEATURE_WIFI
#include "Net.h"
#endif
#if FEATURE_SD
#include "Storage.h"
#endif
#if FEATURE_DISPLAY
#include "Display.h"
#include "StatusView.h"
#endif
#if FEATURE_HUB
#include "BootHold.h"
#include "HubApp.h"
#endif

namespace {
struct Button {
  Gesture gesture{AppConfig::DEBOUNCE_MS, AppConfig::DOUBLE_CLICK_MS, AppConfig::LONG_PRESS_MS};
} buttons[BOARD_BUTTON_COUNT];
Every batteryTimer(30000);
int battery = -1;
bool charging = false;
#if FEATURE_DISPLAY
Display disp;  // not `display`: that is the namespace of display::Screen
#endif
#if FEATURE_HUB
HubApp hubApp;
#elif FEATURE_DISPLAY
Every redrawTimer(1000);  // idle redraw
StatusModel shown;
char lastAction[12] = "";
#endif

void handle(uint8_t button, GestureEvent event) {
  if (event == GestureEvent::NONE) return;
  static const char* const kNames[] = {"SINGLE", "DOUBLE", "HOLD"};
  LOG_I("button %u: %s", button, kNames[uint8_t(event) - 1]);
#if FEATURE_HUB
  hubApp.button(button, event);
#elif FEATURE_DISPLAY
  snprintf(lastAction, sizeof lastAction, "%c %s", 'A' + button, kNames[uint8_t(event) - 1]);
#endif
}

void readBattery() {
  battery = board::batteryPercent();
  charging = board::charging();
  if (battery >= 0) LOG_I("battery %d%% charging=%d", battery, charging);
#if FEATURE_HUB
  hubApp.setBattery(battery, charging);
#endif
}

#if FEATURE_DISPLAY && !FEATURE_HUB
StatusModel model(bool updating = false) {
  StatusModel m;
  m.updating = updating;
#if FEATURE_WIFI
  m.wifi = toStatus(net::wifiState());
  snprintf(m.ip, sizeof m.ip, "%s", net::ipAddress());
#endif
  m.battery = battery;
  m.charging = charging;
  memcpy(m.lastAction, lastAction, sizeof m.lastAction);
  return m;
}

void refreshScreen(uint32_t now) {
  static bool drawn = false;
  disp.tick(now);  // sends a rate-limited e-ink frame once its interval has passed
  const StatusModel next = model();
  const bool idle = !disp.mono() && redrawTimer.due(now);  // e-ink redraws only on change
  if (drawn && next == shown && !idle) return;
  drawn = true;
  drawStatus(disp, shown = next);
}
#endif

#if FEATURE_OTA
bool otaStarted = false;  // set by the start hook; still set after updateOta() only if the transfer failed
// Runs inside updateOta() as a transfer begins; the loop does not run until it fails or restarts.
void onOtaStart() {
  otaStarted = true;
#if FEATURE_HUB
  hubApp.pause();
#elif FEATURE_DISPLAY
  drawStatus(disp, shown = model(true));
  disp.pushNow();  // the transfer blocks loop(), so a rate-limited e-ink frame would never show
#endif
}
#endif

void resetGestures(uint32_t now) {
  for (uint8_t i = 0; i < BOARD_BUTTON_COUNT; ++i) {
    buttons[i].gesture.setAssigned(true, true);
    buttons[i].gesture.reset(board::isPressed(i), now);
  }
}

#if FEATURE_HUB
// Holding the buttons while the display starts forgets the pairing. Only a paired display waits
// for it, so an unpaired one boots without the grace period.
void offerUnpair() {
  if (!hubApp.paired()) return;
  constexpr uint32_t kHoldMs = BOARD_HOLD_BUTTONS == 1 ? 5000 : 3000;  // as Display draws it
  holdAllButtonsAtBoot(
      kHoldMs, [](uint32_t left) { disp.holdProgress("PAIRING", left, left == 0); },
      [] { hubApp.forgetPairing(); });
}
#endif
}  // namespace

void setup() {
  Serial.begin(115200);  // never wait for a USB serial host
  board::begin(AppConfig::DISPLAY_BRIGHTNESS);
  LOG_I("%s %s on %s (%u buttons)", AppConfig::PROJECT_NAME, FIRMWARE_VERSION, BOARD_LABEL, board::buttonCount());
#if FEATURE_SD
  if (storage::begin()) LOG_I("SD card: %llu MB", storage::totalBytes() / (1024 * 1024));
#endif
#if FEATURE_DISPLAY
  disp.begin(board::screen(), AppConfig::DISPLAY_BRIGHTNESS);
  disp.splash(AppConfig::PROJECT_NAME, FIRMWARE_VERSION);
#endif
#if FEATURE_HUB
  hubApp.begin(disp);
  offerUnpair();
#endif
#if FEATURE_WIFI
  net::beginWifi(AppConfig::WIFI_HOSTNAME, AppConfig::DEV_WIFI_SSID, AppConfig::DEV_WIFI_PASSWORD);
  net::beginImprov(AppConfig::PROJECT_NAME, FIRMWARE_VERSION, ESP.getChipModel(), AppConfig::PROJECT_NAME);
#endif
#if FEATURE_OTA
  net::beginOta(AppConfig::WIFI_HOSTNAME, AppConfig::OTA_PASSWORD, onOtaStart);
#endif
#if FEATURE_HUB
  hubApp.start();  // after OTA, which starts mDNS itself
#endif
  board::update();
  resetGestures(millis());
  batteryTimer.due(millis());  // first reading happens here, the next one 30 s later
  readBattery();
}

void loop() {
#if FEATURE_OTA
  net::updateOta();  // a transfer runs inline; success restarts, so returning after a start means it failed
  if (otaStarted) {
    otaStarted = false;
    board::update();
    resetGestures(millis());  // input during the transfer is discarded, never replayed
#if FEATURE_HUB
    hubApp.resume();
#endif
  }
#endif
  board::update();
  const uint32_t now = millis();
#if FEATURE_WIFI
  net::updateWifi(now);
  net::updateImprov();
#endif
  for (uint8_t i = 0; i < BOARD_BUTTON_COUNT; ++i) {
    handle(i, buttons[i].gesture.update(board::isPressed(i), now));
  }
  if (batteryTimer.due(now)) readBattery();
#if FEATURE_HUB
  hubApp.update(now);  // waits up to 1 ms for a message
#else
#if FEATURE_DISPLAY
  refreshScreen(now);
#endif
  delay(1);
#endif
}
