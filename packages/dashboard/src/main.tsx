// The dashboard's entry: mounts the page into index.html's #root. Its styles, app.css, are compiled by Tailwind in
// scripts/build.ts, not imported here.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";
import { takeSignIn, thisBrowser } from "./sign-in.ts";
import { startTheme } from "./theme.ts";

// The theme this browser picked goes on before the first render, so the page draws in it from the start.
startTheme();
// A sign-in the Worker just sent back leaves the address at once, before anything else runs (sign-in.ts).
const taken = takeSignIn(thisBrowser());

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <App signedIn={taken} />
    </StrictMode>,
  );
}
