// Pasa las 20 facturas de prueba por el flujo real de n8n y mide qué tan bien las lee la IA y si el flujo
// toma la decisión correcta (aplicar sola o pedir revisión). No toca el inventario: usa el webhook de solo lectura.
// Uso (n8n y la API de AM Shop corriendo): node eval/evaluar.mjs   → escribe eval/RESULTADOS.md
import { readFileSync, writeFileSync } from 'node:fs';

const N8N = process.env.N8N_URL ?? 'http://localhost:5678';
const API = process.env.AMSHOP_API_URL ?? 'http://localhost:3000';
const dir = new URL('./facturas/', import.meta.url);
const esperado = JSON.parse(readFileSync(new URL('esperado.json', dir)));

// El nodo "Validar y emparejar" del flujo principal, ejecutado aquí con el catálogo real de la API.
const flujo = JSON.parse(readFileSync(new URL('../workflows/facturas-proveedores.json', import.meta.url)));
const validar = flujo.nodes.find((n) => n.name === 'Validar y emparejar').parameters.jsCode;
const productos = await (await fetch(`${API}/products?limit=100`)).json();
const decidir = (factura) =>
  new Function('$input', '$', '$getWorkflowStaticData', validar)(
    { all: () => productos.map((json) => ({ json })) },
    () => ({ first: () => ({ json: { factura } }) }),
    () => ({}),
  )[0].json;

// Sin tildes, mayúsculas ni puntuación: "CALZADO ANDINO DEL SUR LTDA" y "Calzado Andino del Sur Ltda." son el mismo proveedor.
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const digitos = (s) => String(s ?? '').replace(/\D/g, '');

const filas = [];
let campos = 0, aciertos = 0, perfectas = 0, decisiones = 0, sugerencias = 0, sugerenciasOk = 0, aplicadasMal = 0, segundos = 0;

for (const e of esperado) {
  const form = new FormData();
  form.append('factura', new Blob([readFileSync(new URL(e.archivo, dir))], { type: 'application/pdf' }), e.archivo);
  const t0 = Date.now();
  const r = await fetch(`${N8N}/webhook/facturas/leer`, { method: 'POST', body: form });
  const s = (Date.now() - t0) / 1000;
  segundos += s;
  const { factura: f, modelo } = await r.json();

  const checks = [
    ['proveedor', norm(f.proveedor.nombre) === norm(e.proveedor.nombre)],
    ['NIT', digitos(f.proveedor.nit) === digitos(e.proveedor.nit)],
    ['número', f.numero === e.numero],
    ['fecha', f.fecha === e.fecha],
    ['subtotal', f.subtotal === e.subtotal],
    ['IVA', f.iva === e.iva],
    ['total', f.total === e.total],
  ];
  e.lineas.forEach((l, i) => {
    const g = f.lineas[i] ?? {};
    checks.push([`línea ${i + 1} código`, (g.codigo ?? '') === l.codigo], [`línea ${i + 1} cantidad`, g.cantidad === l.cantidad],
      [`línea ${i + 1} precio`, g.precioUnitario === l.precio_unitario], [`línea ${i + 1} total`, g.totalLinea === l.total_linea]);
  });
  if (f.lineas.length > e.lineas.length) checks.push([`${f.lineas.length - e.lineas.length} línea(s) de más`, false]);

  const bien = checks.filter(([, ok]) => ok).length;
  campos += checks.length;
  aciertos += bien;
  if (bien === checks.length) perfectas++;

  const d = decidir(f);
  if (d.estado === e.esperado) decisiones++;
  // Lo grave sería sumar stock sin revisión a una factura que la necesitaba.
  if (d.estado === 'aplicar' && e.esperado !== 'aplicar') aplicadasMal++;
  for (const l of d.lineas.filter((x) => x.coincidencia === 'sugerida')) {
    sugerencias++;
    if (e.lineas.some((x) => x.sku === l.sku)) sugerenciasOk++;
  }

  const fallos = checks.filter(([, ok]) => !ok).map(([c]) => c);
  filas.push(`| ${e.archivo} | ${bien}/${checks.length} | ${e.esperado} | ${d.estado}${d.estado === e.esperado ? ' ✅' : ' ❌'} | ${s.toFixed(0)} s | ${fallos.join(', ') || '—'} |`);
  console.log(e.archivo, `${bien}/${checks.length}`, d.estado, `${s.toFixed(0)}s`, fallos.join(', '));
  esperado.modelo = modelo;
}

const pct = (a, b) => ((100 * a) / b).toFixed(1).replace('.', ',') + ' %';
const md = `# Resultados de la evaluación

Las ${esperado.length} facturas de \`eval/facturas/\` pasaron por el flujo real (\`POST /webhook/facturas/leer\`), y su resultado por el nodo **Validar y emparejar** con el catálogo de la API.

- Modelo: \`${esperado.modelo}\` en Ollama, en CPU (Intel Core i3-10100, sin GPU)
- Fecha: ${new Date().toISOString().slice(0, 10)}

| Métrica | Resultado |
|---|---|
| Campos leídos correctamente | **${aciertos} de ${campos} (${pct(aciertos, campos)})** |
| Facturas leídas sin ningún error | ${perfectas} de ${esperado.length} |
| Decisión correcta (aplicar sola / pedir revisión) | **${decisiones} de ${esperado.length}** |
| Facturas que sumaron stock sin revisión cuando la necesitaban | **${aplicadasMal}** |
| Productos propuestos para líneas sin código, correctos | ${sugerenciasOk} de ${sugerencias} |
| Tiempo promedio por factura | ${(segundos / esperado.length).toFixed(0)} s |

Se comparan proveedor, NIT, número, fecha, subtotal, IVA, total y, en cada línea, código, cantidad, precio unitario y total. La descripción no se puntúa porque es texto libre.

| Factura | Campos | Esperado | Decisión del flujo | Tiempo | Campos con error |
|---|---|---|---|---|---|
${filas.join('\n')}
`;
writeFileSync(new URL('RESULTADOS.md', import.meta.url), md);
console.log(`\n${aciertos}/${campos} campos · ${decisiones}/${esperado.length} decisiones · ${aplicadasMal} aplicadas sin revisión`);
