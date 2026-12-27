import { visible } from "../safe.ts";
import type { FlashResult } from "../../electron/setup/types.ts";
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

const SAVE_HINT = "Save one with: dhub wifi save <name>";

/** The saved network to put on the board; null leaves its WiFi as it is. */
async function chooseNetwork(context: Context): Promise<string | null> {
  const asked = context.text("network");
  if (context.flag("no-network")) {
    if (asked !== undefined) throw new UsageError("Use --network or --no-network, not both.");
    return null;
  }
  const { names } = await context.client.setup.networks();
  const saved = names.map(visible).join(", ");
  if (asked !== undefined) {
    if (names.includes(asked)) return asked;
    throw new UsageError(`There is no saved network called "${visible(asked)}". ${names.length ? `Saved: ${saved}.` : "No network is saved."} ${SAVE_HINT}`);
  }
  if (names.length > 1) throw new UsageError(`Several networks are saved: ${saved}. Say which with --network <name>, or use --no-network.`);
  return names[0] ?? null;
}

async function flash(context: Context): Promise<Output> {
  // Everything that can be wrong is found before the board is touched.
  const board = await chooseBoard(context);
  const usb = await choosePort(context);
  const network = await chooseNetwork(context);
  const unsaved = network === null && !context.flag("no-network") ? `No network is saved. ${SAVE_HINT}` : "";
  const backup = !context.flag("no-backup");
  const erase = context.flag("erase");
  requireYes(context, [
    visible(`This puts ${board.label} firmware (${board.id}, ${board.version}) on the board on ${usb.name} (${usb.label}).`),
    "What is on that board is replaced.",
    backup ? "A backup is saved first." : "No backup is made, so it cannot be put back.",
    erase ? "--erase also wipes everything the board has saved, such as WiFi and pairing." : "Its saved settings are kept.",
    network !== null ? `It is given the WiFi network ${network}.` : erase ? "No WiFi network is written." : "Its WiFi is left as it is.",
    unsaved,
  ].join(" ").trim());

  const result = await runJob<FlashResult>(context, "flash", { port: usb.ref, board: board.id, backup, erase, network: network === null ? null : { saved: network } });
  const done = `${visible(`Flashed ${result.board} ${result.version} on ${usb.name}.`)}${result.backup ? `\nBackup: ${visible(result.backup)}` : ""}`;
  const { wifi } = result;
  if (!wifi) return { json: result, text: unsaved ? `${done}\n${unsaved}` : done };
  if (!wifi.joined) {
    const retry = visible(`dhub wifi setup --port ${quoted(usb.name)} --network ${quoted(wifi.network)}`);
    throw new Error(`${done}\nFlashing worked, but WiFi was not set up: ${visible(wifi.message)}\nTry again with: ${retry}`);
  }
  return { json: result, text: `${done}\n${visible(`The board joined ${wifi.network}.`)}` };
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
        const file = await runJob<string>(context, "backup", usb.ref);
        return { json: { file }, text: `Backup: ${visible(file)}` };
      },
    },
    {
      name: "firmware flash", flags: "--port <port> --board <id> --yes [--no-backup] [--erase] [--network <saved name> | --no-network]",
      summary: "Put Display Hub firmware and a saved WiFi network on a board",
      options: {
        ...port, board: { type: "string" }, yes: { type: "boolean" }, network: { type: "string" },
        "no-network": { type: "boolean" }, "no-backup": { type: "boolean" }, erase: { type: "boolean" },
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
