#include "HubView.h"
#if FEATURE_DISPLAY
#include <stdio.h>

#include "Draw.h"
#include "Theme.h"
#include "generated_config.h"

namespace {
using namespace Theme;
using namespace draw;

constexpr int kTop = 22;  // below the header rule

bool tall() { return height() >= 200; }
int bodyBottom() { return height() - 21; }  // above the footer rule

// Lines `text` needs when wrapped on spaces (and at '\n') to `cols` characters; draws them when
// `c` is set.
int wrap(M5Canvas* c, const char* text, int cols, int y, int size, uint16_t color) {
  char line[64];
  const int limit = cols < int(sizeof line) - 1 ? cols : int(sizeof line) - 1;
  int lines = 0;
  while (*text) {
    int n = int(strcspn(text, "\n"));
    if (n > limit) {
      n = limit;
      while (n > 0 && text[n] != ' ') --n;
      if (n == 0) n = limit;  // a word longer than the line
    }
    memcpy(line, text, size_t(n));
    line[n] = 0;
    if (c) labelCenter(*c, width() / 2, y + lines * (8 * size + 4), line, color, size, 0);
    text += n;
    while (*text == ' ' || *text == '\n') ++text;
    ++lines;
  }
  return lines;
}

// Eyebrow, headline and wrapped detail, centred as one block in the body.
void message(M5Canvas& c, const char* eyebrow, const char* headline, const char* detail,
             uint16_t eyebrowColor, uint16_t ink, int maxBig = 0) {
  const int w = width();
  const int small = tall() ? 2 : 1;
  const int big = fitSize(headline, w - 20, maxBig ? maxBig : tall() ? 5 : 3, 1);
  const int cols = (w - 20) / (6 * small);
  const int lines = wrap(nullptr, detail, cols, 0, small, ink);
  const int total = 8 * small + 8 + 8 * big + 10 + lines * (8 * small + 4) - 4;
  int y = kTop + (bodyBottom() - kTop - total) / 2;
  labelCenter(c, w / 2, y, eyebrow, eyebrowColor, small, 1);
  y += 8 * small + 8;
  labelCenter(c, w / 2, y, headline, ink, big, 1);
  wrap(&c, detail, cols, y + 8 * big + 10, small, ink == BG ? BG : DIM);
}

// Six digits as large as the panel allows, in two groups so they are easy to carry to the app.
void pairing(M5Canvas& c, const char* code) {
  const int w = width();
  const int small = tall() ? 2 : 1;
  const int hint = wrap(nullptr, "Enter it in Display Hub", (w - 8) / (6 * small), 0, small, DIM);
  const int around = (1 + hint) * (8 * small) + 4 * (hint - 1) + 20;  // eyebrow, hint and gaps
  const int across = (w - 8) / 39;          // 6 cells of 6 and a gap of 3
  const int down = (bodyBottom() - kTop - around) / 8;
  const int size = across < down ? across : down;
  int y = kTop + (bodyBottom() - kTop - around - 8 * size) / 2;
  labelCenter(c, w / 2, y, "PAIRING CODE", ACCENT, small, 1);
  y += 8 * small + 10;
  char group[4] = {code[0], code[1], code[2], 0};
  int x = (w - 38 * size) / 2;
  label(c, x, y, group, INK, size, 0);
  memcpy(group, code + 3, 3);
  label(c, x + 21 * size, y, group, INK, size, 0);
  wrap(&c, "Enter it in Display Hub", (w - 8) / (6 * small), y + 8 * size + 10, small, DIM);
}

void chrome(Display& display, const HubModel& m) {
  M5Canvas& c = display.canvas();
  const int w = width(), h = height();
  clear(c, BG);
  display.header(AppConfig::PROJECT_NAME, nullptr, m.battery, m.charging);
  hline(c, 8, 18, w - 16, LINE);
  hline(c, 8, h - 17, w - 16, LINE);
  const int left = textWidth(BOARD_LABEL, 1, 0), right = textWidth(FIRMWARE_VERSION, 1, 0);
  label(c, 8, h - 11, BOARD_LABEL, DIM, 1, 0);
  // A long board name keeps the footer to itself.
  if (left + right + 24 <= w) labelRight(c, w - 8, h - 11, FIRMWARE_VERSION, DIM, 1, 0);
}

// The whole panel in the accent colour, so it stands out across a room.
void identify(M5Canvas& c, const HubModel& m) {
  clear(c, ACCENT);
  const size_t n = strlen(m.id);
  char tail[5];
  upper(tail, sizeof tail, m.id + (n > 4 ? n - 4 : 0));
  message(c, "THIS IS", tail, BOARD_LABEL, BG, BG, tall() ? 9 : 6);
}
}  // namespace

void drawHub(Display& display, const HubModel& m) {
  if (m.screen == HubScreen::None) return;
  M5Canvas& c = display.canvas();
  if (m.screen == HubScreen::Identify) {
    identify(c, m);
    display.push();
    return;
  }
  chrome(display, m);
  char detail[40];
  switch (m.screen) {
    case HubScreen::Setup:
      message(c, "WIFI SETUP NEEDED", "CONNECT USB",
              "Open Display Hub and connect this display by USB", ACCENT, INK);
      break;
    case HubScreen::Connecting:
      message(c, "WIFI", "CONNECTING", "Joining your network", ACCENT, INK);
      break;
    case HubScreen::Waiting:
      snprintf(detail, sizeof detail, "Waiting for the app\nID %s", m.id);
      message(c, "READY", m.ip[0] ? m.ip : "--", detail, ACCENT, INK);
      break;
    case HubScreen::Pairing: pairing(c, m.code); break;
    case HubScreen::Updating:
      message(c, "OVER THE AIR", "UPDATING", "Do not unplug the display", ACCENT, INK);
      break;
    default: break;
  }
  display.push();
}
#endif  // FEATURE_DISPLAY
