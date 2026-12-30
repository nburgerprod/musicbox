import "@fontsource-variable/fredoka";
import "./style.css";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";

createRoot(document.querySelector("#app")!).render(<App />);

// Offline support, after the first visit.
if (import.meta.env.PROD) navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
