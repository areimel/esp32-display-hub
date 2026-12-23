// Desk clock: faces paged with one or two buttons (or the touch pad), NTP time, weather and system info.
// Wiring only: board -> gesture -> face -> display. Logic lives in include/ and the face files.
#include <Arduino.h>
#include <WiFi.h>

#include "Board.h"
#include "Controls.h"
#include "Display.h"
#include "Draw.h"
#include "Every.h"
#include "Face.h"
#include "Gesture.h"
#include "Log.h"
#include "Model.h"
#include "Pager.h"
#include "Settings.h"
#include "SystemInfo.h"
#include "Theme.h"
#include "TimeSync.h"
#include "Weather.h"
#include "generated_config.h"
#if FEATURE_WIFI
#include "Net.h"
#endif

namespace {
constexpr uint8_t kBrightness[] = {16, 48, 96, 160, 255};
constexpr uint8_t kBrightnessCount = sizeof kBrightness / sizeof kBrightness[0];

Display disp;  // not `display`: that is the namespace of display::Screen
Settings settings("deskclock");
constexpr uint8_t kButtons = controls::used(BOARD_BUTTON_COUNT);
Gesture gestures[controls::kMaxButtons] = {
    {AppConfig::DEBOUNCE_MS, AppConfig::DOUBLE_CLICK_MS, AppConfig::LONG_PRESS_MS},
    {AppConfig::DEBOUNCE_MS, AppConfig::DOUBLE_CLICK_MS, AppConfig::LONG_PRESS_MS}};
Model model;
Every infoTimer(1000);
uint8_t face = 0;
uint8_t brightness = AppConfig::DISPLAY_BRIGHTNESS;
bool dirty = true;
int lastSecond = -1;

void applyBrightness() {
  board::screen().setBrightness(brightness);
  model.sys.brightness = brightness;
}

void nextBrightness() {
  uint8_t i = 0;
  while (i < kBrightnessCount && kBrightness[i] <= brightness) ++i;  // first step above the current level
  brightness = kBrightness[i % kBrightnessCount];
  applyBrightness();
  settings.putU8("bright", brightness);
}

void setFace(uint8_t next) {
  if (next == face) return;
  face = next;
  settings.putU8("face", face);
  LOG_I("face: %s", kFaces[face].name);
}

void consumeRequests() {
  if (model.toggle24) {
    model.toggle24 = false;
    model.use24 = !model.use24;
    settings.putU8("use24", model.use24);
  }
  if (model.refreshWeather) {
    model.refreshWeather = false;
    weather::requestRefresh();
  }
  if (model.cycleBrightness) {
    model.cycleBrightness = false;
    nextBrightness();
  }
}

void handle(controls::Command command) {
  switch (command) {
    case controls::Command::Next: setFace(pageNext(face, kFaceCount)); break;
    case controls::Command::Previous: setFace(pagePrev(face, kFaceCount)); break;
    case controls::Command::Action:
      if (kFaces[face].action) kFaces[face].action(model);
      consumeRequests();
      break;
    default: return;
  }
  dirty = true;
}

void updateButtons(uint32_t now) {
  for (uint8_t i = 0; i < kButtons; ++i) {
    handle(controls::poll(gestures, kButtons, i, board::isPressed(i), now));
  }
}

#if FEATURE_WIFI
void fillNetwork(uint32_t now) {
  switch (net::wifiState()) {
    case WifiState::NoCredentials: model.wifi = Wifi::NoCredentials; break;
    case WifiState::Connecting: model.wifi = Wifi::Connecting; break;
    default: model.wifi = Wifi::Connected; break;
  }
  snprintf(model.ip, sizeof model.ip, "%s", net::ipAddress());
  static Every wifiTimer(2000);
  if (model.wifi == Wifi::Connected && wifiTimer.due(now)) {
    snprintf(model.ssid, sizeof model.ssid, "%s", WiFi.SSID().c_str());
    model.rssi = WiFi.RSSI();
  } else if (model.wifi != Wifi::Connected) {
    model.ssid[0] = 0;
  }
}
#endif

#if FEATURE_OTA
void onOtaStart() {
  M5Canvas& c = disp.canvas();
  draw::clear(c, Theme::BG);
  draw::labelCenter(c, draw::width() / 2, draw::height() / 2 - 8, "UPDATING", Theme::ACCENT, 2);
  disp.push();
  disp.pushNow();  // the transfer blocks loop()
}
#endif
}  // namespace

void setup() {
  Serial.begin(115200);  // never wait for a USB serial host
  board::begin(AppConfig::DISPLAY_BRIGHTNESS);
  LOG_I("%s %s on %s", AppConfig::PROJECT_NAME, FIRMWARE_VERSION, BOARD_LABEL);
  disp.begin(board::screen(), AppConfig::DISPLAY_BRIGHTNESS);
  disp.splash(AppConfig::PROJECT_NAME, FIRMWARE_VERSION);

  face = settings.getU8("face", 0);
  if (face >= kFaceCount) face = 0;
  model.use24 = settings.getU8("use24", AppConfig::CLOCK_24H ? 1 : 0) != 0;
  brightness = settings.getU8("bright", AppConfig::DISPLAY_BRIGHTNESS);
  if (brightness == 0) brightness = AppConfig::DISPLAY_BRIGHTNESS;
  applyBrightness();
  LOG_I("face: %s", kFaces[face].name);

  timesync::begin(AppConfig::CLOCK_TZ, AppConfig::CLOCK_NTP);
  weather::begin();
#if FEATURE_WIFI
  net::beginWifi(AppConfig::WIFI_HOSTNAME, AppConfig::DEV_WIFI_SSID, AppConfig::DEV_WIFI_PASSWORD);
  net::beginImprov(AppConfig::PROJECT_NAME, FIRMWARE_VERSION, ESP.getChipModel(), AppConfig::PROJECT_NAME);
#endif
#if FEATURE_OTA
  net::beginOta(AppConfig::WIFI_HOSTNAME, AppConfig::OTA_PASSWORD, onOtaStart);
#endif
  board::update();
  for (uint8_t i = 0; i < kButtons; ++i) {
    gestures[i].setAssigned(controls::wantsDouble(kButtons), true);
    gestures[i].reset(board::isPressed(i), millis());
  }
}

void loop() {
#if FEATURE_OTA
  net::updateOta();  // a transfer runs inline; reaching the next line after one means it failed
#endif
  board::update();
  const uint32_t now = millis();
#if FEATURE_WIFI
  net::updateWifi(now);
  net::updateImprov();
  fillNetwork(now);
#endif
  timesync::update(model.wifi == Wifi::Connected);

  updateButtons(now);

  model.timeValid = timesync::now(model.local);
  const int second = model.timeValid ? model.local.tm_sec : int(now / 1000 % 60);  // tick anyway before the first sync
  if (second != lastSecond) {
    lastSecond = second;
    dirty = true;
  }
  weather::snapshot(model.wx);
  if (infoTimer.due(now)) systemInfo(model.sys);
  model.sys.brightness = brightness;

  // The weather fetch borrows the frame buffer's RAM; the panel holds the last frame meanwhile.
  if (weather::wantsMemory() && !disp.suspended()) {
    disp.suspend();
    weather::memoryFreed();
  } else if (!weather::wantsMemory() && disp.suspended() && disp.resume()) {
    dirty = true;
  }
  disp.tick(now);
  if (dirty && !disp.suspended()) {
    dirty = false;
    kFaces[face].draw(disp, model);
  }
  delay(1);
}
