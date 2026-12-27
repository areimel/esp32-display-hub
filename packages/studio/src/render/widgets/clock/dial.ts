export interface Dial { cx: number; cy: number; r: number }

/** Point `len` from the centre, `turn` of a full circle clockwise from 12. */
export const polar = (d: Pick<Dial, "cx" | "cy">, turn: number, len: number): [number, number] => [
  d.cx + Math.sin(turn * Math.PI * 2) * len,
  d.cy - Math.cos(turn * Math.PI * 2) * len,
];
