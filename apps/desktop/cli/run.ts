import { parseArgs } from "node:util";
import { dataDir, socketPath } from "../electron/cli/wire.ts";
import { createClient, Unreachable } from "./client.ts";
import { createContext, UsageError, type Command, type Io, type Options, type Values } from "./command.ts";
import { commandUsage, helpText } from "./help.ts";
import { groups } from "./table.ts";

declare const DHUB_VERSION: string | undefined;

const GLOBAL: Options = { json: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean" } };

function parse(argv: string[], commands: Command[]): { positionals: string[]; values: Values } {
  // One parse for all commands, so options may come anywhere; each command's own are checked after.
  const options = Object.assign({}, GLOBAL, ...commands.map((c) => c.options)) as Options;
  try {
    return parseArgs({ args: argv, options, allowPositionals: true, strict: true });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
}

/** The longest command name that the first words spell. */
function match(commands: Command[], words: string[]): { command: Command; args: string[] } {
  for (const length of [2, 1]) {
    const name = words.slice(0, length).join(" ");
    const command = commands.find((c) => c.name === name);
    if (command) return { command, args: words.slice(length) };
  }
  const known = commands.some((c) => c.name.startsWith(`${words[0]} `));
  throw new UsageError(known ? `Say what to do with ${words[0]}. See: dhub help ${words[0]}` : `Unknown command "${words.join(" ")}". See: dhub help`);
}

function check(command: Command, args: string[], values: Values): void {
  const extra = Object.keys(values).find((name) => !Object.hasOwn(GLOBAL, name) && !Object.hasOwn(command.options ?? {}, name));
  const parts = command.args?.split(" ") ?? [];
  const needed = parts.filter((p) => p.startsWith("<")).length;
  const most = parts.some((p) => p.includes("...")) ? Infinity : parts.length;
  if (extra) throw new UsageError(`"${command.name}" has no --${extra} option.\n${commandUsage(command)}`);
  if (args.length < needed || args.length > most) throw new UsageError(commandUsage(command));
}

/** Runs one command and returns the exit code: 0 done, 1 failed, 2 wrong usage, 3 no app. */
export async function run(argv: string[], io: Io): Promise<number> {
  const commands = groups.flatMap((g) => g.commands);
  const end = argv.indexOf("--");
  const json = argv.slice(0, end < 0 ? argv.length : end).includes("--json");
  const print = (value: unknown, text: string): void => io.out(json ? JSON.stringify(value) : text);
  try {
    const { positionals, values } = parse(argv, commands);
    if (values["version"]) {
      const version = typeof DHUB_VERSION === "string" ? DHUB_VERSION : "dev";
      print({ version }, version);
      return 0;
    }
    const help = positionals[0] === "help";
    if (help || values["help"] || !positionals.length) {
      const words = positionals.slice(help ? 1 : 0, help ? 3 : 2).join(" ");
      print({ help: helpText(words) }, helpText(words));
      return 0;
    }
    const { command, args } = match(commands, positionals);
    check(command, args, values);
    const client = createClient(socketPath(dataDir(io.env)));
    const output = await command.run(createContext(client, io, args, values));
    if (output) print(output.json, output.text);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.err(json ? JSON.stringify({ error: message }) : message);
    return error instanceof UsageError ? 2 : error instanceof Unreachable ? 3 : 1;
  }
}
