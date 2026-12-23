import { Group, WebGLRenderer } from "three";
import { deviceFor } from "./devices";
import { camera as cameraLook, MAX_PIXEL_RATIO } from "./look";
import { bindInput } from "./input";
import { createMaterials } from "./materials";
import { assignMaterials, cloneModel, loadModel } from "./model";
import { Pose } from "./pose";
import { imageFeed, offFeed, type ScreenFeed } from "./screenFeed";
import { configureRenderer, createCamera, createStage } from "./stage";
import type { Device3DViewer, ViewerConfig } from "./types";

/**
 * Builds the viewer inside `host`: renderer, stage, device, screen and input.
 * The screen is `config.screenUrl` as a still image, or a dark off panel.
 * Rejects on any failure (no WebGL, a missing file); the caller shows the 2D
 * device instead. Resolves after the first frame has been drawn.
 */
export async function createViewer(
  host: HTMLElement,
  config: ViewerConfig,
  reduced: boolean,
): Promise<Device3DViewer> {
  const device = typeof config.device === "string" ? deviceFor(config.device) : config.device;
  const { pixels, scale } = device.screen;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  const cleanup: Array<() => void> = [() => (renderer.dispose(), renderer.forceContextLoss())];
  try {
    configureRenderer(renderer);
    const canvas = renderer.domElement;
    canvas.className = "device3d-canvas";
    host.append(canvas);
    cleanup.push(() => canvas.remove());

    const [source, first] = await Promise.all([
      loadModel(config.glb),
      config.screenUrl ? imageFeed(config.screenUrl, pixels, scale) : offFeed(pixels, scale),
    ]);
    let feed: ScreenFeed = first;
    cleanup.push(() => feed.dispose?.());
    const materials = createMaterials(device, feed.canvas);
    cleanup.push(() => materials.dispose());
    const stage = createStage(renderer, device.shadow);
    cleanup.push(() => stage.dispose());

    const model = cloneModel(source);
    const meshes = assignMaterials(model, materials);
    // The glass is see-through: draw it after the screen it covers.
    for (const slot of device.glassSlots ?? []) {
      const glass = meshes.get(slot);
      if (glass) glass.renderOrder = 2;
    }
    const pivot = new Group();
    pivot.rotation.order = "YXZ";
    pivot.add(model);
    stage.scene.add(pivot);
    cleanup.push(() => meshes.forEach((m) => m.geometry.dispose()));

    const camera = createCamera();
    const pose = new Pose({ reduced, view: config.view, views: device.views });
    let view = config.view;
    const listeners = new Set<(c: HTMLCanvasElement) => void>();

    let visible = true;
    let raf = 0;
    let previous = 0;
    let disposed = false;
    let forced = false;

    const render = (now: number) => {
      raf = 0;
      forced = false;
      if (disposed) return;
      const dt = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
      previous = now;
      if (feed.frame(now)) {
        materials.touchScreen();
        listeners.forEach((l) => l(feed.canvas));
      }
      pose.update(dt);
      pivot.rotation.set(pose.pitch, pose.yaw, 0);
      camera.position.z = pose.distance;
      renderer.render(stage.scene, camera);
      schedule();
    };
    // Motion: draw every frame while visible. Reduced motion: only while something moves.
    const schedule = () => {
      if (disposed || raf || !visible || document.hidden) return;
      if (reduced && !pose.moving && !forced) {
        previous = 0;
        return;
      }
      raf = requestAnimationFrame(render);
    };
    const wake = () => {
      forced = true;
      schedule();
    };

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = cameraLook.fov;
      camera.updateProjectionMatrix();
      wake();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    cleanup.push(() => resizeObserver.disconnect());
    const visibility = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      wake();
    });
    visibility.observe(host);
    cleanup.push(() => visibility.disconnect());
    const onHidden = () => wake();
    document.addEventListener("visibilitychange", onHidden);
    cleanup.push(() => document.removeEventListener("visibilitychange", onHidden));
    cleanup.push(bindInput(host, pose, wake));
    cleanup.push(() => cancelAnimationFrame(raf));

    host.tabIndex = 0;
    host.setAttribute("role", "group");
    host.setAttribute("aria-label", config.label);
    resize();

    // First frame, drawn at once so the caller can fade to it.
    feed.frame(performance.now());
    materials.touchScreen();
    pose.update(0);
    pivot.rotation.set(pose.pitch, pose.yaw, 0);
    camera.position.z = pose.distance;
    renderer.render(stage.scene, camera);
    wake();

    return {
      get view() {
        return view;
      },
      get screenCanvas() {
        return feed.canvas;
      },
      setView(next) {
        if (!(next in device.views)) return;
        view = next;
        pose.setView(next);
        wake();
      },
      setIdle(on) {
        pose.idle = on;
        wake();
      },
      setScreen(next) {
        if (disposed || next === feed) return;
        feed.dispose?.();
        feed = next;
        materials.setScreen(next.canvas);
        feed.frame(performance.now());
        materials.touchScreen();
        listeners.forEach((l) => l(next.canvas));
        wake();
      },
      onScreen(callback) {
        listeners.add(callback);
        callback(feed.canvas);
        return () => listeners.delete(callback);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        listeners.clear();
        cleanup.reverse().forEach((fn) => fn());
        host.removeAttribute("tabindex");
        host.removeAttribute("role");
        host.removeAttribute("aria-label");
      },
    };
  } catch (error) {
    cleanup.reverse().forEach((fn) => fn());
    throw error;
  }
}
