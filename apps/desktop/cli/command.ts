import { resolve } from "node:path";
import type { ParseArgsConfig } from "node:util";
import type { Client } from "./client.ts";

/** The command was typed wrong, or needs --yes: exit code 2. */
export class UsageError extends Error {}

/** Everything a command touches outside itself, so tests can run one in-process. */
export interface Io {
  out(line: string): void;
  err(line: string): void;
  /** The folder the person ran the command from. */
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdin(): Promise<string>;
  /** Whether a person is at each end: stdin to type into, stderr to redraw a line on. */
  tty: { stdin: boolean; stderr: boolean };
  /** Asks on the terminal without showing what is typed. Only for when stdin is a terminal. */
  secret(question: string): Promise<string>;
  /** Text for stderr as it is, with no line end added. */
  write(text: string): void;
  /** Runs the listener on Ctrl-C, before the command line ends. Returns a way to stop listening. */
  onInterrupt(listener: () => void): () => void;
  /** Starts the app. null when there is no app to start, as when run from the repository. */
  launch: (() => void) | null;
}

export type Options = NonNullable<ParseArgsConfig["options"]>;
export type Values = Record<string, string | boolean | (string | boolean)[] | undefined>;

export interface Context {
  client: Client;
  io: Io;
  json: boolean;
  /** Positional arguments after the command's name. */
  args: string[];
  /** A required one; the runner has already checked that it is there. */
  arg(index: number): string;
  text(option: string): string | undefined;
  flag(option: string): boolean;
  list(option: string): string[];
  /** A path as the person typed it, from where they typed it. */
  path(file: string): string;
}

/** What a command says: the value for --json, and the same thing in words. */
export interface Output { json: unknown; text: string }

export interface Command {
  name: string;
  /** Positional arguments: `<needed>`, `[optional]`, `[many...]`. */
  args?: string;
  /** Options as shown in help. */
  flags?: string;
  summary: string;
  /** More for this command's own help. */
  details?(): string;
  options?: Options;
  run(context: Context): Promise<Output | void> | Output | void;
}

export interface Group { title: string; commands: Command[] }

export function createContext(client: Client, io: Io, args: string[], values: Values): Context {
  const text = (name: string) => (typeof values[name] === "string" ? (values[name] as string) : undefined);
  return {
    client,
    io,
    args,
    json: values["json"] === true,
    arg: (index) => args[index]!,
    text,
    flag: (name) => values[name] === true,
    list: (name) => (Array.isArray(values[name]) ? (values[name] as string[]) : []),
    path: (file) => resolve(io.cwd, file),
  };
}

export function requireYes(context: Context, consequence: string): void {
  if (!context.flag("yes")) throw new UsageError(`${consequence} Add --yes to go ahead.`);
}

/** A whole number typed by a person, within limits. */
export function wholeNumber(text: string, what: string, min: number, max: number): number {
  const value = Number(text);
  if (!text.trim() || !Number.isInteger(value) || value < min || value > max) {
    throw new UsageError(`${what} is a whole number from ${min} to ${max}, not "${text}".`);
  }
  return value;
}
