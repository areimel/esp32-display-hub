#include "Display.h"
#if FEATURE_DISPLAY
#include <Arduino.h>
#include <stdio.h>
#include <string.h>
#include "Log.h"
#include "Draw.h"
#include "Theme.h"

namespace {
using namespace Theme;
using namespace draw;
#ifndef BOARD_HOLD_BUTTONS
#define BOARD_HOLD_BUTTONS 2
#endif
constexpr bool kChord = BOARD_HOLD_BUTTONS != 1;       // two-button hold, or button 0 alone
constexpr uint32_t kHoldMs = kChord ? 3000 : 5000;     // hold before the reset runs
constexpr const char* kKeep = kChord ? "KEEP A+B HELD" : "KEEP HOLDING";
constexpr const char* kDone = kChord ? "DONE. RELEASE A+B." : "DONE. RELEASE.";
constexpr int kSplashSteps = 5;

// Battery body, nub, fill and readout, right-aligned at `right`.
// Returns the left edge of the readout cluster so callers can place text beside it.
int drawBattery(M5Canvas& c, int right, int y, int pct, bool charging) {
  int x = right - 18;  // body 16x7 plus 2px nub, right aligned
  frame(c, x, y, 16, 7, DIM);
  fill(c, x + 16, y + 2, 2, 3, DIM);
  if (pct >= 0) {
    int w = (pct * 12 + 50) / 100;
    if (pct > 0 && w < 1) w = 1;
    fill(c, x + 2, y + 2, w, 3, charging ? ACCENT : (pct <= 15 ? ALERT : INK));
  }
  char buf[8];
  if (pct < 0) snprintf(buf, sizeof buf, "--");
  else snprintf(buf, sizeof buf, "%d%%", pct);
  labelRight(c, x - 4, y, buf, pct < 0 ? DIM : INK, 1, 0);
  int left = x - 4 - textWidth(buf, 1, 0);
  if (charging) {
    int chgRight = x - 10 - textWidth(buf, 1, 0);
    labelRight(c, chgRight, y, "CHG", ACCENT, 1, 1);
    left = chgRight - textWidth("CHG", 1, 1);
  }
  return left;
}

bool tall() { return height() >= 200; }  // room for larger type
}  // namespace

// ---- Display --------------------------------------------------------------
void Display::begin(display::Screen& screen, uint8_t brightness) {
  screen_ = &screen;
  layout_ = makeLayout(screen.width, screen.height, screen.round);
  draw::setup(layout_, screen.mono);
  screen.setBrightness(brightness);
  const size_t pixels = size_t(screen.width) * screen.height;
  bool ok;
  if (screen.mono) {
    canvas_.setColorDepth(1);
    ok = canvas_.createSprite(screen.width, screen.height);
    canvas_.setPaletteColor(0, 0, 0, 0);        // index 0 black, 1 white: a set bit is white
    canvas_.setPaletteColor(1, 255, 255, 255);  // on the X4 as well
  } else {
    canvas_.setPsram(true);
    canvas_.setColorDepth(16);
    ok = canvas_.createSprite(screen.width, screen.height);
    if (!ok) {  // no PSRAM: internal RAM, 8-bit when 16-bit would not leave room
      canvas_.setPsram(false);
      canvas_.setColorDepth(pixels * 2 <= kMaxInternal16Bytes ? 16 : 8);
      ok = canvas_.createSprite(screen.width, screen.height);
    }
  }
  canvasDepth_ = uint8_t(canvas_.getColorDepth() & 0xFF);
  if (!ok) LOG_E("display: cannot allocate %dx%d canvas", screen.width, screen.height);
  clearAll();
  flush();
}

void Display::clearAll() { draw::clear(canvas_, BG); }

void Display::suspend() {
  if (suspended_) return;
  suspendedW_ = int16_t(canvas_.width());
  suspendedH_ = int16_t(canvas_.height());
  canvas_.deleteSprite();  // keeps the PSRAM choice for resume()
  suspended_ = true;
  pending_ = false;
}

bool Display::resume() {
  if (!suspended_) return true;
  canvas_.setColorDepth(canvasDepth_);
  if (!canvas_.createSprite(suspendedW_, suspendedH_)) {
    // A fragmented heap may still hold the half-size 8-bit canvas; otherwise try again later.
    if (canvasDepth_ != 16) return false;
    canvas_.setColorDepth(8);
    if (!canvas_.createSprite(suspendedW_, suspendedH_)) return false;
  }
  suspended_ = false;
  clearAll();
  return true;
}

bool Display::writeRows(int16_t y, int16_t rows, const uint8_t* pixels) {
  if (!screen_) return false;
  if (!mono()) {
    suspend();
    return screen_->writeRows(y, rows, pixels);
  }
  uint8_t* buffer = static_cast<uint8_t*>(canvas_.getBuffer());
  if (!buffer || y < 0 || rows < 0 || y + rows > screen_->height) return false;
  pending_ = false;  // a waiting refresh would show half of this picture
  const size_t stride = (size_t(screen_->width) + 7) / 8;  // MSB first, 1 = white, as on the wire
  memcpy(buffer + size_t(y) * stride, pixels, size_t(rows) * stride);
  return true;
}

void Display::flush() {
  if (suspended_) return;
  screen_->show(canvas_);
  lastShown_ = millis();
  shownOnce_ = true;
  pending_ = false;
}

void Display::push() {
  holdState_ = 0;
  if (!mono() || !shownOnce_ || uint32_t(millis() - lastShown_) >= kMonoPushMs) flush();
  else pending_ = true;
}

void Display::tick(uint32_t now) {
  if (pending_ && mono() && uint32_t(now - lastShown_) >= kMonoPushMs) flush();
}

void Display::header(const char* title, const char* status, int battery, bool charging) {
  char buf[40];
  const int w = width();
  square(canvas_, 8, 5, 6, ACCENT);
  upper(buf, sizeof buf, title);
  label(canvas_, 18, 5, buf, DIM);
  int left = drawBattery(canvas_, w - 8, 4, battery, charging);
  if (status) labelRight(canvas_, left - 8, 5, status, DIM);
}

void Display::splash(const char* name, const char* version) {
  char title[32];
  upper(title, sizeof title, name);
  const int w = width(), h = height();
  const char* ver = version ? version : "";
  const int ts = fitSize(title, w - 48 - textWidth(ver, 1, 1), tall() ? 3 : h >= 150 ? 2 : 1, 2);
  const int rule = 12 + 8 * ts + 6;
  for (int s = mono() ? kSplashSteps : 0; s <= kSplashSteps; ++s) {
    clearAll();
    cornerTicks(canvas_, 2, 2, w - 3, h - 3, ACCENT);
    square(canvas_, 12, 12 + (8 * ts - 8) / 2, 6, ACCENT);
    label(canvas_, 24, 12, title, INK, ts, 2);
    labelRight(canvas_, w - 12, 12, ver, DIM);
    hline(canvas_, 12, rule, w - 24, LINE);
    if (!mono()) {  // a progress bar means nothing on a single e-ink frame
      frame(canvas_, 12, h - 23, w - 24, 8, LINE);
      fill(canvas_, 14, h - 21, (w - 28) * s / kSplashSteps, 4, ACCENT);
    }
    flush();
    if (!mono()) delay(s == kSplashSteps ? 100 : 120);
  }
}

void Display::holdProgress(const char* action, uint32_t remainingMs, bool done) {
  if (mono() && holdState_ == (done ? 2 : 1)) return;  // nothing new to refresh
  char buf[40];
  const int w = width(), h = height();
  clearAll();
  fill(canvas_, 0, 0, w, 15, ACCENT);
  label(canvas_, 8, 4, "WARNING", BG, 1, 2);
  labelRight(canvas_, w - 8, 4, "MAINTENANCE", BG);
  cornerTicks(canvas_, 2, 18, w - 3, h - 3, ACCENT);
  upper(buf, 12, action);
  const int bs = fitSize(buf, w - 28, tall() ? 4 : 3, 1);
  label(canvas_, 14, 26, "RESET", INK, bs, 1);
  label(canvas_, 14, 26 + 8 * bs + 2, buf, INK, bs, 1);
  const int ss = fitSize(kDone, w - 28, tall() ? 2 : 1, 1);
  if (!done) {
    uint32_t left = remainingMs > kHoldMs ? kHoldMs : remainingMs;
    if (mono()) snprintf(buf, sizeof buf, "%s", kKeep);
    else snprintf(buf, sizeof buf, "%s %lu", kKeep, (unsigned long)((left + 999) / 1000));
    label(canvas_, 14, h - 35 - 8 * ss, buf, ACCENT, ss);
    if (!mono()) {
      frame(canvas_, 14, h - 29, w - 28, 8, LINE);
      fill(canvas_, 16, h - 27, int((w - 32) * (kHoldMs - left) / kHoldMs), 4, ACCENT);
    }
  } else {
    label(canvas_, 14, h - 13 - 8 * ss, kDone, ACCENT, ss);
  }
  flush();
  holdState_ = done ? 2 : 1;
}

void Display::fatal(const char* msg) {
  const int w = width(), h = height();
  clearAll();
  fill(canvas_, 0, 0, w, 15, ALERT);
  const uint16_t onBanner = mono() ? BG : INK;  // mono banners are black: ink would vanish
  label(canvas_, 8, 4, "FAULT", onBanner, 1, 2);
  labelRight(canvas_, w - 8, 4, "HALTED", onBanner);
  cornerTicks(canvas_, 2, 18, w - 3, h - 3, ALERT);
  const int ss = tall() ? 2 : 1, pitch = 8 * ss + 6;
  const int cols = (w - 24) / (6 * ss) < 62 ? (w - 24) / (6 * ss) : 62;  // 36 on 240x135
  const int lines = (h - 45) / pitch;                                      // 6 on 240x135
  char buf[64];
  const char* s = msg ? msg : "";
  for (int line = 0; line < lines && *s; ++line) {
    int n = 0;
    while (*s && n < cols) buf[n++] = *s++;
    buf[n] = 0;
    label(canvas_, 14, 30 + line * pitch, buf, INK, ss, 0);
  }
  flush();
}
#endif  // FEATURE_DISPLAY
