#pragma once
#if FEATURE_DISPLAY
#include <stdint.h>
#include <string.h>

#include "Display.h"

// The screens a Display Hub display draws itself; every other picture comes from the app.
enum class HubScreen : uint8_t { None, Setup, Connecting, Waiting, Pairing, Identify, Updating };

struct HubModel {
  HubScreen screen = HubScreen::None;
  char ip[16] = "";
  char id[13] = "";   // MAC, what the app lists
  char code[7] = "";  // pairing code
  int battery = -1;   // percent, -1 unknown
  bool charging = false;

  bool operator==(const HubModel& o) const {
    return screen == o.screen && strcmp(ip, o.ip) == 0 && strcmp(id, o.id) == 0 &&
           strcmp(code, o.code) == 0 && battery == o.battery && charging == o.charging;
  }
};

// Full redraw of one screen, then push to the panel. HubScreen::None draws nothing.
void drawHub(Display& display, const HubModel& m);
#endif  // FEATURE_DISPLAY
