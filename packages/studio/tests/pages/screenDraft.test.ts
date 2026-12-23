import { describe, expect, it } from "vitest";
import { defaultWidget, type Playlist } from "@display-hub/core";
import { copyScreen, relayout, newScreen, playlistsUsing, sameValue, screenProblems, setCell, swapCells, uniqueName } from "../../src/pages/screens/draft.ts";
import { fitWithin } from "../../src/pages/screens/imageSize.ts";

const base = () => setCell(newScreen("a", "quarters", []), 0, defaultWidget("clock"));

describe("screen drafts", () => {
  it("starts with empty cells matching the layout and no problems", () => {
    const screen = newScreen("a", "hero", []);
    expect(screen.cells).toEqual([null, null, null]);
    expect(screenProblems(screen)).toEqual({});
  });
  it("numbers taken names and stays within 60 characters", () => {
    expect(uniqueName("New screen", ["New screen", "New screen 2"])).toBe("New screen 3");
    expect(uniqueName("x".repeat(70), []).length).toBe(60);
    expect(copyScreen({ ...base(), name: "y".repeat(60) }, "b", []).name.length).toBe(60);
  });
  it("swaps cells and ignores moves off the end", () => {
    const swapped = swapCells(base(), 0, 3);
    expect(swapped.cells[3]?.type).toBe("clock");
    expect(swapped.cells[0]).toBeNull();
    expect(swapCells(base(), 0, 9)).toEqual(base());
  });
  it("keeps widgets a smaller layout hides, and gives them back", () => {
    const screen = setCell(base(), 3, defaultWidget("date"));
    const small = relayout(screen, [], "columns");
    expect(small.screen.cells.length).toBe(2);
    expect(small.spare.filter(Boolean).length).toBe(1);
    expect(relayout(small.screen, small.spare, "quarters")).toEqual({ screen, spare: [] });
  });
  it("compares without caring about key order", () => {
    expect(sameValue({ a: 1, b: [null, 2] }, { b: [null, 2], a: 1 })).toBe(true);
    expect(sameValue(base(), swapCells(base(), 0, 1))).toBe(false);
  });
  it("names problems in plain words by field", () => {
    const broken = setCell({ ...base(), name: "  " }, 1, { type: "news", feedUrl: "nope", count: 4 });
    expect(screenProblems(broken)).toEqual({
      name: "Give the screen a name.",
      "cells.1.feedUrl": "Enter a web address that starts with http:// or https://.",
    });
  });
  it("finds the playlists that use a screen", () => {
    const lists: Playlist[] = [{ id: "p", name: "P", items: [{ id: "1", screenId: "a", seconds: 30 }] }, { id: "q", name: "Q", items: [] }];
    expect(playlistsUsing(lists, "a").map((p) => p.id)).toEqual(["p"]);
  });
  it("downscales large pictures only", () => {
    expect(fitWithin(4000, 2000)).toEqual({ w: 1024, h: 512 });
    expect(fitWithin(300, 200)).toEqual({ w: 300, h: 200 });
  });
});
