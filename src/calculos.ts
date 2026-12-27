import type { Estadisticas, FichaJugador, Pareja, Partida } from "./tipos.ts";

const pct = (d: { jugadas: number; ganadas: number }) => Math.round((100 * d.ganadas) / d.jugadas);

/** +3 = tres seguidas ganadas; -2 = dos seguidas perdidas. */
function racha(resultados: boolean[]): number {
  const corte = resultados.findIndex((r) => r !== resultados[0]);
  const n = corte < 0 ? resultados.length : corte;
  return resultados[0] ? n : -n;
}

interface Historial {
  resultados: boolean[];
  dias: Map<string, FichaJugador["dias"][number]>;
}

/** `partidas` va de la más reciente a la más antigua. */
export function calcular(partidas: Partida[], nombre: (id: string) => string): Estadisticas {
  const jug = new Map<string, Historial>();
  const par = new Map<string, Pareja>();

  for (const p of partidas)
    for (const lado of ["a", "b"] as const) {
      const gana = p.ganador === lado;
      for (const id of p[lado]) {
        const j: Historial = jug.get(id) ?? { resultados: [], dias: new Map() };
        jug.set(id, j);
        j.resultados.push(gana);
        const d = j.dias.get(p.fecha) ?? { fecha: p.fecha, jugadas: 0, ganadas: 0 };
        j.dias.set(p.fecha, d);
        d.jugadas++;
        d.ganadas += Number(gana);
      }
      const ids = [...p[lado]].sort();
      const x = par.get(ids.join()) ?? { ids, nombres: ids.map(nombre), jugadas: 0, ganadas: 0, pct: 0, ultima: p.fecha };
      par.set(ids.join(), x);
      x.jugadas++;
      x.ganadas += Number(gana);
      x.pct = pct(x);
    }

  const parejas = [...par.values()].sort((x, y) =>
    y.jugadas - x.jugadas || y.ganadas - x.ganadas || x.nombres.join().localeCompare(y.nombres.join(), "es"));

  const jugadores = [...jug].map(([id, j]) => {
    const c = { jugadas: j.resultados.length, ganadas: j.resultados.filter(Boolean).length };
    return {
      id, nombre: nombre(id), ...c, pct: pct(c), racha: racha(j.resultados), dias: [...j.dias.values()],
      companeros: parejas.filter((x) => x.ids.includes(id)).map((x) => {
        const otro = x.ids.find((y) => y !== id)!;
        return { id: otro, nombre: nombre(otro), jugadas: x.jugadas, ganadas: x.ganadas, pct: x.pct };
      }),
    };
  }).sort((x, y) => y.ganadas - x.ganadas || y.pct - x.pct || x.nombre.localeCompare(y.nombre, "es"));

  return { total: partidas.length, dias: new Set(partidas.map((p) => p.fecha)).size, jugadores, parejas };
}
