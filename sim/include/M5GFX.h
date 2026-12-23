#pragma once
#define __M5GFX_H__  // the real M5GFX.h becomes a no-op; this header is force-included (-include)
// Host-only stand-in for M5GFX.h. The real M5GFX class needs M5GFX.cpp (board
// autodetect, SDL or hardware), which the sim build excludes. This keeps only what
// the display code uses from the library's software renderer: M5Canvas (sprites,
// fonts, PNG encoder). The panel is a display::Screen implemented in PngScreen.h.
#include "lgfx/v1/gitTagVersion.h"
#include "lgfx/v1/platforms/device.hpp"
#include "lgfx/v1/platforms/common.hpp"
#include "lgfx/v1/LGFXBase.hpp"
#include "lgfx/v1/LGFX_Sprite.hpp"
#include "lgfx/v1/LGFX_Button.hpp"

namespace m5gfx {
class M5Canvas : public lgfx::LGFX_Sprite {
 public:
  M5Canvas() : LGFX_Sprite() {}
  M5Canvas(LovyanGFX* parent) : LGFX_Sprite(parent) {}
};

}  // namespace m5gfx

using M5Canvas = m5gfx::M5Canvas;
