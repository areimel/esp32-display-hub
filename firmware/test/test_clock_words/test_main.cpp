#include "WordClock.h"
#include <string.h>
#include <unity.h>

using namespace wordclock;

void setUp() {}
void tearDown() {}

void test_grid_shape() {
  for (int r = 0; r < kRows; ++r) TEST_ASSERT_EQUAL(kCols, strlen(kGrid[r]));
}

void test_spans_spell_words() {
  for (int w = 0; w < kWordCount; ++w) {
    const Span& s = span((Word)w);
    const char* t = wordText((Word)w);
    TEST_ASSERT_EQUAL(strlen(t), s.len);
    TEST_ASSERT_TRUE(s.col + s.len <= kCols);
    TEST_ASSERT_EQUAL_INT_MESSAGE(0, strncmp(kGrid[s.row] + s.col, t, s.len), t);
  }
}

static void expect(int h, int m, const char* want) {
  char b[80];
  phrase(b, sizeof b, h, m);
  TEST_ASSERT_EQUAL_STRING(want, b);
}

void test_phrases() {
  expect(0, 0, "IT IS TWELVE OCLOCK");
  expect(10, 20, "IT IS TWENTY PAST TEN");
  expect(10, 33, "IT IS TWENTY FIVE TO ELEVEN");
  expect(10, 58, "IT IS ELEVEN OCLOCK");
  expect(12, 45, "IT IS A QUARTER TO ONE");
  expect(23, 57, "IT IS FIVE TO TWELVE");
  expect(23, 58, "IT IS TWELVE OCLOCK");
  expect(3, 15, "IT IS A QUARTER PAST THREE");
  expect(3, 30, "IT IS HALF PAST THREE");
  expect(3, 5, "IT IS FIVE PAST THREE");
  expect(3, 50, "IT IS TEN TO FOUR");
}

void test_every_minute_nonempty() {
  for (int h = 0; h < 24; ++h)
    for (int m = 0; m < 60; ++m) {
      char b[80];
      phrase(b, sizeof b, h, m);
      TEST_ASSERT_TRUE(strlen(b) > 6);
    }
}

void test_letter_lit() {
  uint32_t mask = litWords(10, 0);
  TEST_ASSERT_TRUE(letterLit(mask, 0, 0));    // I of IT
  TEST_ASSERT_FALSE(letterLit(mask, 0, 2));   // L
  TEST_ASSERT_TRUE(letterLit(mask, 9, 0));    // TEN
  TEST_ASSERT_TRUE(letterLit(mask, 9, 10));   // K of OCLOCK
  TEST_ASSERT_FALSE(letterLit(mask, 4, 0));   // PAST off
}

void test_truncation_terminates() {
  char b[8];
  phrase(b, sizeof b, 10, 20);
  TEST_ASSERT_EQUAL(7, strlen(b));
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_grid_shape);
  RUN_TEST(test_spans_spell_words);
  RUN_TEST(test_phrases);
  RUN_TEST(test_every_minute_nonempty);
  RUN_TEST(test_letter_lit);
  RUN_TEST(test_truncation_terminates);
  return UNITY_END();
}
