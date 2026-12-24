import { join } from "node:path";
import { z } from "zod";
import { readJson, writeAtomic } from "../platform/files.ts";

/**
 * Whether the command line may connect, and how much it may do. Kept out of the library: a caller
 * that can save the library must not be able to raise its own access.
 */
export const cliSettingsSchema = z.strictObject({
  enabled: z.boolean().default(false),
  access: z.enum(["read", "full"]).default("full"),
});
export type CliSettings = z.infer<typeof cliSettingsSchema>;

export function createCliSettings(dir: string, log: (message: string) => void) {
  const path = join(dir, "cli.json");
  return {
    load: async (): Promise<CliSettings> =>
      (await readJson(path, (value) => cliSettingsSchema.parse(value), log)) ?? cliSettingsSchema.parse({}),
    save: (settings: CliSettings): Promise<void> => writeAtomic(path, JSON.stringify(settings), 0o600),
  };
}
