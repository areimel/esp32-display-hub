import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Says what is missing and offers the way to add it. */
export function EmptyState({ icon, title, children, action, className }:
  { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center", className)}>
      {icon && <div aria-hidden className="text-muted-foreground [&_svg]:size-8">{icon}</div>}
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {children && <div className="max-w-prose text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
