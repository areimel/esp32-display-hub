/** The watch keeps its own colours in both themes. `faint` is an unlit segment; e-ink has none. */
export interface Colors {
  glass: string; line: string; bevel: string; lcd: string; faint: string | null;
  ink: string; land: string; zone: string; print: string; label: string; brand: string;
}

// Sampled from photos of the watch; the ink is darkened so digits stay strong on small panels.
const colour: Colors = {
  glass: "#0e1014", line: "#8d9298", bevel: "#94989c", lcd: "#d6d2ce", faint: "#aeaaa8",
  ink: "#1b1f30", land: "#5b93b3", zone: "#1b1f30", print: "#f4f5f6", label: "#bfc3c8", brand: "#e0b93a",
};
// E-ink: black glass, white LCD, black segments.
const mono: Colors = {
  glass: "#000", line: "#fff", bevel: "#fff", lcd: "#fff", faint: null,
  ink: "#000", land: "#000", zone: "#000", print: "#fff", label: "#fff", brand: "#fff",
};

export const colorsFor = (isMono: boolean): Colors => (isMono ? mono : colour);
