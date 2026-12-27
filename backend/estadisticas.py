"""Estadísticas a partir de la lista de partidas (de la más reciente a la más antigua)."""


def calcular(partidas: list[dict], nombres: dict[int, str]) -> dict:
    jug: dict[int, dict] = {}
    par: dict[tuple[int, int], dict] = {}

    for p in partidas:
        for lado in ("a", "b"):
            gana = p["ganador"] == lado
            for i in p[lado]:
                j = jug.setdefault(i, {"jugadas": 0, "ganadas": 0, "dias": {}, "resultados": []})
                j["jugadas"] += 1
                j["ganadas"] += gana
                j["resultados"].append(gana)
                dia = j["dias"].setdefault(p["fecha"], {"fecha": p["fecha"], "jugadas": 0, "ganadas": 0})
                dia["jugadas"] += 1
                dia["ganadas"] += gana
            clave = tuple(sorted(p[lado]))
            d = par.setdefault(clave, {"jugadas": 0, "ganadas": 0, "ultima": p["fecha"]})
            d["jugadas"] += 1
            d["ganadas"] += gana

    parejas = [
        {"ids": list(k), "nombres": [nombres[k[0]], nombres[k[1]]], "pct": _pct(v), **v}
        for k, v in par.items()
    ]
    parejas.sort(key=lambda x: (-x["jugadas"], -x["ganadas"], x["nombres"]))

    lista = []
    for i, j in jug.items():
        companeros = [
            {"id": q, "nombre": nombres[q], "jugadas": x["jugadas"], "ganadas": x["ganadas"], "pct": x["pct"]}
            for x in parejas if i in x["ids"] for q in x["ids"] if q != i
        ]
        lista.append({
            "id": i, "nombre": nombres[i], "jugadas": j["jugadas"], "ganadas": j["ganadas"],
            "pct": _pct(j), "racha": _racha(j["resultados"]),
            "dias": list(j["dias"].values()), "companeros": companeros,
        })
    lista.sort(key=lambda x: (-x["ganadas"], -x["pct"], x["nombre"]))
    return {
        "total": len(partidas),
        "dias": len({p["fecha"] for p in partidas}),
        "jugadores": lista,
        "parejas": parejas,
    }


def _pct(d: dict) -> int:
    return int(100 * d["ganadas"] / d["jugadas"] + 0.5)


def _racha(resultados: list[bool]) -> int:
    """+3 = tres seguidas ganadas; -2 = dos seguidas perdidas."""
    n = 0
    for r in resultados:
        if r != resultados[0]:
            break
        n += 1
    return n if resultados[0] else -n
