#pragma once
#include <stddef.h>
#include <stdint.h>

// HMAC-SHA256 for the link proofs. Own code, not mbedtls, so the host tests run the very same
// implementation as the device (checked against packages/core/protocol-vectors.json).
namespace hub {
constexpr size_t kShaBytes = 32;
// `keyLen` up to 64 bytes (the pairing token is 32); longer keys are cut.
void hmacSha256(const uint8_t* key, size_t keyLen, const uint8_t* data, size_t len,
                uint8_t out[kShaBytes]);
}  // namespace hub
