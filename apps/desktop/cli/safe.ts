/**
 * Names, ids and messages can come from any device on the network. Printed raw they could move the
 * cursor, recolour or reorder the text, or add lines that look like ours.
 */
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;

const code = (char: string, width: number): string => char.charCodeAt(0).toString(16).padStart(width, "0");

/** For a name or value inside our own text: nothing in it can act on the terminal or start a line. */
export const visible = (text: string): string =>
  text.replace(UNSAFE, (char) => (char.charCodeAt(0) < 256 ? `\\x${code(char, 2)}` : `\\u${code(char, 4)}`));

/** For a whole message, the last line of defence: only the line breaks stay. */
export const visibleLines = (text: string): string => text.split("\n").map(visible).join("\n");

/**
 * JSON.stringify escapes C0 but leaves DEL, C1 and the direction marks. These can only be inside
 * strings, so escaping them keeps the value the same. Its own line breaks stay.
 */
export const safeJson = (json: string): string =>
  json.replace(UNSAFE, (char) => (char === "\n" ? char : `\\u${code(char, 4)}`));
