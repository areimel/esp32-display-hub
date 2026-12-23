// One dense page of chip, memory, network and uptime facts.
#include <stdarg.h>
#include <stdio.h>
#include <string.h>

#include "Draw.h"
#include "FaceKit.h"

namespace {
using namespace Theme;

// One full-width list, or with `split` two columns side by side (the wide layout).
struct Rows {
  M5Canvas& c;
  bool split;
  int pitch, bottom;
  int y[2] = {22, 22};

  int gutter() const { return 12; }
  int colWidth() const {
    return split ? (draw::width() - 16 - gutter()) / 2 : draw::width() - 16;
  }
  // `col` picks the column when split; a single list ignores it.
  void add(int col, const char* name, const char* fmt, ...) {
    const int i = split ? col : 0;
    if (y[i] + 8 > bottom) return;
    char v[40];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(v, sizeof v, fmt, ap);
    va_end(ap);
    const int x = 8 + i * (colWidth() + gutter());
    draw::label(c, x, y[i], name, DIM, 1, 1);
    draw::labelRight(c, x + colWidth(), y[i], v, INK, 1, 1);
    y[i] += pitch;
  }
};

// Shortens `s` in place, ending in "..", until it is at most `maxWidth` units.
void truncate(char* s, int maxWidth) {
  size_t n = strlen(s);
  while (n > 2 && draw::textWidth(s, 1, 1) > maxWidth) {
    --n;
    memcpy(s + n - 2, "..", 3);
  }
}

// Only the original ESP32 has Bluetooth Classic; S2 and P4 have no Bluetooth at all.
const char* btText(const char* chip) {
  // ESP.getChipModel() names for the original ESP32; "Unknown" is its unlisted-package case.
  static const char* const kClassic[] = {"ESP32-D", "ESP32-U4", "ESP32-PICO", "Unknown"};
  for (const char* prefix : kClassic) {
    if (!strncmp(chip, prefix, strlen(prefix))) return "CLASSIC+BLE (OFF)";
  }
  if (!strncmp(chip, "ESP32-S2", 8) || !strcmp(chip, "ESP32-P4")) return "NONE";
  return "BLE (OFF)";
}

void drawAbout(Display& display, const Model& m) {
  M5Canvas& c = facekit::begin(display);
  const SystemView& s = m.sys;
  const int h = draw::height();
  const bool split = facekit::wide();
  display.header("ABOUT", nullptr, -1, false);
  Rows r{c, split, split ? 14 : h >= 200 ? 13 : 10, h - 14};
  const char* pair = split ? "%s/%s" : "%s / %s";
  char a[16], b[16], text[40];

  // Column 0: chip and memory.
  snprintf(text, sizeof text, "%s REV %u", s.chip, (unsigned)s.chipRev);
  // A long model name (classic ESP32 packages) takes the whole column; it needs no caption.
  const bool noRoom = split && draw::textWidth(text, 1, 1) > r.colWidth() - 30;
  r.add(0, noRoom ? "" : "CHIP", "%s", text);
  r.add(0, "CORES / MHZ", "%u / %u", (unsigned)s.cores, (unsigned)s.cpuMhz);
  facekit::fmtBytes(a, sizeof a, s.flashBytes);
  r.add(0, "FLASH", "%s %s", a, s.flashMode);
  facekit::fmtBytes(a, sizeof a, s.sketchBytes);
  facekit::fmtBytes(b, sizeof b, s.sketchFreeBytes);
  r.add(0, split ? "SKETCH" : "SKETCH USED / FREE", pair, a, b);
  facekit::fmtBytes(a, sizeof a, s.heapFree);
  facekit::fmtBytes(b, sizeof b, s.heapMin);
  r.add(0, split ? "HEAP" : "HEAP FREE / MIN", pair, a, b);
  facekit::fmtBytes(a, sizeof a, s.heapMaxBlock);
  r.add(0, "MAX BLOCK", "%s", a);
  if (s.psramBytes) {
    facekit::fmtBytes(a, sizeof a, s.psramBytes);
    r.add(0, "PSRAM", "%s", a);
  } else {
    r.add(0, "PSRAM", "NONE");
  }

  // Column 1: network and runtime (SOUND, a hardware fact, stays in column 0).
  r.add(1, "MAC", "%s", s.mac);
  if (m.wifi != Wifi::Connected) {
    r.add(1, "WIFI", "%s", m.wifi == Wifi::Connecting ? "CONNECTING"
                            : m.wifi == Wifi::NoCredentials ? "NEEDS SETUP" : "OFF");
  } else if (split) {  // no room for name and signal on one line
    snprintf(text, sizeof text, "%s", m.ssid);
    truncate(text, r.colWidth() - draw::textWidth("WIFI ", 1, 1) - 6);
    r.add(1, "WIFI", "%s", text);
    r.add(1, "SIGNAL", "%d DBM", m.rssi);
  } else {
    snprintf(text, 19, "%s", m.ssid);
    r.add(1, "WIFI", "%s %d DBM", text, m.rssi);
  }
  r.add(1, "IP", "%s", m.ip[0] ? m.ip : "--");
  r.add(1, "BT", "%s", btText(s.chip));
  r.add(0, "SOUND", "NONE");
  if (s.touchRaw < 0) r.add(1, "TOUCH", "N/A");
  else r.add(1, split ? "TOUCH" : "TOUCH RAW / BASE", "%d / %d", s.touchRaw, s.touchBaseline);
  r.add(1, "BRIGHT", "%u", (unsigned)s.brightness);
  const uint32_t t = s.uptimeSec;
  r.add(1, "UPTIME", split ? "%ud %02u:%02u:%02u" : "%ud %uh %um %us", (unsigned)(t / 86400),
        (unsigned)(t / 3600 % 24), (unsigned)(t / 60 % 60), (unsigned)(t % 60));
  r.add(1, "RESET", "%s", s.resetReason);
  if (split) draw::vline(c, draw::width() / 2, 22, 9 * r.pitch - 6, LINE);
  draw::labelCenter(c, draw::width() / 2, h - 10, "HOLD: BRIGHTNESS", ACCENT, 1, 1);
  display.push();
}

void cycle(Model& m) { m.cycleBrightness = true; }
}  // namespace

extern const Face kFaceAbout = {"about", drawAbout, cycle};
