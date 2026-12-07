// The dashboard's entry: mounts the page into index.html's #root. Its styles, app.css, are compiled by Tailwind in
// scripts/build.ts, not imported here.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
