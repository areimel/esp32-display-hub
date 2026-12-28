import { visible } from "../safe.ts";
import { pageLabel, playlistSchema, savedWidgetSchema, settingsSchema, type HubState } from "@display-hub/core";
import { z } from "zod";
import { Unreachable } from "../client.ts";
import { UsageError, type Group } from "../command.ts";
import guide from "../guide.md?raw";
import { pretty } from "../output.ts";
import { displayReport, displayLines, showingWords, type DisplayReport } from "./displayReport.ts";

const schemas = { widget: savedWidgetSchema, playlist: playlistSchema, settings: settingsSchema };

/** The page a playlist is on, so that `watch` prints a line when it turns. */
function pageWords(state: HubState, { showing, page }: DisplayReport): string {
  const found = page && state.library.playlists.find((p) => p.id === showing?.id)?.pages[page.number - 1];
  return found ? ` (page ${page.number}: ${visible(pageLabel(state.library, found))})` : "";
}

const summaryLine = (state: HubState): string => {
  const { library } = state;
  const displays = library.devices.map((device) => {
    const report = displayReport(state, device);
    const showing = report.showing ? `, showing ${visible(showingWords(report))}${pageWords(state, report)}` : "";
    return `${visible(report.name)}: ${report.link}${showing}`;
  });
  return [...displays, `${library.widgets.length} widgets`, `${library.playlists.length} playlists`].join("; ");
};

export const general: Group = {
  title: "General",
  commands: [
    {
      name: "status", summary: "Overview of the app and its displays",
      async run({ client }) {
        const [app, state] = await Promise.all([client.host.info(), client.hub.getState()]);
        const { widgets, playlists, devices } = state.library;
        const displays = devices.map((device) => displayReport(state, device));
        const access = app.access === "read" ? "read only" : "full";
        const head = `Display Hub ${app.version}, command line access: ${access}\n${widgets.length} widgets, ${playlists.length} playlists`;
        return {
          json: { app, displays, widgets: widgets.length, playlists: playlists.length },
          text: `${head}\n${displays.length ? displayLines(displays) : "No displays are paired."}`,
        };
      },
    },
    {
      name: "watch", summary: "Print a line for every change, until stopped",
      async run({ client, io, json }) {
        let last = "";
        await client.call("watch", [], (event) => {
          if (json) return io.out(JSON.stringify(event));
          const line = summaryLine(event as HubState);
          if (line !== last) io.out((last = line));
        });
      },
    },
    {
      name: "open", summary: "Show the app's window, starting the app if needed",
      async run({ client, io }) {
        try {
          await client.host.open();
          return { json: { opened: true }, text: "Display Hub is open." };
        } catch (error) {
          if (!(error instanceof Unreachable)) throw error;
          if (!io.launch) throw new Unreachable(`${error.message} From the repository, start it with: pnpm dev`);
          io.launch();
          return { json: { started: true }, text: "Starting Display Hub. If other commands cannot reach it, turn on the command line in Settings." };
        }
      },
    },
    {
      name: "refresh", summary: "Fetch weather and headlines again now",
      async run({ client }) {
        await client.hub.refreshData();
        return { json: { refreshed: true }, text: "Weather and headlines fetched again." };
      },
    },
    {
      name: "places", args: "<query>", summary: "Search for a place to use for the weather",
      async run(context) {
        const places = await context.client.hub.searchPlaces(context.arg(0));
        return {
          json: places,
          text: places.length ? places.map((p) => visible(`${p.name}, ${p.region} (${p.lat}, ${p.lon})`)).join("\n") : "No places found.",
        };
      },
    },
    {
      name: "schema", args: "[widget|playlist|settings]", summary: "JSON Schema of the things you can save",
      run({ args }) {
        const [kind] = args;
        const make = (name: keyof typeof schemas) => z.toJSONSchema(schemas[name], { io: "input" });
        if (kind !== undefined && !Object.hasOwn(schemas, kind)) throw new UsageError("Choose widget, playlist or settings.");
        const value = kind
          ? make(kind as keyof typeof schemas)
          : { widget: make("widget"), playlist: make("playlist"), settings: make("settings") };
        return { json: value, text: pretty(value) };
      },
    },
    {
      name: "guide", summary: "How to use this tool, written for an AI agent",
      run: () => ({ json: { guide }, text: guide.trimEnd() }),
    },
  ],
};
