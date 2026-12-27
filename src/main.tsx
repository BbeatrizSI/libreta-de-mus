import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Ajustes } from "./Ajustes";
import { contarSinCopia, escribir, leer, sinCopia } from "./almacen";
import { Apuntar } from "./Apuntar";
import { Estadisticas } from "./Estadisticas";
import { leerLetra, ponerLetra } from "./letra";
import { apuntar } from "./libreta";
import type { Libreta } from "./tipos";

type Pagina = "apuntar" | "estadisticas" | "ajustes";

const lista = ({ jugadores }: Libreta) =>
  jugadores.filter((x) => x.activo).length >= 4 && jugadores.some((x) => x.activo && x.soy_yo);

function App({ inicial }: { inicial: Libreta }) {
  const [libreta, setLibreta] = useState(inicial);
  const [pagina, setPagina] = useState<Pagina>(lista(inicial) ? "apuntar" : "ajustes");

  /** Primero al móvil y luego a la pantalla: si falla, lanza el error y no se ve nada como guardado. */
  const cambiar = (l: Libreta) => { escribir(l); setLibreta(l); };
  const ir = (p: Pagina) => { setPagina(p); window.scrollTo(0, 0); };
  const completa = lista(libreta);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      {pagina !== "ajustes" && (
        <div className="flex items-center justify-between text-white">
          <span className="font-carta font-bold">Libreta de mus</span>
          <button type="button" onClick={() => ir("ajustes")}
            className="min-h-12 font-bold underline underline-offset-4">Ajustes</button>
        </div>
      )}
      {pagina === "apuntar" && (
        <Apuntar libreta={libreta} verEstadisticas={() => ir("estadisticas")}
          alGuardar={(fecha, partidas) => {
            cambiar(apuntar(libreta, fecha, partidas));
            contarSinCopia(sinCopia() + partidas.length);
          }} />
      )}
      {pagina === "estadisticas" && <Estadisticas libreta={libreta} cambiar={cambiar} apuntar={() => ir("apuntar")} />}
      {pagina === "ajustes" && (
        <Ajustes libreta={libreta} cambiar={cambiar} volver={completa ? () => ir("apuntar") : undefined}
          alAbrirCopia={(l) => {
            cambiar(l);
            contarSinCopia(0);
            if (lista(l)) ir("estadisticas");
          }} />
      )}
      {completa && (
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

ponerLetra(leerLetra());

const raiz = createRoot(document.getElementById("app")!);
try {
  raiz.render(<App inicial={leer()} />);
} catch {
  // Mejor no abrir que machacar unos datos que no se han podido leer.
  raiz.render(
    <p className="p-6 text-xl text-white">
      No se han podido leer las partidas guardadas en este navegador. Comprueba que permite guardar datos y vuelve a abrir la app.
    </p>,
  );
}
