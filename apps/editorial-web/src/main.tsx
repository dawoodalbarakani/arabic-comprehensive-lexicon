import React from "react";
import { createRoot } from "react-dom/client";
import "@carbon/react/css/styles.css";
import "./styles.scss";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
