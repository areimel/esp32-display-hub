import type { Device3DViewer } from "./types";

/**
 * Lets a page script reach a viewer before or after it has loaded. The
 * viewer loads lazily (when its element nears the viewport), so ask by element:
 * `viewerFor(host).then(v => v.setView("front"))`. Rejects if it fell back to 2D.
 * Each mount gets a fresh slot once the previous one has settled, so ask again
 * after a re-mount.
 */
interface Slot {
  promise: Promise<Device3DViewer>;
  settled: boolean;
  resolve(v: Device3DViewer): void;
  reject(e: unknown): void;
}
const slots = new WeakMap<HTMLElement, Slot>();

function slot(host: HTMLElement): Slot {
  let s = slots.get(host);
  if (!s) {
    let resolve!: Slot["resolve"], reject!: Slot["reject"];
    const promise = new Promise<Device3DViewer>((res, rej) => ((resolve = res), (reject = rej)));
    promise.catch(() => {});
    const made: Slot = { promise, settled: false, resolve: () => {}, reject: () => {} };
    made.resolve = (v) => ((made.settled = true), resolve(v));
    made.reject = (e) => ((made.settled = true), reject(e));
    s = made;
    slots.set(host, s);
  }
  return s;
}

/** Called when a mount starts: a settled slot is replaced, a pending one is kept for its waiters. */
export function beginMount(host: HTMLElement): void {
  if (slots.get(host)?.settled) slots.delete(host);
}

export const viewerFor = (host: HTMLElement): Promise<Device3DViewer> => slot(host).promise;
export const publishViewer = (host: HTMLElement, v: Device3DViewer) => slot(host).resolve(v);
export const failViewer = (host: HTMLElement, e: unknown) => slot(host).reject(e);
