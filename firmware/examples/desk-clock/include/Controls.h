#pragma once
// What a gesture on a button does. Pure, host-tested (test/test_clock_controls).
//   one button (or touch pad)   tap = next, double tap = previous, hold = action
//   two buttons                 button 0 = next, button 1 = previous, hold either = action
#include <stdint.h>

#include "Gesture.h"

namespace controls {

enum class Command : uint8_t { None, Next, Previous, Action };

constexpr uint8_t kMaxButtons = 2;

// Buttons the clock listens to on a board with `available` of them (touch zones count).
constexpr uint8_t used(uint8_t available) { return available < kMaxButtons ? available : kMaxButtons; }

// Only a lone button needs double taps. Without them a tap acts as soon as it is released.
constexpr bool wantsDouble(uint8_t buttons) { return buttons < 2; }

inline Command commandFor(uint8_t button, GestureEvent ev) {
  switch (ev) {
    case GestureEvent::SINGLE: return button == 0 ? Command::Next : Command::Previous;
    case GestureEvent::DOUBLE: return Command::Previous;
    case GestureEvent::HOLD: return Command::Action;
    default: return Command::None;
  }
}

// Feeds button `i` of `count` and returns its command. A press that overlaps a hold on another
// button is ignored until it is released, so holding both runs the action once.
inline Command poll(Gesture* gestures, uint8_t count, uint8_t i, bool pressed, uint32_t now) {
  const GestureEvent ev = gestures[i].update(pressed, now);
  for (uint8_t other = 0; other < count; ++other) {
    if (other != i && gestures[other].holdFired()) {
      gestures[i].cancel();
      return Command::None;
    }
  }
  return commandFor(i, ev);
}

}  // namespace controls
