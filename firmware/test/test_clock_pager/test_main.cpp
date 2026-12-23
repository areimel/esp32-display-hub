#include "Pager.h"
#include <unity.h>

void setUp() {}
void tearDown() {}

void test_next_wraps() {
  TEST_ASSERT_EQUAL(1, pageNext(0, 6));
  TEST_ASSERT_EQUAL(0, pageNext(5, 6));
}
void test_prev_wraps() {
  TEST_ASSERT_EQUAL(5, pagePrev(0, 6));
  TEST_ASSERT_EQUAL(2, pagePrev(3, 6));
}
void test_zero_and_out_of_range() {
  TEST_ASSERT_EQUAL(0, pageNext(3, 0));
  TEST_ASSERT_EQUAL(0, pagePrev(3, 0));
  TEST_ASSERT_EQUAL(0, pageNext(9, 1));
  TEST_ASSERT_EQUAL(0, pagePrev(9, 1));
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_next_wraps);
  RUN_TEST(test_prev_wraps);
  RUN_TEST(test_zero_and_out_of_range);
  return UNITY_END();
}
