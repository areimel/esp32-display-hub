// The firmware half of wifi-handover-vectors.json; the app's tests read the same file.
#include <ArduinoJson.h>
#include <stdio.h>
#include <unity.h>

#include <string>
#include <vector>

#include "WifiHandover.h"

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

struct Network {
  char ssid[handover::kSsidSize] = "";
  char pass[handover::kPassSize] = "";
  bool parse(const std::vector<uint8_t>& data) {
    return handover::parse(data.data(), data.size(), ssid, pass);
  }
};

void expectNetwork(const std::vector<uint8_t>& data, JsonVariantConst v) {
  const char* name = v["name"].as<const char*>();
  Network n;
  TEST_ASSERT_TRUE_MESSAGE(n.parse(data), name);
  TEST_ASSERT_EQUAL_STRING_MESSAGE(v["ssid"].as<const char*>(), n.ssid, name);
  TEST_ASSERT_EQUAL_STRING_MESSAGE(v["password"].as<const char*>(), n.pass, name);
}

void test_vectors_load() {
  FILE* f = fopen(HANDOVER_VECTORS, "rb");
  TEST_ASSERT_NOT_NULL_MESSAGE(f, HANDOVER_VECTORS);
  std::string text;
  char buf[512];
  for (size_t n; (n = fread(buf, 1, sizeof buf, f)) > 0;) text.append(buf, n);
  fclose(f);
  TEST_ASSERT_TRUE(deserializeJson(vectors, text) == DeserializationError::Ok);
  TEST_ASSERT_TRUE(vectors["valid"].size() > 0);
  TEST_ASSERT_TRUE(vectors["invalid"].size() > 0);
}

void test_valid_records() {
  for (JsonVariantConst v : vectors["valid"].as<JsonArrayConst>())
    expectNetwork(unhex(v["hex"].as<const char*>()), v);
}

void test_valid_records_padded_to_a_sector() {
  for (JsonVariantConst v : vectors["valid"].as<JsonArrayConst>()) {
    std::vector<uint8_t> sector = unhex(v["hex"].as<const char*>());
    sector.resize(4096, 0xFF);
    expectNetwork(sector, v);
    sector.resize(handover::kMaxRecord);  // all the firmware reads
    expectNetwork(sector, v);
  }
}

void test_invalid_records() {
  for (JsonVariantConst v : vectors["invalid"].as<JsonArrayConst>()) {
    std::vector<uint8_t> data = unhex(v["hex"].as<const char*>());
    Network n;
    TEST_ASSERT_FALSE_MESSAGE(n.parse(data), v["name"].as<const char*>());
    data.resize(4096, 0xFF);
    TEST_ASSERT_FALSE_MESSAGE(n.parse(data), v["name"].as<const char*>());
    TEST_ASSERT_EQUAL_STRING("", n.ssid);
    TEST_ASSERT_EQUAL_STRING("", n.pass);
  }
}

void test_every_truncation_is_rejected() {
  for (JsonVariantConst v : vectors["valid"].as<JsonArrayConst>()) {
    std::vector<uint8_t> data = unhex(v["hex"].as<const char*>());
    while (!data.empty()) {
      data.pop_back();
      Network n;
      TEST_ASSERT_FALSE_MESSAGE(n.parse(data), v["name"].as<const char*>());
    }
  }
}
}  // namespace

void setUp() {}
void tearDown() {}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_vectors_load);
  RUN_TEST(test_valid_records);
  RUN_TEST(test_valid_records_padded_to_a_sector);
  RUN_TEST(test_invalid_records);
  RUN_TEST(test_every_truncation_is_rejected);
  return UNITY_END();
}
