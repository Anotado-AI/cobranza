// Mientras la persona no dé permiso, las órdenes solo imprimen cifras, fechas, folios, estados y claves, tampoco cuando algo falla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { armaEjemplo, hoyDelEjemplo } from '../herramientas/ejemplo.mjs';
import { PAQUETE } from '../herramientas/guarda.mjs';
import { RESERVADO, reserva } from '../motor/reserva.js';
import { captura } from '../motor/bitacora.js';

const enEjemplo = async (haz) => { const d = mkdtempSync(join(tmpdir(), 'cobranza-nombres-')); try { const c = await armaEjemplo(d); await haz({ c, d, corre: (...a) => { const r = spawnSync(process.execPath, [join(PAQUETE, 'herramientas/ordenes.mjs'), ...a, '--carpeta', d, '--hoy', hoyDelEjemplo()], { encoding: 'utf8' }); return { ...r, todo: r.stdout + r.stderr }; } }); } finally { rmSync(d, { recursive: true, force: true }); } };
const secretos = (d) => { const l = new Set(); for (const c of d.clientes) for (const x of [c.nombre, c.contacto, c.telefono, c.correo, c.vendedor]) if (x) l.add(x); return [...l]; }, sinNada = (todo, l, que) => { for (const x of l) assert.ok(!todo.toLowerCase().includes(x.toLowerCase()), `«${que}» enseñó «${x}»`); };

test('Ninguna orden enseña a los clientes sin permiso, y con permiso sí', () => enEjemplo(async ({ c, d, corre }) => {
  const l = secretos(c.lee()), E = join(PAQUETE, 'ejemplo'); assert.ok(l.length > 40);
  writeFileSync(join(d, 'raro.csv'), `Cliente,Factura,Vencimiento,Saldo\n${c.lee().clientes[3].nombre},Z1,mañana,mil\nCliente Que No Existe,Z2,12/03/2027,500\n`);
  for (const a of [['estado'], ['hoy'], ['pronostico'], ['tesoreria'], ['promesas'], ['resumen'], ['mensaje', '9'], ['revisa', 'saldos', join(E, 'saldos_15_marzo.csv')], ['revisa', 'clientes', join(E, 'clientes.csv')], ['revisa', 'pagadas', join(E, 'facturas_pagadas.csv')], ['revisa', 'saldos', join(d, 'raro.csv')], ['anota', 'Cliente 20', '{"resultado":"no_contesto"}'], ['quita', '5'], ['anota', 'Muebles', '{"resultado":"no_contesto"}'], ['anota', '9', '{"resultado":"prometio","monto":99999999,"para":"2027-03-19"}'], ['revision', 'todas', 'pagada'], ['carga', 'clientes', join(E, 'clientes.csv')], ['carga', 'pagadas', join(E, 'facturas_pagadas.csv')], ['deshaz']]) { const r = corre(...a); assert.ok(r.todo.trim(), a.join(' ')); assert.doesNotMatch(r.todo, /at file:|node:internal/, a.join(' ')); sinNada(r.todo, [...l, 'Cliente Que No Existe'], a.join(' ')); }
  assert.match(corre('hoy').stdout, /1\. Cliente \d+, \$/); assert.match(readFileSync(join(d, 'datos/quien_es_quien.csv'), 'utf8'), /Cliente 9,Remodelaciones Casa Lista,/);
  const M = join(d, 'datos', 'mensajes'), uno = readdirSync(M)[0], suyo = `${readFileSync(join(M, uno), 'utf8')}Saludos de Marta\n`; assert.match(uno, /^cliente_9_\d{4}-\d\d-\d\d\.txt$/); assert.match(suyo, /\$10,000|\$27,330/);
  corre('mensaje', '9'); const habia = readdirSync(M); writeFileSync(join(M, uno), suyo); corre('mensaje', '9'); corre('mensaje', '9'); assert.equal(readFileSync(join(M, uno), 'utf8'), suyo, 'el mensaje que corrigió la persona se queda como está'); assert.ok(readdirSync(M).length <= habia.length + 1);
  corre('ajusta', '--nombres', 'si'); assert.match(corre('hoy').stdout, /Remodelaciones Casa Lista/); corre('ajusta', '--nombres', 'no'); sinNada(corre('hoy').todo, l, 'hoy, otra vez sin permiso');
}));
test('Sin permiso solo salen cifras, fechas, folios y claves: lo demás está reservado', () => {
  const v = reserva({ clientes: [{ nombre: '3K' }, { nombre: 'Uno', contacto: 'Luna 22' }] }), todos = (de, l) => l.map((x) => v[de](x));
  assert.deepEqual(todos('celda', ['1,234.50', '$1,234,567.89', '(500)', '26/12/26', '12-dic-2026', '31/02/2027', '2026-12-26 10:30']), ['1,234.50', '$1,234,567.89', '(500)', '26/12/26', '12-dic-2026', '31/02/2027', '2026-12-26 10:30']);
  for (const x of ['mañana', 'Tiendas Lirio', '55 1234 5678', '5512345678', '33 1234-5678', 'ana@correo.com', '李明']) assert.equal(v.celda(x), RESERVADO, x);
  for (const x of ['A1', 'FACT-2031', 'Factura 103', '1000234567', 'NC-44/2', 'a1b2c3d4-1234-4321-abcd-0123456789ab']) assert.equal(v.folio(x), x); for (const x of ['Tiendas', 'Lirio 3', '3K', 'Luna 22', '李 5']) assert.equal(v.folio(x), RESERVADO, x);
  assert.deepEqual([v.columna('Saldo', 1, true), v.columna('Saldo 李明', 1, true), v.columna('Tiendas Lirio', 4, false), v.moneda('USD'), v.moneda('LIRIO')], ['Saldo', 'columna 2', 'columna 5', 'USD', 'otra moneda']);
});
test('Las cuentas salen iguales con y sin permiso: solo cambia el nombre por su clave', () => enEjemplo(({ c, corre }) => {
  const d = c.lee(), son = d.clientes.map((x, i) => [x.nombre, `Cliente ${i + 1}`]).sort((a, b) => b[0].length - a[0].length), pone = (t) => son.reduce((s, [n, k]) => s.replaceAll(n, k), t).replaceAll(` de ${d.empresa.nombre}`, '').replaceAll(`, ${d.empresa.nombre}`, '').replaceAll(`${d.empresa.nombre}. `, '').replace('sí se imprimen, porque la persona dio permiso', 'no se imprimen');
  for (const o of ['estado', 'hoy', 'pronostico', 'tesoreria', 'promesas', 'resumen']) { c.permite({ nombres: false }); const no = corre(o).todo; c.permite({ nombres: true }); assert.equal(no, pone(corre(o).todo), o); }
}));
test('Un cliente que se llama como una palabra de la app no cambia las frases', () => {
  const d = mkdtempSync(join(tmpdir(), 'cobranza-palabras-')), corre = (...a) => { const r = spawnSync(process.execPath, [join(PAQUETE, 'herramientas/ordenes.mjs'), ...a, '--carpeta', d, '--hoy', '2027-03-09'], { encoding: 'utf8' }); return r.stdout + r.stderr; };
  try {
    writeFileSync(join(d, 's.csv'), `Cliente,Factura,Vencimiento,Saldo\n${['Hoy', 'Saldo', 'Por', 'Cliente', 'La', 'Nadie', 'Martes'].map((x, i) => `${x},A${i},10/01/2027,${9000 - i}`).join('\n')}\n`); corre('empieza', 'Mi Empresa'); corre('carga', 'saldos', join(d, 's.csv'), '--corte', '2027-03-08');
    assert.match(corre('hoy'), /^Martes 9 de marzo\nHoy toca buscar a siete clientes por \$62,979\.[\s\S]*\n1\. Cliente 1, \$9,000\. 58 días de vencido\. Nadie lo ha buscado\.\n2\. Cliente 2, /); assert.match(corre('estado'), /^Hoy es martes 9 de marzo\.\nSaldos al cierre del lunes 8 de marzo\. Te deben \$62,979\. Tu archivo no trae un total general para comprobarlo\./);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('Deshacer no regresa el permiso de ver nombres', () => enEjemplo(({ c, corre }) => {
  const l = secretos(c.lee()), v = c.lee().version; corre('ajusta', '--por_dia', '7'); assert.match(corre('ajusta', '--nombres', 'si').todo, /ya se imprimen/); corre('anota', 'Cliente 20', '{"resultado":"no_contesto"}'); assert.match(corre('ajusta', '--nombres', 'no').todo, /ya no se imprimen/);
  assert.equal(c.lee().version, v + 2, 'dar o quitar el permiso no es un cambio en los datos'); for (let i = 0; i < 4; i += 1) { sinNada(corre('deshaz').todo, l, `deshaz ${i + 1}`); assert.equal(c.permisos().nombres, false); sinNada(corre('hoy').todo, l, 'hoy'); }
  c.cambia((d) => ({ ...d, ajustes: { ...d.ajustes, la_ia_ve_nombres: true } })); sinNada(corre('hoy').todo, l, 'un permiso escrito en los datos no cuenta'); writeFileSync(join(c.base, 'datos', 'cobranza_permisos.json'), '{"nombres":"si"}'); sinNada(corre('hoy').todo, l, 'un permiso mal escrito no cuenta');
}));
test('A un cliente se le puede decir por su número en el sistema, y marcar que lo lleva un abogado', () => enEjemplo(async ({ c, corre }) => {
  const id = c.lee().clientes[8].id, numero = '00451', de = () => c.lee().clientes.find((x) => x.id === id); c.cambia((datos) => ({ ok: true, datos: { ...datos, clientes: datos.clientes.map((x) => (x.id === id ? { ...x, numero } : x)) } }));
  const otro = corre('abogado', '9'); assert.match(otro.todo, /Ningún cliente tiene el número 9 en su sistema.*«Cliente 9»/); assert.ok(!de().con_abogado, 'el número 9 no es la clave «Cliente 9»');
  assert.match(corre('hoy').stdout, /Cliente 9, /); const r = corre('abogado', '451'); assert.match(r.stdout, /Cliente 9 lo lleva un abogado/); sinNada(r.todo, secretos(c.lee()), 'abogado');
  assert.equal(de().con_abogado, true); assert.doesNotMatch(corre('hoy').stdout, /Cliente 9, /); assert.match(corre('mensaje', 'Cliente 9').stdout, /Lo lleva el abogado/); assert.match(corre('deshaz').stdout, /Ahora hay \d+ facturas abiertas/); assert.ok(!de().con_abogado); corre('abogado', 'Cliente 9'); corre('abogado', 'Cliente 9', 'no'); assert.equal(de().con_abogado, false); assert.match(corre('hoy').stdout, /Cliente 9, /);
}));
test('Lo que se anota desde la terminal dice monto, día y factura, y no acepta la factura de otro cliente', () => enEjemplo(async ({ c, corre }) => {
  const d = c.lee(), viva = d.facturas.filter((f) => f.saldo > 1000 && f.estado !== 'pagada' && f.folio), f = viva.find((y) => !d.promesas.some((p) => p.facturas.includes(y.id)) && !d.aclaraciones.some((a) => a.factura === y.id)), otra = viva.find((y) => y.cliente !== f.cliente), clave = `Cliente ${d.clientes.findIndex((y) => y.id === f.cliente) + 1}`, para = '2027-03-19', ayer = '2027-03-12';
  const no = corre('anota', clave, JSON.stringify({ resultado: 'prometio', monto: 900, para, facturas: [otra.folio] })); assert.match(no.todo, /no es de este cliente/); assert.equal(c.lee().promesas.length, d.promesas.length);
  const si = corre('anota', clave, JSON.stringify({ resultado: 'prometio', monto: 900, para, fecha: ayer, facturas: [f.folio.toLowerCase()] })); assert.match(si.stdout, new RegExp(`\\$900 para el viernes 19 de marzo, de la factura ${f.folio}`)); sinNada(si.todo, secretos(d), 'anota');
  const p = c.lee().promesas.at(-1), g = c.lee().gestiones.at(-1); assert.deepEqual([p.hecha, g.fecha, p.facturas], [ayer, ayer, [f.id]]); assert.match(corre('anota', clave, JSON.stringify({ resultado: 'otro', nota: 'x', fecha: '2027-04-01' })).todo, /No puede ser después de hoy/);
}));
test('Un nombre de dos letras tampoco sale, y con puros saldos no hay costumbre de nadie', () => {
  const d = mkdtempSync(join(tmpdir(), 'cobranza-cortos-')), corre = (...a) => { const r = spawnSync(process.execPath, [join(PAQUETE, 'herramientas/ordenes.mjs'), ...a, '--carpeta', d, '--hoy', '2027-03-09'], { encoding: 'utf8' }); return r.stdout + r.stderr; };
  try {
    writeFileSync(join(d, 'c.csv'), 'Cliente,Plazo,Teléfono\n3K,30,5512345678\nHQ,30,5512345679\n'); writeFileSync(join(d, 's.csv'), 'Cliente,Factura,Fecha,Vencimiento,Importe,Saldo\n3K,A1,01/12/2026,28/01/2027,9000,9000\nHQ,A2,01/12/2026,10/01/2027,8000,8000\nLZ,A3,01/12/2026,05/01/2027,7000,7000\n'); writeFileSync(join(d, 'raro.csv'), 'Cliente,Factura,Fecha,Vencimiento,Importe,Saldo\n3K,A1,01/12/2026,Lupita Salas lo ve,9000,9000\nHQ,A2,01/12/2026,10/01/2027,8000,8000\n');
    corre('empieza', 'Mi Empresa');
    assert.match(corre('hoy'), /Todavía no hay facturas/);
    for (const a of [['carga', 'clientes', join(d, 'c.csv')], ['revisa', 'saldos', join(d, 's.csv')], ['carga', 'saldos', join(d, 's.csv'), '--corte', '2027-03-08'], ['hoy'], ['resumen'], ['estado'], ['anota', '1', '{"resultado":"no_contesto"}'], ['pronostico'], ['tesoreria'], ['revisa', 'saldos', join(d, 'raro.csv')]]) { const s = corre(...a); assert.ok(s.trim(), a.join(' ')); assert.doesNotMatch(s, /\b(3K|HQ|LZ)\b|Lupita/, a.join(' ')); }
    assert.match(corre('revisa', 'saldos', join(d, 'raro.csv')), /no entendí la fecha «texto reservado»/); const llega = corre('pronostico'); assert.equal(corre('caja'), llega, 'con su nombre de antes también contesta'); assert.match(llega, /por vencimiento \$/); assert.doesNotMatch(llega + corre('tesoreria'), /costumbre|acostumbran/, 'con puros saldos no hay costumbre de nadie');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('La actualización conserva los datos de Caja al consultar, anotar, recargar saldos y deshacer', () => enEjemplo(({ c, corre }) => {
  const anteriores = {
    compromisos: [{ concepto: 'Nómina', fecha: '2027-03-19', monto: 87654 }],
    otros_pagos: [{ concepto: 'Proveedor', fecha: '2027-03-18', monto: 4321 }],
    otros_ingresos: { concepto: 'Mostrador', por_semana: 5432 },
  };
  const consulta = (...a) => { const r = corre(...a); assert.equal(r.status, 0, r.todo); return r.stdout; };
  const pantallas = () => ['estado', 'hoy', 'pronostico', 'pronostico', 'resumen'].map((k) => consulta(k));
  const datos = c.lee(), antes = pantallas();
  const pagos = { fecha: '2027-03-08', renglones: 2 }, columnas = { mapa: { monto: 'Importe' }, hoja: null };
  const viejo = { ...datos, ...anteriores, cargas: { ...datos.cargas, pagos }, como_se_leen: { ...datos.como_se_leen, pagos: columnas } };
  writeFileSync(c.archivo, JSON.stringify(viejo));
  const iguales = () => {
    const d = c.lee();
    for (const [k, v] of Object.entries(anteriores)) assert.deepEqual(d[k], v);
    assert.deepEqual([d.cargas.pagos, d.como_se_leen.pagos], [pagos, columnas]);
  };
  assert.deepEqual(pantallas(), antes);
  assert.equal(consulta('caja'), antes[2]);
  assert.match(consulta('ajusta', '--mostrador', '800'), /siguen guardados/);
  assert.equal(readFileSync(c.archivo, 'utf8'), JSON.stringify(viejo));
  consulta('anota', 'Cliente 20', '{"resultado":"no_contesto"}'); iguales();
  consulta('carga', 'saldos', join(PAQUETE, 'ejemplo', 'saldos_15_marzo.csv'), '--corte', '2027-03-15'); iguales();
  consulta('deshaz'); iguales();
  consulta('deshaz');
  assert.deepEqual({ ...c.lee(), version: datos.version }, viejo);
}));

/** Un Excel con las hojas que se le digan: { nombre: [[celda, …], …] }. Sin comprimir, que también es un .xlsx. */
function excel(hojas) {
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), n = Object.keys(hojas), de = [['xl/workbook.xml', `<workbook><sheets>${n.map((x, i) => `<sheet name="${esc(x)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>`], ['xl/_rels/workbook.xml.rels', `<Relationships>${n.map((x, i) => `<Relationship Id="r${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`],
    ...Object.values(hojas).map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet><sheetData>${f.map((r) => `<row>${r.map((x) => `<c t="inlineStr"><is><t>${esc(x)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`])];
  const partes = [], centro = []; let en = 0;
  for (const [ruta, t] of de) {
    const a = Buffer.from(ruta), b = Buffer.from(t), h = Buffer.alloc(30), k = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(a.length, 26);
    k.writeUInt32LE(0x02014b50, 0); k.writeUInt32LE(b.length, 20); k.writeUInt32LE(b.length, 24); k.writeUInt16LE(a.length, 28); k.writeUInt32LE(en, 42); partes.push(h, a, b); centro.push(k, a); en += 30 + a.length + b.length;
  }
  const c = Buffer.concat(centro), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(de.length, 8); f.writeUInt16LE(de.length, 10); f.writeUInt32LE(c.length, 12); f.writeUInt32LE(en, 16); return Buffer.concat([...partes, c, f]);
}
test('Tampoco enseña lo que se escribió a mano en la app, la sucursal ni el nombre de una hoja de Excel', () => enEjemplo(async ({ c, d, corre }) => {
  const NO = 'Tiendas Lirio Azul', datos = c.lee(), abierta = datos.facturas.filter((f) => f.estado !== 'pagada' && f.saldo > 0), encabezado = ['Cliente', 'Factura', 'Vencimiento', 'Saldo', 'Sucursal'], limpia = (r, que) => { assert.ok(r.todo.trim(), que); assert.doesNotMatch(r.todo, /Lirio/i, que); return r.todo; };
  c.cambia((x) => { const quien = x.aclaraciones.find((a) => !a.cerrada)?.cliente ?? abierta[0].cliente, r = captura(x, hoyDelEjemplo(), { cliente: abierta.find((f) => f.cliente !== quien).cliente, fecha: '2027-03-12', resultado: 'pidio_aclaracion', motivo: `La tarima se la entregaron a ${NO}`, nota: `Preguntar en ${NO}` }); assert.ok(r.ok, r.texto);
    return { ...r, datos: { ...r.datos, clientes: r.datos.clientes.map((y, i) => ({ ...y, sucursal: i % 2 ? NO : 'Centro' })), gestiones: r.datos.gestiones.map((y) => ({ ...y, nota: `Lo vio ${NO}` })) } }; });
  assert.match(limpia(corre('hoy'), 'hoy'), /Lo que reclama se ve en la app/); for (const a of [['estado'], ['pronostico'], ['tesoreria'], ['promesas'], ['resumen']]) limpia(corre(...a), a[0]);
  for (let i = 1; i <= 25; i += 1) limpia(corre('mensaje', `Cliente ${i}`), `mensaje ${i}`);
  const fila = (f) => [datos.clientes.find((y) => y.id === f.cliente).nombre, f.folio, f.vence, String(f.saldo), NO], l = abierta.map(fila), solo = c.lee().clientes.filter((y) => y.sucursal === 'Centro').map((y) => y.nombre), libro = join(d, 'libro.xlsx');
  writeFileSync(libro, excel({ Portada: [['Reporte']], [NO]: [encabezado, ...l], Chica: [encabezado, l[0]] }));
  const r = limpia(corre('revisa', 'saldos', libro), 'revisa'); assert.match(r, /El Excel trae 3 hojas y se leyó la número 2\./); assert.match(r, /"sucursal":"texto reservado"/);
  assert.match(limpia(corre('revisa', 'saldos', libro, '--hoja', 'Mayo'), 'otra hoja'), /No hay una hoja con ese nombre\. La puedes pedir por su número, del 1 al 3\./); assert.match(limpia(corre('revisa', 'saldos', libro, '--hoja', '9'), 'hoja 9'), /del 1 al 3/); assert.match(limpia(corre('revisa', 'saldos', libro, '--hoja', '3'), 'hoja 3'), /Renglones: 1\b/);
  writeFileSync(libro, excel({ Portada: [['Reporte']], [NO]: [encabezado, ...l.filter((y) => solo.includes(y[0]))] })); limpia(corre('carga', 'saldos', libro, '--hoja', '2', '--corte', '2027-03-15'), 'carga'); assert.equal(c.lee().como_se_leen.saldos.hoja, NO, 'se recuerda por su nombre');
  assert.match(limpia(corre('deshaz'), 'deshaz'), /deshice lo último: la carga de los saldos/); assert.match(limpia(corre('deshaz'), 'deshaz otra vez'), /deshice lo último: 1 gestión y 1 aclaración/);
  const otro = join(d, 'otro.xlsx'); writeFileSync(otro, excel({ Hoja1: [['Cliente', 'Factura', 'Vencimiento', 'Saldo'], ...l.slice(0, 3).map((y) => y.slice(0, 4)), ['Total Lirio Azul', '', '', '5000'], ...l.slice(3).map((y) => y.slice(0, 4))] })); assert.match(limpia(corre('revisa', 'saldos', otro), 'duda'), /El renglón 5 puede ser un total\. Lo incluí, con \$5,000/);
  corre('ajusta', '--nombres', 'si'); assert.match(corre('revisa', 'saldos', libro).todo, /se leyó «Tiendas Lirio Azul», la número 2|Tiendas Lirio Azul/);
}));
test('Un título de columna que la app no conoce no sale, y se puede señalar por su lugar', () => {
  const d = mkdtempSync(join(tmpdir(), 'cobranza-titulos-')), f = join(d, 's.csv'), corre = (...a) => { const r = spawnSync(process.execPath, [join(PAQUETE, 'herramientas/ordenes.mjs'), ...a, '--carpeta', d, '--hoy', '2027-03-09'], { encoding: 'utf8' }); assert.doesNotMatch(r.stdout + r.stderr, /Lirio|Niebla/i, a.join(' ')); return r.stdout + r.stderr; };
  try {
    corre('empieza', 'Mi Empresa');
    writeFileSync(f, 'Folio,Cliente,Fecha,Saldo,Tiendas Lirio Azul\n101,Norte,2027-02-01,100,50\n102,Sur,2027-02-01,200,0\n'); assert.match(corre('revisa', 'saldos', f), /No se usaron: «columna 5 \(cifras\)»/);
    writeFileSync(f, 'Folio,Fecha,Saldo,Tiendas Lirio Azul,Taller de la Niebla\n101,2027-02-01,100,100,0\n102,2027-02-01,200,0,200\n'); assert.match(corre('revisa', 'saldos', f), /Columnas del archivo: Folio \| Fecha \| Saldo \| columna 4 \(cifras\) \| columna 5 \(cifras\)/);
    writeFileSync(f, 'Taller de la Niebla,Cuándo toca,Tiendas Lirio Azul,Folio,Moneda\nNorte,2027-02-01,100,A1,MXN\nSur,2027-02-15,mil Lirio,A2,MXN\nEste,2027-02-15,200,Lirio 7,MXN\n'); assert.match(corre('revisa', 'saldos', f), /Falta saber qué columna trae el saldo[\s\S]*columna 1 \(texto\) \| columna 2 \(fechas\) \| columna 3 \(cifras\) \| Folio \| Moneda/);
    const mapa = 'cliente=columna 1,vence=columna 2 (fechas),saldo=columna 3'; assert.match(corre('carga', 'saldos', f, '--corte', '2027-03-08', '--mapa', mapa), /saldo = «columna 3»[\s\S]*No entendí el monto «texto reservado»[\s\S]*Te deben \$300\. Tu archivo no trae un total general/);
    assert.deepEqual(JSON.parse(readFileSync(join(d, 'datos/cobranza.json'), 'utf8')).como_se_leen.saldos.mapa, { cliente: 'Taller de la Niebla', vence: 'Cuándo toca', saldo: 'Tiendas Lirio Azul' }, 'se recuerda por su título, aunque cambie de lugar'); assert.match(corre('revisa', 'saldos', f), /suman \$300/);
    writeFileSync(f, 'Cliente,Folio,Vence,Saldo,Moneda\nNorte,A1,2027-02-01,100,Tiendas Lirio\nSur,A2,2027-02-01,200,MXN\n'); assert.match(corre('revisa', 'saldos', f), /1 renglón viene en otra moneda y no se sumaron/); assert.match(corre('revisa', 'saldos', f, '--mapa', 'saldo=Lo vivo'), /No hay una columna con ese título/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('Sin permiso las cifras son las mismas: con folios que parecen fecha, montos empatados y fechas con hora', () => {
  const dos = [0, 1].map(() => mkdtempSync(join(tmpdir(), 'cobranza-iguales-'))), corre = (d, ...a) => { const r = spawnSync(process.execPath, [join(PAQUETE, 'herramientas/ordenes.mjs'), ...a, '--carpeta', d, '--hoy', '2027-03-09'], { encoding: 'utf8' }); return r.stdout + r.stderr; }, claves = (d, t) => JSON.parse(readFileSync(join(d, 'datos/cobranza.json'), 'utf8')).clientes.reduce((s, c, i) => s.replaceAll(c.nombre, `Cliente ${i + 1}`), t);
  const saldos = ['Cliente,Factura,Fecha,Vencimiento,Saldo,Sucursal', 'Rosales,2027-01-20,2027-01-13,2027-02-12,9000,Torreon', 'Lozano,A2,2026-11-20,2027-01-20,7000,Torreón', 'Lozano,2027-03-08,2027-02-20,2027-03-22,1000,Torreón', 'Lozano,A5,2027-03-09,2027-04-08,60,Torreón', ...['Zeta', 'Yunque', 'Xoco', 'Wagon', 'Vela', 'Uva', 'Tango'].map((n, i) => `${n},B${i},2026-12-01,2026-12-31,5000,Centro`)];
  try {
    for (const d of dos) { writeFileSync(join(d, 'a.csv'), saldos.join('\n')); writeFileSync(join(d, 'b.csv'), saldos.filter((x) => !/,A5,/.test(x)).join('\n')); corre(d, 'empieza', 'Mi Empresa'); for (const x of ['a', 'b']) assert.match(corre(d, 'carga', 'saldos', join(d, `${x}.csv`), '--corte', '2027-03-08T00:00:00'), /Renglones: 1/); } corre(dos[1], 'ajusta', '--nombres', 'si');
    const igual = (...a) => { const [no, si] = dos.map((d) => corre(d, ...a)); assert.doesNotMatch(no, /Falló|falló|Rosales|Lozano|Zeta/); assert.equal(no.replace(/^Hoy es/, 'Mi Empresa. Hoy es').replace(/Los nombres de los clientes .*/, ''), claves(dos[1], si).replace(/Los nombres de los clientes .*/, '').replace(/( de|,) Mi Empresa/, '').replaceAll('Torreón', 'Sucursal 1').replaceAll('Centro', 'Sucursal 2'), a.join(' ')); return no; };
    const clave = (n) => `Cliente ${JSON.parse(readFileSync(join(dos[0], 'datos/cobranza.json'), 'utf8')).clientes.findIndex((c) => c.nombre === n) + 1}`; assert.match(igual('hoy'), new RegExp(`${clave('Lozano')}, \\$7,000\\. 48 días de vencido`)); assert.match(igual('estado'), /es posterior al archivo/);
    for (const a of [['anota', clave('Rosales'), '{"resultado":"prometio","monto":4000,"para":"2027-03-12T00:00:00"}'], ['anota', clave('Lozano'), '{"resultado":"no_contesto","volver":"2027-03-10 ","fecha":"2027-03-09T10:00:00"}']]) assert.match(igual(...a), /Anotado/); assert.match(igual('promesas'), /una promesa por \$4,000/); for (const q of ['hoy', 'resumen', 'pronostico', 'tesoreria', 'estado']) igual(q);
    const g = JSON.parse(readFileSync(join(dos[0], 'datos/cobranza.json'), 'utf8')); assert.deepEqual([g.corte, g.promesas[0].para, g.gestiones[1].fecha, g.gestiones[1].volver], ['2027-03-08', '2027-03-12', '2027-03-09', '2027-03-10'], 'se guarda el día, sin la hora');
  } finally { for (const d of dos) rmSync(d, { recursive: true, force: true }); }
});
test('Una factura sin folio, o de otro cliente, no enseña de quién es', () => {
  const d = mkdtempSync(join(tmpdir(), 'cobranza-sinfolio-')), corre = (...a) => { const r = spawnSync(process.execPath, [join(PAQUETE, 'herramientas/ordenes.mjs'), ...a, '--carpeta', d, '--hoy', '2027-03-09'], { encoding: 'utf8' }); assert.doesNotMatch(r.stdout + r.stderr, /rosales|lozano|falló/i, a.join(' ')); return r.stdout + r.stderr; }, reclama = (...facturas) => corre('anota', 'Cliente 1', JSON.stringify({ resultado: 'pidio_aclaracion', motivo: 'Llegó dañado o equivocado', facturas }));
  try {
    corre('empieza', 'Mi Empresa'); writeFileSync(join(d, 'a.csv'), 'Cliente,Fecha,Vencimiento,Saldo\nTiendas Rosales,13/01/2027,12/02/2027,9000\nCasa Lozano,15/01/2027,16/02/2027,3000\n'); corre('carga', 'saldos', join(d, 'a.csv'), '--corte', '2027-03-08');
    for (const x of ['', null]) assert.match(reclama(x), /Las facturas se escogen por su folio/); assert.match(reclama('Rosales Enero'), /^Esa factura no es de este cliente o ya no tiene saldo\./); assert.match(reclama('A-99'), /^La factura A-99 no es de este cliente/);
    const x = JSON.parse(readFileSync(join(d, 'datos/cobranza.json'), 'utf8')), r = captura(x, '2027-03-09', { cliente: x.clientes[0].id, resultado: 'pidio_aclaracion', motivo: 'Precio', facturas: [x.facturas[1].id] }); assert.equal(r.ok, false); assert.doesNotMatch(r.texto, /lozano/i); assert.match(corre('anota', 'Cliente 1', '{"resultado":"pidio_aclaracion","motivo":"Llegó dañado o equivocado"}'), /La factura sin folio/);
    writeFileSync(join(d, 'a.csv'), 'Cliente,Factura,Vence,Saldo,Rosales\nUno,A1,03/03/2027,100,5512345678\nDos,A2,03/03/2027,100,5512345679\n'); assert.match(corre('revisa', 'saldos', join(d, 'a.csv')), /columna 5 \(texto\)/); assert.doesNotMatch(corre('revisa', 'saldos', join(d, 'a.csv'), '--mapa', 'limite=columna 5'), /55123/); writeFileSync(join(d, 'datos/cobranza.json'), '{mal'); assert.match(corre('estado'), /^El archivo datos.cobranza\.json está dañado/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('Ningún texto de los datos llega a la terminal, venga en el campo que venga', () => enEjemplo(({ c, corre }) => {
  const NO = 'Lirio Azul', tapa = (x, k) => (typeof x === 'string' ? (['nombre', 'contacto', 'puesto', 'telefono', 'correo', 'vendedor', 'sucursal', 'ciudad', 'lo_ve', 'firma', 'nota', 'quien', 'dice', 'motivo', 'responsable', 'medio', 'hoja'].includes(k) ? `${NO} ${x}` : x) : Array.isArray(x) ? x.map((y) => tapa(y, k)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([j, y]) => [j, tapa(y, j)])) : x);
  c.cambia((d) => { const t = tapa(d); return { ...t, clientes: t.clientes.map((x, i) => ({ ...x, ciudad: NO, lo_ve: i % 3 ? null : NO, correo: 'lirio@correo.com', apodo: NO })), gestiones: t.gestiones.map((x) => ({ ...x, nota: NO, quien: NO })), facturas: t.facturas.map((f, i) => (i % 5 ? f : { ...f, folio: `${NO} ${i}` })), como_se_leen: { saldos: { mapa: { saldo: `${NO} vivo` }, hoja: NO } }, algo_nuevo: [{ texto: NO }] }; });
  const E = join(PAQUETE, 'ejemplo'), vivo = c.lee().facturas.find((f) => f.saldo > 0 && /Lirio/.test(f.folio)), de = `Cliente ${c.lee().clientes.findIndex((x) => x.id === vivo.cliente) + 1}`;
  for (const a of [['estado'], ['hoy'], ['pronostico'], ['tesoreria'], ['promesas'], ['resumen'], ['anota', de, '{"resultado":"otro","nota":"x"}'], ['anota', de, JSON.stringify({ resultado: 'pidio_aclaracion', motivo: 'Llegó dañado o equivocado', facturas: [vivo.id] })], ['anota', de, JSON.stringify({ resultado: 'prometio', monto: 1, para: '2027-03-19', facturas: ['no-es'] })], ['quita', '1'], ['quita', '5'], ['revision', 'todas', 'pagada'], ['revision', 'x', 'pagada'], ['mensaje', de], ['abogado', de], ['mensaje', de], ['busca'], ['mensaje', 'lirio'], ['nota', 'x'], ['revisa', 'saldos', join(E, 'saldos_15_marzo.csv')], ['revisa', 'saldos', join(E, 'saldos_15_marzo.csv'), '--hoja', '1'], ['carga', 'saldos', join(E, 'saldos_15_marzo.csv'), '--corte', '2027-03-15'], ['carga', 'clientes', join(E, 'clientes.csv')], ['carga', 'pagadas', join(E, 'facturas_pagadas.csv')], ['deshaz'], ['deshaz'], ['deshaz'], ['deshaz']]) { const r = corre(...a); assert.ok(r.todo.trim(), a.join(' ')); assert.doesNotMatch(r.todo, /lirio|at file:|Algo falló/i, a.join(' ')); }
}));
