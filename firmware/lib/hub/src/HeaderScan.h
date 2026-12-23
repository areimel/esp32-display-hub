#pragma once
#include <stddef.h>
#include <stdint.h>

// Watches the raw bytes of an upgrade request for an Origin header. Browsers always send one, so
// refusing it keeps web pages away. esp_http_server answers the upgrade before any handler runs,
// which leaves the bytes themselves as the only place to look. Pure; fed in any chunking.
namespace hub {
class HeaderScan {
 public:
  void reset() { name_ = 0, end_ = 0; }

  // False as soon as an Origin header starts. Resets itself at the end of each request.
  bool feed(const char* data, size_t len) {
    static constexpr char kOrigin[] = "\norigin:";
    for (size_t i = 0; i < len; ++i) {
      char c = data[i];
      if (c >= 'A' && c <= 'Z') c = char(c + 32);
      name_ = c == kOrigin[name_] ? uint8_t(name_ + 1) : uint8_t(c == '\n');
      if (kOrigin[name_] == 0) return false;
      if (c == "\r\n\r\n"[end_]) ++end_;
      else end_ = c == '\r';
      if (end_ == 4) reset();
    }
    return true;
  }

 private:
  uint8_t name_ = 0, end_ = 0;
};
}  // namespace hub
