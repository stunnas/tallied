import { expect, test } from "bun:test";
import { pagesSite } from "./pages-site.ts";

test("takes an https html_url, adding the trailing slash, and nothing else", () => {
  expect(pagesSite({ html_url: "https://octo.github.io/stats" })?.href).toBe("https://octo.github.io/stats/");
  expect(pagesSite({ html_url: "https://stats.example.com/" })?.href).toBe("https://stats.example.com/");
  for (const body of [
    { html_url: "http://octo.github.io/stats/" },
    { html_url: 7 },
    {},
    null,
    "x",
    { html_url: "https://" },
  ])
    expect(pagesSite(body)).toBeUndefined();
});
