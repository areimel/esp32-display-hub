#pragma once
#include "Model.h"

// Open-Meteo current conditions, fetched by a background task on core 0.
// Never starts when weather is disabled or no location is configured.
namespace weather {
void begin();
void requestRefresh();              // wake the task now (ignored while a fetch is running)
void snapshot(WeatherView& out);    // thread-safe copy; fills ageSec from millis()

// On an ESP32 without PSRAM the frame buffer and a TLS handshake do not fit in RAM together (an
// ESP32-S3 usually has room: roomForBoth() in Weather.cpp). Then, before each fetch, the task raises wantsMemory(); main suspends the display and calls memoryFreed().
// wantsMemory() drops when the fetch ends, and main resumes the display.
bool wantsMemory();
void memoryFreed();
}  // namespace weather
