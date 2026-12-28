import { useEffect, useRef, useState } from "react";
import { redrawMs, sceneParts, type Panel, type Scene } from "@display-hub/core";
import { useHub } from "@/app/hub";
import { useNow } from "@/app/useNow";
import { loadImages, loadRenderFonts, renderScene } from "@/render";
import { cn } from "@/lib/utils";
import { toBlackAndWhite } from "./mono";
import { describePanel } from "./panels";

const BEZEL = 8;

/** The first scene seen with these parts. Callers build scenes during render; only a change in the parts redraws. */
function useStableScene(scene: Scene | null): Scene | null {
  const [kept, setKept] = useState(scene);
  const before = sceneParts(kept);
  const parts = sceneParts(scene);
  if (before.length === parts.length && parts.every((part, i) => Object.is(part, before[i]))) return kept;
  setKept(scene);
  return scene;
}

interface Props {
  scene: Scene | null;
  /** The name of what is shown, for the accessible name: "Preview of <label>, 320×240". */
  label: string;
  panel: Panel;
  maxWidth?: number;
  maxHeight?: number;
  className?: string;
}

/**
 * A scene drawn at the panel's own pixels and scaled to fit: the width of its container, or less
 * when `maxWidth` / `maxHeight` (CSS px, bezel not included) say so. A null scene is a dark panel.
 */
export function ScenePreview({ scene: given, label, panel, className, maxWidth, maxHeight }: Props) {
  const { state } = useHub();
  const { settings } = state.library;
  const { data } = state;
  const scene = useStableScene(given);
  const now = useNow(redrawMs(scene, panel.mono));
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    const draw = async () => {
      const [images] = await Promise.all([scene ? loadImages(scene) : undefined, loadRenderFonts()]);
      const ctx = canvas.current?.getContext("2d", { willReadFrequently: panel.mono });
      if (!live || !ctx) return;
      ctx.clearRect(0, 0, panel.w, panel.h);
      if (!scene || !images) return;
      ctx.save();
      renderScene(ctx, { scene, panel, settings, data, now, images });
      ctx.restore();
      if (panel.mono) {
        const frame = ctx.getImageData(0, 0, panel.w, panel.h);
        toBlackAndWhite(frame.data);
        ctx.putImageData(frame, 0, 0);
      }
    };
    draw().catch((error: unknown) => console.error("Preview failed", error));
    return () => { live = false; };
  }, [scene, panel.w, panel.h, panel.round, panel.mono, settings, data, now]);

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
        aria-label={`${scene ? `Preview of ${label}` : "Blank display"}, ${describePanel(panel)}`}
        className={cn("block h-auto w-full", shape)}
      />
    </div>
  );
}
