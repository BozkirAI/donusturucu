import { render } from "preact";
import "./index.css";
import { App } from "./App";
import { registerServiceWorker } from "./lib/pwa";

const rootEl = document.getElementById("root");
if (rootEl) {
  render(<App />, rootEl);
}

// Lift zero-flash boot ink curtain cleanly after first frame
requestAnimationFrame(() => {
  const curtain = document.getElementById("boot-curtain");
  if (!curtain) return;
  curtain.setAttribute("data-ready", "true");
  setTimeout(() => {
    curtain.remove();
  }, 520);
});

registerServiceWorker();
