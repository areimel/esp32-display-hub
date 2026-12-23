#pragma once
#include <stdint.h>

namespace adc {
constexpr int kNoButton = -1;

// Decode one raw ADC reading from a resistor-ladder button pin.
// `upper` holds one inclusive upper bound per button, strictly descending:
// button i is reported when upper[i+1] < raw <= upper[i]; the last button owns
// everything from 0 up to upper[n-1]. A reading above upper[0] (idle pull-up
// level) is no button. Returns an index in [0, n) or kNoButton; never anything else.
inline int decodeLadder(uint16_t raw, const uint16_t* upper, uint8_t n) {
  if (!upper || n == 0 || raw > upper[0]) return kNoButton;
  for (uint8_t i = 1; i < n; ++i) {
    if (raw > upper[i]) return i - 1;
  }
  return n - 1;
}
}  // namespace adc
