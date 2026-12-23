// Word clock: the wordclock::kGrid letters with the current phrase lit.
// Pure headers first: Arduino.h defines bit()/bitSet() macros that clash with them.
#include "WordClock.h"
#include "Draw.h"
#include "FaceKit.h"

namespace {
using namespace Theme;
namespace wc = wordclock;

void drawWord(Display& display, const Model& m) {
  M5Canvas& c = facekit::begin(display);
  const int w = draw::width(), h = draw::height();
  const int pitchX = (w - 8) / wc::kCols, pitchY = (h - 8) / wc::kRows;
  const int pitch = pitchX < pitchY ? pitchX : pitchY;
  int size = 1;
  while (6 * (size + 1) + 1 <= pitch && 8 * (size + 1) <= pitch) ++size;
  // Wide screens spread the columns; the rows still set the letter size.
  const int stepX = facekit::wide() ? pitchX : pitch;
  const int x0 = (w - stepX * wc::kCols) / 2, y0 = (h - pitch * wc::kRows) / 2;
  const uint32_t lit = m.timeValid ? wc::litWords(m.local.tm_hour, m.local.tm_min) : 0;
  uint32_t hours = 0;
  for (int k = wc::H_ONE; k <= wc::H_TWELVE; ++k) hours |= 1u << k;
  for (int r = 0; r < wc::kRows; ++r) {
    for (int col = 0; col < wc::kCols; ++col) {
      char s[2] = {wc::kGrid[r][col], 0};
      const bool on = wc::letterLit(lit, r, col);
      const uint16_t color = !on ? LINE : wc::letterLit(lit & hours, r, col) ? ACCENT : INK;
      draw::label(c, x0 + col * stepX + (stepX - 6 * size) / 2, y0 + r * pitch + (pitch - 8 * size) / 2,
                  s, color, size, 0);
    }
  }
  display.push();
}

void toggle(Model& m) { m.toggle24 = true; }
}  // namespace

extern const Face kFaceWord = {"word", drawWord, toggle};
