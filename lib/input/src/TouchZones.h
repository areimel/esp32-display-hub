#pragma once
#include <stdint.h>

// Pure, header-only: map a touch x coordinate onto one of `zones` equal-width
// vertical strips across `width` pixels. Returns the strip index, or -1 when
// zones is 0, width is not positive or x lies outside [0, width).
inline int touchZone(int16_t x, int16_t width, uint8_t zones) {
  if (zones == 0 || width <= 0 || x < 0 || x >= width) return -1;
  return int((int32_t(x) * zones) / width);
}
