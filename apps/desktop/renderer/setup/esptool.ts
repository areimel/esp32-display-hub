import { md5 } from "@noble/hashes/legacy.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { ESPLoader, Transport } from "esptool-js";
import { isLocked, type Loader } from "./flasher.ts";

const BAUD = 460_800;
const quiet = { clean: () => {}, write: () => {}, writeLine: () => {} };

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Holds the chip in reset and lets go. The library's own "hard_reset" only lets go, so the board
 * would stay in the flasher. DTR stays off: it would start the chip in its bootloader.
 */
export async function restartBoard(transport: Pick<Transport, "setDTR" | "setRTS">): Promise<void> {
  await transport.setDTR(false);
  await transport.setRTS(true);
  await wait(200);
  await transport.setRTS(false);
  await wait(1000); // a board with built-in USB drops off the bus now, before anyone looks for it
}

/** Espressif's loader on one open port. */
export function createLoader(port: SerialPort): { loader: Loader; close(): Promise<void> } {
  const transport = new Transport(port, false);
  const esp = new ESPLoader({ transport, baudrate: BAUD, romBaudrate: 115_200, terminal: quiet });
  return {
    loader: {
      get chip() { return esp.chip; },
      main: () => esp.main(),
      detectFlashSize: () => esp.detectFlashSize(),
      locked: () => isLocked(esp.chip.CHIP_NAME, (register) => esp.readReg(register)),
      mac: () => esp.chip.readMac(esp),
      async holds(data) {
        await transport.drainInput(); // readFlash leaves the board's closing message unread
        return (await esp.flashMd5sum(0, data.length)) === bytesToHex(md5(data));
      },
      readFlash: (address, size, onPacket) => esp.readFlash(address, size, onPacket),
      eraseFlash: () => esp.eraseFlash(),
      write: (parts, onProgress) => esp.writeFlash({
        fileArray: parts, flashMode: "keep", flashFreq: "keep", flashSize: "keep", eraseAll: false, compress: true,
        reportProgress: onProgress, calculateMD5Hash: (image) => bytesToHex(md5(image)),
      }),
      after: () => restartBoard(transport),
    },
    close: () => transport.disconnect(),
  };
}
