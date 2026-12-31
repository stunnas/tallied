// Anonymous row numbers are never reused. A "Private project N" row's figures are public on every file the run
// publishes, and past files stay in the tallied branch's history, so if N later meant another repo, its figures could
// be read as the first repo's. The config's own rules stop a row from taking a retired number (schema/rules.ts); this
// check holds the config to what the last publish approved, so the rule holds however tallied.yml is edited: every
// number the approved settings used is still on its own repo's row, or retired, and no retired number comes off the
// list. Approving a run doesn't skip it: a number is retired by adding it to the list, which shows nothing more. It
// needs those settings, so a run without them checks nothing: a first publish, or an approving run whose last publish
// can't be read (the first after a schemaVersion change, or while the site is down; docs/private-work.md says so).
import type { ResolvedConfig } from "../schema/config.ts";
import { type Issue, pointer } from "../schema/issues.ts";
import type { ApprovedSettings } from "./widening.ts";

/**
 * Where the config reuses a number the approved settings used, or drops one they retired. A message names the number,
 * which every published file already shows as "Private project N", never a node ID.
 */
export function numberReuseIssues(config: ResolvedConfig, approved: ApprovedSettings | undefined): Issue[] {
  if (approved === undefined) return [];
  const { anonymousRows: rows, retiredNumbers } = config.private;
  const retired = new Set(retiredNumbers);
  const rowAt = new Map(rows.map((row, index) => [row.number, { id: row.id, index }]));
  const issues: Issue[] = [];
  const retiredPath = pointer("private", "retiredNumbers");
  for (const number of approved.retiredNumbers) {
    if (!retired.has(number)) {
      issues.push({
        path: retiredPath,
        message: `is missing ${number}, which an earlier publish retired; a retired number stays on the list`,
      });
    }
  }
  for (const row of approved.anonymousRows) {
    const now = rowAt.get(row.number);
    if (now?.id === row.id || retired.has(row.number)) continue;
    issues.push(
      now === undefined
        ? {
            path: retiredPath,
            message: `is missing ${row.number}: an earlier publish showed that row, so once it's removed its number goes here`,
          }
        : {
            path: pointer("private", "anonymousRows", now.index, "number"),
            message: `is ${row.number}, another repo's row in an earlier publish: give this row a new number and retire ${row.number}`,
          },
    );
  }
  return issues;
}
