/**
 * Convierte una frase dicha en voz alta en partidas de mus.
 *
 * No usa ningún servicio externo: busca los nombres de los jugadores (aunque el
 * teléfono los haya oído regular), las parejas, los marcadores y quién ganó.
 * Lo que no queda claro se devuelve vacío para completarlo en pantalla.
 *
 * Pasos: texto -> fecha -> fichas (nombre, contra, marcador...) -> cruces y
 * resultados -> partidas.
 */
import type { Borrador, Hueco, Jugador, Lado } from "./tipos.ts";

const lista = (s: string) => s.trim().split(/\s+/);

const NUMEROS: Record<string, number> = {
  ...Object.fromEntries(lista("cero uno dos tres cuatro cinco seis siete ocho nueve diez").map((p, n) => [p, n])),
  un: 1, una: 1,
};
const ORDINALES: Record<string, number> = {
  primera: 1, primer: 1, primero: 1, "1a": 1, segunda: 2, segundo: 2, "2a": 2, tercera: 3, tercer: 3,
  tercero: 3, "3a": 3, cuarta: 4, cuarto: 4, "4a": 4, quinta: 5, sexta: 6,
};
const DIAS = lista("lunes martes miercoles jueves viernes sabado domingo");
const MESES = lista("enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre");
const ARTICULOS = new Set(["el", "la", "don", "lo"]);

// Palabras corrientes que nunca son el nombre de alguien.
const COMUNES = new Set(lista(`
a al ante de del en por para sin sobre tras desde hasta que se le les nos me te lo la los las el un una
unos unas mi mis tu su sus es era fue fui ha han he hemos habia muy mas menos bien mal pero pues
porque como cuando donde luego despues antes entonces ahora hoy ayer dia manana tarde noche este esta
estos ese esa eso esto otra otro otras otros vez veces juego juegos vaca vacas partida partidas bar mus mano
pareja parejas mismo misma mismos mismas igual tambien si no ya nada todo todos todas toda nosotros
ellos ellas vosotros ambos ambas suerte mucha mucho poca poco resultado final marcador puntos piedras
amarracos jugado jugar cambio cambiando cambiado senor senores amigo amigos companero casi solo
primera segunda tercera cuarta quinta ultima ultimo siguiente anterior paliza revancha
ganado ganada perdido perdida victoria derrota favor contra con conmigo y e o u ni yo juntos ganando perdiendo
cero uno dos tres cuatro cinco seis siete ocho nueve diez`));
const ES_VERBO = /(?:amos|emos|imos|aron|ieron|aban|iamos|ando|iendo)$/;

const NOS_GANA = new Set(["ganamos", "gane", "ganabamos"]);
const NOS_PIERDE = new Set(["perdimos", "perdi", "palmamos", "palme"]);
const ELLOS_GANA = new Set(["ganaron", "gano", "ganan", "gana"]);
const ELLOS_PIERDE = new Set(["perdieron", "perdio", "palmaron", "palmo", "pierden", "pierde"]);
const PARTICIPIO: Record<string, boolean> = { ganado: true, ganada: true, perdido: false, perdida: false, palmado: false };

const tiene = (o: object, p: string) => Object.hasOwn(o, p);
const esNumero = (p: string) => /^\d+$/.test(p) || tiene(NUMEROS, p);
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMEROS[s]!);
const enMinusculas = (s: string) => s === s.toLowerCase() && s !== s.toUpperCase();
const conMayuscula = (s: string) => s[0] !== s[0]!.toLowerCase();
const palabras = (s: string) => s.match(/[\p{L}\p{N}_]+/gu) ?? [];

export const normalizar = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");

/** Aproxima cómo suena una palabra en español, para comparar nombres mal oídos. */
function sonido(s: string): string {
  s = normalizar(s).replaceAll(" ", "");
  for (const [a, b] of [["ch", "x"], ["h", ""], ["v", "b"], ["ll", "y"], ["qu", "k"], ["z", "s"], ["w", "gu"]] as const)
    s = s.replaceAll(a, b);
  s = s.replace(/c(?=[ei])/g, "s").replaceAll("c", "k").replace(/g(?=[ei])/g, "j");
  return s.replace(/(.)\1/g, "$1");
}

/** Parecido entre dos textos, de 0 a 1 (Ratcliff-Obershelp). */
function parecido(a: string, b: string): number {
  const comunes = (x: string, y: string): number => {
    let n = 0, px = 0, py = 0;
    for (let i = 0; i < x.length; i++)
      for (let j = 0; j < y.length; j++) {
        let k = 0;
        while (i + k < x.length && j + k < y.length && x[i + k] === y[j + k]) k++;
        if (k > n) [n, px, py] = [k, i, j];
      }
    return n && n + comunes(x.slice(0, px), y.slice(0, py)) + comunes(x.slice(px + n), y.slice(py + n));
  };
  return a.length + b.length ? (2 * comunes(a, b)) / (a.length + b.length) : 1;
}

// ---------------------------------------------------------------- fecha

const enUTC = (f: string) => new Date(f + "T12:00:00Z");
const aTexto = (d: Date) => d.toISOString().slice(0, 10);
function restar(f: string, dias: number): string {
  const d = enUTC(f);
  d.setUTCDate(d.getUTCDate() - dias);
  return aTexto(d);
}

/** `texto` conserva mayúsculas y mide lo mismo que su versión normalizada. */
function extraerFecha(texto: string, hoy: string, hayDomingo: boolean): [string, string] {
  const n = normalizar(texto);
  const quitar = (m: RegExpMatchArray) =>
    texto.slice(0, m.index) + " ".repeat(m[0].length) + texto.slice(m.index! + m[0].length);

  let m = n.match(/\b(antes de ayer|anteayer|antier)\b/);
  if (m) return [restar(hoy, 2), quitar(m)];
  if ((m = n.match(/\bayer\b/))) return [restar(hoy, 1), quitar(m)];
  if ((m = n.match(new RegExp(`\\b(?:el )?(?:dia )?(\\d{1,2}|uno|primero) de (${MESES.join("|")})\\b`)))) {
    const dia = /^\d/.test(m[1]!) ? Number(m[1]) : 1;
    const mes = MESES.indexOf(m[2]!);
    for (const anio of [Number(hoy.slice(0, 4)), Number(hoy.slice(0, 4)) - 1]) {
      const d = new Date(Date.UTC(anio, mes, dia, 12));
      if (d.getUTCMonth() === mes && aTexto(d) <= hoy) return [aTexto(d), quitar(m)];
    }
  }
  if ((m = n.match(/\bel dia (\d{1,2})\b/)))
    for (let i = 0; i < 62; i++) {
      const f = restar(hoy, i);
      if (Number(f.slice(8)) === Number(m[1])) return [f, quitar(m)];
    }
  for (const x of n.matchAll(new RegExp(`\\b(?:el|este)(?: pasado)? (${DIAS.join("|")})(?: pasado)?\\b`, "g"))) {
    // «contra el Domingo»: es el jugador
    if (x[1] === "domingo" && hayDomingo && /\b(con|contra|y|a)\s*$/.test(n.slice(0, x.index))) continue;
    const semana = (enUTC(hoy).getUTCDay() + 6) % 7;
    return [restar(hoy, (semana - DIAS.indexOf(x[1]!) + 7) % 7), quitar(x)];
  }
  if ((m = n.match(/\bhoy\b/))) return [hoy, quitar(m)];
  return [hoy, texto];
}

// ---------------------------------------------------------------- nombres

class Nombres {
  exactos = new Map<string, string>(); // «paco garcia» -> id
  maximo = 1;

  constructor(jugadores: Jugador[]) {
    const pilas = new Map<string, Set<string>>();
    const poner = (k: string, id: string) => {
      if (!this.exactos.has(k)) this.exactos.set(k, id);
    };
    for (const j of jugadores) {
      for (const t of [j.nombre, ...j.alias]) {
        const ps = this.trocear(t);
        if (ps.length) poner(ps.join(" "), j.id);
      }
      const ps = this.trocear(j.nombre);
      if (ps.length > 1) pilas.set(ps[0]!, (pilas.get(ps[0]!) ?? new Set()).add(j.id));
    }
    // «Paco García» también es «Paco» si no hay otro Paco.
    for (const [p, ids] of pilas) if (ids.size === 1) poner(p, [...ids][0]!);
    for (const k of this.exactos.keys()) this.maximo = Math.max(this.maximo, k.split(" ").length);
  }

  trocear(t: string): string[] {
    const ps = palabras(normalizar(t));
    while (ps.length > 1 && ARTICULOS.has(ps[0]!)) ps.shift();
    return ps;
  }

  exacto(pal: string[], i: number): [string, number] | null {
    for (let n = Math.min(this.maximo, pal.length - i); n > 0; n--) {
      const id = this.exactos.get(pal.slice(i, i + n).join(" "));
      if (id !== undefined) return [id, n];
    }
    return null;
  }

  parecido(palabra: string): string | null {
    if (palabra.length < 4) return null;
    const s = sonido(palabra);
    const notas = new Map<string, number>();
    for (const [k, id] of this.exactos) notas.set(id, Math.max(notas.get(id) ?? 0, parecido(s, sonido(k))));
    const [uno, dos] = [...notas].sort((x, y) => y[1] - x[1]);
    if (!uno || uno[1] < 0.8) return null;
    if (dos && uno[1] - dos[1] < 0.08) return null; // se parece a dos: mejor preguntar
    return uno[0];
  }
}

// ---------------------------------------------------------------- fichas

type Persona = Hueco;
type Grupo = Persona[];
type Marcador = [number, number];
type Sujeto = "nos" | "ellos";
type Ficha =
  | { t: "persona"; v: Persona }
  | { t: "marcador"; v: Marcador }
  | { t: "verbo"; gana: boolean; sujeto: Sujeto }
  | { t: "orden" | "todas"; v: number }
  | { t: "contra" | "con" | "y" | "mismos" };
type Pieza = Exclude<Ficha, { t: "persona" }> | { t: "grupo"; v: Grupo };

const NUM = `(\\d{1,2}|${Object.keys(NUMEROS).join("|")})`;
const MARCADOR = new RegExp(`\\b${NUM}(?: juegos?)?(?:\\s*[-–—:]\\s*|\\s*a\\s*)${NUM}(?!\\w)`, "g");

/** Las palabras sin interés desaparecen. */
function sacarFichas(texto: string, nombres: Nombres, yo: string | null): [Ficha[], number | null] {
  const crudas: (string | Marcador)[] = [];
  let fin = 0;
  for (const m of normalizar(texto).matchAll(MARCADOR)) {
    crudas.push(...palabras(texto.slice(fin, m.index)), [num(m[1]!), num(m[2]!)]);
    fin = m.index + m[0].length;
  }
  crudas.push(...palabras(texto.slice(fin)));
  const pal = crudas.map((c) => (typeof c === "string" ? normalizar(c) : "§"));

  const fichas: Ficha[] = [];
  let dichas: number | null = null;
  let sujeto: Sujeto = "nos"; // quién es el sujeto de un «ganado» / «perdido» suelto
  const verbo = (gana: boolean) => fichas.push({ t: "verbo", gana, sujeto });

  for (let i = 0; i < pal.length; i++) {
    const p = pal[i]!, cruda = crudas[i]!, sig = pal[i + 1] ?? "", ant = pal[i - 1] ?? "";
    if (typeof cruda !== "string") {
      fichas.push({ t: "marcador", v: cruda });
      continue;
    }
    const r = nombres.exacto(pal, i);
    if (r && !(COMUNES.has(p) && r[1] === 1 && enMinusculas(cruda))) {
      let k = i - 1;
      while (k > 0 && ARTICULOS.has(pal[k]!)) k--;
      // «ganaron a Pepe y a Manolo»
      if (k >= 0 && (pal[k] === "a" || pal[k] === "al") && (k === 0 || pal[k - 1] !== "y")) fichas.push({ t: "contra" });
      fichas.push({ t: "persona", v: { id: r[0], oido: null } });
      i += r[1] - 1;
    } else if (p === "en" && sig === "contra") {
      fichas.push({ t: "verbo", gana: false, sujeto: "nos" });
      i++;
    } else if (p === "a" && sig === "favor") {
      fichas.push({ t: "verbo", gana: true, sujeto: "nos" });
      i++;
    } else if (["yo", "conmigo", "servidor"].includes(p) || (p === "mi" && ["y", "a", "contra"].includes(ant))) {
      fichas.push({ t: "persona", v: yo ? { id: yo, oido: null } : { id: null, oido: "yo" } });
    } else if (p === "contra") fichas.push({ t: "contra" });
    else if (p === "con") fichas.push({ t: "con" });
    else if (p === "y" || p === "e") fichas.push({ t: "y" });
    else if (p === "mismos" || p === "mismas") fichas.push({ t: "mismos" });
    else if (tiene(ORDINALES, p) && sig !== "de") fichas.push({ t: "orden", v: ORDINALES[p]! });
    else if (esNumero(p) && fichas.at(-1)?.t === "verbo"
      && (tiene(PARTICIPIO, ant) || [NOS_GANA, NOS_PIERDE, ELLOS_GANA, ELLOS_PIERDE].some((s) => s.has(ant))))
      fichas.push({ t: "todas", v: num(p) }); // «hemos ganado una y perdido dos»
    else if (esNumero(p) && (sig === "partida" || sig === "partidas")) dichas = num(p);
    else if (p === "las" && esNumero(sig)) {
      fichas.push({ t: "todas", v: num(sig) });
      i++;
    } else if (NOS_GANA.has(p) || NOS_PIERDE.has(p)) {
      sujeto = "nos";
      verbo(NOS_GANA.has(p));
    } else if (ELLOS_GANA.has(p) || ELLOS_PIERDE.has(p)) {
      sujeto = "ellos";
      verbo(ELLOS_GANA.has(p));
    } else if (p === "hemos" || p === "he") sujeto = "nos";
    else if (p === "han" || p === "ha") sujeto = "ellos";
    else if (tiene(PARTICIPIO, p)) verbo(PARTICIPIO[p]!);
    else if (!COMUNES.has(p) && !/^\d+$/.test(p) && !ES_VERBO.test(p)) {
      const id = nombres.parecido(p);
      const u = fichas.at(-1);
      if (id !== null) fichas.push({ t: "persona", v: { id, oido: cruda } });
      else if (huecoDeNombre(cruda, pal, i, fichas)) {
        if (u?.t === "persona" && u.v.id === null && conMayuscula(cruda) && ant === normalizar(u.v.oido!).split(" ").at(-1))
          fichas[fichas.length - 1] = { t: "persona", v: { id: null, oido: `${u.v.oido} ${cruda}` } };
        else fichas.push({ t: "persona", v: { id: null, oido: cruda } });
      }
    }
  }
  return [fichas, dichas];
}

/** ¿Una palabra desconocida está donde iría un nombre? */
function huecoDeNombre(cruda: string, pal: string[], i: number, fichas: Ficha[]): boolean {
  let k = i - 1;
  while (k >= 0 && ARTICULOS.has(pal[k]!)) k--;
  const antes = pal[k] ?? "", despues = pal[i + 1] ?? "";
  const mayus = conMayuscula(cruda);
  if (antes === "con" || antes === "contra" || despues === "contra") return true;
  if (antes === "y" || antes === "e") return mayus || (fichas.at(-1)?.t === "y" && fichas.at(-2)?.t === "persona");
  if (despues === "y" || despues === "e" || despues === "con") return mayus && i > 0;
  return mayus && i > 0 && fichas.at(-1)?.t === "persona";
}

// ---------------------------------------------------------------- cruces y resultados

/** Junta personas seguidas («Paco con Luis») en grupos de hasta dos. */
function agrupar(fichas: Ficha[]): Pieza[] {
  const out: Pieza[] = [];
  for (const f of fichas) {
    if (f.t !== "persona") {
      out.push(f);
      continue;
    }
    // ¿enlaza con el grupo anterior, saltando «y»/«con»?
    let k = out.length - 1;
    while (k >= 0 && (out[k]!.t === "y" || out[k]!.t === "con")) k--;
    const g = out[k];
    if (g?.t === "grupo" && g.v.length < 2) {
      if (f.v.id === null || f.v.id !== g.v[0]!.id) {
        out.length = k + 1;
        g.v.push(f.v);
      }
    } else out.push({ t: "grupo", v: [f.v] });
  }
  return out.filter((f) => f.t !== "y" && f.t !== "con");
}

const ids = (g: Grupo | null | undefined) => new Set((g ?? []).flatMap((p) => (p.id === null ? [] : [p.id])));
const dentro = (a: Set<string>, b: Set<string>) => [...a].every((x) => b.has(x));
const comparten = (a: Set<string>, b: Set<string>) => [...a].some((x) => b.has(x));

interface Cruce { pos: number; fin: number; a: Grupo | null; b: Grupo | "mismos" | null }
interface Resultado {
  pos: number; fin: number;
  gana: boolean | null;
  quien: Sujeto | Grupo | null;
  marcador: Marcador | null;
  propio: boolean; // lleva su propio verbo
  veces: number;
  dichas?: number;
}

function analizar(f: Pieza[]): [Cruce[], Resultado[]] {
  const cruces: Cruce[] = [];
  let resultados: Resultado[] = [];
  let abierto: { pos: number; fin: number; g: Grupo; rival: boolean } | null = null; // a la espera de rival
  let ultimoVerbo: Resultado | null = null;

  const cerrar = () => {
    if (abierto) {
      const { pos, fin, g, rival } = abierto;
      cruces.push({ pos, fin, a: rival ? null : g, b: rival ? g : null });
      abierto = null;
    }
  };

  f.forEach((x, i) => {
    const previo = f[i - 1], siguiente = f[i + 1];
    if (x.t === "grupo") {
      const contra = previo?.t === "contra";
      const trasVerbo = previo?.t === "verbo" && previo.sujeto === "ellos";
      if (trasVerbo) resultados.at(-1)!.quien = x.v;
      const ref = abierto ? undefined : cruces.at(-1);
      const g = ids(x.v);
      if (ref && !contra && g.size
        && [ref.a, ref.b].some((s) => s !== "mismos" && dentro(g, ids(s)))
        && (trasVerbo || (siguiente?.t === "verbo" && siguiente.sujeto === "ellos")))
        return; // «ganaron Pepe y Manolo»: nombra a quien ganó, no es un cruce nuevo
      if (abierto && (contra || previo?.t === "grupo" || abierto.rival)) {
        const o = abierto;
        cruces.push({ pos: o.pos, fin: i, a: o.rival ? x.v : o.g, b: o.rival ? o.g : x.v });
        abierto = null;
      } else {
        cerrar();
        abierto = { pos: i, fin: i, g: x.v, rival: contra };
      }
    } else if (x.t === "mismos") {
      if (abierto && previo?.t === "contra") {
        cruces.push({ pos: abierto.pos, fin: i, a: abierto.g, b: "mismos" });
        abierto = null;
      }
    } else if (x.t === "verbo") {
      const quien = x.sujeto === "ellos" && previo?.t === "grupo" && f[i - 2]?.t !== "contra" ? previo.v : x.sujeto;
      const ult = resultados.at(-1);
      if (ult && previo?.t === "marcador" && !ult.propio && ult.marcador)
        Object.assign(ult, { gana: x.gana, quien, propio: true, fin: i }); // «3 a 2 ganamos»
      else resultados.push({ pos: i, fin: i, gana: x.gana, quien, marcador: null, propio: true, veces: 1 });
      ultimoVerbo = resultados.at(-1)!;
    } else if (x.t === "todas") {
      const ult = resultados.at(-1);
      if (ult) ult.veces = ult.dichas = x.v;
    } else if (x.t === "marcador") {
      const ult = resultados.at(-1);
      if (ult && !ult.marcador && ult.propio) Object.assign(ult, { marcador: x.v, fin: i, veces: 1 });
      else
        resultados.push({
          pos: i, fin: i, gana: ultimoVerbo?.gana ?? null, quien: ultimoVerbo?.quien ?? null,
          marcador: x.v, propio: false, veces: 1,
        });
    }
  });
  cerrar();

  // «ganamos una y perdimos otra, 3 a 2 y 1 a 4»: verbos primero, marcadores después.
  let k = 0;
  while (k < resultados.length && resultados[k]!.propio && (!resultados[k]!.marcador || k)) k++;
  if (k >= 2 && resultados.slice(0, k - 1).every((r) => !r.marcador) && resultados.slice(k).every((r) => !r.propio)) {
    const marcadores = resultados.slice(k - 1).flatMap((r) => (r.marcador ? [r.marcador] : []));
    const sueltos = resultados.slice(0, k)
      .flatMap((r) => Array.from({ length: r.dichas ?? 1 }, () => ({ ...r, veces: 1 })));
    if (marcadores.length === sueltos.length) resultados = sueltos.map((r, i) => ({ ...r, marcador: marcadores[i]! }));
  }
  return [cruces, resultados.flatMap((r) =>
    Array.from({ length: Math.max(1, Math.min(r.veces, 6)) }, () => ({ ...r })))];
}

function ordenPegado(f: Pieza[], ev: { pos: number; fin: number }, primeroOrden: boolean): number | null {
  const x = f[ev.pos - 1], y = f[ev.fin + 1];
  const antes = x?.t === "orden" ? x.v : null, despues = y?.t === "orden" ? y.v : null;
  if (antes && despues) return primeroOrden ? antes : despues;
  return antes ?? despues;
}

/** Asigna a cada cruce y resultado el número de partida que le toca. */
function colocar(f: Pieza[], cruces: Cruce[], resultados: Resultado[]): [Map<number, Cruce>, Map<number, Resultado>] {
  const primeroOrden = f.find((x) => ["orden", "grupo", "verbo", "marcador"].includes(x.t))?.t === "orden";
  const n = resultados.length;
  let ords = resultados.map((r) => ordenPegado(f, r, primeroOrden) ?? 0);
  if ([...ords].sort((a, b) => a - b).some((o, i) => o !== i + 1)) ords = resultados.map((_, i) => i + 1);
  const porResultado = new Map(ords.map((o, i) => [o, resultados[i]!]));

  const porCruce = new Map<number, Cruce>();
  cruces.forEach((c, k) => {
    let o = ordenPegado(f, c, primeroOrden);
    if (o === null || porCruce.has(o)) {
      const vistos = resultados.filter((r) => r.fin < c.pos).length;
      if (cruces.length === n) o = k + 1;
      else o = vistos && vistos === n && !porCruce.has(vistos) ? vistos : vistos + 1;
    }
    while (porCruce.has(o)) o++;
    porCruce.set(o, c);
  });
  return [porCruce, porResultado];
}

// ---------------------------------------------------------------- resultado final

const vacio = (): Persona => ({ id: null, oido: null });

/** Pareja de dos huecos. Si falta uno y yo no juego en otro sitio, soy yo. */
function completar(grupo: Grupo | null, yo: string | null, usados: Set<string>): Grupo {
  const g = [...(grupo ?? [])];
  if (g.length < 2 && yo && !usados.has(yo) && !ids(g).has(yo)) g.unshift({ id: yo, oido: null });
  return [...g, vacio(), vacio()].slice(0, 2);
}

function resolverCruce(c: Cruce, anterior: [Grupo, Grupo] | null, yo: string | null): [Grupo, Grupo] {
  let a = c.a, b: Grupo | null;
  const previos = new Set(anterior ? [...ids(anterior[0]), ...ids(anterior[1])] : []);
  if (c.b === "mismos") {
    b = null;
    if (anterior) {
      a = completar(a, yo, new Set());
      const mio = yo !== null && !ids(anterior[0]).has(yo) && previos.has(yo) ? 1 : 0;
      b = anterior[mio ? 0 : 1];
      if (comparten(ids(a), ids(b))) b = null;
    }
  } else b = c.b;
  if (a === null) a = completar(null, yo, ids(b));
  if (b === null) {
    a = completar(a, yo, new Set());
    const resto = [...previos].filter((x) => !ids(a).has(x));
    // Mismos cuatro con parejas cambiadas: los rivales son los otros dos.
    b = ids(a).size === 2 && resto.length === 2 ? resto.sort().map((id) => ({ id, oido: null })) : [];
  }
  a = completar(a, yo, ids(b));
  b = completar(b, yo, ids(a));
  return [a, b];
}

function montar(a: Grupo, b: Grupo, r: Resultado | undefined, yo: string | null): Borrador {
  let ganador: Lado | null = null, pa: number | null = null, pb: number | null = null;
  const m = r?.marcador;
  if (r && r.gana === null && m) { // sin verbo: el marcador va en el orden de las parejas
    [pa, pb] = m;
    ganador = pa > pb ? "a" : pb > pa ? "b" : null;
  } else if (r) {
    const ia = ids(a), ib = ids(b);
    const mio: Lado = yo !== null && ib.has(yo) ? "b" : "a";
    let lado: Lado;
    if (Array.isArray(r.quien)) lado = comparten(ids(r.quien), ib) && !comparten(ids(r.quien), ia) ? "b" : "a";
    else if (r.quien === "ellos") lado = yo !== null && (ia.has(yo) || ib.has(yo)) ? (mio === "a" ? "b" : "a") : "a";
    else lado = mio;
    ganador = r.gana ? lado : lado === "a" ? "b" : "a";
    if (m && m[0] !== m[1]) {
      const alto = Math.max(...m), bajo = Math.min(...m);
      [pa, pb] = ganador === "a" ? [alto, bajo] : [bajo, alto];
    }
  }
  return { a: a.map((h) => ({ ...h })), b: b.map((h) => ({ ...h })), puntos_a: pa, puntos_b: pb, ganador };
}

const NO_JUEGO = /\b(?:yo no (?:he )?(?:jugado|jugue|jugaba|juego)|no (?:he jugado|jugue|jugaba|juego)(?: yo)?)\b/;

export function interpretar(frase: string, jugadores: Jugador[], hoy: string): { fecha: string; partidas: Borrador[] } {
  const texto = frase.slice(0, 2000).normalize("NFC");
  const yo = jugadores.find((j) => j.soy_yo)?.id ?? null;
  const hayDomingo = jugadores.some((j) => [j.nombre, ...j.alias].some((t) => normalizar(t).includes("domingo")));
  let [fecha, resto] = extraerFecha(texto, hoy, hayDomingo);

  let juego = yo;
  const no = normalizar(resto).match(NO_JUEGO);
  if (no) { // «Hoy no he jugado yo»: no hay que colocarlo en los huecos
    resto = resto.slice(0, no.index) + resto.slice(no.index! + no[0].length);
    juego = null;
  }
  const [fichas, dichas] = sacarFichas(resto, new Nombres(jugadores), yo);
  const f = agrupar(fichas);
  const [porCruce, porResultado] = colocar(f, ...analizar(f));

  let total = Math.max(0, ...porCruce.keys(), ...porResultado.keys());
  if (dichas && total) total = Math.max(total, Math.min(dichas, 8));

  const partidas: Borrador[] = [];
  let anterior: [Grupo, Grupo] | null = null;
  for (let n = 1; n <= total; n++) {
    const c = porCruce.get(n);
    if (c) anterior = resolverCruce(c, anterior, juego);
    const [a, b]: [Grupo, Grupo] = anterior ?? [completar(null, juego, new Set()), [vacio(), vacio()]];
    partidas.push(montar(a, b, porResultado.get(n), yo));
  }
  return { fecha, partidas };
}
