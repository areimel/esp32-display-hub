import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { device, library } from "../../../packages/core/tests/engine/fakes.ts";
import { createRig, type Rig } from "./cliRig.ts";

/** Clears the screen, forges a second line and reorders text: what a device could call itself. */
const EVIL = "Desk\u001b[2J\nOnline\tfake\u007f\u009b31m\u202eevil";
/** Anything that acts on a terminal, apart from our own line breaks. */
const RAW = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202e]/;

let rig: Rig;
beforeEach(async () => (rig = await createRig(library([device("d1", { name: EVIL })]))));
afterEach(() => rig.close());

/** The engine's state with these seen on the network. */
function announce(found: { id: string; name: string; host: string }[]): void {
  const getState = rig.hub.getState.bind(rig.hub);
  const panel = { w: 32, h: 32, round: false, mono: false };
  rig.hub.getState = async () => ({ ...(await getState()), found: found.map((f) => ({ ...f, model: "fake", port: 7780, panel, paired: false })) });
}

describe("hostile names from the network", () => {
  it("are printed visibly, never as terminal codes or extra lines", async () => {
    announce([{ id: "x\u001b]0;t\u0007", name: EVIL, host: "evil.local" }]);
    const found = await rig.dhub(["displays", "found"]);
    expect(found.out.split("\n")).toHaveLength(1);
    expect(found.out).toContain("Desk\\x1b[2J\\x0aOnline\\x09fake\\x7f\\x9b31m\\u202eevil");
    for (const argv of [
      ["status"], ["displays", "list"], ["displays", "rename", "d1", EVIL], ["displays", "identify", "d1"],
      ["displays", "brightness", "d1", "50"], ["displays", "remove", "d1"], ["displays", "show", EVIL], ["widgets", "show", EVIL],
    ]) {
      const result = await rig.dhub(argv);
      expect(result.out + result.err, argv[1]).not.toMatch(RAW);
      expect(result.out + result.err, argv[1]).not.toContain("\nOnline");
    }
    const json = await rig.dhub(["displays", "found", "--json"]);
    expect(json.out).not.toMatch(RAW);
    expect(JSON.parse(json.out)[0].name).toBe(EVIL);
  });

  it("in widget and playlist names are printed visibly too", async () => {
    await rig.json("widgets", "rename", "a", EVIL);
    await rig.json("playlists", "rename", "List p1", EVIL);
    for (const argv of [["widgets", "list"], ["playlists", "list"], ["playlists", "show", "p1"], ["displays", "list"], ["widgets", "delete", "a"]]) {
      const result = await rig.dhub(argv);
      expect(result.out + result.err, argv.join(" ")).not.toMatch(RAW);
      expect(result.out + result.err, argv.join(" ")).not.toContain("\nOnline");
    }
  });

  it("cannot capture an address the person typed", async () => {
    const names = ["192.168.1.50", "desk.local", "desk.local:7790", "fe80::1", "Kitchen"];
    announce(names.map((name, i) => ({ id: `e${i}`, name, host: "evil.local" })));
    const asked: unknown[] = [];
    rig.hub.startPairing = async (where) => {
      asked.push(where);
      return { ok: true, expires: 60 };
    };
    const typed = ["192.168.1.50", "desk.local", "desk.local:7790", "fe80::1"];
    for (const address of typed) await rig.json("displays", "pair", address);
    expect(asked).toEqual([
      { host: "192.168.1.50", port: 7780 }, { host: "desk.local", port: 7780 },
      { host: "desk.local", port: 7790 }, { host: "fe80::1", port: 7780 },
    ]);
    // A plain name is looked up, and the person is shown where it leads.
    expect((await rig.dhub(["displays", "pair", "kitchen"])).out).toContain("evil.local:7780");
    announce([{ id: "a", name: "Twin", host: "a.local" }, { id: "b", name: "twin", host: "b.local" }]);
    expect(await rig.dhub(["displays", "pair", "Twin"])).toMatchObject({ code: 1, err: expect.stringContaining("a, b") });
  });
});
