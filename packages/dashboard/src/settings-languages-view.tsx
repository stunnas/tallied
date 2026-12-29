// Languages (settings-languages.ts works it out): how many languages the cards name before Other, the smallest share
// they name, and which languages they keep off by name. On a draft, each of the last publish's languages has a
// checkbox, ticked while the cards may name it, with its share and where the cards put it; the hidden languages the
// last publish doesn't have are listed apart, each with Stop hiding; and a preview names what the Languages card would
// show. Signed out, what cards/look.json publishes, read-only. Hiding a language changes only the cards and the
// dashboard: tallied.json keeps every language, so nothing here waits for approval.

import { type DataFile, type Issue, LANGUAGES_MIN_SHARE_RANGE, LANGUAGES_TOP_RANGE } from "@tallied/core";
import { type ReactNode, useId, useRef, useState } from "react";
import { BUTTON } from "./classes.ts";
import type { Shown } from "./settings-draft.ts";
import { NAMES, plural } from "./settings-labels.ts";
import {
  CARD_LANGUAGES_NOTE,
  cardNames,
  hiddenElsewhere,
  hideEdits,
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
  showEdits,
  type YearLanguage,
} from "./settings-languages.ts";
import { Marks } from "./settings-mark.tsx";
import { kindsFor } from "./settings-marks.ts";
import { NumberField } from "./settings-number-field.tsx";
import { describedBy, Lead, type Marking, MarksFor, NOT_PUBLISHED, type OnEdit, Row } from "./settings-sections.tsx";

export function Languages({
  shown,
  file,
  year,
  opened,
  onEdit,
  marking,
  problem,
  issues,
}: {
  readonly shown: Shown;
  readonly file: DataFile;
  /** The year's languages, largest first, as the last publish counts them. */
  readonly year: readonly YearLanguage[];
  /** The languages settings as tallied.yml was opened, for what the draft changes; undefined signed out. */
  readonly opened: LanguageSettings | undefined;
  readonly onEdit: OnEdit;
  readonly marking: Marking;
  /** Why cards/look.json couldn't be read, signed out, or undefined while it's still being read. */
  readonly problem: string | undefined;
  /** The draft's problems the run would refuse; none signed out. */
  readonly issues: readonly Issue[];
}) {
  const settings = shown.languages;
  if (settings === undefined)
    return (
      <>
        <Lead>The languages this site's cards name, as its last publish says.</Lead>
        <p className="border-t border-border py-5 type-caption text-muted">
          {problem === undefined ? "Reading cards/look.json" : `${NOT_PUBLISHED}: ${problem}`}
        </p>
      </>
    );
  const rows = languageRows(year, settings, shown.editable ? opened?.hide : undefined, cardNames(file, settings));
  if (!shown.editable) return <Published settings={settings} rows={rows} />;
  return (
    <Editing
      settings={settings}
      rows={rows}
      year={year}
      file={file}
      issues={issues}
      onEdit={onEdit}
      marking={marking}
    />
  );
}

/** Signed out: what cards/look.json says the cards name, read-only. */
function Published({ settings, rows }: { readonly settings: LanguageSettings; readonly rows: readonly LanguageRow[] }) {
  // A hidden language is left out, as the cards and the dashboard leave it out; the bars are against the largest listed.
  const listed = rows.filter((row) => row.place !== "hidden").slice(0, LIST_TOP);
  const largest = listed[0]?.share ?? 0;
  return (
    <>
      <Lead>
        The languages this site's cards name, as its last publish says: up to {namedCount(settings.top)}, each at least{" "}
        {percentText(settings.minShare)} of lines changed.
      </Lead>
      <ul aria-label="Languages" className="flex flex-col">
        {listed.map((row) => (
          <li
            key={row.name}
            className="grid grid-cols-[minmax(0,var(--container-language-name))_minmax(0,1fr)_var(--spacing-9)] items-center gap-5 border-t border-border py-4"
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

/** The ids of what each number does, which its field is read with. */
const TOP_ABOUT = "languages-top-about";
const SHARE_ABOUT = "languages-min-share-about";

/** On a draft: the two numbers, each language's checkbox, the hidden languages the year lacks, and the preview. */
function Editing({
  settings,
  rows,
  year,
  file,
  issues,
  onEdit,
  marking,
}: {
  readonly settings: LanguageSettings;
  /** The draft's problems the run would refuse, so a field the run refuses says so. */
  readonly issues: readonly Issue[];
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
  const hide = (name: string) => onEdit(hideEdits(settings.hide, name));
  const show = (name: string) => onEdit(showEdits(settings.hide, name));
  const refused = (key: string) =>
    issues.some((issue) => issue.path === `/languages/${key}` || issue.path.startsWith(`/languages/${key}/`));
  // Stop hiding takes its own row away, so focus moves on first: to the next Stop hiding, the one before, or the preview.
  const stops = useRef(new Map<string, HTMLButtonElement>());
  const previewBox = useRef<HTMLElement>(null);
  const stopHiding = (name: string, i: number) => {
    const next = elsewhere[i + 1] ?? elsewhere[i - 1];
    (next === undefined ? previewBox.current : stops.current.get(next))?.focus();
    show(name);
  };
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
        about={`How many the cards name before the rest go to Other, from ${LANGUAGES_TOP_RANGE.min} to ${LANGUAGES_TOP_RANGE.max}. ${CARD_LANGUAGES_NOTE}`}
        aboutId={TOP_ABOUT}
        yaml="languages.top"
        marks={<MarksFor name={NAMES.languagesTop} setting="languages-top" marking={marking} />}
      >
        <NumberField
          label={NAMES.languagesTop}
          value={String(settings.top)}
          describedBy={describedBy(marking, "languages-top")}
          aboutId={TOP_ABOUT}
          refused={refused("top")}
          parse={parseWhole}
          invalid={`Type a whole number from ${LANGUAGES_TOP_RANGE.min} to ${LANGUAGES_TOP_RANGE.max}.`}
          inputMode="numeric"
          onValue={(value) => onEdit([{ path: ["languages", "top"], value }])}
        />
      </Row>
      <Row
        name={NAMES.languagesMinShare}
        about={`A language below this share of lines changed goes to Other, from ${percentText(LANGUAGES_MIN_SHARE_RANGE.min)} to ${percentText(LANGUAGES_MIN_SHARE_RANGE.max)}.`}
        aboutId={SHARE_ABOUT}
        yaml="languages.minShare"
        marks={<MarksFor name={NAMES.languagesMinShare} setting="languages-min-share" marking={marking} />}
      >
        <NumberField
          label={NAMES.languagesMinShare}
          value={percentText(settings.minShare)}
          describedBy={describedBy(marking, "languages-min-share")}
          aboutId={SHARE_ABOUT}
          refused={refused("minShare")}
          parse={parsePercent}
          invalid={`Type a percentage from ${percentText(LANGUAGES_MIN_SHARE_RANGE.min)} to ${percentText(LANGUAGES_MIN_SHARE_RANGE.max)}, such as 1%.`}
          inputMode="decimal"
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
          {listed.map((row) => (
            <LanguageItem
              key={row.name}
              row={row}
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
            {elsewhere.map((name, i) => (
              <li key={name} className="flex items-center justify-between gap-4">
                <span className="type-label text-muted">{name}</span>
                <button
                  type="button"
                  ref={(button) => {
                    if (button === null) stops.current.delete(name);
                    else stops.current.set(name, button);
                  }}
                  aria-label={`Stop hiding ${name}`}
                  onClick={() => stopHiding(name, i)}
                  className={BUTTON}
                >
                  Stop hiding
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <section
        ref={previewBox}
        tabIndex={-1}
        aria-label="Preview"
        className="mt-2 flex flex-col gap-3 rounded-lg border border-border bg-card p-5"
      >
        <p className="type-label">Your cards will name</p>
        {names.length === 0 ? (
          <p className="type-caption text-muted">No languages yet.</p>
        ) : (
          <ul aria-label="Your cards will name" className="flex flex-wrap gap-2">
            {names.map((name) => (
              <li key={name} className="rounded-full bg-accent-soft px-3 type-caption text-accent-ink">
                {name}
              </li>
            ))}
          </ul>
        )}
        <p aria-live="polite" className="type-caption text-muted">
          {previewNote(names, unhidden, settings.hide)}
        </p>
      </section>
    </>
  );
}

/** One language with its checkbox, its share, what the draft does to it and where the cards put it. */
function LanguageItem({
  row,
  largest,
  settings,
  marking,
  onShow,
}: {
  readonly row: LanguageRow;
  readonly largest: number;
  readonly settings: LanguageSettings;
  readonly marking: Marking;
  readonly onShow: (on: boolean) => void;
}) {
  const kinds = kindsFor(
    marking.marks.filter((mark) => mark.item === row.name),
    ["languages-hide"],
  );
  const marksId = useId();
  const ticked = row.state === "shown" || row.state === "showing";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-border py-3 wide:grid-cols-[minmax(0,var(--container-language-name))_minmax(0,1fr)_var(--spacing-9)]">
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
            {row.state === "hiding" ? (
              <Caption>Still listed in the data file</Caption>
            ) : (
              <PlaceNote row={row} settings={settings} />
            )}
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
