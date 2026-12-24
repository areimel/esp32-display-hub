import type { ReactNode } from "react";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Switch } from "@/ui/switch";

export const Problem = ({ children }: { children: ReactNode }) =>
  children ? <p role="alert" className="text-sm text-destructive">{children}</p> : null;

export const Hint = ({ id, children }: { id?: string; children: ReactNode }) =>
  <p id={id} className="text-sm text-muted-foreground">{children}</p>;

/** A labelled list to pick one thing from. */
export function Picker({ id, label, value, onChange, children }:
  { id: string; label: string; value: string; onChange(value: string): void; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-md border border-input bg-popover px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {children}
      </select>
    </div>
  );
}

/** An on or off choice with a line under it saying what it means. */
export function Option({ id, label, hint, checked, onChange }:
  { id: string; label: string; hint?: ReactNode; checked: boolean; onChange(checked: boolean): void }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={hint ? `${id}-hint` : undefined} />
        <Label htmlFor={id}>{label}</Label>
      </div>
      {hint && <Hint id={`${id}-hint`}>{hint}</Hint>}
    </div>
  );
}

/** A network's name and password, typed in. Limits are checked again in main. */
export function NetworkFields({ id, ssid, password, onSsid, onPassword }:
  { id: string; ssid: string; password: string; onSsid(value: string): void; onPassword(value: string): void }) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-ssid`}>Network name</Label>
        <Input id={`${id}-ssid`} value={ssid} onChange={(e) => onSsid(e.target.value)} required maxLength={32} autoComplete="off" spellCheck={false} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-password`}>Password</Label>
        <Input id={`${id}-password`} type="password" value={password} onChange={(e) => onPassword(e.target.value)} maxLength={64} autoComplete="off" />
      </div>
    </>
  );
}

export const PlainTextWarning = () => (
  <p className="text-sm text-destructive">
    This computer has no system keyring, so a saved password is stored as plain text.
  </p>
);
