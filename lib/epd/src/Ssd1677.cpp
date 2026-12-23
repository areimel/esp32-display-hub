#include "Ssd1677.h"
#if BOARD_DRIVER_XTEINK
#include "Log.h"

namespace {
constexpr uint32_t kInitBusyMs = 3000;      // soft reset / RAM clear: seconds would mean no SSD1677
constexpr uint32_t kRefreshBusyMs = 30000;  // SDK timeout for a refresh
constexpr uint8_t kRamWrite = 0x24;
}  // namespace

void Ssd1677::command(uint8_t c) {
  spi_->beginTransaction(SPISettings(pins_.hz, MSBFIRST, SPI_MODE0));
  digitalWrite(pins_.dc, LOW);
  digitalWrite(pins_.cs, LOW);
  spi_->transfer(c);
  digitalWrite(pins_.cs, HIGH);
  spi_->endTransaction();
}

void Ssd1677::data(const uint8_t* d, size_t n) {
  spi_->beginTransaction(SPISettings(pins_.hz, MSBFIRST, SPI_MODE0));
  digitalWrite(pins_.dc, HIGH);
  digitalWrite(pins_.cs, LOW);
  spi_->writeBytes(d, n);
  digitalWrite(pins_.cs, HIGH);
  spi_->endTransaction();
}

void Ssd1677::data(uint8_t d) { data(&d, 1); }

void Ssd1677::command(uint8_t c, std::initializer_list<uint8_t> args) {
  command(c);
  for (uint8_t a : args) data(a);
}

// BUSY is high while the controller works. Never hang: log and carry on.
bool Ssd1677::waitBusy(const char* what, uint32_t timeoutMs) {
  const uint32_t start = millis();
  while (digitalRead(pins_.busy) == HIGH) {
    if (millis() - start > timeoutMs) {
      LOG_W("epd: BUSY timeout after %s", what);
      return false;
    }
    delay(1);
  }
  return true;
}

bool Ssd1677::begin(SPIClass& spi, const Pins& pins) {
  spi_ = &spi;
  pins_ = pins;
  pinMode(pins_.cs, OUTPUT);
  pinMode(pins_.dc, OUTPUT);
  pinMode(pins_.rst, OUTPUT);
  pinMode(pins_.busy, INPUT);
  digitalWrite(pins_.cs, HIGH);
  digitalWrite(pins_.dc, HIGH);

  digitalWrite(pins_.rst, HIGH);  // SDK reset pulse
  delay(20);
  digitalWrite(pins_.rst, LOW);
  delay(2);
  digitalWrite(pins_.rst, HIGH);
  delay(20);

  command(0x12);  // soft reset
  bool ok = waitBusy("soft reset", kInitBusyMs);
  command(0x18, {0x80});                          // internal temperature sensor
  command(0x0C, {0xAE, 0xC7, 0xC3, 0xC0, 0x40});  // booster soft start (GDEQ0426T82)
  command(0x01, {uint8_t((h_ - 1) & 0xFF), uint8_t((h_ - 1) >> 8), 0x02});  // gates, SM=1
  command(0x3C, {0x01});                          // border waveform
  setWindow(0, h_);
  command(0x46, {0xF7});  // clear new RAM to white
  ok = waitBusy("clear new RAM", kInitBusyMs) && ok;
  command(0x47, {0xF7});  // clear previous RAM to white
  ok = waitBusy("clear previous RAM", kInitBusyMs) && ok;
  railsOn_ = false;
  ready_ = ok;
  if (!ok) LOG_W("epd: init did not complete; possibly a UC8179/UC8279 unit (docs/hardware/xteink-x4.md)");
  return ok;
}

// Gates are reversed on this panel: data entry X inc / Y dec and a mirrored Y window.
// X coordinates are pixels. Always the full width.
void Ssd1677::setWindow(uint16_t y0, uint16_t count) {
  const uint16_t yTop = h_ - y0 - count;  // reversed Y
  const uint16_t yStart = yTop + count - 1;
  command(0x11, {0x01});
  command(0x44, {0, 0, uint8_t((w_ - 1) & 0xFF), uint8_t((w_ - 1) >> 8)});
  command(0x45, {uint8_t(yStart & 0xFF), uint8_t(yStart >> 8), uint8_t(yTop & 0xFF), uint8_t(yTop >> 8)});
  command(0x4E, {0, 0});
  command(0x4F, {uint8_t(yStart & 0xFF), uint8_t(yStart >> 8)});
}

void Ssd1677::writeRows(uint16_t y0, uint16_t count, const uint8_t* rows, Plane plane) {
  if (!ready_ || !rows || count == 0 || y0 >= h_) return;
  if (count > h_ - y0) count = h_ - y0;
  setWindow(y0, count);
  command(uint8_t(plane));
  // Rows go out in image order (top first); the SDK does the same against this Y window.
  const uint16_t rb = rowBytes();
  constexpr uint16_t kRowsPerChunk = 40;  // 4 KB per SPI transaction
  for (uint16_t r = 0; r < count; r += kRowsPerChunk) {
    const uint16_t n = count - r < kRowsPerChunk ? count - r : kRowsPerChunk;
    data(rows + size_t(r) * rb, size_t(n) * rb);
  }
}

void Ssd1677::refresh(bool fast) {
  if (!ready_) return;
  command(0x21, {uint8_t(fast ? 0x00 : 0x40)});  // fast compares Previous; full bypasses it
  uint8_t mode = fast ? 0x1C : 0x34;
  if (!railsOn_) mode |= 0xC0;  // clock and analog on
  mode |= 0x03;                 // and off again afterwards
  command(0x22, {mode});
  command(0x20);
  // A stuck BUSY (wrong controller, loose cable) must not stall every later frame for 30 s.
  if (!waitBusy(fast ? "fast refresh" : "full refresh", kRefreshBusyMs)) {
    ready_ = false;
    LOG_E("epd: refresh timed out; display disabled until restart");
  }
  railsOn_ = false;
}

void Ssd1677::sleep() {
  if (!ready_) return;
  command(0x10, {0x01});  // deep sleep; rails were powered down by refresh()
  ready_ = false;
}
#endif  // BOARD_DRIVER_XTEINK
