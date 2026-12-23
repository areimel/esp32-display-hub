import { librarySchema, type Platform, type RenderFrame } from "@display-hub/core";
import { app, net, safeStorage } from "electron";
import { join } from "node:path";
import { discover } from "./discovery.ts";
import { createFetchText } from "./fetchText.ts";
import { readJson, writeAtomic } from "./files.ts";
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
  return {
    loadLibrary: () => readJson(libraryPath, (value) => librarySchema.parse(value), log),
    saveLibrary: (library) => writeAtomic(libraryPath, JSON.stringify(library, null, 2)),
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
