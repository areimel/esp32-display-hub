#if FEATURE_SD  // whole file gated so builds without SD never touch the SD library

#include "Storage.h"

#include <Arduino.h>
#include <FS.h>
#include <SD.h>
#include <SPI.h>

#include "Log.h"

namespace storage {
namespace {
// Conservative: works with long wires and cheap cards; raise it only after testing your hardware.
constexpr uint32_t kSpiHz = 10000000;
bool g_mounted = false;

#if defined(BOARD_SD_SHARED_SPI) && BOARD_SD_SHARED_SPI
#define STORAGE_SHARED_BUS 1
// Card shares the display bus: the board driver already began the global SPI on those pins.
SPIClass& bus() { return SPI; }
#else
#define STORAGE_SHARED_BUS 0
// Dedicated bus on its own pins. On the classic ESP32 this is VSPI (SPI3): the CYD display
// (LovyanGFX) owns HSPI (SPI2) and its touch controller is bit-banged, so SPI3 is free.
SPIClass& bus() {
#if CONFIG_IDF_TARGET_ESP32
  static SPIClass card(VSPI);
#else
  static SPIClass card(FSPI);
#endif
  return card;
}
#endif

bool okPath(const char* p) { return p && p[0] == '/'; }

// Called after a failed operation: if the card is gone, drop to unmounted with one log line.
void recheck() {
  if (!g_mounted) return;
  File root = SD.open("/");  // cardType() is cached at mount, so probe the card itself
  if (root) {
    root.close();
    return;
  }
  {
    g_mounted = false;
    SD.end();
    LOG_W("SD card removed");
  }
}

bool usable(const char* p) { return g_mounted && okPath(p); }

bool write(const char* path, const char* text, const char* mode) {
  if (!usable(path) || !text) return false;
  File f = SD.open(path, mode);
  if (!f) { recheck(); return false; }
  const size_t n = strlen(text);
  const bool ok = f.write(reinterpret_cast<const uint8_t*>(text), n) == n;
  f.close();
  if (!ok) recheck();
  return ok;
}
}  // namespace

bool begin() {
  if (g_mounted) return true;
#if defined(BOARD_SD_CS)
#if !STORAGE_SHARED_BUS
  bus().begin(BOARD_SD_SCK, BOARD_SD_MISO, BOARD_SD_MOSI, BOARD_SD_CS);
#endif
  g_mounted = SD.begin(BOARD_SD_CS, bus(), kSpiHz) && SD.cardType() != CARD_NONE;
#endif
  if (!g_mounted) {
    SD.end();
    LOG_W("SD: no card");
  }
  return g_mounted;
}

bool mounted() { return g_mounted; }
uint64_t totalBytes() { return g_mounted ? SD.totalBytes() : 0; }
uint64_t usedBytes() { return g_mounted ? SD.usedBytes() : 0; }

bool exists(const char* path) {
  if (!usable(path)) return false;
  const bool e = SD.exists(path);
  if (!e) recheck();
  return e;
}

bool remove(const char* path) {
  if (!usable(path)) return false;
  const bool ok = SD.remove(path);
  if (!ok) recheck();
  return ok;
}

int readText(const char* path, char* buf, size_t cap) {
  if (!usable(path) || !buf || cap == 0) return -1;
  buf[0] = '\0';
  File f = SD.open(path, FILE_READ);
  if (!f || f.isDirectory()) { recheck(); return -1; }
  const int n = f.read(reinterpret_cast<uint8_t*>(buf), cap - 1);
  f.close();
  if (n < 0) { recheck(); return -1; }
  buf[n] = '\0';
  return n;
}

bool writeText(const char* path, const char* text) { return write(path, text, FILE_WRITE); }
bool appendText(const char* path, const char* text) { return write(path, text, FILE_APPEND); }

bool list(const char* dir, void (*each)(const char* name, size_t size, bool isDir)) {
  if (!usable(dir) || !each) return false;
  File d = SD.open(dir);
  if (!d || !d.isDirectory()) { recheck(); return false; }
  for (File e = d.openNextFile(); e; e = d.openNextFile()) {
    each(e.name(), e.size(), e.isDirectory());
    e.close();
  }
  d.close();
  return true;
}

void end() {
  if (g_mounted) SD.end();
  g_mounted = false;
}
}  // namespace storage
#endif  // FEATURE_SD
