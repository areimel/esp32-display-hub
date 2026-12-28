/** The parts of a terminal that asking for a secret uses. */
export interface Keys {
  setRawMode(raw: boolean): unknown;
  setEncoding(encoding: "utf8"): unknown;
  on(event: "data", listener: (chunk: string) => void): unknown;
  off(event: "data", listener: (chunk: string) => void): unknown;
  resume(): unknown;
  pause(): unknown;
}

const ENTER = new Set(["\r", "\n", "\u0004"]);
const ERASE = new Set(["\u007f", "\b"]);
const CTRL_C = "\u0003";
const CTRL_U = "\u0015";

/**
 * Reads one line without showing it. Raw mode turns off both the echo and the Ctrl-C signal, so
 * Ctrl-C is handled here, and the terminal is put back however this ends.
 */
export function askHidden(question: string, keys: Keys, terminal: { write(text: string): unknown }): Promise<string> {
  return new Promise((resolve, reject) => {
    let typed: string[] = [];
    const finish = (done: () => void): void => {
      keys.off("data", read);
      keys.setRawMode(false);
      keys.pause();
      terminal.write("\n");
      done();
    };
    const read = (chunk: string): void => {
      if (chunk.startsWith("\u001b")) return; // arrows and other keys that type nothing
      for (const key of chunk) {
        if (key === CTRL_C) return finish(() => reject(new Error("Cancelled.")));
        if (ENTER.has(key)) return finish(() => resolve(typed.join("")));
        if (ERASE.has(key)) typed.pop();
        else if (key === CTRL_U) typed = [];
        else if (key >= " ") typed.push(key);
      }
    };
    terminal.write(question);
    keys.setRawMode(true);
    keys.setEncoding("utf8");
    keys.on("data", read);
    keys.resume();
  });
}
