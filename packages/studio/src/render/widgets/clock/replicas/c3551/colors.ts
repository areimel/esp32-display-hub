/** The watch keeps its own colours in both themes. */
export interface Colors { glass: string; lcd: string; segment: string; ink: string; print: string }

// Sampled from a photo of the watch; the segments are darkened so digits stay strong on small panels.
const colour: Colors = { glass: "#161c26", lcd: "#d6d6c6", segment: "#3a5663", ink: "#15191d", print: "#cdd2d6" };
// E-ink: dark glass, white LCD, black segments.
const mono: Colors = { glass: "#000", lcd: "#fff", segment: "#000", ink: "#000", print: "#fff" };

export const colorsFor = (isMono: boolean): Colors => (isMono ? mono : colour);
