import type { FoundDevice } from "../api.ts";
import type { FoundService, Platform } from "../ports.ts";
import type { DeviceLink } from "../protocol/link.ts";
import { openLink } from "./util.ts";

const REPROBE_MS = 30_000;

interface Probe {
  address: string;
  /** Set once the display has said hello. */
  device?: FoundDevice;
  retry?: ReturnType<typeof setTimeout>;
}

/**
 * Keeps the list of displays on the network and, for the unpaired ones, learns their panel
 * from a brief connection. One probe per display and address; failures wait before the next.
 */
export class Finder {
  private services = new Map<string, FoundService>();
  private readonly probes = new Map<string, Probe>();
  private stopDiscovery: (() => void) | null = null;

  constructor(
    private readonly platform: Pick<Platform, "discover" | "connect">,
    private readonly isPaired: (id: string) => boolean,
    /** `moved`: ids that just appeared or changed address. */
    private readonly changed: (moved: string[]) => void,
  ) {}

  start(): void {
    this.stopDiscovery = this.platform.discover((list) => this.update(list));
  }

  stop(): void {
    this.stopDiscovery?.();
    this.stopDiscovery = null;
    this.services.clear();
    for (const id of [...this.probes.keys()]) this.drop(id);
  }

  service(id: string): FoundService | undefined {
    return this.services.get(id);
  }

  get found(): FoundDevice[] {
    return [...this.probes].flatMap(([id, probe]) => (probe.device && !this.isPaired(id) ? [{ ...probe.device }] : []));
  }

  /** Ask this display again, e.g. after it was paired or removed. */
  forget(id: string): void {
    this.drop(id);
    const service = this.services.get(id);
    if (service && !this.isPaired(id)) void this.probe(service);
  }

  private drop(id: string): void {
    clearTimeout(this.probes.get(id)?.retry);
    this.probes.delete(id);
  }

  private update(list: FoundService[]): void {
    const next = new Map(list.map((s) => [s.id, s]));
    const moved = list
      .filter((s) => {
        const old = this.services.get(s.id);
        return old?.host !== s.host || old.port !== s.port;
      })
      .map((s) => s.id);
    this.services = next;
    for (const id of [...this.probes.keys()]) if (!next.has(id)) this.drop(id);
    for (const service of next.values()) {
      const known = this.probes.get(service.id)?.address === `${service.host}:${service.port}`;
      if (!known && !this.isPaired(service.id)) void this.probe(service);
    }
    this.changed(moved);
  }

  /** Like forget(), but the display stays listed while it is asked. */
  private async refresh(id: string): Promise<void> {
    const service = this.services.get(id);
    if (service && !this.isPaired(id)) await this.probe(service, this.probes.get(id)?.device);
  }

  private async probe({ id, host, port }: FoundService, known?: FoundDevice): Promise<void> {
    this.drop(id);
    const probe: Probe = { address: `${host}:${port}`, device: known };
    this.probes.set(id, probe);
    let link: DeviceLink | null = null;
    try {
      link = await openLink(this.platform, host, port);
      const hello = await link.waitHello();
      if (hello.id !== id) throw new Error("wrong display");
      if (this.probes.get(id) !== probe) return;
      const { model, w, h, round, mono, paired } = hello;
      probe.device = { id, name: model || id, model, host, port, panel: { w, h, round, mono }, paired };
      // Its TXT record does not say when it is reset, so ask again until it can be paired.
      if (paired) probe.retry = setTimeout(() => void this.refresh(id), REPROBE_MS);
      this.changed([]);
    } catch {
      if (this.probes.get(id) !== probe) return;
      probe.retry = setTimeout(() => this.forget(id), REPROBE_MS);
    } finally {
      link?.close();
    }
  }
}
