import { describe, expect, it } from "vitest";
import { advance, endsAt, step, sync } from "../../src/engine/player.ts";
import { newPage } from "../../src/model/playlist.ts";
import { playlist } from "./fakes.ts";

const list = playlist("p", ["a", "b", "c"]);

describe("player", () => {
  it("advances when the page's time is up, and wraps", () => {
    let state = sync(null, list, 0);
    expect(advance(state, list, 9_999)?.pageId).toBe("p-a");
    state = advance(state, list, 10_000);
    expect(state).toMatchObject({ pageId: "p-b", index: 1, since: 10_000 });
    expect(step(state, list, -1, 11_000)).toMatchObject({ pageId: "p-a", since: 11_000 });
    expect(step(sync(null, list, 0), list, -1, 1)?.pageId).toBe("p-c");
  });

  it("stays on the same page through edits, or takes what replaced it", () => {
    const state = step(sync(null, list, 0), list, 1, 5);
    const reordered = { ...list, pages: [list.pages[2]!, list.pages[1]!, list.pages[0]!] };
    expect(sync(state, reordered, 9)).toMatchObject({ pageId: "p-b", index: 1, since: 5 });
    const without = { ...list, pages: [list.pages[0]!, list.pages[2]!] };
    expect(sync(state, without, 9)).toMatchObject({ pageId: "p-c", index: 1, since: 9 });
  });

  it("does not freeze when the clock is set back", () => {
    const state = advance(sync(null, list, 3_600_000), list, 1_000);
    expect(state).toMatchObject({ pageId: "p-a", since: 1_000 });
    expect(advance(state, list, 11_000)?.pageId).toBe("p-b");
  });

  it("skips empty pages, counting them in the index", () => {
    const some = { ...list, pages: list.pages.map((p, i) => (i === 1 ? { ...p, cells: [null] } : p)) };
    expect(step(sync(null, some, 0), some, 1, 1)).toMatchObject({ pageId: "p-c", index: 2 });
    expect(step(sync(null, some, 0), some, -1, 1)).toMatchObject({ pageId: "p-c", index: 2 });
  });

  it("never advances past empty pages back to the only filled one", () => {
    const one = { ...list, pages: [newPage("x"), list.pages[0]!, newPage("y")] };
    const state = sync(null, one, 0);
    expect(state).toMatchObject({ pageId: "p-a", index: 1 });
    expect(endsAt(state, one)).toBeNull();
    expect(advance(state, one, 1e9)).toEqual(state);
    expect(step(state, one, 1, 5)).toEqual({ ...state, since: 5 });
  });

  it("has nothing to play when every page is empty", () => {
    const none = { ...list, pages: [newPage("x"), newPage("y", "hero")] };
    expect(sync(null, none, 0)).toBeNull();
    expect(sync(sync(null, list, 0), none, 0)).toBeNull();
    expect(step(null, none, -1, 0)).toBeNull();
    expect(advance(null, none, 1e9)).toBeNull();
    expect(endsAt(null, none)).toBeNull();
  });

  it("never advances a single page and gives null for nothing", () => {
    const one = playlist("p", ["a"]);
    const state = sync(null, one, 0);
    expect(endsAt(state, one)).toBeNull();
    expect(advance(state, one, 1e9)).toEqual(state);
    expect(sync(state, playlist("p", []), 0)).toBeNull();
    expect(step(null, undefined, 1, 0)).toBeNull();
  });
});
