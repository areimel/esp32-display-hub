#include "NetInternal.h"

#if FEATURE_WIFI
#include <esp_partition.h>
#include <mbedtls/platform_util.h>

#include "Log.h"
#include "WifiHandover.h"

namespace net {

// The handover is the first sector of the spiffs partition, which nothing mounts.
void importHandover() {
  const esp_partition_t* part =
      esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, nullptr);
  uint8_t record[handover::kMaxRecord];
  if (!part || esp_partition_read(part, 0, record, sizeof record) != ESP_OK) return;
  char ssid[handover::kSsidSize], pass[handover::kPassSize];
  if (handover::parse(record, sizeof record, ssid, pass)) {
    // Wiped only once saved, so a power cut or a failed write repeats the import at the next boot.
    if (!storeCredentials(ssid, pass)) LOG_E("wifi: could not save the network sent with the firmware");
    else if (esp_partition_erase_range(part, 0, part->erase_size) != ESP_OK)
      LOG_E("wifi: saved %s, but could not wipe its handover", ssid);
    else LOG_I("wifi: saved %s, sent with the firmware", ssid);
    mbedtls_platform_zeroize(pass, sizeof pass);
  }
  mbedtls_platform_zeroize(record, sizeof record);
}

}  // namespace net
#endif
