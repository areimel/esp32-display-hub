import type { HubApi, RenderFrame } from "@display-hub/core";
import type { Setup } from "../setup/index.ts";
import { pictureFromFile, toPngBase64 } from "./pictures.ts";
import { createCliServer } from "./server.ts";
import { createCliSettings, type CliSettings } from "./settings.ts";
import { socketPath, type HostApi } from "./wire.ts";

interface Options { dir: string; version: string; hub: HubApi; setup: Setup; render: RenderFrame; open: () => void; log: (message: string) => void }

export interface CliStatus extends CliSettings { running: boolean; error: string | null }

/** The command line's side of the app: its settings, and the socket that follows them. */
export function createCli({ dir, version, hub, setup, render, open, log }: Options) {
  const store = createCliSettings(dir, log);
  let settings: CliSettings = { enabled: false, access: "read" };
  let error: string | null = null;

  const host: HostApi = {
    info: async () => ({ version, access: settings.access }),
    open: async () => open(),
    preview: async (screen, panel) => {
      const { library, data } = await hub.getState();
      return toPngBase64(await render({ screen, panel, settings: library.settings, data, now: Date.now() }), panel);
    },
    importPicture: async (file) => pictureFromFile(file),
  };
  const server = createCliServer({ path: socketPath(dir), hub, host, setup, access: () => settings.access });

  const apply = async (): Promise<void> => {
    error = null;
    try {
      await (settings.enabled ? server.start() : server.stop());
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
      log(`The command line could not start: ${error}`);
    }
  };
  const status = (): CliStatus => ({ ...settings, running: server.running, error });

  return {
    status,
    async start(): Promise<void> {
      settings = await store.load();
      await apply();
    },
    async configure(next: CliSettings): Promise<CliStatus> {
      await store.save(next);
      settings = next;
      await apply();
      return status();
    },
    stop: () => server.stop(),
  };
}
