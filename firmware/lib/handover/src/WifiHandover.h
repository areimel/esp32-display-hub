#pragma once
#include <stddef.h>
#include <stdint.h>

// The WiFi network the desktop app writes to flash along with the firmware.
// Format: docs/superpowers/specs/2026-12-27-wifi-at-flash-design.md. Pure, host-tested.
namespace handover {

constexpr size_t kSsidSize = 33, kPassSize = 65;  // with the final 0
// Header, longest name, longest password, CRC: more than this never needs to be read.
constexpr size_t kMaxRecord = 12 + (kSsidSize - 1) + (kPassSize - 1) + 4;

// True, with ssid and pass filled, only for a complete and undamaged record at the start of
// data. Anything may follow it. On false, ssid and pass are left alone.
bool parse(const uint8_t* data, size_t len, char (&ssid)[kSsidSize], char (&pass)[kPassSize]);

}  // namespace handover
