import type { SavedWidget } from "@display-hub/core";

/** What asked for a new widget, so the first save can go back there with it. */
export type ReturnTo =
  | { kind: "cell"; playlistId: string; pageId: string; cell: number }
  | { kind: "page"; playlistId: string };

/** The open widget page; null is the directory. */
export type WidgetSession =
  { draft: SavedWidget; isNew: boolean; mode: "view" | "edit"; dirty: boolean; returnTo?: ReturnTo } | null;

/**
 * What a request to open a widget does to the open one. Unsaved changes are never dropped unasked:
 * the same widget keeps them, another one asks first.
 */
export function startDecision(current: WidgetSession, next: NonNullable<WidgetSession>): "open" | "keep" | "ask" {
  if (!current?.dirty) return "open";
  return current.draft.id === next.draft.id ? "keep" : "ask";
}
