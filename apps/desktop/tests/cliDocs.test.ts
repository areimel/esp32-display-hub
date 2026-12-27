import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { check, match, parse } from "../cli/run.ts";
import { groups } from "../cli/table.ts";

const ROOT = join(__dirname, "../../..");
const DOCS = ["apps/desktop/cli/guide.md", "apps/desktop/cli/skill.md", "docs/cli.md", "docs/cli-runbooks.md"];
const commands = groups.flatMap((g) => g.commands);

/** Splits like a shell, as far as the docs need: quotes, comments and redirects. `<saved name>` is one word. */
function words(line: string): string[] {
  const found = line.replace(/\s#.*$/, "").match(/(?:<[^>]+>|"[^"]*"|[^\s"<])+|</g) ?? [];
  const end = found.findIndex((word) => /^[|<]$|^>/.test(word));
  return (end < 0 ? found : found.slice(0, end)).map((word) => word.replaceAll('"', ""));
}

/** Indented or fenced lines, and `inline code`, that run dhub. */
function examples(text: string): string[] {
  const inline = [...text.matchAll(/`((?:dhub|pnpm cli) [^`]+)`/g)].map((m) => m[1]!);
  const block = text.split("\n").map((line) => line.trim()).filter((line) => /^(dhub|pnpm cli) (?!does|runs|can)/.test(line) && !line.includes("`"));
  return [...inline, ...block].map((line) => line.replace(/^(dhub|pnpm cli) /, ""));
}

describe("documented commands", () => {
  it.each(DOCS)("all exist in %s", (file) => {
    const found = examples(readFileSync(join(ROOT, file), "utf8"));
    expect(found.length).toBeGreaterThan(0);
    const wrong = found.flatMap((line) => {
      try {
        const { positionals, values } = parse(words(line), commands);
        const group = commands.some((c) => c.name.startsWith(`${positionals[0]} `));
        if (positionals[0] === "help" || !positionals.length || (positionals.length === 1 && group)) return [];
        const { command, args } = match(commands, positionals);
        // Prose may name a command without its arguments; with any, they must fit.
        if (args.length || Object.keys(values).length) check(command, args, values);
        return [];
      } catch (error) {
        return [`dhub ${line}: ${(error as Error).message}`];
      }
    });
    expect(wrong).toEqual([]);
  });
  it("lists every widget's options from the schema", () => {
    const help = commands.find((c) => c.name === "screens set")!.details!();
    expect(help).toContain("face=digital|analog");
    expect(help).toContain("count=1-8 (4)");
    expect(help).toContain("city1=off|PPG|HNL|... (LON)");
    expect(help).not.toContain("src=");
  });
});
