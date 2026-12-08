// The dashboard's browser tests (e2e/*.e2e.ts), run with Playwright against the built page (run `bun run build`
// first) on a local copy of a Pages site (e2e/pages-server.ts). They drive the Chrome installed on the machine, as GitHub's
// Ubuntu runners have one, so nothing is downloaded. Unit tests stay with bun test; this runner only reads e2e/.

import { defineConfig } from "@playwright/test";

const PORT = 4174;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  // Two at a time: several installed-Chrome launches at once can stall on a laptop, and the suite takes seconds.
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: "chrome",
    headless: true,
    // Each test starts with the glow picked, rather than the default animated background, so a test about something
    // else doesn't draw WebGL (which CI's runners do slowly, without a graphics chip). The background tests clear it.
    storageState: {
      cookies: [],
      origins: [{ origin: `http://127.0.0.1:${PORT}`, localStorage: [{ name: "tallied.backdrop", value: "glow" }] }],
    },
  },
  webServer: {
    command: `bun e2e/pages-server.ts ${PORT}`,
    url: `http://127.0.0.1:${PORT}/full/dashboard/`,
    reuseExistingServer: !process.env.CI,
  },
});
