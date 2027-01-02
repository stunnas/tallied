// Cards (settings-cards.ts works it out): how every card looks, how the cards draw languages, and which trophies the
// profile card shows. On a draft, the look's pills and preset swatches, each language color of the owner's own, and
// the trophy shelf (settings-trophy-shelf.tsx). Signed out, what cards/look.json publishes, read-only. Beside it, the
// profile card: on a draft, drawn by the Card studio's own renderer in the draft's look with today's figures, its code
// in the studio's chunk, loaded when this section opens on a draft; signed out, the card the run published. Nothing
// here shows anything new, so nothing has a mark.

import { type DataFile, type LookFile, lookFile, MAX_LANGUAGE_COLOR_OVERRIDES, trophies } from "@tallied/core";
import { type ComponentType, useEffect, useMemo, useRef, useState } from "react";
import { presetTint } from "./backdrops.ts";
import { BUTTON, TEXT_LINK } from "./classes.ts";
import { PRESET_ORDER } from "./preset-names.ts";
import {
  byPreset,
  type CardSettings,
  CHOICES,
  COLORS_WORDS,
  colorChoices,
  colorsEdits,
  LAYOUT_WORDS,
  LOGOS_WORDS,
  languageColorsOf,
  lookEdit,
  MARKS_WORDS,
  MODE_WORDS,
  overrideEdit,
  type Preset,
  presetName,
  publishedTrophiesText,
  roomForColor,
  trophiesEdit,
} from "./settings-cards.ts";
import type { Shown } from "./settings-draft.ts";
import type { YearLanguage } from "./settings-languages.ts";
import { Lead, NOT_PUBLISHED, type OnEdit, Row } from "./settings-sections.tsx";
import { TrophyShelf } from "./settings-trophy-shelf.tsx";
import { cardUrl, here, published } from "./site.ts";
import { useScheme } from "./theme.ts";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

/**
 * A pill track: its pills in a grid below the wide breakpoint, one rounded track beside a pointer. A pill's label
 * doesn't wrap, so a pair with long labels stacks one to a row below the wide breakpoint, where the narrowest phones
 * can't fit them side by side.
 */
const track = (pills: number, long: boolean) =>
  `segment-track grid ${long ? "grid-cols-1" : pills === 3 ? "grid-cols-3" : "grid-cols-2"} gap-1 justify-self-start rounded-lg p-1 wide:inline-flex wide:rounded-full`;

/** The preview's component, from the studio's chunk once it has loaded. */
type Preview = ComponentType<{ readonly file: DataFile; readonly look: LookFile; readonly card: "profile" }>;

export function Cards({
  shown,
  file,
  year,
  login,
  onEdit,
  problem,
}: {
  readonly shown: Shown;
  readonly file: DataFile;
  /** The year's languages, largest first, which can take a color of their own. */
  readonly year: readonly YearLanguage[];
  /**
   * The login the profile card names, as the published look file has it, or the site's owner; undefined when neither
   * is known, as on a site away from github.io whose look file couldn't be read: then there's no preview to draw.
   */
  readonly login: string | undefined;
  readonly onEdit: OnEdit;
  /** Why cards/look.json couldn't be read, signed out, or undefined while it's still being read. */
  readonly problem: string | undefined;
}) {
  const cards = shown.cards;
  // The draft's look as the run would publish it, for the preview.
  const drawn = useMemo(() => {
    if (cards === undefined || !shown.editable || shown.languages === undefined || login === undefined)
      return undefined;
    return lookFile({ languages: shown.languages, cards: { ...cards, scoped: [] } }, login);
  }, [cards, shown.editable, shown.languages, login]);
  // Core's reading of every trophy depends on the file alone.
  const all = useMemo(() => trophies(file), [file]);
  if (cards === undefined)
    return (
      <>
        <Lead>How this site's cards look, as its last publish drew them.</Lead>
        <p className="border-t border-border py-5 type-caption text-muted">
          {problem === undefined ? "Reading cards/look.json" : `${NOT_PUBLISHED}: ${problem}`}
        </p>
      </>
    );
  return (
    <div className="grid grid-cols-1 items-start gap-6 roomy:grid-cols-[minmax(0,1fr)_minmax(0,var(--container-card-narrow))]">
      <div className="flex min-w-0 flex-col">
        {shown.editable ? (
          <Editing cards={cards} file={file} year={year} onEdit={onEdit} />
        ) : (
          <Published cards={cards} trophiesShown={publishedTrophiesText(all, cards.trophies)} />
        )}
      </div>
      {/* On a phone the preview comes first, as the approved board draws it; beside the controls where there's room. */}
      <figure className="order-first flex min-w-0 flex-col gap-3 roomy:sticky roomy:top-0 roomy:order-none">
        <figcaption className="type-label-mono text-muted uppercase">Preview</figcaption>
        {shown.editable ? (
          drawn === undefined ? (
            <p className="type-caption text-muted">No preview: the account the card names isn't known here.</p>
          ) : (
            <DraftPreview file={file} look={drawn} />
          )
        ) : (
          <img
            src={published(cardUrl(here(), "profile", "narrow"), file.generatedAt).href}
            alt="Your profile card as published"
            className="block h-auto w-full max-w-card-narrow"
          />
        )}
        <p className="type-caption text-muted">
          {shown.editable
            ? "Your profile card in the draft's look, with today's figures: the next run draws it with its own."
            : "Your profile card as published."}
        </p>
      </figure>
    </div>
  );
}

/** The profile card in the draft's look, drawn once the studio's chunk has loaded, which it asks for on a draft only. */
function DraftPreview({ file, look }: { readonly file: DataFile; readonly look: LookFile }) {
  const [Drawn, setDrawn] = useState<Preview | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    import("./studio.tsx")
      .then((studio) => {
        if (current) setDrawn(() => studio.CardPreview);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, []);
  if (Drawn !== undefined) return <Drawn file={file} look={look} card="profile" />;
  return (
    <p role="status" className="type-caption text-muted">
      {failed ? "The preview couldn't load. The Card studio shows every card." : "Drawing the preview…"}
    </p>
  );
}

/** Signed out: what cards/look.json publishes, read-only. */
function Published({ cards, trophiesShown }: { readonly cards: CardSettings; readonly trophiesShown: string }) {
  const own = Object.keys(cards.languageColorOverrides);
  const rows: readonly (readonly [string, string])[] = [
    ["Layout", LAYOUT_WORDS[cards.layout]],
    ["Preset", presetName(cards.preset)],
    ["Mode", MODE_WORDS[cards.mode]],
    ["Language colors", COLORS_WORDS[languageColorsOf(cards)]],
    ["Language marks", MARKS_WORDS[cards.languageMarks]],
    ["Logos", LOGOS_WORDS[cards.languageLogos]],
    ["Colors of your own", own.length === 0 ? "None" : own.join(", ")],
    ["Trophies on the profile card", trophiesShown],
  ];
  return (
    <>
      <Lead>How this site's cards look, as its last publish drew them.</Lead>
      <dl className="flex flex-col">
        {rows.map(([name, value]) => (
          <div
            key={name}
            className="grid grid-cols-1 gap-2 border-t border-border py-4 wide:grid-cols-[minmax(0,var(--container-language-name))_minmax(0,1fr)] wide:gap-5"
          >
            <dt className="type-label text-muted">{name}</dt>
            <dd className="type-label">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-col gap-2 rounded-lg border border-border bg-card p-5">
        <p className="type-label">Sign in to change the cards</p>
        <p className="type-caption text-muted">Or try other looks in the Card studio without saving anything.</p>
      </div>
    </>
  );
}

/** One of the look's plain settings as a pill track. */
function Pills<T extends string>({
  label,
  value,
  options,
  words,
  long = false,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly words: Readonly<Record<T, string>>;
  /** Whether its labels are too long to sit side by side on the narrowest phones. */
  readonly long?: boolean;
  readonly onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      className={track(options.length, long)}
    >
      {options.map((option) => (
        <TogglePill key={option} value={option}>
          {words[option]}
        </TogglePill>
      ))}
    </ToggleGroup>
  );
}

/** On a draft: the look, how languages are drawn, and the trophy shelf. */
function Editing({
  cards,
  file,
  year,
  onEdit,
}: {
  readonly cards: CardSettings;
  readonly file: DataFile;
  readonly year: readonly YearLanguage[];
  readonly onEdit: OnEdit;
}) {
  return (
    <>
      <Lead>
        How every card looks. It changes how published figures are drawn, not what's shown, so nothing here waits for
        approval. The Card studio tries other looks.
      </Lead>
      <h3 className="pt-3 pb-2 type-title">Look</h3>
      <Row
        name="Layout"
        about="Signal puts one big number up front, Instrument a grid, Ledger ruled rows."
        yaml="cards.layout"
      >
        <Pills
          label="Layout"
          value={cards.layout}
          options={CHOICES.layout}
          words={LAYOUT_WORDS}
          onChange={(value) => onEdit([lookEdit("layout", value)])}
        />
      </Row>
      <PresetPicker preset={cards.preset} onPick={(preset) => onEdit([lookEdit("preset", preset)])} />
      <Row name="Mode" about="Auto follows each reader's light or dark setting." yaml="cards.mode">
        <Pills
          label="Mode"
          value={cards.mode}
          options={CHOICES.mode}
          words={MODE_WORDS}
          onChange={(value) => onEdit([lookEdit("mode", value)])}
        />
      </Row>
      <h3 className="pt-6 pb-2 type-title">Languages on the cards</h3>
      <p className="pb-3 type-caption text-muted">
        Which languages the cards name is in the Languages section. Here is how they're drawn.
      </p>
      <Row
        name="Language colors"
        about={`Each language in its own color, or in the preset's chart colors. Left out, ${presetName(cards.preset)} takes ${COLORS_WORDS[byPreset(cards.preset)].toLowerCase()}.`}
        yaml="cards.languageColors"
      >
        <Pills
          label="Language colors"
          value={languageColorsOf(cards)}
          options={CHOICES.languageColors}
          words={COLORS_WORDS}
          long
          onChange={(value) => onEdit(colorsEdits(cards, value))}
        />
      </Row>
      <Row
        name="Language marks"
        about="A logo where the language has one, or a square in its color."
        yaml="cards.languageMarks"
      >
        <Pills
          label="Language marks"
          value={cards.languageMarks}
          options={CHOICES.languageMarks}
          words={MARKS_WORDS}
          onChange={(value) => onEdit([lookEdit("languageMarks", value)])}
        />
      </Row>
      <Row
        name="Logos"
        about="Some logo owners ask that theirs not be recolored. Keeping their colors draws those as they are, or black or white where the card takes the preset's colors."
        yaml="cards.languageLogos"
      >
        <Pills
          label="Logos"
          value={cards.languageLogos}
          options={CHOICES.languageLogos}
          words={LOGOS_WORDS}
          long
          onChange={(value) => onEdit([lookEdit("languageLogos", value)])}
        />
      </Row>
      <OwnColors cards={cards} year={year} onEdit={onEdit} />
      <h3 className="pt-6 pb-2 type-title">Trophies on the profile card</h3>
      <TrophyShelf file={file} picked={cards.trophies} onPick={(picked) => onEdit([trophiesEdit(picked)])} />
    </>
  );
}

/**
 * The twelve presets as swatches, one picked: native radios, so arrow keys move between them. Each swatch is the
 * preset's page color with its accent and play color, from the build's table (PRESET_TINTS), which keeps the token
 * file out of this page; the Card studio's swatch reads the token file itself.
 */
function PresetPicker({ preset, onPick }: { readonly preset: Preset; readonly onPick: (preset: Preset) => void }) {
  const scheme = useScheme();
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-t border-border py-5">
      <legend className="float-left mb-3 flex w-full flex-col gap-2">
        <span className="type-label">Preset</span>
        <span className="type-caption text-muted">The cards' colors and type, each light and dark.</span>
        <code className="type-label-mono text-muted">cards.preset</code>
      </legend>
      <div className="clear-both grid grid-cols-2 gap-3 wide:grid-cols-4">
        {PRESET_ORDER.map((id) => {
          const tint = presetTint(id, scheme);
          return (
            <label
              key={id}
              className="flex min-h-touch cursor-pointer flex-col gap-2 rounded-md border border-border bg-card p-3 has-checked:border-text has-focus-visible:outline-2 has-focus-visible:outline-accent has-focus-visible:outline-offset-(--spacing-1)"
            >
              <input
                type="radio"
                name="cards-preset"
                value={id}
                checked={id === preset}
                onChange={() => onPick(id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="flex h-7 items-end gap-1 rounded-sm px-3 pb-2"
                style={{ background: tint?.page }}
              >
                <span className="block h-5 w-3 rounded-sm" style={{ background: tint?.accent }} />
                <span className="block h-4 w-3 rounded-sm" style={{ background: tint?.play }} />
              </span>
              <span className="flex items-baseline justify-between gap-2">
                <span className="type-label">{presetName(id)}</span>
                {id === preset ? (
                  // The radio says it's checked; this is for the eye.
                  <span aria-hidden="true" className="type-caption text-muted">
                    Chosen
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * A color picker that edits the draft once the picker closes (its native change event), not on every step of a drag,
 * which would redraw the preview all the way; it shows the color being picked meanwhile.
 */
function ColorInput({
  label,
  value,
  onColor,
  inputRef,
}: {
  readonly label: string;
  readonly value: string;
  readonly onColor: (color: string) => void;
  readonly inputRef?: (input: HTMLInputElement | null) => void;
}) {
  const [picking, setPicking] = useState(value);
  const [from, setFrom] = useState(value);
  if (value !== from) {
    setFrom(value);
    setPicking(value);
  }
  const input = useRef<HTMLInputElement | null>(null);
  const commit = useRef(onColor);
  commit.current = onColor;
  useEffect(() => {
    const element = input.current;
    if (element === null) return;
    const changed = () => commit.current(element.value);
    element.addEventListener("change", changed);
    return () => element.removeEventListener("change", changed);
  }, []);
  return (
    <label className="flex items-center gap-3">
      <span className="sr-only">{label}</span>
      <input
        ref={(element) => {
          input.current = element;
          inputRef?.(element);
        }}
        type="color"
        value={picking}
        onChange={(event) => setPicking(event.currentTarget.value)}
        className="h-touch w-touch cursor-pointer rounded-md border border-muted bg-card wide:h-tab wide:w-tab"
      />
      <code className="type-label-mono text-muted">{picking}</code>
    </label>
  );
}

/**
 * Colors of the owner's own: each language given one, with its color and Remove, then a language and color to add.
 * Remove and the last Add take their own control away, so focus moves on to one that stays.
 */
function OwnColors({
  cards,
  year,
  onEdit,
}: {
  readonly cards: CardSettings;
  readonly year: readonly YearLanguage[];
  readonly onEdit: OnEdit;
}) {
  const scheme = useScheme();
  const own = Object.entries(cards.languageColorOverrides);
  const choices = colorChoices(year, cards);
  const [language, setLanguage] = useState("");
  // A new color starts at the preset's accent, from the build's table, until one is picked.
  const [color, setColor] = useState<string | undefined>(undefined);
  const start = color ?? presetTint(cards.preset, scheme)?.accent ?? "#000000";
  const chosen = choices.includes(language) ? language : (choices[0] ?? "");
  const room = roomForColor(cards);
  const removes = useRef(new Map<string, HTMLButtonElement>());
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const picker = useRef<HTMLSelectElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // The color just added, whose input takes focus once its row is drawn, when the adder goes with it.
  const [added, setAdded] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (added === undefined) return;
    const input = inputs.current.get(added);
    if (input === undefined) return;
    input.focus();
    setAdded(undefined);
  }, [added]);
  const remove = (name: string, i: number) => {
    const next = own[i + 1]?.[0] ?? own[i - 1]?.[0];
    const to = next === undefined ? undefined : removes.current.get(next);
    (to ?? picker.current ?? box.current)?.focus();
    onEdit([overrideEdit(name, undefined)]);
  };
  const add = () => {
    // The adder goes once this was the last language, or the file is then full.
    const last = choices.length === 1 || own.length + 1 >= MAX_LANGUAGE_COLOR_OVERRIDES;
    if (last) setAdded(chosen);
    onEdit([overrideEdit(chosen, start)]);
  };
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-3 border-t border-border py-5 outline-none">
      <span className="type-label">Colors of your own</span>
      <span className="type-caption text-muted">
        In place of the color the card would pick, still lightened or darkened to stand out on it.
      </span>
      <code className="type-label-mono text-muted">cards.languageColorOverrides</code>
      {own.length === 0 ? null : (
        <ul aria-label="Colors of your own" className="flex flex-col">
          {own.map(([name, value], i) => (
            <li key={name} className="flex flex-wrap items-center gap-4 border-t border-border py-3">
              <span className="min-w-0 flex-1 type-label">{name}</span>
              <ColorInput
                label={`Color for ${name}`}
                value={value}
                onColor={(next) => onEdit([overrideEdit(name, next)])}
                inputRef={(input) => {
                  if (input === null) inputs.current.delete(name);
                  else inputs.current.set(name, input);
                }}
              />
              <button
                type="button"
                ref={(button) => {
                  if (button === null) removes.current.delete(name);
                  else removes.current.set(name, button);
                }}
                className={TEXT_LINK}
                aria-label={`Remove the color for ${name}`}
                onClick={() => remove(name, i)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {choices.length === 0 || !room ? null : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-2">
            <span className="type-label-mono text-muted uppercase">Language</span>
            <select
              ref={picker}
              value={chosen}
              onChange={(event) => setLanguage(event.currentTarget.value)}
              className="h-touch rounded-md border border-muted bg-card px-4 type-label text-text wide:h-tab"
            >
              {choices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            <span className="type-label-mono text-muted uppercase">Color</span>
            <input
              type="color"
              value={start}
              onChange={(event) => setColor(event.currentTarget.value)}
              className="h-touch w-touch cursor-pointer rounded-md border border-muted bg-card wide:h-tab wide:w-tab"
            />
          </label>
          <button type="button" className={BUTTON} onClick={add}>
            Add {chosen}'s color
          </button>
        </div>
      )}
    </div>
  );
}
