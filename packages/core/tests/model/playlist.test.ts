import { describe, expect, it } from "vitest";
import type { Playlist } from "../../src/model/library.ts";
import { addScreens, copyPlaylist, formatDuration, loopSeconds, moveItem, parseDuration, splitDuration } from "../../src/model/playlist.ts";

const list: Playlist = { id: "p", name: "P", items: [{ id: "1", screenId: "a", seconds: 30 }, { id: "2", screenId: "b", seconds: 60 }] };
const counter = () => { let n = 0; return () => `id${n++}`; };

describe("playlist logic", () => {
  it("moves an item and leaves the source alone", () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
  it("words durations", () => {
    expect([45, 60, 90, 7500].map(formatDuration)).toEqual(["45 s", "1 min", "1 min 30 s", "2 h 5 min"]);
    expect(formatDuration(0)).toBe("0 s");
  });
  it("splits and parses custom times within limits", () => {
    expect(splitDuration(120)).toEqual({ value: 2, unit: "minutes" });
    expect(splitDuration(90)).toEqual({ value: 90, unit: "seconds" });
    expect(parseDuration("2", "seconds")).toBe(5);
    expect(parseDuration("1.5", "minutes")).toBe(90);
    expect(parseDuration("", "seconds")).toBeNull();
  });
  it("adds, totals and copies", () => {
    const more = addScreens(list, ["c"], counter());
    expect(loopSeconds(more)).toBe(120);
    const copy = copyPlaylist(list, "P copy", counter());
    expect(copy.items.map((i) => i.id)).toEqual(["id1", "id2"]);
    expect(list.items[0]?.id).toBe("1");
  });
});
