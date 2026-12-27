# Lecturas de la misa y capítulos

Referencias del 27 de diciembre de 2026 al 31 de diciembre de 2027 para España. Aquí solo hay citas y metadatos. El texto está en `content/texto/torres-amat`.

## Ficheros

- `2027.json`: por día, celebración, rango, tiempo, color y ciclos. Dentro, cada misa con sus lecturas en orden, sus alternativas y sus formas breves. Cada opción lleva la cita original, la cita en español y en inglés, un id de audio y los versículos de Torres Amat que le tocan (`tramos`).
- `capitulos.json`: por libro y capítulo, los episodios que llevan sus versículos, o el motivo por el que no hay texto.
- `licencias/`: textos completos de las licencias.

## Fuentes y licencias

| Fuente | Qué se toma | Licencia |
|---|---|---|
| [Liturgical Calendar API](https://github.com/Liturgical-Calendar/LiturgicalCalendarAPI) (LitCal), commit `c24c3f615798a91a3e0362f36b223c836bbab95a` | Citas del leccionario en inglés (`lectionary/*/en.json`, `decrees/lectionary/en.json`) y nombres de las celebraciones | Apache-2.0, `licencias/litcal-Apache-2.0.txt` |
| [romcal](https://github.com/romcal/romcal) y `@romcal/calendar.spain`, versión 3.0.0-dev.152 | Calendario de España: fechas, rangos y colores | MIT, `licencias/romcal-MIT.txt` |
| [versification_json](https://github.com/ubsicap/versification_json), commit `0833abd` | Tablas de equivalencia entre numeraciones de versículos | MIT, `licencias/versification_json-MIT.txt` |

Cambios sobre LitCal, como pide su licencia: las citas se reescriben en la forma española, se cruzan con el calendario de España y se convierten a la numeración de Torres Amat. LitCal no publica fichero `NOTICE`.

El calendario litúrgico de la Conferencia Episcopal Española se usó solo para comprobar. Ni sus textos ni sus citas están aquí.

## Decisiones

- **Numeración.** La cita conserva la del leccionario. El salmo lleva además el número de la Vulgata cuando cambia: «Salmo 128 (127)». Si Torres Amat numera esos versículos de otra forma, la opción lleva `numeracionDistinta`.
- **Parte de versículo.** «16b» trae el versículo 16 entero.
- **Eclesiástico, Tobías y Ester C.** Se casaron a mano, pasaje a pasaje. LitCal mezcla dos numeraciones en el Eclesiástico. Torres Amat traduce la Vulgata, que cuenta Tobías con otra redacción: esas opciones llevan `otraRecension`.
- **Memorias.** La misa principal lleva las lecturas de la feria. Las del santo van en una misa alternativa. Si la memoria tiene lecturas propias obligatorias, sustituyen a las de la feria y constan en `propias`.
- **Sumo y Eterno Sacerdote (20 de mayo).** LitCal da Jeremías y, como segunda lectura, Hebreos. En España se elige una de las dos, y así consta.
- **Salmos del 8 y 9 de enero.** LitCal los da incompletos. Se toma el de la feria idéntica de después de Epifanía y el día lleva la nota `salmo-ferial`.
- **Ciclo ferial.** Impar hasta el 27 de noviembre de 2027 y par desde el Adviento.

## Qué falta

- San Isidoro (26 de abril), Santiago (25 de julio), el Pilar (12 de octubre) y santa Teresa de Jesús (15 de octubre) tienen lecturas propias en España que no están en estas fuentes. Constan como no disponibles, sin poner otras en su lugar.
- Las Témporas del 5 de octubre no están en las fuentes. Ese día figura la feria.
- Algunos salmos llegan sin versículos («Psalm 117»). Constan como referencia incompleta.
- Joel, Malaquías y otros capítulos no tienen texto de Torres Amat revisado. Ver `content/texto/torres-amat/FUENTE.md`.
- El versículo 1 del salmo 42 en `sal-007.json` trae texto del salmo 41. El salmo 42 entero y las lecturas que usan ese comienzo quedan sin texto hasta corregirlo.

## Regenerar

El generador vive fuera del repositorio, en `09_app_web/trabajo/lecturas/generar_lecturas.py`. Dos ejecuciones dan los mismos ficheros. No edites los JSON a mano.
