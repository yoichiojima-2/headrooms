import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

function start(restored: unknown) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App restored={restored} />
    </StrictMode>,
  );
}

/* As a Claude artifact, the page is reloaded whenever a new version is published.
   Claude then hands back the state the page gave it just before (see useHeadroom). */
const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data);
