#include "WeatherCodes.h"
#include "WeatherParse.h"
#include <string.h>
#include <unity.h>

using namespace weather;

void setUp() {}
void tearDown() {}

static const char kJson[] =
    "{\"latitude\":40.710335,\"longitude\":-73.99307,\"generationtime_ms\":0.05,"
    "\"utc_offset_seconds\":-18000,\"timezone\":\"America/New_York\","
    "\"timezone_abbreviation\":\"GMT-5\",\"elevation\":32.0,"
    "\"current_units\":{\"time\":\"iso8601\",\"interval\":\"seconds\","
    "\"temperature_2m\":\"°F\",\"relative_humidity_2m\":\"%\",\"weather_code\":\"wmo code\","
    "\"wind_speed_10m\":\"mp/h\"},"
    "\"current\":{\"time\":\"2026-12-21T09:45\",\"interval\":900,\"temperature_2m\":34.5,"
    "\"relative_humidity_2m\":71,\"weather_code\":3,\"wind_speed_10m\":8.3},"
    "\"daily_units\":{\"time\":\"iso8601\",\"temperature_2m_max\":\"°F\",\"temperature_2m_min\":\"°F\"},"
    "\"daily\":{\"time\":[\"2026-12-21\",\"2026-12-22\"],"
    "\"temperature_2m_max\":[38.2,41.0],\"temperature_2m_min\":[28.9,30.1]}}";

static bool parseStr(const char* s, Now& n) { return parse(s, strlen(s), n); }

void test_parse_ok() {
  Now n;
  TEST_ASSERT_TRUE(parse(kJson, sizeof kJson - 1, n));
  TEST_ASSERT_TRUE(n.valid);
  TEST_ASSERT_EQUAL_FLOAT(34.5f, n.temp);
  TEST_ASSERT_EQUAL(71, n.humidity);
  TEST_ASSERT_EQUAL(3, n.code);
  TEST_ASSERT_EQUAL_FLOAT(8.3f, n.wind);
  TEST_ASSERT_EQUAL_FLOAT(38.2f, n.tempMax);
  TEST_ASSERT_EQUAL_FLOAT(28.9f, n.tempMin);
}

void test_daily_missing() {
  Now n;
  TEST_ASSERT_TRUE(parseStr("{\"current\":{\"temperature_2m\":10.5,\"relative_humidity_2m\":50,"
                            "\"weather_code\":0,\"wind_speed_10m\":2}}", n));
  TEST_ASSERT_TRUE(n.valid);
  TEST_ASSERT_EQUAL_FLOAT(10.5f, n.tempMax);
  TEST_ASSERT_EQUAL_FLOAT(10.5f, n.tempMin);
}

void test_failures_leave_out_untouched() {
  Now n;
  n.temp = 99;
  TEST_ASSERT_FALSE(parseStr("", n));
  TEST_ASSERT_FALSE(parse(nullptr, 0, n));
  TEST_ASSERT_FALSE(parseStr("{\"current\":{\"temperature_2m\":1", n));
  TEST_ASSERT_FALSE(parseStr("not json", n));
  TEST_ASSERT_FALSE(parseStr("{}", n));
  TEST_ASSERT_FALSE(parseStr("{\"current\":{\"temperature_2m\":1,\"weather_code\":0,"
                             "\"wind_speed_10m\":2}}", n));  // no humidity
  TEST_ASSERT_FALSE(parseStr("{\"current\":{\"temperature_2m\":\"hot\",\"relative_humidity_2m\":5,"
                             "\"weather_code\":0,\"wind_speed_10m\":2}}", n));
  TEST_ASSERT_FALSE(n.valid);
  TEST_ASSERT_EQUAL_FLOAT(99.0f, n.temp);
}

void test_codes() {
  static const int kCodes[] = {0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67,
                               71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99};
  for (int c : kCodes) {
    TEST_ASSERT_TRUE(iconFor(c) != Icon::Unknown);
    TEST_ASSERT_TRUE(strcmp(labelFor(c), "UNKNOWN") != 0);
    TEST_ASSERT_TRUE(strlen(labelFor(c)) <= 12);
  }
  TEST_ASSERT_TRUE(iconFor(1234) == Icon::Unknown);
  TEST_ASSERT_EQUAL_STRING("UNKNOWN", labelFor(-1));
  TEST_ASSERT_TRUE(iconFor(2) == Icon::PartlyCloudy);
  TEST_ASSERT_TRUE(iconFor(95) == Icon::Thunder);
  TEST_ASSERT_TRUE(iconFor(81) == Icon::Showers);
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_parse_ok);
  RUN_TEST(test_daily_missing);
  RUN_TEST(test_failures_leave_out_untouched);
  RUN_TEST(test_codes);
  return UNITY_END();
}
