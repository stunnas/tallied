# Tallied

Your work, tallied. Tallied turns a developer's activity into profile cards, a data file, embeddable widgets and
interactive pages, all built from one data file. It runs as a GitHub Action in your own account, so no server holds
your token. Private work counts in every total, but its names stay out of every output unless you choose to show
them.

**Status:** early development. Nothing is usable yet, and this README describes the workspace, not the product.

## Folder map

| Folder                    | Job                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `.claude/`                | Claude Code project settings (AI attribution turned off)                                             |
| `.github/`                | CI workflow and Dependabot config                                                                    |
| `packages/core/`          | Schemas for the data file and config, and the metrics computed from activity                         |
| `packages/source-github/` | Reads activity from GitHub and turns it into the daily rows `core` expects                           |
| `packages/render-cards/`  | Renders profile cards to static SVG                                                                  |
| `packages/dashboard/`     | The optional static dashboard, a visual editor for the config file                                   |
| `packages/widgets/`       | Embeddable widgets, served in sandboxed iframes                                                      |
| `packages/action/`        | The GitHub Action that collects activity and writes the outputs                                      |
| `template/`               | The files a user copies to set Tallied up                                                            |
| `tokens/`                 | The design tokens (`tallied.tokens.json`, W3C Design Tokens Format) and their contrast tests         |
| `tests/fixtures/`         | Test inputs that aren't tied to one package, such as the broken workflow CI's lint check must reject |

## Run it locally

Needs [Bun](https://bun.sh) 1.4.3, the version CI uses.

| Command                                          | What it does                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| `bun install --frozen-lockfile --ignore-scripts` | Installs the dev tools from the lockfile, with install scripts off |
| `bun run lint`                                   | Checks formatting and lint rules (Biome)                           |
| `bun run format`                                 | Fixes formatting and safe lint issues                              |
| `bun run typecheck`                              | Type-checks everything in strict mode                              |
| `bun test`                                       | Runs the tests                                                     |

## Design tokens

`tokens/tallied.tokens.json` is the source for every output's colors, spacing, type and motion: the shared scales,
the type styles, and twelve preset themes (Signal is the default), each in light and dark. The tests in `tokens/`
check that every text pair reaches 4.5:1, and the playful accent and the first four chart series 3:1 on the card, in
every preset and mode.

## Deploy

Nothing deploys from this repo yet. Releases will be tagged, and a user's own workflow pins the Action to a release's
commit.

## License

[Apache-2.0](LICENSE).
