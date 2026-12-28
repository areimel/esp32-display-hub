import { useSyncExternalStore } from "react";
import { newWidget, type SavedWidget, type WidgetType } from "@display-hub/core";
import { navigate } from "@/app/nav";

/** The open widget page; null is the directory. It lives outside React so switching pages never loses a draft. */
export type WidgetSession = { draft: SavedWidget; isNew: boolean; mode: "view" | "edit"; dirty: boolean } | null;

let session: WidgetSession = null;
const listeners = new Set<() => void>();
const warn = (event: BeforeUnloadEvent) => event.preventDefault();

export function setWidgetSession(next: WidgetSession): void {
  session = next;
  if (next?.dirty) window.addEventListener("beforeunload", warn);
  else window.removeEventListener("beforeunload", warn);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useWidgetSession = (): WidgetSession => useSyncExternalStore(subscribe, () => session);

/** Unsaved changes are never dropped: the page returns to them instead of opening something else. */
function start(next: NonNullable<WidgetSession>): void {
  if (!session?.dirty) setWidgetSession(next);
  navigate("widgets");
}

export function openWidget(widget: SavedWidget, mode: "view" | "edit" = "view"): void {
  start({ draft: widget, isNew: false, mode, dirty: false });
}

export function createWidget(type: WidgetType, taken: readonly string[]): void {
  start({ draft: newWidget(crypto.randomUUID(), type, taken), isNew: true, mode: "edit", dirty: false });
}
