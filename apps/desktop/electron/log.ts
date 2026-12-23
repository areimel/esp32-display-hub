import { app } from "electron";
import { appendFileSync, mkdirSync, statSync, truncateSync } from "node:fs";
import { join } from "node:path";

const LIMIT = 512 * 1024;

/** Console and hub.log in the data folder, started again when it grows large. */
export function createLog(): (message: string) => void {
  const path = join(app.getPath("userData"), "hub.log");
  try {
    mkdirSync(app.getPath("userData"), { recursive: true });
    if (statSync(path).size > LIMIT) truncateSync(path);
  } catch { /* first run */ }
  return (message) => {
    console.log(`[hub] ${message}`);
    try { appendFileSync(path, `${new Date().toISOString()} ${message}\n`); } catch { /* the console has it */ }
  };
}
