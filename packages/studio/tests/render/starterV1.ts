// The starter library as version 1 saved it, to check the version 2 one against.
import { defaultWidget, type ClockFace, type LayoutId, type ThemeId, type Widget } from "@display-hub/core";

const clock = (face: ClockFace): Widget => ({ ...defaultWidget("clock"), face });
const screen = (id: string, name: string, layout: LayoutId, cells: Widget[]) => ({ id, name, layout, theme: "dark" as ThemeId, cells });
const playlist = (id: string, name: string, screenIds: string[]) =>
  ({ id, name, items: screenIds.map((screenId) => ({ id: `${id}-${screenId}`, screenId, seconds: 60 })) });

export function starterV1() {
  const weather = defaultWidget("weather");
  const news = defaultWidget("news");
  return {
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
      playlist("clocks", "Clocks", ["digital-clock", "analog-clock", "binary-clock", "word-clock", "c3551-clock", "c3299-clock", "c3437-clock"]),
      playlist("morning-routine", "Morning", ["morning", "weather", "headlines"]),
    ],
    devices: [],
    settings: {},
  };
}
