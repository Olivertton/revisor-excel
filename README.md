# Revisor de Excel

Revisa la ortografía de una columna de Excel y devuelve el mismo archivo con dos columnas nuevas al final: **Corregido** y **Errores**.

**Abrir la app:** https://olivertton.github.io/revisor-excel/

El Excel se procesa en el navegador. No se envía a ningún servidor.

## Cómo se usa

1. Elige un archivo `.xlsx` o `.xlsm`.
2. Elige la hoja, la fila de los encabezados y la columna con el texto.
3. Revisa los cambios. Los claros ya vienen aceptados; los dudosos te esperan en «Por decidir».
4. Descarga el Excel. Solo se añaden las dos columnas: fórmulas, formato, gráficos y demás hojas quedan igual.

## Qué detecta

- Faltas de ortografía y acentos (español de México), también cuando el error es otra palabra válida: «se reviso», «la linea», «no sierra».
- Confusiones frecuentes: haber / a ver, a / ha, si no / sino, ves / vez, tubo / tuvo.
- «de el», «a el», palabras repetidas, espacios, signos de apertura y mayúscula inicial.

No revisa concordancia («las caja», «los operadores revisó») ni redacción.

## Diccionario del equipo

`diccionario.txt` contiene las palabras que nunca se marcan, una por línea. Empieza vacío.

1. Al revisar, pulsa «Añadir al diccionario». La palabra se guarda en tu navegador.
2. En «Diccionario del equipo», descarga `diccionario.txt`; ya incluye las compartidas y las tuyas.
3. Sube ese archivo al repositorio, reemplazando el anterior. Todos lo recibirán al abrir la app.

Si dos personas envían su archivo, importa uno en la app y vuelve a descargarlo para juntar ambos.

> El repositorio es público: no subas archivos de Excel, nombres de personas ni códigos internos.

## Desarrollo

Sin compilación. Para probarla en local: `python3 -m http.server` y abre `http://localhost:8000`.

- `js/motor.js`: reglas y sugerencias
- `js/xlsx.js`: lectura y escritura del Excel
- `js/app.js`: pantallas
- `npm test`: pruebas del motor (Node 20 o posterior)

Licencias de terceros en [AVISOS.md](AVISOS.md).
