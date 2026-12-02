# Tallied template

The files a user copies into their own account to run Tallied: one workflow that calls the Tallied Action pinned to a
commit SHA, a config file, a Dependabot config that keeps the pins current, and this README.

**Status:** not usable yet. The workflow pins the Action to a placeholder commit until the first release, and the run
collects nothing yet: it publishes a data file with no activity in it.

| File                            | Job                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| `.github/workflows/tallied.yml` | Runs daily and on demand: reads and checks (`read`), then commits (`write`) and publishes (`pages`) |
| `tallied.yml`                   | The config: sources, groups and what private work shows                                             |
| `.github/dependabot.yml`        | Weekly updates for the pinned actions, 14 days after each release                                   |

## Setting it up

1. Make a repo from these files in your account.
2. Settings → Pages → Source: **GitHub Actions**. Then Settings → Environments → `github-pages`: limit deployments to
   the default branch, so only this workflow on that branch can publish.
3. Add each source's token as the repository secret `tallied.yml` names (`TALLIED_SOURCE_1` for the first). Each is a
   read-only token; the `read` job is the only one that sees it. For each source after the first, also add its line
   under the `read` step's `env:` in the workflow, such as `TALLIED_SOURCE_2: ${{ secrets.TALLIED_SOURCE_2 }}`.
4. Optional: add a ruleset that lets only GitHub Actions push to the `tallied` branch. Later runs will read their previous
   data file from that branch, so nobody else should be able to change it.
5. Run the workflow once from the Actions tab. It then runs daily.

The `read` job runs the leak test on everything it would publish and stops the run before uploading anything if a name
or ID you haven't chosen to show would appear. The run's log is public, so private names it learns are masked there.
