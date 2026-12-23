#include "ClockMath.h"
#include <string.h>
#include <unity.h>

using namespace clockmath;

void setUp() {}
void tearDown() {}

void test_hand_angles() {
  HandAngles a = handAngles(3, 0, 0);
  TEST_ASSERT_EQUAL_FLOAT(90.0f, a.hour);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, a.minute);
  a = handAngles(6, 30, 30);
  TEST_ASSERT_EQUAL_FLOAT(195.25f, a.hour);
  TEST_ASSERT_EQUAL_FLOAT(183.0f, a.minute);
  TEST_ASSERT_EQUAL_FLOAT(180.0f, a.second);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, handAngles(12, 0, 0).hour);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, handAngles(0, 0, 0).hour);
}

void test_display_hour() {
  TEST_ASSERT_EQUAL(12, displayHour(0, false));
  TEST_ASSERT_EQUAL(12, displayHour(12, false));
  TEST_ASSERT_EQUAL(1, displayHour(13, false));
  TEST_ASSERT_EQUAL(11, displayHour(23, false));
  TEST_ASSERT_EQUAL(0, displayHour(0, true));
  TEST_ASSERT_EQUAL(23, displayHour(23, true));
  TEST_ASSERT_FALSE(isPm(11));
  TEST_ASSERT_TRUE(isPm(12));
}

void test_format_hm() {
  char b[8];
  formatHM(b, sizeof b, 9, 5, false);
  TEST_ASSERT_EQUAL_STRING("9:05", b);
  formatHM(b, sizeof b, 9, 5, true);
  TEST_ASSERT_EQUAL_STRING("09:05", b);
  formatHM(b, sizeof b, 0, 0, false);
  TEST_ASSERT_EQUAL_STRING("12:00", b);
  formatHM(b, sizeof b, 23, 59, true);
  TEST_ASSERT_EQUAL_STRING("23:59", b);
  char tiny[3];
  formatHM(tiny, sizeof tiny, 23, 59, true);
  TEST_ASSERT_EQUAL(2, strlen(tiny));
}

void test_digits_bits_fractions() {
  uint8_t t, o;
  splitDigits(47, t, o);
  TEST_ASSERT_EQUAL(4, t);
  TEST_ASSERT_EQUAL(7, o);
  splitDigits(5, t, o);
  TEST_ASSERT_EQUAL(0, t);
  TEST_ASSERT_TRUE(bitAt(0b101, 0));
  TEST_ASSERT_FALSE(bitAt(0b101, 1));
  TEST_ASSERT_TRUE(bitAt(0b101, 2));
  TEST_ASSERT_EQUAL_FLOAT(0.5f, fraction(30, 60));
  TEST_ASSERT_EQUAL_FLOAT(1.0f, fraction(90, 60));
  TEST_ASSERT_EQUAL_FLOAT(0.0f, fraction(-3, 60));
  TEST_ASSERT_EQUAL_FLOAT(0.0f, fraction(3, 0));
  TEST_ASSERT_EQUAL_FLOAT(0.5f, dayFraction(12, 0, 0));
  TEST_ASSERT_EQUAL_FLOAT(0.0f, dayFraction(0, 0, 0));
}

void test_format_date() {
  char b[16];
  formatDate(b, sizeof b, 6, 21, 11);
  TEST_ASSERT_EQUAL_STRING("SAT DEC 21", b);
  formatDate(b, sizeof b, 0, 3, 0);
  TEST_ASSERT_EQUAL_STRING("SUN JAN 03", b);
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_hand_angles);
  RUN_TEST(test_display_hour);
  RUN_TEST(test_format_hm);
  RUN_TEST(test_digits_bits_fractions);
  RUN_TEST(test_format_date);
  return UNITY_END();
}
