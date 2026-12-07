import { describe, expect, test } from "bun:test";
import { lookFile, lookFileText } from "@tallied/core";
import { config } from "@tallied/core/test-data";
import { readLook } from "./studio-look.ts";

const text = (login: string) => lookFileText(lookFile(config(), login));
const page = (href: string) => new URL(href);

describe("readLook", () => {
  test("reads the look on its owner's github.io site, whatever the login's case", () => {
    expect(readLook(text("octo-cat"), page("https://octo-cat.github.io/stats/dashboard/"))).toMatchObject({ ok: true });
    expect(readLook(text("Octo-Cat"), page("https://octo-cat.github.io/stats/dashboard/"))).toMatchObject({ ok: true });
  });

  test("refuses a look naming another account than the github.io site's owner", () => {
    expect(readLook(text("someone-else"), page("https://octo-cat.github.io/stats/dashboard/"))).toEqual({
      ok: false,
      problem: "cards/look.json names another account than this site's.",
      hint: "The next run writes it again.",
    });
  });

  test("takes the look's login on a custom domain, where the owner is unknown", () => {
    expect(readLook(text("octo-cat"), page("https://stats.example.com/dashboard/"))).toMatchObject({ ok: true });
  });

  test("refuses a file core's reader refuses, without echoing it", () => {
    const read = readLook('{"schemaVersion":"0.9.0","login":"<script>"}', page("https://stats.example.com/dashboard/"));
    expect(read).toEqual({
      ok: false,
      problem: "cards/look.json couldn't be read.",
      hint: "The next run writes it again.",
    });
  });

  test("says to reload for a file from a newer Tallied", () => {
    const newer = text("octo-cat").replace(/"schemaVersion": "[^"]+"/, '"schemaVersion": "99.0.0"');
    expect(readLook(newer, page("https://octo-cat.github.io/stats/dashboard/"))).toMatchObject({
      ok: false,
      hint: "Reload the page: the run that wrote it published its dashboard too.",
    });
  });
});
