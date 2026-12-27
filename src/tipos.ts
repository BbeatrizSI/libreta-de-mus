export type Lado = "a" | "b";

export interface Jugador {
  id: string;
  nombre: string;
  soy_yo: boolean;
  activo: boolean;
  alias: string[];
}

/** Un sitio en la mesa. `oido` es lo que entendió el teléfono cuando no coincide con un nombre. */
export interface Hueco {
  id: string | null;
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
  id: string;
  fecha: string;
  a: string[];
  b: string[];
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
  id: string;
  nombre: string;
  racha: number;
  dias: { fecha: string; jugadas: number; ganadas: number }[];
  companeros: (Cuenta & { id: string; nombre: string })[];
}

export interface Pareja extends Cuenta {
  ids: string[];
  nombres: string[];
  ultima: string;
}

export interface Estadisticas {
  total: number;
  dias: number;
  jugadores: FichaJugador[];
  parejas: Pareja[];
}

/** Todo lo que guarda la app. Es también lo que va dentro de una copia. */
export interface Libreta {
  jugadores: Jugador[];
  partidas: Partida[]; // en el orden en que se apuntaron
}
