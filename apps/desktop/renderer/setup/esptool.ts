import { md5 } from "@noble/hashes/legacy.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { ESPLoader, Transport } from "esptool-js";
import type { Loader } from "./flasher.ts";

const BAUD = 460_800;
const quiet = { clean: () => {}, write: () => {}, writeLine: () => {} };

/** Espressif's loader on one open port. */
export function createLoader(port: SerialPort): { loader: Loader; close(): Promise<void> } {
  const transport = new Transport(port, false);
  const esp = new ESPLoader({ transport, baudrate: BAUD, romBaudrate: 115_200, terminal: quiet });
  return {
    loader: {
      get chip() { return esp.chip; },
      main: () => esp.main(),
      detectFlashSize: () => esp.detectFlashSize(),
      async locked() {
        if (esp.chip.CHIP_NAME === "ESP32") return null;
        const { parsedFlags, flashCryptCnt } = await esp.getSecurityInfo();
        // An odd number of set bits means flash encryption is on.
        const encrypted = flashCryptCnt.toString(2).replaceAll("0", "").length % 2 === 1;
        return parsedFlags.SECURE_BOOT_EN || parsedFlags.SECURE_DOWNLOAD_ENABLE || encrypted;
      },
      readFlash: (address, size, onPacket) => esp.readFlash(address, size, onPacket),
      eraseFlash: () => esp.eraseFlash(),
      write: (parts, onProgress) => esp.writeFlash({
        fileArray: parts, flashMode: "keep", flashFreq: "keep", flashSize: "keep", eraseAll: false, compress: true,
        reportProgress: onProgress, calculateMD5Hash: (image) => bytesToHex(md5(image)),
      }),
      after: () => esp.after("hard_reset"),
    },
    close: () => transport.disconnect(),
  };
}
