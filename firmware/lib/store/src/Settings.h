#pragma once
#include <stddef.h>
#include <stdint.h>

// Tiny NVS-backed settings store. Each call opens the namespace (read-only for
// reads, read-write for writes) and closes it again, so no handle is held.
// Values are never logged: some of them are secrets.
class Settings {
 public:
  explicit Settings(const char* ns) : ns_(ns) {}

  // Returns the stored value, or def if the key (or namespace) is missing.
  uint8_t getU8(const char* key, uint8_t def);
  // Fills `out` with the stored string; "" (and false) if missing or longer than cap - 1.
  bool getString(const char* key, char* out, size_t cap);

  // Persist value. Return true without writing when the stored value
  // already equals value (avoids flash wear); false on NVS failure.
  bool putU8(const char* key, uint8_t value);
  bool putString(const char* key, const char* value);

 private:
  const char* ns_;
};
