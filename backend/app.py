"""API de la libreta de mus. También sirve la web ya compilada (carpeta estatico/)."""
import hmac
import os
import sqlite3
from datetime import date
from pathlib import Path

from flask import Flask, abort, g, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException

import datos
from estadisticas import calcular
from interprete import interpretar, normalizar

ESTATICO = Path(__file__).parent / "estatico"
CLAVE = os.environ.get("MUS_CLAVE", "")  # vacía = sin clave (solo para usar en casa)

app = Flask(__name__, static_folder=None)
app.json.ensure_ascii = False
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024
datos.crear_tablas()


def bd() -> sqlite3.Connection:
    if "con" not in g:
        g.con = datos.conectar()
    return g.con


@app.teardown_appcontext
def _cerrar(_):
    if con := g.pop("con", None):
        con.close()


@app.errorhandler(HTTPException)
def _error(e):
    return jsonify(error=e.description), e.code


def cuerpo() -> dict:
    d = request.get_json(silent=True)
    if not isinstance(d, dict):
        abort(400, "Petición no válida")
    return d


def fecha_valida(v) -> str:
    try:
        return date.fromisoformat(v).isoformat()
    except (TypeError, ValueError):
        abort(400, "Fecha no válida")


# ---------------------------------------------------------------- clave

@app.before_request
def _comprobar_clave():
    if not CLAVE or not request.path.startswith("/api/") or request.path == "/api/entrar":
        return
    if not hmac.compare_digest(request.cookies.get("clave", "").encode(), CLAVE.encode()):
        abort(401, "Hace falta la clave")


@app.post("/api/entrar")
def entrar():
    if CLAVE and not hmac.compare_digest(str(cuerpo().get("clave", "")).strip().encode(), CLAVE.encode()):
        abort(401, "Esa clave no es")
    r = jsonify(ok=True)
    r.set_cookie("clave", CLAVE, max_age=60 * 60 * 24 * 400, httponly=True, samesite="Lax",
                 secure=request.headers.get("X-Forwarded-Proto", request.scheme) == "https")
    return r


# ---------------------------------------------------------------- jugadores

@app.get("/api/jugadores")
def ver_jugadores():
    return jsonify(datos.jugadores(bd()))


def _nombre(d) -> str:
    n = " ".join(str(d.get("nombre", "")).split())[:30]
    if not n:
        abort(400, "Falta el nombre")
    return n


def _libre(nombre: str, salvo: int | None = None) -> None:
    for j in datos.jugadores(bd(), solo_activos=True):
        if j["id"] != salvo and normalizar(j["nombre"]) == normalizar(nombre):
            abort(409, f"Ya hay un {j['nombre']}. Ponle apellido o mote para distinguirlos.")


@app.post("/api/jugadores")
def nuevo_jugador():
    nombre = _nombre(cuerpo())
    _libre(nombre)
    # Si ya existió y se quitó, vuelve con sus partidas.
    for j in datos.jugadores(bd()):
        if not j["activo"] and normalizar(j["nombre"]) == normalizar(nombre):
            bd().execute("UPDATE jugadores SET activo = 1 WHERE id = ?", (j["id"],))
            break
    else:
        bd().execute("INSERT INTO jugadores (nombre) VALUES (?)", (nombre,))
    bd().commit()
    return ver_jugadores()


@app.patch("/api/jugadores/<int:i>")
def cambiar_jugador(i):
    d, con = cuerpo(), bd()
    if not con.execute("SELECT 1 FROM jugadores WHERE id = ?", (i,)).fetchone():
        abort(404, "No existe ese jugador")
    if "nombre" in d:
        nombre = _nombre(d)
        _libre(nombre, salvo=i)
        con.execute("UPDATE jugadores SET nombre = ? WHERE id = ?", (nombre, i))
    if d.get("soy_yo"):
        con.execute("UPDATE jugadores SET soy_yo = (id = ?)", (i,))
    if "alias" in d:
        if not isinstance(d["alias"], list):
            abort(400, "Petición no válida")
        con.execute("DELETE FROM alias WHERE jugador_id = ?", (i,))
        for t in d["alias"][:30]:
            _poner_alias(i, str(t))
    con.commit()
    return ver_jugadores()


@app.delete("/api/jugadores/<int:i>")
def quitar_jugador(i):
    con = bd()
    if con.execute("SELECT 1 FROM partidas WHERE ? IN (a1, a2, b1, b2)", (i,)).fetchone():
        con.execute("UPDATE jugadores SET activo = 0, soy_yo = 0 WHERE id = ?", (i,))
    else:
        con.execute("DELETE FROM jugadores WHERE id = ?", (i,))
    con.commit()
    return ver_jugadores()


def _poner_alias(jugador: int, texto: str) -> None:
    texto = " ".join(texto.split())[:40]
    ocupados = {normalizar(t) for j in datos.jugadores(bd()) for t in [j["nombre"], *j["alias"]]}
    if texto and normalizar(texto) not in ocupados:
        bd().execute("INSERT INTO alias (jugador_id, texto) VALUES (?, ?)", (jugador, texto))


# ---------------------------------------------------------------- partidas

@app.post("/api/interpretar")
def leer_frase():
    d = cuerpo()
    return jsonify(interpretar(str(d.get("texto", ""))[:2000], datos.jugadores(bd(), solo_activos=True),
                               date.fromisoformat(fecha_valida(d.get("hoy")))))


def _partida_valida(p) -> tuple:
    ids = {j["id"] for j in datos.jugadores(bd())}
    try:
        cuatro = [int(x) for x in [*p["a"], *p["b"]]]
        pa, pb = p.get("puntos_a"), p.get("puntos_b")
        ganador = p["ganador"]
    except (KeyError, TypeError, ValueError):
        abort(400, "Partida incompleta")
    if len(p["a"]) != 2 or len(cuatro) != 4 or len(set(cuatro)) != 4 or not set(cuatro) <= ids:
        abort(400, "Hacen falta cuatro jugadores distintos")
    if ganador not in ("a", "b"):
        abort(400, "Falta saber quién ganó")
    if pa is None or pb is None:
        pa = pb = None  # se puede apuntar solo quién ganó
    elif not all(type(x) is int and 0 <= x <= 99 for x in (pa, pb)) or (pa > pb) != (ganador == "a") or pa == pb:
        abort(400, "El resultado no cuadra con quién ganó")
    return (*cuatro, pa, pb, ganador)


@app.get("/api/partidas")
def ver_partidas():
    return jsonify(datos.partidas(bd(), request.args.get("desde")))


@app.post("/api/partidas")
def guardar_partidas():
    d, con = cuerpo(), bd()
    fecha = fecha_valida(d.get("fecha"))
    lista = d.get("partidas")
    if not isinstance(lista, list) or not 1 <= len(lista) <= 20:
        abort(400, "No hay partidas que guardar")
    filas = [(fecha, *_partida_valida(p)) for p in lista]
    try:
        con.execute("INSERT INTO envios (id) VALUES (?)", (str(d.get("envio"))[:64],))
    except sqlite3.IntegrityError:
        return jsonify(ok=True, repetido=True)
    con.executemany("INSERT INTO partidas (fecha, a1, a2, b1, b2, puntos_a, puntos_b, ganador) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?)", filas)
    # Lo que el teléfono oyó mal y se corrigió a mano se recuerda para la próxima.
    jugaron = {i for f in filas for i in f[1:5]}
    for c in d.get("correcciones") or []:
        if isinstance(c, dict) and c.get("id") in jugaron:
            _poner_alias(c["id"], str(c.get("oido", "")))
    con.commit()
    return jsonify(ok=True), 201


@app.put("/api/partidas/<int:i>")
def cambiar_partida(i):
    d, con = cuerpo(), bd()
    fila = (fecha_valida(d.get("fecha")), *_partida_valida(d), i)
    n = con.execute("UPDATE partidas SET fecha=?, a1=?, a2=?, b1=?, b2=?, puntos_a=?, puntos_b=?, ganador=? "
                    "WHERE id=?", fila).rowcount
    con.commit()
    return jsonify(ok=True) if n else abort(404, "Esa partida ya no está")


@app.delete("/api/partidas/<int:i>")
def borrar_partida(i):
    bd().execute("DELETE FROM partidas WHERE id = ?", (i,))
    bd().commit()
    return jsonify(ok=True)


@app.get("/api/estadisticas")
def ver_estadisticas():
    nombres = {j["id"]: j["nombre"] for j in datos.jugadores(bd())}
    return jsonify(calcular(datos.partidas(bd(), request.args.get("desde")), nombres))


# ---------------------------------------------------------------- web

@app.get("/")
@app.get("/<path:ruta>")
def web(ruta="index.html"):
    if ruta.startswith("api/"):
        abort(404, "No existe")
    r = send_from_directory(ESTATICO, ruta if (ESTATICO / ruta).is_file() else "index.html")
    r.headers["Cache-Control"] = "no-cache"
    return r


if __name__ == "__main__":
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", 8000)))
