#pragma once
// Classic English word-clock grid and phrase logic. Pure, no hardware includes.
#include <stddef.h>
#include <stdint.h>

namespace wordclock {

constexpr int kCols = 11;
constexpr int kRows = 10;

inline const char* const kGrid[kRows] = {
    "ITLISASAMPM", "ACQUARTERDC", "TWENTYFIVEX", "HALFSTENFTO", "PASTERUNINE",
    "ONESIXTHREE", "FOURFIVETWO", "EIGHTELEVEN", "SEVENTWELVE", "TENSEOCLOCK"};

// Enum order is the order words are spoken (and the order phrase() prints them),
// except hours, of which only one is ever lit.
enum Word : uint8_t {
  IT, IS, A, QUARTER, TWENTY, FIVE_M, HALF, TEN_M, TO, PAST,
  H_ONE, H_TWO, H_THREE, H_FOUR, H_FIVE, H_SIX, H_SEVEN, H_EIGHT, H_NINE, H_TEN,
  H_ELEVEN, H_TWELVE,
  OCLOCK,
  kWordCount
};

struct Span {
  uint8_t row, col, len;
};

inline const Span& span(Word w) {
  static const Span kSpans[kWordCount] = {
      {0, 0, 2},   // IT
      {0, 3, 2},   // IS
      {0, 5, 1},   // A
      {1, 2, 7},   // QUARTER
      {2, 0, 6},   // TWENTY
      {2, 6, 4},   // FIVE_M
      {3, 0, 4},   // HALF
      {3, 5, 3},   // TEN_M
      {3, 9, 2},   // TO
      {4, 0, 4},   // PAST
      {5, 0, 3},   // ONE
      {6, 8, 3},   // TWO
      {5, 6, 5},   // THREE
      {6, 0, 4},   // FOUR
      {6, 4, 4},   // FIVE
      {5, 3, 3},   // SIX
      {8, 0, 5},   // SEVEN
      {7, 0, 5},   // EIGHT
      {4, 7, 4},   // NINE
      {9, 0, 3},   // TEN
      {7, 5, 6},   // ELEVEN
      {8, 5, 6},   // TWELVE
      {9, 5, 6},   // OCLOCK
  };
  return kSpans[w < kWordCount ? w : IT];
}

inline const char* wordText(Word w) {
  static const char* const kText[kWordCount] = {
      "IT", "IS", "A", "QUARTER", "TWENTY", "FIVE", "HALF", "TEN", "TO", "PAST",
      "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
      "ELEVEN", "TWELVE", "OCLOCK"};
  return kText[w < kWordCount ? w : IT];
}

// Named wordBit, not bit(): Arduino.h defines a bit() macro.
inline uint32_t wordBit(Word w) { return 1u << w; }

// Time rounded to the nearest 5 minutes; 35..55 read "TO" the next hour.
inline uint32_t litWords(int h24, int m) {
  if (m < 0) m = 0;
  int r = (m + 2) / 5;  // 0..12
  int hour = ((h24 % 24) + 24) % 24;
  uint32_t mask = wordBit(IT) | wordBit(IS);
  if (r >= 7) hour += 1;
  if (r == 12) r = 0;
  switch (r) {
    case 0: mask |= wordBit(OCLOCK); break;
    case 1: mask |= wordBit(FIVE_M) | wordBit(PAST); break;
    case 2: mask |= wordBit(TEN_M) | wordBit(PAST); break;
    case 3: mask |= wordBit(A) | wordBit(QUARTER) | wordBit(PAST); break;
    case 4: mask |= wordBit(TWENTY) | wordBit(PAST); break;
    case 5: mask |= wordBit(TWENTY) | wordBit(FIVE_M) | wordBit(PAST); break;
    case 6: mask |= wordBit(HALF) | wordBit(PAST); break;
    case 7: mask |= wordBit(TWENTY) | wordBit(FIVE_M) | wordBit(TO); break;
    case 8: mask |= wordBit(TWENTY) | wordBit(TO); break;
    case 9: mask |= wordBit(A) | wordBit(QUARTER) | wordBit(TO); break;
    case 10: mask |= wordBit(TEN_M) | wordBit(TO); break;
    default: mask |= wordBit(FIVE_M) | wordBit(TO); break;
  }
  int h12 = hour % 12;  // 0 -> TWELVE
  Word hw = h12 == 0 ? H_TWELVE : (Word)(H_ONE + (h12 - 1));
  return mask | wordBit(hw);
}

inline void phrase(char* out, size_t cap, int h24, int m) {
  if (!out || cap == 0) return;
  uint32_t mask = litWords(h24, m);
  size_t n = 0;
  out[0] = '\0';
  for (int w = 0; w < kWordCount; ++w) {
    if (!(mask & (1u << w))) continue;
    const char* t = wordText((Word)w);
    if (n && n + 1 < cap) out[n++] = ' ';
    for (; *t && n + 1 < cap; ++t) out[n++] = *t;
    out[n] = '\0';
  }
}

inline bool letterLit(uint32_t mask, int row, int col) {
  for (int w = 0; w < kWordCount; ++w) {
    if (!(mask & (1u << w))) continue;
    const Span& s = span((Word)w);
    if (s.row == row && col >= s.col && col < s.col + s.len) return true;
  }
  return false;
}

}  // namespace wordclock
