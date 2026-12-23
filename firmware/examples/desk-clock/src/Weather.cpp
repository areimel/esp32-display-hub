#include "Weather.h"

#include <Arduino.h>
#include <HTTPClient.h>
#include <NetworkClientSecure.h>
#include <WiFi.h>

#include <atomic>

#include "Log.h"
#include "generated_config.h"

namespace weather {
namespace {
constexpr uint32_t kStackBytes = 10240;   // TLS handshake needs ~8 KB; high-water mark is logged
constexpr uint32_t kRetryMs = 60000;
constexpr uint32_t kHttpTimeoutMs = 10000;
constexpr size_t kBodyMax = 4096;
constexpr uint32_t kMemoryWaitMs = 2000;  // how long to wait for main to free the frame buffer

portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
Now now_;
bool fetching_ = false, failed_ = false;
uint32_t fetchedAt_ = 0;
TaskHandle_t task_ = nullptr;
std::atomic<bool> wantMemory_{false}, memoryFreed_{false};

// An ESP32-S3 without PSRAM has room for both when this much heap is free: with a 320x170 frame
// buffer it had 103 KB before a fetch and never less than 44 KB during one (2026-12-23).
bool roomForBoth() {
#if CONFIG_IDF_TARGET_ESP32S3
  if (ESP.getFreeHeap() >= 90 * 1024) return true;
#endif
  return ESP.getPsramSize() > 0;
}

// Ask main to free the frame buffer, unless there is room for both, and wait briefly for it.
void borrowMemory() {
  if (roomForBoth()) return;
  memoryFreed_ = false;
  wantMemory_ = true;
  const uint32_t start = millis();
  while (!memoryFreed_ && millis() - start < kMemoryWaitMs) delay(10);
}

void returnMemory() {
  wantMemory_ = false;
  memoryFreed_ = false;
}

bool fetch(Now& out) {
  NetworkClientSecure client;
  // Built-in Arduino-ESP32 CA bundle (validates the server chain; no pinned cert to expire).
  client.useBuiltinCACertBundle();
  HTTPClient http;
  http.useHTTP10(true);  // plain body: the reader below does not decode chunked transfer
  http.setConnectTimeout(kHttpTimeoutMs);
  http.setTimeout(kHttpTimeoutMs);
  char url[320];
  snprintf(url, sizeof url,
           "https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s"
           "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m"
           "&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto"
           "&temperature_unit=%s&wind_speed_unit=%s",
           AppConfig::WEATHER_LAT, AppConfig::WEATHER_LON,
           AppConfig::WEATHER_METRIC ? "celsius" : "fahrenheit", AppConfig::WEATHER_METRIC ? "kmh" : "mph");
  if (!http.begin(client, url)) return false;  // the URL holds the location: never logged
  const int status = http.GET();
  bool ok = false;
  if (status == HTTP_CODE_OK) {
    static char body[kBodyMax + 1];
    NetworkClient& s = http.getStream();
    size_t n = 0;
    const uint32_t start = millis();
    while (n < kBodyMax && millis() - start < kHttpTimeoutMs && (http.connected() || s.available())) {
      const int got = s.readBytes(body + n, min<size_t>(kBodyMax - n, 512));
      if (got > 0) n += got;
      else if (!s.available()) delay(10);
    }
    body[n] = 0;
      ok = parse(body, n, out);
  }
  http.end();
  LOG_I("weather: HTTP %d, %s", status, ok ? "ok" : "failed");
  return ok;
}

void run(void*) {
  bool logged = false;
  uint32_t waitMs = 0;  // first fetch as soon as WiFi is up
  for (;;) {
    ulTaskNotifyTake(pdTRUE, pdMS_TO_TICKS(waitMs));
    if (WiFi.status() != WL_CONNECTED) {
      waitMs = 2000;  // poll for the connection
      continue;
    }
    portENTER_CRITICAL(&mux);
    fetching_ = true;
    portEXIT_CRITICAL(&mux);
    Now n;
    borrowMemory();
    const bool ok = fetch(n);
    returnMemory();
    portENTER_CRITICAL(&mux);
    fetching_ = false;
    failed_ = !ok;
    if (ok) {
      now_ = n;
      fetchedAt_ = millis();
    }
    portEXIT_CRITICAL(&mux);
    if (!logged) {
      logged = true;
      LOG_I("weather: task stack high-water %u of %u bytes free", (unsigned)uxTaskGetStackHighWaterMark(nullptr),
            (unsigned)kStackBytes);
    }
    waitMs = ok ? AppConfig::WEATHER_REFRESH_MIN * 60000UL : kRetryMs;
  }
}
}  // namespace

void begin() {
  if (!AppConfig::WEATHER_ENABLED || !AppConfig::WEATHER_HAS_LOCATION) return;
  xTaskCreatePinnedToCore(run, "weather", kStackBytes, nullptr, 1, &task_, 0);
}

bool wantsMemory() { return wantMemory_; }
void memoryFreed() { memoryFreed_ = true; }

void requestRefresh() {
  if (task_) xTaskNotifyGive(task_);
}

void snapshot(WeatherView& out) {
  out.enabled = AppConfig::WEATHER_ENABLED;
  out.hasLocation = AppConfig::WEATHER_HAS_LOCATION;
  out.metric = AppConfig::WEATHER_METRIC;
  portENTER_CRITICAL(&mux);
  out.fetching = fetching_;
  out.failed = failed_;
  out.now = now_;
  const uint32_t at = fetchedAt_;
  portEXIT_CRITICAL(&mux);
  out.ageSec = out.now.valid ? (millis() - at) / 1000 : 0;
}
}  // namespace weather
