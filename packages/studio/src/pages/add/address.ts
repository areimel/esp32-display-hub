export const DEFAULT_PORT_TEXT = "7780";

/** A typed address as a pairing target, or what is wrong with it. */
export function parseTarget(host: string, port: string): { host: string; port: number } | { error: string } {
  let name = host.trim().replace(/^(ws|http)s?:\/\//, "").replace(/\/.*$/, "");
  let portText = port.trim();
  const inline = /^([^:]+):(\d+)$/.exec(name);
  if (inline) {
    name = inline[1]!;
    portText ||= inline[2]!;
  }
  if (!name || /\s/.test(name)) return { error: "Enter the display's address, such as 192.168.1.50." };
  const number = Number(portText || DEFAULT_PORT_TEXT);
  if (!Number.isInteger(number) || number < 1 || number > 65_535) return { error: "The port is a number from 1 to 65535." };
  return { host: name, port: number };
}
