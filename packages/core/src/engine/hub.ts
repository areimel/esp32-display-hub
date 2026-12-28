import type { HubApi, HubState, PairFinish, PairStart } from "../api.ts";
import { searchPlaces } from "../data/places.ts";
import { DataSources } from "../data/sources.ts";
import type { Place } from "../data/types.ts";
import type { Device, Library, Playlist, Settings } from "../model/library.ts";
import type { SavedWidget } from "../model/widget.ts";
import type { Platform } from "../ports.ts";
import type { DeviceHello } from "../protocol/messages.ts";
import { DeviceRunner, type RunnerHost } from "./deviceRunner.ts";
import * as edits from "./edits.ts";
import { Finder } from "./finder.ts";
import { Pairing } from "./pairing.ts";
import { Store } from "./store.ts";
import { TokenStore } from "./tokens.ts";
import { withTimeout } from "./util.ts";

const SEARCH_MS = 15_000;

/** The engine: owns the library, the data and a runner per paired display. */
export class Hub implements HubApi {
  private readonly store: Store;
  private readonly tokens: TokenStore;
  private readonly sources: DataSources;
  private readonly finder: Finder;
  private readonly pairing: Pairing;
  private readonly runners = new Map<string, DeviceRunner>();
  private readonly listeners = new Set<(state: HubState) => void>();
  private readonly ready: Promise<void>;
  private markReady!: () => void;
  private running = false;
  private emitting = false;

  constructor(private readonly platform: Platform, options: { defaults: Library }) {
    this.store = new Store(platform, options.defaults);
    this.tokens = new TokenStore(platform);
    this.sources = new DataSources({ fetchText: platform.fetchText, now: () => platform.now(), onChange: () => this.refreshRunners() });
    this.finder = new Finder(
      platform,
      (id) => this.store.library.devices.some((d) => d.id === id),
      (moved) => {
        for (const id of moved) this.runners.get(id)?.poke();
        this.emit();
      },
    );
    this.pairing = new Pairing(platform);
    this.ready = new Promise((resolve) => (this.markReady = resolve));
  }

  /** Call once. Other calls wait for it. */
  async start(): Promise<void> {
    await Promise.all([this.store.load(), this.tokens.load()]);
    this.running = true;
    this.finder.start();
    this.libraryChanged();
    this.markReady();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.pairing.cancel();
    this.finder.stop();
    for (const runner of this.runners.values()) runner.stop();
    this.runners.clear();
    this.sources.stop();
    await Promise.all([this.store.flush(), this.tokens.flush()]);
  }

  async getState(): Promise<HubState> {
    await this.ready;
    return this.snapshot();
  }

  subscribe(listener: (state: HubState) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  saveWidget(widget: SavedWidget): Promise<void> {
    return this.apply((library) => edits.saveWidget(library, widget));
  }

  deleteWidget(id: string): Promise<void> {
    return this.apply((library) => edits.deleteWidget(library, id));
  }

  savePlaylist(playlist: Playlist): Promise<void> {
    return this.apply((library) => edits.savePlaylist(library, playlist));
  }

  deletePlaylist(id: string): Promise<void> {
    return this.apply((library) => edits.deletePlaylist(library, id));
  }

  saveSettings(settings: Settings): Promise<void> {
    return this.apply((library) => edits.saveSettings(library, settings));
  }

  async updateDevice(id: string, patch: edits.DevicePatch): Promise<void> {
    await this.apply((library) => edits.updateDevice(library, id, patch));
    this.runners.get(id)?.poke();
  }

  async startPairing(target: { host: string; port: number }): Promise<PairStart> {
    await this.ready;
    return this.pairing.start(target);
  }

  async finishPairing(code: string): Promise<PairFinish> {
    await this.ready;
    const result = await this.pairing.submit(code);
    if (!result.ok) return result;
    const { hello, token, host, port } = result;
    await this.tokens.set(hello.id, token);
    const device = this.paired(hello, host, port);
    this.runners.get(device.id)?.stop();
    this.runners.delete(device.id);
    await this.apply((library) => edits.addDevice(library, device));
    this.finder.forget(device.id);
    this.emit();
    return { ok: true, device };
  }

  async cancelPairing(): Promise<void> {
    this.pairing.cancel();
  }

  async removeDevice(id: string): Promise<void> {
    await this.ready;
    this.runners.get(id)?.unpair();
    this.runners.delete(id);
    await this.tokens.delete(id);
    await this.apply((library) => edits.removeDevice(library, id));
    this.finder.forget(id);
  }

  async identifyDevice(id: string): Promise<void> {
    (await this.runner(id)).identify();
  }

  async stepDevice(id: string, by: 1 | -1): Promise<void> {
    (await this.runner(id)).step(by);
  }

  searchPlaces(query: string): Promise<Place[]> {
    const fetchText = (url: string) => {
      const abort = new AbortController();
      const work = this.platform.fetchText(url, { signal: abort.signal });
      const timer = setTimeout(() => abort.abort(), SEARCH_MS);
      return withTimeout(work, SEARCH_MS, "timed out").finally(() => clearTimeout(timer));
    };
    return searchPlaces(fetchText, query);
  }

  async refreshData(): Promise<void> {
    await this.ready;
    await this.sources.refresh();
  }

  private async runner(id: string): Promise<DeviceRunner> {
    await this.ready;
    const runner = this.runners.get(id);
    if (!runner) throw new Error("That display is not paired");
    return runner;
  }

  /** A display paired again keeps what the user chose for it. */
  private paired({ id, model, w, h, round, mono }: DeviceHello, host: string, port: number): Device {
    const library = this.store.library;
    const found = { id, model, host, port, panel: { w, h, round, mono } };
    const old = library.devices.find((d) => d.id === id);
    if (old) return { ...old, ...found };
    const first = library.playlists[0];
    return { ...found, name: edits.uniqueName(library, model), brightness: 128, show: first ? { kind: "playlist", id: first.id } : null };
  }

  private async apply(edit: (library: Library) => Library): Promise<void> {
    await this.ready;
    if (this.store.update(edit)) this.libraryChanged();
  }

  private libraryChanged(): void {
    if (!this.running) return;
    const { devices, settings, widgets } = this.store.library;
    this.sources.configure({ settings, widgets: widgets.map((w) => w.widget) });
    for (const [id, runner] of this.runners) {
      if (devices.some((d) => d.id === id)) continue;
      runner.stop();
      this.runners.delete(id);
    }
    for (const { id } of devices) {
      if (this.runners.has(id)) continue;
      const runner = new DeviceRunner(id, this.host);
      this.runners.set(id, runner);
      runner.start();
    }
    this.refreshRunners();
  }

  private refreshRunners(): void {
    for (const runner of this.runners.values()) runner.sync();
    this.emit();
  }

  private readonly host: RunnerHost = ((hub: Hub): RunnerHost => ({
    get platform() {
      return hub.platform;
    },
    library: () => hub.store.library,
    data: () => hub.sources.data,
    token: (id) => hub.tokens.get(id),
    found: (id) => hub.finder.service(id),
    changed: () => hub.emit(),
    seen: (id, at, { w, h, round, mono, model }) => {
      const old = hub.store.library.devices.find((d) => d.id === id);
      if (!old) return;
      const panel = { w, h, round, mono };
      const same = old.host === at.host && old.port === at.port && old.model === model && JSON.stringify(old.panel) === JSON.stringify(panel);
      if (same) return;
      hub.store.update((library) => edits.addDevice(library, { ...old, ...at, model, panel }));
      hub.emit();
    },
  }))(this);

  private snapshot(): HubState {
    return {
      library: this.store.library,
      found: this.finder.found,
      status: Object.fromEntries([...this.runners].map(([id, runner]) => [id, runner.status])),
      data: this.sources.data,
    };
  }

  /** One snapshot per burst of changes. */
  private emit(): void {
    if (this.emitting || !this.running) return;
    this.emitting = true;
    queueMicrotask(() => {
      this.emitting = false;
      if (!this.running) return;
      const state = this.snapshot();
      for (const listener of this.listeners) listener(state);
    });
  }
}
