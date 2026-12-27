/** Cambios sobre la libreta. Cada función devuelve una nueva; guardarla es cosa de almacen.ts. */
import { normalizar } from "./interprete.ts";
import type { Borrador, Jugador, Lado, Libreta, Partida } from "./tipos.ts";

const nuevoId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
const limpio = (s: string, max: number) => s.trim().replace(/\s+/g, " ").slice(0, max);
const igual = (a: string, b: string) => normalizar(a) === normalizar(b);

export const VACIA: Libreta = { jugadores: [], partidas: [] };

const ordenar = (js: Jugador[]) =>
  [...js].sort((x, y) => Number(y.soy_yo) - Number(x.soy_yo) || x.nombre.localeCompare(y.nombre, "es"));

function nombreValido(l: Libreta, nombre: string, salvo?: string): string {
  const n = limpio(nombre, 30);
  if (!n) throw new Error("Falta el nombre");
  const repetido = l.jugadores.find((j) => j.activo && j.id !== salvo && igual(j.nombre, n));
  if (repetido) throw new Error(`Ya hay un ${repetido.nombre}. Ponle apellido o mote para distinguirlos.`);
  return n;
}

export function anadirJugador(l: Libreta, nombre: string): Libreta {
  const n = nombreValido(l, nombre);
  // Si ya existió y se quitó, vuelve con sus partidas.
  const antiguo = l.jugadores.find((j) => !j.activo && igual(j.nombre, n));
  const jugadores = antiguo
    ? l.jugadores.map((j) => (j === antiguo ? { ...j, activo: true } : j))
    : [...l.jugadores, { id: nuevoId(), nombre: n, soy_yo: false, activo: true, alias: [] }];
  return { ...l, jugadores: ordenar(jugadores) };
}

export function cambiarJugador(l: Libreta, id: string, c: { nombre: string; alias: string[] }): Libreta {
  const nombre = nombreValido(l, c.nombre, id);
  const sin = { ...l, jugadores: ordenar(l.jugadores.map((j) => (j.id === id ? { ...j, nombre, alias: [] } : j))) };
  return c.alias.slice(0, 30).reduce((x, t) => anadirAlias(x, id, t), sin);
}

export const llevaLaLibreta = (l: Libreta, id: string): Libreta =>
  ({ ...l, jugadores: ordenar(l.jugadores.map((j) => ({ ...j, soy_yo: j.id === id }))) });

export function quitarJugador(l: Libreta, id: string): Libreta {
  const haJugado = l.partidas.some((p) => p.a.includes(id) || p.b.includes(id));
  return {
    ...l,
    jugadores: haJugado
      ? l.jugadores.map((j) => (j.id === id ? { ...j, activo: false, soy_yo: false } : j))
      : l.jugadores.filter((j) => j.id !== id),
  };
}

function anadirAlias(l: Libreta, id: string, texto: string): Libreta {
  const t = limpio(texto, 40);
  if (!t || l.jugadores.some((j) => [j.nombre, ...j.alias].some((x) => igual(x, t)))) return l;
  return { ...l, jugadores: l.jugadores.map((j) => (j.id === id ? { ...j, alias: [...j.alias, t] } : j)) };
}

function comprobar(p: Omit<Partida, "id">, conocidos: Set<string>): void {
  const cuatro = [...p.a, ...p.b];
  if (p.a.length !== 2 || cuatro.length !== 4 || new Set(cuatro).size !== 4 || !cuatro.every((x) => conocidos.has(x)))
    throw new Error("Hacen falta cuatro jugadores distintos");
  if (p.ganador !== "a" && p.ganador !== "b") throw new Error("Falta saber quién ganó");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha) || Number.isNaN(Date.parse(p.fecha))) throw new Error("Fecha no válida");
  const { puntos_a: x, puntos_b: y } = p;
  if (x === null && y === null) return; // se puede apuntar solo quién ganó
  if (![x, y].every((n) => Number.isInteger(n) && n! >= 0 && n! <= 99) || x === y || x! > y! !== (p.ganador === "a"))
    throw new Error("El resultado no cuadra con quién ganó");
}

function aPartida(l: Libreta, id: string, fecha: string, b: Borrador): Partida {
  const p = {
    id, fecha, a: b.a.map((h) => h.id ?? ""), b: b.b.map((h) => h.id ?? ""),
    puntos_a: b.puntos_a, puntos_b: b.puntos_b, ganador: b.ganador as Lado,
  };
  comprobar(p, new Set(l.jugadores.map((j) => j.id)));
  return p;
}

export function apuntar(l: Libreta, fecha: string, borradores: Borrador[]): Libreta {
  const con = { ...l, partidas: [...l.partidas, ...borradores.map((b) => aPartida(l, nuevoId(), fecha, b))] };
  // Lo que el teléfono oyó mal y se corrigió a mano se recuerda para la próxima.
  return borradores.flatMap((b) => [...b.a, ...b.b])
    .reduce((x, h) => (h.id && h.oido && h.oido !== "yo" ? anadirAlias(x, h.id, h.oido) : x), con);
}

export const corregirPartida = (l: Libreta, id: string, fecha: string, b: Borrador): Libreta =>
  ({ ...l, partidas: l.partidas.map((p) => (p.id === id ? aPartida(l, id, fecha, b) : p)) });

export const borrarPartida = (l: Libreta, id: string): Libreta =>
  ({ ...l, partidas: l.partidas.filter((p) => p.id !== id) });

/** De la más reciente a la más antigua. */
export const recientes = (l: Libreta, desde = ""): Partida[] =>
  l.partidas.filter((p) => p.fecha >= desde).reverse().sort((x, y) => (x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : 0));

// ---------------------------------------------------------------- copias

const MARCA = "libreta-de-mus";

export const aCopia = (l: Libreta): string => JSON.stringify({ app: MARCA, version: 1, ...l }, null, 1);

/** Lee una copia comprobándolo todo: si algo no cuadra, no se toca lo que hay. */
export function deCopia(texto: string): Libreta {
  let d;
  try {
    d = JSON.parse(texto.replace(/^\uFEFF/, ""));
  } catch {
    d = null;
  }
  if (d?.app !== MARCA) throw new Error("Ese archivo no es una copia de la Libreta de mus.");
  if (d.version !== 1) throw new Error("La copia es de una versión más nueva. Cierra la app, ábrela otra vez y repite.");
  try {
    const jugadores: Jugador[] = d.jugadores.map((j: Jugador) => {
      if (typeof j.id !== "string" || !j.id || typeof j.nombre !== "string" || !j.nombre) throw new Error();
      return { id: j.id, nombre: j.nombre, soy_yo: j.soy_yo === true, activo: j.activo === true, alias: j.alias.map(String) };
    });
    const conocidos = new Set(jugadores.map((j) => j.id));
    const partidas: Partida[] = d.partidas.map((p: Partida) => {
      const x = {
        id: p.id, fecha: p.fecha, a: [...p.a], b: [...p.b],
        puntos_a: p.puntos_a, puntos_b: p.puntos_b, ganador: p.ganador,
      };
      if (typeof x.id !== "string") throw new Error();
      comprobar(x, conocidos);
      return x;
    });
    if (conocidos.size !== jugadores.length || new Set(partidas.map((p) => p.id)).size !== partidas.length) throw new Error();
    return { jugadores, partidas };
  } catch {
    throw new Error("La copia está dañada. Pide que te la manden otra vez.");
  }
}
