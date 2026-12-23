import { SERVICE_TYPE, type FoundService } from "@display-hub/core";
import { Bonjour } from "bonjour-service";
import { createRegistry } from "./discoveryMap.ts";

const REQUERY_MS = 30_000;

/** Browses mDNS for displays. A network without multicast only means nothing is found. */
export function discover(onChange: (services: FoundService[]) => void, log: (message: string) => void): () => void {
  try {
    const bonjour = new Bonjour(undefined, (error: Error) => log(`mDNS: ${error.message}`));
    const registry = createRegistry(onChange);
    const browse = () => {
      const next = bonjour.find({ type: SERVICE_TYPE });
      next.on("up", (service) => registry.up(service));
      next.on("txt-update", (service) => registry.up(service));
      next.on("srv-update", (service) => registry.up(service));
      next.on("down", (service) => registry.down(service));
      return next;
    };
    let browser = browse();
    // A browser reports each display once and says nothing when only its address changes, so
    // every round starts a new one, which reports them all afresh.
    const timer = setInterval(() => {
      browser.stop();
      registry.nextRound();
      browser = browse();
    }, REQUERY_MS);
    return () => {
      clearInterval(timer);
      browser.stop();
      bonjour.destroy();
    };
  } catch (error) {
    log(`mDNS is not available: ${(error as Error).message}`);
    return () => undefined;
  }
}
