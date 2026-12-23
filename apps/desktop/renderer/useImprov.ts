import { ImprovSerial } from "@improv-wifi/serial-sdk/dist/serial.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { improvMessage } from "./improvText.ts";

const DETECT_MS = 10_000; // opening the port can restart the board
const PROVISION_MS = 30_000;

// The SDK logs the bytes it writes, which would include the password: it gets a mute logger.
const silent = { log: () => {}, error: () => {}, debug: () => {} };

export interface DeviceInfo { name: string; firmware: string; version: string; chip: string }
export type Phase =
  | { step: "idle"; error?: string }
  | { step: "opening" }
  | { step: "ready" | "joining"; info: DeviceInfo; error?: string }
  | { step: "done"; info: DeviceInfo; url: string | undefined };

interface Session { port: SerialPort; client: ImprovSerial | null }

async function release({ port, client }: Session): Promise<void> {
  await client?.close().catch(() => undefined);
  await port.close().catch(() => undefined);
}

/** One USB provisioning session. The port is released on success, cancel, failure and unmount. */
export function useImprov() {
  const [phase, setPhase] = useState<Phase>({ step: "idle" });
  const session = useRef<Session | null>(null);
  const attempt = useRef(0);

  const end = useCallback(async () => {
    attempt.current++;
    const current = session.current;
    session.current = null;
    if (current) await release(current);
  }, []);
  useEffect(() => () => void end(), [end]);

  const cancel = useCallback(async () => {
    await end();
    setPhase({ step: "idle" });
  }, [end]);

  const connect = useCallback(async () => {
    await end();
    const mine = attempt.current;
    let port: SerialPort;
    try {
      port = await navigator.serial.requestPort();
    } catch {
      return setPhase({ step: "idle" }); // the list was closed without a choice
    }
    setPhase({ step: "opening" });
    const current: Session = { port, client: null };
    try {
      await port.open({ baudRate: 115_200 });
      if (attempt.current !== mine) return await release(current);
      session.current = current;
      current.client = new ImprovSerial(port, silent);
      const info = await current.client.initialize(DETECT_MS);
      if (attempt.current !== mine) return await release(current);
      if (!info) throw new Error("Improv Wi-Fi Serial not detected");
      setPhase({ step: "ready", info: { name: info.name, firmware: info.firmware, version: info.version, chip: info.chipFamily } });
    } catch (error) {
      await release(current);
      if (attempt.current !== mine) return;
      session.current = null;
      setPhase({ step: "idle", error: improvMessage(error) });
    }
  }, [end]);

  const join = useCallback(async (info: DeviceInfo, ssid: string, password: string) => {
    const client = session.current?.client;
    if (!client) return setPhase({ step: "idle", error: "The connection was closed. Choose the port again." });
    const mine = attempt.current;
    setPhase({ step: "joining", info });
    try {
      await client.provision(ssid, password, PROVISION_MS);
      if (attempt.current !== mine) return;
      const url = client.nextUrl;
      await end();
      setPhase({ step: "done", info, url });
    } catch (error) {
      // The port stays open so the password can be corrected.
      if (attempt.current === mine) setPhase({ step: "ready", info, error: improvMessage(error) });
    }
  }, [end]);

  return { phase, connect, join, cancel };
}
