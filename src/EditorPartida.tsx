import { useState } from "react";
import { Panel } from "./piezas";
import type { Borrador, Jugador, Lado } from "./tipos";
import { otro } from "./util";

interface Props {
  partida: Borrador;
  jugadores: Jugador[];
  cambiar: (p: Borrador) => void;
}

const clave = (l: Lado) => (l === "a" ? "puntos_a" : "puntos_b");

export function EditorPartida({ partida, jugadores, cambiar }: Props) {
  const [sitio, setSitio] = useState<{ lado: Lado; i: number } | null>(null);
  const nombre = (id: string | null) => jugadores.find((j) => j.id === id)?.nombre;

  function sentar(id: string) {
    if (!sitio) return;
    const p: Borrador = { ...partida, a: [...partida.a], b: [...partida.b] };
    const aqui = p[sitio.lado][sitio.i]!;
    // Si ya estaba sentado en otro sitio, se cambian.
    for (const l of ["a", "b"] as const)
      p[l] = p[l].map((h) => (h.id === id ? { ...h, id: aqui.id } : h));
    p[sitio.lado][sitio.i] = { id, oido: aqui.oido };
    cambiar(p);
    setSitio(null);
  }

  function sumar(lado: Lado, n: number) {
    const p = { ...partida, puntos_a: partida.puntos_a ?? 0, puntos_b: partida.puntos_b ?? 0 };
    p[clave(lado)] = Math.min(99, Math.max(0, p[clave(lado)] + n));
    p.ganador = p.puntos_a === p.puntos_b ? null : p.puntos_a > p.puntos_b ? "a" : "b";
    cambiar(p);
  }

  function gana(lado: Lado) {
    const { puntos_a: x, puntos_b: y } = partida;
    const p = { ...partida, ganador: lado };
    if (x === null || y === null || x === y) p.puntos_a = p.puntos_b = null;
    else {
      p[clave(lado)] = Math.max(x, y);
      p[clave(otro(lado))] = Math.min(x, y);
    }
    cambiar(p);
  }

  const pareja = (lado: Lado) => {
    const ganan = partida.ganador === lado;
    const puntos = partida[clave(lado)];
    const quienes = partida[lado].map((h) => nombre(h.id) ?? "sin poner").join(" y ");
    return (
      <div className={`rounded-xl p-2 ${ganan ? "bg-oro-claro" : "bg-tapete-claro/50"}`}>
        <div className="grid grid-cols-2 gap-2">
          {partida[lado].map((h, i) => (
            <button key={i} type="button" onClick={() => setSitio({ lado, i })}
              className={`min-h-14 min-w-0 rounded-lg border-2 px-1 py-1 leading-tight font-bold break-words ${
                h.id === null ? "border-dashed border-copa bg-white text-copa" : "border-raya bg-white text-lg"}`}>
              {nombre(h.id) ?? "¿Quién?"}
              {h.oido && <span className="block text-sm font-normal text-lapiz">oí «{h.oido}»</span>}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-1">
          <button type="button" aria-pressed={ganan} aria-label={`Ganan ${quienes}`} onClick={() => gana(lado)}
            className={`min-h-11 rounded-lg px-2 text-sm font-bold ${
              ganan ? "bg-oro text-tinta" : "border-2 border-raya bg-white text-lapiz"}`}>
            {ganan ? "Ganaron" : "¿Ganaron?"}
          </button>
          <div className="flex items-center">
            <button type="button" aria-label={`Quitar un juego a ${quienes}`} onClick={() => sumar(lado, -1)}
              className="size-11 rounded-lg border-2 border-raya bg-white text-2xl font-bold">−</button>
            <output className="w-10 text-center font-carta text-3xl font-bold">{puntos ?? "–"}</output>
            <button type="button" aria-label={`Sumar un juego a ${quienes}`} onClick={() => sumar(lado, 1)}
              className="size-11 rounded-lg border-2 border-raya bg-white text-2xl font-bold">+</button>
          </div>
        </div>
      </div>
    );
  };

  const sentados = [...partida.a, ...partida.b].map((h) => h.id);
  return (
    <>
      {pareja("a")}
      <p className="py-1 text-center font-carta font-bold text-lapiz">contra</p>
      {pareja("b")}
      {sitio && (
        <Panel titulo="¿Quién jugaba aquí?" cerrar={() => setSitio(null)}>
          <div className="grid grid-cols-2 gap-3">
            {jugadores.filter((j) => j.activo || sentados.includes(j.id)).map((j) => (
              <button key={j.id} type="button" onClick={() => sentar(j.id)}
                className={`min-h-16 rounded-xl border-2 px-2 text-xl font-bold break-words ${
                  sentados.includes(j.id) ? "border-raya bg-tapete-claro/50 text-lapiz" : "border-tapete bg-white"}`}>
                {j.nombre}
                {sentados.includes(j.id) && <span className="block text-sm font-normal">ya está en la mesa</span>}
              </button>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
