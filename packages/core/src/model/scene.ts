import { z } from "zod";
import type { DeviceStatus } from "../api.ts";
import type { Device, Library, Page } from "./library.ts";
import { isPlayable } from "./playlist.ts";
import { cellsMismatch, CLOCK_FACES, layoutIds, matchesLayout, themeIds, widgetSchema, type ThemeId, type Widget } from "./widget.ts";

/** One picture, with every widget looked up: all the renderer needs to know about the library. */
export const sceneSchema = z
  .object({
    layout: z.enum(layoutIds),
    /** One entry per layout cell; null is an empty cell. */
    cells: z.array(z.object({ widget: widgetSchema, theme: z.enum(themeIds) }).nullable()).max(4),
  })
  .refine(matchesLayout, cellsMismatch);
export type Scene = z.infer<typeof sceneSchema>;
export type SceneCell = Scene["cells"][number];

export const widgetScene = (widget: Widget, theme: ThemeId): Scene => ({ layout: "full", cells: [{ widget, theme }] });

/** A cell whose widget is missing is drawn empty. */
export function pageScene(library: Pick<Library, "widgets">, page: Page): Scene {
  const cells = page.cells.map((cell): SceneCell => {
    const saved = cell && library.widgets.find((w) => w.id === cell.widgetId);
    return saved ? { widget: saved.widget, theme: cell.theme } : null;
  });
  return { layout: page.layout, cells };
}

/**
 * What a display shows: its widget, or the page of its playlist that `status` names. Without a
 * page to go by, the first one it would play. Null when there is nothing to show.
 */
export function shownScene(library: Library, device: Device, status?: Pick<DeviceStatus, "pageId" | "pageIndex">): Scene | null {
  const { show } = device;
  if (!show) return null;
  if (show.kind === "widget") {
    const saved = library.widgets.find((w) => w.id === show.id);
    return saved ? widgetScene(saved.widget, show.theme) : null;
  }
  const pages = library.playlists.find((p) => p.id === show.id)?.pages ?? [];
  const inPlace = status && pages[status.pageIndex];
  const page = pages.find((p) => p.id === status?.pageId && isPlayable(p))
    ?? (inPlace && isPlayable(inPlace) ? inPlace : pages.find(isPlayable));
  return page ? pageScene(library, page) : null;
}

/** How often a picture can change by the clock alone, ms. E-ink is too slow for seconds. */
export function redrawMs(scene: Scene | null | undefined, mono: boolean): number {
  const seconds = !mono && scene?.cells.some((cell) => cell?.widget.type === "clock" && CLOCK_FACES[cell.widget.face].seconds);
  return seconds ? 1_000 : 60_000;
}

/**
 * What a scene is made of, for comparing by reference. The scene object is new each time it is
 * looked up; its parts change only when the picture may.
 */
export const sceneParts = (scene: Scene | null): unknown[] =>
  scene ? [scene.layout, ...scene.cells.flatMap((cell) => [cell?.widget ?? null, cell?.theme ?? null])] : [];
