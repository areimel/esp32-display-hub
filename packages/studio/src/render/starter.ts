import { defaultWidget, librarySchema, type ClockFace, type Library, type Page, type SavedWidget, type Widget } from "@display-hub/core";

const clock = (face: ClockFace): Widget => ({ ...defaultWidget("clock"), face });
const saved = (id: string, name: string, widget: Widget): SavedWidget => ({ id, name, widget });

const page = (id: string, seconds: number, layout: Page["layout"], widgetIds: string[]): Page => ({
  id,
  layout,
  seconds,
  cells: widgetIds.map((widgetId) => ({ widgetId, theme: "dark" })),
});
const playlist = (id: string, name: string, pages: Page[]) => ({ id, name, pages });
/** The widget by itself, for a minute. */
const fullPage = (playlistId: string, widgetId: string): Page => page(`${playlistId}-${widgetId}`, 60, "full", [widgetId]);

/** What a new user starts with: the desk clock's faces, the watch replicas and two mashups. */
export function starterLibrary(): Library {
  const weather = defaultWidget("weather");
  const clocks = [
    saved("digital-clock", "Digital clock", clock("digital")),
    saved("analog-clock", "Analog clock", clock("analog")),
    saved("binary-clock", "Binary clock", clock("binary")),
    saved("word-clock", "Word clock", clock("word")),
    saved("c3551-clock", "C-3551", clock("c3551")),
    saved("c3299-clock", "World Time v1", clock("c3299")),
    saved("c3437-clock", "World Time v2", clock("c3437")),
  ];
  return librarySchema.parse({
    version: 2,
    widgets: [
      ...clocks,
      saved("weather", "Weather", weather),
      saved("headlines", "Headlines", defaultWidget("news")),
      saved("morning-2", "Weather 2", { ...weather, detail: "simple" }),
    ],
    playlists: [
      playlist("clocks", "Clocks", clocks.map(({ id }) => fullPage("clocks", id))),
      playlist("morning-routine", "Morning", [
        page("morning-routine-morning", 60, "hero", ["digital-clock", "morning-2", "headlines"]),
        fullPage("morning-routine", "weather"),
        fullPage("morning-routine", "headlines"),
      ]),
      playlist("desk", "Desk", [page("desk-page", 30, "columns", ["digital-clock", "weather"])]),
    ],
    devices: [],
    settings: {},
  });
}
