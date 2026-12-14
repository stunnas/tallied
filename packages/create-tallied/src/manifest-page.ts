// The page that runs GitHub's App manifest flow from this computer: a server on 127.0.0.1 at a port the system picks,
// so only this computer can reach it, and it answers only requests addressed to that exact host and port, so a web page
// that points its own domain at 127.0.0.1 (DNS rebinding) can't read it. Its start page posts the manifest to GitHub (the
// flow needs a browser form, not an API call); GitHub then sends the browser back to its callback with a one-time code
// and the state it was given, and the code is taken only with that state. Nothing else is served. The server stops
// itself once the code is in or the time runs out, and its caller closes it too when done (closing twice is harmless).
// The code it takes still has to come back as this person's App with the permissions asked for (app-manifest.ts).

import { createServer, type ServerResponse } from "node:http";
import { CODE_SHAPE, type ManifestPage } from "./app-manifest.ts";

/** How long to wait for the person to confirm the App in their browser. */
export const WAIT_MS = 15 * 60_000;

export const GITHUB_NEW_APP = "https://github.com/settings/apps/new";

/** Escapes text for an HTML attribute or text node. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** The start page: a form that posts the manifest to GitHub, sent by a button (and at once, where scripts run). */
export function startPage(manifest: Record<string, unknown>, state: string): string {
  const action = `${GITHUB_NEW_APP}?state=${encodeURIComponent(state)}`;
  return [
    "<!doctype html>",
    '<html lang="en"><head><meta charset="utf-8"><title>Create your Tallied run App</title></head><body>',
    `<form id="f" method="post" action="${escapeHtml(action)}">`,
    `<input type="hidden" name="manifest" value="${escapeHtml(JSON.stringify(manifest))}">`,
    "<p>Tallied is about to ask GitHub to create your run App: read-only, installable only on your account.</p>",
    '<button type="submit">Continue to GitHub</button>',
    "</form>",
    '<script>document.getElementById("f").submit()</script>',
    "</body></html>",
  ].join("\n");
}

const DONE_PAGE =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Done</title></head><body><p>Done: go back to your terminal.</p></body></html>';

function send(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
  });
  res.end(body);
}

export function manifestPage(waitMs = WAIT_MS): ManifestPage {
  return {
    start(state, manifest) {
      return new Promise((resolveStart, rejectStart) => {
        let resolveCode: (code: string) => void = () => {};
        let rejectCode: (error: Error) => void = () => {};
        const code = new Promise<string>((resolve, reject) => {
          resolveCode = resolve;
          rejectCode = reject;
        });
        // Callers await the code; one that never does still mustn't leave an unhandled rejection.
        code.catch(() => {});
        let host = "";
        let body = "";
        let closed = false;
        const server = createServer((req, res) => {
          if (req.headers.host !== host) return send(res, 400, "");
          if (req.method !== "GET") return send(res, 405, "");
          const url = new URL(req.url ?? "/", `http://${host}`);
          if (url.pathname === "/") return send(res, 200, body);
          if (url.pathname !== "/callback") return send(res, 404, "");
          const given = url.searchParams.get("code");
          if (url.searchParams.get("state") !== state || given === null || !CODE_SHAPE.test(given))
            return send(res, 400, "");
          res.on("finish", close);
          send(res, 200, DONE_PAGE);
          resolveCode(given);
        });
        const timer = setTimeout(() => {
          rejectCode(new Error("timed out"));
          close();
        }, waitMs);
        function close() {
          if (closed) return;
          closed = true;
          clearTimeout(timer);
          server.close();
          server.closeAllConnections();
        }
        server.once("error", rejectStart);
        server.listen(0, "127.0.0.1", () => {
          const address = server.address();
          if (address === null || typeof address === "string") return rejectStart(new Error("no port"));
          host = `127.0.0.1:${address.port}`;
          body = startPage(manifest(`http://${host}/callback`), state);
          server.removeListener("error", rejectStart);
          server.on("error", (error) => {
            rejectCode(error);
            close();
          });
          resolveStart({ url: `http://${host}/`, code, close });
        });
      });
    },
  };
}
