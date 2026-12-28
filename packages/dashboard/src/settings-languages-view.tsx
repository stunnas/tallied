// Languages (settings-languages.ts works it out): how many languages the cards name before Other, the smallest share
// they name, and which languages they keep off by name. On a draft, each of the last publish's languages has a
// checkbox, ticked while the cards may name it, with its share and where the cards put it; the hidden languages the
// last publish doesn't have are listed apart, each with Stop hiding; and a preview names what the Languages card would
// show. Signed out, what cards/look.json publishes, read-only. Hiding a language changes only the cards and the
// dashboard: tallied.json keeps every language, so nothing here waits for approval.

import type { DataFile } from "@tallied/core";
import { type ReactNode, useState } from "react";
import { BUTTON, FIELD, LABEL } from "./classes.ts";
import type { Shown } from "./settings-draft.ts";
import { NAMES, plural } from "./settings-labels.ts";
import {
  CARD_LANGUAGES_NOTE,
  cardNames,
  hiddenElsewhere,
  type LanguageRow,
  type LanguageSettings,
  LIST_TOP,
  languageRows,
  namedCount,
  parsePercent,
  parseWhole,
  percentText,
  previewNote,
  shareText,
  type YearLanguage,
} from "./settings-languages.ts";
import { Marks } from "./settings-mark.tsx";
import { kindsFor } from "./settings-marks.ts";
import { describedBy, Lead, type Marking, MarksFor, NOT_PUBLISHED, type OnEdit, Row } from "./settings-sections.tsx";

/** The hidden languages' place in tallied.yml, which edits go by. */
const HIDE = ["languages", "hide"] as const;

export function Languages({
  shown,
  file,
  year,
  opened,
  onEdit,
  marking,
  problem,
}: {
  readonly shown: Shown;
  readonly file: DataFile;
  /** The year's languages, largest first, as the last publish counts them. */
  readonly year: readonly YearLanguage[];
  /** The languages settings as tallied.yml was opened, for what the draft changes; undefined signed out. */
  readonly opened: LanguageSettings | undefined;
  readonly onEdit: OnEdit;
  readonly marking: Marking;
  /** Why cards/look.json couldn't be read, signed out, or undefined. */
  readonly problem: string | undefined;
}) {
  const settings = shown.languages;
  if (settings === undefined)
    return (
      <>
        <Lead>The languages this site's cards name, as its last publish says.</Lead>
        <p className="border-t border-border py-5 type-caption text-muted">
          {NOT_PUBLISHED}: {problem ?? "cards/look.json couldn't be read."}
        </p>
      </>
    );
  const rows = languageRows(year, settings, shown.editable ? opened?.hide : undefined);
  if (!shown.editable) return <Published settings={settings} rows={rows} />;
  return <Editing settings={settings} rows={rows} year={year} file={file} onEdit={onEdit} marking={marking} />;
}

/** Signed out: what cards/look.json says the cards name, read-only. */
function Published({ settings, rows }: { readonly settings: LanguageSettings; readonly rows: readonly LanguageRow[] }) {
  const largest = rows[0]?.share ?? 0;
  return (
    <>
      <Lead>
        The languages this site's cards name, as its last publish says: up to {namedCount(settings.top)}, each at least{" "}
        {percentText(settings.minShare)} of lines changed.
      </Lead>
      <ul aria-label="Languages" className="flex flex-col">
        {rows.slice(0, LIST_TOP).map((row) => (
          <li
            key={row.name}
            className="grid grid-cols-[minmax(0,calc(var(--spacing-10)*2))_minmax(0,1fr)_var(--spacing-9)] items-center gap-5 border-t border-border py-4"
          >
            <span className="type-label">{row.name}</span>
            <span className="flex min-w-0 flex-col gap-2">
              <Bar share={row.share} largest={largest} named={row.place === "named"} />
              <PlaceNote row={row} settings={settings} />
            </span>
            <span className="text-right type-label-mono text-muted">{shareText(row.share)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-col gap-2 rounded-lg border border-border bg-card p-5">
        <p className="type-label">Sign in to change languages</p>
        <p className="type-caption text-muted">
          A hidden language is still in tallied.json, which anyone can read; hiding keeps it off the cards and the
          dashboard only.
        </p>
      </div>
    </>
  );
}

/** On a draft: the two numbers, each language's checkbox, the hidden languages the year lacks, and the preview. */
function Editing({
  settings,
  rows,
  year,
  file,
  onEdit,
  marking,
}: {
  readonly settings: LanguageSettings;
  readonly rows: readonly LanguageRow[];
  readonly year: readonly YearLanguage[];
  readonly file: DataFile;
  readonly onEdit: OnEdit;
  readonly marking: Marking;
}) {
  const [all, setAll] = useState(false);
  const largest = rows[0]?.share ?? 0;
  const listed = all ? rows : rows.slice(0, LIST_TOP);
  const elsewhere = hiddenElsewhere(year, settings.hide);
  /** Hides a language: added at the end of tallied.yml's list. */
  const hide = (name: string) => onEdit([{ path: [...HIDE, settings.hide.length], value: name }]);
  /** Shows a language again: every place tallied.yml lists it, the last first so each place stays where it was. */
  const show = (name: string) =>
    onEdit(
      settings.hide
        .flatMap((each, i) => (each === name ? [i] : []))
        .reverse()
        .map((i) => ({ path: [...HIDE, i] })),
    );
  const names = cardNames(file, settings);
  const unhidden = cardNames(file, { ...settings, hide: [] });
  return (
    <>
      <Lead>
        Which languages the cards and the dashboard name. The data file keeps every language, so hiding one waits for no
        approval.
      </Lead>
      <Row
        name={NAMES.languagesTop}
        about={`How many the cards name before the rest go to Other, from 3 to 8. ${CARD_LANGUAGES_NOTE}`}
        yaml="languages.top"
        marks={<MarksFor name={NAMES.languagesTop} setting="languages-top" marking={marking} />}
      >
        <NumberField
          label={NAMES.languagesTop}
          value={String(settings.top)}
          describedBy={describedBy(marking, "languages-top")}
          parse={parseWhole}
          invalid="Type a whole number from 3 to 8."
          onValue={(value) => onEdit([{ path: ["languages", "top"], value }])}
        />
      </Row>
      <Row
        name={NAMES.languagesMinShare}
        about="A language below this share of lines changed goes to Other, from 0% to 20%."
        yaml="languages.minShare"
        marks={<MarksFor name={NAMES.languagesMinShare} setting="languages-min-share" marking={marking} />}
      >
        <NumberField
          label={NAMES.languagesMinShare}
          value={percentText(settings.minShare)}
          describedBy={describedBy(marking, "languages-min-share")}
          parse={parsePercent}
          invalid="Type a percentage from 0% to 20%, such as 1%."
          onValue={(value) => onEdit([{ path: ["languages", "minShare"], value }])}
        />
      </Row>
      <Row
        name="Languages shown"
        about={`Your last publish's languages over the past year, the top ${LIST_TOP} by share of lines changed. Untick one to hide it. A language in a Linguist group shows by its group, such as TypeScript for TSX.`}
        yaml="languages.hide"
      />
      {rows.length === 0 ? (
        <p className="pb-5 type-caption text-muted">Your last publish has no lines in any language yet.</p>
      ) : (
        <ul aria-label="Languages shown" className="flex flex-col">
          {listed.map((row, i) => (
            <LanguageItem
              key={row.name}
              row={row}
              index={i}
              largest={largest}
              settings={settings}
              marking={marking}
              onShow={(on) => (on ? show(row.name) : hide(row.name))}
            />
          ))}
        </ul>
      )}
      {rows.length > LIST_TOP ? (
        <div className="border-t border-border py-5">
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={BUTTON}>
            {all ? `Show the top ${LIST_TOP}` : `Show all ${rows.length} languages`}
          </button>
        </div>
      ) : null}
      {elsewhere.length === 0 ? null : (
        <div className="flex flex-col gap-3 border-t border-border py-5">
          <p className="type-label">Hidden, not in your last publish</p>
          <ul aria-label="Hidden, not in your last publish" className="flex flex-col gap-3">
            {elsewhere.map((name) => (
              <li key={name} className="flex items-center justify-between gap-4">
                <span className="type-label text-muted">{name}</span>
                <button type="button" aria-label={`Stop hiding ${name}`} onClick={() => show(name)} className={BUTTON}>
                  Stop hiding
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-2 flex flex-col gap-3 rounded-lg border border-border bg-card p-5">
        <p className="type-label">Your cards will name</p>
        {names.length === 0 ? (
          <p className="type-caption text-muted">No languages yet.</p>
        ) : (
          <ul aria-label="Your cards will name" className="flex flex-wrap gap-2">
            {names.map((name) => (
              <li key={name} className="glass rounded-full px-4 py-1 type-label">
                {name}
              </li>
            ))}
          </ul>
        )}
        <p className="type-caption text-muted">{previewNote(names, unhidden, settings.hide)}</p>
      </div>
    </>
  );
}

/** One language with its checkbox, its share, what the draft does to it and where the cards put it. */
function LanguageItem({
  row,
  index,
  largest,
  settings,
  marking,
  onShow,
}: {
  readonly row: LanguageRow;
  readonly index: number;
  readonly largest: number;
  readonly settings: LanguageSettings;
  readonly marking: Marking;
  readonly onShow: (on: boolean) => void;
}) {
  const own = { ...marking, marks: marking.marks.filter((mark) => mark.item === row.name) };
  const kinds = kindsFor(own.marks, ["languages-hide"]);
  const marksId = `marks-language-${index}`;
  const ticked = row.state === "shown" || row.state === "showing";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-border py-3 wide:grid-cols-[minmax(0,calc(var(--spacing-10)*2))_minmax(0,1fr)_var(--spacing-9)]">
      <label className="flex min-h-touch cursor-pointer items-center gap-3 wide:min-h-6">
        <input
          type="checkbox"
          checked={ticked}
          aria-describedby={kinds.length > 0 ? marksId : undefined}
          onChange={(event) => onShow(event.currentTarget.checked)}
          className="size-6 shrink-0 cursor-pointer accent-action-fill"
        />
        <span className={`type-label ${ticked ? "text-text" : "text-muted"}`}>
          <span className="sr-only">Show </span>
          {row.name}
        </span>
      </label>
      <span className="text-right type-label-mono text-muted wide:order-last">{shareText(row.share)}</span>
      <span className="col-span-2 flex min-w-0 flex-col gap-2 wide:col-span-1">
        <Bar share={row.share} largest={largest} named={row.place === "named"} />
        {kinds.length > 0 ? (
          <span className="flex flex-wrap items-center gap-3">
            <Marks
              id={marksId}
              name={row.name}
              setting="languages-hide"
              kinds={kinds}
              rows={marking.rows}
              onOpenStrangers={marking.onOpenStrangers}
            />
            {row.state === "hiding" ? <Caption>Still listed in the data file</Caption> : null}
          </span>
        ) : (
          <PlaceNote row={row} settings={settings} />
        )}
      </span>
    </li>
  );
}

/** Where the cards put a language they don't name, or nothing for one they do. */
function PlaceNote({ row, settings }: { readonly row: LanguageRow; readonly settings: LanguageSettings }) {
  switch (row.place) {
    case "named":
      return null;
    case "hidden":
      return <Caption>Hidden on cards and the dashboard · still listed in the data file</Caption>;
    case "below":
      return <Caption>Below the smallest share, so it counts in Other</Caption>;
    case "past-top":
      return (
        <Caption>Past the {plural(namedCount(settings.top), "language")} the cards name, so it counts in Other</Caption>
      );
  }
}

const Caption = ({ children }: { readonly children: ReactNode }) => (
  <span className="type-caption text-muted">{children}</span>
);

/** A language's share as a bar, against the largest: in the chart's color while the cards name it. */
function Bar({ share, largest, named }: { readonly share: number; readonly largest: number; readonly named: boolean }) {
  const width = largest === 0 ? 0 : Math.max(2, Math.round((share / largest) * 100));
  return (
    <span aria-hidden="true" className="block h-2 rounded-full bg-border">
      <span className={`block h-2 rounded-full ${named ? "bg-chart-1" : "bg-muted"}`} style={{ width: `${width}%` }} />
    </span>
  );
}

/**
 * A number as typed: it keeps what the reader types, says when it isn't a number the field takes, and edits the draft
 * with each number it reads, which the draft then checks as the run does (a number out of range is a problem it names).
 * It takes the draft's value again when that changes from elsewhere, as on Undo.
 */
function NumberField({
  label,
  value,
  describedBy,
  parse,
  invalid,
  onValue,
}: {
  readonly label: string;
  readonly value: string;
  readonly describedBy: string | undefined;
  readonly parse: (typed: string) => number | undefined;
  readonly invalid: string;
  readonly onValue: (value: number) => void;
}) {
  const [typed, setTyped] = useState(value);
  const [from, setFrom] = useState(value);
  if (value !== from) {
    setFrom(value);
    if (parse(typed) !== parse(value)) setTyped(value);
  }
  const wrong = parse(typed) === undefined;
  const messageId = `${label.toLowerCase().replaceAll(" ", "-")}-problem`;
  return (
    <span className="flex flex-col gap-2 wide:items-end">
      <input
        aria-label={label}
        aria-invalid={wrong}
        aria-describedby={[describedBy, wrong ? messageId : undefined].filter(Boolean).join(" ") || undefined}
        inputMode="decimal"
        value={typed}
        spellCheck={false}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setTyped(next);
          const number = parse(next);
          if (number !== undefined) onValue(number);
        }}
        className={`${FIELD} w-10 flex-none text-right`}
      />
      {wrong ? (
        <span id={messageId} role="alert" className={`${LABEL} normal-case`}>
          {invalid}
        </span>
      ) : null}
    </span>
  );
}
