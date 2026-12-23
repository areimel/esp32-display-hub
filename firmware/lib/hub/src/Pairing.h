#pragma once
#include <stdint.h>
#include <stdio.h>
#include <string.h>

// The one pairing attempt a display can run at a time (docs/protocol.md, and the reference in
// packages/simulator/src/pairing.ts). Pure: time and randomness are passed in.
namespace hub {
using Link = uint32_t;  // one connection; 0 is none

class Pairing {
 public:
  static constexpr uint32_t kSeconds = 60;
  static constexpr uint8_t kTries = 3;
  static constexpr uint32_t kCooldownMs = 30000;
  enum class Check : uint8_t { Ok, Wrong, Expired };

  // A new request replaces the old one; `evicted` is the other link that must be told its
  // attempt expired (0 none). False during a cool-down, which changes nothing.
  bool start(Link link, uint32_t now, uint32_t random, Link& evicted) {
    evicted = 0;
    if (blocked_ && uint32_t(now - blockedAt_) < kCooldownMs) return false;
    blocked_ = false;
    if (link_ && link_ != link) evicted = link_;
    link_ = link;
    startedAt_ = now;
    snprintf(code_, sizeof code_, "%06lu", static_cast<unsigned long>(random % 1000000u));
    return true;
  }

  Check check(Link link, const char* code, uint32_t now) {
    if (!link_ || link_ != link || timedOut(now)) return Check::Expired;
    if (strcmp(code, code_) == 0) {
      wrong_ = 0;
      cancel();
      return Check::Ok;
    }
    // Counted across attempts and links, so asking for a new code does not buy more guesses.
    if (++wrong_ >= kTries) {
      wrong_ = 0;
      blocked_ = true;
      blockedAt_ = now;
      cancel();
    }
    return Check::Wrong;
  }

  // The link whose attempt has just run out of time, else 0.
  Link tick(uint32_t now) {
    if (!link_ || !timedOut(now)) return 0;
    const Link owner = link_;
    cancel();
    return owner;
  }

  void cancel() {
    link_ = 0;
    code_[0] = 0;
  }
  void cancel(Link link) {
    if (link_ == link) cancel();
  }

  const char* code() const { return link_ ? code_ : nullptr; }

 private:
  bool timedOut(uint32_t now) const { return uint32_t(now - startedAt_) >= kSeconds * 1000; }

  Link link_ = 0;
  char code_[7] = "";
  uint32_t startedAt_ = 0, blockedAt_ = 0;
  uint8_t wrong_ = 0;
  bool blocked_ = false;
};
}  // namespace hub
