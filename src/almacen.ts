import { VACIA, aCopia, deCopia } from "./libreta";
import type { Libreta } from "./tipos";
import { hoy } from "./util";

// Todo vive en el propio móvil, en el almacenamiento del navegador.
const LUGAR = "mus-libreta";
const SIN_COPIA = "mus-sin-copia";

export function leer(): Libreta {
  const t = localStorage.getItem(LUGAR);
  return t ? deCopia(t) : VACIA;
}

export function escribir(l: Libreta): void {
  try {
    localStorage.setItem(LUGAR, aCopia(l));
  } catch {
    throw new Error("El móvil no ha dejado guardar. Libera espacio y prueba otra vez.");
  }
  // Pide al navegador que no borre estos datos aunque ande justo de espacio.
  void navigator.storage?.persist?.().catch(() => {});
}

/** Partidas apuntadas desde la última copia. */
export const sinCopia = (): number => Number(localStorage.getItem(SIN_COPIA) ?? 0);
export function contarSinCopia(n: number): void {
  try {
    localStorage.setItem(SIN_COPIA, String(n));
  } catch { /* es solo un recordatorio */ }
}

/** Abre el menú de compartir (WhatsApp, correo...) o, si no hay, descarga el archivo. */
export async function enviarCopia(l: Libreta): Promise<void> {
  // .txt y no .json: los navegadores no dejan compartir .json
  const archivo = new File([aCopia(l)], `libreta-de-mus-${hoy()}.txt`, { type: "text/plain" });
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: "Libreta de mus" });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // ha cerrado el menú
      descargar(archivo);
    }
  } else descargar(archivo);
  contarSinCopia(0);
}

function descargar(archivo: File): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(archivo);
  a.download = archivo.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
