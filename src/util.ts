import type { Borrador, Lado, Partida } from "./tipos";

export const mensaje = (e: unknown) => (e instanceof Error ? e.message : "Algo ha fallado. Prueba otra vez.");

const dos = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const hoy = () => iso(new Date());

export function fechaBonita(f: string): string {
  const d = new Date(f + "T12:00:00");
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  if (f === hoy()) return "Hoy";
  if (f === iso(ayer)) return "Ayer";
  const s = d.toLocaleDateString("es-ES", {
    weekday: "long", day: "numeric", month: "long",
    ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const veces = (n: number, uno: string, muchos: string) => `${n} ${n === 1 ? uno : muchos}`;

export const otro = (l: Lado): Lado => (l === "a" ? "b" : "a");

export const vacia = (): Borrador => ({
  a: [{ id: null, oido: null }, { id: null, oido: null }],
  b: [{ id: null, oido: null }, { id: null, oido: null }],
  puntos_a: null, puntos_b: null, ganador: null,
});

export const aBorrador = (p: Partida): Borrador => ({
  ...p,
  a: p.a.map((id) => ({ id, oido: null })),
  b: p.b.map((id) => ({ id, oido: null })),
});

/** Lo que falta para poder guardar, o null si está completa. */
export function falta(b: Borrador): string | null {
  const n = [...b.a, ...b.b].filter((h) => h.id === null).length;
  if (n) return n === 1 ? "Falta un jugador" : `Faltan ${n} jugadores`;
  if (!b.ganador) return "Falta quién ganó";
  return null;
}
