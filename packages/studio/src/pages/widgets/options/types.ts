import type { WidgetOf, WidgetType } from "@display-hub/core";

export interface OptionsProps<T extends WidgetType> {
  widget: WidgetOf<T>;
  onChange: (widget: WidgetOf<T>) => void;
  /** Problems by option name. */
  problems: Record<string, string>;
}
