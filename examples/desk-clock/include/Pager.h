#pragma once
#include <stdint.h>

// Screen index paging with wrap. n == 0 always yields 0.
inline uint8_t pageNext(uint8_t i, uint8_t n) {
  if (n == 0) return 0;
  return (uint8_t)((i + 1) % n);
}

inline uint8_t pagePrev(uint8_t i, uint8_t n) {
  if (n == 0) return 0;
  return (uint8_t)((i % n + n - 1) % n);
}
