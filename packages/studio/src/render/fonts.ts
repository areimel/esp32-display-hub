import { DISPLAY_FONT, TEXT_FONT } from "./painter.ts";

/** Canvas does not wait for web fonts, so load them before the first frame. A no-op outside a page. */
export async function loadRenderFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all(
    [DISPLAY_FONT, TEXT_FONT].flatMap((family) => [500, 600, 700].map((weight) => document.fonts.load(`${weight} 32px "${family}"`))),
  );
}
