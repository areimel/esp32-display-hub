import type { ComponentType } from "react";
import type { Widget, WidgetType } from "@display-hub/core";
import { ClockOptions } from "./ClockOptions";
import { ImageOptions } from "./ImageOptions";
import { NewsOptions } from "./NewsOptions";
import { TextOptions } from "./TextOptions";
import { WeatherOptions } from "./WeatherOptions";
import type { OptionsProps } from "./types";

const DateOptions = () => <p className="text-sm text-muted-foreground">Shows today's date. There is nothing to set.</p>;

const options: { [T in WidgetType]: ComponentType<OptionsProps<T>> } = {
  clock: ClockOptions,
  date: DateOptions,
  weather: WeatherOptions,
  news: NewsOptions,
  text: TextOptions,
  image: ImageOptions,
};

export function WidgetOptions({ widget, onChange, problems }:
  { widget: Widget; onChange: (widget: Widget) => void; problems: Record<string, string> }) {
  // The registry pairs each type with its own component, which TypeScript cannot follow through a lookup.
  const Options = options[widget.type] as ComponentType<{ widget: Widget; onChange: (w: Widget) => void; problems: Record<string, string> }>;
  return <Options widget={widget} onChange={onChange} problems={problems} />;
}
