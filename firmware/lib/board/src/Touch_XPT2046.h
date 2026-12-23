#pragma once
// Only for BOARD_DRIVER_LGFX boards. The pinned M5GFX ships no Touch_XPT2046. The sampling and
// pressure maths follow upstream LovyanGFX (github.com/lovyan03/LovyanGFX, FreeBSD licence),
// Touch_XPT2046.inl, but the bus is bit-banged on plain GPIO: a classic ESP32 has two free
// SPI hosts, the display takes one and the SD card needs the other. Unverified on hardware.
#include <M5GFX.h>
#include <algorithm>
struct Touch_XPT2046 : public lgfx::ITouch {
  Touch_XPT2046() { _cfg.x_min = 300; _cfg.x_max = 3900; _cfg.y_min = 400; _cfg.y_max = 3900; }
  bool init() override {
    _inited = false;
    if (_cfg.pin_cs < 0 || _cfg.pin_sclk < 0 || _cfg.pin_mosi < 0 || _cfg.pin_miso < 0) return false;
    lgfx::gpio_hi(_cfg.pin_cs);
    lgfx::pinMode(_cfg.pin_cs, lgfx::pin_mode_t::output);
    lgfx::gpio_lo(_cfg.pin_sclk);
    lgfx::pinMode(_cfg.pin_sclk, lgfx::pin_mode_t::output);
    lgfx::pinMode(_cfg.pin_mosi, lgfx::pin_mode_t::output);
    lgfx::pinMode(_cfg.pin_miso, lgfx::pin_mode_t::input);
    if (_cfg.pin_int >= 0) lgfx::pinMode(_cfg.pin_int, lgfx::pin_mode_t::input);
    _inited = true;
    return true;
  }
  void wakeup() override {}
  void sleep() override {}
  uint_fast8_t getTouchRaw(lgfx::touch_point_t* tp, uint_fast8_t count) override {
    if (!_inited || count == 0) return 0;
    tp->size = 0;
    if (_cfg.pin_int >= 0 && lgfx::gpio_in(_cfg.pin_int)) return 0;  // PENIRQ is low while touched
    size_t ix = 0, iy = 0, iz = 0;
    uint_fast16_t xt[kSamples], yt[kSamples], zt[kSamples];
    lgfx::gpio_lo(_cfg.pin_cs);
    for (size_t j = 0; j < kSamples; ++j) {
      const int y = read16(0x91) >> 3, z1 = read16(0xB1), x = read16(0xD1) >> 3, z2 = read16(0xC1);
      const int z = 0x3200 + y - x + ((z1 - z2) >> 1);
      if (x > 128 && x <= 3968) xt[ix++] = x;
      if (y > 128 && y <= 3968) yt[iy++] = y;
      if (z > 0) zt[iz++] = z;
    }
    read16(0x80);  // power down with PENIRQ enabled
    lgfx::gpio_hi(_cfg.pin_cs);
    if (ix < 3 || iy < 3 || iz < 3) return 0;
    std::sort(xt, xt + ix); std::sort(yt, yt + iy); std::sort(zt, zt + iz);
    tp->x = xt[ix >> 1]; tp->y = yt[iy >> 1]; tp->size = zt[iz >> 1] >> 8;
    return tp->size ? 1 : 0;
  }

 private:
  static constexpr size_t kSamples = 7;
  // One SPI mode 0 bit, MSB first, about 500 kHz (the XPT2046 allows 2 MHz).
  bool clock(bool out) {
    if (out) lgfx::gpio_hi(_cfg.pin_mosi); else lgfx::gpio_lo(_cfg.pin_mosi);
    delayMicroseconds(1);
    lgfx::gpio_hi(_cfg.pin_sclk);
    const bool in = lgfx::gpio_in(_cfg.pin_miso);
    delayMicroseconds(1);
    lgfx::gpio_lo(_cfg.pin_sclk);
    return in;
  }
  // Send a control byte, then clock out the 16 bits that carry the 12-bit result (<< 3).
  int read16(uint8_t control) {
    for (int bit = 7; bit >= 0; --bit) clock(control >> bit & 1);
    int value = 0;
    for (int bit = 0; bit < 16; ++bit) value = value << 1 | int(clock(false));
    return value;
  }
};
