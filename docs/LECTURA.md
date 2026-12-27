# Lectura bíblica y lecturas del día

La web y la app piden el texto al servidor. El texto es el de Torres Amat, de dominio público, y sale de `content/texto/torres-amat`. Las citas de la misa salen de `content/lecturas` (ver su `FUENTE.md`). La interfaz llega en la fase 2: `/leer` muestra «Pronto».

## Interruptor y acceso

Son los mismos que los del texto del reproductor ([TEXTO_REPRODUCTOR.md](TEXTO_REPRODUCTOR.md)): `TEXTO_BIBLICO_ACTIVO`, `TEXTO_ACCESO` y `TEXTO_FUENTE`. Con la función apagada, las dos rutas responden 404 `no-encontrado`, igual que `/api/texto`.

El permiso se mira por episodio. Un capítulo o una lectura que ocupa dos episodios pide acceso a los dos. La app manda la sesión en `Authorization: Bearer <token>`.

## `GET /api/lecturas?fecha=AAAA-MM-DD&lang=es`

Sin `fecha`, el día de hoy en España (Europe/Madrid). Responde 200 con celebración, color, ciclos y misas, también sin sesión. Cada lectura trae sus `opciones` con `referencia`, `audioId`, `episodios` y un `estado`:

| Estado | Significado |
|---|---|
| `texto` | Trae `versiculos` |
| `bloqueada` | Hay texto, pero falta acceso. El motivo es `sin-sesion` o `sin-permiso` |
| `sin-texto` | No hay texto fiable para esa cita |
| `incompleta` | La fuente da el salmo sin versículos |
| `no-disponible` | La fuente no da la cita |

Todo lo que no es `texto` lleva `motivo: { codigo, texto }` y nunca `versiculos`. El motivo está en la opción, o en la lectura si no hay opciones.

Errores: 400 `fecha-invalida`, 404 `fecha-sin-lecturas` (con `desde` y `hasta`) y 503 `no-disponible`.

## `GET /api/biblia/<libro>/<capitulo>?lang=es`

`libro` es el id del manifiesto (`gn`, `sal`, `1cor`). Los salmos van con la numeración hebrea. Responde 200 con el capítulo entero, 401 o 403 sin acceso, y 404 `sin-texto` con su motivo. Los errores de acceso traen la referencia y ningún versículo.

## Tiempos y audio

Cada versículo conserva el segundo `t` del máster de su `episodio`, si existe. `sincronizado` dice si hay tiempos suficientes para resaltar. `audio` está previsto para el audio propio de cada lectura y hoy siempre es `null`. `audioId` depende solo de la cita: el mismo pasaje en dos días tiene el mismo id.

## Inglés

`lang=en` traduce celebraciones, citas y motivos. No hay texto en inglés, y la respuesta lo dice con `idioma-sin-texto`.

Los tipos y las funciones comunes están en `packages/domain/src/lectura.ts`.
