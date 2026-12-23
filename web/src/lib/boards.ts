import type { Board } from "./project";

export interface Family {
  title: string;
  /** Shown under the heading, e.g. how to tell similar boards apart. */
  note?: string;
  ids: string[];
}

export interface BoardGroup {
  title: string;
  note?: string;
  boards: Board[];
}

/**
 * Sort packaged boards into families, in family order. Empty families are
 * dropped, and boards no family names go last, so a new board always shows up.
 */
export function groupBoards(boards: Board[], families: Family[]): BoardGroup[] {
  const groups: BoardGroup[] = families.map(({ title, note, ids }) => ({
    title,
    note,
    boards: ids.flatMap((id) => boards.filter((b) => b.id === id)),
  }));
  const named = new Set(families.flatMap((f) => f.ids));
  groups.push({ title: "Other boards", boards: boards.filter((b) => !named.has(b.id)) });
  return groups.filter((g) => g.boards.length > 0);
}
