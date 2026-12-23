import { clipboard, ipcMain, type BrowserWindow } from "electron";
import { join } from "node:path";
import { z } from "zod";
import type { createCli } from "../cli/index.ts";
import { cliSettingsSchema, type CliSettings } from "../cli/settings.ts";
import { fromStudio } from "./bridge.ts";
import { CLI_CONFIGURE, CLI_COPY, CLI_STATUS, type CliCommand, type CliView } from "./channels.ts";
import { callChecked } from "./methods.ts";

const AGENT_LINE = 'Run "dhub guide" to learn how to control my Display Hub displays.';

/** How to connect this computer: the packaged app ships `dhub`, a checkout runs it through pnpm. */
const commandLines = (packaged: boolean): Record<CliCommand, string> => ({
  setup: packaged ? `"${join(process.resourcesPath, "dhub")}" setup` : "pnpm cli setup",
  agent: AGENT_LINE,
});

const checks = {
  status: z.tuple([]),
  configure: z.tuple([cliSettingsSchema]),
  copy: z.tuple([z.enum(["setup", "agent"])]),
};
const channels: [string, keyof typeof checks][] = [[CLI_STATUS, "status"], [CLI_CONFIGURE, "configure"], [CLI_COPY, "copy"]];

interface Options {
  cli: ReturnType<typeof createCli>;
  studio: () => BrowserWindow | null;
  origin: string;
  packaged: boolean;
  log: (message: string) => void;
}

/**
 * Starts the command line and lets the studio window, and nothing else, read and change its settings.
 * The returned function removes the handlers and waits for a change still being applied.
 */
export function registerCliBridge({ cli, studio, origin, packaged, log }: Options): () => Promise<unknown> {
  const commands = commandLines(packaged);
  // One at a time: the page must not read settings before they are loaded, or start the socket twice.
  let queue: Promise<unknown> = cli.start().catch((error: unknown) => log(`The command line could not start: ${String(error)}`));
  const inTurn = <T>(job: () => T | Promise<T>): Promise<T> => {
    const next = queue.then(job);
    queue = next.catch(() => undefined);
    return next;
  };
  const view = (): CliView => ({ ...cli.status(), commands });
  const actions = {
    status: () => inTurn(view),
    configure: (settings: CliSettings) => inTurn(async () => {
      await cli.configure(settings);
      return view();
    }),
    copy: (command: CliCommand) => clipboard.writeText(commands[command]),
  };
  for (const [channel, name] of channels) {
    ipcMain.handle(channel, (event, ...args: unknown[]) =>
      fromStudio(event, studio(), origin) ? callChecked(checks, actions, name, args) : { ok: false, message: "Refused." });
  }
  return () => {
    for (const [channel] of channels) ipcMain.removeHandler(channel);
    return queue;
  };
}
