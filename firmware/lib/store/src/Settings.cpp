#include "Settings.h"
#include <Preferences.h>
#include <nvs.h>
#include <string.h>

uint8_t Settings::getU8(const char* key, uint8_t def) {
  // Read-only, so a plain read never creates the namespace. Before the first putU8 the namespace
  // does not exist (ESP_ERR_NVS_NOT_FOUND): that is "no value yet", so return def. The NVS API is
  // used directly because Preferences::begin() logs that expected case as an error.
  nvs_handle_t handle;
  if (nvs_open(ns_, NVS_READONLY, &handle) != ESP_OK) return def;
  uint8_t value = def;
  if (nvs_get_u8(handle, key, &value) != ESP_OK) value = def;  // same storage as Preferences::putUChar
  nvs_close(handle);
  return value;
}

bool Settings::putU8(const char* key, uint8_t value) {
  Preferences prefs;
  if (!prefs.begin(ns_, /*readOnly=*/false)) return false;
  // Read first so an unchanged value never costs a flash write.
  const bool unchanged = prefs.isKey(key) && prefs.getUChar(key, 0) == value;
  const bool ok = unchanged || prefs.putUChar(key, value) > 0;
  prefs.end();
  return ok;
}

bool Settings::getString(const char* key, char* out, size_t cap) {
  if (cap) out[0] = 0;
  nvs_handle_t handle;
  if (cap == 0 || nvs_open(ns_, NVS_READONLY, &handle) != ESP_OK) return false;
  size_t len = cap;
  const bool ok = nvs_get_str(handle, key, out, &len) == ESP_OK;  // same storage as Preferences::putString
  if (!ok) out[0] = 0;
  nvs_close(handle);
  return ok;
}

bool Settings::putString(const char* key, const char* value) {
  Preferences prefs;
  if (!prefs.begin(ns_, /*readOnly=*/false)) return false;
  const bool unchanged = prefs.isKey(key) && prefs.getString(key, "") == value;
  // putString returns the length written, which is 0 for "" even on success.
  const bool ok = unchanged || prefs.putString(key, value) == strlen(value);
  prefs.end();
  return ok;
}
