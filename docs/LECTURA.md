# Lectura bíblica y lecturas del día

La web y la app piden el texto al servidor. El texto es el de Torres Amat, de dominio público, y sale de `content/texto/torres-amat`. Las citas de la misa salen de `content/lecturas` (ver su `FUENTE.md`).

## Interruptor y acceso

Son los mismos que los del texto del reproductor ([TEXTO_REPRODUCTOR.md](TEXTO_REPRODUCTOR.md)): `TEXTO_BIBLICO_ACTIVO`, `TEXTO_ACCESO` y `TEXTO_FUENTE`. Con la función apagada, las dos rutas responden 404 `no-encontrado`, igual que `/api/texto`.

**Las lecturas de la misa son gratis con cualquier cuenta registrada**, sin suscripción ni prueba, digan lo que digan `AUDIO_ACCESO` y `TEXTO_ACCESO`. Los capítulos, el texto del reproductor y el audio siguen las reglas de siempre.

| Quién pide | `/api/lecturas` | `/api/biblia`, `/api/texto` y `/api/audio` |
|---|---|---|
| Sin sesión, token que no vale o cuenta anónima (`is_anonymous`) | Solo las lecturas de episodios gratuitos. El resto, `sin-sesion` | Sin cambios |
| Cuenta registrada | Todas | Hace falta el permiso del audio. Con `AUDIO_ACCESO=internos`, estar en la lista interna o tener `subscription_status = active` ([detalle](TEXTO_REPRODUCTOR.md#acceso)) |
| Falla el servicio de cuentas | Solo las de episodios gratuitos. El resto, `no-disponible`, que se reintenta | Sin cambios |

La comprobación está en el servidor (`crearDecisorLecturas` y `cuentaRegistrada`). Los capítulos usan `crearDecisor`. De la dirección, `/api/lecturas` solo lee `fecha` y `lang`: no hay forma de pedir otro pasaje que los que constan para ese día.

En los capítulos, el permiso se mira por episodio. Uno que ocupa dos pide acceso a los dos. La app manda la sesión en `Authorization: Bearer <token>`.

## `GET /api/lecturas?fecha=AAAA-MM-DD&lang=es`

Sin `fecha`, el día de hoy en España (Europe/Madrid). Responde 200 con celebración, color, ciclos y misas, también sin sesión. `desde` y `hasta` marcan el rango de fechas con lecturas. Cada lectura trae sus `opciones` con `referencia`, `audioId`, `episodios` y un `estado`:

| Estado | Significado |
|---|---|
| `texto` | Trae `versiculos` |
| `bloqueada` | Hay texto, pero falta la cuenta (`sin-sesion`) o no se ha podido comprobar (`no-disponible`) |
| `sin-texto` | No hay texto fiable para esa cita |
| `incompleta` | La cita no dice los versículos |
| `no-disponible` | No hay cita |

Todo lo que no es `texto` lleva `motivo: { codigo, texto }` y nunca `versiculos`. El motivo está en la opción, o en la lectura si no hay opciones.

`audioCerrado` lista los episodios de la opción que `/api/audio` negaría a quien pide, con su misma regla (`puedeEscuchar`): con `AUDIO_ACCESO=internos`, ni los internos ni las cuentas con `subscription_status = active` tienen episodios cerrados. Solo informa. Si la suscripción no se puede leer, o tarda más de 1,5 segundos, `audioCerrado` no viene y el texto llega igual.

Los datos de 2027 están completos: con cuenta, todas las lecturas en español llegan como `texto`. Los otros estados quedan para un fallo o para otro año con huecos. Si la aclamación del día es una fórmula litúrgica y no un pasaje de la Biblia, los datos la marcan con `oculta` y la respuesta no la trae. En la Vigilia Pascual tampoco viene, porque el salmo 118 hace de aclamación.

Errores: 400 `fecha-invalida`, 404 `fecha-sin-lecturas` (con `desde` y `hasta`) y 503 `no-disponible`.

## `GET /api/biblia/<libro>/<capitulo>?lang=es`

`libro` es el id del manifiesto (`gn`, `sal`, `1cor`). Los salmos van con la numeración hebrea. Responde 200 con el capítulo entero, 401 o 403 sin acceso, y 404 `sin-texto` con su motivo. En español solo pasa con el salmo 10, que va unido al 9. `nota` es una aclaración del capítulo que las pantallas enseñan sobre el texto; la llevan Ester 4 y 5, por el pasaje griego de Ester 15 (versículos `8a` a `8c` y `2a` a `2p`), y los capítulos completados que se numeran de otra forma (Éxodo 40, Tobías 9 a 11 y Judit 7 a 16). Los errores de acceso traen la referencia y ningún versículo.

## Tiempos y audio

Cada versículo conserva el segundo `t` del máster de su `episodio`, si existe. `sincronizado` dice si hay tiempos suficientes para resaltar. `audio` está previsto para el audio propio de cada lectura y hoy siempre es `null`. `audioId` depende solo de la cita: el mismo pasaje en dos días tiene el mismo id.

«Escuchar» empieza en el `t` del primer versículo que se lee de ese episodio (`entradasDeAudio`), también si el episodio ya estaba cargado o a medias. Si el pasaje no trae tiempos, empieza desde el principio. En la web el segundo viaja en el enlace al reproductor (`&t=`). En la app se conserva si hay que entrar en la cuenta o reintentar tras un fallo.

Leer gratis no abre el audio. En las lecturas del día, si el episodio está en `audioCerrado`, el botón dice «· Premium» y en la web lleva a la ficha pública en vez de al reproductor.

## Registrarse y volver a la lectura

Sin sesión, las lecturas del día explican que se leen con una cuenta gratis y llevan a entrar, desde el aviso o desde cada lectura cerrada. El aviso de los capítulos es otro y no cambia.

El sitio de vuelta es `/{es|en}/lecturas?fecha=…&misa=…&lectura=…&opcion=…`. `misa` es su id, y `lectura` y `opcion` son posiciones desde 1. Lo que no existe ese día se ignora (`lugarInicial`).

`rutaInternaSegura` valida esa dirección: solo esos parámetros, en ese orden y con una fecha real. Cualquier otra cosa se descarta y se va a `/escuchar`.

- **Web.** Viaja en `next` a `/[lang]/entrar`, que la guarda en el navegador. `/auth/callback` la usa tras el enlace del correo, Apple o Google. El enlace del correo hay que abrirlo en el mismo navegador.
- **App.** La hoja de cuenta se cierra al entrar y deja ver la lectura. La ruta se guarda también en el dispositivo (`apps/mobile/src/lecturas/vuelta.ts`) por si el enlace del correo abre la app desde cero. Al cerrar la hoja se borra.

## Inglés

`lang=en` traduce celebraciones, citas y motivos. No hay texto en inglés, y la respuesta lo dice con `idioma-sin-texto`, antes de pedir cuenta o membresía.

Los tipos están en `packages/domain/src/lectura.ts`. Lo que comparten las pantallas (fechas, misa inicial, rótulos, bloqueos, versículo que suena, capítulos vecinos y textos en español e inglés) está en `packages/domain/src/lectura-vista.ts`.

## Pantallas

| Qué | Web | App |
|---|---|---|
| Evangelio del día | Tarjeta en `/es` y `/en` | Primer bloque de Hoy |
| Lecturas del día | `/[lang]/lecturas?fecha=AAAA-MM-DD` | `/lecturas?fecha=AAAA-MM-DD` |
| Capítulos | `/[lang]/biblia/leer?libro=gn&capitulo=1` | `/leer?libro=gn&capitulo=1` |
| Entrada desde Biblia | Modo «Leer» en la Biblia por capítulos | Botón «Leer el capítulo» |

La tarjeta solo usa metadatos, sin versículos, y por eso se ve sin sesión. Los componentes están en `apps/web/src/components/lectura` y `apps/mobile/src/lecturas`.

En la web, `/leer` es la dirección antigua: lleva al mismo capítulo en `/[lang]/biblia/leer`, dentro del marco público. Sin `lang` va a español.

La tira de días enseña la semana de lunes a domingo. En los bordes del rango se desplaza para no enseñar días sin lecturas (`tiraDeDias`).

La cabecera de las lecturas es compacta para que el texto empiece en la primera pantalla. El aviso de la fuente va al final.

En la app, si la pantalla se abre directamente, el botón de volver lleva a Hoy desde las lecturas y a Biblia desde un capítulo.

El tamaño de letra y el modo claro u oscuro son los del panel de texto del reproductor. Lo que se cambia en un sitio vale en el otro.

El versículo se resalta solo si suena ese episodio y sus versículos traen `t`. Sin tiempos no se resalta nada.

En la web, si hay un audio cargado, las lecturas y los capítulos llevan abajo una franja con el nombre del episodio y un botón para pausarlo y reanudarlo. Sin audio no aparece. En la app esa función la hace el mini reproductor.

Si el índice de lecturas no cabe, un degradado y una flecha en el borde avisan de que hay más. La pestaña activa se desplaza sola a la vista. La flecha es un apoyo visual: con teclado o lector de pantalla se usan las pestañas.

El selector de idioma de la web conserva la fecha o el capítulo abiertos (`rutaEnIdioma`), solo en estas dos pantallas.

Con `TEXTO_BIBLICO_ACTIVO` apagado no hay tarjeta ni entradas para leer, `/[lang]/lecturas` y `/[lang]/biblia/leer` responden 404 y `/leer` muestra «Pronto». La app lo sabe por el 404 de la API.

## Copia sin conexión en la app

`apps/mobile/src/lecturas/almacen.ts` guarda en el dispositivo los días y capítulos cargados y precarga los 7 días siguientes.

- Funciona igual con una cuenta gratuita y con suscripción.
- Un día guardado cuando las lecturas pedían suscripción (`sin-permiso`) cuenta como no guardado: se vuelve a pedir en cuanto hay red. Los capítulos conservan sus reglas.
- La copia pertenece a la cuenta que la descargó. Se borra al cerrar sesión o al cambiar de cuenta, y una respuesta que llega tarde de la cuenta anterior se descarta.
- Caduca a los 30 días y guarda 80 elementos como máximo. Durante 10 minutos se usa sin volver a pedirla.
- Sin red se muestra lo guardado con un aviso. Si no hay copia, la pantalla lo dice y ofrece reintentar.
- El bundle de la app no lleva texto protegido.
