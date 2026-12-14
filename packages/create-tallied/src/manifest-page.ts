// The page that runs GitHub's App manifest flow from this computer: a server on 127.0.0.1 at a port the system picks,
// so only this computer can reach it. Its start page posts the manifest to GitHub (the flow needs a browser form, not
// an API call); GitHub then sends the browser back to its callback with a one-time code and the state it was given,
// and the code is taken only with that state. Nothing else is served, and the server stops once the code arrives or
// the time runs out.

import { createServer, type ServerResponse } from "node:http";
import type { ManifestPage } from "./run-app.ts";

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
        let body = "";
        const server = createServer((req, res) => {
          const url = new URL(req.url ?? "/", "http://127.0.0.1");
          if (req.method !== "GET") return send(res, 405, "");
          if (url.pathname === "/") return send(res, 200, body);
          if (url.pathname === "/callback") {
            const given = url.searchParams.get("code");
            if (url.searchParams.get("state") !== state || given === null || !/^[\w-]{1,100}$/.test(given))
              return send(res, 400, "");
            send(res, 200, DONE_PAGE);
            resolveCode(given);
            return;
          }
          send(res, 404, "");
        });
        const timer = setTimeout(() => rejectCode(new Error("timed out")), waitMs);
        const close = () => {
          clearTimeout(timer);
          server.close();
          server.closeAllConnections();
        };
        // Callers await the code; one that never does still mustn't leave an unhandled rejection.
        code.catch(() => {});
        server.on("error", rejectStart);
        server.listen(0, "127.0.0.1", () => {
          const address = server.address();
          if (address === null || typeof address === "string") return rejectStart(new Error("no port"));
          const base = `http://127.0.0.1:${address.port}`;
          body = startPage(manifest(`${base}/callback`), state);
          resolveStart({ url: `${base}/`, code, close });
        });
      });
    },
  };
}
