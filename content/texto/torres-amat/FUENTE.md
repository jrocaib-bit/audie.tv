# Texto de Torres Amat

Texto bíblico del reproductor. Traducción de Félix Torres Amat (1772-1847) desde la Vulgata, publicada entre 1823 y 1825 y revisada por el autor en 1832-1835. Dominio público: el autor murió en 1847 y las ediciones del siglo XIX tienen más de 140 años.

## De dónde sale cada fichero

- Texto: corpus alineado de Biblias en español de GIL-UNAM, versión PET (Torres Amat). Licencia CC0 1.0. Repositorio `GIL-UNAM/SpanishParaphraseCorpora`, carpeta `Biblias`, commit `3e4acb9`. Artículo: Sierra et al., «An aligned corpus of Spanish bibles», Language Resources and Evaluation, 2024, doi 10.1007/s10579-024-09726-y.
- Comprobación de procedencia: cotejo de n-gramas con el OCR de ediciones del siglo XIX en Internet Archive. El texto coincide entre un 47 % y un 77 % en cuatro palabras seguidas con la edición de 1823-1825 y con las de 1836 y 1883-1884, frente a un 1 % a 11 % de un texto moderno de control. Detalle en la ficha de la fuente (`09_app_web/trabajo/texto-reproductor-fuente-torres-amat.md`, fuera de este repositorio).
- Ediciones escaneadas en Internet Archive con la marca de dominio público (PD Mark 1.0): `A030134` a `A030142` (Madrid, Imprenta de Don León Amarita, 1823-1825, Biblioteca de la Universidad de Sevilla) y `AI156` a `AI159` (Barcelona, Montaner y Simón, 1883-1884).

## Qué lleva cada fichero

`es/<idEpisodio>.json` con los versículos del rango del episodio, `fuente: "torres-amat"` y `muestra: false`. Numeración de Torres Amat, que sigue la Vulgata. Los Salmos llevan la numeración hebrea de la CEE y del manifiesto, que es la de la fuente digital.

Los tiempos `t` salen de las transcripciones del audio y solo existen en los episodios con transcripción. Son estimados y por versículo.

`cobertura.json` lista el estado de los 516 episodios (`texto_resaltado`, `texto` o `sin_texto` con el motivo). No lleva texto.

## Libros que PET no trae y versículos omitidos

- Tobías, Judit, Ester, Sabiduría, Sirácide, 1 y 2 Macabeos y Baruc salen de la transcripción de Torres Amat de edicionescatolicas.org (ortografía actualizada, igual que PET). Cada versículo se acepta solo si coincide un 85 % o más con la lectura del OCR de la edición de París (Salvá, 1836, Internet Archive `lasagradabiblian06torr`, `08`, `10` y `12`) o si el cotejo de fragmentos con los facsímiles de 1836 y de 1883-1884 lo respalda. Los 4.648 versículos pasaron la comprobación.
- Los versículos «TEXTO OMITIDO» de PET (Levítico 2 a 7, Génesis 19 y 49, Oseas 5, Marcos 16, Apocalipsis 16), los Salmos 9, 119 y 120, Oseas 14 y Daniel 3, 13 y 14 se recuperan con el mismo método (cotejo con los facsímiles de Barcelona 1883-1884, `AI156` a `AI159`).
- Los episodios con `"mapeo": "capitulos"` muestran los capítulos completos sin resaltado, porque la numeración de versículos de la Vulgata difiere de la de referencia. La identidad de cada capítulo se comprueba con palabras distintivas.

## Episodios completados por numeración

PET cuenta los versículos de algunos libros como las biblias inglesas, y el manifiesto como la hebrea. El texto estaba entero, pero los límites no casaban. Se completan con PET y la tabla `eng.json` de versification_json (MIT). El generador exige que el resultado cubra el rango del manifiesto sin huecos ni sobras.

- Joel (`jl-01`) y Malaquías (`mal-01`): se renumeran al manifiesto, porque el número de capítulos es distinto (Jl 2,28-32 de PET es 3,1-5, y Mal 4 es 3,19-24).
- Daniel 5 a 6 (`dn-04`): conserva la numeración de PET. 5,31 es el 6,1 hebreo.
- Miqueas 1 a 4 (`miq-01`), Eclesiastés 1 a 4 (`ecl-01`) y Ezequiel 19 a 20 (`ez-08`): conservan la numeración de PET. Cada versículo va con el episodio que lo lee. Por eso Miq 5,1 y Ecl 5,1 pasan de `miq-02` y `ecl-02` al episodio anterior, y Ez 20,45-49, que faltaba, entra en `ez-09`.
- Eclesiastés 9 a 12 (`ecl-03`): Torres Amat reparte en 15 versículos los 14 del capítulo 12.
- Cantar 1 a 4 (`cant-01`): empieza en 1,2. El 1,1 que PET marca como omitido es el título hebreo, y la Vulgata no lo cuenta. Los otros 16 versículos son el capítulo entero de Torres Amat, cotejado con el facsímil `AI158`.

## Salmo 42,1

PET repite en Sal 42,1 el comienzo del salmo 41. Se corrige con la transcripción de edicionescatolicas.org (salmo 41 de la Vulgata, versículos 1 y 2). El facsímil `AI158` la respalda en un 100 % y un 89 %, y los otros diez versículos coinciden con PET.

## Capítulos completados con la numeración de la Vulgata

Ocho episodios llevan capítulos enteros con los números de Torres Amat, que son los de la Vulgata. Tienen `"mapeo": "capitulos"` y no llevan tiempos: el versículo N puede no ser el N de otra biblia.

- Éxodo 39 a 40 (`ex-18`) y 1 Reyes 9 a 10 (`1re-07`): texto de PET. En Éxodo 40, PET marca como omitidos el 14 y el 15, y en 1 Reyes 9, el 25 y el 26. No falta texto: la edición reparte el capítulo en menos versículos. Se quitan los números vacíos y se sigue contando. Así Éxodo 40 tiene 36 versículos en lugar de 38, y desde el 14 va dos por detrás de la numeración hebrea. 1 Reyes 9 tiene 28. Cada versículo se cotejó con la edición digital o con los facsímiles `AI156` y `AI157`.
- Tobías 9 a 11 (`tob-04`), Judit 7 a 10 y 12 a 16 (`jdt-03` a `jdt-06`) y Ester 5 a 7 (`est-03`): edición digital, solo versículos ya verificados contra un facsímil. La Vulgata reparte Judit de otro modo que el griego (Judit 16 tiene 31 versículos en lugar de 25) y cuenta Tobías con otra redacción.

## Ester 15, la adición griega D

Torres Amat, como la Vulgata, pone los pasajes griegos de Ester al final del libro. Cinco (A, B, C, E y F) ya iban en los capítulos 1, 3, 4, 8 y 10. `colocar_ester_d.py` coloca el que faltaba, Ester 15, en dos sitios:

| Ester 15 | Dónde se lee | Por qué ahí |
|---|---|---|
| 1-3, el encargo de Mardoqueo | 4,8a-8c, en `est-02` | La CEE lo tiene dentro de 4,8, la Nova Vulgata en 4,8a y el Libro del Pueblo de Dios tras 4,8. El audio lo lee ahí. Al final del capítulo quedaría después de la respuesta de Ester |
| 4-19, la visita al rey | 5,2a-2p, en `est-03` | Son los números de la Nova Vulgata. La CEE también lo pone tras 5,2 |

Ester 5,1-2 cuenta la misma visita en breve. Se conserva, como en la CEE y en la Nova Vulgata: es texto de Torres Amat y quitarlo dejaría un hueco. La NABRE lo sustituye por el relato largo, y el audio solo lee ese. La nota de Ester 5 avisa de que la visita se cuenta dos veces, y otra en Ester 4 dice de dónde salen 8a-8c.

Los números con letra dejan los demás como estaban. Los 19 versículos estaban ya verificados contra un facsímil. Se quitan las dos frases que la edición intercala («También hallé estas adiciones…» y «Asimismo hallé lo siguiente»), que son avisos sobre el texto y no versículos.

## Erratas corregidas

`corregir_erratas.py` corrige dos erratas de las ediciones digitales. Solo cambia una palabra si el facsímil la respalda.

- Éxodo 40,2: «primes mes» pasa a «primer mes», como en `AI156`.
- Ester: «aman» pasa a «Aman» cuando es el nombre propio. Cada aparición se buscó en `AI157`, `A030136` y la edición de París de 1836, y al menos una la trae con mayúscula entre las mismas palabras.

## Qué queda sin texto

Ningún episodio ni ningún pasaje conocido. El salmo 10 no tiene texto aparte porque Torres Amat, como la Vulgata, lo une al 9.

## Regenerar

El generador vive fuera del repositorio, en `09_app_web/trabajo/torres-amat-herramientas/generar_texto_torres_amat.py`. Después hay que ejecutar `completar_numeracion.py RUTA_REPO`, que completa los episodios por numeración y corrige el salmo 42. Después, `completar_capitulos.py RUTA_REPO` añade los ocho episodios completados con la numeración de la Vulgata, `colocar_ester_d.py RUTA_REPO` coloca Ester 15 y `corregir_erratas.py RUTA_REPO` corrige las erratas. El orden importa: `completar_capitulos.py` reescribe `est-03` y las erratas van al final. `exportar_repo.sh` ejecuta los cinco.
