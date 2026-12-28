import { librarySchema, migrateLibrary, type Platform, type RenderFrame } from "@display-hub/core";
import { app, net, safeStorage } from "electron";
import { join } from "node:path";
import { discover } from "./discovery.ts";
import { createFetchText } from "./fetchText.ts";
import { copyOnce, readJson, writeAtomic } from "./files.ts";
import { connectSocket } from "./socket.ts";
import { createSecretStore, type Cipher } from "./secretStore.ts";

export const osCipher: Cipher = {
  // Linux without a keyring "encrypts" with a key built into Chromium: that is plain text.
  available: () =>
    safeStorage.isEncryptionAvailable() && (process.platform !== "linux" || safeStorage.getSelectedStorageBackend() !== "basic_text"),
  encrypt: (text) => safeStorage.encryptString(text),
  decrypt: (data) => safeStorage.decryptString(data),
};

export function createPlatform(render: RenderFrame, log: (message: string) => void): Platform {
  const dir = app.getPath("userData");
  const libraryPath = join(dir, "library.json");
  const tokens = createSecretStore(join(dir, "tokens.json"), "pairing keys", osCipher, log);
  // An older version cannot read what this one saves, so the version 1 file is kept beside it.
  let backupOwed = false;
  const backUp = async (): Promise<void> => {
    await copyOnce(libraryPath, join(dir, "library.v1.json")).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error; // the file has gone: nothing is left to protect
    });
    backupOwed = false;
  };
  return {
    async loadLibrary() {
      const library = await readJson(libraryPath, (value) => {
        const parsed = librarySchema.parse(migrateLibrary(value));
        backupOwed = (value as { version?: unknown }).version === 1;
        return parsed;
      }, log);
      // A failure must not lose the load: the engine would start from the defaults and save over the file.
      if (backupOwed) await backUp().catch(() => log("The version 1 library could not be backed up yet"));
      return library;
    },
    async saveLibrary(library) {
      if (backupOwed) await backUp(); // throws, and so keeps the old file, until there is a copy
      await writeAtomic(libraryPath, JSON.stringify(library, null, 2));
    },
    loadTokens: () => tokens.load(),
    saveTokens: (value) => tokens.save(value),
    connect: (host, port) => connectSocket(host, port),
    discover: (onChange) => discover(onChange, log),
    fetchText: createFetchText((input, init) => net.fetch(input as string, init)),
    render,
    now: () => Date.now(),
    log,
  };
}
