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

export function LayoutPicker({ value, panel, onPick, labelled }:
  { value?: LayoutId; panel: Panel; onPick: (layout: LayoutId) => void; labelled?: boolean }) {
  return (
    <div role="group" aria-label="Layout" className={cn(labelled ? "grid grid-cols-2 gap-2 sm:grid-cols-3" : "flex gap-1")}>
      {layoutIds.map((id) => (
        <button
          key={id}
          type="button"
          aria-label={labelled ? undefined : LAYOUTS[id].label}
          aria-pressed={value === undefined ? undefined : value === id}
          title={LAYOUTS[id].label}
          onClick={() => onPick(id)}
          className={cn(
            "flex flex-col items-center gap-2 rounded-md border text-muted-foreground outline-none hover:border-ring/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60",
            labelled ? "px-2 py-4 text-sm" : "px-1.5 py-1",
            value === id && "border-primary bg-primary/10 text-primary hover:text-primary",
          )}
        >
          <LayoutDiagram layout={id} panel={panel} className={labelled ? "h-14 w-20" : undefined} />
          {labelled && <span className="text-foreground">{LAYOUTS[id].label}</span>}
        </button>
      ))}
    </div>
  );
}
