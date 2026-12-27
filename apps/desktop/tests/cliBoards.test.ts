import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askHidden, type Keys } from "../cli/prompt.ts";
import { createRig, type Rig } from "./cliRig.ts";

const PASSWORD = "correct horse battery";
let rig: Rig;
beforeEach(async () => (rig = await createRig()));
afterEach(() => rig.close());

const flash = ["firmware", "flash", "--port", "ttyFAKE0", "--board", "stick"];
const piped = (text: string) => ({ stdin: async () => text });

describe("dhub firmware", () => {
  it("lists boards and ports", async () => {
    expect(await rig.json("firmware", "boards")).toMatchObject([{ id: "stick" }]);
    expect((await rig.dhub(["firmware", "ports"])).out).toContain("ttyFAKE0");
  });

  it("checks everything, then needs --yes, before touching a board", async () => {
    for (const [argv, mention] of [
      [["firmware", "flash", "--port", "ttyFAKE0", "--yes"], "Boards: stick"],
      [["firmware", "flash", "--port", "ttyFAKE0", "--board", "x4", "--yes"], "Boards: stick"],
      [["firmware", "flash", "--port", "ttyFAKE9", "--board", "stick", "--yes"], "Connected: ttyFAKE0"],
      [[...flash, "--network", "Nowhere", "--yes"], "No network is saved"],
      [["firmware", "backup", "--port", "ttyFAKE9"], "Connected: ttyFAKE0"],
      [flash, "ttyFAKE0"],
      [[...flash, "--erase"], "wipes"],
    ] as const) {
      const result = await rig.dhub([...argv]);
      expect(result, argv.join(" ")).toMatchObject({ code: 2, out: "" });
      expect(result.err).toContain(mention);
    }
    expect(rig.board.jobs).toEqual([]);
  });

  it("backs up unless told not to, and keeps the progress off stdout", async () => {
    const result = await rig.dhub([...flash, "--yes"]);
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/Flashed Stick v1.*\nBackup: .*ttyFAKE0-.*\.bin/);
    // A line per step and per 10 percent: 1 and 5 percent add nothing to 0.
    expect(result.err.split("\n")).toEqual(["Connecting", "Writing 0%", "Writing 25%", "Writing 100%"]);
    const quiet = await rig.dhub([...flash, "--no-backup", "--erase", "--yes", "--json"]);
    expect(quiet).toMatchObject({ code: 0, err: "" });
    expect(JSON.parse(quiet.out)).toEqual({ board: "Stick", version: "v1", backup: null, wifi: null });
    expect(rig.board.jobs.map(({ job }) => job.type === "flash" && [job.backup, job.erase])).toEqual([[true, false], [false, true]]);
  });

  it("redraws one line on a terminal", async () => {
    const result = await rig.dhub(["firmware", "backup", "--port", "/dev/ttyFAKE0"], { tty: { stdin: true, stderr: true } });
    expect(result.err).toContain("\r\u001b[KBacking up 5%");
    expect(result.out).toContain("Backup: ");
  });

  it("says that Ctrl-C does not stop a job, and cancels one", async () => {
    let release = () => {};
    rig.board.gate = new Promise((resolve) => (release = resolve));
    let interrupt = () => {};
    const stopListening = vi.fn();
    const said: string[] = [];
    const running = rig.dhub([...flash, "--yes"], {
      err: (line) => said.push(line),
      onInterrupt: (listener) => {
        interrupt = listener;
        return stopListening;
      },
    });
    await vi.waitFor(() => expect(rig.board.jobs).toHaveLength(1));
    interrupt();
    expect(said.join("\n")).toContain("carries on in the app. To stop it: dhub firmware cancel");
    await rig.json("firmware", "cancel");
    expect(rig.board.cancelled).toBe(1);
    release();
    await running;
    expect(stopListening).toHaveBeenCalled();
  });

  const sent = () => rig.board.jobs.map(({ job }) => job.type);

  it("writes the only saved network with the firmware, and names it first", async () => {
    rig.board.secrets = { "Home net": PASSWORD };
    expect((await rig.dhub(flash)).err).toContain("the WiFi network Home net");
    const result = await rig.dhub([...flash, "--yes"]);
    expect(result).toMatchObject({ code: 0 });
    expect(result.out).toContain("The board joined Home net.");
    expect(sent()).toEqual(["flash", "joined"]);
    expect(result.out + result.err).not.toContain(PASSWORD);
    expect(await rig.json(...flash, "--no-backup", "--yes")).toMatchObject({ wifi: { network: "Home net", joined: true } });
  });

  it("leaves WiFi alone when asked, or when nothing is saved", async () => {
    const none = await rig.dhub([...flash, "--yes"]);
    expect(none.out).toContain("dhub wifi save <name>");
    expect((await rig.dhub(flash)).err).toContain("dhub wifi save <name>");
    rig.board.secrets = { "Home net": PASSWORD, Shed: PASSWORD };
    expect((await rig.dhub([...flash, "--no-network"])).err).toContain("WiFi is left as it is");
    expect(await rig.json(...flash, "--no-network", "--no-backup", "--yes")).toMatchObject({ wifi: null });
    expect(sent()).toEqual(["flash", "flash"]);
  });

  it("asks which of several saved networks, and takes only one answer", async () => {
    rig.board.secrets = { "Home net": PASSWORD, Shed: PASSWORD };
    for (const [argv, mention] of [
      [[...flash, "--yes"], "Home net, Shed"],
      [[...flash, "--network", "Shed", "--no-network", "--yes"], "not both"],
    ] as const) {
      const result = await rig.dhub([...argv]);
      expect(result).toMatchObject({ code: 2, out: "" });
      expect(result.err).toContain(mention);
    }
    expect(rig.board.jobs).toEqual([]);
    expect(await rig.json(...flash, "--network", "Shed", "--yes")).toMatchObject({ wifi: { network: "Shed" } });
  });

  it("says when flashing worked and WiFi did not", async () => {
    rig.board.secrets = { "Home net": PASSWORD };
    rig.board.fail.joined = "The board did not get onto the network.";
    const result = await rig.dhub([...flash, "--yes"]);
    expect(result.code).toBe(1);
    expect(result.err).toContain("Flashed Stick v1");
    expect(result.err).toContain("Flashing worked, but WiFi was not set up: The board did not get onto the network.");
    expect(result.err).toContain("dhub wifi setup --port ttyFAKE0 --network 'Home net'");
    expect(result.err).toContain("Backup: ");
    expect(result.out + result.err).not.toContain(PASSWORD);
  });

  it("changes nothing when read only", async () => {
    rig.app.access = "read";
    expect(await rig.dhub([...flash, "--yes"])).toMatchObject({ code: 1, err: expect.stringContaining("read only") });
    expect(rig.board.jobs).toEqual([]);
  });
});

describe("dhub wifi", () => {
  it("takes the password from stdin or a hidden prompt, and never shows it", async () => {
    const saved = await rig.dhub(["wifi", "save", "Home", "--json"], piped(`${PASSWORD}\n`));
    expect(saved).toMatchObject({ code: 0, err: "" });
    expect(rig.board.secrets).toEqual({ Home: PASSWORD });
    const secret = vi.fn(async () => PASSWORD);
    const joined = await rig.dhub(["wifi", "setup", "--port", "ttyFAKE0", "--network", "Cafe", "--remember"], { tty: { stdin: true, stderr: false }, secret });
    expect(joined.code).toBe(0);
    expect(secret).toHaveBeenCalledWith(expect.stringContaining("Cafe"));
    expect(rig.board.secrets["Cafe"]).toBe(PASSWORD);
    await rig.dhub(["wifi", "save", "Open"], piped(""));
    expect(rig.board.secrets["Open"]).toBe("");
    const listed = await rig.dhub(["wifi", "list", "--json"]);
    expect(JSON.parse(listed.out)).toEqual({ names: ["Cafe", "Home", "Open"], encrypted: true });
    expect([saved, joined, listed].map((r) => r.out + r.err).join()).not.toContain(PASSWORD);
  });

  it("uses a saved network without asking", async () => {
    rig.board.secrets = { Home: PASSWORD };
    const secret = vi.fn(async () => "");
    await rig.json("wifi", "setup", "--port", "ttyFAKE0", "--network", "Home");
    expect(secret).not.toHaveBeenCalled();
    expect(rig.board.jobs[0]!.job).toMatchObject({ type: "wifi", ssid: "Home", password: PASSWORD });
  });

  it("never repeats what may be a password", async () => {
    for (const argv of [
      ["wifi", "save", "Home", PASSWORD], ["wifi", PASSWORD], ["wfi", "save", "Home", PASSWORD],
      ["wifi", "setup", "--port", "ttyFAKE0", "--network", "Home", PASSWORD], ["wifi", "save", "Home", `--${PASSWORD}`],
      ["wifi", "save", "Home", `--password=${PASSWORD}`],
    ]) {
      const result = await rig.dhub([...argv, "--json"]);
      expect(result.code, argv.join(" ")).toBe(2);
      expect(result.out + result.err).not.toContain(PASSWORD);
    }
    const short = await rig.dhub(["wifi", "save", "Home"], piped("hunter2"));
    expect(short.code).toBe(1);
    expect(short.err).not.toContain("hunter2");
    const long = await rig.dhub(["wifi", "save", "Home"], piped(PASSWORD.repeat(4)));
    expect(long.code).toBe(1);
    expect(long.err).not.toContain(PASSWORD);
    expect(rig.board.secrets).toEqual({});
  });

  it("warns before saving without a keyring, and forgets only with --yes", async () => {
    rig.board.encrypted = false;
    const saved = await rig.dhub(["wifi", "save", "Home"], piped(PASSWORD));
    expect(saved.err).toContain("unencrypted");
    expect((await rig.dhub(["wifi", "list"])).out).toContain("unencrypted");
    expect((await rig.dhub(["wifi", "forget", "Home"])).code).toBe(2);
    expect((await rig.dhub(["wifi", "forget", "Other", "--yes"])).code).toBe(1);
    await rig.json("wifi", "forget", "Home", "--yes");
    expect(rig.board.secrets).toEqual({});
  });

  it("keeps backups it was asked for", async () => {
    const { file } = await rig.json("firmware", "backup", "--port", "ttyFAKE0");
    expect([...readFileSync(file)]).toEqual([1, 2, 3]);
  });
});

describe("the hidden prompt", () => {
  function terminal() {
    let type: (chunk: string) => void = () => {};
    const modes: boolean[] = [];
    const shown: string[] = [];
    const keys: Keys = {
      setRawMode: (raw) => modes.push(raw), setEncoding: () => undefined, resume: () => undefined, pause: () => undefined,
      on: (_event, listener) => (type = listener), off: () => (type = () => {}),
    };
    return { keys, modes, shown, type: (chunk: string) => type(chunk), screen: { write: (text: string) => shown.push(text) } };
  }

  it("shows nothing that is typed, and puts the terminal back", async () => {
    const t = terminal();
    const answer = askHidden("Password: ", t.keys, t.screen);
    for (const chunk of ["ab", "\u007f", "\u001b[A", "cd\r"]) t.type(chunk);
    expect(await answer).toBe("acd");
    expect(t.shown).toEqual(["Password: ", "\n"]);
    expect(t.modes).toEqual([true, false]);
  });

  it("puts the terminal back on Ctrl-C", async () => {
    const t = terminal();
    const answer = askHidden("Password: ", t.keys, t.screen);
    t.type("secret\u0003");
    await expect(answer).rejects.toThrow("Cancelled.");
    expect(t.modes).toEqual([true, false]);
  });
});
