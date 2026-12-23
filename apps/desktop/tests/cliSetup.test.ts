import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "../cli/run.ts";

let home: string;
let launcher: string;
let link: string;
let skill: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "dhub-home-"));
  launcher = join(home, "launcher");
  writeFileSync(launcher, "#!/bin/sh\n");
  link = join(home, ".local/bin/dhub");
  skill = join(home, ".claude/skills/display-hub/SKILL.md");
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

/** No app and no socket: setup has to work without them. */
async function dhub(argv: string[], env: NodeJS.ProcessEnv = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(argv, {
    out: (line) => out.push(line), err: (line) => err.push(line), cwd: home, launch: null, stdin: async () => "",
    tty: { stdin: false, stderr: false }, secret: async () => "", write: () => undefined, onInterrupt: () => () => undefined,
    env: { HOME: home, PATH: "/usr/bin", DHUB_LAUNCHER: launcher, ...env },
  });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

describe("dhub setup", () => {
  it("links the command and writes the skill, twice over, then removes both", async () => {
    mkdirSync(join(home, ".claude"));
    for (let i = 0; i < 2; i++) {
      const result = await dhub(["setup"]);
      expect(result.code, result.err).toBe(0);
      expect(result.out).toContain("not on your PATH");
    }
    expect(readlinkSync(link)).toBe(launcher);
    const text = readFileSync(skill, "utf8");
    expect(text).toMatch(/^---\nname: display-hub\ndescription: .+\n---\n/);
    expect(text).toContain("dhub guide");
    expect((await dhub(["setup"], { PATH: `/usr/bin:${join(home, ".local/bin")}` })).out).not.toContain("PATH");
    expect((await dhub(["setup", "--remove"])).code).toBe(0);
    expect([existsSync(link), existsSync(skill), existsSync(join(home, ".claude/skills/display-hub"))]).toEqual([false, false, false]);
    expect(existsSync(launcher)).toBe(true);
    expect((await dhub(["setup", "--remove"])).out).toContain("nothing of ours");
  });

  it("writes no skill without Claude Code, and needs a launcher", async () => {
    expect((await dhub(["setup"])).out).toContain("no Claude Code skill");
    expect(existsSync(join(home, ".claude"))).toBe(false);
    expect(await dhub(["setup"], { DHUB_LAUNCHER: "" })).toMatchObject({ code: 1, err: expect.stringContaining("DHUB_LAUNCHER") });
  });

  it("leaves a dhub that is not ours", async () => {
    mkdirSync(join(home, ".claude"));
    mkdirSync(join(home, ".local/bin"), { recursive: true });
    for (const make of [() => writeFileSync(link, "mine"), () => symlinkSync("/usr/bin/true", link)]) {
      rmSync(link, { force: true });
      make();
      const result = await dhub(["setup"]);
      expect(result).toMatchObject({ code: 1, err: expect.stringContaining("Nothing was changed") });
      expect(existsSync(skill)).toBe(false);
      expect((await dhub(["setup", "--remove"])).out).toContain("Left alone");
      expect(lstatSync(link)).toBeTruthy();
    }
    expect(readlinkSync(link)).toBe("/usr/bin/true");
  });

  it("leaves a skill that is not ours", async () => {
    mkdirSync(join(home, ".claude/skills/display-hub"), { recursive: true });
    writeFileSync(skill, "my own notes\n");
    const result = await dhub(["setup"]);
    expect(result).toMatchObject({ code: 1, err: expect.stringContaining("not written by dhub setup") });
    expect(existsSync(link)).toBe(false);
    await dhub(["setup", "--remove"]);
    expect(readFileSync(skill, "utf8")).toBe("my own notes\n");
  });
});
