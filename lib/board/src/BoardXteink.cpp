#include "Board.h"
#if BOARD_DRIVER_XTEINK
#include <SPI.h>
#include "AdcLadder.h"
#include "Log.h"
#include "Ssd1677.h"

// XTEINK X4 (ESP32-C3, SSD1677 e-paper). Pins, thresholds and formulas come from
// docs/hardware/xteink-x4.md (open-x4 community SDK / CrossPoint, both MIT).
// Everything here is UNVERIFIED on hardware.
namespace {
constexpr int kLatchPin = 13;    // battery MOSFET gate: HIGH keeps the board powered
constexpr int kLadder1Pin = 1;   // Back, Confirm, Left, Right
constexpr int kLadder2Pin = 2;   // Up, Down (GPIO2 is a strapping pin)
constexpr int kPowerPin = 3;     // active low
constexpr int kBatteryPin = 0;
constexpr int kUsbPin = 20;      // HIGH = USB power present

// Inclusive upper ADC bounds per button (SDK ADC_RANGES_*): midpoints of readings the SDK
// authors averaged over 3 units. NOT verified on this unit; log raw values on first power-on.
constexpr uint16_t kLadder1[] = {3900, 3100, 2090, 750};  // Back, Confirm, Left, Right
constexpr uint16_t kLadder2[] = {3900, 1120};             // Up, Down

// Board button index: Confirm, Back, Left, Right, Up, Down, Power.
constexpr uint8_t kFromLadder1[] = {1, 0, 2, 3};
constexpr uint8_t kFromLadder2[] = {4, 5};
constexpr uint8_t kPower = 6;

// Refresh policy: first frame and every kFullEvery-th frame after it is a full refresh
// (clears ghosting, ~1.6 s); the rest are fast differential refreshes. A guess: the SDK
// leaves cadence to the app and FreeInk warns fast refresh can ghost over long sessions.
constexpr uint8_t kFullEvery = 20;

Ssd1677 panel(BOARD_DISPLAY_W, BOARD_DISPLAY_H);
bool panelOk = false;
bool pressed[BOARD_BUTTON_COUNT];

struct XteinkScreen : display::Screen {
  uint8_t frames = 0;
  XteinkScreen() { width = BOARD_DISPLAY_W; height = BOARD_DISPLAY_H; round = false; mono = true; }

  void show(M5Canvas& canvas) override {
    const uint8_t* buf = static_cast<const uint8_t*>(canvas.getBuffer());
    if (!panelOk || !buf) return;
    // The 1-bit canvas layout (MSB first, 100 bytes/row, 1 = white via the palette set in
    // Display::begin) is the panel's RAM layout, so no per-row conversion is needed.
    const bool full = frames == 0;
    panel.writeRows(0, BOARD_DISPLAY_H, buf, Ssd1677::Plane::New);
    if (full) panel.writeRows(0, BOARD_DISPLAY_H, buf, Ssd1677::Plane::Previous);
    panel.refresh(!full);
    // A fast refresh diffs against Previous, so Previous must hold what is now on screen.
    if (!full) panel.writeRows(0, BOARD_DISPLAY_H, buf, Ssd1677::Plane::Previous);
    if (++frames >= kFullEvery) frames = 0;
  }
} xteinkScreen;
}  // namespace

namespace board {
void begin(uint8_t) {
  // First: keep the board powered. Some revisions do not self-latch.
  pinMode(kLatchPin, OUTPUT);
  digitalWrite(kLatchPin, HIGH);

  pinMode(kPowerPin, INPUT_PULLUP);
  pinMode(kUsbPin, INPUT);
  analogSetAttenuation(ADC_11db);

  // The SD card shares this bus: park its CS high before any traffic. The SD module uses
  // this same global SPI object with CS BOARD_SD_CS.
  pinMode(BOARD_SD_CS, OUTPUT);
  digitalWrite(BOARD_SD_CS, HIGH);
  SPI.begin(BOARD_PANEL_SPI_SCK, BOARD_PANEL_SPI_MISO, BOARD_PANEL_SPI_MOSI);

  // No cheap controller probe: a UC8179/UC8279 unit makes the SSD1677 init time out on BUSY,
  // which Ssd1677::begin() reports. Real detection (FreeInk 0x70 read) is described in the doc.
  panelOk = panel.begin(SPI, {BOARD_PANEL_SPI_CS, BOARD_PANEL_SPI_DC, BOARD_PANEL_SPI_RST, BOARD_PANEL_BUSY,
                              BOARD_PANEL_SPI_HZ});
  if (!panelOk) LOG_E("x4: e-paper init failed; display disabled");
  update();
}

void update() {
  for (bool& p : pressed) p = false;
  int b = adc::decodeLadder(analogRead(kLadder1Pin), kLadder1, sizeof kLadder1 / sizeof *kLadder1);
  if (b != adc::kNoButton) pressed[kFromLadder1[b]] = true;
  b = adc::decodeLadder(analogRead(kLadder2Pin), kLadder2, sizeof kLadder2 / sizeof *kLadder2);
  if (b != adc::kNoButton) pressed[kFromLadder2[b]] = true;
  pressed[kPower] = digitalRead(kPowerPin) == LOW;
}

uint8_t buttonCount() { return BOARD_BUTTON_COUNT; }
bool isPressed(uint8_t i) { return i < BOARD_BUTTON_COUNT && pressed[i]; }

int batteryPercent() {
  // SDK cubic fit of the 2:1 divided cell voltage; an estimate, not a fuel gauge.
  const float v = analogReadMilliVolts(kBatteryPin) * 2.0f / 1000.0f;
  const float pct = -144.9390f * v * v * v + 1655.8629f * v * v - 6158.8520f * v + 7501.3202f;
  return pct < 0 ? 0 : pct > 100 ? 100 : int(pct + 0.5f);
}

bool charging() { return digitalRead(kUsbPin) == HIGH; }  // USB present; no charge-state pin
void setStatusLed(bool) {}
display::Screen& screen() { return xteinkScreen; }
}  // namespace board
#endif  // BOARD_DRIVER_XTEINK
