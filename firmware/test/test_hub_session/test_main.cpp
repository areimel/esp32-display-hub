// The session flows of docs/protocol.md against a fake socket, store and panel.
#include <unity.h>

#include <string>
#include <vector>

#include "Session.h"

using namespace hub;

namespace {
struct Fake : Port {
  std::vector<std::pair<Link, std::string>> sent;
  std::vector<Link> closedLinks;
  std::string token = "-";
  Link app = 0;
  Drawn drawn = Drawn::Now;
  int strips = 0, level = 0, identified = 0;
  uint8_t next = 0;

  void send(Link link, const char* text) override { sent.push_back({link, text}); }
  void close(Link link) override { closedLinks.push_back(link); }
  void random(uint8_t* out, size_t n) override {
    for (size_t i = 0; i < n; ++i) out[i] = next++;
  }
  void saveToken(const char* t) override { token = t; }
  void appChanged(Link link) override { app = link; }
  Drawn strip(const Strip&) override { return ++strips, drawn; }
  void brightness(uint8_t v) override { level = v; }
  void identify() override { ++identified; }
  Status status() override { return {-1, false, -61}; }

  // The last message sent to `link`, "" if none.
  std::string last(Link link) const {
    for (auto it = sent.rbegin(); it != sent.rend(); ++it)
      if (it->first == link) return it->second;
    return "";
  }
  bool got(Link link, const char* part) const {
    for (const auto& m : sent)
      if (m.first == link && m.second.find(part) != std::string::npos) return true;
    return false;
  }
};

const char* kToken = "00112233445566778899aabbccddeeff";
const std::string kAppNonce = "fedcba9876543210fedcba9876543210";

struct Rig {
  Fake port;
  Session session;
  explicit Rig(const char* token = "") {
    session.begin(port, {"02d15b000001", "Test", "v0", {2, 4, false, false}, 2, false, 8192, nullptr}, token);
  }
  void say(Link link, const std::string& s, uint32_t now = 0) { session.text(link, s.c_str(), s.size(), now); }
  std::string nonce(Link link) {
    for (const auto& m : port.sent)
      if (m.first == link && m.second.find("\"hello\"") != std::string::npos) {
        const size_t at = m.second.find("\"nonce\":\"") + 9;
        return m.second.substr(at, 32);
      }
    return "";
  }
  void auth(Link link, const char* token = kToken) {
    char proof[kProofChars + 1];
    linkProof(token, "app", nonce(link).c_str(), kAppNonce.c_str(), proof);
    say(link, "{\"t\":\"auth\",\"nonce\":\"" + kAppNonce + "\",\"proof\":\"" + proof + "\"}");
  }
  void strip(Link link, bool last = true, uint16_t y = 0) {
    const uint8_t data[] = {1, uint8_t(last), 5, 0, uint8_t(y), 0, 1, 0, 0xf8, 0, 7, 0xe0};
    session.binary(link, data, sizeof data, 0);
  }
};

void test_pairing_stores_a_token_and_authenticates() {
  Rig r;
  r.session.open(1);
  TEST_ASSERT_TRUE(r.port.got(1, "\"paired\":false"));
  r.say(1, "{\"t\":\"pair\"}");
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"pairing\",\"expires\":60}", r.port.last(1).c_str());
  const std::string code = r.session.pairingCode();
  r.say(1, "{\"t\":\"code\",\"code\":\"" + code + "\"}");
  TEST_ASSERT_EQUAL(32, r.port.token.size());
  TEST_ASSERT_TRUE(r.port.got(1, r.port.token.c_str()));
  TEST_ASSERT_TRUE(r.port.got(1, "{\"t\":\"ready\"}"));
  TEST_ASSERT_TRUE(r.port.got(1, "\"status\""));
  TEST_ASSERT_EQUAL(1, r.port.app);
  TEST_ASSERT_NULL(r.session.pairingCode());
}

void test_auth_newest_wins_and_wrong_token_is_denied() {
  Rig r(kToken);
  r.session.open(1);
  r.session.open(2);
  TEST_ASSERT_TRUE(r.nonce(1) != r.nonce(2));
  r.say(1, "{\"t\":\"pair\"}");
  TEST_ASSERT_TRUE(r.port.got(1, "\"paired\""));
  r.auth(1, "ffffffffffffffffffffffffffffffff");
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"denied\",\"reason\":\"token\"}", r.port.last(1).c_str());
  r.auth(1);
  char proof[kProofChars + 1];
  linkProof(kToken, "display", r.nonce(1).c_str(), kAppNonce.c_str(), proof);
  TEST_ASSERT_TRUE(r.port.got(1, proof));
  r.auth(2);
  TEST_ASSERT_EQUAL(2, r.port.app);
  TEST_ASSERT_EQUAL(1, r.port.closedLinks.at(0));
  r.session.closed(1);
  TEST_ASSERT_EQUAL(2, r.port.app);
  r.session.button(1, "long");
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"button\",\"i\":1,\"g\":\"long\"}", r.port.last(2).c_str());
}

void test_an_unauthenticated_link_can_only_pair_auth_and_ping() {
  Rig r(kToken);
  r.session.open(1);
  r.say(1, "{\"t\":\"ping\"}");
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"pong\"}", r.port.last(1).c_str());
  for (const char* m : {"{\"t\":\"identify\"}", "{\"t\":\"brightness\",\"value\":9}", "{\"t\":\"unpair\"}"}) {
    r.say(1, m);
    TEST_ASSERT_EQUAL_STRING("{\"t\":\"denied\",\"reason\":\"auth\"}", r.port.last(1).c_str());
  }
  r.strip(1);
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"denied\",\"reason\":\"auth\"}", r.port.last(1).c_str());
  TEST_ASSERT_EQUAL(0, r.port.strips + r.port.identified + r.port.level);
  TEST_ASSERT_TRUE(r.session.paired());
}

void test_frames_are_answered_once_on_the_panel() {
  Rig r(kToken);
  r.session.open(1);
  r.auth(1);
  r.strip(1, false);
  TEST_ASSERT_FALSE(r.port.got(1, "shown"));
  r.strip(1);
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"shown\",\"seq\":5}", r.port.last(1).c_str());
  r.strip(1, true, 9);
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"error\",\"msg\":\"strip: bad rows\"}", r.port.last(1).c_str());
  r.port.drawn = Drawn::Later;  // e-ink
  r.port.sent.clear();
  r.strip(1);
  TEST_ASSERT_EQUAL(0, r.port.sent.size());
  r.session.shown(5);
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"shown\",\"seq\":5}", r.port.last(1).c_str());
}

void test_timers_unpair_and_takeover() {
  Rig r;
  r.session.open(1);
  r.session.open(2);
  r.say(1, "{\"t\":\"pair\"}");
  r.say(2, "{\"t\":\"pair\"}", 100);
  TEST_ASSERT_TRUE(r.port.got(1, "\"expired\""));
  r.session.tick(60100);
  TEST_ASSERT_EQUAL_STRING("{\"t\":\"denied\",\"reason\":\"expired\"}", r.port.last(2).c_str());

  Rig p(kToken);
  p.session.open(1);
  p.auth(1);
  p.port.sent.clear();
  p.session.tick(29999);
  TEST_ASSERT_EQUAL(0, p.port.sent.size());
  p.session.tick(30000);
  TEST_ASSERT_TRUE(p.port.got(1, "\"status\""));
  p.session.tick(35000);  // silent too long
  TEST_ASSERT_EQUAL(0, p.port.app);
  TEST_ASSERT_EQUAL(1, p.port.closedLinks.at(0));

  p.session.open(2);
  p.auth(2);
  p.say(2, "{\"t\":\"unpair\"}");
  TEST_ASSERT_EQUAL_STRING("", p.port.token.c_str());
  TEST_ASSERT_FALSE(p.session.paired());
  TEST_ASSERT_EQUAL(0, p.port.app);
  TEST_ASSERT_EQUAL(2, p.port.closedLinks.back());
}

void test_link_table_is_bounded() {
  Rig r;
  for (Link i = 1; i <= Session::kLinks; ++i) r.session.open(i);
  r.session.open(99);
  TEST_ASSERT_EQUAL(99, r.port.closedLinks.at(0));
  r.session.closed(1);
  r.session.open(100);
  TEST_ASSERT_TRUE(r.port.got(100, "hello"));
}
}  // namespace

void setUp() {}
void tearDown() {}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_pairing_stores_a_token_and_authenticates);
  RUN_TEST(test_auth_newest_wins_and_wrong_token_is_denied);
  RUN_TEST(test_an_unauthenticated_link_can_only_pair_auth_and_ping);
  RUN_TEST(test_frames_are_answered_once_on_the_panel);
  RUN_TEST(test_timers_unpair_and_takeover);
  RUN_TEST(test_link_table_is_bounded);
  return UNITY_END();
}
