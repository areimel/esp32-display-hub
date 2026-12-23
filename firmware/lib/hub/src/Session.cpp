#include "Session.h"
#if FEATURE_HUB
#include <string.h>

namespace hub {
void Session::begin(Port& port, const Hello& info, const char* token) {
  port_ = &port;
  info_ = info;
  if (token && strlen(token) == kTokenChars) memcpy(token_, token, sizeof token_);
}

void Session::forget() {
  token_[0] = 0;
  port_->saveToken("");
}

Session::Peer* Session::find(Link link) {
  for (Peer& p : peers_)
    if (p.link == link) return &p;
  return nullptr;
}

void Session::deny(Link link, const char* reason) {
  char out[kMaxReply];
  deniedMsg(out, reason);
  port_->send(link, out);
}

void Session::error(Link link, const char* message) {
  char out[kMaxReply];
  errorMsg(out, message);
  port_->send(link, out);
}

void Session::open(Link link) {
  Peer* peer = find(0);
  if (!peer) return port_->close(link);
  peer->link = link;
  uint8_t bytes[kNonceChars / 2];
  port_->random(bytes, sizeof bytes);
  toHex(bytes, sizeof bytes, peer->nonce);
  Hello hello = info_;
  hello.paired = paired();
  hello.nonce = peer->nonce;
  char out[kMaxReply];
  helloMsg(out, hello);
  port_->send(link, out);
}

void Session::closed(Link link) {
  pairing_.cancel(link);
  if (Peer* peer = find(link)) peer->link = 0;
  if (app_ == link) release();
}

void Session::release() {
  app_ = 0;
  port_->appChanged(0);
}

void Session::dropAll() {
  for (Peer& p : peers_)
    if (p.link) port_->close(p.link), p.link = 0;
  pairing_.cancel();
  if (app_) release();
}

void Session::sendStatus(uint32_t now) {
  const Status s = port_->status();
  char out[kMaxReply];
  statusMsg(out, s.battery, s.charging, s.rssi);
  port_->send(app_, out);
  statusAt_ = now;
}

// The newest authenticated app wins.
void Session::promote(Link link, const char* proof, uint32_t now) {
  const Link older = app_;
  app_ = link;
  heardAt_ = now;
  if (older != link) {
    if (older) port_->close(older);
    port_->appChanged(link);  // before `ready`: strips may follow it at once
  }
  char out[kMaxReply];
  readyMsg(out, proof);
  port_->send(link, out);
  sendStatus(now);
}

void Session::code(Link link, const AppMessage& msg, uint32_t now) {
  switch (pairing_.check(link, msg.code, now)) {
    case Pairing::Check::Expired: return deny(link, "expired");
    case Pairing::Check::Wrong: return deny(link, "code");
    case Pairing::Check::Ok: break;
  }
  uint8_t bytes[kTokenChars / 2];
  port_->random(bytes, sizeof bytes);
  toHex(bytes, sizeof bytes, token_);
  port_->saveToken(token_);
  char out[kMaxReply];
  pairedMsg(out, token_);
  port_->send(link, out);
  promote(link, nullptr, now);
}

void Session::text(Link link, const char* data, size_t len, uint32_t now) {
  Peer* peer = find(link);
  if (!peer) return;
  if (link == app_) heardAt_ = now;
  AppMessage msg;
  if (!parseApp(data, len, msg)) return;  // unknown messages are ignored
  char out[kMaxReply];
  switch (msg.type) {
    case Msg::Ping:
      pongMsg(out);
      return port_->send(link, out);
    case Msg::Pair: {
      if (paired()) return deny(link, "paired");
      uint8_t r[4];
      port_->random(r, sizeof r);
      Link evicted = 0;
      const uint32_t random = uint32_t(r[0]) << 24 | uint32_t(r[1]) << 16 | uint32_t(r[2]) << 8 | r[3];
      if (!pairing_.start(link, now, random, evicted)) return deny(link, "busy");
      if (evicted) deny(evicted, "expired");
      pairingMsg(out, Pairing::kSeconds);
      return port_->send(link, out);
    }
    case Msg::Code: return code(link, msg, now);
    case Msg::Auth: {
      if (!paired()) return deny(link, "token");
      char expected[kProofChars + 1];
      linkProof(token_, "app", peer->nonce, msg.nonce, expected);
      if (!sameProof(msg.proof, expected)) return deny(link, "token");
      linkProof(token_, "display", peer->nonce, msg.nonce, expected);
      return promote(link, expected, now);
    }
    default: break;
  }
  if (link != app_) return deny(link, "auth");
  if (msg.type == Msg::Brightness) port_->brightness(msg.brightness);
  if (msg.type == Msg::Identify) port_->identify();
  if (msg.type == Msg::Unpair) {
    forget();
    release();
    closed(link);
    port_->close(link);
  }
}

void Session::binary(Link link, const uint8_t* data, size_t len, uint32_t now) {
  if (!find(link)) return;
  if (link != app_) return deny(link, "auth");
  heardAt_ = now;
  if (len > info_.maxStrip) return error(link, "strip: bad size");
  Strip strip;
  if (const char* why = parseStrip(data, len, info_.panel, strip)) return error(link, why);
  switch (port_->strip(strip)) {
    case Drawn::Failed: return error(link, "strip: not drawn");
    case Drawn::Now:
      if (strip.last) shown(strip.seq);
      return;
    case Drawn::Later: return;
  }
}

void Session::tick(uint32_t now) {
  if (const Link late = pairing_.tick(now)) deny(late, "expired");
  if (!app_) return;
  if (uint32_t(now - heardAt_) >= kSilenceMs) {
    const Link dead = app_;
    closed(dead);
    return port_->close(dead);
  }
  if (uint32_t(now - statusAt_) >= kStatusMs) sendStatus(now);
}

void Session::button(uint8_t index, const char* gesture) {
  if (!app_) return;
  char out[kMaxReply];
  buttonMsg(out, index, gesture);
  port_->send(app_, out);
}

void Session::shown(uint16_t seq) {
  if (!app_) return;
  char out[kMaxReply];
  shownMsg(out, seq);
  port_->send(app_, out);
}
}  // namespace hub
#endif  // FEATURE_HUB
