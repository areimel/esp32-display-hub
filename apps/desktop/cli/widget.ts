import { defaultWidget, themeIds, widgetSchema, type ThemeId, type Widget, type WidgetType } from "@display-hub/core";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import { UsageError, type Context } from "./command.ts";
import { table } from "./output.ts";

const MOST_CHOICES = 12;
/** All choices, or the first few of a long list such as the cities. */
const choiceWords = (choices: unknown[]): string =>
  choices.length > MOST_CHOICES ? `${choices.slice(0, 3).join("|")}|...` : choices.join("|");

export const widgetTypes = widgetSchema.options.map((option) => option.shape.type.value);

/** Every widget with its options, their choices and defaults, read from the schema that checks them. */
export function widgetHelp(): string {
  const rows = widgetSchema.options.map((option) => {
    const { properties = {} } = z.toJSONSchema(option, { io: "input" });
    const words = Object.entries(properties).flatMap(([key, schema]) => {
      if (key === "type" || key === "src" || typeof schema === "boolean") return []; // a picture comes from --file
      const { enum: choices, type, minimum, maximum, default: usual } = schema;
      const values = choices ? choiceWords(choices) : type === "boolean" ? "true|false" : minimum !== undefined ? `${minimum}-${maximum}` : `<${key}>`;
      return [`${key}=${values} (${String(usual)})`];
    });
    return [`  ${option.shape.type.value}`, words.join("  ") || "no options"];
  });
  return `Widgets and their options, with what you get without them:\n${table(rows)}\nA picture comes from --file. City codes: dhub schema widget.`;
}

function coerce(like: unknown, key: string, value: string): unknown {
  if (typeof like === "number") return Number(value);
  if (typeof like !== "boolean") return value;
  if (value !== "true" && value !== "false") throw new UsageError(`${key} is true or false, not "${value}".`);
  return value === "true";
}

export function widgetType(text: string): WidgetType {
  if (!(widgetTypes as string[]).includes(text)) throw new UsageError(`Unknown widget type "${text}". Choose ${widgetTypes.join(", ")}.`);
  return text as WidgetType;
}

/** `current` with the `key=value` options laid over it. The caller checks the result. */
function withOptions(current: Widget, options: string[]): Widget {
  const { type } = current;
  const defaults: Record<string, unknown> = defaultWidget(type);
  const widget: Record<string, unknown> = { ...current };
  for (const option of options) {
    const split = option.indexOf("=");
    const key = option.slice(0, Math.max(0, split));
    if (key === "type" || !Object.hasOwn(defaults, key)) {
      const known = Object.keys(defaults).filter((k) => k !== "type");
      throw new UsageError(`Write options as key=value. A ${type} widget has: ${known.join(", ") || "no options"}. Got "${option}".`);
    }
    widget[key] = coerce(defaults[key], key, option.slice(split + 1));
  }
  return widget as Widget;
}

/** `current` as --option and --file change it. */
export async function changeWidget(context: Context, current: Widget): Promise<Widget> {
  const file = context.text("file");
  if (file !== undefined && current.type !== "image") throw new UsageError("--file is for image widgets.");
  const widget = withOptions(current, context.list("option"));
  if (file === undefined || widget.type !== "image") return widget;
  const picture = await readFile(context.path(file));
  return { ...widget, src: await context.client.host.importPicture(picture.toString("base64")) };
}

/** --theme, when it was given. */
export function themeFrom(context: Context): ThemeId | undefined {
  const theme = context.text("theme");
  if (theme !== undefined && !(themeIds as readonly string[]).includes(theme)) throw new UsageError(`Choose ${themeIds.join(" or ")}.`);
  return theme as ThemeId | undefined;
}
