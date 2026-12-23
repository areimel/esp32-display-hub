// The validated shape of a model.yaml. Types only.
import type { Vec3 } from "./components.ts";

export type Axis = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";
export type Range = [number, number];
export type Facing = "front" | "back";
export type Pick = "largest" | "all" | { near: Partial<Record<"x" | "y" | "z", number>> };

export interface Source {
  name: string;
  /** Exactly one of url and path is set. path is relative to the model's folder. */
  url?: string;
  path?: string;
  sha256: string;
  licence: string;
  author: string;
  page: string;
  offset: Vec3;
  /** Degrees about X, then Y, then Z, applied before offset. */
  rotate: Vec3;
}
export interface Part { name: string; material: string; pick: Pick; file?: string }
export interface Disc { name: string; material: string; center: Vec3; radius: number; facing: Facing; uv: boolean; segments: number }
export interface Rect {
  name: string; material: string; center: Vec3; width: number; height: number;
  radius: number; facing: Facing; uv: boolean; segments: number;
}
export interface ModelConfig {
  name: string;
  sources: Source[];
  units: number;
  orient: { front: Axis; up: Axis };
  keep: Partial<Record<"x" | "y" | "z", Range>>;
  parts: Part[];
  discs: Disc[];
  rects: Rect[];
  smooth: number;
  simplify?: { ratio: number; error: number };
  maxKiB?: number;
  /** Quantize and meshopt-compress the GLB. True by default. */
  compress: boolean;
  screen: { pixels: [number, number]; round: boolean; mono: boolean };
}
