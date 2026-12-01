// Field types shared by the config and the data file. Each pattern is strict on purpose: the config is public and the
// data file is published, so a field that can only hold the shape it's meant for can't carry anything else.
import Type from "typebox";

/** Text with no control characters and at least one non-space character, up to `max` characters. */
export function PlainText(max: number, description: string) {
  return Type.String({ pattern: `^(?=.*\\S)[^\\x00-\\x1f\\x7f]{1,${max}}$`, description });
}

export const SchemaVersion = Type.String({
  pattern: "^(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})$",
  description: "The schema version this file was written for, as major.minor.patch.",
});

export const SourceLabel = Type.String({
  pattern: "^s[1-9][0-9]?$",
  description: "A neutral source label (s1, s2, ...). It never encodes who owns the source.",
});

export const SourceSecret = Type.String({
  pattern: "^TALLIED_SOURCE_[1-9][0-9]?$",
  description: "The name of the repository secret holding this source's read-only token. Never a value.",
});

// GitHub repository node IDs only: the current form (R_...) and the legacy base64 form of "010:Repository...".
// Owner IDs (users and orgs) don't match, and they mustn't appear: an owner ID resolves publicly to its name.
export const RepoNodeId = Type.String({
  pattern: "^(R_[A-Za-z0-9_-]{4,64}|MDEwOlJlcG9zaXRvcnk[A-Za-z0-9+/]{1,64}={0,2})$",
  description: "A GitHub repository node ID. Private repos are referred to only this way.",
});

const ownerLogin = "[A-Za-z0-9](?:-?[A-Za-z0-9]){0,38}";

export const OwnerLogin = Type.String({
  pattern: `^${ownerLogin}$`,
  description: "A GitHub account or organization login the user chose to show by name.",
});

export const PublicRepoName = Type.String({
  pattern: `^${ownerLogin}/(?!\\.\\.?$)[A-Za-z0-9._-]{1,100}$`,
  description: "A repository as owner/name.",
});

export const GroupLabel = PlainText(40, "A group's label. It is published, so it shouldn't name a client or employer.");

export const PrivateDetail = Type.Enum(["counts", "monthly", "daily"], {
  description: "How finely unnamed private work is published. Each level shows everything the level before it shows.",
});

export const TimeZone = Type.String({
  pattern: "^[A-Za-z][A-Za-z0-9_+/-]{0,63}$",
  description: "An IANA time zone, such as Europe/Berlin or UTC.",
});

export const IsoDate = Type.String({ pattern: "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$" });
export const IsoMonth = Type.String({ pattern: "^[0-9]{4}-(0[1-9]|1[0-2])$" });
export const IsoDateTime = Type.String({
  pattern:
    "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\\.[0-9]{1,3})?Z$",
});

export const Count = Type.Integer({ minimum: 0, maximum: 1_000_000_000 });
