# Resultados de la evaluación

Las 20 facturas de `eval/facturas/` pasaron por el flujo real (`POST /webhook/facturas/leer`), y su resultado por el nodo **Validar y emparejar** con el catálogo de la API.

- Modelo: `qwen2.5:7b` en Ollama, en CPU (Intel Core i3-10100, sin GPU)
- Fecha: 2026-12-02

> **Cómo leer estos números.** Los 7 errores de "proveedor" son de la comparación, no de la IA: la factura dice "CALZADO ANDINO DEL SUR LTDA" y el dato esperado, "Calzado Andino del Sur Ltda.". `evaluar.mjs` ya ignora mayúsculas y puntuación. Las 4 decisiones distintas a las esperadas son facturas correctas que pidieron revisión de más, porque la IA confundió una talla con la cantidad y las cuentas dejaron de dar: el lado seguro. Esta corrida es anterior a la pista del prompt sobre la cantidad; para medir la versión actual, corre `node eval/evaluar.mjs`.

| Métrica | Resultado |
|---|---|
| Campos leídos correctamente | **328 de 340 (96,5 %)** |
| Facturas leídas sin ningún error | 11 de 20 |
| Decisión correcta (aplicar sola / pedir revisión) | **16 de 20** |
| Facturas que sumaron stock sin revisión cuando la necesitaban | **0** |
| Productos propuestos para líneas sin código, correctos | 7 de 7 |
| Tiempo promedio por factura | 87 s |

Se comparan proveedor, NIT, número, fecha, subtotal, IVA, total y, en cada línea, código, cantidad, precio unitario y total. La descripción no se puntúa porque es texto libre.

| Factura | Campos | Esperado | Decisión del flujo | Tiempo | Campos con error |
|---|---|---|---|---|---|
| nevado-1.pdf | 15/15 | aplicar | aplicar ✅ | 66 s | — |
| nevado-2.pdf | 19/19 | aplicar | aplicar ✅ | 106 s | — |
| nevado-3.pdf | 22/23 | aplicar | revisar ❌ | 130 s | línea 1 cantidad |
| nevado-4.pdf | 31/31 | revisar | revisar ✅ | 157 s | — |
| nevado-5.pdf | 15/15 | aplicar | aplicar ✅ | 79 s | — |
| nevado-6.pdf | 19/19 | aplicar | aplicar ✅ | 98 s | — |
| nevado-7.pdf | 22/23 | aplicar | revisar ❌ | 119 s | IVA |
| nevado-8.pdf | 27/27 | aplicar | aplicar ✅ | 137 s | — |
| andino-1.pdf | 10/11 | aplicar | aplicar ✅ | 63 s | proveedor |
| andino-2.pdf | 13/15 | aplicar | revisar ❌ | 82 s | proveedor, línea 1 cantidad |
| andino-3.pdf | 17/19 | revisar | revisar ✅ | 103 s | proveedor, línea 1 cantidad |
| andino-4.pdf | 10/11 | aplicar | aplicar ✅ | 59 s | proveedor |
| andino-5.pdf | 14/15 | aplicar | aplicar ✅ | 81 s | proveedor |
| andino-6.pdf | 22/23 | revisar | revisar ✅ | 123 s | proveedor |
| andino-7.pdf | 9/11 | aplicar | revisar ❌ | 60 s | proveedor, línea 1 cantidad |
| pacifico-1.pdf | 11/11 | revisar | revisar ✅ | 50 s | — |
| pacifico-2.pdf | 15/15 | revisar | revisar ✅ | 66 s | — |
| pacifico-3.pdf | 11/11 | revisar | revisar ✅ | 45 s | — |
| pacifico-4.pdf | 15/15 | revisar | revisar ✅ | 61 s | — |
| pacifico-5.pdf | 11/11 | revisar | revisar ✅ | 46 s | — |
