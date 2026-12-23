// The classic English word-clock grid and phrase logic (firmware WordClock.h). Pure.
export const GRID = [
  "ITLISASAMPM", "ACQUARTERDC", "TWENTYFIVEX", "HALFSTENFTO", "PASTERUNINE",
  "ONESIXTHREE", "FOURFIVETWO", "EIGHTELEVEN", "SEVENTWELVE", "TENSEOCLOCK",
] as const;
export const COLS = 11;
export const ROWS = GRID.length;

export interface Word { text: string; row: number; col: number; hour: boolean }
const word = (text: string, row: number, col: number, hour = false): Word => ({ text, row, col, hour });

const IT = word("IT", 0, 0), IS = word("IS", 0, 3), A = word("A", 0, 5);
const QUARTER = word("QUARTER", 1, 2), TWENTY = word("TWENTY", 2, 0), FIVE = word("FIVE", 2, 6);
const HALF = word("HALF", 3, 0), TEN = word("TEN", 3, 5), TO = word("TO", 3, 9), PAST = word("PAST", 4, 0);
const OCLOCK = word("OCLOCK", 9, 5);
const HOURS = [
  word("TWELVE", 8, 5, true), word("ONE", 5, 0, true), word("TWO", 6, 8, true), word("THREE", 5, 6, true),
  word("FOUR", 6, 0, true), word("FIVE", 6, 4, true), word("SIX", 5, 3, true), word("SEVEN", 8, 0, true),
  word("EIGHT", 7, 0, true), word("NINE", 4, 7, true), word("TEN", 9, 0, true), word("ELEVEN", 7, 5, true),
];
// Indexed by the minute rounded to five: what comes before the hour.
const MINUTES: Word[][] = [
  [], [FIVE, PAST], [TEN, PAST], [A, QUARTER, PAST], [TWENTY, PAST], [TWENTY, FIVE, PAST], [HALF, PAST],
  [TWENTY, FIVE, TO], [TWENTY, TO], [A, QUARTER, TO], [TEN, TO], [FIVE, TO],
];

/** Lit words in reading order, rounded to the nearest 5 minutes; 35..55 read "TO" the next hour. */
export function litWords(h24: number, minute: number): Word[] {
  const five = Math.floor((Math.max(0, minute) + 2) / 5); // 0..12
  const hour = HOURS[((h24 + (five >= 7 ? 1 : 0)) % 12 + 12) % 12]!;
  const step = five % 12;
  return [IT, IS, ...MINUTES[step]!, hour, ...(step === 0 ? [OCLOCK] : [])];
}

export const phrase = (h24: number, minute: number): string => litWords(h24, minute).map((w) => w.text).join(" ");

/** The word covering a letter, if it is lit. */
export const wordAt = (lit: Word[], row: number, col: number): Word | undefined =>
  lit.find((w) => w.row === row && col >= w.col && col < w.col + w.text.length);
