import { describe, expect, it } from "vitest";
import { advance, endsAt, step, sync } from "../../src/engine/player.ts";
import { playlist } from "./fakes.ts";

const all = new Set(["a", "b", "c"]);
const list = playlist("p", ["a", "b", "c"]);

describe("player", () => {
  it("advances when the item's time is up, and wraps", () => {
    let state = sync(null, list, all, 0);
    expect(advance(state, list, all, 9_999)?.screenId).toBe("a");
    state = advance(state, list, all, 10_000);
    expect(state).toMatchObject({ screenId: "b", index: 1, since: 10_000 });
    expect(step(state, list, all, -1, 11_000)).toMatchObject({ screenId: "a", since: 11_000 });
    expect(step(sync(null, list, all, 0), list, all, -1, 1)?.screenId).toBe("c");
  });

  it("stays on the same item through edits, or takes what replaced it", () => {
    const state = step(sync(null, list, all, 0), list, all, 1, 5);
    const reordered = { ...list, items: [list.items[2]!, list.items[1]!, list.items[0]!] };
    expect(sync(state, reordered, all, 9)).toMatchObject({ screenId: "b", index: 1, since: 5 });
    const without = { ...list, items: [list.items[0]!, list.items[2]!] };
    expect(sync(state, without, all, 9)).toMatchObject({ screenId: "c", index: 1, since: 9 });
  });

  it("does not freeze when the clock is set back", () => {
    const state = advance(sync(null, list, all, 3_600_000), list, all, 1_000);
    expect(state).toMatchObject({ screenId: "a", since: 1_000 });
    expect(advance(state, list, all, 11_000)?.screenId).toBe("b");
  });

  it("skips missing screens", () => {
    const some = new Set(["a", "c"]);
    expect(step(sync(null, list, some, 0), list, some, 1, 1)).toMatchObject({ screenId: "c", index: 2 });
  });

  it("never advances a single item and gives null for nothing", () => {
    const one = playlist("p", ["a"]);
    const state = sync(null, one, all, 0);
    expect(endsAt(state, one, all)).toBeNull();
    expect(advance(state, one, all, 1e9)).toEqual(state);
    expect(sync(state, playlist("p", []), all, 0)).toBeNull();
    expect(step(null, undefined, all, 1, 0)).toBeNull();
  });
});
