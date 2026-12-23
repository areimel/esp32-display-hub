#include "StatusView.h"
#if FEATURE_DISPLAY
#include <stdio.h>

#include "Draw.h"
#include "Theme.h"
#include "generated_config.h"

namespace {
using namespace Theme;
using namespace draw;

const char* bleText(BleStatus s) {
  switch (s) {
    case BleStatus::Ready: return "READY";
    case BleStatus::Connecting: return "CONNECTING";
    case BleStatus::Advertising: return "ADVERTISING";
    default: return "OFF";
  }
}

const char* wifiText(const StatusModel& m) {
  switch (m.wifi) {
    case WifiStatus::Connected: return m.ip;
    case WifiStatus::Connecting: return "CONNECTING";
    case WifiStatus::NoCredentials: return "NEEDS SETUP";
    default: return "OFF";
  }
}

// One "NAME  value" row centred on y + 4: small dim name, larger value. Sizes grow
// with the screen height; the value column sits right of the widest name.
void row(M5Canvas& c, int y, const char* name, const char* value, uint16_t color) {
  const int vs = height() >= 200 ? 3 : 2;
  label(c, 14, y + 4 - 4 * (vs - 1), name, DIM, vs - 1, 0);
  label(c, vs == 2 ? 78 : 92, y + 4 - 4 * vs, value, color, vs, 0);
}
}  // namespace

void drawStatus(Display& display, const StatusModel& m) {
  M5Canvas& c = display.canvas();
  const int w = width(), h = height();
  clear(c, BG);
  display.header(AppConfig::PROJECT_NAME, nullptr, m.battery, m.charging);
  hline(c, 8, 18, w - 16, LINE);
  // Three rows spread over the space between the header rule and the footer rule
  // (24 units apart from y = 34 on 240x135).
  const int span = h - 35, pitch = 24 * span / 100, first = 18 + 16 * span / 100;
  row(c, first, "BLE", bleText(m.ble), m.ble == BleStatus::Ready ? ACCENT : INK);
  row(c, first + pitch, "WIFI", wifiText(m), m.wifi == WifiStatus::Connected ? ACCENT : INK);
  if (m.updating) row(c, first + 2 * pitch, "OTA", "UPDATING", ACCENT);
  else row(c, first + 2 * pitch, "LAST", m.lastAction[0] ? m.lastAction : "--", INK);
  hline(c, 8, h - 17, w - 16, LINE);
  label(c, 8, h - 11, BOARD_LABEL, DIM, 1, 0);
  labelRight(c, w - 8, h - 11, FIRMWARE_VERSION, DIM, 1, 0);
  display.push();
}
#endif  // FEATURE_DISPLAY
