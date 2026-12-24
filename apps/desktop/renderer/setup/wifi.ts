import { ImprovSerial } from "@improv-wifi/serial-sdk/dist/serial.js";
import type { WifiResult } from "../../electron/setup/types.ts";

const DETECT_MS = 15_000; // opening the port can restart the board
const PROVISION_MS = 30_000;

// The SDK logs the bytes it writes, which would include the password: it gets a mute logger.
const silent = { log: () => {}, error: () => {}, debug: () => {} };

/** Puts the board on a network over USB (Improv Serial). */
export async function joinWifi(port: SerialPort, ssid: string, password: string): Promise<WifiResult> {
  await port.open({ baudRate: 115_200 });
  const client = new ImprovSerial(port, silent);
  try {
    const info = await client.initialize(DETECT_MS);
    if (!info) throw new Error("Improv Wi-Fi Serial not detected");
    await client.provision(ssid, password, PROVISION_MS);
    return { name: info.name, url: client.nextUrl ?? null };
  } finally {
    await client.close().catch(() => undefined);
    await port.close().catch(() => undefined);
  }
}
