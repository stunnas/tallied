// The header's Theme menu, beside Background: the page in the system's scheme, or always light or dark (theme.ts).
// A round button with the theme's icon, opening a menu of the three with a check on the chosen one.
import { pickTheme, THEME_NAMES, THEMES, type Theme, useTheme } from "./theme.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";

const ICONS: Readonly<Record<Theme, string>> = {
  system: "M4 5h16v11H4zM9 20h6M12 16v4",
  light:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  dark: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z",
};

export function ThemeMenu() {
  const theme = useTheme();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Theme: ${THEME_NAMES[theme]}`}
        className="glass flex size-touch cursor-pointer items-center justify-center rounded-full text-text"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="size-5"
        >
          <path d={ICONS[theme]} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </DropdownMenuTrigger>
      <DropdownMenuContent label="Theme">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(next) => {
            const picked = THEMES.find((option) => option === next);
            if (picked !== undefined) pickTheme(picked);
          }}
        >
          {THEMES.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {THEME_NAMES[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
