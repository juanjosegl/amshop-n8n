# Resultados de la evaluación

Las 20 facturas de `eval/facturas/` pasaron por el flujo real (`POST /webhook/facturas/leer`), y su resultado por el nodo **Validar y emparejar** con el catálogo de la API.

- Modelo: `qwen2.5:7b` en Ollama, en CPU (Intel Core i3-10100, sin GPU)
- Fecha: 2026-12-02

> Las 2 decisiones distintas a las esperadas son del lado seguro: en `nevado-2` y `nevado-3` la IA leyó mal la cantidad y el total de la primera línea, la suma de las líneas dejó de cuadrar con el subtotal y la factura pidió revisión en vez de sumar stock. Una corrida anterior, sin la pista del prompt sobre la cantidad, dio 96,5 % de campos y 16 de 20 decisiones.

| Métrica | Resultado |
|---|---|
| Campos leídos correctamente | **336 de 340 (98,8 %)** |
| Facturas leídas sin ningún error | 18 de 20 |
| Decisión correcta (aplicar sola / pedir revisión) | **18 de 20** |
| Facturas que sumaron stock sin revisión cuando la necesitaban | **0** |
| Productos propuestos para líneas sin código, correctos | 7 de 7 |
| Tiempo promedio por factura | 91 s |

Se comparan proveedor, NIT, número, fecha, subtotal, IVA, total y, en cada línea, código, cantidad, precio unitario y total. La descripción no se puntúa porque es texto libre.

| Factura | Campos | Esperado | Decisión del flujo | Tiempo | Campos con error |
|---|---|---|---|---|---|
| nevado-1.pdf | 15/15 | aplicar | aplicar ✅ | 86 s | — |
| nevado-2.pdf | 17/19 | aplicar | revisar ❌ | 101 s | línea 1 cantidad, línea 1 total |
| nevado-3.pdf | 21/23 | aplicar | revisar ❌ | 134 s | línea 1 cantidad, línea 1 total |
| nevado-4.pdf | 31/31 | revisar | revisar ✅ | 168 s | — |
| nevado-5.pdf | 15/15 | aplicar | aplicar ✅ | 80 s | — |
| nevado-6.pdf | 19/19 | aplicar | aplicar ✅ | 100 s | — |
| nevado-7.pdf | 23/23 | aplicar | aplicar ✅ | 124 s | — |
| nevado-8.pdf | 27/27 | aplicar | aplicar ✅ | 145 s | — |
| andino-1.pdf | 11/11 | aplicar | aplicar ✅ | 63 s | — |
| andino-2.pdf | 15/15 | aplicar | aplicar ✅ | 82 s | — |
| andino-3.pdf | 19/19 | revisar | revisar ✅ | 104 s | — |
| andino-4.pdf | 11/11 | aplicar | aplicar ✅ | 63 s | — |
| andino-5.pdf | 15/15 | aplicar | aplicar ✅ | 89 s | — |
| andino-6.pdf | 23/23 | revisar | revisar ✅ | 137 s | — |
| andino-7.pdf | 11/11 | aplicar | aplicar ✅ | 68 s | — |
| pacifico-1.pdf | 11/11 | revisar | revisar ✅ | 51 s | — |
| pacifico-2.pdf | 15/15 | revisar | revisar ✅ | 62 s | — |
| pacifico-3.pdf | 11/11 | revisar | revisar ✅ | 47 s | — |
| pacifico-4.pdf | 15/15 | revisar | revisar ✅ | 65 s | — |
| pacifico-5.pdf | 11/11 | revisar | revisar ✅ | 48 s | — |
