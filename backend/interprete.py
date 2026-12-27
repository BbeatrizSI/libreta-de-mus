"""Convierte una frase dicha en voz alta en partidas de mus.

No usa ningún servicio externo: busca los nombres de los jugadores (aunque el
teléfono los haya oído regular), las parejas, los marcadores y quién ganó.
Lo que no queda claro se devuelve vacío para completarlo en pantalla.

Pasos:  texto -> fecha -> fichas (nombre, contra, marcador...) -> cruces y
resultados -> partidas.
"""
import re
import unicodedata
from datetime import date, timedelta
from difflib import SequenceMatcher

NUMEROS = {p: n for n, p in enumerate(
    "cero uno dos tres cuatro cinco seis siete ocho nueve diez".split())} | {"un": 1, "una": 1}
ORDINALES = {"primera": 1, "primer": 1, "primero": 1, "1a": 1, "segunda": 2, "segundo": 2, "2a": 2,
             "tercera": 3, "tercer": 3, "tercero": 3, "3a": 3, "cuarta": 4, "cuarto": 4, "4a": 4,
             "quinta": 5, "sexta": 6}
DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre"]
ARTICULOS = {"el", "la", "don", "lo"}

# Palabras corrientes que nunca son el nombre de alguien.
COMUNES = set("""
a al ante de del en por para sin sobre tras desde hasta que se le les nos me te lo la los las el un una
unos unas mi mis tu su sus es era fue fui ha han he hemos habia muy mas menos bien mal pero pues
porque como cuando donde luego despues antes entonces ahora hoy ayer dia manana tarde noche este esta
estos ese esa eso esto otra otro otras otros vez veces juego juegos vaca vacas partida partidas bar mus mano
pareja parejas mismo misma mismos mismas igual tambien si no ya nada todo todos todas toda nosotros
ellos ellas vosotros ambos ambas suerte mucha mucho poca poco resultado final marcador puntos piedras
amarracos jugado jugar cambio cambiando cambiado senor senores amigo amigos companero casi solo
primera segunda tercera cuarta quinta ultima ultimo siguiente anterior paliza revancha
ganado ganada perdido perdida victoria derrota favor contra con conmigo y e o u ni yo juntos ganando perdiendo
cero uno dos tres cuatro cinco seis siete ocho nueve diez
""".split())
ES_VERBO = re.compile(r"(?:amos|emos|imos|aron|ieron|aban|iamos|ando|iendo)$")

NOS_GANA = {"ganamos", "gane", "ganabamos"}
NOS_PIERDE = {"perdimos", "perdi", "palmamos", "palme"}
ELLOS_GANA = {"ganaron", "gano", "ganan", "gana"}
ELLOS_PIERDE = {"perdieron", "perdio", "palmaron", "palmo", "pierden", "pierde"}
PARTICIPIO = {"ganado": True, "ganada": True, "perdido": False, "perdida": False, "palmado": False}


def normalizar(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn")


def _sonido(s: str) -> str:
    """Aproxima cómo suena una palabra en español, para comparar nombres mal oídos."""
    s = normalizar(s).replace(" ", "")
    for a, b in (("ch", "x"), ("h", ""), ("v", "b"), ("ll", "y"), ("qu", "k"), ("z", "s"), ("w", "gu")):
        s = s.replace(a, b)
    s = re.sub(r"c(?=[ei])", "s", s).replace("c", "k")
    s = re.sub(r"g(?=[ei])", "j", s)
    return re.sub(r"(.)\1", r"\1", s)


# ---------------------------------------------------------------- fecha

def _extraer_fecha(texto: str, hoy: date, hay_domingo: bool) -> tuple[date, str]:
    """`texto` conserva mayúsculas y tiene la misma longitud que su versión normalizada."""
    n = normalizar(texto)

    def quitar(m):
        return texto[:m.start()] + " " * (m.end() - m.start()) + texto[m.end():]

    if m := re.search(r"\b(antes de ayer|anteayer|antier)\b", n):
        return hoy - timedelta(days=2), quitar(m)
    if m := re.search(r"\bayer\b", n):
        return hoy - timedelta(days=1), quitar(m)
    if m := re.search(r"\b(?:el )?(?:dia )?(\d{1,2}|uno|primero) de (" + "|".join(MESES) + r")\b", n):
        dia = int(m[1]) if m[1].isdigit() else 1
        for anio in (hoy.year, hoy.year - 1):
            try:
                f = date(anio, MESES.index(m[2]) + 1, dia)
            except ValueError:
                continue
            if f <= hoy:
                return f, quitar(m)
    if m := re.search(r"\bel dia (\d{1,2})\b", n):
        f = hoy
        for _ in range(62):
            if f.day == int(m[1]):
                return f, quitar(m)
            f -= timedelta(days=1)
    for m in re.finditer(r"\b(?:el|este)(?: pasado)? (" + "|".join(DIAS) + r")(?: pasado)?\b", n):
        if m[1] == "domingo" and hay_domingo and re.search(r"\b(con|contra|y|a)\s*$", n[:m.start()]):
            continue  # «contra el Domingo»: es el jugador
        return hoy - timedelta(days=(hoy.weekday() - DIAS.index(m[1])) % 7), quitar(m)
    if m := re.search(r"\bhoy\b", n):
        return hoy, quitar(m)
    return hoy, texto


# ---------------------------------------------------------------- nombres

class _Nombres:
    def __init__(self, jugadores: list[dict]):
        self.exactos: dict[tuple[str, ...], int] = {}
        pilas: dict[str, set[int]] = {}
        for j in jugadores:
            for t in [j["nombre"], *j["alias"]]:
                ps = self._palabras(t)
                if ps:
                    self.exactos.setdefault(ps, j["id"])
            ps = self._palabras(j["nombre"])
            if len(ps) > 1:
                pilas.setdefault(ps[0], set()).add(j["id"])
        # «Paco García» también es «Paco» si no hay otro Paco.
        for p, ids in pilas.items():
            if len(ids) == 1:
                self.exactos.setdefault((p,), next(iter(ids)))
        self.maximo = max((len(k) for k in self.exactos), default=1)

    @staticmethod
    def _palabras(t: str) -> tuple[str, ...]:
        ps = re.findall(r"\w+", normalizar(t))
        while len(ps) > 1 and ps[0] in ARTICULOS:
            ps = ps[1:]
        return tuple(ps)

    def exacto(self, palabras: list[str], i: int) -> tuple[int, int] | None:
        for n in range(min(self.maximo, len(palabras) - i), 0, -1):
            if (j := self.exactos.get(tuple(palabras[i:i + n]))) is not None:
                return j, n
        return None

    def parecido(self, palabra: str) -> int | None:
        if len(palabra) < 4:
            return None
        s = _sonido(palabra)
        notas: dict[int, float] = {}
        for ps, j in self.exactos.items():
            nota = SequenceMatcher(None, s, _sonido("".join(ps))).ratio()
            notas[j] = max(notas.get(j, 0), nota)
        orden = sorted(notas.items(), key=lambda x: -x[1])
        if not orden or orden[0][1] < 0.8:
            return None
        if len(orden) > 1 and orden[0][1] - orden[1][1] < 0.08:
            return None  # se parece a dos: mejor preguntar
        return orden[0][0]


# ---------------------------------------------------------------- fichas

_NUM = r"(\d{1,2}|" + "|".join(NUMEROS) + r")"
MARCADOR = re.compile(rf"\b{_NUM}(?: juegos?)?(?:\s*[-–—:]\s*|\s*a\s*){_NUM}(?!\w)")


def _num(s: str) -> int:
    return int(s) if s.isdigit() else NUMEROS[s]


def _fichas(texto: str, nombres: _Nombres, yo: int | None) -> tuple[list[tuple], int | None]:
    """Lista de fichas (tipo, valor). Las palabras sin interés desaparecen."""
    n = normalizar(texto)
    trozos, fin = [], 0
    for m in MARCADOR.finditer(n):
        trozos += [(texto[fin:m.start()], None), (None, (_num(m[1]), _num(m[2])))]
        fin = m.end()
    trozos.append((texto[fin:], None))

    crudas: list = []  # palabras originales o tuplas de marcador
    for t, marcador in trozos:
        crudas += [marcador] if marcador else re.findall(r"\w+", t)
    pal = [normalizar(c) if isinstance(c, str) else "§" for c in crudas]

    fichas: list[tuple] = []
    dichas = None
    persona = "nos"  # quién es el sujeto de un «ganado» / «perdido» suelto
    i = 0
    while i < len(pal):
        p = pal[i]
        sig = pal[i + 1] if i + 1 < len(pal) else ""
        if p == "§":
            fichas.append(("marcador", crudas[i]))
        elif (r := nombres.exacto(pal, i)) and not (p in COMUNES and r[1] == 1 and crudas[i].islower()):
            k = i - 1
            while k > 0 and pal[k] in ARTICULOS:
                k -= 1
            if k >= 0 and pal[k] in ("a", "al") and (k == 0 or pal[k - 1] != "y"):  # «ganaron a Pepe y a Manolo»
                fichas.append(("contra", None))
            fichas.append(("persona", (r[0], None)))
            i += r[1]
            continue
        elif p == "en" and sig == "contra":
            fichas.append(("verbo", (False, "nos")))
            i += 2
            continue
        elif p == "a" and sig == "favor":
            fichas.append(("verbo", (True, "nos")))
            i += 2
            continue
        elif p in ("yo", "conmigo", "servidor", "mi") and (p != "mi" or i and pal[i - 1] in ("y", "a", "contra")):
            fichas.append(("persona", (yo, None) if yo else (None, "yo")))
        elif p == "contra":
            fichas.append(("contra", None))
        elif p in ("con", "y", "e"):
            fichas.append((p if p == "con" else "y", None))
        elif p in ("mismos", "mismas"):
            fichas.append(("mismos", None))
        elif p in ORDINALES and sig != "de":
            fichas.append(("orden", ORDINALES[p]))
        elif (p.isdigit() or p in NUMEROS) and fichas and fichas[-1][0] == "verbo" \
                and pal[i - 1] in PARTICIPIO.keys() | NOS_GANA | NOS_PIERDE | ELLOS_GANA | ELLOS_PIERDE:
            fichas.append(("todas", _num(p)))  # «hemos ganado una y perdido dos»
        elif (p.isdigit() or p in NUMEROS) and sig in ("partida", "partidas"):
            dichas = _num(p)
        elif p == "las" and (sig.isdigit() or sig in NUMEROS):
            fichas.append(("todas", _num(sig)))
            i += 2
            continue
        elif p in NOS_GANA or p in NOS_PIERDE:
            persona = "nos"
            fichas.append(("verbo", (p in NOS_GANA, persona)))
        elif p in ELLOS_GANA or p in ELLOS_PIERDE:
            persona = "ellos"
            fichas.append(("verbo", (p in ELLOS_GANA, persona)))
        elif p in ("hemos", "he"):
            persona = "nos"
        elif p in ("han", "ha"):
            persona = "ellos"
        elif p in PARTICIPIO:
            fichas.append(("verbo", (PARTICIPIO[p], persona)))
        elif p not in COMUNES and not p.isdigit() and not ES_VERBO.search(p):
            if (j := nombres.parecido(p)) is not None:
                fichas.append(("persona", (j, crudas[i])))
            elif _hueco_de_nombre(crudas, pal, i, fichas):
                if i and fichas and fichas[-1][0] == "persona" and fichas[-1][1][0] is None \
                        and crudas[i][0].isupper() and pal[i - 1] == normalizar(fichas[-1][1][1]).split()[-1]:
                    fichas[-1] = ("persona", (None, fichas[-1][1][1] + " " + crudas[i]))
                else:
                    fichas.append(("persona", (None, crudas[i])))
        i += 1
    return fichas, dichas


def _hueco_de_nombre(crudas, pal, i, fichas) -> bool:
    """¿Una palabra desconocida está donde iría un nombre?"""
    k = i - 1
    while k >= 0 and pal[k] in ARTICULOS:
        k -= 1
    antes = pal[k] if k >= 0 else ""
    despues = pal[i + 1] if i + 1 < len(pal) else ""
    mayus = crudas[i][0].isupper()
    if antes in ("con", "contra") or despues == "contra":
        return True
    if antes in ("y", "e"):
        return mayus or (len(fichas) > 1 and fichas[-1][0] == "y" and fichas[-2][0] == "persona")
    if despues in ("y", "e", "con"):
        return mayus and i > 0
    return mayus and i > 0 and bool(fichas) and fichas[-1][0] == "persona"


# ---------------------------------------------------------------- cruces y resultados

def _agrupar(fichas: list[tuple]) -> list[tuple]:
    """Junta personas seguidas («Paco con Luis») en grupos de hasta dos."""
    out: list[tuple] = []
    for t, v in fichas:
        if t == "persona":
            # ¿enlaza con el grupo anterior, saltando «y»/«con»?
            k = len(out) - 1
            while k >= 0 and out[k][0] in ("y", "con"):
                k -= 1
            if k >= 0 and out[k][0] == "grupo" and len(out[k][1]) < 2:
                ya = out[k][1][0]
                if v[0] is None or v[0] != ya[0]:
                    del out[k + 1:]
                    out[k][1].append(v)
                continue
            out.append(("grupo", [v]))
        else:
            out.append((t, v))
    return [f for f in out if f[0] not in ("y", "con")]


def _ids(grupo) -> set:
    return {p[0] for p in grupo if p[0] is not None}


def _analizar(f: list[tuple]):
    """Devuelve (cruces, resultados), cada uno con su posición en la lista de fichas.

    cruce     = {pos, fin, a, b}            a/b: grupo o None si no se dijo
    resultado = {pos, fin, gana, quien, marcador, propio}
    """
    cruces: list[dict] = []
    abierto = None  # grupo a la espera de rival: {pos, fin, g, rival}
    resultados: list[dict] = []
    ultimo_verbo = None

    def cerrar():
        nonlocal abierto
        if abierto:
            a, b = (None, abierto["g"]) if abierto["rival"] else (abierto["g"], None)
            cruces.append({"pos": abierto["pos"], "fin": abierto["fin"], "a": a, "b": b})
            abierto = None

    for i, (t, v) in enumerate(f):
        previo = f[i - 1][0] if i else ""
        if t == "grupo":
            contra = previo == "contra"
            tras_verbo = previo == "verbo" and f[i - 1][1][1] == "ellos"
            if tras_verbo:
                resultados[-1]["quien"] = v
            ref = cruces[-1] if cruces and not abierto else None
            if ref and not contra and _ids(v) and any(_ids(v) <= _ids(ref[s] or []) for s in "ab") \
                    and (tras_verbo or (i + 1 < len(f) and f[i + 1][0] == "verbo" and f[i + 1][1][1] == "ellos")):
                continue  # «ganaron Pepe y Manolo»: nombra a quien ganó, no es un cruce nuevo
            if abierto and (contra or previo == "grupo" or abierto["rival"]):
                a, b = (v, abierto["g"]) if abierto["rival"] else (abierto["g"], v)
                cruces.append({"pos": abierto["pos"], "fin": i, "a": a, "b": b})
                abierto = None
            else:
                cerrar()
                abierto = {"pos": i, "fin": i, "g": v, "rival": contra}
        elif t == "mismos":
            if abierto and previo == "contra":
                cruces.append({"pos": abierto["pos"], "fin": i, "a": abierto["g"], "b": "mismos"})
                abierto = None
        elif t == "verbo":
            gana, persona = v
            quien = persona
            if persona == "ellos" and previo == "grupo" and (i < 2 or f[i - 2][0] != "contra"):
                quien = f[i - 1][1]
            ult = resultados[-1] if resultados else None
            if ult and previo == "marcador" and not ult["propio"] and ult["marcador"]:
                ult.update(gana=gana, quien=quien, propio=True, fin=i)  # «3 a 2 ganamos»
            else:
                resultados.append({"pos": i, "fin": i, "gana": gana, "quien": quien, "marcador": None,
                                   "propio": True, "veces": 1})
            ultimo_verbo = resultados[-1]
        elif t == "todas" and resultados:
            resultados[-1]["veces"] = resultados[-1]["dichas"] = v
        elif t == "marcador":
            ult = resultados[-1] if resultados else None
            if ult and ult["marcador"] is None and ult["propio"]:
                ult.update(marcador=v, fin=i, veces=1)
            else:
                u = ultimo_verbo
                resultados.append({"pos": i, "fin": i, "gana": u and u["gana"], "quien": u and u["quien"],
                                   "marcador": v, "propio": False, "veces": 1})
    cerrar()

    # «ganamos una y perdimos otra, 3 a 2 y 1 a 4»: verbos primero, marcadores después.
    k = 0
    while k < len(resultados) and resultados[k]["propio"] and (resultados[k]["marcador"] is None or k):
        k += 1
    if k >= 2 and all(r["marcador"] is None for r in resultados[:k - 1]) \
            and all(not r["propio"] for r in resultados[k:]):
        marc = [r["marcador"] for r in resultados[k - 1:] if r["marcador"]]
        sueltos = [dict(r, veces=1) for r in resultados[:k] for _ in range(r.get("dichas", 1))]
        if len(marc) == len(sueltos):
            for r, m in zip(sueltos, marc):
                r["marcador"] = m
            resultados = sueltos

    return cruces, [dict(r) for r in resultados for _ in range(max(1, min(r["veces"], 6)))]


def _orden_pegado(f, ev, primero_orden: bool) -> int | None:
    antes = f[ev["pos"] - 1][1] if ev["pos"] and f[ev["pos"] - 1][0] == "orden" else None
    k = ev["fin"] + 1
    despues = f[k][1] if k < len(f) and f[k][0] == "orden" else None
    if antes and despues:
        return antes if primero_orden else despues
    return antes or despues


def _colocar(f, cruces, resultados):
    """Asigna a cada cruce y resultado el número de partida que le toca."""
    primero_orden = next((t == "orden" for t, _ in f if t in ("orden", "grupo", "verbo", "marcador")), False)

    ords = [_orden_pegado(f, r, primero_orden) for r in resultados]
    n = len(resultados)
    if not n or sorted(o or 0 for o in ords) != list(range(1, n + 1)):
        ords = list(range(1, n + 1))
    por_result = dict(zip(ords, resultados))

    por_cruce: dict[int, dict] = {}
    for k, c in enumerate(cruces):
        num = _orden_pegado(f, c, primero_orden)
        if num is None or num in por_cruce:
            vistos = sum(r["fin"] < c["pos"] for r in resultados)
            if len(cruces) == n:
                num = k + 1
            else:
                num = vistos + 1
                if vistos and vistos == n and vistos not in por_cruce:
                    num = vistos
        while num in por_cruce:
            num += 1
        por_cruce[num] = c
    return por_cruce, por_result


# ---------------------------------------------------------------- resultado final

def _completar(grupo, yo, usados) -> list:
    """Pareja de dos huecos. Si falta uno y yo no juego en otro sitio, soy yo."""
    g = list(grupo or [])
    if len(g) < 2 and yo and yo not in usados and yo not in _ids(g):
        g.insert(0, (yo, None))
    return (g + [(None, None)] * 2)[:2]


def _resolver_cruce(c, anterior, yo):
    a, b = c["a"], c["b"]
    previos = _ids(anterior[0]) | _ids(anterior[1]) if anterior else set()
    if b == "mismos":
        if not anterior:
            b = None
        else:
            a = _completar(a, yo, set())
            de_yo = 0 if yo in _ids(anterior[0]) or yo not in previos else 1
            b = anterior[1 - de_yo]
            if _ids(a) & _ids(b):
                b = None
    if a is None:
        a = _completar(None, yo, _ids(b or []))
    if b is None:
        a = _completar(a, yo, set())
        resto = previos - _ids(a)
        # Mismos cuatro con parejas cambiadas: los rivales son los otros dos.
        b = [(i, None) for i in sorted(resto)] if len(_ids(a)) == 2 and len(resto) == 2 else []
    a = _completar(a, yo, _ids(b))
    b = _completar(b, yo, _ids(a))
    return a, b


def interpretar(texto: str, jugadores: list[dict], hoy: date) -> dict:
    texto = unicodedata.normalize("NFC", texto)
    yo = next((j["id"] for j in jugadores if j["soy_yo"]), None)
    hay_domingo = any("domingo" in normalizar(" ".join([j["nombre"], *j["alias"]])) for j in jugadores)
    fecha, resto = _extraer_fecha(texto, hoy, hay_domingo)
    # «Hoy no he jugado yo»: no hay que colocarlo en los huecos.
    juego = yo
    if m := re.search(r"\b(?:yo no (?:he )?(?:jugado|jugue|jugaba|juego)|no (?:he jugado|jugue|jugaba|juego)(?: yo)?)\b",
                      normalizar(resto)):
        resto, juego = resto[:m.start()] + resto[m.end():], None
    fichas, dichas = _fichas(resto, _Nombres(jugadores), yo)
    f = _agrupar(fichas)
    cruces, resultados = _analizar(f)
    por_cruce, por_result = _colocar(f, cruces, resultados)

    total = max([0, *por_cruce, *por_result])
    if dichas and total:
        total = max(total, min(dichas, 8))

    partidas, anterior = [], None
    for num in range(1, total + 1):
        if num in por_cruce:
            anterior = _resolver_cruce(por_cruce[num], anterior, juego)
        a, b = anterior or (_completar(None, juego, set()), _completar([], None, set()))
        partidas.append(_partida(a, b, por_result.get(num), yo))
    return {"fecha": fecha.isoformat(), "partidas": partidas}


def _partida(a, b, r, yo) -> dict:
    ganador = pa = pb = None
    if r:
        m = r["marcador"]
        if r["gana"] is None:  # sin verbo: el marcador va en el orden de las parejas
            pa, pb = m
            ganador = "a" if pa > pb else "b" if pb > pa else None
        else:
            ia, ib = _ids(a), _ids(b)
            mio = "b" if yo in ib else "a"
            otro = "a" if mio == "b" else "b"
            q = r["quien"]
            if isinstance(q, list):
                lado = "b" if _ids(q) & ib and not _ids(q) & ia else "a"
            elif q == "ellos":
                lado = otro if yo in ia | ib else "a"
            else:
                lado = mio
            ganador = lado if r["gana"] else ("b" if lado == "a" else "a")
            if m and m[0] != m[1]:
                alto, bajo = max(m), min(m)
                pa, pb = (alto, bajo) if ganador == "a" else (bajo, alto)
    hueco = lambda p: {"id": p[0], "oido": p[1]}
    return {"a": [hueco(p) for p in a], "b": [hueco(p) for p in b],
            "puntos_a": pa, "puntos_b": pb, "ganador": ganador}
