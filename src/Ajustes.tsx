import { useState } from "react";
import { AbrirCopia, BotonEnviar } from "./Copia";
import { useInstalar } from "./instalar";
import { TAMANOS, leerLetra, ponerLetra, type Tamano } from "./letra";
import { anadirJugador, cambiarJugador, llevaLaLibreta, quitarJugador } from "./libreta";
import { Aviso, Boton, Opciones, Panel } from "./piezas";
import type { Jugador, Libreta } from "./tipos";
import { mensaje } from "./util";

interface Props {
  libreta: Libreta;
  cambiar: (l: Libreta) => void;
  /** Sin definir mientras falte gente por poner la primera vez. */
  volver?: () => void;
  alAbrirCopia: (l: Libreta) => void;
}

export function Ajustes({ libreta, cambiar, volver, alAbrirCopia }: Props) {
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");
  const [letra, setLetra] = useState(leerLetra);
  const [abierto, setAbierto] = useState<string | null>(null);
  const { pedir, explicarIphone } = useInstalar();
  const activos = libreta.jugadores.filter((j) => j.activo);
  const editado = activos.find((j) => j.id === abierto);

  function hacer(nueva: () => Libreta): boolean {
    setError("");
    try {
      cambiar(nueva());
      return true;
    } catch (x) {
      setError(mensaje(x));
      return false;
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="font-carta text-3xl font-bold text-white">¿Quiénes jugáis?</h1>
      <p className="text-white">
        Pon a cada uno como se le llama en la mesa. Hacen falta al menos cuatro, y marcar quién lleva la libreta.
      </p>
      <form className="flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (nombre.trim() && hacer(() => anadirJugador(libreta, nombre))) setNombre("");
      }}>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre del jugador"
          placeholder="Nombre o mote" maxLength={30} autoCapitalize="words" autoComplete="off"
          className="min-h-14 min-w-0 flex-1 rounded-xl bg-white px-4 text-xl placeholder:text-lapiz" />
        <button type="submit" className="min-h-14 rounded-xl bg-oro px-4 text-lg font-bold">Añadir</button>
      </form>
      {error && !editado && <Aviso>{error}</Aviso>}
      {activos.length > 0 && (
        <ul className="divide-y divide-raya rounded-2xl bg-white px-4">
          {activos.map((j) => (
            <li key={j.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="text-xl font-bold break-words">{j.nombre}</p>
                {j.soy_yo && <p className="text-lapiz">Lleva la libreta</p>}
              </div>
              <button type="button" onClick={() => { setError(""); setAbierto(j.id); }} aria-label={`Cambiar ${j.nombre}`}
                className="min-h-12 px-2 font-bold text-tapete">Cambiar</button>
            </li>
          ))}
        </ul>
      )}
      {!activos.some((j) => j.soy_yo) && activos.length > 0 && (
        <div className="rounded-2xl bg-white p-4">
          <h2 className="mb-3 font-carta text-xl font-bold">¿Quién lleva la libreta?</h2>
          <p className="mb-3 text-lapiz">Al decir «hemos ganado», la app sabrá que es su pareja.</p>
          <div className="grid grid-cols-2 gap-2">
            {activos.map((j) => (
              <Boton key={j.id} tono="claro" onClick={() => hacer(() => llevaLaLibreta(libreta, j.id))}>{j.nombre}</Boton>
            ))}
          </div>
        </div>
      )}
      {volver && <Boton tono="oro" onClick={volver}>Listo</Boton>}
      <section className="space-y-3 rounded-2xl bg-white p-4">
        <h2 className="font-carta text-xl font-bold">Tamaño de letra</h2>
        <Opciones nombre="Tamaño de letra" valor={letra} opciones={TAMANOS.map((t): [Tamano, string] => [t.id, t.nombre])}
          cambiar={(t) => { ponerLetra(t); setLetra(t); }} />
      </section>
      <section className="space-y-3 rounded-2xl bg-white p-4">
        <h2 className="font-carta text-xl font-bold">Copia de los datos</h2>
        {libreta.partidas.length > 0 ? (
          <>
            <p>
              Las partidas solo están en este móvil. Envía una copia para no perderlas, o para que otra persona las vea
              en su Libreta de mus.
            </p>
            <BotonEnviar libreta={libreta} />
          </>
        ) : <p>¿Te han pasado una copia? Guárdala en el móvil y ábrela aquí.</p>}
        <AbrirCopia libreta={libreta} alAbrir={alAbrirCopia} />
      </section>
      {pedir && <Boton tono="tapete" onClick={pedir}>Instalar en este móvil</Boton>}
      {explicarIphone && (
        <p className="text-white">Para instalarla: en Safari, pulsa Compartir y luego «Añadir a pantalla de inicio».</p>
      )}
      {editado && (
        <Cambiar key={editado.id} j={editado} libreta={libreta} error={error} hacer={hacer} cerrar={() => setAbierto(null)} />
      )}
    </div>
  );
}

function Cambiar({ j, libreta, error, hacer, cerrar }: {
  j: Jugador; libreta: Libreta; error: string; cerrar: () => void; hacer: (nueva: () => Libreta) => boolean;
}) {
  const [nombre, setNombre] = useState(j.nombre);
  const [alias, setAlias] = useState(j.alias.join(", "));
  const [quitar, setQuitar] = useState(false);
  const campo = "mt-1 min-h-14 w-full rounded-xl border-2 border-raya px-3 text-xl font-normal";
  return (
    <Panel titulo={j.nombre} cerrar={cerrar}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const lista = alias.split(",").map((t) => t.trim()).filter(Boolean);
        if (hacer(() => cambiarJugador(libreta, j.id, { nombre, alias: lista }))) cerrar();
      }}>
        {error && <Aviso>{error}</Aviso>}
        <label className="block font-bold">Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={30} className={campo} />
        </label>
        <label className="block font-bold">También le llaman
          <input value={alias} onChange={(e) => setAlias(e.target.value)} className={campo} />
          <span className="font-normal text-lapiz">Separa los motes con comas. Aquí se guardan también los nombres que el teléfono oyó mal y corregiste.</span>
        </label>
        <Boton type="submit">Guardar</Boton>
        {!j.soy_yo && <Boton tono="claro" onClick={() => { if (hacer(() => llevaLaLibreta(libreta, j.id))) cerrar(); }}>Es quien lleva la libreta</Boton>}
        {quitar ? (
          <>
            <p>Dejará de salir para apuntar partidas. Las que ya jugó se conservan.</p>
            <div className="grid grid-cols-2 gap-3">
              <Boton tono="claro" onClick={() => setQuitar(false)}>No quitar</Boton>
              <Boton tono="rojo" onClick={() => { if (hacer(() => quitarJugador(libreta, j.id))) cerrar(); }}>Sí, quitar</Boton>
            </div>
          </>
        ) : <Boton tono="claro" className="text-copa!" onClick={() => setQuitar(true)}>Quitar jugador</Boton>}
      </form>
    </Panel>
  );
}
