/**
 * How the app itself looks: the saved choice, and what follows from it outside the page. Not a
 * HubApi setting, since `dhub` has no use for it. Electron's nativeTheme is handed in, so this runs in tests.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { writeAtomic } from "./platform/files.ts";

export const appearanceSchema = z.enum(["system", "light", "dark"]);
export type AppearanceMode = z.infer<typeof appearanceSchema>;
const fileSchema = z.object({ mode: appearanceSchema });

/** The studio's --background in each theme, so a new or resized window never flashes another colour. */
export const windowBackground = (dark: boolean): string => (dark ? "#141310" : "#f6f3ea");

/** Read synchronously: it is needed before the first window exists. Dark when there is no usable choice. */
export function loadAppearance(path: string): AppearanceMode {
  try {
    return fileSchema.parse(JSON.parse(readFileSync(path, "utf8"))).mode;
  } catch {
    return "dark";
  }
}

/**
 * Applies the saved choice at once. `themeSource` also settles the page's prefers-color-scheme and
 * the look of native dialogs.
 */
export function createAppearance(path: string, theme: { themeSource: AppearanceMode }) {
  let mode = loadAppearance(path);
  theme.themeSource = mode;
  return {
    get: (): AppearanceMode => mode,
    async set(next: AppearanceMode): Promise<AppearanceMode> {
      mode = theme.themeSource = next;
      await writeAtomic(path, JSON.stringify({ mode }));
      return mode;
    },
  };
}
export type Appearance = ReturnType<typeof createAppearance>;
