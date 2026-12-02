// Runs the JavaScript of each Code node with fake API data. Run with: node --test test/code-nodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const codeOf = (file, node) =>
  JSON.parse(readFileSync(new URL(`../workflows/${file}`, import.meta.url))).nodes.find((n) => n.name === node).parameters.jsCode;

const run = (code, items, state = {}) =>
  new Function('$input', '$getWorkflowStaticData', code)({ all: () => items.map((json) => ({ json })) }, () => state);

test('bajo stock: un solo mensaje con todas las variantes', () => {
  const out = run(codeOf('alerta-bajo-stock.json', 'Armar mensaje'), [
    { sku: 'CAM-M', stock: 2, attributes: { talla: 'M', color: 'Negro' }, product: { name: 'Camiseta' } },
    { sku: 'GOR-U', stock: 0, attributes: {}, product: { name: 'Gorra' } },
  ]);
  assert.equal(out.length, 1);
  assert.match(out[0].json.message, /2 variante\(s\)/);
  assert.match(out[0].json.message, /Camiseta \(M \/ Negro\): 2 unid\./);
  assert.match(out[0].json.message, /Gorra: 0 unid\./);
});

test('bajo stock: sin variantes no envía nada', () => {
  assert.deepEqual(run(codeOf('alerta-bajo-stock.json', 'Armar mensaje'), [{}]), []);
});

test('pedidos: avisa solo los nuevos y no los repite', () => {
  const code = codeOf('pedidos-nuevos.json', 'Filtrar pedidos nuevos');
  const now = Date.now();
  const order = (id, minutesAgo) => ({
    id,
    createdAt: new Date(now - minutesAgo * 60000).toISOString(),
    status: 'PENDING',
    totalAmount: '120000.00',
    user: { firstName: 'Ana', lastName: 'Ruiz', email: 'ana@example.com' },
    items: [{ quantity: 2, priceAtSale: '60000.00', variant: { product: { name: 'Camiseta' } } }],
  });
  const state = {};
  const orders = [order('aaaaaaaa-1', 1), order('bbbbbbbb-2', 5), order('cccccccc-3', 60)];

  const first = run(code, orders, state);
  assert.equal(first.length, 2, 'el pedido de hace 60 min queda fuera de la primera ventana');
  assert.match(first[0].json.message, /#aaaaaaaa/);
  assert.match(first[0].json.message, /Ana Ruiz \(ana@example.com\)/);
  assert.match(first[0].json.message, /2 × Camiseta/);

  assert.deepEqual(run(code, orders, state), [], 'la segunda ejecución no repite avisos');
  assert.equal(run(code, [order('dddddddd-4', 0), ...orders], state).length, 1);
});

// ---------- Facturas de proveedores ----------
// Igual que run(), pero con $('Nodo') para los nodos que leen la salida de otro nodo.
const runWith = (code, { items = [], nodes = {}, state = {} }) =>
  new Function('$input', '$', '$getWorkflowStaticData', code)(
    { all: () => items.map((json) => ({ json })), first: () => ({ json: items[0] }) },
    (name) => ({ first: () => ({ json: nodes[name][0] }), all: () => nodes[name].map((json) => ({ json })) }),
    () => state,
  );

const leer = (node) => codeOf('factura-leer-con-ia.json', node);
const flujo = (node) => codeOf('facturas-proveedores.json', node);

const respuestaIA = (datos) => ({ model: 'test', choices: [{ message: { content: JSON.stringify(datos) } }] });
const leida = {
  proveedor_nombre: 'Textiles Nevado S.A.S.', proveedor_nit: '901.482.337-5', numero_factura: 'tn-1040', fecha: '2026-11-03',
  lineas: [
    { codigo: 'cam-bas-m-gri ', descripcion: 'Camiseta gris M', cantidad: 12, precio_unitario: '$ 24.000', total_linea: '$ 288.000' },
    { codigo: 'JEA-SLM-32-AZU', descripcion: 'Jean azul 32', cantidad: 6, precio_unitario: '64,000.00', total_linea: '384,000.00' },
  ],
  subtotal: '672.000', iva: '127.680', total: '$ 799.680',
};

test('normalizar: convierte montos colombianos y en inglés, y limpia códigos', () => {
  const [{ json }] = runWith(leer('Normalizar factura'), { items: [respuestaIA(leida)] });
  const f = json.factura;
  assert.equal(f.numero, 'TN-1040');
  assert.deepEqual(f.lineas.map((l) => [l.codigo, l.cantidad, l.precioUnitario, l.totalLinea]), [
    ['CAM-BAS-M-GRI', 12, 24000, 288000],
    ['JEA-SLM-32-AZU', 6, 64000, 384000],
  ]);
  assert.deepEqual([f.subtotal, f.iva, f.total], [672000, 127680, 799680]);
});

test('normalizar: sin subtotal lo calcula, y decimales con coma', () => {
  const [{ json }] = runWith(leer('Normalizar factura'), { items: [respuestaIA({ ...leida, subtotal: '', iva: '0', total: '45,5' })] });
  assert.deepEqual([json.factura.subtotal, json.factura.iva, json.factura.total], [45.5, 0, 45.5]);
});

test('normalizar: si la IA no devuelve JSON, falla con un mensaje claro', () => {
  assert.throws(() => runWith(leer('Normalizar factura'), { items: [{ choices: [{ message: { content: 'no sé' } }] }] }), /no devolvió JSON/);
});

test('petición a la IA: un PDF sin texto (escaneado) se rechaza antes de llamar al modelo', () => {
  assert.throws(() => runWith(leer('Preparar petición a la IA'), { items: [{ text: '  ' }] }), /no tiene texto/);
  const [{ json }] = runWith(leer('Preparar petición a la IA'), { items: [{ text: 'FACTURA TN-1 ... total $ 10.000' }] });
  assert.equal(json.peticion.response_format.type, 'json_schema');
  assert.match(json.peticion.messages[1].content, /FACTURA TN-1/);
});

const catalogo = [
  { name: 'Camiseta Básica Cuello Redondo', variants: [{ id: 'v-cam-m', sku: 'CAM-BAS-M-GRI', attributes: { color: 'Gris', talla: 'M' } }] },
  { name: 'Jean Slim Fit', variants: [{ id: 'v-jea-32', sku: 'JEA-SLM-32-AZU', attributes: { color: 'Azul', talla: '32' } }] },
  { name: 'Gorra Snapback', variants: [{ id: 'v-gor', sku: 'ACC-GOR-UNI-NEG', attributes: { color: 'Negro', talla: 'Única' } }] },
  { name: 'Tenis Urbanos Blancos', variants: [
    { id: 'v-ten-40', sku: 'TEN-URB-40-BLA', attributes: { color: 'Blanco', talla: '40' } },
    { id: 'v-ten-41', sku: 'TEN-URB-41-BLA', attributes: { color: 'Blanco', talla: '41' } },
  ] },
];
const factura = (cambios = {}) => ({
  proveedor: { nombre: 'Textiles Nevado S.A.S.', nit: '901.482.337-5' }, numero: 'TN-1040', fecha: '2026-11-03',
  lineas: [
    { codigo: 'CAM-BAS-M-GRI', descripcion: 'Camiseta gris M', cantidad: 12, precioUnitario: 24000, totalLinea: 288000 },
    { codigo: 'JEA-SLM-32-AZU', descripcion: 'Jean azul 32', cantidad: 6, precioUnitario: 64000, totalLinea: 384000 },
  ],
  subtotal: 672000, iva: 127680, total: 799680, ...cambios,
});
const validar = (f, state = {}) =>
  runWith(flujo('Validar y emparejar'), { items: catalogo, nodes: { 'Leer factura con IA': [{ factura: f }] }, state })[0].json;

test('validar: si todo cuadra y cada código existe, se aplica sola', () => {
  const v = validar(factura());
  assert.equal(v.estado, 'aplicar');
  assert.deepEqual(v.problemas, []);
  assert.deepEqual(v.lineas.map((l) => [l.variantId, l.coincidencia]), [['v-cam-m', 'codigo'], ['v-jea-32', 'codigo']]);
});

test('validar: un código que no existe pide revisión y no se empareja con otra talla', () => {
  const f = factura({ lineas: [{ codigo: 'TEN-URB-42-BLA', descripcion: 'Tenis urbanos blancos 42', cantidad: 6, precioUnitario: 112000, totalLinea: 672000 }] });
  const v = validar(f);
  assert.equal(v.estado, 'revisar');
  assert.equal(v.lineas[0].coincidencia, 'ninguna', 'dos tallas empatan: no adivina');
  assert.match(v.problemas.join(' '), /TEN-URB-42-BLA no existe/);
});

test('validar: una línea sin código propone el producto por su descripción y pide confirmarlo', () => {
  const f = factura({ lineas: [{ codigo: '', descripcion: 'Gorra snapback negra, talla única', cantidad: 10, precioUnitario: 22500, totalLinea: 225000 }], subtotal: 225000, iva: 0, total: 225000 });
  const v = validar(f);
  assert.equal(v.estado, 'revisar');
  assert.deepEqual([v.lineas[0].coincidencia, v.lineas[0].variantId], ['sugerida', 'v-gor']);
});

test('validar: cuentas que no dan piden revisión aunque los productos existan', () => {
  assert.match(validar(factura({ subtotal: 772000, total: 899680 })).problemas.join(' '), /suma de las líneas/);
  const malaLinea = factura();
  malaLinea.lineas[0] = { ...malaLinea.lineas[0], cantidad: 21 }; // la IA leyó mal una cantidad
  const v = validar(malaLinea);
  assert.equal(v.estado, 'revisar');
  assert.match(v.problemas.join(' '), /Línea 1: 21 ×/);
});

test('validar: la misma factura del mismo proveedor no suma stock dos veces', () => {
  const state = { facturas: { '9014823375|TN-1040': { fecha: '2026-11-03T10:00:00.000Z', lineas: 2 } } };
  assert.equal(validar(factura(), state).estado, 'duplicada');
  assert.equal(validar(factura({ numero: 'TN-1041' }), state).estado, 'aplicar');
});

test('validar: el texto del PDF se escapa en el resumen HTML', () => {
  const f = factura({ lineas: [{ codigo: '', descripcion: '<script>x</script>', cantidad: 1, precioUnitario: 1000, totalLinea: 1000 }], subtotal: 1000, iva: 0, total: 1000 });
  assert.doesNotMatch(validar(f).resumenHtml, /<script>/);
});

const validada = (lineas) => ({ estado: 'aplicar', clave: '9014823375|TN-1040', factura: factura(), lineas });
const lineasValidadas = [
  { variantId: 'v-cam-m', sku: 'CAM-BAS-M-GRI', producto: 'Camiseta (Gris / M)', cantidad: 12 },
  { variantId: null, sku: null, codigo: 'CAM-POL-M-AZU', descripcion: 'Polo', cantidad: 4 },
  { variantId: 'v-jea-32', sku: 'JEA-SLM-32-AZU', producto: 'Jean (Azul / 32)', cantidad: 6 },
];

test('movimientos: uno de entrada por cada línea con producto, con la factura como motivo', () => {
  const out = runWith(flujo('Preparar movimientos'), { nodes: { 'Validar y emparejar': [validada(lineasValidadas)] } }).map((i) => i.json);
  assert.deepEqual(out.map((m) => [m.variantId, m.type, m.quantity]), [['v-cam-m', 'IN', 12], ['v-jea-32', 'IN', 6]]);
  assert.equal(out[0].reason, 'Factura TN-1040 · Textiles Nevado S.A.S.');
});

test('resultado: marca la factura como cargada y reporta lo que falló', () => {
  const nodes = { 'Validar y emparejar': [validada(lineasValidadas)] };
  nodes['Preparar movimientos'] = runWith(flujo('Preparar movimientos'), { nodes }).map((i) => i.json);
  const state = {};
  const [{ json }] = runWith(flujo('Registrar resultado'), { items: [{ id: 'm1' }, { error: { message: 'timeout' } }], nodes, state });
  assert.equal(state.facturas['9014823375|TN-1040'].lineas, 1);
  assert.match(json.mensaje, /Sumé 12 unidades en 1 variante/);
  assert.match(json.mensaje, /Fallaron 1 línea\(s\)[\s\S]*JEA-SLM-32-AZU/);
  assert.match(json.mensaje, /no se sumaron\): CAM-POL-M-AZU/);
  assert.equal(json.titulo, 'Factura cargada con errores');
});

test('resultado: si nada se sumó, la factura no queda marcada y se puede volver a cargar', () => {
  const nodes = { 'Validar y emparejar': [validada(lineasValidadas)] };
  nodes['Preparar movimientos'] = runWith(flujo('Preparar movimientos'), { nodes }).map((i) => i.json);
  const state = {};
  runWith(flujo('Registrar resultado'), { items: [{ error: 'x' }, { error: 'y' }], nodes, state });
  assert.equal(state.facturas, undefined);
});
