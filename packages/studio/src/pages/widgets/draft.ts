import { copyWidget, widgetProblems, type SavedWidget } from "@display-hub/core";

// What the editor checks and saves, apart from the drawing of it.

/** Problems by field. `taken` are the other widgets' names; keeping the saved name is always allowed. */
export function draftProblems(draft: SavedWidget, taken: readonly string[], savedName?: string): Record<string, string> {
  const problems = widgetProblems(draft);
  const name = draft.name.trim();
  if (name !== savedName && taken.includes(name)) problems.name ??= "Another widget has this name.";
  return problems;
}

/** The draft as a new widget: under its new name if it was given a free one, else "… copy". */
export function draftCopy(draft: SavedWidget, saved: SavedWidget, id: string, taken: readonly string[]): SavedWidget {
  const name = draft.name.trim();
  return name && !taken.includes(name) ? { ...draft, id, name } : copyWidget({ ...draft, name: saved.name }, id, taken);
}
