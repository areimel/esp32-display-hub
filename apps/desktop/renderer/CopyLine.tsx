import { Button } from "@/ui/button";

/** A line to paste somewhere else, shown in full, with a button that copies it. */
export function CopyLine({ title, hint, text, onCopy }: { title: string; hint: string; text: string; onCopy(): void }) {
  return (
    <div role="group" aria-label={title} className="flex w-full max-w-md flex-col gap-1.5">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="flex items-start gap-2">
        <code className="min-w-0 flex-1 rounded-md border bg-popover px-3 py-2 text-sm break-words select-all">{text}</code>
        <Button variant="outline" aria-label={`Copy: ${title}`} onClick={onCopy}>Copy</Button>
      </div>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}
