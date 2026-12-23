#include "FaceKit.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

#include "ClockMath.h"
#include "Draw.h"

namespace facekit {
M5Canvas& begin(Display& display) {
  draw::clear(display.canvas(), Theme::BG);
  return display.canvas();
}

bool wide() { return draw::width() >= 300 && draw::width() * 2 >= draw::height() * 3; }

const char* syncText(const Model& m) {
  return (m.wifi == Wifi::Connected || m.wifi == Wifi::Connecting) ? "SYNCING TIME" : "NO WIFI";
}

int centerFit(M5Canvas& c, int y, const char* s, uint16_t color, int maxSize, int spacing) {
  const int size = draw::fitSize(s, draw::width() - 16, maxSize, spacing);
  draw::labelCenter(c, draw::width() / 2, y, s, color, size, spacing);
  return 8 * size;
}

void weatherLine(char* out, size_t cap, const Model& m) {
  snprintf(out, cap, "%d%c %s", (int)lroundf(m.wx.now.temp), m.wx.metric ? 'C' : 'F',
           weather::labelFor(m.wx.now.code));
}

void secondsLine(char* out, size_t cap, const Model& m) {
  if (m.use24) snprintf(out, cap, "%02d", m.local.tm_sec);
  else snprintf(out, cap, "%02d %s", m.local.tm_sec, clockmath::isPm(m.local.tm_hour) ? "PM" : "AM");
}

void fmtBytes(char* out, size_t cap, uint32_t bytes) {
  if (bytes >= 1048576u) {
    snprintf(out, cap, "%u.%u MB", (unsigned)(bytes / 1048576u),
             (unsigned)((bytes % 1048576u) * 10u / 1048576u));
  } else {
    snprintf(out, cap, "%u KB", (unsigned)(bytes / 1024u));
  }
}
}  // namespace facekit
