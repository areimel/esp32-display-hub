#pragma once
#include <stdint.h>

#include "Display.h"
#include "Model.h"

#if !FEATURE_DISPLAY
#error "The desk clock needs display.enabled on a board with a display"
#endif

// One screen of the desk clock. draw() renders the whole canvas from the model and
// pushes it; action() runs on a long press and only sets request flags on the model.
// Faces draw through draw:: logical units (Draw.h) so they scale to any panel.
struct Face {
  const char* name;
  void (*draw)(Display& display, const Model& model);
  void (*action)(Model& model);  // may be nullptr
};

// Defined in Faces.cpp, in tap order: digital, analog, word, binary, weather, status, about.
extern const Face kFaces[];
extern const uint8_t kFaceCount;
