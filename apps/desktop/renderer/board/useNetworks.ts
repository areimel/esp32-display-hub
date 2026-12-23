import { useCallback, useEffect, useState } from "react";
import { messageOf } from "@/app/hub";
import type { SavedNetworks } from "../../electron/setup/types.ts";
import { boardSetup } from "./client.ts";

/** The saved networks' names, and `reload` for after a change. */
export function useNetworks() {
  const [networks, setNetworks] = useState<SavedNetworks | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setNetworks(await boardSetup.networks());
      setError(null);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }, []);
  useEffect(() => void reload(), [reload]);
  return { networks, error, reload };
}
