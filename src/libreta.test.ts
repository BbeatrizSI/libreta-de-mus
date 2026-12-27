import assert from "node:assert/strict";
import { test } from "node:test";
import { calcular } from "./calculos.ts";
import { interpretar } from "./interprete.ts";
import * as L from "./libreta.ts";
import type { Borrador, Libreta } from "./tipos.ts";

let base: Libreta = ["Antonio", "Paco", "Luis", "Manolo", "Pepe"].reduce(L.anadirJugador, L.VACIA);
const id = (n: string) => base.jugadores.find((j) => j.nombre === n)!.id;
base = L.llevaLaLibreta(base, id("Antonio"));

const b = (a: string[], r: string[], x: number, y: number, oido: string | null = null): Borrador => ({
  a: a.map((n) => ({ id: id(n), oido: null })), b: r.map((n) => ({ id: id(n), oido })),
  puntos_a: x, puntos_b: y, ganador: x > y ? "a" : "b",
});
const AP = ["Antonio", "Paco"], LM = ["Luis", "Manolo"];
const nombre = (l: Libreta) => (i: string) => l.jugadores.find((j) => j.id === i)!.nombre;

test("estadísticas", () => {
  let l = L.apuntar(base, "2026-12-26", [b(AP, LM, 3, 2), b(AP, LM, 0, 4)]);
  l = L.apuntar(l, "2026-12-27", [b(["Paco", "Antonio"], ["Pepe", "Luis"], 3, 1)]);
  const e = calcular(L.recientes(l), nombre(l));
  assert.deepEqual([e.total, e.dias], [3, 2]);
  const { jugadas, ganadas, pct, racha, dias } = e.jugadores.find((j) => j.nombre === "Antonio")!;
  assert.deepEqual([jugadas, ganadas, pct, racha, dias.map((d) => d.jugadas)], [3, 2, 67, 1, [1, 2]]);
  assert.equal(e.parejas[0]!.jugadas, 3); // la pareja es la misma se diga en el orden que se diga
  assert.equal(L.recientes(l, "2026-12-27").length, 1);
});

test("una partida apuntada tarde se coloca en su día", () => {
  let l = L.apuntar(base, "2026-12-27", [b(AP, LM, 3, 0)]);
  l = L.apuntar(l, "2026-12-20", [b(AP, LM, 3, 1)]);
  assert.deepEqual(L.recientes(l).map((p) => p.fecha), ["2026-12-27", "2026-12-20"]);
});

test("rechaza partidas imposibles", () => {
  const buena = b(AP, LM, 3, 2);
  for (const mala of [{ b: b(LM, AP, 3, 2).b }, { ganador: "b" }, { ganador: null }, { puntos_b: 3 }, { puntos_b: null },
    { a: [{ id: id("Antonio"), oido: null }, { id: null, oido: null }] }] as Partial<Borrador>[])
    assert.throws(() => L.apuntar(base, "2026-12-26", [{ ...buena, ...mala }]));
});

test("aprende de las correcciones", () => {
  const l = L.apuntar(base, "2026-12-26", [b(AP, ["Manolo", "Luis"], 3, 2, "Nolito")]);
  const r = interpretar("con Paco contra Luis y Nolito ganamos 3 a 1", l.jugadores, "2026-12-27");
  assert.equal(r.partidas[0]!.b[1]!.id, id("Manolo"));
});

test("quitar a alguien conserva sus partidas y puede volver", () => {
  let l = L.quitarJugador(L.apuntar(base, "2026-12-26", [b(AP, LM, 3, 2)]), id("Paco"));
  assert.equal(calcular(L.recientes(l), nombre(l)).total, 1);
  l = L.anadirJugador(l, "paco");
  assert.equal(l.jugadores.length, 5);
  assert.throws(() => L.anadirJugador(l, "PACO"), /Ya hay un Paco/);
  assert.equal(L.quitarJugador(l, id("Pepe")).jugadores.length, 4);
});

test("la copia vuelve igual", () => {
  const l = L.apuntar(base, "2026-12-26", [b(AP, LM, 3, 2)]);
  assert.deepEqual(L.deCopia(L.aCopia(l)), l);
});

test("no acepta archivos ajenos ni copias dañadas", () => {
  const l = L.apuntar(base, "2026-12-26", [b(AP, LM, 3, 2)]);
  const copia = JSON.parse(L.aCopia(l));
  assert.throws(() => L.deCopia("hola"), /no es una copia/);
  assert.throws(() => L.deCopia('{"a":1}'), /no es una copia/);
  assert.throws(() => L.deCopia(JSON.stringify({ ...copia, version: 2 })), /más nueva/);
  assert.throws(() => L.deCopia(JSON.stringify({ ...copia, jugadores: copia.jugadores.slice(1) })), /dañada/);
  assert.throws(() => L.deCopia(L.aCopia(l).slice(0, -20)), /no es una copia/);
});
