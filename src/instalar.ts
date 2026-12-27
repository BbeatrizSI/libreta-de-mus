import { useEffect, useState } from "react";

interface EventoInstalar extends Event {
  prompt(): Promise<unknown>;
}

// Chrome avisa una sola vez, al cargar: hay que guardar el evento aunque aún no haya nada en pantalla.
let evento: EventoInstalar | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  evento = e as EventoInstalar;
  avisar();
});
window.addEventListener("appinstalled", () => { evento = null; avisar(); });

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});

const instalada = () => matchMedia("(display-mode: standalone)").matches;
const esIphone = /iPhone|iPad/.test(navigator.userAgent);

/** `pedir` abre el diálogo de Android; en iPhone solo se puede explicar cómo hacerlo. */
export function useInstalar() {
  const [, refrescar] = useState(0);
  useEffect(() => {
    const f = () => refrescar((n) => n + 1);
    oyentes.add(f);
    return () => { oyentes.delete(f); };
  }, []);
  return {
    pedir: evento && !instalada() ? () => { void evento?.prompt(); evento = null; avisar(); } : null,
    explicarIphone: esIphone && !instalada(),
  };
}
