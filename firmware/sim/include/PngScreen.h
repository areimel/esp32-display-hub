#pragma once
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string>

#include <Arduino.h>  // test/stubs: fakeMillis, delay()
#include "Display.h"

// The simulated panel: show() encodes the canvas it is handed as a PNG. On a round
// panel everything outside the circle is painted mid-grey so clipping is visible.
class PngScreen : public display::Screen {
 public:
  std::string path;  // set before each show()
  bool ok = true;

  void show(M5Canvas& canvas) override {
    const int w = canvas.width(), h = canvas.height();
    size_t len = 0;
    void* png = nullptr;
    if (!round) {
      png = canvas.createPng(&len, 0, 0, w, h);
    } else {
      lgfx::LGFX_Sprite masked;
      masked.setColorDepth(canvas.getColorDepth());
      masked.createSprite(w, h);
      canvas.pushSprite(&masked, 0, 0);
      const float r = w / 2.0f;
      for (int y = 0; y < h; ++y) {
        const float dy = y + 0.5f - r;
        const float half = dy * dy >= r * r ? 0 : sqrtf(r * r - dy * dy);
        const int x0 = int(ceilf(r - half - 0.5f)), x1 = int(floorf(r + half - 0.5f));
        masked.fillRect(0, y, x0 > 0 ? x0 : 0, 1, kOutside);
        masked.fillRect(x1 + 1, y, w - x1 - 1, 1, kOutside);
      }
      png = masked.createPng(&len, 0, 0, w, h);
    }
    FILE* f = png ? fopen(path.c_str(), "wb") : nullptr;
    ok &= f && fwrite(png, 1, len, f) == len;
    if (f) fclose(f);
    free(png);
  }

 private:
  static constexpr uint16_t kOutside = 0x8410;  // mid-grey RGB565
};

// What every sim program is told on its command line, and the panel it describes.
//   program <board-id> <width> <height> <round 0|1> <mono 0|1> <outdir>
struct SimRun {
  PngScreen screen;
  Display display;
  std::string prefix;  // <outdir>/<board-id>

  bool begin(int argc, char** argv) {
    if (argc != 7) {
      fprintf(stderr, "usage: %s <board-id> <width> <height> <round 0|1> <mono 0|1> <outdir>\n", argv[0]);
      return false;
    }
    prefix = std::string(argv[6]) + "/" + argv[1];
    const int w = atoi(argv[2]), h = atoi(argv[3]);
    if (w <= 0 || h <= 0) return false;
    screen.width = int16_t(w);
    screen.height = int16_t(h);
    screen.round = atoi(argv[4]) != 0;
    screen.mono = atoi(argv[5]) != 0;
    screen.path = prefix + "-init.png";  // begin() shows the blank canvas; discarded below
    display.begin(screen, 128);
    remove(screen.path.c_str());
    return true;
  }

  // Name the file, draw, then let the mono push interval elapse and tick().
  template <typename Draw> void shot(const char* name, Draw&& draw) {
    screen.path = prefix + "-" + name + ".png";
    draw();
    fakeMillis += 2500;
    display.tick(fakeMillis);
  }
};
