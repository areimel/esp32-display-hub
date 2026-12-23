#pragma once
#if FEATURE_DISPLAY
#include <M5GFX.h>
#include <stddef.h>
#include <stdint.h>

#include "Layout.h"

// Drawing helpers shared by Display and any app that composes its own screens.
// Coordinates and sizes are LOGICAL units inside the layout's safe rect: one unit
// is `scale` pixels, (0,0) is the safe rect's top-left, width()/height() its size
// in units. On the 240x135 panel that is exactly the panel in pixels. Colors are
// Theme.h roles; on a mono screen they collapse to white paper and black ink.
// Letter-spaced Font0 text (6x8 cell per size step); ASCII only.
namespace draw {
void setup(const Layout& layout, bool mono);  // Display::begin calls this
int width();
int height();
uint16_t paint(uint16_t color);  // the color actually drawn for a Theme role

void clear(M5Canvas& c, uint16_t color);  // the whole canvas, margins included
void fill(M5Canvas& c, int x, int y, int w, int h, uint16_t color);
void hline(M5Canvas& c, int x, int y, int w, uint16_t color);
void vline(M5Canvas& c, int x, int y, int h, uint16_t color);
void frame(M5Canvas& c, int x, int y, int w, int h, uint16_t color);  // 1-unit outline
void square(M5Canvas& c, int x, int y, int s, uint16_t color);
// L-shaped crosshair ticks in the four corners of the given rectangle.
void cornerTicks(M5Canvas& c, int x0, int y0, int x1, int y1, uint16_t color);

// Lines and circles in logical units (centres of unit cells, so ends line up with fill()).
void line(M5Canvas& c, int x0, int y0, int x1, int y1, uint16_t color);
void thickLine(M5Canvas& c, int x0, int y0, int x1, int y1, int w, uint16_t color);  // w units wide
void circle(M5Canvas& c, int cx, int cy, int r, uint16_t color);
void fillCircle(M5Canvas& c, int cx, int cy, int r, uint16_t color);

int textWidth(const char* s, int size, int spacing);
void label(M5Canvas& c, int x, int y, const char* s, uint16_t color, int size = 1, int spacing = 1);
void labelRight(M5Canvas& c, int right, int y, const char* s, uint16_t color, int size = 1,
                int spacing = 1);
void labelCenter(M5Canvas& c, int cx, int y, const char* s, uint16_t color, int size = 1,
                 int spacing = 1);
// Largest size in 1..maxSize at which `s` fits `maxWidth` units.
int fitSize(const char* s, int maxWidth, int maxSize, int spacing);
void upper(char* out, size_t cap, const char* in);  // ASCII uppercase copy, always terminated
}  // namespace draw
#endif  // FEATURE_DISPLAY
