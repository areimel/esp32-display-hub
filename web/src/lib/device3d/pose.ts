import { motion, type CameraPreset, type ViewName } from "./look";

/** Frame-rate independent move of `value` toward `target`; halfLifeS is how long it takes to cover half. */
const approach = (value: number, target: number, halfLifeS: number, dt: number) =>
  halfLifeS <= 0 ? target : target + (value - target) * 0.5 ** (dt / halfLifeS);

const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const DEG = Math.PI / 180;

export interface PoseOptions {
  /** True: no entrance, no sway, and view changes are instant. */
  reduced: boolean;
  view: ViewName;
  /** The device's camera presets. */
  views: Record<ViewName, CameraPreset>;
}

/**
 * The device's yaw and pitch (radians) over time. Pure maths, no DOM: the
 * preset it is heading to, the entrance, the sway, the drag offset the
 * pointer or keys add and the spring that returns it. The viewer feeds it
 * input and reads the pose back.
 */
export class Pose {
  yaw = 0;
  pitch = 0;
  distance = 0;
  /** Drag offset from the preset, degrees. */
  private offYaw = 0;
  private offPitch = 0;
  private baseYaw = 0;
  private basePitch = 0;
  private held = { yaw: 0, pitch: 0 };
  dragging = false;
  idle = true;
  private swayAmount = 0;
  private clock = 0;
  private entranceMs: number;
  private view: ViewName;
  private reduced: boolean;
  private views: Record<ViewName, CameraPreset>;

  constructor({ reduced, view, views }: PoseOptions) {
    this.reduced = reduced;
    this.views = views;
    this.view = view;
    const v = this.views[view];
    this.baseYaw = reduced ? v.yaw : v.yaw + motion.entrance.fromYaw;
    this.basePitch = v.pitch;
    this.distance = v.distance;
    this.entranceMs = reduced ? 0 : motion.entrance.ms;
    this.update(0);
  }

  setView(view: ViewName): void {
    this.view = view;
    if (this.reduced) {
      const v = this.views[view];
      [this.baseYaw, this.basePitch, this.distance] = [v.yaw, v.pitch, v.distance];
    }
    this.update(0);
  }

  /** Drag by screen pixels. */
  drag(dxPx: number, dyPx: number): void {
    const d = motion.drag;
    this.offYaw = clamp(this.offYaw + dxPx * d.degPerPx, d.maxYaw);
    this.offPitch = clamp(this.offPitch + dyPx * d.degPerPx, d.maxPitch);
  }

  /** -1, 0 or 1 per axis while an arrow key is held. */
  hold(yaw: number, pitch: number): void {
    this.held = { yaw, pitch };
  }

  /** True while anything is still moving, so a still page can stop drawing. */
  get moving(): boolean {
    const v = this.views[this.view];
    const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
    return (
      this.dragging ||
      this.held.yaw !== 0 ||
      this.held.pitch !== 0 ||
      this.clock * 1000 < this.entranceMs ||
      !near(this.offYaw, 0) ||
      !near(this.offPitch, 0) ||
      !near(this.baseYaw, v.yaw) ||
      !near(this.basePitch, v.pitch) ||
      Math.abs(this.distance - v.distance) > 1e-5 ||
      (!this.reduced && (this.idle || this.swayAmount > 0.01))
    );
  }

  update(dtS: number): void {
    const v = this.views[this.view];
    const m = motion;
    this.clock += dtS;
    const h = m.halfLifeS;
    const d = m.drag;
    if (this.held.yaw || this.held.pitch) {
      this.offYaw = clamp(this.offYaw + this.held.yaw * d.keyDegPerS * dtS, d.maxYaw);
      this.offPitch = clamp(this.offPitch + this.held.pitch * d.keyDegPerS * dtS, d.maxPitch);
    } else if (!this.dragging) {
      this.offYaw = approach(this.offYaw, 0, h.release, dtS);
      this.offPitch = approach(this.offPitch, 0, h.release, dtS);
    }
    // The entrance is an eased turn from fromYaw to the preset; after it, base follows the preset.
    const t = this.entranceMs > 0 ? Math.min(1, (this.clock * 1000) / this.entranceMs) : 1;
    if (t < 1) {
      this.baseYaw = v.yaw + m.entrance.fromYaw * (1 - easeOutCubic(t));
    } else {
      this.baseYaw = approach(this.baseYaw, v.yaw, h.view, dtS);
    }
    this.basePitch = approach(this.basePitch, v.pitch, h.view, dtS);
    this.distance = approach(this.distance, v.distance, h.view, dtS);

    const swayOn = !this.reduced && this.idle && t >= 1 && !this.dragging;
    this.swayAmount = approach(this.swayAmount, swayOn ? 1 : 0, h.settle * 4, dtS);
    const w = (this.clock / m.sway.periodS) * Math.PI * 2;
    const swayYaw = Math.sin(w) * m.sway.yaw * this.swayAmount;
    const swayPitch = Math.sin(w * 0.7 + 1) * m.sway.pitch * this.swayAmount;
    this.yaw = (this.baseYaw + this.offYaw + swayYaw) * DEG;
    this.pitch = (this.basePitch + this.offPitch + swayPitch) * DEG;
  }
}
