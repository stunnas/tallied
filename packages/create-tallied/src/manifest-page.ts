// The page that runs GitHub's App manifest flow from this computer: a server on 127.0.0.1 at a port the system picks,
// so only this computer can reach it, and it answers only requests addressed to that exact host and port, so a web page
// that points its own domain at 127.0.0.1 (DNS rebinding) can't read it. Its start page posts the manifest to GitHub (the
// flow needs a browser form, not an API call); GitHub then sends the browser back to its callback with a one-time code
// and the state it was given, and the code is taken only with that state, once. Nothing else is served. The browser that
// brought the code waits for the answer until the caller closes the page, which sends it on to the new App's install
// page (only an address of that shape) or says to go back to the terminal, so the flow stays in one tab; the wait is
// cut short after HOLD_MS. The server stops once that answer is sent, the browser gives up waiting, or the time runs
// out (closing twice is harmless). The pages' look comes from Tallied's tokens (page-style.ts).
// The code it takes still has to come back as this person's App with the permissions asked for (app-manifest.ts).

import { createServer, type ServerResponse } from "node:http";
import { CODE_SHAPE, type ManifestPage } from "./app-manifest.ts";
import { pageStyle } from "./page-style.ts" with { type: "macro" };

/** How long to wait for the person to confirm the App in their browser. */
export const WAIT_MS = 15 * 60_000;

/** The longest the browser waits on the callback for the install page's address. */
export const HOLD_MS = 60_000;

/** The only addresses the callback sends the browser on to: a GitHub App's install page. */
export const INSTALL_PAGE = /^https:\/\/github\.com\/apps\/[a-z0-9-]{1,100}\/installations\/new$/;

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

/** The pages' look, from the token file at build time. */
const STYLE = pageStyle();

function shell(title: string, content: string): string {
  return [
    "<!doctype html>",
    `<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>${STYLE}</head>`,
    `<body><main>${content}</main></body></html>`,
  ].join("\n");
}

/** The start page: a form that posts the manifest to GitHub, sent by a button (and at once, where scripts run). */
export function startPage(manifest: Record<string, unknown>, state: string): string {
  const action = `${GITHUB_NEW_APP}?state=${encodeURIComponent(state)}`;
  return shell(
    "Tallied: create your GitHub App",
    [
      `<form id="f" method="post" action="${escapeHtml(action)}">`,
      `<input type="hidden" name="manifest" value="${escapeHtml(JSON.stringify(manifest))}">`,
      "<h1>Tallied</h1>",
      "<p>Taking you to GitHub to create your App.</p>",
      '<button type="submit">Continue to GitHub</button>',
      "</form>",
      '<script>document.getElementById("f").submit()</script>',
    ].join("\n"),
  );
}

const DONE_PAGE = shell(
  "Tallied: back to your terminal",
  "<h1>Done here</h1><p>Go back to your terminal to carry on. You can close this tab.</p>",
);

/** For a callback that came again (a reload, a link already used) or without its state. */
const USED_PAGE = shell(
  "Tallied: link can't be used",
  "<h1>This link can't be used</h1><p>It was used already, or isn't one this setup gave. Go back to your terminal: it says what happens next.</p>",
);

const HEADERS = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

function send(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...HEADERS });
  res.end(body);
}

export function manifestPage(waitMs = WAIT_MS, holdMs = HOLD_MS): ManifestPage {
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
        let taken = false;
        let held: ServerResponse | undefined;
        let holdTimer: ReturnType<typeof setTimeout> | undefined;
        const server = createServer((req, res) => {
          if (req.headers.host !== host) return send(res, 400, "");
          if (req.method !== "GET") return send(res, 405, "");
          const url = new URL(req.url ?? "/", `http://${host}`);
          if (url.pathname === "/") return send(res, 200, body);
          if (url.pathname !== "/callback") return send(res, 404, "");
          const given = url.searchParams.get("code");
          if (taken || url.searchParams.get("state") !== state || given === null || !CODE_SHAPE.test(given))
            return send(res, 400, USED_PAGE);
          taken = true;
          clearTimeout(timer);
          held = res;
          // A browser that gives up on the wait (its tab closed or reloaded) leaves nothing to answer: the server stops
          // as soon as the page is closed, or now if it already was.
          res.once("close", () => {
            if (held !== res) return;
            held = undefined;
            if (closed) stop();
          });
          holdTimer = setTimeout(() => close(), holdMs);
          resolveCode(given);
        });
        const timer = setTimeout(() => {
          rejectCode(new Error("timed out"));
          close();
        }, waitMs);
        function stop() {
          server.close();
          server.closeAllConnections();
        }
        function close(next?: string) {
          if (closed) return;
          closed = true;
          clearTimeout(timer);
          clearTimeout(holdTimer);
          const res = held;
          held = undefined;
          if (res === undefined || res.writableEnded || res.destroyed) return stop();
          res.on("finish", stop);
          res.on("close", stop);
          if (next !== undefined && INSTALL_PAGE.test(next)) {
            res.writeHead(303, { location: next, ...HEADERS });
            res.end();
          } else send(res, 200, DONE_PAGE);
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
          resolveStart({ url: `http://${host}/`, code, close: (next?: string) => close(next) });
        });
      });
    },
  };
}
