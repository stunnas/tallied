// The deck's pill buttons: its tabs and the Trophies tab's filter chips. Selected or pressed, a pill is filled with the
// text color; otherwise it's glass. At least the touch height on phones, the tab height beside a pointer.

export const pill = (on: boolean, padding: "px-4" | "px-5" = "px-5") =>
  `h-touch shrink-0 cursor-pointer whitespace-nowrap rounded-full ${padding} type-label wide:h-tab ${on ? "border border-text bg-text text-page" : "glass text-text"}`;
