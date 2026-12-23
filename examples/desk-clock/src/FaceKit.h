#pragma once
// Small helpers shared by the desk-clock faces, plus the face table entries.
#include <stddef.h>
#include <stdint.h>

#include "Face.h"
#include "Theme.h"
#include "WeatherCodes.h"

extern const Face kFaceDigital, kFaceAnalog, kFaceWord, kFaceBinary, kFaceWeather, kFaceStatus,
    kFaceAbout;

namespace facekit {
M5Canvas& begin(Display& display);  // clears the canvas to the background and returns it
// Room to put things side by side (320x170). Squarer and smaller panels keep the stacked layouts.
bool wide();
// "SYNCING TIME" once WiFi is up or coming up, "NO WIFI" otherwise (shown until the first NTP sync).
const char* syncText(const Model& m);
// Draws `s` centred at the largest size in 1..maxSize that fits the width; returns the text height.
int centerFit(M5Canvas& c, int y, const char* s, uint16_t color, int maxSize, int spacing = 1);
// "72F PART CLOUDY"; call only when m.wx.now.valid.
void weatherLine(char* out, size_t cap, const Model& m);
// "36 AM", or "36" on a 24 h clock; call only when m.timeValid.
void secondsLine(char* out, size_t cap, const Model& m);
void fmtBytes(char* out, size_t cap, uint32_t bytes);  // "512 KB" / "1.5 MB"
// Simple vector icon inside the square of side `size` centred on (cx, cy).
void weatherIcon(M5Canvas& c, weather::Icon icon, int cx, int cy, int size);
}  // namespace facekit
