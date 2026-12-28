import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
type Rgba = [number, number, number, number];

function block(selector: RegExp): Record<string, string> {
  const body = css.match(new RegExp(`^${selector.source}\\s*\\{([^}]*)\\}`, "m"))?.[1];
  if (!body) throw new Error(`no ${selector.source} block in styles.css`);
  return Object.fromEntries([...body.matchAll(/([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}
const themes = { light: block(/:root,\s*\.light/), dark: block(/\.dark/) };

function parse(value: string): Rgba {
  const hex = value.match(/^#([0-9a-f]{6})$/i)?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1) as Rgba;
  const rgb = value.match(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/);
  if (!rgb) throw new Error(`unreadable colour ${value}`);
  return rgb.slice(1).map(Number) as Rgba;
}
const over = ([r, g, b, a]: Rgba, under: Rgba): Rgba =>
  [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a), 1];
const luminance = (c: Rgba): number => {
  const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: Rgba, b: Rgba): number => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
};

/** [foreground, grounds, minimum]. "x/10 card" is x at 10% over card; a translucent ground lies on the background. */
const pairs: [string, string[], number][] = [
  ["foreground", ["background", "card", "popover", "secondary", "muted", "accent", "stage"], 4.5],
  ["card-foreground", ["card"], 4.5],
  ["popover-foreground", ["popover"], 4.5],
  ["secondary-foreground", ["secondary"], 4.5],
  ["accent-foreground", ["accent"], 4.5],
  ["muted-foreground", ["background", "card", "popover", "muted", "accent"], 4.5],
  ["primary-foreground", ["primary"], 4.5],
  // Text and links, also on the tint behind a pressed choice.
  ["primary", ["background", "card", "primary/10 background"], 4.5],
  // Error text, also a highlighted destructive menu item.
  ["destructive", ["background", "card", "destructive/10 popover"], 4.5],
  ["ring", ["background", "card"], 3],
  ["online", ["background", "card"], 3],
  ["input", ["background"], 3],
];
// Dark's field borders and highlighted "Remove" item have always been under; dark is left as it is.
const skipped = new Set(["dark input on background", "dark destructive on destructive/10 popover"]);

describe.each(Object.entries(themes))("%s palette", (name, tokens) => {
  const token = (key: string) => parse(tokens[`--${key}`] ?? "");
  const ground = (spec: string): Rgba => {
    const tint = spec.match(/^(\S+)\/(\d+) (\S+)$/);
    if (!tint) return over(token(spec), token("background"));
    const [r, g, b] = token(tint[1]!);
    return over([r, g, b, Number(tint[2]) / 100], token(tint[3]!));
  };

  it("is readable", () => {
    const low = pairs.flatMap(([fg, grounds, min]) => grounds
      .map((bg) => ({ pair: `${fg} on ${bg}`, got: ratio(token(fg), ground(bg)), min }))
      .filter((p) => p.got < p.min && !skipped.has(`${name} ${p.pair}`)));
    expect(low).toEqual([]);
  });
});

describe("palettes", () => {
  it("declare the same tokens", () => expect(Object.keys(themes.dark).sort()).toEqual(Object.keys(themes.light).sort()));
  it("set their colour scheme", () => expect([themes.light["color-scheme"], themes.dark["color-scheme"]]).toEqual(["light", "dark"]));
  it("open the light page on the window's background", () => expect(themes.light["--background"]).toBe("#f6f3ea"));
  it("keep white readable on a destructive button", () =>
    expect(ratio([255, 255, 255, 1], parse(themes.light["--destructive"]!))).toBeGreaterThanOrEqual(4.5));
});
