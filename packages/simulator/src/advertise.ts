import { Bonjour } from "bonjour-service";
import { SERVICE_TYPE } from "@display-hub/core";

/** Announces one display over mDNS. Returns a stop that says goodbye first. */
export function advertise(display: { id: string; model: string; port: number }): () => Promise<void> {
  const bonjour = new Bonjour(undefined, (error: unknown) => console.error("mDNS:", error));
  bonjour.publish({ name: `${display.model} ${display.id}`, type: SERVICE_TYPE, port: display.port, txt: { id: display.id } });
  return () =>
    new Promise((resolve) => {
      bonjour.unpublishAll(() => bonjour.destroy(() => resolve()));
    });
}
