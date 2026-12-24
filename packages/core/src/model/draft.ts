import type { Playlist } from "./library.ts";
import { LAYOUTS, screenSchema, withLayout, type LayoutId, type Screen, type Widget } from "./screen.ts";

// Pure edits of one screen, shared by the studio's editor and the command line.

export function newScreen(id: string, layout: LayoutId, taken: readonly string[]): Screen {
  const cells = Array.from({ length: LAYOUTS[layout].cells }, () => null);
  return { id, name: uniqueName("New screen", taken), layout, theme: "dark", cells };
}

/** `base`, or `base 2`, `base 3`… when taken; never longer than the schema allows. */
export function uniqueName(base: string, taken: readonly string[]): string {
  const used = new Set(taken);
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : ` ${n}`;
    const name = `${base.slice(0, 60 - suffix.length).trimEnd()}${suffix}`;
    if (!used.has(name)) return name;
  }
}

export const copyScreen = (screen: Screen, id: string, taken: readonly string[]): Screen =>
  ({ ...structuredClone(screen), id, name: uniqueName(`${screen.name.slice(0, 55)} copy`, taken) });

export const setCell = (screen: Screen, index: number, widget: Widget | null): Screen =>
  ({ ...screen, cells: screen.cells.map((cell, i) => (i === index ? widget : cell)) });

export function swapCells(screen: Screen, a: number, b: number): Screen {
  if (a === b || a < 0 || b < 0 || a >= screen.cells.length || b >= screen.cells.length) return screen;
  const cells = [...screen.cells];
  [cells[a], cells[b]] = [cells[b] ?? null, cells[a] ?? null];
  return { ...screen, cells };
}

/** Changes the layout, holding cells that do not fit in `spare` so switching back restores them. */
export function relayout(screen: Screen, spare: Screen["cells"], layout: LayoutId): { screen: Screen; spare: Screen["cells"] } {
  const cells = [...screen.cells, ...spare];
  return { screen: withLayout({ ...screen, cells }, layout), spare: cells.slice(LAYOUTS[layout].cells) };
}

/** Key order does not count, so a widget set back to what it was is not a change. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length
    && keys.every((k) => k in b && sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Problems in plain words, keyed by field: "name" or "cells.<index>.<option>". */
export function screenProblems(screen: Screen): Record<string, string> {
  const result = screenSchema.safeParse(screen);
  if (result.success) return {};
  const problems: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".");
    problems[key] ??= plainProblem(screen, issue.path, issue.message);
  }
  return problems;
}

function plainProblem(screen: Screen, path: PropertyKey[], fallback: string): string {
  const field = path.at(-1);
  if (path[0] === "name") return screen.name.trim() ? "Keep the name to 60 characters or fewer." : "Give the screen a name.";
  if (field === "feedUrl") return "Enter a web address that starts with http:// or https://.";
  if (field === "count") return "Choose between 1 and 8 headlines.";
  if (field === "text") return "Keep the text to 500 characters or fewer.";
  if (field === "src") return "That picture is too large or not a PNG, JPEG or WebP.";
  return fallback;
}

export const playlistsUsing = (playlists: readonly Playlist[], screenId: string): Playlist[] =>
  playlists.filter((p) => p.items.some((item) => item.screenId === screenId));
