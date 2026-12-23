/** The scheme the built studio is served from, so it has a real origin and a CSP header. */
export const APP_SCHEME = "displayhub-app";
export const APP_ORIGIN = `${APP_SCHEME}://renderer`;

/**
 * Everything comes from the app itself; the page never touches the network (main does all
 * fetching). The Vite dev server adds only its own origin, its HMR socket and the inline
 * React refresh preamble.
 */
export function buildCsp(devOrigin?: string): string {
  const ws = devOrigin?.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    `script-src 'self'${devOrigin ? " 'unsafe-inline'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${ws ? `'self' ${ws}` : "'none'"}`,
    "media-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}
