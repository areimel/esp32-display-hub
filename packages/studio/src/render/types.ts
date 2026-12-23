import type { Panel, Settings, Widget, WidgetData, WidgetOf, WidgetType } from "@display-hub/core";
import type { Painter } from "./painter.ts";

export interface Box { x: number; y: number; w: number; h: number }

export interface DrawEnv {
  now: number; // epoch ms
  settings: Settings;
  data: WidgetData;
  panel: Panel;
  /** Decoded pictures by data URL; missing while one is loading or broken. */
  images: ReadonlyMap<string, CanvasImageSource & { width: number; height: number }>;
}

/** Draws one widget inside `box`. Synchronous, fetches nothing, and copes with any box from 60x40 up. */
export type DrawWidget<T extends WidgetType> = (p: Painter, box: Box, widget: WidgetOf<T>, env: DrawEnv) => void;
export type WidgetRegistry = { [T in Widget["type"]]: DrawWidget<T> };
