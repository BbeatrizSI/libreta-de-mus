"""Base de datos: un único fichero SQLite (variable MUS_DB, por defecto mus.db)."""
import os
import sqlite3
from pathlib import Path

ESQUEMA = """
CREATE TABLE IF NOT EXISTS jugadores (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  soy_yo INTEGER NOT NULL DEFAULT 0,
  activo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS alias (
  id INTEGER PRIMARY KEY,
  jugador_id INTEGER NOT NULL REFERENCES jugadores(id) ON DELETE CASCADE,
  texto TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS partidas (
  id INTEGER PRIMARY KEY,
  fecha TEXT NOT NULL,
  a1 INTEGER NOT NULL REFERENCES jugadores(id),
  a2 INTEGER NOT NULL REFERENCES jugadores(id),
  b1 INTEGER NOT NULL REFERENCES jugadores(id),
  b2 INTEGER NOT NULL REFERENCES jugadores(id),
  puntos_a INTEGER,
  puntos_b INTEGER,
  ganador TEXT NOT NULL CHECK (ganador IN ('a', 'b'))
);
CREATE INDEX IF NOT EXISTS partidas_fecha ON partidas(fecha);
-- Evita guardar dos veces lo mismo si falla la cobertura y se reintenta.
CREATE TABLE IF NOT EXISTS envios (id TEXT PRIMARY KEY);
"""


def ruta() -> str:
    return os.environ.get("MUS_DB") or str(Path(__file__).parent / "mus.db")


def conectar() -> sqlite3.Connection:
    con = sqlite3.connect(ruta(), timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def crear_tablas() -> None:
    con = conectar()
    con.executescript(ESQUEMA)
    con.close()


def jugadores(con, solo_activos=False) -> list[dict]:
    alias: dict[int, list[str]] = {}
    for f in con.execute("SELECT jugador_id, texto FROM alias ORDER BY id"):
        alias.setdefault(f["jugador_id"], []).append(f["texto"])
    filas = con.execute("SELECT * FROM jugadores ORDER BY soy_yo DESC, nombre COLLATE NOCASE")
    return [
        {"id": f["id"], "nombre": f["nombre"], "soy_yo": bool(f["soy_yo"]),
         "activo": bool(f["activo"]), "alias": alias.get(f["id"], [])}
        for f in filas if f["activo"] or not solo_activos
    ]


def partidas(con, desde: str | None = None) -> list[dict]:
    """De la más reciente a la más antigua."""
    filas = con.execute(
        "SELECT * FROM partidas WHERE fecha >= ? ORDER BY fecha DESC, id DESC", (desde or "",))
    return [
        {"id": f["id"], "fecha": f["fecha"], "a": [f["a1"], f["a2"]], "b": [f["b1"], f["b2"]],
         "puntos_a": f["puntos_a"], "puntos_b": f["puntos_b"], "ganador": f["ganador"]}
        for f in filas
    ]
