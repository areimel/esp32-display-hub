#pragma once
#include <Arduino.h>

#if BOARD_HAS_DISPLAY
#include "Screen.h"
#endif

// Hardware abstraction selected at build time by boards/boards.yaml. Exactly one
// driver implements it: BOARD_DRIVER_M5 (M5Unified boards), BOARD_DRIVER_GPIO
// (plain buttons, no display), BOARD_DRIVER_LGFX (LovyanGFX-configured SPI panels
// such as the CYD) or BOARD_DRIVER_XTEINK (the X4 e-ink board). Nothing here
// blocks on USB serial.
namespace board {
void begin(uint8_t brightness);  // bring up the hardware; brightness ignored without a display
void update();                   // poll buttons and touch
uint8_t buttonCount();           // physical buttons plus touch zones
// Physical buttons first (button pins, then touch pads; 0..BOARD_PHYSICAL_BUTTONS-1), then touch zones.
bool isPressed(uint8_t i);       // false for an out-of-range index
int batteryPercent();            // -1 when the board has no battery gauge
bool charging();
void setStatusLed(bool on);      // no-op when BOARD_LED_PIN < 0
#if BOARD_HAS_DISPLAY
display::Screen& screen();       // valid after begin()
#endif
#if BOARD_HAS_TOUCH
struct TouchPoint { bool down; int16_t x, y; };
TouchPoint touch();              // raw point in screen coordinates after rotation/calibration
#endif
#if BOARD_TOUCH_PADS > 0
// Capacitive pads (boards.yaml touch_pads) are physical buttons after the button pins. Raw
// readings drop when touched; for an About screen. 0 for an out-of-range pad.
uint16_t touchPadRaw(uint8_t pad);
uint16_t touchPadBaseline(uint8_t pad);
#endif
}  // namespace board
