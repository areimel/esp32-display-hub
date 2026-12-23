/** IANA zones this runtime knows, always including the one already chosen. */
export function timeZones(chosen: string | null): string[] {
  const zones = Intl.supportedValuesOf("timeZone");
  const extra = [chosen, "UTC"].filter((z): z is string => z !== null && !zones.includes(z));
  return [...new Set([...extra, ...zones])];
}

export const zoneLabel = (zone: string): string => zone.replaceAll("_", " ");
