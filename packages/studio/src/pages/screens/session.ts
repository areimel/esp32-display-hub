import { useSyncExternalStore } from "react";
import type { Screen } from "@display-hub/core";

/** The open editor. It lives outside React so switching pages never loses a draft. */
export interface EditSession { draft: Screen; isNew: boolean; dirty: boolean; cell: number; spare: Screen["cells"] }

let session: EditSession | null = null;
const listeners = new Set<() => void>();
const warn = (event: BeforeUnloadEvent) => event.preventDefault();

export function setSession(next: EditSession | null): void {
  session = next;
  if (next?.dirty) window.addEventListener("beforeunload", warn);
  else window.removeEventListener("beforeunload", warn);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useSession = (): EditSession | null => useSyncExternalStore(subscribe, () => session);
