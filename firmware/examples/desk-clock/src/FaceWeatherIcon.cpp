// Vector weather icons built from circles and lines, for the weather face.
#include <math.h>

#include "Draw.h"
#include "FaceKit.h"

namespace {
using namespace Theme;
using weather::Icon;

void sun(M5Canvas& c, int cx, int cy, int r, int u) {
  draw::fillCircle(c, cx, cy, r, ACCENT);
  for (int i = 0; i < 8; ++i) {
    const float a = i * 0.785398f;
    const float s = sinf(a), k = cosf(a);
    const float in = r + u * 0.6f, out = r + u * 1.6f;
    draw::thickLine(c, cx + (int)lroundf(s * in), cy - (int)lroundf(k * in),
                    cx + (int)lroundf(s * out), cy - (int)lroundf(k * out), u > 3 ? 2 : 1, ACCENT);
  }
}

// About 8u wide and 6u tall, centred on (cx, cy).
void cloud(M5Canvas& c, int cx, int cy, int u, uint16_t color) {
  draw::fillCircle(c, cx - 2 * u, cy, 2 * u, color);
  draw::fillCircle(c, cx, cy - u, 3 * u, color);
  draw::fillCircle(c, cx + 2 * u, cy, 2 * u, color);
  draw::fill(c, cx - 2 * u, cy, 4 * u + 1, 2 * u + 1, color);
}

void drops(M5Canvas& c, int cx, int y, int u, int n, int len) {
  const int step = 8 * u / (n + 1);
  for (int i = 1; i <= n; ++i) {
    const int x = cx - 4 * u + i * step;
    draw::thickLine(c, x + u / 2, y, x - u / 2, y + len, u > 3 ? 2 : 1, ACCENT);
  }
}
}  // namespace

namespace facekit {
void weatherIcon(M5Canvas& c, Icon icon, int cx, int cy, int size) {
  const int u = size / 10 > 0 ? size / 10 : 1;
  switch (icon) {
    case Icon::Clear:
      sun(c, cx, cy, 2 * u + u / 2, u);
      break;
    case Icon::PartlyCloudy:
      sun(c, cx - 2 * u, cy - 2 * u, 2 * u, u);
      cloud(c, cx + u, cy + u, u, INK);
      break;
    case Icon::Cloudy:
      cloud(c, cx, cy, u, DIM);
      break;
    case Icon::Fog:
      for (int i = 0; i < 4; ++i) {
        const int y = cy + (i - 2) * 2 * u + u, half = (i % 2 ? 3 : 4) * u;
        draw::thickLine(c, cx - half, y, cx + half, y, u > 3 ? 3 : 2, DIM);
      }
      break;
    case Icon::Drizzle:
      cloud(c, cx, cy - 2 * u, u, DIM);
      drops(c, cx, cy + 2 * u, u, 3, u);
      break;
    case Icon::Rain:
    case Icon::Showers:
      cloud(c, cx, cy - 2 * u, u, DIM);
      drops(c, cx, cy + 2 * u, u, icon == Icon::Rain ? 3 : 4, 2 * u);
      break;
    case Icon::Snow:
      cloud(c, cx, cy - 2 * u, u, DIM);
      for (int i = 0; i < 3; ++i) {
        draw::fillCircle(c, cx - 3 * u + i * 3 * u, cy + 3 * u, u > 3 ? u / 2 : 1, INK);
      }
      draw::fillCircle(c, cx - u - u / 2, cy + 5 * u - u / 2, u > 3 ? u / 2 : 1, INK);
      draw::fillCircle(c, cx + u + u / 2, cy + 5 * u - u / 2, u > 3 ? u / 2 : 1, INK);
      break;
    case Icon::Thunder: {
      cloud(c, cx, cy - 2 * u, u, DIM);
      const int w = u > 3 ? 2 : 1;
      draw::thickLine(c, cx + u, cy + u, cx - u, cy + 3 * u, w, ACCENT);
      draw::thickLine(c, cx - u, cy + 3 * u, cx + u, cy + 3 * u, w, ACCENT);
      draw::thickLine(c, cx + u, cy + 3 * u, cx - u, cy + 5 * u, w, ACCENT);
      break;
    }
    default: {
      const int s = size / 8 > 1 ? size / 8 : 1;
      draw::labelCenter(c, cx, cy - 4 * s, "?", DIM, s, 0);
      break;
    }
  }
}
}  // namespace facekit
