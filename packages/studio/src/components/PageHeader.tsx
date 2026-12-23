import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Page title, an optional line under it, and the page's actions on the right. */
export function PageHeader({ title, description, actions, className }:
  { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b pb-4", className)}>
      <div className="min-w-0">
        <h1 className="font-display text-3xl leading-none font-semibold">{title}</h1>
        {description && <p className="mt-1.5 max-w-prose text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
