import type { FetchText } from "@display-hub/core";

export const FETCH_LIMIT = 2 * 1024 * 1024;
export const FETCH_TIMEOUT_MS = 10_000;

/** Text over http or https only, with a size cap and a timeout: feeds are typed in by the user. */
export function createFetchText(fetcher: typeof fetch, { limit = FETCH_LIMIT, timeoutMs = FETCH_TIMEOUT_MS } = {}): FetchText {
  return async (url, init) => {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "http:" && protocol !== "https:") throw new Error("Only http and https addresses can be loaded.");
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    const response = await fetcher(url, { signal });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`${hostname} answered ${response.status}.`);
    }
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    const reader = response.body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error(`The answer from ${hostname} is too large.`);
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  };
}
