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
