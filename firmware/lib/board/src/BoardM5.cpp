#include "Board.h"
#if BOARD_DRIVER_M5
#include <M5Unified.h>
#include "Log.h"
#if BOARD_TOUCH_ZONES > 0
#include "TouchZones.h"
#endif

namespace {
// M5GFX autodetect probes the power chip over I2C. On the Stick-S3 it was observed to miss
// it on some resets, reporting another ESP32-S3-PICO board with the wrong display, button and
// power mapping. A restart re-runs the probe; the counter survives it in RTC memory and
// bounds the retries so a genuinely different board still boots, with a warning.
constexpr uint32_t kRetryMagic = 0xB0A2D000;
constexpr uint32_t kMaxDetectRetries = 3;
RTC_NOINIT_ATTR uint32_t detectRetries;

void checkDetectedBoard() {
  const bool counting = (detectRetries & 0xFFFFFF00) == kRetryMagic;
  const uint32_t tries = counting ? (detectRetries & 0xFF) : 0;
  if (M5.getBoard() == m5::board_t::BOARD_M5_BOARD) {
    if (tries) LOG_I(BOARD_LABEL " detected after %u restart(s)", unsigned(tries));
    detectRetries = 0;
    return;
  }
  LOG_W("expected " BOARD_LABEL ", detected M5 board id %d", int(M5.getBoard()));
  if (tries >= kMaxDetectRetries) {
    detectRetries = 0;
    return;
  }
  detectRetries = kRetryMagic | (tries + 1);
  ESP.restart();
}
}  // namespace

namespace board {
void begin(uint8_t brightness) {
  auto cfg = M5.config();
  cfg.internal_spk = false;
  cfg.internal_mic = false;
  cfg.internal_imu = false;
  cfg.internal_rtc = false;
  cfg.output_power = false;
  M5.begin(cfg);
#if BOARD_HAS_DISPLAY
  M5.Display.setRotation(BOARD_ROTATION);
  M5.Display.setBrightness(brightness);
#else
  (void)brightness;
#endif
  // Callers own debounce; M5Unified only supplies the current button state.
  M5.BtnA.setDebounceThresh(0);
  M5.BtnB.setDebounceThresh(0);
  checkDetectedBoard();
}

void update() { M5.update(); }
uint8_t buttonCount() { return BOARD_BUTTON_COUNT; }

#if BOARD_HAS_TOUCH
TouchPoint touch() {
  if (M5.Touch.getCount() == 0) return {false, 0, 0};
  const auto d = M5.Touch.getDetail(0);
  return {true, int16_t(d.x), int16_t(d.y)};
}
#endif

bool isPressed(uint8_t i) {
  if (i == 0) return M5.BtnA.isPressed();
  if (i == 1 && BOARD_PHYSICAL_BUTTONS > 1) return M5.BtnB.isPressed();
#if BOARD_TOUCH_ZONES > 0
  if (i >= BOARD_PHYSICAL_BUTTONS && i < BOARD_BUTTON_COUNT) {
    const TouchPoint t = touch();
    return t.down && touchZone(t.x, int16_t(M5.Display.width()), BOARD_TOUCH_ZONES) == i - BOARD_PHYSICAL_BUTTONS;
  }
#endif
  return false;
}

int batteryPercent() {
  const int level = M5.Power.getBatteryLevel();
  return level > 100 ? 100 : level;
}

bool charging() { return M5.Power.isCharging() == m5::Power_Class::is_charging; }
void setStatusLed(bool) {}  // M5 boards have no status LED exposed through this layer

#if BOARD_HAS_DISPLAY
display::Screen& screen() {
  static struct M5Screen : display::Screen {
    void show(M5Canvas& canvas) override { canvas.pushSprite(&M5.Display, 0, 0); }
    void setBrightness(uint8_t b) override { M5.Display.setBrightness(b); }
    bool writeRows(int16_t y, int16_t rows, const uint8_t* pixels) override {
      // swap565_t is RGB565 high byte first, the order on the wire.
      M5.Display.pushImage(0, y, width, rows, reinterpret_cast<const lgfx::swap565_t*>(pixels));
      M5.Display.waitDMA();  // the caller reuses the buffer
      return true;
    }
  } s;
  s.width = int16_t(M5.Display.width());  // after setRotation in begin()
  s.height = int16_t(M5.Display.height());
  s.round = BOARD_DISPLAY_ROUND;
  s.mono = BOARD_DISPLAY_MONO;
  return s;
}
#endif
}  // namespace board
#endif  // BOARD_DRIVER_M5
