# Libreta de mus

Apunta partidas de mus hablando y consulta las estadísticas.

- **Front:** React + TypeScript + Tailwind (`frontend/`)
- **Back:** Python con Flask y SQLite (`backend/`), que además sirve la web

## Probarla en el ordenador

La web ya viene compilada en `backend/estatico`, así que basta con Python 3.10 o superior:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Abre <http://localhost:8000> en Chrome. La primera vez pide los jugadores y quién lleva la libreta.

## Ponerla en el móvil

**El navegador solo deja usar el micrófono en páginas `https`.** Abrir la IP del
ordenador desde el móvil enseña la app, pero sin voz: hay que subirla a un alojamiento.

### Opción A: Render (de pago, no hay que acordarse de nada)

`render.yaml` lo deja todo descrito: servicio, disco en `/datos` y clave aleatoria.

1. En Render: **New → Blueprint**, elige este repositorio y confirma el coste que muestre.
2. Copia `MUS_CLAVE` desde la pestaña **Environment**.

El plan gratuito de Render no vale: borra los ficheros, y con ellos las partidas.

### Opción B: PythonAnywhere (gratis, hay que renovarla cada mes desde su web)

1. Crea la cuenta y, en una consola Bash, trae el código (si el repositorio es
   privado, sube el zip en **Files**) e instala Flask: `pip install --user flask`.
2. **Web → Add a new web app → Manual configuration**, con la misma versión de Python.
3. Sustituye el contenido del fichero WSGI por esto y pulsa **Reload**:

```python
import os, sys
os.environ["MUS_CLAVE"] = "una-clave-larga"
os.environ["MUS_DB"] = "/home/TU_USUARIO/mus.db"
sys.path.insert(0, "/home/TU_USUARIO/libreta-de-mus/backend")
from app import app as application
```

### Instalarla

1. En su móvil abre `https://tu-direccion/#clave=LA_CLAVE` (solo la primera vez).
2. Android: **Jugadores → Instalar en este móvil**. iPhone: en Safari, Compartir →
   «Añadir a pantalla de inicio»; al abrir el icono puede pedir la clave una vez más.

Sin cobertura la app abre, enseña las últimas estadísticas que cargó y deja rellenar
una partida a mano; para hablar y para guardar hace falta conexión.
En cualquier otro servicio con Docker: disco persistente en `/datos` y la variable
`MUS_CLAVE`. Sin clave, cualquiera que encuentre la dirección puede ver y borrar partidas.

Si en iPhone la voz no funciona desde el icono, ábrela en Safari, o pulsa
«Escribirlo» y dicta con el micrófono del teclado.

**Copia de seguridad:** copia el fichero `mus.db`.

| Variable | Para qué | Por defecto |
|---|---|---|
| `MUS_CLAVE` | Clave de acceso | vacía (sin clave) |
| `MUS_DB` | Fichero de datos | `backend/mus.db` (`/datos/mus.db` en Docker) |
| `PORT` | Puerto | `8000` |

## Cómo entiende la voz

1. El navegador convierte la voz en texto (en Chrome, el audio pasa por Google).
2. `backend/interprete.py` saca fecha, parejas, ganador y marcador. Son reglas propias, sin IA ni coste.
3. Sale una ficha por partida para revisarla antes de guardar.

Entiende cosas como:

- «Con Paco contra Luis y Manolo. La primera la ganamos 3 a 2 y la segunda la perdimos 4 a 0.»
- «Ayer Pepe y Luis nos ganaron a Paco y a mí 3 a 2.»
- «El sábado Paco y Luis ganaron 3 a 1 a Pepe y Manolo.»
- «…y luego con Pepe contra los mismos perdimos 3 a 2.»

Si no reconoce un nombre lo deja en rojo; al elegir quién era, lo recuerda como mote.
Los motes se ven y se borran en Jugadores → Cambiar.

Si alguna frase no la entiende bien, añádela a `backend/tests/test_interprete.py` y ajusta las reglas.

## Desarrollo

```bash
cd frontend && npm install
npm run dev      # recompila al guardar; recarga el navegador a mano
npm run build    # versión final en backend/estatico
npm run tipos    # comprobación de TypeScript

cd ../backend && pip install pytest && pytest
```
