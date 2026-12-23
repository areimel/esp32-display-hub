import { visible } from "./safe.ts";
import { UsageError, type Context } from "./command.ts";

/** An option that must be given. */
export function needed(context: Context, option: string, hint: string): string {
  const value = context.text(option);
  if (value === undefined || value === "") throw new UsageError(`Say which with --${option}. ${hint}`);
  return value;
}

/** The port named by --port, once the app says a board is on it. */
export async function choosePort(context: Context) {
  const name = needed(context, "port", "See: dhub firmware ports").replace(/^\/dev\//, "");
  const ports = await context.client.setup.ports();
  const port = ports.find((p) => p.name === name);
  if (port) return { ref: { name: port.name, id: port.id }, ...port };
  const choices = ports.length ? `Connected: ${ports.map((p) => visible(p.name)).join(", ")}.` : "No board is connected.";
  throw new UsageError(`There is no board on ${visible(name)}. ${choices}`);
}

/** As a word of a shell command, for commands we tell people to run. */
export const quoted = (text: string): string => (/^[\w.-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`);
