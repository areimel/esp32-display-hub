#pragma once
#include <stddef.h>
#include <stdint.h>

// microSD storage on top of Arduino-ESP32's bundled SD/FS/SPI libraries.
// Enable with `sd: {enabled: true}` in config.yaml on a board that has an `sd` entry in
// boards/boards.yaml (FEATURE_SD). Call storage::begin() AFTER board::begin(): on boards where the
// card shares the display's SPI bus the board driver sets that bus up first.
//
// Every function is safe to call with no card (returns false, -1 or 0). Paths must start with '/'.
// If the card is pulled after mounting, the next failing call notices, logs once and mounted()
// becomes false; call begin() again to remount.
namespace storage {
bool begin();  // mount; false (logged once) when there is no card. Does not retry or wait.
bool mounted();
uint64_t totalBytes();  // 0 when not mounted
uint64_t usedBytes();
bool exists(const char* path);
bool remove(const char* path);
// Reads up to cap-1 bytes into buf and always NUL-terminates it. Returns bytes read, -1 on error.
int readText(const char* path, char* buf, size_t cap);
bool writeText(const char* path, const char* text);   // create or replace
bool appendText(const char* path, const char* text);  // create if missing
// Calls each(name, size, isDir) for every entry directly inside dir ("/" for the root).
bool list(const char* dir, void (*each)(const char* name, size_t size, bool isDir));
void end();  // unmount
}  // namespace storage
