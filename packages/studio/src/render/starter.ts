import { defaultWidget, librarySchema, type ClockFace, type Library, type Screen } from "@display-hub/core";

type Cells = Screen["cells"];
const clock = (face: ClockFace, showDate = true) => ({ ...defaultWidget("clock"), face, showDate });
const screen = (id: string, name: string, layout: Screen["layout"], cells: Cells): Screen => ({ id, name, layout, theme: "dark", cells });

const playlist = (id: string, name: string, seconds: number, screenIds: string[]) => ({
  id,
  name,
  items: screenIds.map((screenId) => ({ id: `${id}-${screenId}`, screenId, seconds })),
});

/** What a new user starts with: the desk clock's faces, the watch replicas and two mashups. */
export function starterLibrary(): Library {
  const weather = defaultWidget("weather");
  const news = defaultWidget("news");
  return librarySchema.parse({
    version: 1,
    screens: [
      screen("digital-clock", "Digital clock", "full", [clock("digital")]),
      screen("analog-clock", "Analog clock", "full", [clock("analog")]),
      screen("binary-clock", "Binary clock", "full", [clock("binary")]),
      screen("word-clock", "Word clock", "full", [clock("word")]),
      screen("c3551-clock", "C-3551", "full", [clock("c3551")]),
      screen("c3299-clock", "World Time v1", "full", [clock("c3299")]),
      screen("c3437-clock", "World Time v2", "full", [clock("c3437")]),
      screen("weather", "Weather", "full", [weather]),
      screen("headlines", "Headlines", "full", [news]),
      screen("morning", "Morning", "hero", [clock("digital"), { ...weather, detail: "simple" }, news]),
      screen("desk", "Desk", "columns", [clock("digital"), weather]),
    ],
    playlists: [
      playlist("clocks", "Clocks", 60, ["digital-clock", "analog-clock", "binary-clock", "word-clock", "c3551-clock", "c3299-clock", "c3437-clock"]),
      playlist("morning-routine", "Morning", 60, ["morning", "weather", "headlines"]),
    ],
    devices: [],
    settings: {},
  });
}
