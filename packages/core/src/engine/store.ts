import { librarySchema, type Library } from "../model/library.ts";
import type { Platform } from "../ports.ts";

const SAVE_DELAY_MS = 500;

/** For the log copy of a rejected document: no locations, and no megabytes of image data. */
const redact = (key: string, value: unknown): unknown => {
  if (key === "location" || key === "lat" || key === "lon") return "[redacted]";
  return typeof value === "string" && value.length > 200 ? `${value.slice(0, 40)}…[${value.length} chars]` : value;
};

/** The library in memory, saved a moment after each change, one write at a time. */
export class Store {
  private current: Library;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private readonly platform: Pick<Platform, "loadLibrary" | "saveLibrary" | "log">,
    private readonly defaults: Library,
  ) {
    this.current = structuredClone(defaults);
  }

  get library(): Library {
    return this.current;
  }

  /** A missing or unusable document leaves the defaults, which are not written until something changes. */
  async load(): Promise<void> {
    let raw: unknown;
    try {
      raw = await this.platform.loadLibrary();
    } catch {
      this.platform.log("The library could not be read; starting from the defaults");
      return;
    }
    if (raw === null || raw === undefined) return;
    const parsed = librarySchema.safeParse(raw);
    if (parsed.success) this.current = parsed.data;
    else this.platform.log(`The saved library is invalid; starting from the defaults. Rejected document: ${JSON.stringify(raw, redact)}`);
  }

  /** Applies a pure edit. Returns whether anything changed. */
  update(edit: (library: Library) => Library): boolean {
    const next = edit(this.current);
    if (next === this.current) return false;
    this.current = next;
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), SAVE_DELAY_MS);
    return true;
  }

  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.writing = this.writing.then(async () => {
      if (!this.dirty) return;
      this.dirty = false;
      try {
        await this.platform.saveLibrary(this.current);
      } catch {
        this.dirty = true; // tried again with the next change or flush
        this.platform.log("The library could not be saved");
      }
    });
    return this.writing;
  }
}
