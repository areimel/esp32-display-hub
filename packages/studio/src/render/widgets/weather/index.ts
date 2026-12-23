import type { WeatherNow } from "@display-hub/core";
import type { Painter } from "../../painter.ts";
import { chip, clamp, content, header, lineRow, message } from "../../kit.ts";
import type { Box, DrawWidget } from "../../types.ts";
import { degrees, now, statGrid, statsFor } from "./body.ts";

/** What sits under the current conditions; returns the height it took from the bottom. */
function details(p: Painter, inner: Box, w: WeatherNow): number {
  const stats = statsFor(w);
  if (inner.h >= 150 && inner.w >= 100) {
    // Four abreast only while each reading keeps a legible size.
    const columns = inner.w >= 420 || (inner.w >= 230 && inner.h < 300) ? 4 : 2;
    const h = Math.round(clamp(inner.h * (columns === 4 ? 0.24 : 0.36), 44, columns === 4 ? 96 : 170));
    const area = { ...inner, y: inner.y + inner.h - h, h };
    p.rect({ x: inner.x, y: area.y - 1, w: inner.w, h: 1 });
    statGrid(p, area, stats, columns);
    return h + Math.round(inner.h * 0.03);
  }
  if (inner.h < 84) return 0;
  const cap = Math.round(clamp(inner.h * 0.09, 8, 16));
  const [hi, lo, hum] = stats.map((s) => s[1]) as [string, string, string];
  const row = lineRow(p, inner, [`H ${hi}   L ${lo}   ${hum} RH`, `H ${hi}  L ${lo}`, `${degrees(w.high)} / ${degrees(w.low)}`], cap, { weight: 600, color: p.palette.dim });
  row.draw(inner.y + inner.h - cap);
  return cap + Math.round(cap * 0.8);
}

export const drawWeather: DrawWidget<"weather"> = (p, box, widget, env) => {
  const loaded = env.data.weather;
  if (!loaded) return message(p, box, "Set a location", "Add one in settings");
  const value = loaded.state === "loading" ? undefined : loaded.value;
  if (!value) {
    if (loaded.state === "loading") return message(p, box, "Loading weather");
    return message(p, box, "Weather unavailable", "Trying again soon");
  }
  const stale = loaded.state === "error" ? "STALE" : undefined;
  let inner = content(box);
  const cap = Math.round(clamp(Math.min(inner.h * 0.085, inner.w * 0.085), 8, 30));
  if (inner.h >= 100) {
    const used = header(p, inner, value.place, cap, stale);
    inner = { ...inner, y: inner.y + used, h: inner.h - used };
  }
  const bottom = widget.detail === "full" ? details(p, inner, value) : 0;
  now(p, { ...inner, h: inner.h - bottom }, value);
  // Small boxes have no header, so the warning sits in the corner.
  if (stale && content(box).h < 100) chip(p, stale, content(box).x + content(box).w, content(box).y + 2, 7);
};
