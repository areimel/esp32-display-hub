import { ImprovSerialCurrentState } from "@improv-wifi/serial-sdk/dist/const.js";
import { ImprovSerial } from "@improv-wifi/serial-sdk/dist/serial.js";
import type { WifiResult } from "../../electron/setup/types.ts";

const DETECT_MS = 15_000; // opening the port can restart the board
const PROVISION_MS = 30_000;
const JOIN_MS = 30_000;
const POLL_MS = 1000;

export const NOT_JOINED = "The board did not get onto the network. Check the name and password, and that it is a 2.4 GHz network.";

// The SDK logs the bytes it writes, which would include the password: it gets a mute logger.
const silent = { log: () => {}, error: () => {}, debug: () => {} };

/** Opens the port, talks Improv Serial to the board and closes it again. */
async function withBoard<T>(port: SerialPort, work: (client: ImprovSerial, name: string) => Promise<T>): Promise<T> {
  await port.open({ baudRate: 115_200 });
  const client = new ImprovSerial(port, silent);
  try {
    const info = await client.initialize(DETECT_MS);
    if (!info) throw new Error("Improv Wi-Fi Serial not detected");
    return await work(client, info.name);
  } finally {
    await client.close().catch(() => undefined);
    await port.close().catch(() => undefined);
  }
}

/** Puts the board on a network over USB. */
export const joinWifi = (port: SerialPort, ssid: string, password: string): Promise<WifiResult> =>
  withBoard(port, async (client, name) => {
    await client.provision(ssid, password, PROVISION_MS);
    return { name, url: client.nextUrl ?? null };
  });

/** Waits for a board to say it is on its network. It only says when asked. */
export function waitForNetwork(port: SerialPort): Promise<void> {
  const until = Date.now() + JOIN_MS;
  return withBoard(port, async (client) => {
    while (client.state !== ImprovSerialCurrentState.PROVISIONED) {
      if (Date.now() >= until) throw new Error(NOT_JOINED);
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      // A board busy connecting can miss a question.
      await client.requestCurrentState(2 * POLL_MS).catch(() => undefined);
    }
  });
}
