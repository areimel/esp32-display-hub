// Big HH:MM, seconds with AM/PM, date and a one-line weather summary.
#include <stdio.h>

// Pure headers first: Arduino.h defines bit()/bitSet() macros that clash with them.
#include "ClockMath.h"
#include "Draw.h"
#include "FaceKit.h"

namespace {
using namespace Theme;

// Time across the whole width, seconds and date at the two edges below it, weather at the bottom.
void drawWide(Display& display, const Model& m) {
  M5Canvas& c = facekit::begin(display);
  const int w = draw::width(), h = draw::height();
  char time[12], line[24], date[16], wx[32];
  clockmath::formatHM(time, sizeof time, m.local.tm_hour, m.local.tm_min, m.use24);
  facekit::secondsLine(line, sizeof line, m);
  clockmath::formatDate(date, sizeof date, m.local.tm_wday, m.local.tm_mday, m.local.tm_mon);

  constexpr int kMargin = 8, kLine = 3, kWeather = 2;
  const int ts = draw::fitSize("00:00", w - 2 * kMargin, h / 2 / 8, 1);
  const bool hasWx = m.wx.now.valid;
  const int text = 8 * (ts + kLine + (hasWx ? kWeather : 0));
  const int gap = (h - text) / (hasWx ? 4 : 3);
  int y = gap;
  draw::labelCenter(c, w / 2, y, time, INK, ts, 1);
  y += 8 * ts + gap;
  draw::label(c, kMargin, y, line, ACCENT, kLine, 1);
  draw::labelRight(c, w - kMargin, y, date, INK, kLine, 1);
  y += 8 * kLine + gap;
  if (hasWx) {
    facekit::weatherLine(wx, sizeof wx, m);
    facekit::centerFit(c, y, wx, DIM, kWeather);
  }
  display.push();
}

void drawDigital(Display& display, const Model& m) {
  if (facekit::wide() && m.timeValid) return drawWide(display, m);
  M5Canvas& c = facekit::begin(display);
  const int w = draw::width(), h = draw::height();
  const bool tall = h >= 200;
  char time[12], line[24], date[16], wx[32];
  const bool ok = m.timeValid;
  if (ok) clockmath::formatHM(time, sizeof time, m.local.tm_hour, m.local.tm_min, m.use24);
  else snprintf(time, sizeof time, "--:--");

  const int ts = draw::fitSize("00:00", w - 16, h * 2 / 5 / 8, 1);
  const int ss = tall ? 3 : 2, ds = tall ? 3 : 2;
  const bool hasWx = ok && m.wx.now.valid;
  if (hasWx) facekit::weatherLine(wx, sizeof wx, m);
  const int gap = h / 16;
  int total = 8 * ts + gap + 8 * ss;  // time + seconds / status line
  if (ok) total += gap + 8 * ds + (hasWx ? gap + 8 : 0);
  int y = (h - total) / 2;

  draw::labelCenter(c, w / 2, y, time, ok ? INK : DIM, ts, 1);
  y += 8 * ts + gap;
  if (!ok) {
    draw::labelCenter(c, w / 2, y, facekit::syncText(m), ACCENT, ss, 1);
  } else {
    facekit::secondsLine(line, sizeof line, m);
    draw::labelCenter(c, w / 2, y, line, ACCENT, ss, 1);
    y += 8 * ss + gap;
    clockmath::formatDate(date, sizeof date, m.local.tm_wday, m.local.tm_mday, m.local.tm_mon);
    draw::labelCenter(c, w / 2, y, date, INK, ds, 1);
    y += 8 * ds + gap;
    if (hasWx) facekit::centerFit(c, y, wx, DIM, tall ? 2 : 1);
  }
  display.push();
}

void toggle(Model& m) { m.toggle24 = true; }
}  // namespace

extern const Face kFaceDigital = {"digital", drawDigital, toggle};
