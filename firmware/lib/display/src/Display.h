#pragma once
#if FEATURE_DISPLAY
#include <M5GFX.h>
#include <stdint.h>

#include "Layout.h"
#include "Screen.h"

// Shared screen chrome for any panel size. Drawing only: an app composes its own
// screens on canvas() and calls push() to show them. Colors come from Theme.h;
// positions come from layout() through the logical-unit helpers in Draw.h.
//
// Canvas depth: 1-bit on mono screens; otherwise 16-bit, kept in PSRAM when the
// board has it. Without PSRAM a canvas over kMaxInternal16Bytes drops to 8-bit
// (RGB332) so it fits internal RAM next to WiFi (320x240: 76.8 KB, not 153.6).
// The 240x135 panel always stays 16-bit (64.8 KB).
class Display {
 public:
  // Allocates the canvas for `screen`, clears and shows it. Rotation is the board's
  // business (board::begin), so this is safe to call after it.
  void begin(display::Screen& screen, uint8_t brightness);
  M5Canvas& canvas() { return canvas_; }
  const Layout& layout() const { return layout_; }
  bool mono() const { return screen_ && screen_->mono; }

  // Copy the canvas to the panel. On a mono (e-ink) screen a refresh blocks ~1 s,
  // so at most one push per kMonoPushMs goes out; the newest canvas is kept and
  // sent by tick().
  void push();
  // Call from loop(): sends the pending mono frame once the interval has elapsed.
  // No-op on colour screens.
  void tick(uint32_t now);
  void pushNow() { if (pending_) flush(); }  // send a pending mono frame now, ignoring the rate limit

  // A picture drawn elsewhere (see Display Hub): rows go straight to a colour panel, freeing the
  // canvas first, or into the 1-bit canvas of a mono one, which push() then shows. False if
  // nothing could be written.
  bool writeRows(int16_t y, int16_t rows, const uint8_t* pixels);
  bool pending() const { return pending_; }  // a mono frame is still waiting for its refresh

  // Free the canvas so a large one-off allocation fits (a TLS handshake on a board without
  // PSRAM); the panel keeps showing the last frame. Nothing may draw until resume() returns
  // true, which re-creates the canvas at the same size and depth and clears it.
  void suspend();
  bool resume();
  bool suspended() const { return suspended_; }

  // Title bar: marker, title, optional status left of the battery readout
  // (battery -1 shows "--"). Draws only; does not clear or push.
  void header(const char* title, const char* status, int battery, bool charging);
  // ~700 ms and blocking on colour; a single frame (no animation) on mono.
  void splash(const char* name, const char* version);
  // Boot-hold reset screen. `action` is shown large (truncated to 11 characters). Mono
  // shows a static prompt (no countdown) and refreshes only when the state changes.
  void holdProgress(const char* action, uint32_t remainingMs, bool done);
  void fatal(const char* msg);  // red (black on mono) halt screen; pushes immediately

  static constexpr uint32_t kMonoPushMs = 2000;
  static constexpr uint32_t kMaxInternal16Bytes = 72 * 1024;

 private:
  void flush();  // show now, whatever the rate limit
  void clearAll();
  display::Screen* screen_ = nullptr;
  Layout layout_ = makeLayout(240, 135, false);
  M5Canvas canvas_;
  uint32_t lastShown_ = 0;
  bool shownOnce_ = false, pending_ = false, suspended_ = false;
  int16_t suspendedW_ = 0, suspendedH_ = 0;
  uint8_t canvasDepth_ = 16;  // as begin() chose it; one resume() may have to settle for less
  uint8_t holdState_ = 0;  // mono: 0 none, 1 prompt, 2 done
};
#endif  // FEATURE_DISPLAY
