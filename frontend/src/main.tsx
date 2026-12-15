import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./estilos/tokens.css";
import "./estilos/base.css";
import App from "./App";
import { vigilarErrores } from "./lib/reportarError";

vigilarErrores();

// Para que la app del conductor abra sin señal (public/sw.js). En desarrollo no: estorbaría la recarga en caliente.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((e: unknown) => console.error("No se pudo registrar el service worker:", e));
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
