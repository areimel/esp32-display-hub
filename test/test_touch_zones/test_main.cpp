#include "TouchZones.h"
#include <unity.h>

void setUp() {}
void tearDown() {}

void test_edges() {
  TEST_ASSERT_EQUAL(0, touchZone(0, 320, 2));
  TEST_ASSERT_EQUAL(1, touchZone(319, 320, 2));
  TEST_ASSERT_EQUAL(-1, touchZone(320, 320, 2));
  TEST_ASSERT_EQUAL(-1, touchZone(-1, 320, 2));
}

void test_invalid_arguments() {
  TEST_ASSERT_EQUAL(-1, touchZone(10, 320, 0));
  TEST_ASSERT_EQUAL(-1, touchZone(10, 0, 2));
  TEST_ASSERT_EQUAL(-1, touchZone(0, -5, 2));
}

void test_single_zone() {
  TEST_ASSERT_EQUAL(0, touchZone(0, 320, 1));
  TEST_ASSERT_EQUAL(0, touchZone(319, 320, 1));
}

void test_two_zone_split() {
  TEST_ASSERT_EQUAL(0, touchZone(159, 320, 2));
  TEST_ASSERT_EQUAL(1, touchZone(160, 320, 2));
}

void test_three_zone_split() {
  TEST_ASSERT_EQUAL(0, touchZone(99, 300, 3));
  TEST_ASSERT_EQUAL(1, touchZone(100, 300, 3));
  TEST_ASSERT_EQUAL(2, touchZone(299, 300, 3));
}

void test_uneven_width_never_exceeds_zones() {
  for (uint8_t zones = 1; zones <= 3; ++zones)
    for (int16_t width = 1; width <= 47; ++width)
      for (int16_t x = 0; x < width; ++x) {
        const int z = touchZone(x, width, zones);
        TEST_ASSERT_TRUE(z >= 0 && z < zones);
      }
  TEST_ASSERT_EQUAL(2, touchZone(319, 320, 3));  // 320 / 3 is not whole
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_edges);
  RUN_TEST(test_invalid_arguments);
  RUN_TEST(test_single_zone);
  RUN_TEST(test_two_zone_split);
  RUN_TEST(test_three_zone_split);
  RUN_TEST(test_uneven_width_never_exceeds_zones);
  return UNITY_END();
}
