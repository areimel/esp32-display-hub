// Binary-coded decimal clock: six digit columns of dots plus three progress bars.
#include <stdio.h>

// Pure headers first: Arduino.h defines bit()/bitSet() macros that clash with them.
#include "ClockMath.h"
#include "Draw.h"
#include "FaceKit.h"

namespace {
using namespace Theme;

constexpr int kCols = 6;
constexpr uint8_t kBits[kCols] = {2, 4, 3, 4, 3, 4};  // H tens/ones, M tens/ones, S tens/ones

void bar(M5Canvas& c, int y, const char* name, float f, int w) {
  draw::label(c, 8, y - 1, name, DIM);
  draw::frame(c, 20, y, w - 28, 6, LINE);
  const int len = (int)((w - 32) * f);
  if (len > 0) draw::fill(c, 22, y + 2, len, 2, ACCENT);
}

void drawBinary(Display& display, const Model& m) {
  M5Canvas& c = facekit::begin(display);
  const int w = draw::width(), h = draw::height();
  const bool ok = m.timeValid;
  const int hh = ok ? clockmath::displayHour(m.local.tm_hour, m.use24) : 0;
  uint8_t d[kCols] = {};
  if (ok) {
    clockmath::splitDigits(hh, d[0], d[1]);
    clockmath::splitDigits(m.local.tm_min, d[2], d[3]);
    clockmath::splitDigits(m.local.tm_sec, d[4], d[5]);
  }
  const int barPitch = h >= 200 ? 12 : 8;
  const int barsTop = h - 6 - 3 * barPitch;
  const int labelH = 8 * (h >= 200 ? 2 : 1) + 3;
  const int top = 8, areaH = barsTop - top - labelH - 6;
  const int colPitch = (w - 16) / kCols;
  const int pitch = areaH / 4 < colPitch ? areaH / 4 : colPitch;
  const int r = pitch / 2 - 3;
  const int x0 = (w - colPitch * kCols) / 2;
  const int y0 = top + (areaH - pitch * 4) / 2;
  for (int i = 0; i < kCols; ++i) {
    const int cx = x0 + i * colPitch + colPitch / 2;
    for (int b = 0; b < kBits[i]; ++b) {
      const int cy = y0 + (3 - b) * pitch + pitch / 2;
      if (ok && clockmath::bitAt(d[i], b)) draw::fillCircle(c, cx, cy, r, i >= 4 ? ACCENT : INK);
      else draw::circle(c, cx, cy, r, LINE);
    }
    char s[2] = {ok ? char('0' + d[i]) : '-', 0};
    draw::labelCenter(c, cx, y0 + 4 * pitch + 3, s, DIM, h >= 200 ? 2 : 1, 0);
  }
  if (!ok) draw::labelCenter(c, w / 2, barsTop + barPitch, facekit::syncText(m), ACCENT, 1, 1);
  else {
    bar(c, barsTop, "H", clockmath::dayFraction(m.local.tm_hour, m.local.tm_min, m.local.tm_sec), w);
    bar(c, barsTop + barPitch, "M", clockmath::fraction(m.local.tm_min * 60 + m.local.tm_sec, 3600), w);
    bar(c, barsTop + 2 * barPitch, "S", clockmath::fraction(m.local.tm_sec, 60), w);
  }
  display.push();
}

void toggle(Model& m) { m.toggle24 = true; }
}  // namespace

extern const Face kFaceBinary = {"binary", drawBinary, toggle};
