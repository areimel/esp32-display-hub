import { isIP } from "node:net";
import { DEFAULT_PORT, showLabel, themeIds, type FoundDevice, type HubState, type Show } from "@display-hub/core";
import { parseTarget } from "@display-hub/studio/address";
import { requireYes, UsageError, wholeNumber, type Context, type Group, type Output } from "../command.ts";
import { find, findDisplay, findPlaylist, findWidget, withTarget } from "../find.ts";
import { table } from "../output.ts";
import { visible } from "../safe.ts";
import { themeFrom } from "../widget.ts";
import { displayLines, displayReport } from "./displayReport.ts";

/** A playlist by name, or --widget with --theme; "none" or neither is nothing to show. */
function showFrom(context: Context, state: HubState, playlist: string | undefined): Show {
  const widget = context.text("widget");
  const theme = themeFrom(context);
  if (widget !== undefined && playlist !== undefined) throw new UsageError("A display shows a playlist or a widget, not both.");
  if (theme && widget === undefined) throw new UsageError("--theme goes with --widget. In a playlist each cell has its own.");
  if (widget !== undefined) return { kind: "widget", id: findWidget(state, widget).id, theme: theme ?? "dark" };
  if (playlist === undefined || playlist.toLowerCase() === "none") return null;
  return { kind: "playlist", id: findPlaylist(state, playlist).id };
}

const showOptions = { widget: { type: "string" }, theme: { type: "string" } } as const;
const WIDGET_FLAGS = `--widget <widget> [--theme ${themeIds.join("|")}]`;

/** The display as it is after a change. */
async function after(context: Context, id: string, text: (name: string) => string): Promise<Output> {
  const state = await context.client.hub.getState();
  const device = findDisplay(state, id);
  return { json: displayReport(state, device), text: text(visible(device.name)) };
}

/**
 * An IP address, host:port or dotted name is what it says, and is never looked up among found
 * displays: any device can announce itself under a name that looks like an address. Anything else
 * may be the name or id of a found display, or else a plain host name.
 */
function target(found: FoundDevice[], typed: string): { host: string; port: number } {
  const bracketed = /^\[(.+)\](?::(\d+))?$/.exec(typed);
  if (bracketed) return { host: bracketed[1]!, port: wholeNumber(bracketed[2] ?? String(DEFAULT_PORT), "The port", 1, 65_535) };
  const hasPort = /^([a-z]+:\/\/)?[^:/]+:\d+(\/.*)?$/i.test(typed);
  const explicit = hasPort || isIP(typed) !== 0 || typed.includes(".") || typed.includes("://");
  const wanted = typed.toLowerCase();
  if (!explicit && found.some((f) => f.id === typed || f.name.toLowerCase() === wanted)) {
    const { host, port } = find(found, typed, "display on the network");
    return { host, port };
  }
  const parsed = parseTarget(typed, hasPort ? "" : String(DEFAULT_PORT));
  if ("error" in parsed) throw new UsageError(parsed.error);
  return parsed;
}

async function pair(context: Context): Promise<Output> {
  const { hub } = context.client;
  const [typed] = context.args;
  const code = context.text("code");
  if ([typed !== undefined, code !== undefined, context.flag("cancel")].filter(Boolean).length !== 1) {
    throw new UsageError("Give an address or name to start, --code to finish, or --cancel.");
  }
  if (context.flag("cancel")) {
    await hub.cancelPairing();
    return { json: { cancelled: true }, text: "Pairing cancelled." };
  }
  if (typed !== undefined) {
    const state = await hub.getState();
    const where = target(state.found, typed);
    const started = await hub.startPairing(where);
    if (!started.ok) throw new Error(`${visible(`${where.host}:${where.port}`)}: ${visible(started.message)}`);
    return {
      json: { ...where, expires: started.expires },
      text: `The display at ${visible(where.host)}:${where.port} now shows a 6 digit code. Read it there, then within ${started.expires} seconds run:\n  dhub displays pair --code 123456`,
    };
  }
  if (!/^\d{6}$/.test(code!)) throw new UsageError("The code is 6 digits.");
  // Checked before the code is used up, so a typing mistake costs nothing.
  const state = await hub.getState();
  const playlist = context.text("playlist");
  const show = [playlist, context.text("widget"), context.text("theme")].some((v) => v !== undefined)
    ? showFrom(context, state, playlist) : undefined;
  const patch = {
    ...(context.text("name") !== undefined && { name: context.text("name")! }),
    ...(show !== undefined && { show }),
  };
  const finished = await hub.finishPairing(code!);
  if (!finished.ok) throw new Error(finished.retry ? `${visible(finished.message)} Try the code again.` : visible(finished.message));
  if (Object.keys(patch).length) await hub.updateDevice(finished.device.id, patch);
  return after(context, finished.device.id, (name) => `Paired ${name}.`);
}

async function step(context: Context, by: 1 | -1): Promise<Output> {
  const [device] = await withTarget(context, findDisplay);
  if (device.show?.kind !== "playlist") throw new Error(`${visible(device.name)} is not showing a playlist, so there is no other page.`);
  await context.client.hub.stepDevice(device.id, by);
  return after(context, device.id, (name) => `Moved ${name} to the ${by > 0 ? "next" : "previous"} page.`);
}

export const displays: Group = {
  title: "Displays",
  commands: [
    {
      name: "displays list", summary: "Paired displays",
      async run({ client }) {
        const state = await client.hub.getState();
        const reports = state.library.devices.map((device) => displayReport(state, device));
        return { json: reports, text: reports.length ? displayLines(reports) : "No displays are paired." };
      },
    },
    {
      name: "displays found", summary: "Displays seen on the network",
      async run({ client }) {
        const { found } = await client.hub.getState();
        const rows = found.map((f) => [f.name, `${f.host}:${f.port}`, `${f.panel.w}x${f.panel.h}`, f.paired ? "paired" : "not paired", f.id]);
        return { json: found, text: rows.length ? table(rows) : "No displays seen. You can still pair by address." };
      },
    },
    {
      name: "displays pair", args: "[address|name|id]", flags: `[--code <6 digits> [--name <name>] [--playlist <playlist> | ${WIDGET_FLAGS}]] [--cancel]`,
      summary: "Pair a display: start with its address, finish with the code it shows",
      options: { ...showOptions, code: { type: "string" }, name: { type: "string" }, playlist: { type: "string" }, cancel: { type: "boolean" } },
      run: pair,
    },
    {
      name: "displays rename", args: "<display> <name>", summary: "Rename a display",
      async run(context) {
        const [device] = await withTarget(context, findDisplay);
        await context.client.hub.updateDevice(device.id, { name: context.arg(1) });
        return after(context, device.id, (name) => `Renamed ${visible(device.name)} to ${name}.`);
      },
    },
    {
      name: "displays brightness", args: "<display> <percent>", summary: "Set brightness, 1 to 100",
      async run(context) {
        const percent = wholeNumber(context.arg(1), "Brightness", 1, 100);
        const [device] = await withTarget(context, findDisplay);
        await context.client.hub.updateDevice(device.id, { brightness: Math.max(1, Math.round((percent / 100) * 255)) });
        return after(context, device.id, (name) => `${name} is at ${percent}%.`);
      },
    },
    {
      name: "displays playlist", args: "<display> [playlist|none]", flags: `[${WIDGET_FLAGS}]`,
      summary: "Choose what a display shows: a playlist, one widget, or nothing",
      options: showOptions,
      async run(context) {
        const [device, state] = await withTarget(context, findDisplay);
        const show = showFrom(context, state, context.args[1]);
        await context.client.hub.updateDevice(device.id, { show });
        const what = show && `the ${show.kind} ${visible(showLabel(state.library, show) ?? "")}`;
        return after(context, device.id, (name) => (what ? `${name} now shows ${what}.` : `${name} shows nothing now.`));
      },
    },
    { name: "displays next", args: "<display>", summary: "Show the next page of its playlist", run: (context) => step(context, 1) },
    { name: "displays previous", args: "<display>", summary: "Show the previous page of its playlist", run: (context) => step(context, -1) },
    {
      name: "displays identify", args: "<display>", summary: "Make a display show its name for a moment",
      async run(context) {
        const [device] = await withTarget(context, findDisplay);
        await context.client.hub.identifyDevice(device.id);
        return { json: { identified: device.id }, text: `${visible(device.name)} is showing its name.` };
      },
    },
    {
      name: "displays remove", args: "<display>", flags: "--yes", summary: "Unpair and forget a display",
      options: { yes: { type: "boolean" } },
      async run(context) {
        const [device, state] = await withTarget(context, findDisplay);
        const shown = showLabel(state.library, device.show);
        requireYes(context, `This unpairs and forgets ${visible(device.name)}${shown ? `, which is showing ${visible(shown)}` : ""}.`);
        await context.client.hub.removeDevice(device.id);
        return { json: { removed: device.id }, text: `Removed ${visible(device.name)}.` };
      },
    },
  ],
};
