// Cards (settings-cards.ts works it out): how every card looks, how the cards draw languages, and which trophies the
// profile card shows. On a draft, the look's pills and preset swatches, each language color of the owner's own, and the
// trophy shelf: every trophy drawn as the cards draw its badge, earned ones lit with their level, picked ones numbered,
// with the profile card's three places above it. Signed out, what cards/look.json publishes, read-only. Beside it, the
// profile card drawn by the Card studio's own renderer in the draft's look, with today's figures; its code rides in the
// studio's chunk, loaded when this section opens. Nothing here shows anything new, so nothing has a mark.

import {
  CARD_PRESETS,
  type DataFile,
  DEFAULTS,
  type LookFile,
  lookFile,
  SHOWN_TROPHIES,
  TROPHY_CARDS,
} from "@tallied/core";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { ICON_GRID, type IconShape, TROPHY_ICONS } from "@tallied/render-cards/trophy-icons";
import { type ComponentType, type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { presetTint } from "./backdrops.ts";
import { BUTTON, TEXT_LINK } from "./classes.ts";
import { pill } from "./pill.ts";
import {
  byPreset,
  type CardSettings,
  CHOICES,
  COLORS_WORDS,
  cardTrophies,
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
  pickTrophy,
  presetName,
  roomForColor,
  type ShelfTrophy,
  shelf,
  swapTrophies,
  trophiesEdit,
} from "./settings-cards.ts";
import type { Shown } from "./settings-draft.ts";
import type { YearLanguage } from "./settings-languages.ts";
import { Lead, NOT_PUBLISHED, type OnEdit, Row } from "./settings-sections.tsx";
import { useScheme } from "./theme.ts";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

/** The presets as the studio lists them: the default first, then by name. */
const PRESET_ORDER: readonly Preset[] = [
  DEFAULTS.cardPreset,
  ...CARD_PRESETS.filter((p) => p !== DEFAULTS.cardPreset).sort((a, b) =>
    presetName(a).localeCompare(presetName(b), "en"),
  ),
];

const TRACK = "segment-track inline-flex flex-wrap gap-1 justify-self-start rounded-full p-1";

/** The preview's component, from the studio's chunk once it has loaded. */
type Preview = ComponentType<{ readonly file: DataFile; readonly look: LookFile; readonly card: "profile" }>;

export function Cards({
  shown,
  file,
  year,
  look,
  login,
  onEdit,
  problem,
}: {
  readonly shown: Shown;
  readonly file: DataFile;
  /** The year's languages, largest first, which can take a color of their own. */
  readonly year: readonly YearLanguage[];
  /** cards/look.json as published, which signed out is what the section shows and the preview draws. */
  readonly look: LookFile | undefined;
  /** The login the profile card names. */
  readonly login: string;
  readonly onEdit: OnEdit;
  /** Why cards/look.json couldn't be read, signed out, or undefined while it's still being read. */
  readonly problem: string | undefined;
}) {
  const cards = shown.cards;
  // The draft's look as the run would publish it, for the preview; signed out, the published one.
  const drawn = useMemo(() => {
    if (cards === undefined) return undefined;
    if (!shown.editable || shown.languages === undefined) return look;
    return lookFile({ languages: shown.languages, cards: { ...cards, scoped: [] } }, login);
  }, [cards, shown.editable, shown.languages, look, login]);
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
          <Published cards={cards} file={file} />
        )}
      </div>
      <PreviewBox file={file} look={drawn} editable={shown.editable} />
    </div>
  );
}

/** The profile card in the look the section shows, drawn once the studio's chunk has loaded. */
function PreviewBox({
  file,
  look,
  editable,
}: {
  readonly file: DataFile;
  readonly look: LookFile | undefined;
  readonly editable: boolean;
}) {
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
  return (
    <figure className="order-first flex min-w-0 flex-col gap-3 roomy:sticky roomy:top-0 roomy:order-none">
      <figcaption className="type-label-mono text-muted uppercase">Preview</figcaption>
      {look === undefined ? null : Drawn !== undefined ? (
        <Drawn file={file} look={look} card="profile" />
      ) : (
        <p className="type-caption text-muted">
          {failed ? "The preview couldn't load. The Card studio shows every card." : "Drawing the preview…"}
        </p>
      )}
      <p className="type-caption text-muted">
        {editable
          ? "Your profile card in the draft's look, with today's figures: the next run draws it with its own."
          : "Your profile card as published."}
      </p>
    </figure>
  );
}

/** Signed out: what cards/look.json publishes, read-only. */
function Published({ cards, file }: { readonly cards: CardSettings; readonly file: DataFile }) {
  const own = Object.keys(cards.languageColorOverrides);
  const shownOnCard = cardTrophies(file, cards.trophies);
  const rows: [string, ReactNode][] = [
    ["Layout", LAYOUT_WORDS[cards.layout]],
    ["Preset", presetName(cards.preset)],
    ["Mode", MODE_WORDS[cards.mode]],
    ["Language colors", COLORS_WORDS[languageColorsOf(cards)]],
    ["Language marks", MARKS_WORDS[cards.languageMarks]],
    ["Logos", LOGOS_WORDS[cards.languageLogos]],
    ["Colors of your own", own.length === 0 ? "None" : own.join(", ")],
    [
      "Trophies on the profile card",
      shownOnCard.length === 0
        ? "None earned yet"
        : `${shownOnCard.join(", ")}${cards.trophies.length === 0 ? ", the highest earned" : ""}`,
    ],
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
  const colorsNow = languageColorsOf(cards);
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
        <ToggleGroup
          label="Layout"
          value={cards.layout}
          options={CHOICES.layout}
          onChange={(value) => onEdit([lookEdit("layout", value)])}
          className={TRACK}
        >
          {CHOICES.layout.map((layout) => (
            <TogglePill key={layout} value={layout}>
              {LAYOUT_WORDS[layout]}
            </TogglePill>
          ))}
        </ToggleGroup>
      </Row>
      <PresetPicker preset={cards.preset} onPick={(preset) => onEdit([lookEdit("preset", preset)])} />
      <Row name="Mode" about="Auto follows each reader's light or dark setting." yaml="cards.mode">
        <ToggleGroup
          label="Mode"
          value={cards.mode}
          options={CHOICES.mode}
          onChange={(value) => onEdit([lookEdit("mode", value)])}
          className={TRACK}
        >
          {CHOICES.mode.map((mode) => (
            <TogglePill key={mode} value={mode}>
              {MODE_WORDS[mode]}
            </TogglePill>
          ))}
        </ToggleGroup>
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
        <ToggleGroup
          label="Language colors"
          value={colorsNow}
          options={CHOICES.languageColors}
          onChange={(value) => onEdit(colorsEdits(cards, value))}
          className={TRACK}
        >
          {CHOICES.languageColors.map((choice) => (
            <TogglePill key={choice} value={choice}>
              {COLORS_WORDS[choice]}
            </TogglePill>
          ))}
        </ToggleGroup>
      </Row>
      <Row
        name="Language marks"
        about="A logo where the language has one, or a square in its color."
        yaml="cards.languageMarks"
      >
        <ToggleGroup
          label="Language marks"
          value={cards.languageMarks}
          options={CHOICES.languageMarks}
          onChange={(value) => onEdit([lookEdit("languageMarks", value)])}
          className={TRACK}
        >
          {CHOICES.languageMarks.map((marks) => (
            <TogglePill key={marks} value={marks}>
              {MARKS_WORDS[marks]}
            </TogglePill>
          ))}
        </ToggleGroup>
      </Row>
      <Row
        name="Logos"
        about="Some logo owners ask that theirs not be recolored. Keeping their colors draws those as they are, or black or white where the card takes the preset's colors."
        yaml="cards.languageLogos"
      >
        <ToggleGroup
          label="Logos"
          value={cards.languageLogos}
          options={CHOICES.languageLogos}
          onChange={(value) => onEdit([lookEdit("languageLogos", value)])}
          className={TRACK}
        >
          {CHOICES.languageLogos.map((logos) => (
            <TogglePill key={logos} value={logos}>
              {LOGOS_WORDS[logos]}
            </TogglePill>
          ))}
        </ToggleGroup>
      </Row>
      <OwnColors cards={cards} year={year} onEdit={onEdit} />
      <h3 className="pt-6 pb-2 type-title">Trophies on the profile card</h3>
      <TrophyShelf file={file} picked={cards.trophies} onPick={(picked) => onEdit([trophiesEdit(picked)])} />
    </>
  );
}

/** The twelve presets as swatches, one picked: native radios, so arrow keys move between them. */
function PresetPicker({ preset, onPick }: { readonly preset: Preset; readonly onPick: (preset: Preset) => void }) {
  const scheme = useScheme();
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-t border-border py-5">
      <legend className="float-left mb-3 flex w-full flex-col gap-2">
        <span className="type-label">Preset</span>
        <span className="type-caption text-muted">The cards' colors and type, each light and dark.</span>
        <code className="type-label-mono text-muted">cards.preset</code>
      </legend>
      <div className="grid clear-both grid-cols-2 gap-3 wide:grid-cols-4">
        {PRESET_ORDER.map((id) => {
          // The build's table of each preset's colors (PRESET_TINTS), so the token file stays out of this page.
          const tint = presetTint(id, scheme);
          return (
            <label
              key={id}
              className="flex min-h-touch cursor-pointer flex-col gap-2 rounded-md border border-border bg-card p-3 has-checked:border-text has-focus-visible:outline-2 has-focus-visible:outline-text"
            >
              <input
                type="radio"
                name={name}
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
                {id === preset ? <span className="type-caption text-muted">Chosen</span> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Colors of the owner's own: each language given one, with its color and Remove, then a language and color to add. */
function OwnColors({
  cards,
  year,
  onEdit,
}: {
  readonly cards: CardSettings;
  readonly year: readonly YearLanguage[];
  readonly onEdit: OnEdit;
}) {
  const own = Object.entries(cards.languageColorOverrides);
  const choices = colorChoices(year, cards);
  const [language, setLanguage] = useState("");
  const [color, setColor] = useState("#8ea2ff");
  const chosen = choices.includes(language) ? language : (choices[0] ?? "");
  const room = roomForColor(cards);
  return (
    <div className="flex flex-col gap-3 border-t border-border py-5">
      <span className="type-label">Colors of your own</span>
      <span className="type-caption text-muted">
        In place of the color the card would pick, still lightened or darkened to stand out on it.
      </span>
      <code className="type-label-mono text-muted">cards.languageColorOverrides</code>
      {own.length === 0 ? null : (
        <ul aria-label="Colors of your own" className="flex flex-col">
          {own.map(([name, value]) => (
            <li key={name} className="flex flex-wrap items-center gap-4 border-t border-border py-3">
              <span className="min-w-0 flex-1 type-label">{name}</span>
              <label className="flex items-center gap-3">
                <span className="sr-only">Color for {name}</span>
                <input
                  type="color"
                  value={value}
                  onChange={(event) => onEdit([overrideEdit(name, event.currentTarget.value)])}
                  className="h-touch w-touch cursor-pointer rounded-md border border-muted bg-card wide:h-tab wide:w-tab"
                />
                <code className="type-label-mono text-muted">{value}</code>
              </label>
              <button
                type="button"
                className={TEXT_LINK}
                aria-label={`Remove the color for ${name}`}
                onClick={() => onEdit([overrideEdit(name, undefined)])}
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
              value={color}
              onChange={(event) => setColor(event.currentTarget.value)}
              className="h-touch w-touch cursor-pointer rounded-md border border-muted bg-card wide:h-tab wide:w-tab"
            />
          </label>
          <button type="button" className={BUTTON} onClick={() => onEdit([overrideEdit(chosen, color)])}>
            Add {chosen}'s color
          </button>
        </div>
      )}
    </div>
  );
}

/** A trophy's badge, as the cards draw it: its icon in a rounded square, lit while earned. */
function Badge({
  id,
  earned,
  small = false,
}: {
  readonly id: string;
  readonly earned: boolean;
  readonly small?: boolean;
}) {
  const shapes: readonly IconShape[] = TROPHY_ICONS[id] ?? [];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center border-2 ${small ? "size-7 rounded-sm" : "size-8 rounded-md"} ${earned ? "border-accent text-accent" : "border-border text-muted"}`}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${ICON_GRID} ${ICON_GRID}`}
        className={small ? "size-5" : "size-6"}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {shapes.map((shape, i) =>
          "path" in shape ? (
            <path key={String(i)} d={shape.path} />
          ) : "circle" in shape ? (
            <circle key={String(i)} cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} />
          ) : (
            <rect
              key={String(i)}
              x={shape.rect[0]}
              y={shape.rect[1]}
              width={shape.rect[2]}
              height={shape.rect[3]}
              rx={shape.rect[4]}
            />
          ),
        )}
      </svg>
    </span>
  );
}

/** A trophy's level as tally marks: one stroke a level, the fifth across the four, lit up to its level. */
function Tally({ level, max }: { readonly level: number; readonly max: number }) {
  if (max <= 1) return null;
  const strokes = [3, 8, 13, 18].slice(0, Math.min(max, 4));
  return (
    <svg aria-hidden="true" viewBox="0 0 22 14" className="h-4 w-6">
      {strokes.map((x, i) => (
        <line
          key={x}
          x1={x}
          y1={2}
          x2={x}
          y2={12}
          strokeWidth={2}
          strokeLinecap="round"
          className={i < level ? "stroke-accent" : "stroke-border"}
        />
      ))}
      {max >= 5 ? (
        <line
          x1={1}
          y1={10}
          x2={20}
          y2={4}
          strokeWidth={2}
          strokeLinecap="round"
          className={level >= 5 ? "stroke-accent" : "stroke-border"}
        />
      ) : null}
    </svg>
  );
}

const PLACES = ["first", "second", "third"] as const;

/**
 * The trophy shelf: the profile card's three places, then every trophy by the card it belongs to. Choosing a trophy
 * puts it in the next empty place or takes it off; choosing a picked trophy's place and then another's swaps them.
 */
function TrophyShelf({
  file,
  picked,
  onPick,
}: {
  readonly file: DataFile;
  readonly picked: readonly string[];
  readonly onPick: (picked: readonly string[]) => void;
}) {
  const [earnedOnly, setEarnedOnly] = useState(false);
  const [moving, setMoving] = useState<number | undefined>(undefined);
  const [said, setSaid] = useState("");
  const all = useMemo(() => shelf(file, picked), [file, picked]);
  const byId = new Map(all.map((entry) => [entry.trophy.id, entry]));
  const earned = all.filter((entry) => entry.earned).length;
  const full = picked.length >= SHOWN_TROPHIES;
  const choose = (entry: ShelfTrophy) => {
    const next = pickTrophy(picked, entry.trophy.id);
    if (next === undefined) {
      setSaid(`Three are picked. Take one off to add ${entry.trophy.name}.`);
      return;
    }
    setMoving(undefined);
    setSaid(
      entry.place === undefined
        ? `${entry.trophy.name} is ${PLACES[next.length - 1]} on the card.`
        : `${entry.trophy.name} is off the card.`,
    );
    onPick(next);
  };
  const place = (i: number) => {
    if (moving === undefined) {
      setMoving(i);
      setSaid(`Choose another place to swap ${byId.get(picked[i] ?? "")?.trophy.name ?? "it"} with.`);
      return;
    }
    if (moving !== i) {
      const next = swapTrophies(picked, moving, i);
      setSaid(`Swapped: ${next.map((id) => byId.get(id)?.trophy.name ?? id).join(", ")}.`);
      onPick(next);
    } else setSaid("");
    setMoving(undefined);
  };
  return (
    <div className="flex flex-col gap-4 pb-5">
      <p className="type-caption text-muted">
        Pick up to three, in order. The card shows the ones you pick once they're earned; with none picked, it shows
        your three highest.
      </p>
      <code className="type-label-mono text-muted">cards.trophies</code>
      <ol aria-label="On your profile card" className="flex flex-wrap gap-3">
        {Array.from({ length: SHOWN_TROPHIES }, (_, i) => {
          const entry = byId.get(picked[i] ?? "");
          if (entry === undefined)
            return (
              <li
                key={`empty-${String(i)}`}
                className="flex h-touch items-center rounded-full border border-border border-dashed px-5 type-caption text-muted"
              >
                {i + 1}. Empty
              </li>
            );
          return (
            <li key={entry.trophy.id} className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={moving === i}
                aria-label={`${entry.trophy.name}, ${PLACES[i]}. Choose to swap it with another place.`}
                onClick={() => place(i)}
                className="flex h-touch cursor-pointer items-center gap-3 rounded-full border border-border bg-card py-1 pr-5 pl-1 type-label aria-pressed:border-text"
              >
                <Badge id={entry.trophy.id} earned={entry.earned} small />
                {i + 1}. {entry.trophy.name}
              </button>
              <button
                type="button"
                className={TEXT_LINK}
                aria-label={`Take ${entry.trophy.name} off the card`}
                onClick={() => choose(entry)}
              >
                Remove
              </button>
            </li>
          );
        })}
      </ol>
      <p role="status" className="type-caption text-muted">
        {said}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Trophies shown</legend>
          <button
            type="button"
            aria-pressed={!earnedOnly}
            className={pill(!earnedOnly, "px-4")}
            onClick={() => setEarnedOnly(false)}
          >
            All {all.length}
          </button>
          <button
            type="button"
            aria-pressed={earnedOnly}
            className={pill(earnedOnly, "px-4")}
            onClick={() => setEarnedOnly(true)}
          >
            Earned {earned}
          </button>
        </fieldset>
        {picked.length === 0 ? null : (
          <button
            type="button"
            className={TEXT_LINK}
            onClick={() => {
              setMoving(undefined);
              setSaid("None picked: the card shows your three highest.");
              onPick([]);
            }}
          >
            Clear: show my highest
          </button>
        )}
      </div>
      {TROPHY_CARDS.map((card) => {
        const entries = all.filter((entry) => entry.trophy.card === card && (!earnedOnly || entry.earned));
        if (entries.length === 0) return null;
        return (
          <section key={card} aria-label={`${CARD_TITLES[card]} trophies`} className="flex flex-col gap-2">
            <h4 className="type-label-mono text-muted uppercase">{CARD_TITLES[card]}</h4>
            <ul className="grid grid-cols-3 gap-2 wide:grid-cols-6">
              {entries.map((entry) => (
                <li key={entry.trophy.id} className="flex">
                  <button
                    type="button"
                    aria-pressed={entry.place !== undefined}
                    aria-disabled={full && entry.place === undefined}
                    onClick={() => choose(entry)}
                    className="relative flex w-full cursor-pointer flex-col items-center gap-2 rounded-md border border-border bg-card px-2 py-3 text-center aria-pressed:border-text aria-disabled:cursor-not-allowed"
                  >
                    {entry.place === undefined ? null : (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-text type-label-mono text-page"
                      >
                        {entry.place}
                      </span>
                    )}
                    <Badge id={entry.trophy.id} earned={entry.earned} />
                    {/* The name first, so a screen reader hears it first; the level shows above it. */}
                    <span className={`order-last type-caption ${entry.earned ? "text-text" : "text-muted"}`}>
                      {entry.trophy.name}
                    </span>
                    {entry.earned ? (
                      <>
                        <Tally level={entry.trophy.level} max={entry.trophy.maxLevel} />
                        <span className="sr-only">, {entry.level}</span>
                      </>
                    ) : (
                      <span className="type-caption text-muted">
                        <span className="sr-only">, </span>
                        {entry.level}
                      </span>
                    )}
                    {entry.place === undefined ? null : (
                      <span className="sr-only">, {PLACES[entry.place - 1]} on the card</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
