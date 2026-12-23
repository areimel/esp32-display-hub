import type { WeatherNow } from "@display-hub/core";
import { weatherIconFor, weatherLabelFor } from "@display-hub/core";
import type { Painter, TextStyle } from "../../painter.ts";
import { clamp, labelRows, lineRow, sizeFor, stack, type Row } from "../../kit.ts";
import type { Box } from "../../types.ts";
import { weatherIcon } from "./icons.ts";

export const degrees = (n: number): string => `${Math.round(n)}°`;

/** Icon, temperature and condition: side by side in wide areas, stacked in tall ones. */
export function now(p: Painter, area: Box, w: WeatherNow): void {
  const icon = weatherIconFor(w.code);
  const temp = degrees(w.temp);
  const label = weatherLabelFor(w.code).toUpperCase();
  const bold: Omit<TextStyle, "size"> = { weight: 700 };
  const accent = { weight: 600 as const, color: p.palette.accent };
  if (area.w > area.h * 1.15) {
    const gap = Math.round(area.w * 0.05);
    const side = Math.min(area.h, area.w * 0.42);
    const withLabel = area.h >= 48;
    const size = p.fit(temp, area.w - side - gap, area.h * (withLabel ? 0.64 : 0.85), bold);
    const cap = clamp(p.capHeight(size) * 0.26, 8, 40);
    const room = area.w - side - gap;
    const labelWidth = withLabel ? p.measure(label, { ...accent, size: sizeFor(cap) }) : 0;
    const column = Math.max(p.measure(temp, { ...bold, size }), Math.min(room, labelWidth));
    const x = area.x + (area.w - side - gap - column) / 2;
    weatherIcon(p, icon, x + side / 2, area.y + area.h / 2, side, w.isDay);
    const rows: Row[] = [{ h: p.capHeight(size), draw: (y) => p.text(temp, x + side + gap, y, { ...bold, size }) }];
    if (withLabel) rows.push(...labelRows(p, x + side + gap, column, label, cap, accent));
    return stack(area, rows, cap * 0.7);
  }
  const cap = area.h >= 70 ? clamp(Math.min(area.h * 0.09, area.w * 0.09), 8, 40) : 0;
  const gap = Math.round(area.h * 0.05);
  const side = Math.min(area.w, area.h * 0.5);
  const labels = cap ? labelRows(p, area.x + area.w / 2, area.w, label, cap, { ...accent, align: "center" }) : [];
  const size = p.fit(temp, area.w, area.h - side - labels.length * (cap + gap) - gap, bold);
  const rows: Row[] = [
    { h: side, draw: (y) => weatherIcon(p, icon, area.x + area.w / 2, y + side / 2, side, w.isDay) },
    lineRow(p, area, [temp], p.capHeight(size), bold),
  ];
  stack(area, [...rows, ...labels], gap);
}

export function statsFor(w: WeatherNow): [string, string][] {
  const speed = w.units === "metric" ? "km/h" : "mph";
  return [["HIGH", degrees(w.high)], ["LOW", degrees(w.low)], ["HUMIDITY", `${Math.round(w.humidity)}%`], ["WIND", `${Math.round(w.wind)} ${speed}`]];
}

/** Labelled readings in a grid of `columns`, separated by hairlines. */
export function statGrid(p: Painter, area: Box, stats: [string, string][], columns: number): void {
  const rows = Math.ceil(stats.length / columns);
  const cellW = area.w / columns;
  const cellH = area.h / rows;
  const valueCap = Math.min(cellH * 0.42, cellW * 0.22, 40);
  const labelCap = clamp(valueCap * 0.52, 7, 20);
  stats.forEach(([label, value], i) => {
    const cell = { x: area.x + (i % columns) * cellW, y: area.y + Math.floor(i / columns) * cellH, w: cellW, h: cellH };
    if (i % columns) p.rect({ x: Math.round(cell.x), y: Math.round(cell.y + cellH * 0.15), w: 1, h: Math.round(cellH * 0.7) });
    stack(cell, [
      lineRow(p, cell, [label, label.slice(0, 3)], labelCap, { weight: 600, color: p.palette.dim }),
      lineRow(p, cell, [value, value.split(" ")[0]!], valueCap, { weight: 700 }),
    ], valueCap * 0.45);
  });
}
