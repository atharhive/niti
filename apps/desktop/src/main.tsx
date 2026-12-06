import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/inter-tight";
import "@fontsource-variable/inter";
import "@fontsource/fragment-mono";
import "@fontsource-variable/jetbrains-mono";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { MotionProvider } from "./shared/motion";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionProvider>
      <App />
    </MotionProvider>
  </StrictMode>,
);
