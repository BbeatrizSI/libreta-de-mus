import importlib

import pytest


@pytest.fixture
def cliente(tmp_path, monkeypatch):
    monkeypatch.setenv("MUS_DB", str(tmp_path / "t.db"))
    monkeypatch.delenv("MUS_CLAVE", raising=False)
    import app
    importlib.reload(app)
    c = app.app.test_client()
    for n in ["Antonio", "Paco", "Luis", "Manolo", "Pepe"]:
        assert c.post("/api/jugadores", json={"nombre": n}).status_code == 200
    ids = {j["nombre"]: j["id"] for j in c.get("/api/jugadores").json}
    c.patch(f"/api/jugadores/{ids['Antonio']}", json={"soy_yo": True})
    c.ids = ids
    return c


def partida(c, a, b, pa, pb):
    return {"a": [c.ids[x] for x in a], "b": [c.ids[x] for x in b], "puntos_a": pa, "puntos_b": pb,
            "ganador": "a" if pa > pb else "b"}


def guardar(c, fecha, *ps, envio="1", **extra):
    return c.post("/api/partidas", json={"fecha": fecha, "partidas": list(ps), "envio": envio, **extra})


def test_guardar_y_estadisticas(cliente):
    c = cliente
    AP, LM = ("Antonio", "Paco"), ("Luis", "Manolo")
    assert guardar(c, "2026-12-26", partida(c, AP, LM, 3, 2), partida(c, AP, LM, 0, 4)).status_code == 201
    assert guardar(c, "2026-12-27", partida(c, ("Paco", "Antonio"), ("Pepe", "Luis"), 3, 1), envio="2").status_code == 201
    e = c.get("/api/estadisticas").json
    assert (e["total"], e["dias"]) == (3, 2)
    antonio = next(j for j in e["jugadores"] if j["nombre"] == "Antonio")
    assert (antonio["jugadas"], antonio["ganadas"], antonio["pct"], antonio["racha"]) == (3, 2, 67, 1)
    assert [d["jugadas"] for d in antonio["dias"]] == [1, 2]
    # la pareja es la misma se diga en el orden que se diga
    assert e["parejas"][0]["jugadas"] == 3 and set(e["parejas"][0]["nombres"]) == set(AP)
    assert c.get("/api/estadisticas?desde=2026-12-27").json["total"] == 1


def test_reintento_no_duplica(cliente):
    c = cliente
    p = partida(c, ("Antonio", "Paco"), ("Luis", "Manolo"), 3, 2)
    guardar(c, "2026-12-26", p)
    guardar(c, "2026-12-26", p)
    assert len(c.get("/api/partidas").json) == 1


def test_rechaza_partidas_imposibles(cliente):
    c = cliente
    buena = partida(c, ("Antonio", "Paco"), ("Luis", "Manolo"), 3, 2)
    for cambio in ({"b": [c.ids["Paco"], c.ids["Luis"]]}, {"ganador": "b"}, {"ganador": None}, {"puntos_b": 3},
                   {"a": [c.ids["Antonio"], None]}, {"a": [c.ids["Antonio"], 999]}):
        assert guardar(c, "2026-12-26", {**buena, **cambio}).status_code == 400
    assert c.get("/api/partidas").json == []


def test_aprende_de_las_correcciones(cliente):
    c = cliente
    p = partida(c, ("Antonio", "Paco"), ("Luis", "Manolo"), 3, 2)
    guardar(c, "2026-12-26", p, correcciones=[{"oido": "Nolito", "id": c.ids["Manolo"]}])
    r = c.post("/api/interpretar", json={"texto": "con Paco contra Luis y Nolito ganamos 3 a 1", "hoy": "2026-12-27"}).json
    assert r["partidas"][0]["b"][1]["id"] == c.ids["Manolo"]


def test_editar_borrar_y_quitar_jugador(cliente):
    c = cliente
    p = partida(c, ("Antonio", "Paco"), ("Luis", "Manolo"), 3, 2)
    guardar(c, "2026-12-26", p)
    i = c.get("/api/partidas").json[0]["id"]
    assert c.put(f"/api/partidas/{i}", json={**p, "fecha": "2026-12-25", "puntos_a": 4}).status_code == 200
    assert c.get("/api/partidas").json[0]["puntos_a"] == 4
    c.delete(f"/api/jugadores/{c.ids['Paco']}")
    assert c.get("/api/estadisticas").json["total"] == 1  # su historial sigue
    c.post("/api/jugadores", json={"nombre": "paco"})
    assert next(j for j in c.get("/api/jugadores").json if j["nombre"] == "Paco")["activo"]
    c.delete(f"/api/partidas/{i}")
    assert c.get("/api/partidas").json == []


def test_clave(cliente, monkeypatch):
    import app
    monkeypatch.setattr(app, "CLAVE", "órdago")
    c = app.app.test_client()
    assert c.get("/api/partidas").status_code == 401
    assert c.post("/api/entrar", json={"clave": "mal"}).status_code == 401
    assert c.post("/api/entrar", json={"clave": "órdago"}).status_code == 200
    assert c.get("/api/partidas").status_code == 200
