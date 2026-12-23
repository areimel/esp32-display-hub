import { chmod, copyFile } from "node:fs/promises";
import { z } from "zod";
import { readJson, writeAtomic } from "./files.ts";

/** The part of Electron's safeStorage used here, so tests can stand in for it. */
export interface Cipher {
  available(): boolean;
  encrypt(text: string): Buffer;
  decrypt(data: Buffer): string;
}

const tokensSchema = z.record(z.string(), z.string());
const fileSchema = z.discriminatedUnion("encrypted", [
  z.object({ encrypted: z.literal(true), data: z.string() }),
  z.object({ encrypted: z.literal(false), data: tokensSchema }),
]);

/** Device tokens, apart from the library: encrypted by the OS when it can, private to the user either way. */
export function createTokenStore(path: string, cipher: Cipher, log: (message: string) => void) {
  let warned = false;
  return {
    async load(): Promise<Record<string, string>> {
      const file = await readJson(path, (value) => fileSchema.parse(value), log);
      if (!file) return {};
      if (!file.encrypted) return file.data;
      try {
        return tokensSchema.parse(JSON.parse(cipher.decrypt(Buffer.from(file.data, "base64"))));
      } catch {
        // Often only a locked keyring: the file stays for the next start, and a copy survives a save before then.
        await copyFile(path, `${path}.locked`);
        log("The saved pairing keys could not be unlocked. Unlock the system keyring and restart the app.");
        return {};
      }
    },
    async save(tokens: Record<string, string>): Promise<void> {
      const encrypted = cipher.available();
      if (!encrypted && !warned) {
        warned = true;
        log("Warning: no OS keyring is available, so device tokens are stored in plain text.");
      }
      const data = encrypted ? cipher.encrypt(JSON.stringify(tokens)).toString("base64") : tokens;
      await writeAtomic(path, JSON.stringify({ encrypted, data }), 0o600);
      await chmod(path, 0o600);
    },
  };
}
