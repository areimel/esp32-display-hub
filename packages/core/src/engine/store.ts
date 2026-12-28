import { librarySchema, type Library } from "../model/library.ts";
import { migrateLibrary } from "../model/migrate.ts";
import type { Platform } from "../ports.ts";

const SAVE_DELAY_MS = 500;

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
    const parsed = librarySchema.safeParse(migrateLibrary(raw));
    if (parsed.success) this.current = parsed.data;
    else {
      // Where it is wrong, never what it says: the document holds the user's location. The platform keeps a copy of the file.
      const problems = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")} (${i.code})`).join(", ");
      this.platform.log(`The saved library is invalid; starting from the defaults. Problems: ${problems}`);
    }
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
