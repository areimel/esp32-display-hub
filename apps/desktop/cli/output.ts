import { safeJson, visible } from "./safe.ts";

/** Columns padded to line up; the last one is left as it is. Every cell is made safe to print. */
export function table(cells: string[][]): string {
  const rows = cells.map((row) => row.map(visible));
  const widths = rows[0]?.map((_, column) => Math.max(...rows.map((row) => row[column]!.length))) ?? [];
  return rows.map((row) => row.map((cell, i) => (i === row.length - 1 ? cell : cell.padEnd(widths[i]!))).join("  ").trimEnd()).join("\n");
}

/** Marks a shortened picture, so that `screens save` can refuse to store the short form. */
export const SHORTENED = "…";

/** Pictures are megabytes of text; on screen only their start and size are of use. */
export function shorten(value: unknown): unknown {
  if (typeof value === "string") {
    if (!value.startsWith("data:image/") || value.length <= 80) return value;
    return `${value.slice(0, value.indexOf(",") + 9)}${SHORTENED} (${Math.ceil(value.length / 1024)} KB)`;
  }
  if (Array.isArray(value)) return value.map(shorten);
  if (typeof value !== "object" || !value) return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shorten(inner)]));
}

export const pretty = (value: unknown): string => safeJson(JSON.stringify(shorten(value), null, 2));
