/** The watch keeps its own colours in both themes. */
export interface Colors {
  glass: string; print: string; plate: string; ring: string;
  lcd: string; ink: string;
  /** A segment that is off, and the land of the map. */
  unlit: string; land: string; grid: string;
}

// The LCD, ink and land are sampled from a photo of the watch.
const colour: Colors = {
  glass: "#171a1f", print: "#e6e8e2", plate: "#24282e", ring: "#0a0c0e",
  lcd: "#a4aa98", ink: "#1c2429", unlit: "#889080", land: "#68716c", grid: "#6f776c",
};
// E-ink: black glass, white LCD, black segments.
const mono: Colors = {
  glass: "#000", print: "#fff", plate: "#000", ring: "#000",
  lcd: "#fff", ink: "#000", unlit: "#fff", land: "#000", grid: "#000",
};

export const colorsFor = (isMono: boolean): Colors => (isMono ? mono : colour);
