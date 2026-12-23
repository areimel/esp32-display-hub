import type { NewsFeed } from "@display-hub/core";
import type { Painter, TextStyle } from "../painter.ts";
import { chip, clamp, content, header, message, sizeFor } from "../kit.ts";
import type { Box, DrawWidget } from "../types.ts";

const LEADING = 1.55; // line pitch as a share of the cap height

interface Plan { size: number; bar: number; indent: number; gap: number; blocks: string[][] }

function measure(p: Painter, area: Box, titles: string[], cap: number, maxLines: number): Plan & { height: number } {
  const size = sizeFor(cap);
  const bar = Math.max(2, Math.round(cap * 0.22));
  const indent = bar + Math.max(3, Math.round(cap * 0.55));
  const gap = Math.round(cap * 1.1);
  const style: TextStyle = { size, weight: 600 };
  const blocks = titles.map((t) => p.wrap(t, area.w - indent, maxLines, style));
  const height = blocks.reduce((sum, b) => sum + (b.length - 1) * cap * LEADING + cap, 0) + gap * (blocks.length - 1) + cap * 0.3; // room for the last descenders
  return { size, bar, indent, gap, blocks, height };
}

/** The most headlines that are comfortably readable, then the largest type that still holds them. */
function plan(p: Painter, area: Box, titles: string[]): Plan {
  const biggest = Math.round(clamp(Math.min(area.w * 0.07, area.h * 0.16), 9, 30));
  const comfort = Math.round(clamp(Math.min(area.w, area.h) * 0.065, 9, 19));
  for (let n = titles.length; n > 0; n--) {
    for (let cap = biggest; cap >= comfort; cap--) {
      const fitted = measure(p, area, titles.slice(0, n), cap, 3);
      // A headline cut short is worse than one fewer headline.
      if (fitted.height <= area.h && (n === 1 || !fitted.blocks.flat().some((l) => l.endsWith("…")))) return fitted;
    }
  }
  const cap = Math.max(8, Math.min(comfort, Math.floor(area.h / 2.6)));
  const lines = Math.max(1, Math.floor((area.h - cap) / (cap * LEADING)) + 1);
  return measure(p, area, titles.slice(0, 1), cap, lines);
}

function headlines(p: Painter, area: Box, feed: NewsFeed, count: number): void {
  const titles = feed.items.slice(0, count).map((i) => i.title);
  const { size, bar, indent, gap, blocks } = plan(p, area, titles);
  const cap = p.capHeight(size);
  const used = blocks.reduce((sum, b) => sum + (b.length - 1) * cap * LEADING + cap, 0);
  // Spread spare height between items, but not so far that they stop reading as one list.
  const space = blocks.length > 1 ? Math.min((area.h - used) / (blocks.length - 1), gap * 2) : 0;
  let y = blocks.length > 1 ? area.y + (area.h - used - space * (blocks.length - 1)) * 0.25 : area.y + (area.h - used) / 2;
  blocks.forEach((lines, i) => {
    const h = (lines.length - 1) * cap * LEADING + cap;
    p.rect({ x: area.x, y: Math.round(y), w: bar, h: Math.round(h) }, p.palette.accent);
    lines.forEach((line, n) => p.text(line, area.x + indent, y + n * cap * LEADING, { size, weight: 600 }));
    if (i < blocks.length - 1) p.rect({ x: area.x + indent, y: Math.round(y + h + space / 2), w: area.w - indent, h: 1 });
    y += h + space;
  });
}

export const drawNews: DrawWidget<"news"> = (p, box, widget, env) => {
  const loaded = env.data.news[widget.feedUrl];
  if (!loaded || (loaded.state === "loading")) return message(p, box, "Loading news");
  const feed = loaded.value;
  if (!feed) return message(p, box, "News unavailable", "Check the feed address");
  if (!feed.items.length) return message(p, box, "No headlines", feed.title);
  const stale = loaded.state === "error" ? "STALE" : undefined;
  let inner = content(box);
  if (inner.h >= 96) {
    const cap = Math.round(clamp(Math.min(inner.h * 0.075, inner.w * 0.075), 8, 26));
    const used = header(p, inner, feed.title, cap, stale);
    inner = { ...inner, y: inner.y + used, h: inner.h - used };
    headlines(p, inner, feed, widget.count);
  } else {
    headlines(p, inner, feed, widget.count);
    if (stale) chip(p, stale, inner.x + inner.w, inner.y + inner.h - 8, 7);
  }
};
