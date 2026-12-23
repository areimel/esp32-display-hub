#include "TimeSync.h"

#include <Arduino.h>

#include "Log.h"

namespace timesync {
namespace {
const char* tz_ = "UTC0";
const char* ntp_ = "pool.ntp.org";
bool started_ = false, synced_ = false;

bool read(struct tm& out) {
  const time_t t = time(nullptr);
  if (t < 1700000000) return false;  // epoch not set yet (before late 2023)
  localtime_r(&t, &out);
  return out.tm_year + 1900 >= 2025;
}
}  // namespace

void begin(const char* tz, const char* ntp) {
  tz_ = tz;
  ntp_ = ntp;
  setenv("TZ", tz_, 1);
  tzset();
}

void update(bool wifiConnected) {
  if (wifiConnected && !started_) {
    started_ = true;
    configTzTime(tz_, ntp_);  // returns immediately; SNTP sets the clock in the background
    LOG_I("time: SNTP started");
  }
  if (!synced_) {
    struct tm t;
    if (read(t)) {
      synced_ = true;
      LOG_I("time: first sync %02d:%02d:%02d", t.tm_hour, t.tm_min, t.tm_sec);
    }
  }
}

bool valid() {
  struct tm t;
  return read(t);
}

bool now(struct tm& out) { return read(out); }
}  // namespace timesync
