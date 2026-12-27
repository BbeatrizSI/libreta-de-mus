export type Lado = "a" | "b";

export interface Jugador {
  id: number;
  nombre: string;
  soy_yo: boolean;
  activo: boolean;
  alias: string[];
}

/** Un sitio en la mesa. `oido` es lo que entendió el teléfono cuando no coincide con un nombre. */
export interface Hueco {
  id: number | null;
  oido: string | null;
}

export interface Borrador {
  a: Hueco[];
  b: Hueco[];
  puntos_a: number | null;
  puntos_b: number | null;
  ganador: Lado | null;
}

export interface Partida {
  id: number;
  fecha: string;
  a: number[];
  b: number[];
  puntos_a: number | null;
  puntos_b: number | null;
  ganador: Lado;
}

interface Cuenta {
  jugadas: number;
  ganadas: number;
  pct: number;
}

export interface FichaJugador extends Cuenta {
  id: number;
  nombre: string;
  racha: number;
  dias: { fecha: string; jugadas: number; ganadas: number }[];
  companeros: (Cuenta & { id: number; nombre: string })[];
}

export interface Pareja extends Cuenta {
  ids: number[];
  nombres: string[];
  ultima: string;
}

export interface Estadisticas {
  total: number;
  dias: number;
  jugadores: FichaJugador[];
  parejas: Pareja[];
}
