// The identities the fixtures commit as: example.com addresses and an invented GitHub login, whose numeric ID is a
// placeholder that may match a real account (the repos are never pushed, so nothing is attributed to it). The bot
// addresses, used by the two bots and by Tallied's own commits, are GitHub's real ones, since the bot rule is meant
// to match them exactly.
import type { Person } from "./git-repo.ts";

/** The user whose activity is being counted, as the config and secrets would describe them. */
export const ME = {
  login: "octo-cat",
  /** The addresses the user would list in the TALLIED_EMAILS secret. */
  emails: ["octo@work.example.com", "octo@home.example.com"],
  /** Meant to be counted automatically, never listed in the secret. */
  noreply: "1234567+octo-cat@users.noreply.github.com",
} as const;

const ACTIONS_BOT = { name: "github-actions[bot]", email: "41898282+github-actions[bot]@users.noreply.github.com" };

export const PEOPLE = {
  meAtWork: { name: "Octo Cat", email: ME.emails[0] },
  meAtHome: { name: "Octo Cat", email: ME.emails[1] },
  meNoreply: { name: "Octo Cat", email: ME.noreply },
  /** Someone else on the same repos. How their commits count, alone or co-authored, is what the `authorship` scenario is for. */
  mona: { name: "Mona Lisa", email: "mona@example.com" },
  dependabot: { name: "dependabot[bot]", email: "49699333+dependabot[bot]@users.noreply.github.com" },
  actionsBot: ACTIONS_BOT,
  /** The identity Tallied's own output commits are meant to use: the Actions bot's address under Tallied's name. */
  talliedBot: { name: "Tallied", email: ACTIONS_BOT.email },
} as const satisfies Record<string, Person>;
