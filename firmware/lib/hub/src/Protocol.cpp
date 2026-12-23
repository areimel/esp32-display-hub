#include "Protocol.h"
#if FEATURE_HUB
#include <ArduinoJson.h>
#include <stdio.h>
#include <string.h>

#include "Sha256.h"

namespace hub {
namespace {
bool isHex(char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'); }
bool isDigit(char c) { return c >= '0' && c <= '9'; }

// Copies a string field of exactly `n` characters that all pass `ok`.
bool field(JsonVariantConst v, char* out, size_t n, bool (*ok)(char)) {
  const char* s = v.as<const char*>();
  if (!s || strlen(s) != n) return false;
  for (size_t i = 0; i < n; ++i)
    if (!ok(s[i])) return false;
  memcpy(out, s, n + 1);
  return true;
}

template <class F>
void build(char* out, const char* type, F fill) {
  JsonDocument doc;
  doc["t"] = type;
  fill(doc);
  serializeJson(doc, out, kMaxReply);
}
}  // namespace

bool parseApp(const char* text, size_t len, AppMessage& out) {
  if (!text || len == 0 || len > kMaxText) return false;
  JsonDocument doc;
  if (deserializeJson(doc, text, len) != DeserializationError::Ok) return false;
  const char* t = doc["t"].as<const char*>();
  if (!t) return false;
  out = AppMessage{};
  static constexpr const char* kNames[] = {"pair", "code", "auth", "brightness", "identify", "unpair", "ping"};
  uint8_t i = 0;
  while (i < 7 && strcmp(t, kNames[i]) != 0) ++i;
  if (i == 7) return false;
  out.type = Msg(i);
  switch (out.type) {
    case Msg::Code: return field(doc["code"], out.code, 6, isDigit);
    case Msg::Auth:
      return field(doc["nonce"], out.nonce, kNonceChars, isHex) &&
             field(doc["proof"], out.proof, kProofChars, isHex);
    case Msg::Brightness: {
      const int value = doc["value"].is<int>() ? doc["value"].as<int>() : 0;
      out.brightness = uint8_t(value);
      return value >= 1 && value <= 255;
    }
    default: return true;
  }
}

size_t rowBytes(const Panel& panel) {
  return panel.mono ? (size_t(panel.w) + 7) / 8 : size_t(panel.w) * 2;
}

const char* parseStrip(const uint8_t* data, size_t len, const Panel& panel, Strip& out) {
  if (len < kStripHeader) return "strip: too short";
  if (data[0] != 1) return "strip: unknown type";
  const auto le16 = [data](int at) { return uint16_t(data[at] | (data[at + 1] << 8)); };
  out = Strip{le16(2), le16(4), le16(6), (data[1] & 1) != 0, data + kStripHeader};
  if (out.rows == 0 || uint32_t(out.y) + out.rows > panel.h) return "strip: bad rows";
  if (len - kStripHeader != size_t(out.rows) * rowBytes(panel)) return "strip: bad size";
  return nullptr;
}

void helloMsg(char* out, const Hello& h) {
  build(out, "hello", [&](JsonDocument& d) {
    d["v"] = kProtocolVersion;
    d["id"] = h.id;
    d["model"] = h.model;
    d["fw"] = h.fw;
    d["w"] = h.panel.w;
    d["h"] = h.panel.h;
    d["round"] = h.panel.round;
    d["mono"] = h.panel.mono;
    d["buttons"] = h.buttons;
    d["paired"] = h.paired;
    d["maxStrip"] = h.maxStrip;
    d["nonce"] = h.nonce;
  });
}
void pairingMsg(char* out, uint32_t expires) {
  build(out, "pairing", [&](JsonDocument& d) { d["expires"] = expires; });
}
void pairedMsg(char* out, const char* token) {
  build(out, "paired", [&](JsonDocument& d) { d["token"] = token; });
}
void readyMsg(char* out, const char* proof) {
  build(out, "ready", [&](JsonDocument& d) { if (proof) d["proof"] = proof; });
}
void deniedMsg(char* out, const char* reason) {
  build(out, "denied", [&](JsonDocument& d) { d["reason"] = reason; });
}
void shownMsg(char* out, uint16_t seq) {
  build(out, "shown", [&](JsonDocument& d) { d["seq"] = seq; });
}
void buttonMsg(char* out, uint8_t index, const char* gesture) {
  build(out, "button", [&](JsonDocument& d) { d["i"] = index; d["g"] = gesture; });
}
void statusMsg(char* out, int battery, bool charging, int rssi) {
  build(out, "status", [&](JsonDocument& d) {
    d["battery"] = battery;
    d["charging"] = charging;
    d["rssi"] = rssi;
  });
}
void pongMsg(char* out) { build(out, "pong", [](JsonDocument&) {}); }
void errorMsg(char* out, const char* msg) {
  build(out, "error", [&](JsonDocument& d) { d["msg"] = msg; });
}

void toHex(const uint8_t* bytes, size_t n, char* out) {
  static constexpr char kDigits[] = "0123456789abcdef";
  for (size_t i = 0; i < n; ++i) {
    out[2 * i] = kDigits[bytes[i] >> 4];
    out[2 * i + 1] = kDigits[bytes[i] & 15];
  }
  out[2 * n] = 0;
}

void linkProof(const char* token, const char* who, const char* displayNonce, const char* appNonce,
               char out[kProofChars + 1]) {
  char text[96];
  const int n = snprintf(text, sizeof text, "%s:%s:%s", who, displayNonce, appNonce);
  uint8_t mac[kShaBytes];
  hmacSha256(reinterpret_cast<const uint8_t*>(token), strlen(token),
             reinterpret_cast<const uint8_t*>(text), size_t(n), mac);
  toHex(mac, sizeof mac, out);
}

bool sameProof(const char* a, const char* b) {
  const size_t n = strlen(a);
  if (strlen(b) != n) return false;
  volatile uint8_t diff = 0;
  for (size_t i = 0; i < n; ++i) diff = diff | uint8_t(a[i] ^ b[i]);
  return diff == 0;
}
}  // namespace hub
#endif  // FEATURE_HUB
