// Weather: icon, big temperature, label, H/L, humidity, wind and data age.
#include <math.h>
#include <stdio.h>

#include "Draw.h"
#include "FaceKit.h"

namespace {
using namespace Theme;

void centered(Display& display, const char* a, const char* b) {
  M5Canvas& c = facekit::begin(display);
  display.header("WEATHER", nullptr, -1, false);
  const int y = draw::height() / 2 - 14;
  facekit::centerFit(c, y, a, INK, 2);
  if (b) facekit::centerFit(c, y + 20, b, DIM, 2);
  display.push();
}

void ageText(char* out, size_t cap, uint32_t sec) {
  if (sec < 60) snprintf(out, cap, "UPDATED JUST NOW");
  else if (sec < 3600) snprintf(out, cap, "UPDATED %u MIN AGO", (unsigned)(sec / 60));
  else snprintf(out, cap, "UPDATED %u H AGO", (unsigned)(sec / 3600));
}

struct Readings {
  char temp[16], hl[20], hum[12], wind[20];
};

Readings readings(const WeatherView& wx) {
  const weather::Now& n = wx.now;
  Readings r;
  snprintf(r.temp, sizeof r.temp, "%d%c", (int)lroundf(n.temp), wx.metric ? 'C' : 'F');
  snprintf(r.hl, sizeof r.hl, "H%d L%d", (int)lroundf(n.tempMax), (int)lroundf(n.tempMin));
  snprintf(r.hum, sizeof r.hum, "HUM %d%%", n.humidity);
  snprintf(r.wind, sizeof r.wind, "WIND %d %s", (int)lroundf(n.wind), wx.metric ? "KM/H" : "MPH");
  return r;
}

// Rule, STALE after a failed fetch, and the age of the reading.
void footer(M5Canvas& c, const WeatherView& wx) {
  const int w = draw::width(), fy = draw::height() - 11;
  char age[24];
  ageText(age, sizeof age, wx.ageSec);
  draw::hline(c, 8, fy - 5, w - 16, LINE);
  if (wx.failed) draw::label(c, 8, fy, "STALE", ALERT, 1, 1);
  draw::labelRight(c, w - 8, fy, age, DIM, 1, 1);
}

// Two columns: icon over humidity on the left; temperature, label, H/L and wind on the right.
void wideBody(M5Canvas& c, const weather::Now& n, const Readings& r) {
  const int w = draw::width(), x = w * 2 / 5, mid = x / 2;
  const int ts = draw::fitSize(r.temp, w - 8 - x, 7, 1);
  const int top = 16, bottom = draw::height() - 16;  // under the header, above the footer rule
  const int row = 7 * 2;                             // visible height of size-2 text
  const int gap = (bottom - top - 7 * ts - 3 * row) / 5;
  const int tempY = top + gap, labelY = tempY + 7 * ts + gap;
  const int hlY = labelY + row + gap, lastY = hlY + row + gap;
  facekit::weatherIcon(c, weather::iconFor(n.code), mid, (tempY + hlY + row) / 2, x * 3 / 4);
  draw::label(c, x, tempY, r.temp, INK, ts, 1);
  draw::label(c, x, labelY, weather::labelFor(n.code), ACCENT, 2, 1);
  draw::label(c, x, hlY, r.hl, INK, 2, 1);
  draw::labelCenter(c, mid, lastY, r.hum, INK, 2, 1);
  draw::label(c, x, lastY, r.wind, INK, 2, 1);
}

void drawWeather(Display& display, const Model& m) {
  const WeatherView& wx = m.wx;
  if (!wx.enabled) return centered(display, "WEATHER OFF", nullptr);
  if (!wx.hasLocation) return centered(display, "SET LOCATION", "IN secrets.yaml");
  if (!wx.now.valid) {
    return centered(display, m.wifi == Wifi::Connected ? "FETCHING..." : "WAITING FOR WIFI", nullptr);
  }
  M5Canvas& c = facekit::begin(display);
  const int w = draw::width(), h = draw::height();
  const weather::Now& n = wx.now;
  const bool tall = h >= 200;
  display.header("WEATHER", wx.fetching ? "UPDATING" : nullptr, -1, false);
  const Readings r = readings(wx);
  if (facekit::wide()) {
    wideBody(c, n, r);
    footer(c, wx);
    display.push();
    return;
  }

  const int top = h * 9 / 20, topY = 20;
  const int iconSize = top - 4;
  facekit::weatherIcon(c, weather::iconFor(n.code), w / 4, topY + top / 2, iconSize);
  const int ts = draw::fitSize(r.temp, w / 2 - 8, top / 8 < 6 ? top / 8 : 6, 1);
  draw::labelCenter(c, w * 3 / 4, topY + (top - 8 * ts) / 2, r.temp, INK, ts, 1);

  int y = topY + top + 6;
  y += facekit::centerFit(c, y, weather::labelFor(n.code), ACCENT, tall ? 2 : 1) + (tall ? 8 : 5);

  const int rs = tall ? 2 : 1, pitch = 8 * rs + (tall ? 8 : 4);
  draw::label(c, 8, y, r.hl, INK, rs, 1);
  draw::labelRight(c, w - 8, y, r.hum, INK, rs, 1);
  draw::label(c, 8, y + pitch, r.wind, INK, rs, 1);

  footer(c, wx);
  display.push();
}

void refresh(Model& m) { m.refreshWeather = true; }
}  // namespace

extern const Face kFaceWeather = {"weather", drawWeather, refresh};
