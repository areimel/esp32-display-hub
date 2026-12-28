import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyOnce, readJson, writeAtomic } from "../electron/platform/files.ts";
import { createSecretStore, type Cipher } from "../electron/platform/secretStore.ts";

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "hub-files-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

const parse = (value: unknown) => value as { n: number };

describe("atomic JSON files", () => {
  it("is null when there is no file", async () => {
    expect(await readJson(join(dir, "none.json"), parse, vi.fn())).toBeNull();
  });

  it("keeps the last of several writes and leaves no temp files", async () => {
    const path = join(dir, "sub", "library.json");
    await Promise.all([1, 2, 3, 4, 5].map((n) => writeAtomic(path, JSON.stringify({ n }))));
    expect(await readJson(path, parse, vi.fn())).toEqual({ n: 5 });
    expect(await readdir(join(dir, "sub"))).toEqual(["library.json"]);
  });

  it("copies a file once, and never over an earlier copy", async () => {
    const path = join(dir, "library.json");
    const copy = join(dir, "library.v1.json");
    await writeFile(path, "first");
    await copyOnce(path, copy);
    await writeFile(path, "second");
    await copyOnce(path, copy);
    expect(await readFile(copy, "utf8")).toBe("first");
    expect((await readdir(dir)).sort()).toEqual(["library.json", "library.v1.json"]);
    await expect(copyOnce(join(dir, "none"), join(dir, "other"))).rejects.toThrow("ENOENT");
  });

  it("keeps an unreadable file as .bad and logs without its contents", async () => {
    const path = join(dir, "library.json");
    await writeFile(path, '{"token": "s3cret"');
    const log = vi.fn();
    expect(await readJson(path, parse, log)).toBeNull();
    expect(await readFile(`${path}.bad`, "utf8")).toBe('{"token": "s3cret"');
    expect(await readdir(dir)).toEqual(["library.json.bad"]);
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).not.toContain("s3cret");
  });
});

const cipher = (available: boolean): Cipher => ({
  available: () => available,
  encrypt: (text) => Buffer.from([...Buffer.from(text)].map((b) => b ^ 0x5a)),
  decrypt: (data) => Buffer.from([...data].map((b) => b ^ 0x5a)).toString(),
});

describe("secret store", () => {
  const tokens = { aabb: "0123456789abcdef" };

  it("encrypts, is private to the user, and reads back", async () => {
    const path = join(dir, "tokens.json");
    const log = vi.fn();
    const store = createSecretStore(path, "pairing keys", cipher(true), log);
    expect(await store.load()).toEqual({});
    await store.save(tokens);
    expect(await readFile(path, "utf8")).not.toContain(tokens.aabb);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(await store.load()).toEqual(tokens);
    expect(log).not.toHaveBeenCalled();
  });

  it("warns once when only plain text is possible", async () => {
    const path = join(dir, "tokens.json");
    const log = vi.fn();
    const store = createSecretStore(path, "pairing keys", cipher(false), log);
    await store.save(tokens);
    await store.save(tokens);
    expect(await store.load()).toEqual(tokens);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(log).toHaveBeenCalledOnce();
  });

  it("keeps the file when the keyring is locked, even through a save", async () => {
    const path = join(dir, "tokens.json");
    await createSecretStore(path, "pairing keys", cipher(true), vi.fn()).save(tokens);
    const before = await readFile(path, "utf8");
    const locked: Cipher = { ...cipher(true), decrypt: () => { throw new Error("locked"); } };
    const store = createSecretStore(path, "pairing keys", locked, vi.fn());
    expect(await store.load()).toEqual({});
    expect(await readFile(path, "utf8")).toBe(before);
    expect(await createSecretStore(path, "pairing keys", cipher(true), vi.fn()).load()).toEqual(tokens);
    await expect(createSecretStore(path, "WiFi passwords", locked, vi.fn(), "refuse").load()).rejects.toThrow("locked");
    await store.save({});
    expect(await readFile(`${path}.locked`, "utf8")).toBe(before);
  });
});
