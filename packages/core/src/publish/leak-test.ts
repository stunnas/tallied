// The leak test: the text scan over every file it's given plus the shape check on the data file. It checks names and
// identifiers, not figures (exposure.ts has the rule). It returns every violation it finds. The Action's
// read command (packages/action/src/read-run.ts) calls it on everything it would publish before uploading anything,
// except files it has checked another way (the dashboard's exact copies of the Action's build), and stops on any
// violation.
import type { TSchema } from "typebox";
import { isKnownLanguage, OTHER_LANGUAGE } from "../languages/languages.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import { type DataFile, DataFileSchema } from "../schema/data-file.ts";
import { ANONYMOUS_LABEL_PREFIX } from "../schema/fields.ts";
import { type Collected, ownerOf, shortName } from "./collected.ts";
import {
  checkShape,
  type GroupApproval,
  NO_GROUP_APPROVAL,
  type ShapeViolation,
  unlistedPrivateRepos,
  unnamedPrivateRepos,
} from "./leak-shape.ts";
import { type LeakTerms, type OutputFile, scanText, type TextViolation } from "./leak-text.ts";

export type LeakViolation = TextViolation | ShapeViolation;

const DATA_FILE_NAME = "tallied.json";

export interface LeakInput {
  readonly collected: Collected;
  readonly config: ResolvedConfig;
  readonly dataFile: DataFile;
  /** The files to scan: every file that would be published, the data file's own text included, except any the caller
   * has checked another way (the Action leaves out the dashboard's exact copies of its build). */
  readonly files: readonly OutputFile[];
  /** The data file's path among `files`, where its own field names may appear as JSON keys. Default tallied.json. */
  readonly dataFilePath?: string;
  /**
   * Terms beyond what `collected` and `config` give. The leak test already scans for unnamed private repos' names,
   * their owners (unless shown anyway) and the IDs of private repos that aren't opted in or listed; add the
   * user's emails, source owners (logins and node IDs), and any forbidden words here.
   */
  readonly terms: Omit<
    LeakTerms,
    "privateRepoNames" | "privateRepoNodeIds" | "privateRepoDatabaseIds" | "publishedWords" | "dataFileKeys"
  >;
  /** The account that owns the user's Tallied repo: always named, since it's in the repo's own address. */
  readonly talliedOwner?: string;
  /**
   * The approved settings' private groups, whether the run approves, and the key's fingerprint maker, for groups whose
   * only active repo is private (leak-shape.ts). Without it, no such group may publish.
   */
  readonly groupApproval?: GroupApproval;
}

export function leakTest(input: LeakInput): LeakViolation[] {
  const { collected, config } = input;
  const file = input.dataFile;
  const unnamed = unnamedPrivateRepos(collected, config);
  const unnamedIds = new Set(unnamed.map((r) => r.id));
  const privateRepoNames = unnamed.map((r) => r.name);
  // Everything below comes from the config and the collected input, never from the output under test, so a broken
  // filter can't exempt its own leak.
  const shownRepos = collected.repos.filter((r) => !unnamedIds.has(r.id));
  // The owner of any counted private repo, a source or not, is unnamed unless it's shown anyway: the owner of a shown
  // repo (its name is in the repo's own), an owner in named.owners, or the account that owns the Tallied repo. A named
  // private repo is a shown repo, so only unnamed ones can add an owner here.
  const shownOwners = new Set(
    [...shownRepos.map((r) => ownerOf(r.name)), ...config.named.owners, input.talliedOwner ?? ""].map((o) =>
      o.toLowerCase(),
    ),
  );
  // One entry per owner login, with its node ID when a source gave one.
  const ownerIds = new Map<string, string | undefined>();
  for (const r of unnamed) {
    const login = ownerOf(r.name);
    if (login === "" || shownOwners.has(login.toLowerCase())) continue;
    ownerIds.set(login, ownerIds.get(login) ?? r.ownerId);
  }
  const derivedOwners = [...ownerIds].map(([login, nodeId]) => (nodeId === undefined ? { login } : { login, nodeId }));
  const unlisted = unlistedPrivateRepos(collected, config);
  const privateRepoNodeIds = unlisted.map((r) => r.id);
  const privateRepoDatabaseIds = unlisted.flatMap((r) => (r.databaseId === undefined ? [] : [r.databaseId]));
  const publishedWords = [
    ...shownRepos.map((r) => shortName(r.name)),
    // Group labels aren't here: a label is the user's own free text, so one that is a private repo's short name would
    // publish that name. Source labels are always s1 to s99 (fields.ts), so a private repo with such a short name gives
    // nothing away when it's let through.
    ...config.sources.map((s) => s.label),
    ...collected.timezone.split("/"),
    // Only the languages that can be published: a name off Linguist's list is published as Other, so it's still a leak.
    ...collected.days.flatMap((d) => d.languages.map((l) => l.name)).filter(isKnownLanguage),
    OTHER_LANGUAGE,
    ...ANONYMOUS_LABEL_WORDS,
    ...DATA_FILE_WORDS,
  ];
  return [
    ...scanText(input.files, {
      ...input.terms,
      unnamedOwners: [...input.terms.unnamedOwners, ...derivedOwners],
      privateRepoNames,
      privateRepoNodeIds,
      privateRepoDatabaseIds,
      publishedWords,
      dataFileKeys: { path: input.dataFilePath ?? DATA_FILE_NAME, keys: DATA_FILE_KEYS },
    }),
    ...checkShape(collected, config, file, DATA_FILE_NAME, input.groupApproval ?? NO_GROUP_APPROVAL),
  ];
}

/** The words of an anonymous row's label ("Private project N"). */
const ANONYMOUS_LABEL_WORDS = ANONYMOUS_LABEL_PREFIX.toLowerCase().split(" ");

/** Every fixed value the data file's schema defines, and every field name: Tallied writes these into every file. */
const { values: DATA_FILE_WORDS, keys: DATA_FILE_KEYS } = schemaWords(DataFileSchema);

function schemaWords(schema: TSchema): { values: string[]; keys: string[] } {
  const words = new Set<string>();
  const keys = new Set<string>();
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node !== "object" || node === null) return;
    const record = node as Record<string, unknown>;
    if (typeof record.properties === "object" && record.properties !== null) {
      for (const key of Object.keys(record.properties)) keys.add(key);
    }
    if (typeof record.const === "string") words.add(record.const);
    if (Array.isArray(record.enum)) for (const value of record.enum) if (typeof value === "string") words.add(value);
    for (const value of Object.values(record)) visit(value);
  };
  visit(schema);
  return { values: [...words], keys: [...keys] };
}
