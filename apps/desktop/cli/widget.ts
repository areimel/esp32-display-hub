import { defaultWidget, widgetSchema, type Screen, type Widget, type WidgetType } from "@display-hub/core";
import { UsageError } from "./command.ts";

export const widgetTypes = widgetSchema.options.map((option) => option.shape.type.value);

function coerce(like: unknown, key: string, value: string): unknown {
  if (typeof like === "number") return Number(value);
  if (typeof like !== "boolean") return value;
  if (value !== "true" && value !== "false") throw new UsageError(`${key} is true or false, not "${value}".`);
  return value === "true";
}

/**
 * The widget for a cell: the one already there when it is of the same type, else the defaults, with
 * the `key=value` options laid over it. The caller checks the whole screen afterwards.
 */
export function buildWidget(type: string, current: Screen["cells"][number], options: string[]): Widget | null {
  if (type === "empty") {
    if (options.length) throw new UsageError("An empty cell has no options.");
    return null;
  }
  if (!(widgetTypes as string[]).includes(type)) throw new UsageError(`Unknown widget "${type}". Choose ${widgetTypes.join(", ")} or empty.`);
  const defaults: Record<string, unknown> = defaultWidget(type as WidgetType);
  const widget: Record<string, unknown> = current?.type === type ? { ...current } : { ...defaults };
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
