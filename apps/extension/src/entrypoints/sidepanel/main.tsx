import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SidePanelApp } from "./SidePanelApp";
import "./styles.css";

const container = document.getElementById("root");
if (!container) throw new Error("compress.sidepanel: #root not found");

createRoot(container).render(
  <StrictMode>
    <SidePanelApp />
  </StrictMode>,
);
