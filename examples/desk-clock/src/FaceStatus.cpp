// The template's status screen, fed from the desk-clock model.
#include <string.h>
#include "FaceKit.h"
#include "StatusView.h"

namespace {
void drawStatusFace(Display& display, const Model& m) {
  StatusModel s;
  s.ble = BleStatus::Off;
  s.battery = -1;
  s.lastAction = "";
  switch (m.wifi) {
    case Wifi::Connected: s.wifi = WifiStatus::Connected; break;
    case Wifi::Connecting: s.wifi = WifiStatus::Connecting; break;
    case Wifi::NoCredentials: s.wifi = WifiStatus::NoCredentials; break;
    default: s.wifi = WifiStatus::Off; break;
  }
  strncpy(s.ip, m.ip, sizeof s.ip - 1);
  drawStatus(display, s);
}
}  // namespace

extern const Face kFaceStatus = {"status", drawStatusFace, nullptr};
