import { useEffect, useRef, useState } from "react";

// Reconocimiento de voz del propio navegador (Chrome en Android, Safari en iPhone).
interface Reconocedor {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
const w = window as unknown as Record<string, (new () => Reconocedor) | undefined>;
const Clase = w.SpeechRecognition ?? w.webkitSpeechRecognition;

export const hayVoz = Boolean(Clase) && window.isSecureContext;

const MAXIMO = 3 * 60_000;

/** Algunos Android repiten la frase entera en cada resultado: si el nuevo ya incluye al anterior, lo sustituye. */
function unir(antes: string, nuevo: string): string {
  nuevo = nuevo.trim();
  return nuevo.toLowerCase().startsWith(antes.toLowerCase()) ? nuevo : `${antes} ${nuevo}`.trim();
}

export function useVoz(alFallar: (mensaje: string) => void) {
  const [escuchando, setEscuchando] = useState(false);
  const [texto, setTexto] = useState("");
  const rec = useRef<Reconocedor | null>(null);
  const actual = useRef("");

  function soltar() {
    const r = rec.current;
    rec.current = null;
    if (r) {
      r.onresult = r.onerror = r.onend = null;
      r.abort();
    }
    setEscuchando(false);
  }
  useEffect(() => soltar, []);

  function empezar() {
    if (!Clase) return;
    soltar();
    actual.current = "";
    setTexto("");
    const r = new Clase();
    rec.current = r;
    const inicio = Date.now();
    let previo = "";
    r.lang = "es-ES";
    r.continuous = false;
    r.interimResults = true;
    r.onresult = (e) => {
      const sesion = Array.from(e.results).reduce((t, x) => unir(t, x[0]?.transcript ?? ""), "");
      actual.current = `${previo} ${sesion}`.trim();
      setTexto(actual.current);
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      soltar();
      alFallar(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "El teléfono no deja usar el micrófono. Dale permiso a esta página, o escribe la frase."
          : "No se ha podido escuchar. Puede que falle la conexión. Prueba otra vez o escribe la frase.",
      );
    };
    // El navegador corta en cada pausa: se sigue escuchando hasta que se pulse «Ya está».
    r.onend = () => {
      if (rec.current !== r) return;
      previo = actual.current;
      if (Date.now() - inicio > MAXIMO) return soltar();
      try {
        r.start();
      } catch {
        soltar();
      }
    };
    try {
      r.start();
      setEscuchando(true);
    } catch {
      soltar();
      alFallar("No se ha podido abrir el micrófono. Prueba otra vez o escribe la frase.");
    }
  }

  function parar(): string {
    soltar();
    return actual.current;
  }

  return { escuchando, texto, empezar, parar };
}
