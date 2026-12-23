import { app, protocol, session } from "electron";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { APP_ORIGIN, APP_SCHEME, buildCsp } from "./csp.ts";

/** Must run before the app is ready. */
export function registerScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json",
};

function serve(root: string): void {
  const csp = buildCsp();
  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    const file = resolve(root, `.${decodeURIComponent(url.pathname)}`);
    if (request.method !== "GET" || !request.url.startsWith(`${APP_ORIGIN}/`) || !file.startsWith(root + sep)) {
      return new Response(null, { status: 404 });
    }
    try {
      const headers: Record<string, string> = { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "X-Content-Type-Options": "nosniff" };
      if (extname(file) === ".html") headers["Content-Security-Policy"] = csp;
      return new Response(new Uint8Array(await readFile(file)), { headers });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

/** Serves the pages, and closes every door a page does not need: navigation, new windows, webviews. */
export function secure(devUrl: string | undefined): { origin: string } {
  const origin = devUrl ? new URL(devUrl).origin : APP_ORIGIN;
  if (devUrl) {
    const csp = buildCsp(origin);
    session.defaultSession.webRequest.onHeadersReceived({ urls: [`${origin}/*`] }, (details, callback) => {
      callback(details.resourceType === "mainFrame" ? { responseHeaders: { ...details.responseHeaders, "Content-Security-Policy": [csp] } } : {});
    });
  } else {
    serve(join(__dirname, "../dist-renderer"));
  }
  app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", (event) => event.preventDefault());
    contents.on("will-attach-webview", (event) => event.preventDefault());
  });
  return { origin };
}
