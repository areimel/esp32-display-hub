// The firmware half of packages/core/protocol-vectors.json; the app's tests read the same file.
#include <ArduinoJson.h>
#include <stdio.h>
#include <unity.h>

#include <string>
#include <vector>

#include "HeaderScan.h"
#include "Protocol.h"
#include "Sha256.h"

using namespace hub;

namespace {
JsonDocument vectors;

std::vector<uint8_t> unhex(const char* s) {
  std::vector<uint8_t> out;
  for (; s[0] && s[1]; s += 2) {
    unsigned v = 0;
    sscanf(s, "%2x", &v);
    out.push_back(uint8_t(v));
  }
  return out;
}

bool parse(const std::string& s, AppMessage& m) { return parseApp(s.c_str(), s.size(), m); }

void test_vectors_load() {
  FILE* f = fopen(HUB_VECTORS, "rb");
  TEST_ASSERT_NOT_NULL_MESSAGE(f, HUB_VECTORS);
  std::string text;
  char buf[512];
  for (size_t n; (n = fread(buf, 1, sizeof buf, f)) > 0;) text.append(buf, n);
  fclose(f);
  TEST_ASSERT_TRUE(deserializeJson(vectors, text) == DeserializationError::Ok);
}

void test_app_messages() {
  const char* order[] = {"pair", "code", "auth", "brightness", "identify", "unpair", "ping"};
  int n = 0;
  for (JsonVariantConst v : vectors["appMessages"].as<JsonArrayConst>()) {
    std::string text;
    serializeJson(v, text);
    AppMessage m;
    TEST_ASSERT_TRUE_MESSAGE(parse(text, m), text.c_str());
    TEST_ASSERT_EQUAL_STRING(order[int(m.type)], v["t"].as<const char*>());
    if (m.type == Msg::Code) TEST_ASSERT_EQUAL_STRING(v["code"].as<const char*>(), m.code);
    if (m.type == Msg::Auth) {
      TEST_ASSERT_EQUAL_STRING(v["nonce"].as<const char*>(), m.nonce);
      TEST_ASSERT_EQUAL_STRING(v["proof"].as<const char*>(), m.proof);
    }
    if (m.type == Msg::Brightness) TEST_ASSERT_EQUAL(v["value"].as<int>(), m.brightness);
    ++n;
  }
  TEST_ASSERT_EQUAL(7, n);
}

void test_bad_app_messages() {
  AppMessage m;
  for (JsonVariantConst v : vectors["badAppMessages"].as<JsonArrayConst>()) {
    const char* s = v.as<const char*>();
    TEST_ASSERT_FALSE_MESSAGE(parse(s, m), s);
  }
  TEST_ASSERT_FALSE(parse("{\"t\":\"brightness\",\"value\":1.5}", m));
  TEST_ASSERT_FALSE(parse("{\"t\":\"ping\",\"x\":\"" + std::string(kMaxText, 'a') + "\"}", m));
}

void test_device_messages() {
  char out[kMaxReply];
  int n = 0;
  for (JsonVariantConst v : vectors["deviceMessages"].as<JsonArrayConst>()) {
    const std::string t = v["t"].as<const char*>();
    if (t == "hello") {
      const Panel panel{v["w"], v["h"], v["round"], v["mono"]};
      helloMsg(out, {v["id"], v["model"], v["fw"], panel, v["buttons"], v["paired"], v["maxStrip"], v["nonce"]});
    } else if (t == "pairing") pairingMsg(out, v["expires"]);
    else if (t == "paired") pairedMsg(out, v["token"]);
    else if (t == "ready") readyMsg(out, v["proof"].as<const char*>());
    else if (t == "denied") deniedMsg(out, v["reason"]);
    else if (t == "shown") shownMsg(out, v["seq"]);
    else if (t == "button") buttonMsg(out, v["i"], v["g"]);
    else if (t == "status") statusMsg(out, v["battery"], v["charging"], v["rssi"]);
    else if (t == "pong") pongMsg(out);
    else if (t == "error") errorMsg(out, v["msg"]);
    else TEST_FAIL_MESSAGE(t.c_str());
    JsonDocument made;
    TEST_ASSERT_TRUE(deserializeJson(made, static_cast<const char*>(out)) == DeserializationError::Ok);
    TEST_ASSERT_TRUE_MESSAGE(made.as<JsonVariantConst>() == v, out);
    ++n;
  }
  TEST_ASSERT_TRUE(n >= 11);
}

void test_longest_hello_fits() {
  char out[kMaxReply];
  const std::string name(64, 'm'), nonce(32, 'f');
  helloMsg(out, {"ffffffffffff", name.c_str(), name.c_str(), {65535, 65535, false, false}, 255, false,
                 4294967295u, nonce.c_str()});
  TEST_ASSERT_EQUAL('}', out[strlen(out) - 1]);
}

void test_strips() {
  int good = 0, bad = 0;
  for (JsonVariantConst v : vectors["strips"].as<JsonArrayConst>()) {
    const auto bytes = unhex(v["hex"]);
    const Panel panel{v["w"], v["h"], false, v["format"] == "mono1"};
    Strip s;
    TEST_ASSERT_NULL(parseStrip(bytes.data(), bytes.size(), panel, s));
    TEST_ASSERT_EQUAL(v["seq"].as<int>(), s.seq);
    TEST_ASSERT_EQUAL(v["y"].as<int>(), s.y);
    TEST_ASSERT_EQUAL(v["rows"].as<int>(), s.rows);
    TEST_ASSERT_EQUAL(v["last"].as<bool>(), s.last);
    TEST_ASSERT_EQUAL_PTR(bytes.data() + kStripHeader, s.pixels);
    ++good;
  }
  for (JsonVariantConst v : vectors["badStrips"].as<JsonArrayConst>()) {
    const auto bytes = unhex(v["hex"]);
    const Panel panel{v["w"], v["h"], false, v["format"] == "mono1"};
    Strip s;
    TEST_ASSERT_NOT_NULL_MESSAGE(parseStrip(bytes.data(), bytes.size(), panel, s), v["name"].as<const char*>());
    ++bad;
  }
  TEST_ASSERT_EQUAL(2, good);
  TEST_ASSERT_EQUAL(7, bad);
}

void test_proofs() {
  const JsonVariantConst v = vectors["proof"];
  char out[kProofChars + 1];
  linkProof(v["token"], "app", v["displayNonce"], v["appNonce"], out);
  TEST_ASSERT_EQUAL_STRING(v["app"].as<const char*>(), out);
  TEST_ASSERT_TRUE(sameProof(out, v["app"]));
  linkProof(v["token"], "display", v["displayNonce"], v["appNonce"], out);
  TEST_ASSERT_EQUAL_STRING(v["display"].as<const char*>(), out);
  TEST_ASSERT_FALSE(sameProof(out, v["app"]));
  TEST_ASSERT_FALSE(sameProof(out, "b3f6"));
}

// RFC 4231 case 2, and a message long enough to span several blocks.
void test_hmac() {
  uint8_t mac[kShaBytes];
  char hex[2 * kShaBytes + 1];
  const char* data = "what do ya want for nothing?";
  hmacSha256(reinterpret_cast<const uint8_t*>("Jefe"), 4, reinterpret_cast<const uint8_t*>(data), strlen(data), mac);
  toHex(mac, sizeof mac, hex);
  TEST_ASSERT_EQUAL_STRING("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843", hex);
  const std::string key(20, '\xaa'), block(50, '\xdd');  // RFC 4231 case 3
  hmacSha256(reinterpret_cast<const uint8_t*>(key.data()), key.size(),
             reinterpret_cast<const uint8_t*>(block.data()), block.size(), mac);
  toHex(mac, sizeof mac, hex);
  TEST_ASSERT_EQUAL_STRING("773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe", hex);
}

bool scan(const std::string& request, size_t chunk) {
  HeaderScan s;
  for (size_t i = 0; i < request.size(); i += chunk)
    if (!s.feed(request.data() + i, std::min(chunk, request.size() - i))) return false;
  return true;
}

void test_origin_is_seen_in_any_chunking() {
  const std::string plain = "GET /ws HTTP/1.1\r\nHost: a\r\nX-Origin: b\r\nSec-WebSocket-Origin: c\r\n\r\n";
  const std::string web = "GET /ws HTTP/1.1\r\nHost: a\r\nORIGIN: http://evil\r\n\r\n";
  for (size_t chunk : {1, 3, 7, 1000}) {
    TEST_ASSERT_TRUE(scan(plain, chunk));
    TEST_ASSERT_FALSE(scan(web, chunk));
    TEST_ASSERT_FALSE(scan(plain + web, chunk));
  }
}
}  // namespace

void setUp() {}
void tearDown() {}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_vectors_load);
  RUN_TEST(test_app_messages);
  RUN_TEST(test_bad_app_messages);
  RUN_TEST(test_device_messages);
  RUN_TEST(test_longest_hello_fits);
  RUN_TEST(test_strips);
  RUN_TEST(test_proofs);
  RUN_TEST(test_hmac);
  RUN_TEST(test_origin_is_seen_in_any_chunking);
  return UNITY_END();
}
