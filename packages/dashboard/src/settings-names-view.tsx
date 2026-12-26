// Names and reviews (settings-names.ts works it out): the owners whose public repos show by name, the private repos
// shown by name, and whether first-review times publish. On a draft, each owner and named repo has Remove, an owner
// is added by its login, checked on GitHub once typing pauses (Add waits for that answer), and a private repo by its ID, with the GitHub CLI command
// that lists them. Signed out, only what tallied.json publishes: owners by login and named repos by their public
// names, never an ID.

import { type RefObject, useCallback, useEffect, useId, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import type { AccountCheck } from "./github-api.ts";
import { AddField } from "./settings-add-field.tsx";
import type { Shown } from "./settings-draft.ts";
import { NAMES, plural } from "./settings-labels.ts";
import { Marks } from "./settings-mark.tsx";
import { kindsFor, type MarkedSetting } from "./settings-marks.ts";
import { type Account, accountText, type NamedView, type Names, type OwnerView, ownerKey } from "./settings-names.ts";
import { NOTHING_YET } from "./settings-rows.ts";
import { FindId } from "./settings-rows-view.tsx";
import { describedBy, Lead, type Marking, MarksFor, type OnEdit, Row } from "./settings-sections.tsx";
import { Switch } from "./ui/switch.tsx";

/** What Names and reviews' controls do to the draft; undefined signed out, where nothing changes. */
export interface NamesEditing {
  readonly onEdit: OnEdit;
  /** Adds the owner by the login typed, or says why it can't. */
  /** Adds the owner by the login typed, once GitHub has answered about it, or says why it can't. */
  readonly onAddOwner: (typed: string, account: AccountCheck) => string | undefined;
  readonly onRemoveOwner: (owner: OwnerView) => void;
  /** Asks GitHub whether an account by this login exists. */
  readonly checkOwner: (login: string) => Promise<AccountCheck>;
  /** Says why a login can't be added before GitHub is asked, or undefined when it may be. */
  readonly ownerProblem: (typed: string) => string | undefined;
  /** Adds the private repo by the ID typed, or says why it can't. */
  readonly onAddNamed: (typed: string) => string | undefined;
  readonly onRemoveNamed: (repo: NamedView) => void;
  readonly onReviewTimes: (on: boolean) => void;
  /** The owner's login, from the site's address, for the command that lists their private repos. */
  readonly login: string | undefined;
}

const LINK = `${TOUCH} cursor-pointer px-3 type-label text-muted underline underline-offset-(--spacing-2)`;

/** A login lookup, its answer once it settles. */
interface Lookup {
  readonly login: string;
  readonly answer: Promise<AccountCheck>;
  settled: AccountCheck | undefined;
}

/** A lookup for this login to reuse: one under way, or one GitHub answered; not one it couldn't, which is asked again. */
const reusable = (lookup: Lookup | undefined, login: string) =>
  lookup?.login === login && lookup.settled?.state !== "unknown" ? lookup.answer : undefined;

/** How long typing pauses before GitHub is asked about the login. */
const CHECK_AFTER_MS = 400;

export function NamesAndReviews({
  shown,
  names,
  marking,
  editing,
}: {
  readonly shown: Shown;
  readonly names: Names;
  readonly marking: Marking;
  readonly editing: NamesEditing | undefined;
}) {
  return (
    <>
      <Lead>
        {editing === undefined
          ? "Who and what this site shows by name, as its last publish says."
          : "Who and what shows by name, and whether reviews' timing does. A new name waits for a run you approve; taking one off shows less on the next run."}
      </Lead>
      <Owners names={names} marking={marking} editing={editing} />
      <NamedRepos names={names} marking={marking} editing={editing} />
      <Row
        name={NAMES.firstReviewTimes}
        about="How long your PRs wait for someone else's first review. That's a collaborator's timing: it shows in groups' and public repos' rows, never in a private repo's own row."
        yaml="firstReviewTimes"
        marks={<MarksFor name={NAMES.firstReviewTimes} setting="first-review-times" marking={marking} />}
      >
        {editing === undefined ? (
          <span className="type-label">{shown.firstReviewTimes ? "On" : "Off"}</span>
        ) : (
          <Switch
            label={NAMES.firstReviewTimes}
            checked={shown.firstReviewTimes}
            describedBy={describedBy(marking, "first-review-times")}
            onChange={editing.onReviewTimes}
          />
        )}
      </Row>
      {editing === undefined ? (
        <div className="mb-5 flex flex-col gap-2 rounded-lg border border-border p-5">
          <span className="type-label">Sign in to change names</span>
          <span className="type-caption text-muted">
            Signed out, Settings shows only what tallied.json publishes: the names already public, never a repo's ID.
          </span>
        </div>
      ) : null}
    </>
  );
}

/** A list's heading: its name, what it does, where it is in tallied.yml, and how many it holds. */
function ListHead({
  name,
  about,
  yaml,
  count,
}: {
  readonly name: string;
  readonly about: string;
  readonly yaml: string;
  readonly count: string;
}) {
  return (
    <div className="grid grid-cols-1 items-center gap-4 py-5 wide:grid-cols-[minmax(0,1fr)_auto] wide:gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="type-label">{name}</h3>
        <span className="type-caption text-muted">{about}</span>
        <code className="type-label-mono text-muted">{yaml}</code>
      </div>
      <span className="type-label">{count}</span>
    </div>
  );
}

/** One owner or named repo: its name, what's said of it, its marks, and Remove on a draft. */
function Item({
  name,
  mono,
  about,
  setting,
  item,
  marking,
  onRemove,
}: {
  readonly name: string;
  readonly mono: boolean;
  readonly about: string | undefined;
  readonly setting: MarkedSetting;
  /** The login in lower case or the node ID its marks carry. */
  readonly item: string | undefined;
  readonly marking: Marking;
  readonly onRemove: (() => void) | undefined;
}) {
  const ids = useId();
  const kinds =
    item === undefined
      ? []
      : kindsFor(
          marking.marks.filter((mark) => mark.item === item),
          [setting],
        );
  return (
    <li className="grid grid-cols-1 items-center gap-4 border-t border-border py-5 wide:grid-cols-[minmax(0,1fr)_auto] wide:gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <span className={`${mono ? "type-label-mono" : "type-label"} break-all`}>{name}</span>
        {about === undefined ? null : <span className="type-caption text-muted">{about}</span>}
        {kinds.length === 0 ? null : (
          <div className="flex flex-wrap items-center gap-3">
            <Marks
              id={`${ids}-marks`}
              name={name}
              setting={setting}
              kinds={kinds}
              rows={marking.rows}
              onOpenStrangers={marking.onOpenStrangers}
            />
          </div>
        )}
      </div>
      {onRemove === undefined ? null : (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          aria-describedby={kinds.length > 0 ? `${ids}-marks` : undefined}
          onClick={onRemove}
          // Alone on its line below the wide breakpoint, so its padding is taken back there to line up with the name.
          className={`${LINK} -ml-3 justify-self-start wide:ml-0`}
        >
          Remove
        </button>
      )}
    </li>
  );
}

function Owners({
  names,
  marking,
  editing,
}: {
  readonly names: Names;
  readonly marking: Marking;
  readonly editing: NamesEditing | undefined;
}) {
  const field = useRef<HTMLInputElement>(null);
  const count = names.owners.length;
  const added = names.owners.filter((owner) => owner.state === "added").length;
  return (
    <div className="flex flex-col border-t border-border">
      <ListHead
        name={NAMES.namedOwners}
        about={
          editing === undefined
            ? "Public repos of these accounts show as owner/name, as this site's own account's do."
            : "Public repos of these accounts show as owner/name. Your own account's always do; another source owner's public repos count as private until it's here."
        }
        yaml="named.owners"
        count={`${plural(count, "owner")}${added === 0 ? "" : ` · ${added} new`}`}
      />
      {count === 0 ? null : (
        <ul className="flex flex-col" aria-label={NAMES.namedOwners}>
          {names.owners.map((owner) => (
            <Item
              key={ownerKey(owner.login)}
              name={owner.login}
              mono
              about={
                owner.state === "added"
                  ? "New"
                  : `${editing === undefined ? "" : "Published: "}${plural(owner.published, "public repo")} by name`
              }
              setting="named-owner"
              item={ownerKey(owner.login)}
              marking={marking}
              onRemove={
                editing === undefined
                  ? undefined
                  : () => {
                      field.current?.focus();
                      editing.onRemoveOwner(owner);
                    }
              }
            />
          ))}
        </ul>
      )}
      {editing === undefined ? null : <AddOwner editing={editing} field={field} />}
    </div>
  );
}

/**
 * The field adding an owner by its login. Once typing pauses, GitHub is asked whether the login has an account, and the
 * line under the field says; nothing is said while typing, so a screen reader isn't told of every key. Add waits for
 * that answer, asking at once if it hasn't yet.
 */
function AddOwner({
  editing,
  field,
}: {
  readonly editing: NamesEditing;
  readonly field: RefObject<HTMLInputElement | null>;
}) {
  const [typed, setTyped] = useState("");
  const [account, setAccount] = useState<{ readonly login: string; readonly account: Account } | undefined>(undefined);
  const login = typed.trim();
  // A login the page can already refuse isn't sent to GitHub.
  const askable = login !== "" && editing.ownerProblem(login) === undefined;
  const { checkOwner } = editing;
  // The lookup under way, so Add pressed while GitHub is answering waits for that answer rather than asking again.
  const pending = useRef<Lookup | undefined>(undefined);
  const ask = useCallback(
    (asked: string) => {
      const answer = checkOwner(asked);
      const lookup: Lookup = { login: asked, answer, settled: undefined };
      pending.current = lookup;
      void answer.then((settled) => {
        lookup.settled = settled;
      });
      return answer;
    },
    [checkOwner],
  );
  useEffect(() => {
    if (!askable) return;
    let current = true;
    const wait = setTimeout(() => {
      setAccount({ login, account: { state: "checking" } });
      // Add may have asked already, before the pause ended.
      const asking = reusable(pending.current, login) ?? ask(login);
      void asking.then((answer) => {
        if (current) setAccount({ login, account: answer });
      });
    }, CHECK_AFTER_MS);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [askable, login, ask]);
  const checked = askable && account?.login === login ? account.account : undefined;
  return (
    <AddField
      label="Add an owner by login"
      placeholder="login"
      button="Add owner"
      status={checked === undefined ? "" : accountText(login, checked)}
      onTyped={setTyped}
      onAdd={async (value) => {
        const refused = editing.ownerProblem(value);
        if (refused !== undefined) return refused;
        // An answer GitHub already gave for this login, the one it's giving, or one asked for now, which the line under
        // the field says it's waiting for.
        const settled = checked !== undefined && checked.state !== "checking" ? checked : undefined;
        if (settled !== undefined) return editing.onAddOwner(value, settled);
        const wanted = value.trim();
        const asking = reusable(pending.current, wanted) ?? ask(wanted);
        setAccount({ login: wanted, account: { state: "checking" } });
        const answer = await asking;
        return editing.onAddOwner(value, answer);
      }}
      field={field}
    />
  );
}

function NamedRepos({
  names,
  marking,
  editing,
}: {
  readonly names: Names;
  readonly marking: Marking;
  readonly editing: NamesEditing | undefined;
}) {
  const field = useRef<HTMLInputElement>(null);
  const publishedNames = names.published.map((repo) => repo.name);
  const count = editing === undefined ? names.published.length : names.repos.length;
  const added = names.repos.filter((repo) => repo.state === "added").length;
  return (
    <div className="flex flex-col border-t border-border">
      <ListHead
        name={NAMES.namedRepos}
        about={
          editing === undefined
            ? "Private repos this site shows like public ones."
            : "A private repo shown like a public one: its name, figures and languages. Once published, the name stays in older files."
        }
        yaml="named.repos"
        count={`${plural(count, "repo")}${added === 0 ? "" : ` · ${added} new`}`}
      />
      {editing === undefined ? (
        names.published.length === 0 ? null : (
          <ul className="flex flex-col" aria-label={NAMES.namedRepos}>
            {names.published.map((repo) => (
              <Item
                key={repo.name}
                name={repo.name}
                mono
                about={repo.figures ?? NOTHING_YET}
                setting="named-repo"
                item={undefined}
                marking={marking}
                onRemove={undefined}
              />
            ))}
          </ul>
        )
      ) : (
        <>
          {names.repos.length === 0 ? null : (
            <ul className="flex flex-col" aria-label={NAMES.namedRepos}>
              {names.repos.map((repo) => (
                <Item
                  key={repo.id}
                  name={repo.id}
                  mono
                  about={
                    repo.state === "added" ? "New: Settings shows names only once a run publishes them." : undefined
                  }
                  setting="named-repo"
                  item={repo.id}
                  marking={marking}
                  onRemove={() => {
                    field.current?.focus();
                    editing.onRemoveNamed(repo);
                  }}
                />
              ))}
            </ul>
          )}
          {publishedNames.length === 0 ? null : (
            <div className="flex flex-col gap-2 border-t border-border py-5">
              <p className="type-caption text-muted">
                The last publish named these. tallied.json doesn't pair a name with its ID, so they're listed apart.
              </p>
              <ul className="flex flex-col gap-1" aria-label="Named by the last publish">
                {publishedNames.map((name) => (
                  <li key={name} className="type-label-mono break-all">
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <AddNamed editing={editing} field={field} />
          <FindId login={editing.login} folded />
        </>
      )}
    </div>
  );
}

/** The field adding a private repo by its ID. */
function AddNamed({
  editing,
  field,
}: {
  readonly editing: NamesEditing;
  readonly field: RefObject<HTMLInputElement | null>;
}) {
  return (
    <AddField
      label="Add a private repo by its ID"
      placeholder="R_kgDO…"
      button="Add repo"
      help="Not one of your anonymous rows: a repo is either named or anonymous."
      onAdd={editing.onAddNamed}
      field={field}
    />
  );
}
