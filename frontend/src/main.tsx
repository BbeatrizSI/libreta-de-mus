import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Apuntar } from "./Apuntar";
import { Estadisticas } from "./Estadisticas";
import { Jugadores } from "./Jugadores";
import { Aviso, Boton } from "./piezas";
import type { Jugador } from "./tipos";
import { ErrorApi, api, mensaje } from "./util";

type Pagina = "apuntar" | "estadisticas" | "jugadores";

const listos = (j: Jugador[]) => j.filter((x) => x.activo).length >= 4 && j.some((x) => x.activo && x.soy_yo);

function App() {
  const [pagina, setPagina] = useState<Pagina>("apuntar");
  const [jugadores, setJugadores] = useState<Jugador[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const j = await api<Jugador[]>("GET", "jugadores");
      setJugadores(j);
      if (!listos(j)) setPagina("jugadores");
    } catch (x) {
      setError(x);
    }
  }, []);

  useEffect(() => {
    // Enlace del tipo https://…/#clave=xxxx: entra sin tener que escribir nada.
    const m = location.hash.match(/^#clave=(.+)$/);
    if (!m) return void cargar();
    history.replaceState(null, "", "/");
    api("POST", "entrar", { clave: decodeURIComponent(m[1]!) }).then(cargar, setError);
  }, [cargar]);

  const ir = (p: Pagina) => { setPagina(p); window.scrollTo(0, 0); };
  const marco = "mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))]";

  if (error instanceof ErrorApi && error.codigo === 401)
    return <main className={marco}><Clave alEntrar={cargar} /></main>;
  if (!jugadores)
    return (
      <main className={`${marco} justify-center gap-4`}>
        {error ? <><Aviso>{mensaje(error)}</Aviso><Boton tono="oro" onClick={cargar}>Reintentar</Boton></>
          : <p role="status" className="text-center text-white">Cargando…</p>}
      </main>
    );

  const completo = listos(jugadores);
  return (
    <main className={`${marco} pb-[calc(6.5rem+env(safe-area-inset-bottom))]`}>
      {pagina !== "jugadores" && (
        <div className="flex items-center justify-between text-white">
          <span className="font-carta font-bold">Libreta de mus</span>
          <button type="button" onClick={() => ir("jugadores")}
            className="min-h-12 font-bold underline underline-offset-4">Jugadores</button>
        </div>
      )}
      {pagina === "apuntar" && <Apuntar jugadores={jugadores} verEstadisticas={() => ir("estadisticas")} />}
      {pagina === "estadisticas" && <Estadisticas jugadores={jugadores} apuntar={() => ir("apuntar")} />}
      {pagina === "jugadores" && (
        <Jugadores jugadores={jugadores} alCambiar={setJugadores} volver={completo ? () => ir("apuntar") : undefined} />
      )}
      {completo && (
        <nav className="fixed inset-x-0 bottom-0 bg-white pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto grid max-w-lg grid-cols-2 gap-2 p-2">
            {([["apuntar", "Apuntar"], ["estadisticas", "Estadísticas"]] as const).map(([p, t]) => (
              <button key={p} type="button" aria-current={pagina === p ? "page" : undefined} onClick={() => ir(p)}
                className={`min-h-16 rounded-xl text-xl font-bold ${pagina === p ? "bg-tapete text-white" : "text-tapete"}`}>
                {t}
              </button>
            ))}
          </div>
        </nav>
      )}
    </main>
  );
}

function Clave({ alEntrar }: { alEntrar: () => void }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  return (
    <form className="my-auto space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await api("POST", "entrar", { clave });
        alEntrar();
      } catch (x) {
        setError(mensaje(x));
      }
    }}>
      <h1 className="font-carta text-3xl font-bold text-white">Libreta de mus</h1>
      <label className="block text-lg text-white">Escribe la clave. Solo se pide una vez.
        <input value={clave} onChange={(e) => setClave(e.target.value)} autoCapitalize="none" autoComplete="off"
          className="mt-2 min-h-14 w-full rounded-xl bg-white px-4 text-xl text-tinta" />
      </label>
      {error && <Aviso>{error}</Aviso>}
      <Boton type="submit" tono="oro">Entrar</Boton>
    </form>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
