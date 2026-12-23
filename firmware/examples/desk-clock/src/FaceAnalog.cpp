// Round dial with hour ticks, hour/minute hands and an accent second hand.
#include <math.h>
#include <stdio.h>
#include <string.h>

// Pure headers first: Arduino.h defines bit()/bitSet() macros that clash with them.
#include "ClockMath.h"
#include "Draw.h"
#include "FaceKit.h"

namespace {
using namespace Theme;

struct Dial { int cx, cy, r; };

// Point at `len` units from the centre, `deg` clockwise from 12 o'clock.
void polar(const Dial& d, float deg, float len, int& x, int& y) {
  const float a = deg * 0.0174532925f;
  x = d.cx + (int)lroundf(sinf(a) * len);
  y = d.cy - (int)lroundf(cosf(a) * len);
}

void hand(M5Canvas& c, const Dial& d, float deg, float len, int width, uint16_t color) {
  int x, y;
  polar(d, deg, len, x, y);
  draw::thickLine(c, d.cx, d.cy, x, y, width, color);
}

// Right of the dial on a wide screen: time, seconds, date and weather, or why there is no time yet.
void sidePanel(M5Canvas& c, const Model& m, int left, int h) {
  const int cx = (left + draw::width() - 8) / 2, room = draw::width() - 8 - left;
  if (!m.timeValid) {
    const char* text = facekit::syncText(m);
    char first[12];  // "SYNCING TIME" and "NO WIFI" are two words: one per line keeps them large
    const char* space = strchr(text, ' ');
    snprintf(first, sizeof first, "%.*s", (int)(space - text), text);
    draw::labelCenter(c, cx, h / 2 - 20, first, ACCENT, 2, 1);
    draw::labelCenter(c, cx, h / 2 + 4, space + 1, ACCENT, 2, 1);
    return;
  }
  char time[12], line[24], date[16], temp[8];
  clockmath::formatHM(time, sizeof time, m.local.tm_hour, m.local.tm_min, m.use24);
  facekit::secondsLine(line, sizeof line, m);
  clockmath::formatDate(date, sizeof date, m.local.tm_wday, m.local.tm_mday, m.local.tm_mon);
  const int ts = draw::fitSize("00:00", room, 5, 1);
  const bool hasWx = m.wx.now.valid;
  const int text = 8 * (ts + 2 + 2) + (hasWx ? 8 * 2 + 12 : 0);
  const int gap = (h - text) / (hasWx ? 5 : 4);
  int y = gap;
  draw::labelCenter(c, cx, y, time, INK, ts, 1);
  y += 8 * ts + gap;
  draw::labelCenter(c, cx, y, line, ACCENT, 2, 1);
  y += 16 + gap;
  draw::labelCenter(c, cx, y, date, INK, 2, 1);
  y += 16 + gap;
  if (!hasWx) return;
  snprintf(temp, sizeof temp, "%d%c", (int)lroundf(m.wx.now.temp), m.wx.metric ? 'C' : 'F');
  draw::labelCenter(c, cx, y, temp, DIM, 2, 1);
  const char* sky = weather::labelFor(m.wx.now.code);
  draw::labelCenter(c, cx, y + 20, sky, DIM, 1, 1);
}

void drawAnalog(Display& display, const Model& m) {
  M5Canvas& c = facekit::begin(display);
  const int w = draw::width(), h = draw::height();
  const bool room = h >= 200;  // a date line fits under the dial
  const bool wide = facekit::wide();
  const int side = room ? h - 22 : h;
  const Dial d{wide ? side / 2 + 4 : w / 2, side / 2, (w < side ? w : side) / 2 - 4};

  draw::circle(c, d.cx, d.cy, d.r, LINE);
  for (int i = 0; i < 12; ++i) {
    const bool major = i % 3 == 0;
    int x0, y0, x1, y1;
    polar(d, i * 30.0f, d.r - (major ? d.r / 5 : d.r / 10), x0, y0);
    polar(d, i * 30.0f, d.r - 2, x1, y1);
    if (major) draw::thickLine(c, x0, y0, x1, y1, 3, INK);
    else draw::line(c, x0, y0, x1, y1, DIM);
  }
  if (m.timeValid) {
    const clockmath::HandAngles a =
        clockmath::handAngles(m.local.tm_hour, m.local.tm_min, m.local.tm_sec);
    hand(c, d, a.hour, d.r * 0.5f, 5, INK);
    hand(c, d, a.minute, d.r * 0.78f, 3, INK);
    hand(c, d, a.second, d.r * 0.86f, 1, ACCENT);
  }
  draw::fillCircle(c, d.cx, d.cy, 4, ACCENT);
  if (wide) {
    sidePanel(c, m, d.cx + d.r + 12, h);
  } else if (room || !m.timeValid) {
    char date[16];
    const char* text = date;
    if (m.timeValid) {
      clockmath::formatDate(date, sizeof date, m.local.tm_wday, m.local.tm_mday, m.local.tm_mon);
    } else {
      text = facekit::syncText(m);
    }
    if (room) draw::labelCenter(c, w / 2, h - 18, text, m.timeValid ? INK : ACCENT, 2, 1);
    else draw::labelCenter(c, w / 2, d.cy + d.r / 3, text, ACCENT, 1, 1);
  }
  display.push();
}

void toggle(Model& m) { m.toggle24 = true; }
}  // namespace

extern const Face kFaceAnalog = {"analog", drawAnalog, toggle};
