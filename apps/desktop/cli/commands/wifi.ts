import { visible } from "../safe.ts";
import type { WifiResult } from "../../electron/setup/types.ts";
import { choosePort, needed } from "../choose.ts";
import { requireYes, type Context, type Group, type Output } from "../command.ts";
import { runJob } from "../progress.ts";

const UNENCRYPTED = "This computer has no keyring, so saved WiFi passwords are stored unencrypted in a file only you can read.";

/** Typed at a hidden prompt, or piped in. Empty means the network is open. */
async function readPassword({ io }: Context, network: string): Promise<string> {
  if (io.tty.stdin) return io.secret(`Password for ${visible(network)} (leave empty for an open network): `);
  return (await io.stdin()).replace(/\r?\n$/, "");
}

async function warnUnencrypted(context: Context): Promise<void> {
  if (!(await context.client.setup.networks()).encrypted) context.io.err(`Warning: ${UNENCRYPTED}`);
}

async function join(context: Context): Promise<Output> {
  const name = needed(context, "network", "See: dhub wifi list");
  const usb = await choosePort(context);
  const saved = (await context.client.setup.networks()).names.includes(name);
  const remember = context.flag("remember") && !saved;
  if (remember) await warnUnencrypted(context);
  const network = saved ? { saved: name } : { ssid: name, password: await readPassword(context, name), remember };
  const result = await runJob<WifiResult>(context, "wifi", { port: usb.name, network });
  return {
    json: result,
    text: `${visible(`The board joined ${result.name}.${result.url ? ` ${result.url}` : ""}`)}\nNext, pair it: dhub displays found`,
  };
}

export const wifi: Group = {
  title: "WiFi",
  commands: [
    {
      name: "wifi list", summary: "Saved networks (names only)",
      async run({ client }) {
        const networks = await client.setup.networks();
        const names = networks.names.length ? networks.names.map(visible).join("\n") : "No network is saved.";
        return { json: networks, text: networks.encrypted ? names : `${names}\n${UNENCRYPTED}` };
      },
    },
    {
      name: "wifi save", args: "<name>", summary: "Save a network; asks for its password",
      async run(context) {
        const name = context.arg(0);
        await warnUnencrypted(context);
        await context.client.setup.saveNetwork(name, await readPassword(context, name));
        return { json: { saved: name }, text: `Saved ${visible(name)}.` };
      },
    },
    {
      name: "wifi forget", args: "<name>", flags: "--yes", summary: "Remove a saved network", options: { yes: { type: "boolean" } },
      async run(context) {
        const name = context.arg(0);
        const { names } = await context.client.setup.networks();
        if (!names.includes(name)) throw new Error(`There is no saved network called "${visible(name)}".`);
        requireYes(context, `This forgets the network ${visible(name)} and its password.`);
        await context.client.setup.forgetNetwork(name);
        return { json: { forgotten: name }, text: `Forgot ${visible(name)}.` };
      },
    },
    {
      name: "wifi setup", flags: "--port <port> --network <name> [--remember]", summary: "Put a flashed board on WiFi",
      options: { port: { type: "string" }, network: { type: "string" }, remember: { type: "boolean" } },
      run: join,
    },
  ],
};
