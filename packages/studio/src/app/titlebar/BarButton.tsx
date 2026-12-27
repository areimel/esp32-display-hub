import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

/**
 * An icon button of the title bar. The tooltip is the browser's own: ui/tooltip reopens when a closing
 * menu hands focus back to its trigger.
 */
export function BarButton({ label, className, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      className={cn("text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-foreground motion-reduce:transition-none", className)}
      {...props}
    />
  );
}
