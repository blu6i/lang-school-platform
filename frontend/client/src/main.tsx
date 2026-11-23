import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { configureAuthClient } from "@lang-school/shared";

import App from "./App";
import "./index.css";

configureAuthClient({
  portal: "cabinet",
  storageKey: "lang_school_cabinet_tokens",
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
