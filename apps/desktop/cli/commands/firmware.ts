import { visible } from "../safe.ts";
import type { FlashResult, WifiResult } from "../../electron/setup/types.ts";
import { choosePort, needed, quoted } from "../choose.ts";
import { requireYes, UsageError, type Context, type Group, type Output } from "../command.ts";
import { table } from "../output.ts";
import { runJob } from "../progress.ts";

const port = { port: { type: "string" } } as const;

async function chooseBoard(context: Context) {
  const boards = await context.client.setup.boards();
  const choices = boards.length ? `Boards: ${boards.map((b) => visible(b.id)).join(", ")}.` : "This copy of the app came without firmware.";
  const id = needed(context, "board", choices);
  const board = boards.find((b) => b.id === id);
  if (!board) throw new UsageError(`There is no firmware for "${visible(id)}". ${choices}`);
  return board;
}

async function flash(context: Context): Promise<Output> {
  // Everything that can be wrong is found before the board is touched.
  const board = await chooseBoard(context);
  const usb = await choosePort(context);
  const network = context.text("network");
  if (network !== undefined) {
    const { names } = await context.client.setup.networks();
    if (!names.includes(network)) {
      const saved = names.length ? `Saved: ${names.map(visible).join(", ")}.` : "No network is saved.";
      throw new UsageError(`There is no saved network called "${visible(network)}". ${saved} Save one with: dhub wifi save <name>`);
    }
  }
  const backup = !context.flag("no-backup");
  const erase = context.flag("erase");
  requireYes(context, [
    visible(`This puts ${board.label} firmware (${board.id}, ${board.version}) on the board on ${usb.name} (${usb.label}).`),
    "What is on that board is replaced.",
    backup ? "A backup is saved first." : "No backup is made, so it cannot be put back.",
    erase ? "--erase also wipes everything the board has saved, such as WiFi and pairing." : "Its saved settings are kept.",
  ].join(" "));

  const result = await runJob<FlashResult>(context, "flash", { port: usb.name, board: board.id, backup, erase });
  const done = `${visible(`Flashed ${result.board} ${result.version} on ${usb.name}.`)}${result.backup ? `\nBackup: ${visible(result.backup)}` : ""}`;
  if (network === undefined) return { json: result, text: done };
  let wifi: WifiResult;
  try {
    wifi = await runJob<WifiResult>(context, "wifi", { port: usb.name, network: { saved: network } });
  } catch (error) {
    const retry = visible(`dhub wifi setup --port ${quoted(usb.name)} --network ${quoted(network)}`);
    throw new Error(`${done}\nFlashing worked, but WiFi was not set up: ${(error as Error).message}\nTry again with: ${retry}`);
  }
  return { json: { ...result, wifi }, text: `${done}\n${visible(`The board joined ${wifi.name}.${wifi.url ? ` ${wifi.url}` : ""}`)}` };
}

export const firmware: Group = {
  title: "Firmware",
  commands: [
    {
      name: "firmware boards", summary: "Boards this app has firmware for",
      async run({ client }) {
        const boards = await client.setup.boards();
        const rows = boards.map((b) => [b.id, b.label, b.chip, b.version]);
        return { json: boards, text: rows.length ? table([["Board", "Name", "Chip", "Version"], ...rows]) : "This copy of the app came without firmware." };
      },
    },
    {
      name: "firmware ports", summary: "Boards plugged in over USB",
      async run({ client }) {
        const ports = await client.setup.ports();
        return { json: ports, text: ports.length ? table(ports.map((p) => [p.name, p.label])) : "No board is connected." };
      },
    },
    {
      name: "firmware backup", flags: "--port <port>", summary: "Save everything on a board to a file", options: port,
      async run(context) {
        const usb = await choosePort(context);
        const file = await runJob<string>(context, "backup", usb.name);
        return { json: { file }, text: `Backup: ${visible(file)}` };
      },
    },
    {
      name: "firmware flash", flags: "--port <port> --board <id> --yes [--no-backup] [--erase] [--network <saved name>]",
      summary: "Put Display Hub firmware on a board",
      options: {
        ...port, board: { type: "string" }, yes: { type: "boolean" }, network: { type: "string" },
        "no-backup": { type: "boolean" }, erase: { type: "boolean" },
      },
      run: flash,
    },
    {
      name: "firmware cancel", summary: "Stop the board job that is running",
      async run({ client }) {
        await client.setup.cancel();
        return { json: { cancelled: true }, text: "Stopped. A board that was being written must be flashed again." };
      },
    },
  ],
};
