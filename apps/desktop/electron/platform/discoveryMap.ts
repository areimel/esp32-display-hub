import type { FoundService } from "@display-hub/core";

/** The parts of a bonjour-service record used here. */
export interface ServiceRecord {
  fqdn: string;
  port: number;
  host?: string;
  addresses?: string[];
  referer?: { address?: string };
  txt?: Record<string, unknown>;
}

const isIpv4 = (address: string): boolean => /^\d{1,3}(\.\d{1,3}){3}$/.test(address);
// A link-local IPv6 address needs a zone to be dialled, which a WebSocket URL cannot carry.
const isLinkLocal = (address: string): boolean => /^fe80:/i.test(address) || address.startsWith("169.254.");

export function addressOf(record: ServiceRecord): string | null {
  const all = [...(record.addresses ?? []), record.referer?.address ?? ""].filter(Boolean);
  const usable = all.filter((a) => !isLinkLocal(a));
  return usable.find(isIpv4) ?? usable[0] ?? record.host ?? null;
}

export function toFound(record: ServiceRecord): FoundService | null {
  const id = record.txt?.["id"];
  const host = addressOf(record);
  if (typeof id !== "string" || !id || !host || !record.port) return null;
  return { id: id.toLowerCase(), host, port: record.port };
}

/** Rounds of silence before a display is dropped: one may miss a query or two. */
const MISSED_ROUNDS = 3;

/** Keeps the current list from up and down events, and reports it only when it changes. */
export function createRegistry(onChange: (services: FoundService[]) => void) {
  const records = new Map<string, FoundService>();
  const heard = new Map<string, number>(); // the round each one last answered in
  let round = 0;
  let last = "[]";
  const publish = (): void => {
    const list = [...new Map([...records.values()].map((s) => [s.id, s])).values()].sort((a, b) => a.id.localeCompare(b.id));
    const next = JSON.stringify(list);
    if (next === last) return;
    last = next;
    onChange(list);
  };
  return {
    up(record: ServiceRecord): void {
      const found = toFound(record);
      if (found) {
        records.set(record.fqdn, found);
        heard.set(record.fqdn, round);
      }
      publish();
    },
    down(record: ServiceRecord): void {
      records.delete(record.fqdn);
      publish();
    },
    /** Call before asking the network again: forgets displays that went quiet without a goodbye. */
    nextRound(): void {
      round++;
      for (const name of [...records.keys()]) if (round - (heard.get(name) ?? 0) > MISSED_ROUNDS) records.delete(name);
      publish();
    },
  };
}
