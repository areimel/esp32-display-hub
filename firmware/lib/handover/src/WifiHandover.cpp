#include "WifiHandover.h"

#include <string.h>

namespace handover {
namespace {
constexpr char kMagic[] = "DHUBWIFI";
constexpr size_t kMagicLen = sizeof kMagic - 1, kHeader = 12, kCrcLen = 4;
constexpr uint8_t kVersion = 1;

uint32_t crc32(const uint8_t* data, size_t len) {  // IEEE, bit by bit: it runs once per boot
  uint32_t crc = 0xFFFFFFFF;
  for (size_t i = 0; i < len; ++i) {
    crc ^= data[i];
    for (int bit = 0; bit < 8; ++bit) crc = (crc >> 1) ^ (0xEDB88320 & (0u - (crc & 1)));
  }
  return ~crc;
}

uint32_t le32(const uint8_t* p) {
  return uint32_t(p[0]) | uint32_t(p[1]) << 8 | uint32_t(p[2]) << 16 | uint32_t(p[3]) << 24;
}
}  // namespace

bool parse(const uint8_t* data, size_t len, char (&ssid)[kSsidSize], char (&pass)[kPassSize]) {
  if (len < kHeader || memcmp(data, kMagic, kMagicLen) != 0) return false;
  const size_t ssidLen = data[9], passLen = data[10];
  if (data[8] != kVersion || data[11] != 0) return false;
  if (ssidLen < 1 || ssidLen >= kSsidSize) return false;
  if (passLen != 0 && (passLen < 8 || passLen >= kPassSize)) return false;
  const size_t body = kHeader + ssidLen + passLen;
  if (len < body + kCrcLen || crc32(data, body) != le32(data + body)) return false;
  if (memchr(data + kHeader, 0, ssidLen + passLen)) return false;
  memcpy(ssid, data + kHeader, ssidLen);
  ssid[ssidLen] = 0;
  memcpy(pass, data + kHeader + ssidLen, passLen);
  pass[passLen] = 0;
  return true;
}

}  // namespace handover
