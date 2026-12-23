#pragma once
#include <stdint.h>

// Where the status screens may draw on a panel, and how big one logical unit is.
// Pure: no Arduino or graphics includes, so it is host-tested (test/test_layout).
//   scale: 1 below 480 px wide, 2 for 480..799, 3 from 800 (one logical unit = scale px).
//   rect:  the whole panel, or for a round panel the square inscribed in the circle
//          (side floor(D / sqrt 2), D = the shorter side), centred.
struct Layout {
  int16_t x, y, w, h;
  uint8_t scale;
};

inline Layout makeLayout(int16_t width, int16_t height, bool round) {
  const uint8_t scale = width < 480 ? 1 : width < 800 ? 2 : 3;
  if (!round) return Layout{0, 0, width, height, scale};
  const int32_t d = width < height ? width : height;
  int32_t side = 0;  // floor(sqrt(d*d/2)) in integers
  while ((side + 1) * (side + 1) * 2 <= d * d) ++side;
  return Layout{int16_t((width - side) / 2), int16_t((height - side) / 2), int16_t(side),
                int16_t(side), scale};
}
