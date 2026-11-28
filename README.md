# Tallied

Your work, tallied. Tallied is being built to turn a developer's activity into profile cards, a data file, embeddable
widgets and interactive pages, all from one data file. The goals: it runs as a GitHub Action in your own account, so
no server holds your token, and private work counts in every total while its names stay out of every output unless
you choose to show them.

**Status:** early development. Nothing is usable yet, and this README describes the workspace, not the product.

## Folder map

| Folder                    | Job                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `.claude/`                | Claude Code project settings (AI attribution turned off)                                             |
| `.github/`                | CI workflow and Dependabot config                                                                    |
| `packages/core/`          | Schemas for the data file and config, and the metrics computed from activity rows.                   |
| `packages/source-github/` | Reads activity from GitHub (GraphQL plus git) and turns it into the daily rows core expects.         |
| `packages/render-cards/`  | Renders profile cards to static SVG from the data file.                                              |
| `packages/dashboard/`     | The optional static dashboard: a visual editor for the config file.                                  |
| `packages/widgets/`       | Embeddable widgets, served in sandboxed iframes.                                                     |
| `packages/action/`        | The GitHub Action: collects activity, writes the data file and renders the outputs.                  |
| `template/`               | The files a user copies to set Tallied up                                                            |
| `tokens/`                 | The design tokens (`tallied.tokens.json`, W3C Design Tokens Format) and their contrast tests         |
| `tests/fixtures/`         | Test inputs that aren't tied to one package, such as the broken workflow CI's lint check must reject |

## Run it locally

Needs [Bun](https://bun.sh), at the version set by `BUN_VERSION` in `.github/workflows/ci.yml`.

| Command                                          | What it does                                                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `bun install --frozen-lockfile --ignore-scripts` | Installs the dev tools from the lockfile, with install scripts off                             |
| `bun run lint`                                   | Checks formatting and lint rules (Biome)                                                       |
| `bun run format`                                 | Fixes formatting and safe lint issues                                                          |
| `bun run typecheck`                              | Type-checks everything in strict mode                                                          |
| `bun run test`                                   | Runs the tests                                                                                 |
| `gitleaks git --redact`                          | Scans the history for secrets, with the gitleaks version CI pins in `.github/workflows/ci.yml` |

## Design tokens

`tokens/tallied.tokens.json` is the source for every output's colors, shadows, spacing, radius, type and motion: the
shared scales, the type styles, and twelve preset themes (Signal is the default), each in light and dark. The tests in
`tokens/` check, in every preset and mode, that text and muted text reach 4.5:1 on the page and the card, as do the
accent and the pill text on its soft fill, and that the playful accent and the first four chart series reach 3:1 on
the page and the card. Spacing and sizes are in px, the unit SVG cards use; web outputs will convert them to rem.

## Deploy

Nothing deploys from this repo yet. Releases will be tagged, and a user's own workflow pins the Action to a release's
commit.

## License

[Apache-2.0](LICENSE).
