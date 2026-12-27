# Libreta de mus

PWA para apuntar partidas de mus hablando y consultar las estadísticas.
React + TypeScript + Tailwind, sin servidor: las partidas se guardan en el propio móvil.

## Publicarla (Cloudflare Pages, plan gratuito)

Crea un proyecto de **Pages** conectado a este repositorio, con:

| | |
|---|---|
| Comando de compilación | `npm run build` |
| Directorio de salida | `dist` |

Cada cambio en `main` se publica solo. Vale cualquier otro alojamiento de páginas
estáticas con `https` (sin `https` el navegador no deja usar el micrófono).

**No cambies de dirección después:** los datos van unidos a ella. Si hay que
cambiarla, envía antes una copia y ábrela en la nueva.

## Instalarla

- **Android:** Ajustes → Instalar en este móvil.
- **iPhone:** en Safari, Compartir → «Añadir a pantalla de inicio». Instálala antes de
  apuntar nada: el icono y Safari pueden guardar los datos por separado.

Funciona sin cobertura, salvo la voz, que la convierte en texto el navegador y suele necesitar conexión.

## Copias

En **Ajustes → Copia de los datos**:

- **Enviar una copia** la manda por WhatsApp, correo, etc. La app lo recuerda cada 10 partidas.
- **Abrir una copia** la carga en ese móvil: sirve para recuperar los datos o para que otra persona los vea.

Una copia es una foto de ese momento: no se actualiza sola, y al abrirla sustituye lo
que hubiera (avisa si se fuera a perder alguna partida). Lleva los nombres y las
partidas sin cifrar.

## Cómo entiende la voz

`src/interprete.ts` saca de la frase la fecha, las parejas, quién ganó y el marcador, con
reglas propias, sin IA ni coste. Luego se revisa en pantalla antes de guardar. Por ejemplo:

- «Con Paco contra Luis y Manolo. La primera la ganamos 3 a 2 y la segunda la perdimos 4 a 0.»
- «Ayer Pepe y Luis nos ganaron a Paco y a mí 3 a 2.»
- «…y luego con Pepe contra los mismos perdimos 3 a 2.»

Si no reconoce un nombre lo deja en rojo; al elegir quién era, lo recuerda como mote
(se ven en Ajustes → Cambiar). Si una frase se entiende mal, añádela a
`src/interprete.test.ts` y ajusta las reglas.

## Desarrollo

Hace falta Node 22.18 o superior.

```bash
npm install
npm run dev      # recompila al guardar
npx serve dist   # en otra terminal, para verla en el navegador
npm test
npm run tipos
```
