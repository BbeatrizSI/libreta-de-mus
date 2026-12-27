// Preferencia de cada móvil: no va en las copias.
const LUGAR = "mus-letra";

export const TAMANOS = [
  { id: "medio", nombre: "Medio", px: 16 },
  { id: "grande", nombre: "Grande", px: 19 },
] as const;
export type Tamano = (typeof TAMANOS)[number]["id"];

export function leerLetra(): Tamano {
  try {
    return TAMANOS.find((t) => t.id === localStorage.getItem(LUGAR))?.id ?? "grande";
  } catch {
    return "grande";
  }
}

export function ponerLetra(id: Tamano): void {
  // En % para respetar a quien ya tenga la letra agrandada en el navegador.
  document.documentElement.style.fontSize = `${(100 * TAMANOS.find((t) => t.id === id)!.px) / 16}%`;
  try {
    localStorage.setItem(LUGAR, id);
  } catch { /* vale hasta que se cierre la app */ }
}
