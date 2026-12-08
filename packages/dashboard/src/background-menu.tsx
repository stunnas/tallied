// The header's Background menu, on every page: the page's glow or an animated background (backdrops.ts). A button
// with the chosen one's name beside a pointer, its icon alone on a phone, opening a menu of the choices with a check
// on the chosen one; the arrow keys, typing a name, Enter and Escape work in it (Radix's dropdown menu).
import { BACKDROP_NAMES, BACKDROPS, type Backdrop, isBackdrop } from "./backdrops.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";

export function BackgroundMenu({
  value,
  onChange,
}: {
  readonly value: Backdrop;
  readonly onChange: (backdrop: Backdrop) => void;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Background: ${BACKDROP_NAMES[value]}`}
        className="glass flex h-touch min-w-touch cursor-pointer items-center justify-center gap-3 rounded-full px-3 type-label text-text wide:px-5"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="size-5"
        >
          <path d="m12 3 9 5-9 5-9-5 9-5Z" strokeLinejoin="round" />
          <path d="m3 13 9 5 9-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="hidden wide:inline">{BACKDROP_NAMES[value]}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent label="Background">
        <DropdownMenuLabel>Background</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            if (isBackdrop(next)) onChange(next);
          }}
        >
          {BACKDROPS.map((backdrop) => (
            <DropdownMenuRadioItem key={backdrop} value={backdrop}>
              {BACKDROP_NAMES[backdrop]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
