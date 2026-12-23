#pragma once
#include <time.h>

// Local time through SNTP. Never blocks: SNTP runs in the background once WiFi first connects.
namespace timesync {
void begin(const char* tz, const char* ntp);
void update(bool wifiConnected);  // call every loop; starts SNTP on the first connection
bool valid();                     // true once the clock reads year >= 2025
bool now(struct tm& out);         // local time; false until valid
}  // namespace timesync
