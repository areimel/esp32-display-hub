import { LAYOUTS, layoutIds, type LayoutId, type Panel } from "@display-hub/core";
import { cellBoxes } from "@/render";
import { cn } from "@/lib/utils";

/** A small drawing of how a layout divides a panel of this shape. */
export function LayoutDiagram({ layout, panel, className }: { layout: LayoutId; panel: Panel; className?: string }) {
  const scale = 200 / Math.max(panel.w, panel.h);
  const shape: Panel = { ...panel, w: Math.round(panel.w * scale), h: Math.round(panel.h * scale) };
  return (
    <svg aria-hidden viewBox={`-6 -6 ${shape.w + 12} ${shape.h + 12}`} className={cn("h-8 w-11", className)}>
      {shape.round
        ? <circle cx={shape.w / 2} cy={shape.h / 2} r={shape.w / 2 + 3} fill="none" stroke="currentColor" strokeWidth={5} opacity={0.5} />
        : <rect x={-3} y={-3} width={shape.w + 6} height={shape.h + 6} rx={10} fill="none" stroke="currentColor" strokeWidth={5} opacity={0.5} />}
      {cellBoxes(layout, shape).map((b, i) => (
        <rect key={i} x={b.x + 5} y={b.y + 5} width={b.w - 10} height={b.h - 10} rx={4} fill="currentColor" opacity={i ? 0.6 : 1} />
      ))}
    </svg>
  );
}

/** One button per layout, drawn in the shape of the panel. */
export function LayoutPicker({ value, onChange, panel, label, className }:
  { value: LayoutId; onChange: (layout: LayoutId) => void; panel: Panel; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-1", className)}>
      {layoutIds.map((id) => (
        <button
          key={id}
          type="button"
          aria-label={LAYOUTS[id].label}
          aria-pressed={value === id}
          title={LAYOUTS[id].label}
          onClick={() => { if (id !== value) onChange(id); }}
          className={cn(
            "rounded-md border px-1.5 py-1 text-muted-foreground outline-none hover:border-ring/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60",
            value === id && "border-primary bg-primary/10 text-primary hover:text-primary",
          )}
        >
          <LayoutDiagram layout={id} panel={panel} />
        </button>
      ))}
    </div>
  );
}
