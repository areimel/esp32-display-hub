import { randomInt } from "node:crypto";

export const PAIR_SECONDS = 60;
const PAIR_TRIES = 3;

export type CodeResult = "ok" | "code" | "expired";

/** The one pairing attempt a display can run at a time. `Link` is whoever asked for it. */
export class Pairing<Link> {
  private attempt: { link: Link; code: string; tries: number; timer: NodeJS.Timeout } | null = null;

  constructor(
    private readonly options: { code?: string; expiryMs?: number },
    private readonly onChange: () => void,
    private readonly onExpire: (link: Link) => void,
  ) {}

  get code(): string | null {
    return this.attempt?.code ?? null;
  }

  get link(): Link | null {
    return this.attempt?.link ?? null;
  }

  /** A new request replaces the old one, which its link sees as expired. */
  start(link: Link): void {
    const previous = this.link;
    if (previous !== null && previous !== link) this.onExpire(previous);
    this.clear();
    const code = this.options.code ?? String(randomInt(1_000_000)).padStart(6, "0");
    const timer = setTimeout(() => {
      this.cancel();
      this.onExpire(link);
    }, this.options.expiryMs ?? PAIR_SECONDS * 1000);
    this.attempt = { link, code, tries: PAIR_TRIES, timer };
    this.onChange();
  }

  check(link: Link, code: string): CodeResult {
    const attempt = this.attempt;
    if (!attempt || attempt.link !== link) return "expired";
    if (attempt.code === code) {
      this.cancel();
      return "ok";
    }
    if (--attempt.tries <= 0) this.cancel();
    return "code";
  }

  /** Ends the attempt, optionally only if `link` owns it. */
  cancel(link?: Link): void {
    if (!this.attempt || (link !== undefined && this.attempt.link !== link)) return;
    this.clear();
    this.onChange();
  }

  private clear(): void {
    if (this.attempt) clearTimeout(this.attempt.timer);
    this.attempt = null;
  }
}
