#include "SystemInfo.h"

#include <Arduino.h>
#include <esp_mac.h>
#include <esp_system.h>

#include "Board.h"

namespace {
const char* flashMode() {
  switch (ESP.getFlashChipMode()) {
    case FM_QIO: return "QIO";
    case FM_QOUT: return "QOUT";
    case FM_DIO: return "DIO";
    case FM_DOUT: return "DOUT";
    case FM_FAST_READ: return "FAST";
    case FM_SLOW_READ: return "SLOW";
    default: return "?";
  }
}

const char* resetReason() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "power on";
    case ESP_RST_EXT: return "external";
    case ESP_RST_SW: return "software";
    case ESP_RST_PANIC: return "panic";
    case ESP_RST_INT_WDT: return "int wdt";
    case ESP_RST_TASK_WDT: return "task wdt";
    case ESP_RST_WDT: return "wdt";
    case ESP_RST_DEEPSLEEP: return "deep sleep";
    case ESP_RST_BROWNOUT: return "brownout";
    case ESP_RST_SDIO: return "sdio";
    default: return "unknown";
  }
}
}  // namespace

void systemInfo(SystemView& out) {
  static bool cached = false;
  static SystemView base;
  if (!cached) {
    cached = true;
    base.chip = ESP.getChipModel();
    base.chipRev = ESP.getChipRevision();
    base.cores = ESP.getChipCores();
    base.cpuMhz = ESP.getCpuFreqMHz();
    base.flashBytes = ESP.getFlashChipSize();
    base.flashHz = ESP.getFlashChipSpeed();
    base.flashMode = flashMode();
    base.sketchBytes = ESP.getSketchSize();
    base.sketchFreeBytes = ESP.getFreeSketchSpace();
    base.psramBytes = ESP.getPsramSize();
    base.resetReason = resetReason();
    uint8_t m[6] = {};
    esp_efuse_mac_get_default(m);
    snprintf(base.mac, sizeof base.mac, "%02X:%02X:%02X:%02X:%02X:%02X", m[0], m[1], m[2], m[3], m[4], m[5]);
  }
  const uint8_t brightness = out.brightness;  // owned by the caller
  out = base;
  out.brightness = brightness;
  out.heapFree = ESP.getFreeHeap();
  out.heapMin = ESP.getMinFreeHeap();
  out.heapMaxBlock = ESP.getMaxAllocHeap();
  out.heapTotal = ESP.getHeapSize();
  out.uptimeSec = millis() / 1000;
#if BOARD_TOUCH_PADS > 0
  out.touchRaw = board::touchPadRaw(0);
  out.touchBaseline = board::touchPadBaseline(0);
#endif
}
