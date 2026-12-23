/** What the Improv SDK reports, in words a person can act on. */
export function improvMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/UNABLE_TO_CONNECT/.test(text)) return "The display could not join that network. Check the name and password, and that it is a 2.4 GHz network.";
  if (/TIMEOUT/.test(text)) return "The display did not answer in time. Try again.";
  if (/not detected|Error fetching current state/i.test(text)) return "No display answered on that port. Check the cable and the port, press RESET on the board, and try again.";
  if (/open|Port is not/i.test(text)) return "The port could not be opened. Close serial monitors and flashing tools that may be using it.";
  return `WiFi setup failed: ${text}`;
}
