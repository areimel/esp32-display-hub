// Small validators shared by the model.yaml readers. Every error starts with the key path.
import type { Vec3 } from "./components.ts";

export type Obj = Record<string, unknown>;

export function obj(v: unknown, path: string, allowed: string[]): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${path}: expected a mapping`);
  for (const k of Object.keys(v)) if (!allowed.includes(k)) throw new Error(`${path}.${k}: unknown key`);
  return v as Obj;
}
export function need<T>(o: Obj, key: string, path: string, f: (v: unknown, p: string) => T): T {
  if (!(key in o)) throw new Error(`${path}.${key}: missing`);
  return f(o[key], `${path}.${key}`);
}
export function opt<T>(o: Obj, key: string, path: string, f: (v: unknown, p: string) => T, fallback: T): T {
  return key in o ? f(o[key], `${path}.${key}`) : fallback;
}
export const num = (v: unknown, p: string): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${p}: expected a number`);
  return v;
};
export const pos = (v: unknown, p: string): number => {
  if (num(v, p) <= 0) throw new Error(`${p}: must be greater than 0`);
  return v as number;
};
export const posInt = (v: unknown, p: string): number => {
  if (!Number.isInteger(v) || (v as number) <= 0) throw new Error(`${p}: expected a positive integer`);
  return v as number;
};
export const str = (v: unknown, p: string): string => {
  if (typeof v !== "string" || v === "") throw new Error(`${p}: expected a non-empty string`);
  return v;
};
export const bool = (v: unknown, p: string): boolean => {
  if (typeof v !== "boolean") throw new Error(`${p}: expected true or false`);
  return v;
};
export const vec3 = (v: unknown, p: string): Vec3 => {
  if (!Array.isArray(v) || v.length !== 3) throw new Error(`${p}: expected [x, y, z]`);
  return v.map((n, i) => num(n, `${p}[${i}]`)) as Vec3;
};
/** An integer from lo to hi. */
export const intIn = (lo: number, hi: number) => (v: unknown, p: string): number => {
  if (!Number.isInteger(v) || (v as number) < lo || (v as number) > hi) throw new Error(`${p}: expected an integer from ${lo} to ${hi}`);
  return v as number;
};
export function list<T>(v: unknown, p: string, f: (item: unknown, q: string) => T, nonEmpty = false): T[] {
  if (!Array.isArray(v) || (nonEmpty && v.length === 0)) throw new Error(`${p}: expected a ${nonEmpty ? "non-empty " : ""}list`);
  return v.map((item, i) => f(item, `${p}[${i}]`));
}
