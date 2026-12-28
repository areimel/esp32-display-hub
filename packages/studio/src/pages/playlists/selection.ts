/** The open playlist, page and cell, kept while another page is visited, so it can be come back to. */
export interface Selection { playlistId: string | null; pageId: string | null; cell: number }

let current: Selection = { playlistId: null, pageId: null, cell: 0 };

export const selection = (): Readonly<Selection> => current;
export function select(change: Partial<Selection>): void {
  current = { ...current, ...change };
}
