# Lecturas de la misa y capítulos

Referencias del 27 de diciembre de 2026 al 31 de diciembre de 2027 para España. Aquí solo hay citas y metadatos. El texto está en `content/texto/torres-amat`.

## Ficheros

- `2027.json`: por día, celebración, rango, tiempo, color y ciclos. Dentro, cada misa con sus lecturas en orden, sus alternativas y sus formas breves. Cada opción lleva la cita original, la cita en español y en inglés, un id de audio y los versículos de Torres Amat que le tocan (`tramos`).
- `capitulos.json`: por libro y capítulo, los episodios que llevan sus versículos, o el motivo por el que no hay texto. `notas` guarda la aclaración de los capítulos completados que se numeran de otra forma que en las biblias actuales (Éxodo 40, Tobías 9 a 11 y Judit 7 a 16) y las de Ester 4 y 5, que llevan dentro el pasaje griego de Ester 15.
- `licencias/`: textos completos de las licencias.

## Fuentes y licencias

| Fuente | Qué se toma | Licencia |
|---|---|---|
| [Liturgical Calendar API](https://github.com/Liturgical-Calendar/LiturgicalCalendarAPI) (LitCal), commit `c24c3f615798a91a3e0362f36b223c836bbab95a` | Citas del leccionario en inglés (`lectionary/*/en.json`, `decrees/lectionary/en.json`) y nombres de las celebraciones | Apache-2.0, `licencias/litcal-Apache-2.0.txt` |
| [romcal](https://github.com/romcal/romcal) y `@romcal/calendar.spain`, versión 3.0.0-dev.152 | Calendario de España: fechas, rangos y colores | MIT, `licencias/romcal-MIT.txt` |
| [versification_json](https://github.com/ubsicap/versification_json), commit `0833abd` | Tablas de equivalencia entre numeraciones de versículos | MIT, `licencias/versification_json-MIT.txt` |

Cambios sobre LitCal, como pide su licencia: las citas se reescriben en la forma española, se cruzan con el calendario de España y se convierten a la numeración de Torres Amat. LitCal no publica fichero `NOTICE`.

El calendario litúrgico de la Conferencia Episcopal Española se usó solo para comprobar. Ni sus textos ni sus citas están aquí.

## Citas y fechas complementarias

Lo que LitCal y romcal no traen se tomó de páginas públicas: solo la cita bíblica o el dato de calendario, sin textos, antífonas, respuestas ni títulos. Consultadas el 27 de diciembre de 2026. La lista cita a cita, con la dirección exacta de cada página, está fuera del repositorio, en `09_app_web/trabajo/lecturas/fuentes-complementarias.md`.

| Página | Para qué |
|---|---|
| misalcatolico.com/leccionario | Citas del leccionario español: días propios, fiestas y aclamaciones |
| oracionyliturgia.archimadrid.org | Contraste con lo leído en Madrid de 2020 a 2026 |
| dominicos.org, evangeli.net y santaclaradeestella.es | Contraste de los cinco días propios de España |
| catholic-resources.org | Tabla de citas del leccionario romano: salmos y aclamaciones de las memorias |
| vatican.va y press.vatican.va | San John Henry Newman |
| bible.usccb.org | San Beda y las estrofas de Tobías 13 |
| gcatholic.org | Calendario de España de 2027, comparado en los 365 días |

**Días propios de España.** San Isidoro (26 de abril), Santiago (25 de julio), Témporas (5 de octubre), el Pilar (12 de octubre) y santa Teresa de Jesús (15 de octubre). Donde las páginas no coinciden se siguió el leccionario español:

- San Isidoro: Mt 5,13-16. Madrid da 13-19.
- Témporas: aclamación Jn 10,27. Dos páginas dan Mc 1,15, del leccionario anterior.
- Pilar: aclamación Sal 40 (39),3d.4a. Madrid da Lc 11,28 desde 2024.

**Calendario.** San Ildefonso (23 de enero) es memoria obligatoria. San Bonifacio (5 de junio) no se celebra en 2027 porque coincide con el Inmaculado Corazón de María. Se añaden como memorias libres Nuestra Señora de la Merced (24 de septiembre), santa Faustina (8 de octubre) y santa Ángela de la Cruz (5 de noviembre). San John Henry Newman (9 de octubre) se mantiene: está en el calendario general, aunque el de la CEE no lo menciona.

## Decisiones

- **Numeración.** La cita conserva la del leccionario. El salmo lleva además el número de la Vulgata cuando cambia: «Salmo 128 (127)». Si Torres Amat numera esos versículos de otra forma, la opción lleva `numeracionDistinta`.
- **Parte de versículo.** «16b» trae el versículo 16 entero.
- **Eclesiástico, Tobías y Ester C.** Se casaron a mano, pasaje a pasaje. LitCal mezcla dos numeraciones en el Eclesiástico. Torres Amat traduce la Vulgata, que cuenta Tobías con otra redacción: esas opciones llevan `otraRecension`.
- **Memorias.** La misa principal lleva las lecturas de la feria. Las del santo van en una misa alternativa. Si la memoria tiene lecturas propias obligatorias, sustituyen a las de la feria y constan en `propias`.
- **Sumo y Eterno Sacerdote (20 de mayo).** LitCal da Jeremías y, como segunda lectura, Hebreos. En España se elige una de las dos, y así consta.
- **Salmos del 8 y 9 de enero.** LitCal los da incompletos. Se toma el de la feria idéntica de después de Epifanía y el día lleva la nota `salmo-ferial`.
- **Vigilia Pascual de 2027: solo Mc 16,1-7.** Lo fija el propio leccionario. El [Ordo Lectionum Missae, editio typica altera (1981)](https://archive.org/details/OLM1981), n. 41, p. 31, asigna Mt 28,1-10 al ciclo A, Mc 16,1-7 al B y Lc 24,1-12 al C, sin dejar elegir (ni «vel» ni «ad libitum»). El [Leccionario I (B) de la CEE](https://www.conferenciaepiscopal.es/liturgia/bssvp.pdf) trae solo Marcos. Donde sí se puede elegir es en la misa del día de Pascua (n. 42): en lugar de Jn 20,1-9 puede leerse el evangelio de la Vigilia. El calendario de la CEE de 2027 imprime Mateo, pero remite al leccionario B.
- **Aclamaciones que no son de la Biblia.** Si el leccionario trae una fórmula litúrgica sin cita, no se copia. La lectura queda en los datos con `oculta: true` y la API no la envía, así que ninguna pantalla enseña una pestaña vacía. El generador falla si aparece una aclamación sin cita que no se haya comprobado.
- **Ciclo ferial.** Impar hasta el 27 de noviembre de 2027 y par desde el Adviento.

## Motivos

Los `motivos` y las `notas` son frases para leer en pantalla. Este es su detalle técnico:

| Código | Qué pasa |
|---|---|
| `formula-liturgica` | La aclamación es una fórmula sin cita bíblica. Va con `oculta` |
| `aclamacion-en-salmo` | En la Vigilia Pascual el salmo 118 con aleluya hace de aclamación. Va con `oculta` |
| `salmo-unido` | Torres Amat une el salmo 10 al 9 |
| Nota `sacerdote-espana` | La segunda opción es la lectura de Hebreos que LitCal da para esa fiesta |
| Nota `salmo-ferial` | LitCal da incompleto el salmo y se toma el de la feria idéntica de después de Epifanía |

## Qué falta

Nada que tenga cita bíblica: todas las lecturas del rango tienen texto. No están las antífonas, las respuestas de los salmos ni las aclamaciones que son fórmulas, porque tienen derechos.

## Regenerar

El generador vive fuera del repositorio, en `09_app_web/trabajo/lecturas/generar_lecturas.py`. Las citas complementarias están en `complementarias.py`, cada una con sus páginas. Dos ejecuciones dan los mismos ficheros. No edites los JSON a mano.
