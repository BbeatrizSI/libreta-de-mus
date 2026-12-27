import { useEffect, useRef, type ReactNode } from "react";

const TONOS = {
  oro: "bg-oro text-tinta active:bg-oro/80",
  verde: "bg-tapete text-white active:bg-tapete-hondo",
  claro: "bg-white text-tinta border-2 border-raya active:bg-tapete-claro",
  tapete: "bg-tapete-hondo text-white active:bg-black/40",
  rojo: "bg-copa text-white active:bg-copa/80",
};

export function Boton({ tono = "verde", className = "", ...p }: {
  tono?: keyof typeof TONOS; className?: string; children: ReactNode;
  onClick?: () => void; disabled?: boolean; type?: "button" | "submit";
}) {
  return (
    <button type="button" {...p}
      className={`min-h-14 w-full rounded-xl px-4 py-2 text-lg font-bold disabled:opacity-50 ${TONOS[tono]} ${className}`} />
  );
}

/**
 * Una carta de la baraja. El marco lleva «la pinta»: sin cortes en oros,
 * uno en copas, dos en espadas y tres en bastos.
 */
export function Naipe({ palo = 0, children }: { palo?: number; children: ReactNode }) {
  const cortes = Array.from({ length: palo % 4 }, (_, i) => i);
  return (
    <section className="rounded-2xl bg-white p-2">
      <div className="relative rounded-xl border-2 border-tapete p-2">
        {["-top-0.5", "-bottom-0.5"].map((lado) => (
          <div key={lado} aria-hidden="true" className={`absolute inset-x-0 flex justify-center gap-6 ${lado}`}>
            {cortes.map((i) => <span key={i} className="h-0.5 w-3 bg-white" />)}
          </div>
        ))}
        {children}
      </div>
    </section>
  );
}

export function Aviso({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl bg-oro-claro p-4 font-semibold text-tinta">{children}</p>;
}

/** Panel que sube desde abajo. */
export function Panel({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={titulo} onClose={cerrar}
      onClick={(e) => e.target === ref.current && cerrar()}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-lg rounded-t-3xl bg-white text-tinta">
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-carta text-2xl font-bold">{titulo}</h2>
          <button type="button" onClick={cerrar}
            className="min-h-12 shrink-0 rounded-xl px-3 font-bold text-tapete">Cerrar</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Opciones<T extends string>({ valor, opciones, cambiar, nombre }: {
  valor: T; opciones: [T, string][]; cambiar: (v: T) => void; nombre: string;
}) {
  return (
    <div role="group" aria-label={nombre} className="flex gap-1 rounded-xl bg-tapete-hondo p-1">
      {opciones.map(([v, t]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => cambiar(v)}
          className={`min-h-12 flex-1 rounded-lg px-1 font-bold ${v === valor ? "bg-white text-tinta" : "text-white"}`}>
          {t}
        </button>
      ))}
    </div>
  );
}
