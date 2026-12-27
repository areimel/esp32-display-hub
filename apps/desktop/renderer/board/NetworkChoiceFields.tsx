// The WiFi choice on the install and WiFi forms: a saved network, one typed in, or (on install) leaving WiFi alone.
import type { NetworkChoice, SavedNetworks } from "../../electron/setup/types.ts";
import { NetworkFields, Option, Picker, PlainTextWarning } from "./fields.tsx";

/** What the person has done on the network part of a form. The password lives here and nowhere else. */
export interface NetworkForm {
  /** null until the person picks: then the first saved network, or "Another network" when there are none. */
  mode: "saved" | "other" | "none" | null;
  saved: string | null;
  ssid: string;
  password: string;
  remember: boolean;
}

export const newNetworkForm = (): NetworkForm => ({ mode: null, saved: null, ssid: "", password: "", remember: true });

/** The same form with the password gone, for after it has been sent. */
export const forgetPassword = (form: NetworkForm): NetworkForm => ({ ...form, password: "" });

/** The mode and saved network in effect: the person's choice, else the first saved network by name. */
function resolve(form: NetworkForm, names: string[]): { mode: "saved" | "other" | "none"; saved: string | null } {
  const first = names[0] ?? null;
  const mode = form.mode ?? (first !== null ? "saved" : "other");
  const saved = form.saved !== null && names.includes(form.saved) ? form.saved : first;
  return { mode, saved };
}

/**
 * What the form says, or null while it is incomplete. `{ network: null }` means leave WiFi as it is.
 * Limits are checked again in main.
 */
export function networkOf(form: NetworkForm, names: string[]): { network: NetworkChoice | null } | null {
  const { mode, saved } = resolve(form, names);
  if (mode === "none") return { network: null };
  if (mode === "saved") return saved === null ? null : { network: { saved } };
  if (!form.ssid) return null;
  return { network: { ssid: form.ssid, password: form.password, remember: form.remember } };
}

/** The network part of a form: a picker when there are choices, and the name and password when typing one in. */
export function NetworkChoiceFields({ id, networks, allowNone = false, form, onChange }: {
  id: string;
  networks: SavedNetworks | null;
  /** On the install form only: leave the board's WiFi as it is. */
  allowNone?: boolean;
  form: NetworkForm;
  onChange(form: NetworkForm): void;
}) {
  const names = networks?.names ?? [];
  const { mode, saved } = resolve(form, names);
  const value = mode === "saved" ? `saved:${saved ?? ""}` : mode;
  // Typing pins the form to "another network", so a list that loads later does not hide what was typed.
  const typed = (change: Partial<NetworkForm>) => onChange({ ...form, mode: "other", ...change });
  return (
    <>
      {(names.length > 0 || allowNone) && (
        <Picker id={`${id}-network`} label="Network" value={value} onChange={(next) => onChange({
          ...form,
          mode: next.startsWith("saved:") ? "saved" : next === "none" ? "none" : "other",
          saved: next.startsWith("saved:") ? next.slice("saved:".length) : form.saved,
        })}>
          <option value="other">Another network</option>
          {names.map((name) => <option key={name} value={`saved:${name}`}>{name}</option>)}
          {allowNone && <option value="none">Leave WiFi as it is</option>}
        </Picker>
      )}
      {mode === "other" && (
        <>
          <NetworkFields id={id} ssid={form.ssid} password={form.password}
            onSsid={(ssid) => typed({ ssid })} onPassword={(password) => typed({ password })} />
          <Option id={`${id}-remember`} label="Remember this network" checked={form.remember} onChange={(remember) => typed({ remember })} />
          {networks && !networks.encrypted && <PlainTextWarning />}
        </>
      )}
    </>
  );
}
