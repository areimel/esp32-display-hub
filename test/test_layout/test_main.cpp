#include <unity.h>
#include "Layout.h"

void setUp() {}
void tearDown() {}

static void assertInside(const Layout& l, int w, int h) {
  TEST_ASSERT_TRUE(l.x >= 0 && l.y >= 0 && l.w > 0 && l.h > 0);
  TEST_ASSERT_TRUE(l.x + l.w <= w);
  TEST_ASSERT_TRUE(l.y + l.h <= h);
}

void test_legacy_panel_is_unchanged() {
  const Layout l = makeLayout(240, 135, false);
  TEST_ASSERT_EQUAL(0, l.x);
  TEST_ASSERT_EQUAL(0, l.y);
  TEST_ASSERT_EQUAL(240, l.w);
  TEST_ASSERT_EQUAL(135, l.h);
  TEST_ASSERT_EQUAL(1, l.scale);
}

void test_cyd_panel() {
  const Layout l = makeLayout(320, 240, false);
  TEST_ASSERT_EQUAL(1, l.scale);
  TEST_ASSERT_EQUAL(320, l.w);
  TEST_ASSERT_EQUAL(240, l.h);
  assertInside(l, 320, 240);
}

void test_round_panel_uses_inscribed_square() {
  const Layout l = makeLayout(466, 466, true);
  TEST_ASSERT_EQUAL(1, l.scale);
  TEST_ASSERT_EQUAL(329, l.w);
  TEST_ASSERT_EQUAL(329, l.h);
  TEST_ASSERT_EQUAL(68, l.x);  // (466 - 329) / 2
  TEST_ASSERT_EQUAL(68, l.y);
  assertInside(l, 466, 466);
  // The centre of each corner pixel is inside the circle (coordinates doubled to stay integer).
  const int c2 = 466;  // 2 * radius 233
  const int xs[2] = {2 * l.x + 1, 2 * (l.x + l.w - 1) + 1}, ys[2] = {2 * l.y + 1, 2 * (l.y + l.h - 1) + 1};
  for (int x : xs)
    for (int y : ys) TEST_ASSERT_TRUE((x - c2) * (x - c2) + (y - c2) * (y - c2) <= c2 * c2);
}

void test_eink_panel_scale() {
  const Layout l = makeLayout(800, 480, false);
  TEST_ASSERT_EQUAL(3, l.scale);
  assertInside(l, 800, 480);
  TEST_ASSERT_EQUAL(2, makeLayout(480, 320, false).scale);
  TEST_ASSERT_EQUAL(2, makeLayout(799, 480, false).scale);
  TEST_ASSERT_EQUAL(1, makeLayout(479, 320, false).scale);
}

void test_portrait_panel() {
  const Layout l = makeLayout(135, 240, false);
  TEST_ASSERT_EQUAL(1, l.scale);
  TEST_ASSERT_EQUAL(135, l.w);
  TEST_ASSERT_EQUAL(240, l.h);
  assertInside(l, 135, 240);
}

void test_round_non_square_panel_stays_inside() {
  const Layout l = makeLayout(300, 240, true);
  assertInside(l, 300, 240);
  TEST_ASSERT_EQUAL(l.w, l.h);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_legacy_panel_is_unchanged);
  RUN_TEST(test_cyd_panel);
  RUN_TEST(test_round_panel_uses_inscribed_square);
  RUN_TEST(test_eink_panel_scale);
  RUN_TEST(test_portrait_panel);
  RUN_TEST(test_round_non_square_panel_stays_inside);
  return UNITY_END();
}
