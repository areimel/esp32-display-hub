#pragma once
// Pure clock helpers for the desk-clock faces. No hardware includes.
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

namespace clockmath {

struct HandAngles {
  float hour, minute, second;
};

// Degrees clockwise from 12 o'clock.
inline HandAngles handAngles(int h, int m, int s) {
  HandAngles a;
  a.second = (float)s * 6.0f;
  a.minute = ((float)m + (float)s / 60.0f) * 6.0f;
  a.hour = (float)(h % 12) * 30.0f + (float)m * 0.5f + (float)s / 120.0f;
  return a;
}

// 24 h: 0..23. 12 h: 1..12.
inline int displayHour(int h24, bool use24) {
  if (use24) return h24;
  int h = h24 % 12;
  return h == 0 ? 12 : h;
}

inline bool isPm(int h24) { return h24 >= 12; }

inline void formatHM(char* out, size_t cap, int h24, int m, bool use24) {
  if (!out || cap == 0) return;
  int h = displayHour(h24, use24);
  if (use24) snprintf(out, cap, "%02d:%02d", h, m);
  else snprintf(out, cap, "%d:%02d", h, m);
  out[cap - 1] = '\0';
}

inline void splitDigits(int value, uint8_t& tens, uint8_t& ones) {
  if (value < 0) value = 0;
  if (value > 99) value = 99;
  tens = (uint8_t)(value / 10);
  ones = (uint8_t)(value % 10);
}

inline bool bitAt(uint8_t v, uint8_t n) { return n < 8 && ((v >> n) & 1u) != 0; }  // not bitSet: Arduino.h macro

inline float fraction(int value, int max) {
  if (max <= 0 || value <= 0) return 0.0f;
  if (value >= max) return 1.0f;
  return (float)value / (float)max;
}

inline float dayFraction(int h, int m, int s) {
  return fraction(h * 3600 + m * 60 + s, 86400);
}

// wday 0 = Sunday (struct tm), mon 0..11. "SAT DEC 21".
inline void formatDate(char* out, size_t cap, int wday, int mday, int mon) {
  static const char* const kDays[7] = {"SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"};
  static const char* const kMons[12] = {"JAN", "FEB", "MAR", "APR", "MAY", "JUN",
                                        "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"};
  if (!out || cap == 0) return;
  const char* d = (wday >= 0 && wday < 7) ? kDays[wday] : "---";
  const char* mo = (mon >= 0 && mon < 12) ? kMons[mon] : "---";
  snprintf(out, cap, "%s %s %02d", d, mo, mday);
  out[cap - 1] = '\0';
}

}  // namespace clockmath
