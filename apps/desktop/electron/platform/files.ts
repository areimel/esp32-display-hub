import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, link, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { dirname } from "node:path";

/** One write at a time per file, so the last save asked for is the one left on disk. */
const chains = new Map<string, Promise<unknown>>();

/** Temp file, flush, rename: a crash leaves either the old file or the new one, never half of one. */
export function writeAtomic(path: string, content: string | Uint8Array, mode = 0o644): Promise<void> {
  const write = async (): Promise<void> => {
    await mkdir(dirname(path), { recursive: true });
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      const handle = await open(temp, "w", mode);
      try {
        await handle.writeFile(content);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temp, path);
    } finally {
      await rm(temp, { force: true });
    }
  };
  const next = (chains.get(path) ?? Promise.resolve()).then(write, write);
  chains.set(path, next.catch(() => undefined));
  return next;
}

/**
 * Copies a file to `to`, unless something is there already: that one is kept. The copy goes to a
 * temp file first and is then linked into place, so a crash never leaves half of one under `to`.
 */
export async function copyOnce(from: string, to: string): Promise<void> {
  const temp = `${to}.${randomUUID()}.tmp`;
  const taken = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === "EEXIST";
  try {
    await copyFile(from, temp);
    const handle = await open(temp, "r+");
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
    await link(temp, to).catch(async (error: unknown) => {
      // Not every file system has hard links.
      if (!taken(error)) await copyFile(temp, to, constants.COPYFILE_EXCL);
    });
  } catch (error) {
    if (!taken(error)) throw error;
  } finally {
    await rm(temp, { force: true });
  }
}

/**
 * The parsed file, or null when there is none. A file that cannot be understood is renamed to
 * `.bad` instead of being overwritten by the next save, so nothing the user made is lost.
 */
export async function readJson<T>(path: string, parse: (value: unknown) => T, log: (message: string) => void): Promise<T | null> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  try {
    return parse(JSON.parse(raw));
  } catch (error) {
    await rename(path, `${path}.bad`);
    // Only the error's kind: a parse error message can quote the file, and one file holds tokens.
    log(`${path} could not be read (${(error as Error).name}); kept as ${path}.bad`);
    return null;
  }
}
