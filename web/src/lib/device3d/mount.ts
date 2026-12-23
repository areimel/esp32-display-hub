import { beginMount, failViewer, publishViewer } from "./registry";
import type { Device3DViewer, ViewerConfig } from "./types";

const warned = { done: false };
const mounted = new WeakMap<HTMLElement, Device3DViewer>();

const hostOf = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-device3d-host]")!;

function readConfig(root: HTMLElement): ViewerConfig {
  const d = root.dataset;
  return {
    device: d.device!,
    screenUrl: d.screen || undefined,
    glb: d.glb!,
    view: d.view as ViewerConfig["view"],
    label: d.label!,
  };
}

/** Disposes the viewer in `root`, if any, and puts the 2D fallback back. */
export function unmountDevice(root: HTMLElement): void {
  mounted.get(root)?.dispose();
  mounted.delete(root);
  root.dataset.state = "loading";
}

/**
 * Starts one viewer in a `[data-device3d]` root from its data attributes: loads
 * the scene module and on success fades the 2D fallback out. Mounting again
 * (after changing data-device, data-glb, data-screen ...) replaces the viewer.
 * Any failure keeps the fallback, logs one console warning for the page and
 * rejects.
 */
export async function mountDevice(root: HTMLElement): Promise<Device3DViewer> {
  const host = hostOf(root);
  unmountDevice(root);
  beginMount(host);
  try {
    const { createViewer } = await import("./viewer");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const viewer = await createViewer(host, readConfig(root), reduced);
    mounted.set(root, viewer);
    root.dataset.state = "ready";
    publishViewer(host, viewer);
    addEventListener("pagehide", () => viewer.dispose(), { once: true });
    return viewer;
  } catch (error) {
    root.dataset.state = "fallback";
    failViewer(host, error);
    if (!warned.done) {
      warned.done = true;
      console.warn("3D device unavailable, showing the 2D device instead:", error);
    }
    throw error;
  }
}

/** Finds every `[data-device3d]` on the page and mounts each when it nears the viewport. */
export function mountDevices(): void {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        mountDevice(entry.target as HTMLElement).catch(() => {});
      }
    },
    { rootMargin: "300px" },
  );
  for (const root of document.querySelectorAll<HTMLElement>("[data-device3d]")) observer.observe(root);
}
