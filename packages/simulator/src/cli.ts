import { networkInterfaces } from "node:os";
import { parseArgs } from "node:util";
import { DEFAULT_PORT, WS_PATH } from "@display-hub/core";
import { VirtualDisplay } from "./display.ts";
import { isPresetName, presetId, presets } from "./presets.ts";
import { startWeb } from "./web/server.ts";

const usage = `Usage: pnpm sim [presets...] [options]
  presets            ${Object.keys(presets).join(" ")}  (default: cyd sticks3 nmtv x4)
  --no-mdns          do not advertise over mDNS
  --port <n>         first display port, counting up (default ${DEFAULT_PORT})
  --web-port <n>     demo page on 127.0.0.1 (default 7790)
  --code <6 digits>  fixed pairing code`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "no-mdns": { type: "boolean" },
    port: { type: "string", default: String(DEFAULT_PORT) },
    "web-port": { type: "string", default: "7790" },
    code: { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});

function fail(message: string): never {
  console.error(`${message}\n${usage}`);
  process.exit(1);
}

if (values.help) {
  console.log(usage);
  process.exit(0);
}
if (values.code !== undefined && !/^\d{6}$/.test(values.code)) fail("--code needs 6 digits");
const port = Number(values.port);
const webPort = Number(values["web-port"]);
if (![port, webPort].every((n) => Number.isInteger(n) && n >= 0 && n <= 65_535)) fail("bad port");

const names = positionals.filter((name) => name !== "--");
const displays = (names.length ? names : ["cyd", "sticks3", "nmtv", "x4"]).map((name, index) => {
  if (!isPresetName(name)) fail(`unknown preset "${name}"`);
  return new VirtualDisplay({ id: presetId(name), ...presets[name], port: port && port + index, code: values.code, advertise: !values["no-mdns"] });
});

const hosts = Object.values(networkInterfaces()).flatMap((list) => list ?? []).filter((a) => a.family === "IPv4" && !a.internal).map((a) => a.address);

for (const display of displays) {
  await display.start();
  display.on("code", (code) => code && console.log(`${display.model}: pairing code ${code}`));
  display.on("fault", (message) => console.warn(`${display.model}: ${message}`));
  const addresses = ["127.0.0.1", ...hosts].map((host) => `ws://${host}:${display.port}${WS_PATH}`);
  console.log(`${display.model} (${display.id})  ${addresses.join("  ")}`);
}
const web = await startWeb(displays, webPort);
const address = web.address();
console.log(`Demo page: http://127.0.0.1:${typeof address === "object" && address ? address.port : webPort}/`);
console.log(values.code ? `Pairing code: ${values.code}` : "Pairing codes appear here and on the page when an app asks to pair.");

async function shutdown(): Promise<void> {
  web.closeAllConnections();
  web.close();
  await Promise.all(displays.map((display) => display.stop()));
  process.exit(0);
}
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
