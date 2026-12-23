#pragma once
#include <stddef.h>
#include <stdint.h>

#include "Pairing.h"
#include "Protocol.h"

// The display side of the protocol: who is connected, who is authenticated, and what each
// message does. Pure and host-tested; all effects go through Port. One task only.
namespace hub {
enum class Drawn : uint8_t { Now, Later, Failed };  // Later: call shown() once the panel has it
struct Status {
  int battery;
  bool charging;
  int rssi;
};

struct Port {
  virtual void send(Link link, const char* text) = 0;
  virtual void close(Link link) = 0;
  virtual void random(uint8_t* out, size_t n) = 0;  // hardware randomness
  virtual void saveToken(const char* token) = 0;    // "" forgets it
  virtual void appChanged(Link app) = 0;            // 0: no authenticated app
  virtual Drawn strip(const Strip& strip) = 0;
  virtual void brightness(uint8_t value) = 0;
  virtual void identify() = 0;
  virtual Status status() = 0;
};

class Session {
 public:
  static constexpr uint32_t kStatusMs = 30000;
  static constexpr uint32_t kSilenceMs = 35000;  // the app pings every 10 s
  static constexpr uint8_t kLinks = 6;

  // `info` supplies everything in hello except paired and nonce; its strings must outlive this.
  void begin(Port& port, const Hello& info, const char* token);
  void forget();  // drop the token (boot hold), before anyone connects

  void open(Link link);
  void closed(Link link);
  void text(Link link, const char* data, size_t len, uint32_t now);
  void binary(Link link, const uint8_t* data, size_t len, uint32_t now);
  void tick(uint32_t now);
  void button(uint8_t index, const char* gesture);
  void shown(uint16_t seq);
  void dropAll();  // close every link (OTA)

  bool paired() const { return token_[0] != 0; }
  Link app() const { return app_; }
  const char* pairingCode() const { return pairing_.code(); }

 private:
  struct Peer {
    Link link;
    char nonce[kNonceChars + 1];
  };
  Peer* find(Link link);
  void deny(Link link, const char* reason);
  void error(Link link, const char* message);
  void promote(Link link, const char* proof, uint32_t now);
  void release();
  void sendStatus(uint32_t now);
  void code(Link link, const AppMessage& msg, uint32_t now);

  Port* port_ = nullptr;
  Hello info_{};
  char token_[kTokenChars + 1] = "";
  Peer peers_[kLinks] = {};
  Pairing pairing_;
  Link app_ = 0;
  uint32_t heardAt_ = 0, statusAt_ = 0;
};
}  // namespace hub
