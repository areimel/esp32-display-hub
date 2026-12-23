import { chmod, copyFile } from "node:fs/promises";
import { z } from "zod";
import { readJson, writeAtomic } from "./files.ts";

/** The part of Electron's safeStorage used here, so tests can stand in for it. */
export interface Cipher {
  available(): boolean;
  encrypt(text: string): Buffer;
  decrypt(data: Buffer): string;
}

const secretsSchema = z.record(z.string(), z.string());
const fileSchema = z.discriminatedUnion("encrypted", [
  z.object({ encrypted: z.literal(true), data: z.string() }),
  z.object({ encrypted: z.literal(false), data: secretsSchema }),
]);

/**
 * Secrets by name (device tokens, WiFi passwords), apart from the library: encrypted by the OS when
 * it can, private to the user either way. While they cannot be decrypted, reading gives none, or
 * fails with "refuse", which also keeps a read and save from dropping the ones it could not see.
 * `what` names them in the log; a secret is never logged.
 */
export function createSecretStore(path: string, what: string, cipher: Cipher, log: (message: string) => void, whenLocked: "empty" | "refuse" = "empty") {
  let warned = false;
  return {
    async load(): Promise<Record<string, string>> {
      const file = await readJson(path, (value) => fileSchema.parse(value), log);
      if (!file) return {};
      if (!file.encrypted) return file.data;
      try {
        return secretsSchema.parse(JSON.parse(cipher.decrypt(Buffer.from(file.data, "base64"))));
      } catch {
        if (whenLocked === "refuse") throw new Error(`The saved ${what} are locked. Unlock the system keyring and restart the app.`);
        // Often only a locked keyring: the file stays for the next start, and a copy survives a save before then.
        await copyFile(path, `${path}.locked`);
        log(`The saved ${what} could not be unlocked. Unlock the system keyring and restart the app.`);
        return {};
      }
    },
    async save(secrets: Record<string, string>): Promise<void> {
      const encrypted = cipher.available();
      if (!encrypted && !warned) {
        warned = true;
        log(`Warning: no OS keyring is available, so ${what} are stored in plain text.`);
      }
      const data = encrypted ? cipher.encrypt(JSON.stringify(secrets)).toString("base64") : secrets;
      await writeAtomic(path, JSON.stringify({ encrypted, data }), 0o600);
      await chmod(path, 0o600);
    },
  };
}
