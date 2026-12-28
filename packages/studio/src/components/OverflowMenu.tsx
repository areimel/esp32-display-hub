import { Ellipsis, type LucideIcon } from "lucide-react";
import { Button } from "@/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/dropdown-menu";

export interface OverflowItem {
  label: string;
  icon?: LucideIcon;
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/** The "..." button and its menu. `label` names the button, such as "More for Desk". */
export function OverflowMenu({ label, items }: { label: string; items: readonly OverflowItem[] }) {
  return (
    // Not modal: a modal menu that opens a dialog can leave the page unclickable.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label}><Ellipsis aria-hidden /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map(({ label: text, icon: Icon, destructive, disabled, onSelect }) => (
          <DropdownMenuItem key={text} variant={destructive ? "destructive" : "default"} disabled={disabled} onSelect={onSelect}>
            {Icon && <Icon aria-hidden />}
            {text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
