#pragma once
#include <Arduino.h>
#include <SPI.h>

// Minimal MIT-licensed SSD1677 driver for the XTEINK X4 panel (GDEQ0426T82, 800x480, 1 bit).
// Init, RAM window and refresh sequences are ported from the open-x4 community SDK
// (MIT), libs/display/EInkDisplay/src/EInkDisplay.cpp. UNVERIFIED on hardware.
//
// No framebuffer: the caller streams rows. Every SPI transfer is its own transaction on
// the bus passed to begin() with CS released afterwards, so an SD card can share the bus.
// Rows are 1 bit per pixel, MSB leftmost, 1 = white, row 0 = top (like an M5Canvas).
class Ssd1677 {
 public:
  struct Pins { int8_t cs, dc, rst, busy; uint32_t hz; };
  enum class Plane : uint8_t { New = 0x24, Previous = 0x26 };

  Ssd1677(uint16_t width, uint16_t height) : w_(width), h_(height) {}

  // Resets and initialises the controller, clearing both RAM planes to white.
  // False when BUSY never cleared (nothing answering, or a non-SSD1677 controller).
  bool begin(SPIClass& spi, const Pins& pins);

  // Stream `count` full rows starting at row y0. New = the image to show; Previous =
  // the image the fast (differential) refresh compares against.
  void writeRows(uint16_t y0, uint16_t count, const uint8_t* data, Plane plane = Plane::New);

  // Full: clears ghosting, writes both planes first (~1.6 s, SDK figure). Fast: differential
  // against Previous; the caller then rewrites Previous with the shown frame. Both power the
  // analog rails off afterwards.
  void refresh(bool fast);

  // Rails are already off after refresh(); this enters deep sleep. Waking needs begin() again.
  void sleep();

  uint16_t width() const { return w_; }
  uint16_t height() const { return h_; }
  uint16_t rowBytes() const { return (w_ + 7) / 8; }

 private:
  void command(uint8_t c);
  void data(uint8_t d);
  void data(const uint8_t* d, size_t n);
  void command(uint8_t c, std::initializer_list<uint8_t> args);
  bool waitBusy(const char* what, uint32_t timeoutMs);
  void setWindow(uint16_t y0, uint16_t count);

  SPIClass* spi_ = nullptr;
  Pins pins_{};
  uint16_t w_, h_;
  bool railsOn_ = false;
  bool ready_ = false;
};
