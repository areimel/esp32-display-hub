#include "Draw.h"
#if FEATURE_DISPLAY
#include <string.h>

#include "Theme.h"

namespace draw {
namespace {
Layout g = makeLayout(240, 135, false);
bool mono = false;
int ox = 0, oy = 0;  // pixel origin of logical (0,0), centred in the safe rect
int lw = 240, lh = 135;
inline int px(int v) { return v * g.scale; }
}  // namespace

void setup(const Layout& layout, bool isMono) {
  g = layout;
  mono = isMono;
  lw = g.w / g.scale;
  lh = g.h / g.scale;
  ox = g.x + (g.w - lw * g.scale) / 2;
  oy = g.y + (g.h - lh * g.scale) / 2;
}

int width() { return lw; }
int height() { return lh; }

uint16_t paint(uint16_t color) {
  if (!mono) return color;
  return (color == Theme::BG || color == Theme::PANEL) ? 0xFFFF : 0x0000;
}

void clear(M5Canvas& c, uint16_t color) { c.fillScreen(paint(color)); }

void fill(M5Canvas& c, int x, int y, int w, int h, uint16_t color) {
  c.fillRect(ox + px(x), oy + px(y), px(w), px(h), paint(color));
}
void hline(M5Canvas& c, int x, int y, int w, uint16_t color) { fill(c, x, y, w, 1, color); }
void vline(M5Canvas& c, int x, int y, int h, uint16_t color) { fill(c, x, y, 1, h, color); }

void frame(M5Canvas& c, int x, int y, int w, int h, uint16_t color) {
  hline(c, x, y, w, color);
  hline(c, x, y + h - 1, w, color);
  vline(c, x, y, h, color);
  vline(c, x + w - 1, y, h, color);
}

void square(M5Canvas& c, int x, int y, int s, uint16_t color) { fill(c, x, y, s, s, color); }

namespace {
// dx/dy are +1/-1 pointing inward.
void tick(M5Canvas& c, int x, int y, int dx, int dy, uint16_t color) {
  hline(c, dx > 0 ? x : x - 5, y, 6, color);
  vline(c, x, dy > 0 ? y : y - 5, 6, color);
}
}  // namespace

void cornerTicks(M5Canvas& c, int x0, int y0, int x1, int y1, uint16_t color) {
  tick(c, x0, y0, 1, 1, color);
  tick(c, x1, y0, -1, 1, color);
  tick(c, x0, y1, 1, -1, color);
  tick(c, x1, y1, -1, -1, color);
}

void line(M5Canvas& c, int x0, int y0, int x1, int y1, uint16_t color) {
  const int h = g.scale / 2;
  c.drawLine(ox + px(x0) + h, oy + px(y0) + h, ox + px(x1) + h, oy + px(y1) + h, paint(color));
}

void thickLine(M5Canvas& c, int x0, int y0, int x1, int y1, int w, uint16_t color) {
  const float h = g.scale * 0.5f, r = px(w) * 0.5f;
  c.drawWedgeLine(ox + px(x0) + h, oy + px(y0) + h, ox + px(x1) + h, oy + px(y1) + h, r, r,
                  paint(color));
}

void circle(M5Canvas& c, int cx, int cy, int r, uint16_t color) {
  c.drawCircle(ox + px(cx) + g.scale / 2, oy + px(cy) + g.scale / 2, px(r), paint(color));
}

void fillCircle(M5Canvas& c, int cx, int cy, int r, uint16_t color) {
  c.fillCircle(ox + px(cx) + g.scale / 2, oy + px(cy) + g.scale / 2, px(r), paint(color));
}

int textWidth(const char* s, int size, int spacing) {
  int n = int(strlen(s));
  return n ? n * (6 * size + spacing) - spacing : 0;
}

void label(M5Canvas& c, int x, int y, const char* s, uint16_t color, int size, int spacing) {
  c.setFont(&fonts::Font0);
  c.setTextSize(size * g.scale);
  c.setTextColor(paint(color));
  const int py = oy + px(y);
  for (int cx = ox + px(x); *s; ++s, cx += px(6 * size + spacing)) {
    c.setCursor(cx, py);
    c.write(uint8_t(*s));
  }
}

void labelRight(M5Canvas& c, int right, int y, const char* s, uint16_t color, int size,
                int spacing) {
  label(c, right - textWidth(s, size, spacing), y, s, color, size, spacing);
}

void labelCenter(M5Canvas& c, int cx, int y, const char* s, uint16_t color, int size,
                 int spacing) {
  label(c, cx - textWidth(s, size, spacing) / 2, y, s, color, size, spacing);
}

int fitSize(const char* s, int maxWidth, int maxSize, int spacing) {
  int size = maxSize;
  while (size > 1 && textWidth(s, size, spacing) > maxWidth) --size;
  return size;
}

void upper(char* out, size_t cap, const char* in) {
  size_t i = 0;
  for (; in && in[i] && i + 1 < cap; ++i) {
    char ch = in[i];
    out[i] = (ch >= 'a' && ch <= 'z') ? char(ch - 32) : ch;
  }
  out[i] = 0;
}
}  // namespace draw
#endif  // FEATURE_DISPLAY
