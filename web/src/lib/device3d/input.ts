import type { Pose } from "./pose";

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Our own pointer and keyboard handling (no OrbitControls): drag turns the
 * pose within limits and it springs back on release; the arrow keys turn it
 * while the element is focused. Vertical page scroll is left to the browser
 * on touch (`touch-action: pan-y`), so touch turns it sideways only.
 * Returns a teardown function.
 */
export function bindInput(el: HTMLElement, pose: Pose, wake: () => void): () => void {
  let last: { x: number; y: number } | null = null;
  const down = new Set<string>();
  const sync = () => {
    let yaw = 0, pitch = 0;
    for (const k of down) {
      yaw += ARROWS[k][0];
      pitch += ARROWS[k][1];
    }
    pose.hold(Math.sign(yaw), Math.sign(pitch));
    wake();
  };

  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    last = { x: e.clientX, y: e.clientY };
    pose.dragging = true;
    el.setPointerCapture(e.pointerId);
    el.dataset.dragging = "";
  };
  const onMove = (e: PointerEvent) => {
    if (!last) return;
    pose.drag(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
    wake();
  };
  const onUp = () => {
    last = null;
    pose.dragging = false;
    delete el.dataset.dragging;
    wake();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!(e.key in ARROWS)) return;
    e.preventDefault();
    down.add(e.key);
    sync();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (down.delete(e.key)) sync();
  };
  const onBlur = () => {
    down.clear();
    sync();
  };

  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  el.addEventListener("keydown", onKeyDown);
  el.addEventListener("keyup", onKeyUp);
  el.addEventListener("blur", onBlur);
  return () => {
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", onUp);
    el.removeEventListener("pointercancel", onUp);
    el.removeEventListener("keydown", onKeyDown);
    el.removeEventListener("keyup", onKeyUp);
    el.removeEventListener("blur", onBlur);
  };
}
