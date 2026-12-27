import { useCallback, useEffect, useState } from "react";
import { EditorPartida } from "./EditorPartida";
import { Aviso, Boton, Opciones, Panel } from "./piezas";
import type { Borrador, Estadisticas as Datos, FichaJugador, Jugador, Partida } from "./tipos";
import { aBorrador, aEnvio, api, falta, fechaBonita, hoy, iso, mensaje, otro, veces } from "./util";

type Periodo = "siempre" | "anio" | "mes";
type Vista = "jugadores" | "parejas" | "partidas";

function desde(p: Periodo): string {
  const d = new Date();
  if (p === "anio") return `${d.getFullYear()}-01-01`;
  if (p === "mes") return iso(new Date(d.getFullYear(), d.getMonth(), 1));
  return "";
}

/** Largo total = partidas jugadas; parte dorada = ganadas. */
function Barra({ jugadas, ganadas, maximo }: { jugadas: number; ganadas: number; maximo: number }) {
  return (
    <div aria-hidden="true" className="mt-1 h-4">
      <div className="flex h-full overflow-hidden rounded-r bg-tapete/25" style={{ width: `${(100 * jugadas) / maximo}%` }}>
        <div className="bg-oro" style={{ width: `${(100 * ganadas) / jugadas}%` }} />
      </div>
    </div>
  );
}

const Leyenda = () => (
  <p className="flex gap-5 pb-1 text-base text-lapiz">
    <span className="flex items-center gap-2"><i className="size-4 rounded-sm bg-oro" />Ganadas</span>
    <span className="flex items-center gap-2"><i className="size-4 rounded-sm bg-tapete/25" />Perdidas</span>
  </p>
);

function Ficha({ f, cerrar }: { f: FichaJugador; cerrar: () => void }) {
  const [todos, setTodos] = useState(false);
  const n = Math.abs(f.racha);
  const dias = todos ? f.dias : f.dias.slice(0, 6);
  return (
    <Panel titulo={f.nombre} cerrar={cerrar}>
      <p className="text-xl">
        Ha ganado <b>{f.ganadas}</b> de <b>{veces(f.jugadas, "partida", "partidas")}</b>, un <b>{f.pct} %</b>.
      </p>
      {n > 1 && <p className="mt-1 text-xl">Lleva {n} {f.racha > 0 ? "ganadas" : "perdidas"} seguidas.</p>}
      <h3 className="mt-6 mb-1 font-carta text-xl font-bold">Sus parejas</h3>
      <ul className="divide-y divide-raya">
        {f.companeros.map((c) => (
          <li key={c.id} className="flex justify-between gap-3 py-2">
            <span className="font-bold">{c.nombre}</span>
            <span className="text-right">{veces(c.ganadas, "ganada", "ganadas")} de {c.jugadas}</span>
          </li>
        ))}
      </ul>
      <h3 className="mt-6 mb-1 font-carta text-xl font-bold">Días que jugó</h3>
      <ul className="divide-y divide-raya">
        {dias.map((d) => (
          <li key={d.fecha} className="flex justify-between gap-3 py-2">
            <span className="font-bold">{fechaBonita(d.fecha)}</span>
            <span className="text-right">{d.ganadas} de {d.jugadas}</span>
          </li>
        ))}
      </ul>
      {dias.length < f.dias.length && (
        <Boton tono="claro" className="mt-3" onClick={() => setTodos(true)}>Ver los {f.dias.length} días</Boton>
      )}
    </Panel>
  );
}

function Corregir({ partida, jugadores, cerrar, hecho }: {
  partida: Partida; jugadores: Jugador[]; cerrar: () => void; hecho: () => void;
}) {
  const [b, setB] = useState<Borrador>(() => aBorrador(partida));
  const [fecha, setFecha] = useState(partida.fecha);
  const [borrar, setBorrar] = useState(false);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function mandar(metodo: "PUT" | "DELETE") {
    setOcupado(true);
    try {
      await api(metodo, `partidas/${partida.id}`, metodo === "PUT" ? { ...aEnvio(b), fecha } : undefined);
      hecho();
    } catch (x) {
      setError(mensaje(x));
      setOcupado(false);
    }
  }

  return (
    <Panel titulo="Corregir partida" cerrar={cerrar}>
      <label className="mb-3 flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-raya px-3 font-bold">
        Día
        <input type="date" value={fecha} max={hoy()} onChange={(x) => x.target.value && setFecha(x.target.value)}
          className="min-h-11 text-tapete" />
      </label>
      <EditorPartida partida={b} jugadores={jugadores} cambiar={setB} />
      <div className="mt-4 space-y-3">
        {error && <Aviso>{error}</Aviso>}
        <Boton disabled={ocupado || falta(b) !== null} onClick={() => mandar("PUT")}>{falta(b) ?? "Guardar cambios"}</Boton>
        {borrar ? (
          <div className="grid grid-cols-2 gap-3">
            <Boton tono="claro" onClick={() => setBorrar(false)}>No borrar</Boton>
            <Boton tono="rojo" disabled={ocupado} onClick={() => mandar("DELETE")}>Sí, borrarla</Boton>
          </div>
        ) : (
          <Boton tono="claro" className="text-copa!" onClick={() => setBorrar(true)}>Borrar partida</Boton>
        )}
      </div>
    </Panel>
  );
}

export function Estadisticas({ jugadores, apuntar }: { jugadores: Jugador[]; apuntar: () => void }) {
  const [periodo, setPeriodo] = useState<Periodo>("siempre");
  const [vista, setVista] = useState<Vista>("jugadores");
  const [orden, setOrden] = useState<"ganadas" | "jugadas">("ganadas");
  const [datos, setDatos] = useState<{ e: Datos; p: Partida[] } | null>(null);
  const [error, setError] = useState("");
  const [ficha, setFicha] = useState<FichaJugador | null>(null);
  const [corregir, setCorregir] = useState<Partida | null>(null);

  const cargar = useCallback(async () => {
    const q = `?desde=${desde(periodo)}`;
    const [e, p] = await Promise.all([api<Datos>("GET", "estadisticas" + q), api<Partida[]>("GET", "partidas" + q)]);
    return { e, p };
  }, [periodo]);

  const recargar = useCallback(() => {
    let vigente = true;
    setError("");
    cargar().then((d) => vigente && setDatos(d), (x) => vigente && setError(mensaje(x)));
    return () => { vigente = false; };
  }, [cargar]);
  useEffect(recargar, [recargar]);

  const nombre = (id: number) => jugadores.find((j) => j.id === id)?.nombre ?? "?";
  const cabecera = (
    <>
      <h1 className="font-carta text-3xl font-bold text-white">Estadísticas</h1>
      <Opciones nombre="Periodo" valor={periodo} cambiar={setPeriodo}
        opciones={[["siempre", "Siempre"], ["anio", "Este año"], ["mes", "Este mes"]]} />
    </>
  );

  if (!datos)
    return (
      <div className="space-y-4">
        {cabecera}
        {error ? <><Aviso>{error}</Aviso><Boton tono="oro" onClick={recargar}>Reintentar</Boton></>
          : <p role="status" className="text-white">Cargando…</p>}
      </div>
    );

  const { e, p } = datos;
  if (!e.total)
    return (
      <div className="space-y-4">
        {cabecera}
        <div className="rounded-2xl bg-white p-6 text-center">
          <p className="mb-4 text-xl">
            {periodo === "siempre" ? "Aún no hay partidas apuntadas." : "No hay partidas en estas fechas."}
          </p>
          <Boton onClick={apuntar}>Apuntar una partida</Boton>
        </div>
      </div>
    );

  const lista = orden === "ganadas" ? e.jugadores
    : [...e.jugadores].sort((x, y) => y.jugadas - x.jugadas || y.ganadas - x.ganadas);
  const max = Math.max(...e.jugadores.map((j) => j.jugadas));
  const maxPar = e.parejas[0]?.jugadas ?? 1;
  const dias: [string, Partida[]][] = [];
  for (const x of p) {
    const u = dias.at(-1);
    if (u?.[0] === x.fecha) u[1].push(x);
    else dias.push([x.fecha, [x]]);
  }

  return (
    <div className="space-y-4">
      {cabecera}
      {error && <Aviso>{error}</Aviso>}
      <p className="text-xl text-white">
        <b>{veces(e.total, "partida", "partidas")}</b> en <b>{veces(e.dias, "día", "días")}</b>
      </p>
      <Opciones nombre="Qué ver" valor={vista} cambiar={setVista}
        opciones={[["jugadores", "Jugadores"], ["parejas", "Parejas"], ["partidas", "Partidas"]]} />

      {vista === "jugadores" && (
        <section className="rounded-2xl bg-white p-4">
          <label className="mb-3 flex min-h-12 items-center justify-between gap-2 font-bold">
            Ordenar por
            <select value={orden} onChange={(x) => setOrden(x.target.value as typeof orden)}
              className="min-h-12 rounded-lg border-2 border-raya bg-white px-2 font-bold text-tapete">
              <option value="ganadas">más ganadas</option>
              <option value="jugadas">más jugadas</option>
            </select>
          </label>
          <Leyenda />
          <ol className="divide-y divide-raya">
            {lista.map((j, i) => (
              <li key={j.id}>
                <button type="button" onClick={() => setFicha(j)} className="w-full py-3 text-left">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-carta text-xl font-bold">{i + 1}. {j.nombre}</span>
                    <span className="font-carta text-xl font-bold whitespace-nowrap">{j.pct} %</span>
                  </span>
                  <Barra jugadas={j.jugadas} ganadas={j.ganadas} maximo={max} />
                  <span className="mt-1 flex justify-between gap-3 text-lapiz">
                    {veces(j.ganadas, "ganada", "ganadas")} de {j.jugadas}
                    <span className="font-bold text-tapete">Ver más</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      {vista === "parejas" && (
        <section className="rounded-2xl bg-white p-4">
          <h2 className="mb-2 font-carta text-xl font-bold">Las que más se repiten</h2>
          <Leyenda />
          <ol className="divide-y divide-raya">
            {e.parejas.map((x) => (
              <li key={x.ids.join("-")} className="py-3">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="font-carta text-xl font-bold">{x.nombres.join(" y ")}</span>
                  <span className="font-bold whitespace-nowrap">{veces(x.jugadas, "vez", "veces")}</span>
                </p>
                <Barra jugadas={x.jugadas} ganadas={x.ganadas} maximo={maxPar} />
                <p className="mt-1 text-lapiz">{veces(x.ganadas, "ganada", "ganadas")} de {x.jugadas} ({x.pct} %)</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {vista === "partidas" && (
        <>
          <p className="text-white">Toca una partida para corregirla o borrarla.</p>
          {dias.map(([fecha, ps]) => (
            <section key={fecha} className="rounded-2xl bg-white p-4">
              <h2 className="font-carta text-xl font-bold">{fechaBonita(fecha)}</h2>
              <ul className="divide-y divide-raya">
                {[...ps].reverse().map((x) => {
                  const g = x.ganador, q = otro(g);
                  const puntos = (l: "a" | "b") => (l === "a" ? x.puntos_a : x.puntos_b) ?? "";
                  return (
                    <li key={x.id}>
                      <button type="button" onClick={() => setCorregir(x)}
                        className="grid w-full grid-cols-[1fr_auto] gap-x-3 py-3 text-left text-lg">
                        <span className="font-bold">
                          {x[g].map(nombre).join(" y ")}
                          <span className="ml-2 rounded bg-oro px-1.5 text-sm">ganan</span>
                        </span>
                        <span className="font-carta text-xl font-bold">{puntos(g)}</span>
                        <span className="text-lapiz">{x[q].map(nombre).join(" y ")}</span>
                        <span className="font-carta text-xl font-bold text-lapiz">{puntos(q)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}

      {ficha && <Ficha f={ficha} cerrar={() => setFicha(null)} />}
      {corregir && (
        <Corregir partida={corregir} jugadores={jugadores} cerrar={() => setCorregir(null)}
          hecho={() => { setCorregir(null); recargar(); }} />
      )}
    </div>
  );
}
