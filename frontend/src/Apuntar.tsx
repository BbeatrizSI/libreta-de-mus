import { useEffect, useState } from "react";
import { EditorPartida } from "./EditorPartida";
import { Aviso, Boton, Naipe } from "./piezas";
import type { Borrador, Jugador } from "./tipos";
import { aEnvio, api, falta, fechaBonita, hoy, mensaje, vacia, veces } from "./util";
import { hayVoz, useVoz } from "./voz";

interface Estado {
  paso: "inicio" | "escribir" | "revisar" | "guardado";
  texto: string;
  fecha: string;
  partidas: Borrador[];
  envio: string;
}

const nuevo = (): Estado => ({
  paso: "inicio", texto: "", fecha: hoy(), partidas: [],
  envio: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
});

// Lo que está a medias sobrevive a cerrar la página o a quedarse sin cobertura.
const LUGAR = "mus-a-medias";
function recuperar(): Estado {
  try {
    const e = JSON.parse(localStorage.getItem(LUGAR) ?? "null") as Estado | null;
    if (e && e.paso !== "guardado") return e;
  } catch { /* sin almacenamiento */ }
  return nuevo();
}

function Micro() {
  return (
    <svg viewBox="0 0 24 24" className="size-20" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7" />
    </svg>
  );
}

export function Apuntar({ jugadores, verEstadisticas }: { jugadores: Jugador[]; verEstadisticas: () => void }) {
  const [e, setE] = useState(recuperar);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const poner = (c: Partial<Estado>) => setE((x) => ({ ...x, ...c }));
  const voz = useVoz(setError);

  useEffect(() => {
    try {
      localStorage.setItem(LUGAR, JSON.stringify(e));
    } catch { /* sin almacenamiento */ }
  }, [e]);
  useEffect(() => { window.scrollTo(0, 0); }, [e.paso]);

  async function entender(texto: string) {
    if (!texto.trim()) return setError("No he oído nada. Prueba otra vez, un poco más cerca del teléfono.");
    poner({ texto });
    setError("");
    setOcupado(true);
    try {
      const r = await api<{ fecha: string; partidas: Borrador[] }>("POST", "interpretar", { texto, hoy: hoy() });
      if (r.partidas.length) poner({ ...r, paso: "revisar" });
      else {
        poner({ paso: "escribir" });
        setError("No he encontrado ninguna partida en la frase. Corrígela aquí o vuelve a hablar.");
      }
    } catch (x) {
      poner({ paso: "escribir" });
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }

  async function guardar() {
    setError("");
    setOcupado(true);
    const correcciones = e.partidas.flatMap((p) => [...p.a, ...p.b])
      .filter((h) => h.oido && h.oido !== "yo" && h.id !== null);
    try {
      await api("POST", "partidas", {
        fecha: e.fecha, envio: e.envio, correcciones, partidas: e.partidas.map(aEnvio),
      });
      poner({ paso: "guardado" });
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }

  function hablar() {
    setError("");
    setE(nuevo());
    voz.empezar();
  }
  function empezarDeNuevo() {
    setError("");
    setE(nuevo());
  }

  if (voz.escuchando)
    return (
      <div className="flex flex-1 flex-col items-center gap-4 pt-1 text-white">
        <h1 className="font-carta text-3xl font-bold">Te escucho…</h1>
        <button type="button" aria-label="Ya está" onClick={() => entender(voz.parar())}
          className="relative my-5 grid size-32 [@media(max-height:700px)]:my-3 [@media(max-height:700px)]:size-24 place-items-center rounded-full bg-copa">
          <span className="onda absolute inset-0 rounded-full bg-copa" />
          <span className="onda onda-2 absolute inset-0 rounded-full bg-copa" />
          <span className="relative"><Micro /></span>
        </button>
        <p aria-live="polite" className="w-full text-center text-xl">
          {voz.texto || <span className="opacity-80">Di con quién, contra quién y cómo quedasteis.</span>}
        </p>
        <div className="mt-auto w-full space-y-3">
          <Boton tono="oro" className="min-h-16 text-xl" onClick={() => entender(voz.parar())}>Ya está</Boton>
          <Boton tono="tapete" onClick={voz.parar}>Cancelar</Boton>
        </div>
      </div>
    );

  if (ocupado && e.paso !== "revisar")
    return <p role="status" className="pt-24 text-center font-carta text-2xl font-bold text-white">Un momento…</p>;

  if (e.paso === "guardado")
    return (
      <div className="flex flex-1 flex-col gap-6 pt-6">
        <Naipe>
          <div className="py-8 text-center" role="status">
            <p className="font-carta text-4xl font-bold">Apuntado</p>
            <p className="mt-3 text-xl">
              {veces(e.partidas.length, "partida guardada", "partidas guardadas")}
            </p>
            <p className="text-lapiz">{fechaBonita(e.fecha)}</p>
          </div>
        </Naipe>
        <Boton tono="oro" onClick={verEstadisticas}>Ver estadísticas</Boton>
        <Boton tono="tapete" onClick={empezarDeNuevo}>Apuntar más</Boton>
      </div>
    );

  if (e.paso === "revisar") {
    const cambiar = (i: number, p: Borrador) => poner({ partidas: e.partidas.map((x, k) => (k === i ? p : x)) });
    const pendiente = e.partidas.map(falta).findIndex(Boolean);
    return (
      <div className="space-y-4">
        <h1 className="font-carta text-3xl font-bold text-white">¿Está bien así?</h1>
        {e.texto && (
          <p className="text-white">
            Has dicho: «{e.texto}»{" "}
            <button type="button" onClick={() => poner({ paso: "escribir" })}
              className="min-h-11 font-bold text-oro underline underline-offset-4">Corregir la frase</button>
          </p>
        )}
        <label className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-white px-4 font-bold">
          {fechaBonita(e.fecha)}
          <input type="date" value={e.fecha} max={hoy()} aria-label="Día de las partidas"
            onChange={(x) => x.target.value && poner({ fecha: x.target.value })}
            className="min-h-11 text-tapete" />
        </label>
        {e.partidas.map((p, i) => (
          <Naipe key={i} palo={i}>
            <div className="mb-2 flex min-h-11 items-center justify-between">
              <h2 className="pl-1 font-carta text-xl font-bold">Partida {i + 1}</h2>
              {e.partidas.length > 1 && (
                <button type="button" onClick={() => poner({ partidas: e.partidas.filter((_, k) => k !== i) })}
                  className="min-h-11 px-2 font-bold text-copa">Quitar</button>
              )}
            </div>
            <EditorPartida partida={p} jugadores={jugadores} cambiar={(x) => cambiar(i, x)} />
            {falta(p) && <p className="mt-2 text-center font-bold text-copa">{falta(p)}</p>}
          </Naipe>
        ))}
        <Boton tono="tapete" onClick={() => {
          const u = e.partidas.at(-1);
          poner({ partidas: [...e.partidas, u ? { ...u, puntos_a: null, puntos_b: null, ganador: null } : vacia()] });
        }}>Añadir otra partida</Boton>
        {error && <Aviso>{error}</Aviso>}
        <Boton tono="oro" className="min-h-16 text-xl" disabled={ocupado || pendiente >= 0} onClick={guardar}>
          {ocupado ? "Guardando…" : pendiente >= 0 ? `Partida ${pendiente + 1}: ${falta(e.partidas[pendiente]!)?.toLowerCase()}` : "Guardar"}
        </Boton>
        <Boton tono="tapete" onClick={empezarDeNuevo}>Empezar de nuevo</Boton>
      </div>
    );
  }

  if (e.paso === "escribir")
    return (
      <form className="space-y-4" onSubmit={(x) => { x.preventDefault(); entender(e.texto); }}>
        <h1 className="font-carta text-3xl font-bold text-white">
          <label htmlFor="frase">Cuéntalo por escrito</label>
        </h1>
        {error && <Aviso>{error}</Aviso>}
        <textarea id="frase" rows={6} value={e.texto} onChange={(x) => poner({ texto: x.target.value })}
          placeholder="Con Paco contra Luis y Manolo. Hemos ganado 3 a 2."
          className="w-full rounded-xl bg-white p-4 text-xl placeholder:text-lapiz" />
        {!hayVoz && <p className="text-white">También puedes dictar con el micrófono del teclado.</p>}
        <Boton type="submit" tono="oro" className="min-h-16 text-xl">Continuar</Boton>
        {hayVoz && <Boton tono="tapete" onClick={hablar}>Volver a hablar</Boton>}
        <Boton tono="tapete" onClick={empezarDeNuevo}>Cancelar</Boton>
      </form>
    );

  const activos = jugadores.filter((j) => j.activo && !j.soy_yo).map((j) => j.nombre);
  const [x = "Paco", y = "Luis", z = "Manolo"] = activos;
  return (
    <div className="flex flex-1 flex-col items-center gap-5 pt-2 text-white">
      <h1 className="text-center font-carta text-3xl font-bold">¿Cómo ha ido hoy?</h1>
      <button type="button" onClick={() => (hayVoz ? hablar() : poner({ paso: "escribir" }))}
        className="mt-2 grid size-52 [@media(max-height:700px)]:size-44 place-items-center content-center gap-1 rounded-full bg-oro text-tinta shadow-[0_8px_0_#b9830a] active:translate-y-1 active:shadow-[0_4px_0_#b9830a]">
        <Micro />
        <span className="font-carta text-2xl font-bold">{hayVoz ? "Hablar" : "Contarlo"}</span>
      </button>
      {error && <div className="w-full pt-2"><Aviso>{error}</Aviso></div>}
      <div className="mt-3 w-full text-center text-lg">
        <p className="font-bold">Por ejemplo:</p>
        <p>«Con {x} contra {y} y {z}. La primera la hemos ganado 3 a 2 y la segunda la hemos perdido 4 a 0.»</p>
      </div>
      <div className="mt-auto grid w-full grid-cols-2 gap-3">
        <Boton tono="tapete" onClick={() => { setError(""); poner({ paso: "escribir" }); }}>Escribirlo</Boton>
        <Boton tono="tapete" onClick={() => {
          setError("");
          const p = vacia();
          p.a[0]!.id = jugadores.find((j) => j.soy_yo)?.id ?? null;
          poner({ paso: "revisar", texto: "", partidas: [p] });
        }}>Rellenarlo a mano</Boton>
      </div>
    </div>
  );
}
