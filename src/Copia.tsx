import { useRef, useState } from "react";
import { enviarCopia, sinCopia } from "./almacen";
import { deCopia, recientes } from "./libreta";
import { Aviso, Boton, Panel } from "./piezas";
import type { Libreta } from "./tipos";
import { fechaBonita, mensaje, veces } from "./util";

export function BotonEnviar({ libreta, tono = "verde", alEnviar }: {
  libreta: Libreta; tono?: "verde" | "tapete"; alEnviar?: () => void;
}) {
  return <Boton tono={tono} onClick={() => void enviarCopia(libreta).then(alEnviar)}>Enviar una copia</Boton>;
}

const resumen = (l: Libreta) => {
  const [ultima] = recientes(l);
  return ultima
    ? `${veces(l.partidas.length, "partida", "partidas")}, la última: ${fechaBonita(ultima.fecha).toLowerCase()}`
    : "ninguna partida";
};

export function AbrirCopia({ libreta, alAbrir }: { libreta: Libreta; alAbrir: (l: Libreta) => void }) {
  const campo = useRef<HTMLInputElement>(null);
  const [nueva, setNueva] = useState<Libreta | null>(null);
  const [error, setError] = useState("");

  function aceptar(l: Libreta) {
    try {
      alAbrir(l);
      setNueva(null);
    } catch (x) {
      setNueva(null);
      setError(mensaje(x));
    }
  }

  async function elegir(archivo: File | undefined) {
    if (!archivo) return;
    setError("");
    try {
      const l = deCopia(await archivo.text());
      if (libreta.partidas.length) setNueva(l);
      else aceptar(l);
    } catch (x) {
      setError(mensaje(x));
    }
  }

  const enCopia = new Set(nueva?.partidas.map((p) => p.id));
  const perdidas = libreta.partidas.filter((p) => !enCopia.has(p.id)).length;
  return (
    <>
      <Boton tono="claro" onClick={() => campo.current?.click()}>Abrir una copia</Boton>
      <input ref={campo} type="file" accept=".txt,.json,text/plain,application/json" className="hidden" aria-label="Archivo de la copia"
        onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
      {error && <Aviso>{error}</Aviso>}
      {nueva && (
        <Panel titulo="¿Cambiar por la copia?" cerrar={() => setNueva(null)}>
          <dl className="space-y-3">
            <div><dt className="font-bold">En la copia</dt><dd>{resumen(nueva)}</dd></div>
            <div><dt className="font-bold">En este móvil</dt><dd>{resumen(libreta)}</dd></div>
          </dl>
          <div className="mt-4 space-y-3">
            {perdidas > 0 && (
              <Aviso>
                {perdidas === 1 ? "Se perderá 1 partida que no está" : `Se perderán ${perdidas} partidas que no están`} en la copia.
              </Aviso>
            )}
            <Boton tono={perdidas ? "rojo" : "verde"} onClick={() => aceptar(nueva)}>Cambiar por la copia</Boton>
            <Boton tono="claro" onClick={() => setNueva(null)}>Dejarlo como está</Boton>
          </div>
        </Panel>
      )}
    </>
  );
}

/** Los datos solo están en este móvil: se recuerda de vez en cuando. */
export function RecordarCopia({ libreta }: { libreta: Libreta }) {
  const [n, setN] = useState(sinCopia);
  if (n < 10) return null;
  return (
    <div className="space-y-3 rounded-2xl bg-white p-4">
      <p className="text-lg">Llevas <b>{n} partidas</b> sin guardar una copia. Envíatela por WhatsApp o correo por si le pasa algo al móvil.</p>
      <BotonEnviar libreta={libreta} alEnviar={() => setN(sinCopia())} />
    </div>
  );
}
