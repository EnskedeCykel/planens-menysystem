import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Screen } from "./Screen";
import "./styles.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {location.pathname === "/screen" ? <Screen /> : <App />}
  </React.StrictMode>,
);
