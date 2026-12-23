#pragma once
#include <stdint.h>
#include <time.h>

#include "WeatherParse.h"

// Plain description of everything a face may show. main.cpp fills it each loop;
// faces only read it (draw) or flip a request flag (action). No hardware here.

enum class Wifi : uint8_t { Off, NoCredentials, Connecting, Connected };

struct WeatherView {
  bool enabled = false;      // AppConfig::WEATHER_ENABLED
  bool hasLocation = false;  // AppConfig::WEATHER_HAS_LOCATION
  bool metric = false;       // AppConfig::WEATHER_METRIC
  bool fetching = false;     // a request is in flight
  bool failed = false;       // the last attempt failed (now keeps the last good data)
  uint32_t ageSec = 0;       // seconds since `now` was fetched; meaningless until now.valid
  weather::Now now;          // last good reading
};

struct SystemView {          // the About face's numbers, refreshed by main about once a second
  const char* chip = "";     // ESP.getChipModel()
  uint8_t chipRev = 0, cores = 0;
  uint16_t cpuMhz = 0;
  uint32_t flashBytes = 0, flashHz = 0;
  const char* flashMode = "";
  uint32_t sketchBytes = 0, sketchFreeBytes = 0;  // app size, free space in the OTA slot
  uint32_t heapFree = 0, heapMin = 0, heapMaxBlock = 0, heapTotal = 0;
  uint32_t psramBytes = 0;   // 0 = none
  char mac[18] = "";
  const char* resetReason = "";
  uint32_t uptimeSec = 0;
  int touchRaw = -1, touchBaseline = -1;  // -1 = board has no touch pad
  uint8_t brightness = 0;
};

struct Model {
  // Time
  bool timeValid = false;   // false until the first NTP sync
  struct tm local = {};     // valid only when timeValid
  bool use24 = false;       // persisted; long press on a clock face toggles it

  // Network
  Wifi wifi = Wifi::Off;
  char ip[16] = "";
  char ssid[33] = "";
  int rssi = 0;

  WeatherView wx;
  SystemView sys;

  // Requests a face's action() sets; main.cpp consumes and clears them.
  bool toggle24 = false;
  bool refreshWeather = false;
  bool cycleBrightness = false;
};
