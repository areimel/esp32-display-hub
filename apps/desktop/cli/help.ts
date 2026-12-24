import type { Command } from "./command.ts";
import { table } from "./output.ts";
import { groups } from "./table.ts";

export const commandUsage = (command: Command): string =>
  `Usage: dhub ${[command.name, command.args, command.flags].filter(Boolean).join(" ")} [--json]\n${command.summary}.${command.details ? `\n\n${command.details()}` : ""}`;

/** The whole list, or the commands starting with `words`. */
export function helpText(words: string): string {
  const all = groups.flatMap((g) => g.commands);
  const exact = all.find((c) => c.name === words);
  const under = all.filter((c) => c.name.startsWith(`${words} `));
  if (exact && !under.length) return commandUsage(exact);
  const shown = words ? groups.filter((g) => g.commands.some((c) => c === exact || under.includes(c))) : groups;
  const sections = shown.map((g) => `${g.title}\n${table(g.commands.map((c) => [`  ${c.name}`, c.summary]))}`);
  return [
    "Usage: dhub <command> [options]",
    ...sections,
    "Things are named by id or by name. Add --json for machine output.\n`dhub help <command>` shows its options. `dhub guide` explains how to work with it.",
  ].join("\n\n");
}
