#pragma once
#include <M5GFX.h>
#include <stdint.h>

namespace display {
// A physical (or simulated) panel. The display code draws on an M5Canvas of the
// panel's size and hands it back through show(); nothing else about the panel
// leaks into lib/display. Not gated by FEATURE_DISPLAY: boards implement it.
struct Screen {
  int16_t width, height;
  bool round, mono;
  virtual void show(M5Canvas& canvas) = 0;  // copy the canvas to the panel (may block ~1 s on e-ink)
  virtual void setBrightness(uint8_t) {}
  // Full-width rows straight to a colour panel, no canvas: `pixels` is width * rows big-endian
  // RGB565. Done when it returns. False where the driver cannot (mono panels use the canvas).
  virtual bool writeRows(int16_t /*y*/, int16_t /*rows*/, const uint8_t* /*pixels*/) { return false; }
};
}  // namespace display
