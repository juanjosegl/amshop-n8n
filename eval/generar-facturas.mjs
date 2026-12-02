// Genera 20 facturas de proveedores ficticios en PDF y, al lado, el JSON con los datos correctos de cada una.
// Uso: node eval/generar-facturas.mjs   → escribe eval/facturas/*.pdf y eval/facturas/esperado.json
// Sin dependencias: escribe el PDF a mano (texto con Helvetica y unas líneas), suficiente para una factura.
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('./facturas/', import.meta.url);
mkdirSync(OUT, { recursive: true });

// ---------- PDF mínimo ----------
// Anchos de Helvetica (1/1000 em) para alinear números a la derecha; el resto se aproxima.
const W = { ' ': 278, '.': 278, ',': 278, '$': 556, '-': 333, '%': 889, '(': 333, ')': 333 };
const width = (s, size) => [...s].reduce((w, c) => w + (/\d/.test(c) ? 556 : W[c] ?? 500), 0) * size / 1000;
const esc = (s) => s.replace(/[\\()]/g, (c) => '\\' + c);

function pdf(draw) {
  const ops = [];
  const page = {
    text: (x, y, s, { size = 9, bold = false, right = false } = {}) =>
      ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${(right ? x - width(s, size) : x).toFixed(1)} ${y} Td (${esc(s)}) Tj ET`),
    line: (x1, y1, x2, y2) => ops.push(`${x1} ${y1} m ${x2} ${y2} l S`),
    box: (x, y, w, h) => ops.push(`0.92 g ${x} ${y} ${w} ${h} re f 0 g`),
  };
  draw(page);
  const content = Buffer.from(ops.join('\n'), 'latin1');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  const parts = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets = [];
  let pos = parts[0].length;
  const push = (buf) => { parts.push(buf); pos += buf.length; };
  objs.forEach((o, i) => { offsets.push(pos); push(Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1')); });
  offsets.push(pos);
  push(Buffer.concat([Buffer.from(`6 0 obj\n<< /Length ${content.length} >>\nstream\n`, 'latin1'), content, Buffer.from('\nendstream\nendobj\n', 'latin1')]));
  const xref = pos;
  push(Buffer.from(`xref\n0 7\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'latin1'));
  return Buffer.concat(parts);
}

// ---------- Datos ----------
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (a) => a[Math.floor(rand() * a.length)];
const sample = (a, n) => [...a].sort(() => rand() - 0.5).slice(0, n);

// SKU del catálogo de AM Shop → descripción como la escribiría el proveedor y costo unitario.
const ropa = [
  ['CAM-BAS-S-BLA', 'Camiseta básica cuello redondo blanca S', 24000],
  ['CAM-BAS-M-GRI', 'Camiseta básica cuello redondo gris M', 24000],
  ['CAM-BAS-L-NEG', 'Camiseta básica cuello redondo negra L', 24000],
  ['CAM-OVR-S-NEG', 'Camiseta oversize algodón orgánico negra S', 36000],
  ['CAM-OVR-M-NEG', 'Camiseta oversize algodón orgánico negra M', 36000],
  ['CAM-OVR-L-BLA', 'Camiseta oversize algodón orgánico blanca L', 36000],
  ['JEA-SLM-30-AZU', 'Jean slim fit azul talla 30', 64000],
  ['JEA-SLM-32-AZU', 'Jean slim fit azul talla 32', 64000],
  ['JEA-SLM-34-NEG', 'Jean slim fit negro talla 34', 64000],
  ['PAN-CAR-M-VER', 'Pantalón cargo utilitario verde M', 72000],
  ['PAN-CAR-L-BEI', 'Pantalón cargo utilitario beige L', 72000],
  ['CHA-JEA-S-AZU', 'Chaqueta de jean clásica azul S', 81000],
  ['CHA-JEA-M-AZU', 'Chaqueta de jean clásica azul M', 81000],
  ['CHA-BOM-M-NEG', 'Chaqueta bomber ligera negra M', 97000],
  ['CHA-BOM-L-AZU', 'Chaqueta bomber ligera azul L', 97000],
];
const calzado = [
  ['TEN-RUN-40-NEG', 'Tenis running performance negro 40', 138000],
  ['TEN-RUN-41-GRI', 'Tenis running performance gris 41', 138000],
  ['TEN-URB-39-BLA', 'Tenis urbanos blancos 39', 116000],
  ['TEN-URB-40-BLA', 'Tenis urbanos blancos 40', 116000],
  ['TEN-URB-41-BLA', 'Tenis urbanos blancos 41', 116000],
];
const accesorios = [
  ['ACC-GOR-UNI-NEG', 'Gorra snapback negra, talla única', 22500],
  ['ACC-MOC-UNI-GRI', 'Mochila urbana impermeable gris', 51000],
];
// Productos que AM Shop todavía no tiene: el flujo debe pedir revisión, no inventar a qué variante sumar.
const nuevos = { ropa: ['CAM-POL-M-AZU', 'Camiseta polo piqué azul M', 39000], calzado: ['TEN-URB-42-BLA', 'Tenis urbanos blancos 42', 116000] };

const cop = (n) => '$ ' + n.toLocaleString('de-DE'); // 1.250.000
const usd = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2 }); // 1,250,000.00
const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function lineas(catalogo, n, extra) {
  const ls = sample(catalogo, n).map(([codigo, descripcion, precio]) => ({ codigo, descripcion, cantidad: pick([3, 4, 5, 6, 8, 10, 12, 15, 20, 24]), precio_unitario: precio }));
  if (extra) ls.push({ codigo: extra[0], descripcion: extra[1], cantidad: pick([6, 10, 12]), precio_unitario: extra[2] });
  return ls.map((l) => ({ ...l, total_linea: l.cantidad * l.precio_unitario }));
}

function totales(ls, conIva) {
  const subtotal = ls.reduce((s, l) => s + l.total_linea, 0);
  const iva = conIva ? Math.round(subtotal * 0.19) : 0;
  return { subtotal, iva, total: subtotal + iva };
}

// ---------- Plantillas: tres proveedores, tres formatos ----------
function plantillaNevado(f) {
  return pdf((p) => {
    p.text(40, 790, 'Textiles Nevado del Puracé S.A.S.', { size: 15, bold: true });
    p.text(40, 774, 'NIT ' + f.proveedor.nit + ' · Responsable de IVA');
    p.text(40, 762, 'Cra. 9 # 4-21, Popayán, Cauca · ventas@textilesnevado.example');
    p.text(380, 790, 'FACTURA ELECTRÓNICA DE VENTA', { size: 10, bold: true });
    p.text(555, 776, 'No. ' + f.numero, { size: 10, right: true });
    p.text(555, 762, 'Fecha de expedición: ' + f.fecha, { right: true });
    p.text(40, 732, 'Adquiriente: AM Shop S.A.S. · NIT 901.555.010-2 · Popayán', { bold: true });
    p.box(40, 694, 515, 18);
    const cols = [[44, 'Ref.'], [140, 'Descripción'], [395, 'Cant.', 1], [475, 'Vr. unitario', 1], [551, 'Vr. total', 1]];
    cols.forEach(([x, t, r]) => p.text(x, 700, t, { bold: true, right: !!r }));
    let y = 680;
    for (const l of f.lineas) {
      p.text(44, y, l.codigo); p.text(140, y, l.descripcion);
      p.text(395, y, String(l.cantidad), { right: true }); p.text(475, y, cop(l.precio_unitario), { right: true }); p.text(551, y, cop(l.total_linea), { right: true });
      y -= 16;
    }
    p.line(40, y + 6, 555, y + 6);
    p.text(475, y - 10, 'Subtotal', { right: true }); p.text(551, y - 10, cop(f.subtotal), { right: true });
    p.text(475, y - 24, 'IVA 19%', { right: true }); p.text(551, y - 24, cop(f.iva), { right: true });
    p.text(475, y - 40, 'Total a pagar', { bold: true, right: true }); p.text(551, y - 40, cop(f.total), { bold: true, right: true });
    p.text(40, 90, 'Forma de pago: crédito 30 días · CUFE ' + f.cufe, { size: 7 });
    p.text(40, 78, 'Documento de prueba con datos ficticios, generado para el portafolio de AM Shop.', { size: 7 });
  });
}

function plantillaAndino(f) {
  const [y4, m, d] = f.fecha.split('-');
  const vence = `${d}/${String(Number(m) % 12 + 1).padStart(2, '0')}/${Number(m) === 12 ? Number(y4) + 1 : y4}`;
  return pdf((p) => {
    p.text(297 - width('CALZADO ANDINO DEL SUR LTDA', 16) / 2, 795, 'CALZADO ANDINO DEL SUR LTDA', { size: 16, bold: true });
    p.text(297 - width('Nit: ' + f.proveedor.nit, 9) / 2, 780, 'Nit: ' + f.proveedor.nit);
    p.text(40, 750, 'Factura de venta N° ' + f.numero, { size: 11, bold: true });
    p.text(40, 735, `Fecha: ${d}/${m}/${y4}`);
    p.text(160, 735, 'Vence: ' + vence);
    p.text(320, 750, 'Cliente: AM SHOP S.A.S.');
    p.text(320, 735, 'Nit cliente: 901555010-2');
    p.line(40, 718, 555, 718);
    [[44, 'Código'], [150, 'Producto'], [380, 'Unidades', 1], [465, 'Precio', 1], [551, 'Importe', 1]].forEach(([x, t, r]) => p.text(x, 705, t, { bold: true, right: !!r }));
    p.line(40, 698, 555, 698);
    let y = 684;
    for (const l of f.lineas) {
      p.text(44, y, l.codigo); p.text(150, y, l.descripcion);
      p.text(380, y, String(l.cantidad), { right: true }); p.text(465, y, usd(l.precio_unitario), { right: true }); p.text(551, y, usd(l.total_linea), { right: true });
      y -= 16;
    }
    p.line(40, y + 6, 555, y + 6);
    p.text(465, y - 10, 'Subtotal', { right: true }); p.text(551, y - 10, usd(f.subtotal_impreso ?? f.subtotal), { right: true });
    p.text(465, y - 24, 'IVA (19%)', { right: true }); p.text(551, y - 24, usd(f.iva), { right: true });
    p.text(465, y - 40, 'TOTAL', { bold: true, right: true }); p.text(551, y - 40, usd(f.total), { bold: true, right: true });
    p.text(40, 90, 'Valores en pesos colombianos (COP). Documento de prueba con datos ficticios.', { size: 7 });
  });
}

function plantillaPacifico(f) {
  const [y4, m, d] = f.fecha.split('-');
  return pdf((p) => {
    p.text(40, 790, 'Accesorios Pacífico', { size: 15, bold: true });
    p.text(40, 774, 'Marcela Ortiz Valencia · NIT ' + f.proveedor.nit + ' · No responsable de IVA');
    p.text(40, 750, `Factura de venta No. ${f.numero}`, { size: 11, bold: true });
    p.text(40, 735, `Popayán, ${Number(d)} de ${meses[Number(m) - 1]} de ${y4}`);
    p.text(40, 715, 'Señores AM Shop S.A.S., les facturamos lo siguiente:');
    let y = 690;
    for (const l of f.lineas) {
      p.text(52, y, `${l.cantidad} und. ${l.descripcion} (${cop(l.precio_unitario)} c/u)`);
      p.text(551, y, cop(l.total_linea), { right: true });
      y -= 18;
    }
    p.line(40, y + 8, 555, y + 8);
    p.text(470, y - 10, 'Total', { bold: true, right: true }); p.text(551, y - 10, cop(f.total), { bold: true, right: true });
    p.text(40, y - 40, 'Consignar en cuenta de ahorros. Gracias por su compra.');
    p.text(40, 78, 'Documento de prueba con datos ficticios, generado para el portafolio de AM Shop.', { size: 7 });
  });
}

// ---------- Las 20 facturas ----------
const hex = () => Array.from({ length: 24 }, () => Math.floor(rand() * 16).toString(16)).join('');
const fecha = (dia) => `2026-11-${String(dia).padStart(2, '0')}`;
const facturas = [];

for (let i = 0; i < 8; i++) {
  const ls = lineas(ropa, 2 + (i % 4), i === 3 ? nuevos.ropa : null);
  facturas.push({ archivo: `nevado-${i + 1}.pdf`, plantilla: plantillaNevado, proveedor: { nombre: 'Textiles Nevado del Puracé S.A.S.', nit: '901.482.337-5' }, numero: `TN-${1040 + i * 7}`, fecha: fecha(3 + i * 3), lineas: ls, ...totales(ls, true), cufe: hex(),
    esperado: i === 3 ? 'revisar' : 'aplicar', motivo: i === 3 ? 'trae un producto que no existe en el catálogo' : '' });
}
for (let i = 0; i < 7; i++) {
  const ls = lineas(calzado, 1 + (i % 3), i === 5 ? nuevos.calzado : null);
  const f = { archivo: `andino-${i + 1}.pdf`, plantilla: plantillaAndino, proveedor: { nombre: 'Calzado Andino del Sur Ltda.', nit: '900318045-1' }, numero: `CA-${String(311 + i * 4).padStart(5, '0')}`, fecha: fecha(2 + i * 4), lineas: ls, ...totales(ls, true),
    esperado: i === 5 || i === 2 ? 'revisar' : 'aplicar', motivo: i === 5 ? 'trae una talla que no existe en el catálogo' : i === 2 ? 'el subtotal impreso no cuadra con las líneas' : '' };
  if (i === 2) f.subtotal_impreso = f.subtotal + 100000; // error del proveedor: el flujo no debe aplicarla sin que alguien la mire
  facturas.push(f);
}
for (let i = 0; i < 5; i++) {
  const ls = lineas(accesorios, 1 + (i % 2));
  facturas.push({ archivo: `pacifico-${i + 1}.pdf`, plantilla: plantillaPacifico, proveedor: { nombre: 'Accesorios Pacífico', nit: '1.061.774.220-3' }, numero: `AP-${String(87 + i * 3).padStart(4, '0')}`, fecha: fecha(5 + i * 5), lineas: ls, ...totales(ls, false),
    esperado: 'revisar', motivo: 'las líneas no traen código; el flujo propone el producto y una persona confirma' });
}

const esperado = facturas.map(({ plantilla, cufe, subtotal_impreso, ...f }) => {
  writeFileSync(new URL(f.archivo, OUT), plantilla({ ...f, cufe, subtotal_impreso }));
  // Lo que la IA debe leer: lo que dice el papel, incluido un subtotal mal sumado por el proveedor.
  // `sku` es la variante real de AM Shop, para medir también si el flujo propone el producto correcto.
  return { ...f, lineas: f.lineas.map((l) => ({ ...l, codigo: f.archivo.startsWith('pacifico') ? '' : l.codigo, sku: l.codigo })), subtotal: subtotal_impreso ?? f.subtotal };
});
writeFileSync(new URL('esperado.json', OUT), JSON.stringify(esperado, null, 2) + '\n');
console.log(`${esperado.length} facturas en eval/facturas/`);
