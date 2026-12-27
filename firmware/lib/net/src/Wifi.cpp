#include "Net.h"

#if FEATURE_WIFI
#include <WiFi.h>
#include <esp_wifi.h>
#include <string.h>

#include "Every.h"
#include "Log.h"
#include "NetInternal.h"
#include "Settings.h"

namespace {
Every retry(10000);
bool haveCreds = false;
bool storageFlash = true;  // IDF default after esp_wifi_init with WiFi.persistent(true)
char ip[16] = "";
// Our own copy: credentials left to the driver's flash storage were gone after a reboot, probably because
// it writes nothing when asked to store the config it already holds in RAM.
Settings store("wifi");
constexpr char kSsid[] = "ssid", kPass[] = "pass";
}  // namespace

namespace net {

bool staConfigured() {
  wifi_config_t c{};
  return esp_wifi_get_config(WIFI_IF_STA, &c) == ESP_OK && c.sta.ssid[0] != 0;
}

void setStaStorageFlash(bool flash) {
  if (esp_wifi_set_storage(flash ? WIFI_STORAGE_FLASH : WIFI_STORAGE_RAM) == ESP_OK) storageFlash = flash;
}

bool staStorageFlash() { return storageFlash; }

bool storeCredentials(const char* ssid, const char* pass) {
  return store.putString(kPass, pass) && store.putString(kSsid, ssid);
}

bool saveCredentials() {
  wifi_config_t c{};
  if (esp_wifi_get_config(WIFI_IF_STA, &c) != ESP_OK || !c.sta.ssid[0]) return false;
  char ssid[sizeof c.sta.ssid + 1] = "", pass[sizeof c.sta.password + 1] = "";  // the driver's may lack a final 0
  memcpy(ssid, c.sta.ssid, sizeof c.sta.ssid);
  memcpy(pass, c.sta.password, sizeof c.sta.password);
  return storeCredentials(ssid, pass);
}

void beginWifi(const char* hostname, const char* devSsid, const char* devPass) {
  WiFi.setHostname(hostname);  // before mode(): the STA netif takes the hostname when STA is enabled
  WiFi.persistent(true);
  WiFi.mode(WIFI_STA);         // loads any config the driver stored, so staConfigured() can see it
  importHandover();            // before the stored credentials are read
  char ssid[33], pass[65];
  if (store.getString(kSsid, ssid, sizeof ssid) && ssid[0]) {  // provisioned credentials win
    store.getString(kPass, pass, sizeof pass);
    setStaStorageFlash(false);
    WiFi.begin(ssid, pass);
    haveCreds = true;
  } else if (staConfigured()) {  // stored by the driver, e.g. by earlier firmware
    WiFi.begin();
    haveCreds = true;
  } else if (devSsid && devSsid[0]) {
    LOG_I("wifi: using dev credentials for %s", devSsid);
    // RAM storage for this whole session: dev credentials never reach flash, so they never
    // replace Improv-provisioned ones.
    setStaStorageFlash(false);
    WiFi.begin(devSsid, devPass ? devPass : "");
    haveCreds = true;
  } else {
    LOG_I("wifi: no credentials; provision via Improv");
  }
}

void updateWifi(uint32_t now) {
  if (WiFi.status() == WL_CONNECTED) {
    if (!ip[0]) {
      snprintf(ip, sizeof ip, "%s", WiFi.localIP().toString().c_str());
      LOG_I("wifi: connected, ip %s", ip);
    }
    return;
  }
  ip[0] = 0;
  if (improvProvisioning()) return;  // an Improv attempt owns the connection; do not fight it
  // Follows the live config rather than latching, so credentials restored or cleared after a failed
  // Improv attempt are reflected here.
  haveCreds = staConfigured();
  // Skip while the stack is already mid-attempt (WL_IDLE_STATUS); it also auto-reconnects on its own.
  if (haveCreds && WiFi.status() != WL_IDLE_STATUS && retry.due(now)) {
    LOG_I("wifi: reconnecting");
    WiFi.reconnect();
  }
}

WifiState wifiState() {
  if (WiFi.status() == WL_CONNECTED) return WifiState::Connected;
  return haveCreds ? WifiState::Connecting : WifiState::NoCredentials;
}

const char* ipAddress() { return WiFi.status() == WL_CONNECTED && ip[0] ? ip : ""; }

}  // namespace net
#endif
