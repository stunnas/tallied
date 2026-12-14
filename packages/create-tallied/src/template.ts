// The template every new repo gets: the four files the template's guide has a site copy (template/README.md → Step 1),
// built into the command when it's bundled (Bun inlines each text import), so nothing is fetched at setup time and a
// release's command carries the template pinned to that release's Action. The repo's README is written here, pointing
// to the guide, rather than copied: the guide is for setting up by hand.

import dependabot from "../../../template/.github/dependabot.yml" with { type: "text" };
import freshness from "../../../template/.github/workflows/freshness.yml" with { type: "text" };
import daily from "../../../template/.github/workflows/tallied.yml" with { type: "text" };
import config from "../../../template/tallied.yml" with { type: "text" };

export interface TemplateFile {
  readonly path: string;
  readonly text: string;
}

/** The config file's path, the one file the command changes (its time zone). */
export const CONFIG_PATH = "tallied.yml";

/** The template's files, workflows first so the config's first commit doesn't run anything half set up. */
export const TEMPLATE: readonly TemplateFile[] = [
  { path: ".github/workflows/tallied.yml", text: daily },
  { path: ".github/workflows/freshness.yml", text: freshness },
  { path: ".github/dependabot.yml", text: dependabot },
  { path: CONFIG_PATH, text: config },
];

/** The repo's README: what it is, where its site is, and where the guide is. */
export function readmeFor(owner: string, site: string): TemplateFile {
  return {
    path: "README.md",
    text: [
      `# ${owner}'s Tallied stats`,
      "",
      `Made with [Tallied](https://github.com/stunnas/tallied). Each day \`.github/workflows/tallied.yml\` reads this account's`,
      `activity and publishes it to ${site}, and \`.github/workflows/freshness.yml\` fails if that stops. Settings live in`,
      "[`tallied.yml`](tallied.yml); [Tallied's setup guide](https://github.com/stunnas/tallied/blob/main/template/README.md)",
      "explains approving changes, adding sources and keeping it safe.",
      "",
    ].join("\n"),
  };
}

const TIMEZONE_LINE = /^# timezone: .*$/m;

/** The config with its time zone set; UTC leaves the template's commented example, since UTC is the default. */
export function configFor(text: string, timezone: string): string {
  if (timezone === "UTC") return text;
  if (!TIMEZONE_LINE.test(text)) throw new Error("The template's tallied.yml has no `# timezone:` line to set.");
  return text.replace(TIMEZONE_LINE, `timezone: ${timezone}`);
}
