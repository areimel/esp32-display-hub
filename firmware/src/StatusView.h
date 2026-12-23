#pragma once
#if FEATURE_DISPLAY
#include <stdint.h>
#include <string.h>

#include "Display.h"

enum class WifiStatus : uint8_t { Off, NoCredentials, Connecting, Connected };

// Plain description of the status screen. main fills it; drawStatus renders it.
struct StatusModel {
  WifiStatus wifi = WifiStatus::Off;
  char ip[16] = "";
  int battery = -1;  // percent, -1 unknown
  bool charging = false;
  bool updating = false;        // OTA in progress
  char lastAction[12] = "";     // last gesture seen, e.g. "A HOLD"

  bool operator==(const StatusModel& o) const {
    return wifi == o.wifi && strcmp(ip, o.ip) == 0 && battery == o.battery &&
           charging == o.charging && updating == o.updating && strcmp(lastAction, o.lastAction) == 0;
  }
  bool operator!=(const StatusModel& o) const { return !(*this == o); }
};

#if FEATURE_WIFI
#include "Net.h"
inline WifiStatus toStatus(WifiState s) {
  return s == WifiState::Connected    ? WifiStatus::Connected
         : s == WifiState::Connecting ? WifiStatus::Connecting
                                      : WifiStatus::NoCredentials;
}
#endif

// Full redraw of the status screen, then push to the panel.
void drawStatus(Display& display, const StatusModel& m);
#endif  // FEATURE_DISPLAY
