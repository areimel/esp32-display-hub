#include <unity.h>

#include "Pairing.h"

using hub::Link;
using hub::Pairing;
using Check = hub::Pairing::Check;

namespace {
Link out;  // the link whose attempt a start() replaced

void test_code_is_six_digits_and_pairs_once() {
  Pairing p;
  TEST_ASSERT_NULL(p.code());
  TEST_ASSERT_TRUE(p.start(1, 0, 4217, out));
  TEST_ASSERT_EQUAL_STRING("004217", p.code());
  TEST_ASSERT_TRUE(p.start(1, 0, 4294967295u, out));
  TEST_ASSERT_EQUAL_STRING("967295", p.code());
  TEST_ASSERT_TRUE(p.check(1, "967295", 10) == Check::Ok);
  TEST_ASSERT_NULL(p.code());
  TEST_ASSERT_TRUE(p.check(1, "967295", 10) == Check::Expired);
}

void test_expires_after_a_minute() {
  Pairing p;
  p.start(1, 1000, 1, out);
  TEST_ASSERT_EQUAL(0, p.tick(60999));
  TEST_ASSERT_TRUE(p.check(1, "000001", 61000) == Check::Expired);
  TEST_ASSERT_EQUAL(1, p.tick(61000));
  TEST_ASSERT_EQUAL(0, p.tick(62000));
  TEST_ASSERT_NULL(p.code());
}

void test_takeover_and_cancel() {
  Pairing p;
  p.start(1, 0, 1, out);
  TEST_ASSERT_EQUAL(0, out);
  p.start(1, 0, 2, out);  // the same link asking again is not told anything
  TEST_ASSERT_EQUAL(0, out);
  p.start(2, 0, 3, out);
  TEST_ASSERT_EQUAL(1, out);
  TEST_ASSERT_TRUE(p.check(1, "000003", 0) == Check::Expired);
  p.cancel(1);
  TEST_ASSERT_NOT_NULL(p.code());
  p.cancel(2);
  TEST_ASSERT_NULL(p.code());
}

void test_third_wrong_code_cools_down_across_links() {
  Pairing p;
  p.start(1, 0, 1, out);
  TEST_ASSERT_TRUE(p.check(1, "999999", 0) == Check::Wrong);
  p.cancel(1);  // closing the link does not forgive the guess
  p.start(2, 0, 1, out);
  TEST_ASSERT_TRUE(p.check(2, "999999", 0) == Check::Wrong);
  p.start(3, 0, 1, out);
  TEST_ASSERT_TRUE(p.check(3, "999999", 5000) == Check::Wrong);
  TEST_ASSERT_NULL(p.code());
  TEST_ASSERT_TRUE(p.check(3, "000001", 5000) == Check::Expired);
  TEST_ASSERT_FALSE(p.start(4, 34999, 1, out));
  TEST_ASSERT_TRUE(p.start(4, 35000, 1, out));
  // and again three more
  p.check(4, "999999", 35000);
  p.check(4, "999999", 35000);
  p.check(4, "999999", 35000);
  TEST_ASSERT_FALSE(p.start(4, 36000, 1, out));
}

void test_success_resets_the_count_and_millis_may_wrap() {
  Pairing p;
  const uint32_t late = 0xFFFFFFF0u;
  p.start(1, late, 7, out);
  p.check(1, "999999", late);
  p.check(1, "999999", late);
  TEST_ASSERT_TRUE(p.check(1, "000007", late + 100) == Check::Ok);
  p.start(1, late, 7, out);
  p.check(1, "999999", late);
  p.check(1, "999999", late);
  TEST_ASSERT_NOT_NULL(p.code());
  p.check(1, "999999", late);
  TEST_ASSERT_FALSE(p.start(1, late + 29999, 7, out));
  TEST_ASSERT_TRUE(p.start(1, late + 30000, 7, out));
}
}  // namespace

void setUp() {}
void tearDown() {}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_code_is_six_digits_and_pairs_once);
  RUN_TEST(test_expires_after_a_minute);
  RUN_TEST(test_takeover_and_cancel);
  RUN_TEST(test_third_wrong_code_cools_down_across_links);
  RUN_TEST(test_success_resets_the_count_and_millis_may_wrap);
  return UNITY_END();
}
