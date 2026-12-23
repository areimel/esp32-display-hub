#include "AdcLadder.h"
#include <unity.h>
#include <cstdint>

// The two X4 ladders (SDK averages; see lib/board/src/BoardXteink.cpp).
static const uint16_t L1[] = {3900, 3100, 2090, 750};  // Back, Confirm, Left, Right
static const uint16_t L2[] = {3900, 1120};             // Up, Down
static int d1(uint16_t v) { return adc::decodeLadder(v, L1, 4); }
static int d2(uint16_t v) { return adc::decodeLadder(v, L2, 2); }

void setUp() {}
void tearDown() {}

static void test_idle_is_none() {
  TEST_ASSERT_EQUAL(adc::kNoButton, d1(4095));
  TEST_ASSERT_EQUAL(adc::kNoButton, d2(4095));
  TEST_ASSERT_EQUAL(adc::kNoButton, d1(3901));
  TEST_ASSERT_EQUAL(adc::kNoButton, d2(3901));
}
static void test_zero_is_last_button() {
  TEST_ASSERT_EQUAL(3, d1(0));
  TEST_ASSERT_EQUAL(1, d2(0));
}
static void test_thresholds_are_inclusive_upper_bounds() {
  TEST_ASSERT_EQUAL(0, d1(3900));
  TEST_ASSERT_EQUAL(1, d1(3100));
  TEST_ASSERT_EQUAL(2, d1(2090));
  TEST_ASSERT_EQUAL(3, d1(750));
  TEST_ASSERT_EQUAL(0, d2(3900));
  TEST_ASSERT_EQUAL(1, d2(1120));
}
static void test_just_above_and_below() {
  TEST_ASSERT_EQUAL(0, d1(3101));
  TEST_ASSERT_EQUAL(1, d1(3099));
  TEST_ASSERT_EQUAL(1, d1(2091));
  TEST_ASSERT_EQUAL(2, d1(2089));
  TEST_ASSERT_EQUAL(2, d1(751));
  TEST_ASSERT_EQUAL(3, d1(749));
  TEST_ASSERT_EQUAL(0, d2(1121));
  TEST_ASSERT_EQUAL(1, d2(1119));
}
static void test_typical_readings() {
  TEST_ASSERT_EQUAL(0, d1(3512));
  TEST_ASSERT_EQUAL(1, d1(2694));
  TEST_ASSERT_EQUAL(2, d1(1493));
  TEST_ASSERT_EQUAL(3, d1(5));
  TEST_ASSERT_EQUAL(0, d2(2242));
  TEST_ASSERT_EQUAL(1, d2(5));
}
static void test_always_in_range() {
  for (uint32_t v = 0; v <= 4095; ++v) {
    int a = d1(uint16_t(v)), b = d2(uint16_t(v));
    TEST_ASSERT_TRUE(a == adc::kNoButton || (a >= 0 && a < 4));
    TEST_ASSERT_TRUE(b == adc::kNoButton || (b >= 0 && b < 2));
  }
}
static void test_empty_table_is_none() {
  TEST_ASSERT_EQUAL(adc::kNoButton, adc::decodeLadder(100, L1, 0));
  TEST_ASSERT_EQUAL(adc::kNoButton, adc::decodeLadder(100, nullptr, 3));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_idle_is_none);
  RUN_TEST(test_zero_is_last_button);
  RUN_TEST(test_thresholds_are_inclusive_upper_bounds);
  RUN_TEST(test_just_above_and_below);
  RUN_TEST(test_typical_readings);
  RUN_TEST(test_always_in_range);
  RUN_TEST(test_empty_table_is_none);
  return UNITY_END();
}
