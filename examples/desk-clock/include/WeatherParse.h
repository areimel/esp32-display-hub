#pragma once
// Open-Meteo /v1/forecast response parser. Host-testable (ArduinoJson only).
#include <ArduinoJson.h>
#include <stddef.h>

namespace weather {

struct Now {
  bool valid = false;
  float temp = 0, tempMax = 0, tempMin = 0, wind = 0;
  int humidity = 0, code = -1;
};

// Returns false and leaves `out` untouched when `current` is missing or malformed.
// A missing `daily` block is fine: max and min fall back to the current temperature.
inline bool parse(const char* json, size_t len, Now& out) {
  if (!json || len == 0) return false;
  JsonDocument filter;
  JsonObject cf = filter["current"].to<JsonObject>();
  cf["temperature_2m"] = true;
  cf["relative_humidity_2m"] = true;
  cf["weather_code"] = true;
  cf["wind_speed_10m"] = true;
  filter["daily"]["temperature_2m_max"][0] = true;
  filter["daily"]["temperature_2m_min"][0] = true;

  JsonDocument doc;
  if (deserializeJson(doc, json, len, DeserializationOption::Filter(filter))) return false;

  JsonObjectConst cur = doc["current"];
  if (cur.isNull()) return false;
  JsonVariantConst t = cur["temperature_2m"], h = cur["relative_humidity_2m"],
                   c = cur["weather_code"], w = cur["wind_speed_10m"];
  if (!t.is<float>() || !h.is<float>() || !c.is<int>() || !w.is<float>()) return false;

  Now n;
  n.temp = t.as<float>();
  n.humidity = (int)(h.as<float>() + 0.5f);
  n.code = c.as<int>();
  n.wind = w.as<float>();
  JsonVariantConst mx = doc["daily"]["temperature_2m_max"][0];
  JsonVariantConst mn = doc["daily"]["temperature_2m_min"][0];
  n.tempMax = mx.is<float>() ? mx.as<float>() : n.temp;
  n.tempMin = mn.is<float>() ? mn.as<float>() : n.temp;
  n.valid = true;
  out = n;
  return true;
}

}  // namespace weather
