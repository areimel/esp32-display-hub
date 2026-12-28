import { useEffect, useRef } from "react";
import { redrawMs, type Panel, type Screen } from "@display-hub/core";
import { useHub } from "@/app/hub";
import { useNow } from "@/app/useNow";
import { loadImages, loadRenderFonts, renderScreen } from "@/render";
import { cn } from "@/lib/utils";
import { toBlackAndWhite } from "./mono";
import { describePanel } from "./panels";

const BEZEL = 8;

/**
 * A screen drawn at the panel's own pixels and scaled to fit: the width of its container, or less
 * when `maxWidth` / `maxHeight` (CSS px, bezel not included) say so. A null screen is a dark panel.
 */
export function ScreenPreview({ screen, panel, className, maxWidth, maxHeight }:
  { screen: Screen | null; panel: Panel; className?: string; maxWidth?: number; maxHeight?: number }) {
  const { state } = useHub();
  const { settings } = state.library;
  const { data } = state;
  const now = useNow(redrawMs(screen, panel.mono));
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    const draw = async () => {
      const [images] = await Promise.all([screen ? loadImages(screen) : undefined, loadRenderFonts()]);
      const ctx = canvas.current?.getContext("2d", { willReadFrequently: panel.mono });
      if (!live || !ctx) return;
      ctx.clearRect(0, 0, panel.w, panel.h);
      if (!screen || !images) return;
      ctx.save();
      renderScreen(ctx, { screen, panel, settings, data, now, images });
      ctx.restore();
      if (panel.mono) {
        const frame = ctx.getImageData(0, 0, panel.w, panel.h);
        toBlackAndWhite(frame.data);
        ctx.putImageData(frame, 0, 0);
      }
    };
    draw().catch((error: unknown) => console.error("Preview failed", error));
    return () => { live = false; };
  }, [screen, panel.w, panel.h, panel.round, panel.mono, settings, data, now]);

  const limit = Math.min(maxWidth ?? Infinity, maxHeight ? (maxHeight * panel.w) / panel.h : Infinity);
  const shape = panel.round ? "rounded-full" : "rounded-[3px]";
  return (
    <div
      className={cn("mx-auto w-full shrink-0 border border-input bg-black shadow-[0_6px_18px_rgb(0_0_0/0.18)] dark:shadow-[0_6px_18px_rgb(0_0_0/0.45)]",
        panel.round ? "rounded-full" : "rounded-lg", className)}
      style={{ padding: BEZEL, maxWidth: Number.isFinite(limit) ? limit + BEZEL * 2 + 2 : undefined }}
    >
      <canvas
        ref={canvas}
        width={panel.w}
        height={panel.h}
        role="img"
        aria-label={`${screen ? `Preview of ${screen.name}` : "Blank display"}, ${describePanel(panel)}`}
        className={cn("block h-auto w-full", shape)}
      />
    </div>
  );
}
