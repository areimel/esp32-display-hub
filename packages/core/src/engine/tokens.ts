import type { Platform } from "../ports.ts";

/** The pairing tokens, kept apart from the library. Writes happen one at a time. */
export class TokenStore {
  private tokens: Record<string, string> = {};
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly platform: Pick<Platform, "loadTokens" | "saveTokens" | "log">) {}

  async load(): Promise<void> {
    try {
      this.tokens = { ...(await this.platform.loadTokens()) };
    } catch {
      this.platform.log("The saved pairing keys could not be read");
    }
  }

  get(id: string): string | undefined {
    return this.tokens[id];
  }

  set(id: string, token: string): Promise<void> {
    this.tokens = { ...this.tokens, [id]: token };
    return this.save();
  }

  delete(id: string): Promise<void> {
    if (!(id in this.tokens)) return this.writing;
    const { [id]: _, ...rest } = this.tokens;
    this.tokens = rest;
    return this.save();
  }

  flush(): Promise<void> {
    return this.writing;
  }

  private save(): Promise<void> {
    this.writing = this.writing.then(async () => {
      try {
        await this.platform.saveTokens(this.tokens);
      } catch {
        this.platform.log("The pairing keys could not be saved");
      }
    });
    return this.writing;
  }
}
