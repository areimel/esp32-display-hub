import { useSyncExternalStore } from "react";
import { newWidget, type SavedWidget, type WidgetType } from "@display-hub/core";
import { navigate } from "@/app/nav";
import { startDecision, type ReturnTo, type WidgetSession } from "./sessionRules";

export type { ReturnTo, WidgetSession };

// Lives outside React so switching pages never loses a draft.
let session: WidgetSession = null;
/** A widget asked for while another has unsaved changes, until the user answers. */
let pending: WidgetSession = null;
const listeners = new Set<() => void>();
const warn = (event: BeforeUnloadEvent) => event.preventDefault();
const emit = () => listeners.forEach((listener) => listener());

export function setWidgetSession(next: WidgetSession): void {
  session = next;
  if (next?.dirty) window.addEventListener("beforeunload", warn);
  else window.removeEventListener("beforeunload", warn);
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useWidgetSession = (): WidgetSession => useSyncExternalStore(subscribe, () => session);

/** The name to ask about, while there is a question open. */
export const useDiscardQuestion = (): string | null =>
  useSyncExternalStore(subscribe, () => (pending && session ? session.draft.name.trim() || "this widget" : null));

function start(next: NonNullable<WidgetSession>): void {
  const decision = startDecision(session, next);
  if (decision === "ask") {
    pending = next;
    emit();
    return;
  }
  if (decision === "open") setWidgetSession(next);
  navigate("widgets");
}

export function keepEditing(): void {
  if (!pending) return;
  pending = null;
  emit();
  navigate("widgets");
}

export function discardAndOpen(): void {
  const next = pending;
  if (!next) return;
  pending = null;
  setWidgetSession(next);
  navigate("widgets");
}

export function openWidget(widget: SavedWidget, mode: "view" | "edit" = "view"): void {
  start({ draft: widget, isNew: false, mode, dirty: false });
}

export function createWidget(type: WidgetType, taken: readonly string[], returnTo?: ReturnTo): void {
  start({ draft: newWidget(crypto.randomUUID(), type, taken), isNew: true, mode: "edit", dirty: false, returnTo });
}
