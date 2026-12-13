import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { DemoContext } from "./api/workspace";
import "./styles/global.css";

const root = createRoot(document.getElementById("root")!);

async function start() {
  const useFixtures = import.meta.env.PUBLIC_DEMO ||
    (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === "true");
  const demo = useFixtures
    ? (await import("./mocks/adapter")).createDemo(window.localStorage)
    : undefined;
  demo?.current(); // Check access before rendering a storage-backed session.
  root.render(
    <StrictMode>
      <DemoContext.Provider value={demo}>
        <HashRouter>
          <App />
        </HashRouter>
      </DemoContext.Provider>
    </StrictMode>
  );
}

start().catch(() => root.render(
  <main role="alert">Unable to start ContinuityOS. Check browser storage and reload.</main>
));
