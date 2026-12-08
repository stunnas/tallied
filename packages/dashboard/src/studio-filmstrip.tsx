// The Card studio's filmstrip: every card the run draws, small and in the chosen look, with its name, the one on the
// stage outlined and the others gray. Each is a button with aria-pressed in a fieldset named Card; the images are only
// pictures of the cards (alt=""), since each button already says which card it is. Beside a pointer every card
// shares one row; on a phone the strip scrolls sideways.
import type { DrawnCardName } from "@tallied/render-cards/spec";
import { CARD_TITLES } from "@tallied/render-cards/titles";

export function Filmstrip({
  cards,
  card,
  thumbs,
  onChange,
}: {
  readonly cards: readonly DrawnCardName[];
  readonly card: DrawnCardName;
  readonly thumbs: ReadonlyMap<DrawnCardName, string>;
  readonly onChange: (card: DrawnCardName) => void;
}) {
  return (
    <fieldset
      data-scrolls-sideways
      className="-mx-5 flex min-w-0 shrink-0 gap-5 overflow-x-auto border-t border-border px-5 pt-5 pb-3 wide:mx-0 wide:grid wide:auto-cols-fr wide:grid-flow-col wide:overflow-visible wide:px-0"
    >
      <legend className="sr-only">Card</legend>
      {cards.map((name) => {
        const chosen = name === card;
        const thumb = thumbs.get(name);
        return (
          <button
            key={name}
            type="button"
            aria-pressed={chosen}
            onClick={() => onChange(name)}
            className="flex w-thumb-width shrink-0 cursor-pointer flex-col items-start gap-3 wide:w-auto wide:min-w-0"
          >
            <span
              className={`block h-thumb-height w-full overflow-hidden rounded-md border border-border bg-card ${
                chosen ? "outline-2 outline-offset-(--spacing-1) outline-accent" : "thumb-dimmed"
              }`}
            >
              {thumb === undefined ? null : <img src={thumb} alt="" className="block h-auto w-full" />}
            </span>
            {/* One line, cut short if it must be, so a long name never widens its card or pushes the row. */}
            <span className={`max-w-full truncate type-label ${chosen ? "text-text" : "text-muted"}`}>
              {CARD_TITLES[name]}
            </span>
          </button>
        );
      })}
    </fieldset>
  );
}
