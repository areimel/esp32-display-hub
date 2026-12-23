#pragma once
#include <stddef.h>
#include <stdint.h>

// Display protocol v1 (docs/protocol.md): message parsing and building, strip headers and link
// proofs. Pure and host-tested against packages/core/protocol-vectors.json.
namespace hub {
constexpr int kProtocolVersion = 1;
constexpr size_t kStripHeader = 8;
constexpr size_t kMaxText = 512;    // no app message comes near this
constexpr size_t kMaxReply = 384;   // the longest display message is hello, with 64-character names
constexpr size_t kNonceChars = 32;
constexpr size_t kTokenChars = 32;
constexpr size_t kProofChars = 64;

enum class Msg : uint8_t { Pair, Code, Auth, Brightness, Identify, Unpair, Ping };

struct AppMessage {
  Msg type;
  char code[7];
  char nonce[kNonceChars + 1];
  char proof[kProofChars + 1];
  uint8_t brightness;
};

struct Panel {
  uint16_t w, h;
  bool round, mono;
};

struct Hello {
  const char *id, *model, *fw;
  Panel panel;
  uint8_t buttons;
  bool paired;
  uint32_t maxStrip;
  const char* nonce;
};

struct Strip {
  uint16_t seq, y, rows;
  bool last;
  const uint8_t* pixels;  // a view into the message
};

// False for anything malformed or unknown.
bool parseApp(const char* text, size_t len, AppMessage& out);

size_t rowBytes(const Panel& panel);
// nullptr when `out` is valid for the panel, else the text for an `error` message.
const char* parseStrip(const uint8_t* data, size_t len, const Panel& panel, Strip& out);

// Each writes a NUL-terminated message into `out` (kMaxReply bytes).
void helloMsg(char* out, const Hello& hello);
void pairingMsg(char* out, uint32_t expiresSeconds);
void pairedMsg(char* out, const char* token);
void readyMsg(char* out, const char* proof);  // nullptr: no proof (after `paired`)
void deniedMsg(char* out, const char* reason);
void shownMsg(char* out, uint16_t seq);
void buttonMsg(char* out, uint8_t index, const char* gesture);
void statusMsg(char* out, int battery, bool charging, int rssi);
void pongMsg(char* out);
void errorMsg(char* out, const char* msg);

void toHex(const uint8_t* bytes, size_t n, char* out);  // 2n characters and a NUL
// HMAC-SHA256 keyed by the token's characters over "<who>:<display nonce>:<app nonce>".
void linkProof(const char* token, const char* who, const char* displayNonce, const char* appNonce,
               char out[kProofChars + 1]);
bool sameProof(const char* a, const char* b);  // constant time for equal lengths
}  // namespace hub
