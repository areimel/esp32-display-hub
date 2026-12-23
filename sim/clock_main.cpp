// Host screenshot tool for the desk clock (examples/desk-clock): draws every face, plus the
// states that change a layout, from fixed sample data (arguments: sim/include/PngScreen.h).
#include <string.h>

#include "Face.h"
#include "include/PngScreen.h"

namespace {
const Face& faceNamed(const char* name) {
  for (uint8_t i = 0; i < kFaceCount; ++i) {
    if (!strcmp(kFaces[i].name, name)) return kFaces[i];
  }
  fprintf(stderr, "no face named %s\n", name);
  exit(2);
}

// An ordinary moment: Wednesday December 23, 10:24:36, 72 degrees and partly cloudy.
Model sample() {
  Model m;
  m.timeValid = true;
  m.local.tm_hour = 10;
  m.local.tm_min = 24;
  m.local.tm_sec = 36;
  m.local.tm_wday = 3;
  m.local.tm_mday = 23;
  m.local.tm_mon = 11;
  m.wifi = Wifi::Connected;
  snprintf(m.ip, sizeof m.ip, "192.168.1.42");
  snprintf(m.ssid, sizeof m.ssid, "Example Network");
  m.rssi = -58;
  m.wx.enabled = m.wx.hasLocation = true;
  m.wx.ageSec = 200;
  m.wx.now.valid = true;
  m.wx.now.temp = 72.3f;
  m.wx.now.tempMax = 75.1f;
  m.wx.now.tempMin = 61.4f;
  m.wx.now.wind = 5.2f;
  m.wx.now.humidity = 40;
  m.wx.now.code = 2;
  SystemView& s = m.sys;
  s.chip = "ESP32-S3";
  s.chipRev = 2;
  s.cores = 2;
  s.cpuMhz = 240;
  s.flashBytes = 16u << 20;
  s.flashMode = "QIO";
  s.sketchBytes = 1500000;
  s.sketchFreeBytes = 6553600;
  s.heapFree = 180000;
  s.heapMin = 95000;
  s.heapMaxBlock = 110000;
  snprintf(s.mac, sizeof s.mac, "AA:BB:CC:DD:EE:FF");
  s.resetReason = "power on";
  s.uptimeSec = 93784;
  s.brightness = 96;
  return m;
}

// The widest text each face can be asked to show.
Model longest() {
  Model m = sample();
  m.local.tm_hour = 12;
  m.local.tm_min = 58;
  m.wx.now.temp = -18;
  m.wx.now.tempMax = -10;
  m.wx.now.tempMin = -24;
  m.wx.now.wind = 104;
  m.wx.now.humidity = 100;
  m.wx.now.code = 1;  // MOSTLY CLEAR
  m.wx.metric = true;
  m.wx.failed = m.wx.fetching = true;
  m.wx.ageSec = 3599;
  snprintf(m.ssid, sizeof m.ssid, "A Network Name Of 32 Characters!");
  m.rssi = -100;
  m.sys.uptimeSec = 123 * 86400u + 86399u;
  m.sys.touchRaw = 1234;
  m.sys.touchBaseline = 1234;
  m.sys.psramBytes = 8u << 20;
  return m;
}
}  // namespace

int main(int argc, char** argv) {
  SimRun sim;
  if (!sim.begin(argc, argv)) return 2;
  auto shot = [&](const char* face, const char* state, const Model& m) {
    const std::string name = std::string(face) + state;
    sim.shot(name.c_str(), [&] { faceNamed(face).draw(sim.display, m); });
  };

  const Model normal = sample(), wide = longest();
  Model syncing = normal;  // before the first NTP sync and the first fetch
  syncing.timeValid = false;
  syncing.wx.now = {};
  for (uint8_t i = 0; i < kFaceCount; ++i) {
    shot(kFaces[i].name, "", normal);
    shot(kFaces[i].name, "-longest", wide);
    shot(kFaces[i].name, "-syncing", syncing);
  }
  Model m = normal;  // time but no weather
  m.wx.now = {};
  shot("digital", "-noweather", m);
  shot("analog", "-noweather", m);
  m.wx.hasLocation = false;
  shot("weather", "-nolocation", m);
  m = syncing;
  m.wifi = Wifi::NoCredentials;
  shot("weather", "-nowifi", m);
  shot("digital", "-nowifi", m);
  return sim.screen.ok ? 0 : 1;
}
