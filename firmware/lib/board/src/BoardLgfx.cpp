#include "Board.h"
#if BOARD_DRIVER_LGFX
#include <M5GFX.h>
#include <lgfx/v1/panel/Panel_ST7789.hpp>
#include <lgfx/v1/touch/Touch_CSTxxx.hpp>
#include "Panel_ILI9341.h"
#include "TouchPad.h"
#include "TouchZones.h"
#include "Touch_XPT2046.h"

// Everything here comes from BOARD_* macros generated from boards/boards.yaml.
// Values the table marks "unverified" are unverified on hardware.
namespace {
#if BOARD_PANEL_TYPE_ILI9341
using PanelType = Panel_ILI9341;
constexpr uint8_t kDummyReadPixel = 8;
#else
using PanelType = lgfx::Panel_ST7789;
constexpr uint8_t kDummyReadPixel = 16;
#endif

// The panel sits on a table row's `parallel` (8-bit i80, ESP32-S3) or `spi` bus.
#ifdef BOARD_PANEL_PARALLEL_DATA
using BusType = lgfx::Bus_Parallel8;
constexpr int8_t kPanelCs = BOARD_PANEL_PARALLEL_CS;
constexpr int8_t kPanelRst = BOARD_PANEL_PARALLEL_RST;
constexpr bool kReadable = false;  // nothing reads the panel back; reads are untested on this bus

void configureBus(BusType& bus) {
  constexpr int8_t kData[] = BOARD_PANEL_PARALLEL_DATA;
  auto c = bus.config();
  c.freq_write = BOARD_PANEL_PARALLEL_HZ;
  c.pin_wr = BOARD_PANEL_PARALLEL_WR;
  c.pin_rd = BOARD_PANEL_PARALLEL_RD;
  c.pin_rs = BOARD_PANEL_PARALLEL_DC;
  for (uint8_t i = 0; i < sizeof(kData); ++i) c.pin_data[i] = kData[i];
  bus.config(c);
}
#else
using BusType = lgfx::Bus_SPI;
constexpr int8_t kPanelCs = BOARD_PANEL_SPI_CS;
constexpr int8_t kPanelRst = BOARD_PANEL_SPI_RST;
constexpr bool kReadable = BOARD_PANEL_SPI_MISO >= 0;  // panels without MISO wired cannot be read back

void configureBus(BusType& bus) {
  auto c = bus.config();
  // Host 2 or 3 in the table. The XPT2046 is bit-banged, leaving the other host to SD.
  c.spi_host = BOARD_PANEL_SPI_HOST == 3 ? SPI3_HOST : SPI2_HOST;
  c.spi_mode = 0;
  c.freq_write = BOARD_PANEL_SPI_HZ;
  c.freq_read = 16000000;
  c.spi_3wire = false;
  c.use_lock = true;
  c.dma_channel = SPI_DMA_CH_AUTO;
  c.pin_sclk = BOARD_PANEL_SPI_SCK;
  c.pin_mosi = BOARD_PANEL_SPI_MOSI;
  c.pin_miso = BOARD_PANEL_SPI_MISO;
  c.pin_dc = BOARD_PANEL_SPI_DC;
  bus.config(c);
}
#endif

// Optional table keys: offset_x and memory_width where the controller's memory is wider than
// the glass, backlight.offset where a panel is dim at low brightness settings.
#ifndef BOARD_PANEL_OFFSET_X
#define BOARD_PANEL_OFFSET_X 0
#endif
#ifndef BOARD_PANEL_BACKLIGHT_OFFSET
#define BOARD_PANEL_BACKLIGHT_OFFSET 0
#endif
#ifndef BOARD_PANEL_MEMORY_WIDTH
#define BOARD_PANEL_MEMORY_WIDTH BOARD_PANEL_WIDTH
#endif

class Device : public lgfx::LGFX_Device {
  PanelType panel_;
  BusType bus_;
  lgfx::Light_PWM light_;
#if BOARD_TOUCH_TYPE_XPT2046
  Touch_XPT2046 touch_;
#elif BOARD_TOUCH_TYPE_CST816S
  lgfx::Touch_CST816S touch_;
#endif

 public:
  Device() {
    configureBus(bus_);
    panel_.setBus(&bus_);
    {
      auto c = panel_.config();
      c.pin_cs = kPanelCs;
      c.pin_rst = kPanelRst;
      c.pin_busy = -1;
      c.panel_width = BOARD_PANEL_WIDTH;
      c.memory_width = BOARD_PANEL_MEMORY_WIDTH;
      c.panel_height = c.memory_height = BOARD_PANEL_HEIGHT;
      c.offset_x = BOARD_PANEL_OFFSET_X;
      c.offset_y = 0;
      c.offset_rotation = BOARD_PANEL_ROTATION;
      c.dummy_read_pixel = kDummyReadPixel;
      c.dummy_read_bits = 1;
      c.readable = kReadable;
      c.invert = BOARD_PANEL_INVERT;
      c.rgb_order = !BOARD_PANEL_BGR;  // lgfx rgb_order=false is the BGR panel wiring the table calls bgr
      c.dlen_16bit = false;
      c.bus_shared = false;
      panel_.config(c);
    }
    {
      auto c = light_.config();
      c.pin_bl = BOARD_PANEL_BACKLIGHT_PIN;
      c.invert = !BOARD_PANEL_BACKLIGHT_ACTIVE_HIGH;
      c.offset = BOARD_PANEL_BACKLIGHT_OFFSET;
      c.freq = 12000;
      c.pwm_channel = 7;
      light_.config(c);
      panel_.setLight(&light_);
    }
#if BOARD_TOUCH_TYPE_XPT2046
    {
      auto c = touch_.config();
      c.x_min = BOARD_TOUCH_CALIBRATION_X_MIN;
      c.x_max = BOARD_TOUCH_CALIBRATION_X_MAX;
      c.y_min = BOARD_TOUCH_CALIBRATION_Y_MIN;
      c.y_max = BOARD_TOUCH_CALIBRATION_Y_MAX;
      c.pin_int = BOARD_TOUCH_IRQ;
      c.bus_shared = false;
      c.offset_rotation = 0;  // unverified: the table's calibration order does the flipping
      c.pin_sclk = BOARD_TOUCH_SCK;
      c.pin_mosi = BOARD_TOUCH_MOSI;
      c.pin_miso = BOARD_TOUCH_MISO;
      c.pin_cs = BOARD_TOUCH_CS;
      touch_.config(c);
      panel_.setTouch(&touch_);
    }
#elif BOARD_TOUCH_TYPE_CST816S
    {
      auto c = touch_.config();
      c.x_min = 0;
      c.x_max = BOARD_PANEL_WIDTH - 1;
      c.y_min = 0;
      c.y_max = BOARD_PANEL_HEIGHT - 1;
      c.pin_int = BOARD_TOUCH_IRQ;
      c.pin_rst = BOARD_TOUCH_RST;
      c.bus_shared = false;
      c.offset_rotation = 0;  // unverified
      c.i2c_port = 1;         // unverified: any free port; the table gives only the pins
      c.pin_sda = BOARD_TOUCH_SDA;
      c.pin_scl = BOARD_TOUCH_SCL;
      c.freq = 400000;
      touch_.config(c);
      panel_.setTouch(&touch_);
    }
#endif
    setPanel(&panel_);
  }
};

Device lcd;
#ifdef BOARD_BUTTON_PINS
constexpr uint8_t kPins[] = BOARD_BUTTON_PINS;  // active-low, INPUT_PULLUP
constexpr uint8_t kPinCount = sizeof(kPins);
#else
constexpr uint8_t kPins[1] = {0};  // unused: this board has no button pins
constexpr uint8_t kPinCount = 0;
#endif
#if BOARD_TOUCH_PADS > 0
// Capacitive pads follow the button pins as physical buttons. touchRead() drops when touched;
// TouchPad.h turns that into a press. Pad thresholds are unverified on hardware.
constexpr uint8_t kPadPins[] = BOARD_TOUCH_PAD_PINS;
constexpr uint8_t kPadSamples = 16;
constexpr uint32_t kPadPollMs = 10;
TouchPad pads[BOARD_TOUCH_PADS];
uint32_t lastPadPoll = 0;
#endif
#if BOARD_HAS_TOUCH
board::TouchPoint cached = {false, 0, 0};
#endif
}  // namespace

namespace board {
void begin(uint8_t brightness) {
#if BOARD_PANEL_POWER_PIN >= 0
  // Panel supply enable (TFT_EN on the NM-TV-154), driven before the panel is initialised.
  pinMode(BOARD_PANEL_POWER_PIN, OUTPUT);
  digitalWrite(BOARD_PANEL_POWER_PIN, BOARD_PANEL_POWER_ACTIVE_HIGH ? HIGH : LOW);
  delay(20);
#endif
  lcd.init();
  lcd.setRotation(BOARD_ROTATION);
  lcd.setBrightness(brightness);
  for (uint8_t i = 0; i < kPinCount; ++i) pinMode(kPins[i], INPUT_PULLUP);
#if BOARD_TOUCH_PADS > 0
  // Idle baseline from the first reads; keep a finger off the pad while booting (a touched
  // pad is recovered by TouchPad::update, but a boot-hold needs the pad to read idle first).
  for (uint8_t p = 0; p < BOARD_TOUCH_PADS; ++p)
    for (uint8_t n = 0; n < kPadSamples; ++n) {
      pads[p].calibrate(uint16_t(touchRead(kPadPins[p])));
      delay(2);
    }
#endif
#if BOARD_LED_PIN >= 0
  // The CYD RGB LED has two more channels (pins 16 and 17) that float on unless driven
  // high; the table has no keys for them, so they are left alone here.
  pinMode(BOARD_LED_PIN, OUTPUT);
  setStatusLed(false);
#endif
}

void update() {
#if BOARD_TOUCH_PADS > 0
  if (millis() - lastPadPoll >= kPadPollMs) {
    lastPadPoll = millis();
    for (uint8_t p = 0; p < BOARD_TOUCH_PADS; ++p) pads[p].update(uint16_t(touchRead(kPadPins[p])));
  }
#endif
#if BOARD_HAS_TOUCH
  int32_t x = 0, y = 0;
  cached.down = lcd.getTouch(&x, &y);
  if (cached.down) {
    cached.x = int16_t(x);
    cached.y = int16_t(y);
  }
#endif
}

uint8_t buttonCount() { return BOARD_BUTTON_COUNT; }

bool isPressed(uint8_t i) {
  if (i < kPinCount) return digitalRead(kPins[i]) == LOW;
#if BOARD_TOUCH_PADS > 0
  if (i >= kPinCount && i < kPinCount + BOARD_TOUCH_PADS) return pads[i - kPinCount].pressed();
#endif
#if BOARD_HAS_TOUCH
  if (i >= BOARD_PHYSICAL_BUTTONS && cached.down)
    return touchZone(cached.x, int16_t(lcd.width()), BOARD_TOUCH_ZONES) == int(i) - BOARD_PHYSICAL_BUTTONS;
#endif
  return false;
}

int batteryPercent() { return -1; }
bool charging() { return false; }

void setStatusLed(bool on) {
#if BOARD_LED_PIN >= 0
  digitalWrite(BOARD_LED_PIN, (on != bool(BOARD_LED_ACTIVE_LOW)) ? HIGH : LOW);
#else
  (void)on;
#endif
}

display::Screen& screen() {
  static struct LgfxScreen : display::Screen {
    void show(M5Canvas& canvas) override { canvas.pushSprite(&lcd, 0, 0); }
    void setBrightness(uint8_t b) override { lcd.setBrightness(b); }
    bool writeRows(int16_t y, int16_t rows, const uint8_t* pixels) override {
      // swap565_t is RGB565 high byte first, the order on the wire.
      lcd.pushImage(0, y, width, rows, reinterpret_cast<const lgfx::swap565_t*>(pixels));
      lcd.waitDMA();  // the caller reuses the buffer
      return true;
    }
  } s;
  s.width = int16_t(lcd.width());  // after setRotation in begin()
  s.height = int16_t(lcd.height());
  s.round = BOARD_DISPLAY_ROUND;
  s.mono = BOARD_DISPLAY_MONO;
  return s;
}

#if BOARD_HAS_TOUCH
TouchPoint touch() { return cached; }
#endif
#if BOARD_TOUCH_PADS > 0
uint16_t touchPadRaw(uint8_t pad) { return pad < BOARD_TOUCH_PADS ? pads[pad].lastRaw() : 0; }
uint16_t touchPadBaseline(uint8_t pad) { return pad < BOARD_TOUCH_PADS ? pads[pad].baseline() : 0; }
#endif
}  // namespace board
#endif  // BOARD_DRIVER_LGFX
