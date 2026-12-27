from datetime import date

import pytest

from interprete import interpretar

NOMBRES = ["Antonio", "Paco", "Luis", "Manolo", "Pepe", "Julián", "Vicente", "Domingo"]
JUG = [{"id": i + 1, "nombre": n, "soy_yo": i == 0, "alias": ["el Rubio"] if n == "Vicente" else []}
       for i, n in enumerate(NOMBRES)]
HOY = date(2026, 12, 27)  # domingo


def leer(texto):
    r = interpretar(texto, JUG, HOY)
    n = lambda h: NOMBRES[h["id"] - 1] if h["id"] else f"?{h['oido'] or ''}"
    filas = []
    for p in r["partidas"]:
        marcador = f"{p['puntos_a']}-{p['puntos_b']}" if p["puntos_a"] is not None else "-"
        filas.append(f"{'+'.join(map(n, p['a']))} vs {'+'.join(map(n, p['b']))} {marcador} {p['ganador']}")
    return r["fecha"], filas


A = "Antonio+Paco vs Luis+Manolo"
CASOS = [
    # la frase del encargo
    ("hoy hemos jugado 2 partidas, Antonio con Paco contra Luis y Manolo la primera y hemos ganado 3 a 2 la primera y perdido 4-0 la segunda",
     [f"{A} 3-2 a", f"{A} 0-4 b"]),
    ("hoy he jugado con Paco contra Luis y Manolo y hemos ganado tres a dos", [f"{A} 3-2 a"]),
    ("Paco y yo contra Luis y Manolo ganamos 4 a 1", ["Paco+Antonio vs Luis+Manolo 4-1 a"]),
    ("la primera yo con Paco contra Luis y Manolo ganamos 3 a 1 y la segunda yo con Pepe contra Paco y Julián perdimos 3 a 0",
     [f"{A} 3-1 a", "Antonio+Pepe vs Paco+Julián 0-3 b"]),
    ("con Paco contra Luis y Manolo la primera con Pepe contra Julián y Vicente la segunda la primera la ganamos 3 a 1 y la segunda la perdimos 3 a 2",
     [f"{A} 3-1 a", "Antonio+Pepe vs Julián+Vicente 2-3 b"]),
    ("he jugado con Paco contra Luis y Manolo la primera ganamos 3 a 2 la segunda perdimos 4 a 0 y la tercera ganamos 3 a 1",
     [f"{A} 3-2 a", f"{A} 0-4 b", f"{A} 3-1 a"]),
    ("con Paco contra Luis y Manolo hemos ganado las dos 3 a 1 y 4 a 2", [f"{A} 3-1 a", f"{A} 4-2 a"]),
    ("con Paco contra Luis y Manolo hemos ganado las dos", [f"{A} - a", f"{A} - a"]),
    ("con Paco contra Luis y Manolo hemos ganado una y perdido otra 3 a 2 y 1 a 4", [f"{A} 3-2 a", f"{A} 1-4 b"]),
    ("con Paco contra Luis y Manolo nos han ganado 3 a 2", [f"{A} 2-3 b"]),
    ("con Paco contra Luis y Manolo ganaron ellos 3 a 2", [f"{A} 2-3 b"]),
    ("hemos ganado 3 a 2 a Luis y Manolo yo con Paco", [f"{A} 3-2 a"]),
    # partidas en las que no juega el dueño
    ("Paco y Luis ganaron 3 a 1 a Pepe y Manolo", ["Paco+Luis vs Pepe+Manolo 3-1 a"]),
    ("Paco y Luis han perdido contra Pepe y Manolo 3 a 1", ["Paco+Luis vs Pepe+Manolo 1-3 b"]),
    ("Paco y Luis contra Pepe y Manolo ganaron Pepe y Manolo 3 a 1", ["Paco+Luis vs Pepe+Manolo 1-3 b"]),
    ("Paco con Luis contra Pepe con Manolo 3 a 1", ["Paco+Luis vs Pepe+Manolo 3-1 a"]),
    # segunda partida a medias
    ("con Paco contra Luis y Manolo ganamos 3 a 1 y la segunda con Luis perdimos 3 a 2",
     [f"{A} 3-1 a", "Antonio+Luis vs Paco+Manolo 2-3 b"]),
    ("con Paco contra Luis y Manolo ganamos 3 a 1 y luego con Pepe contra los mismos perdimos 3 a 2",
     [f"{A} 3-1 a", "Antonio+Pepe vs Luis+Manolo 2-3 b"]),
    ("hemos jugado dos partidas con Paco contra Luis y Manolo la primera ganamos 3 a 1", [f"{A} 3-1 a", f"{A} - None"]),
    # nombres: motes, mal oídos, desconocidos
    ("con el rubio contra Luis y Manolo ganamos 3 a 0", ["Antonio+Vicente vs Luis+Manolo 3-0 a"]),
    ("con Bicente contra Luiz y Manolo ganamos 3 a 0", ["Antonio+Vicente vs Luis+Manolo 3-0 a"]),
    ("con Paco contra Luis y Eustaquio ganamos 3 a 0", ["Antonio+Paco vs Luis+?Eustaquio 3-0 a"]),
    ("con Paco contra Domingo y Manolo y después ganamos 3 a 0", ["Antonio+Paco vs Domingo+Manolo 3-0 a"]),
    ("con Paco contra Luis y Manolo la primera 3 a 2 a favor la segunda 4 a 0 en contra", [f"{A} 3-2 a", f"{A} 0-4 b"]),
    ("Pues mira hoy me ha tocado con Manolo y hemos perdido 3 a 1 contra Paco y Pepe", ["Antonio+Manolo vs Paco+Pepe 1-3 b"]),
    ("Hoy no he jugado yo, han jugado Paco y Luis contra Manolo y Pepe y han ganado Paco y Luis 3 a 2",
     ["Paco+Luis vs Manolo+Pepe 3-2 a"]),
    ("Paco y Luis le han ganado a Pepe y a Manolo por 3 a 2", ["Paco+Luis vs Pepe+Manolo 3-2 a"]),
    ("ayer Pepe y Luis nos ganaron a Paco y a mí 3 a 2", ["Pepe+Luis vs Paco+Antonio 3-2 a"]),
    ("he jugado con Paco contra Luis y Manolo. Hemos ganado una y hemos perdido dos.", [f"{A} - a", f"{A} - b", f"{A} - b"]),
    ("con Paco contra Luis y Manolo hemos ganado dos y perdido una 3 a 1 3 a 2 y 4 a 0", [f"{A} 3-1 a", f"{A} 3-2 a", f"{A} 0-4 b"]),
    ("Esta mañana he jugado de pareja con Luis contra Manolo y Paco y les hemos ganado 3 a 2 y luego la revancha la han ganado ellos 3 a 1",
     ["Antonio+Luis vs Manolo+Paco 3-2 a", "Antonio+Luis vs Manolo+Paco 1-3 b"]),
    ("buenos días qué tal", []),
    ("", []),
]


@pytest.mark.parametrize("texto,esperado", CASOS, ids=[c[0][:60] for c in CASOS])
def test_frases(texto, esperado):
    assert leer(texto)[1] == esperado


@pytest.mark.parametrize("texto,fecha", [
    ("hoy con Paco", "2026-12-27"), ("ayer con Paco", "2026-12-26"), ("antes de ayer con Paco", "2026-12-25"),
    ("el sábado con Paco", "2026-12-26"), ("el domingo con Paco", "2026-12-27"),
    ("el 12 de octubre con Paco", "2026-10-12"), ("el 30 de diciembre con Paco", "2025-12-30"),
    ("el día 6 con Paco", "2026-12-06"), ("con Paco contra el Domingo y Luis", "2026-12-27"),
])
def test_fechas(texto, fecha):
    assert leer(texto)[0] == fecha
