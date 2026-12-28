// Guardar, respaldar, deshacer y servir la app. Todo pasa en una carpeta temporal, que se borra al terminar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, request } from 'node:http';
import { abreCarpeta, revisa } from '../herramientas/guarda.mjs';
import { quienEsta, senaDe, sirve } from '../herramientas/sirve.mjs';
import { anota } from '../motor/logica.js';
import { captura, quita } from '../motor/bitacora.js';
import { cargaArchivo } from '../motor/carga_datos.js';

const HOY = '2027-03-09', SALDOS = 'Cliente,Factura,Fecha,Vencimiento,Importe,Saldo\nUno,A1,01/02/2027,03/03/2027,100,100\nDos,A2,05/02/2027,07/03/2027,250.50,250.50';
async function enCarpeta(haz) { const d = mkdtempSync(join(tmpdir(), 'cobranza-')); try { await haz(abreCarpeta(d), d); } finally { rmSync(d, { recursive: true, force: true }); } }

test('Empieza una vez, cambia con respaldo y deshace completo', () => enCarpeta(async (c) => {
  assert.throws(() => c.lee(), /Todavía no hay datos/); c.empieza({ nombre: 'Mi Empresa' }); assert.throws(() => c.empieza({ nombre: 'Otra' }), /ya hay datos/);
  const uno = { id: 'a', nombre: 'Uno', plazo: 30 }; c.cambia((d) => ({ ...d, clientes: [uno], facturas: [{ id: 'F1', folio: 'F1', cliente: 'a', fecha: '2027-02-01', vence: '2027-03-03', importe: 100, saldo: 100, estado: 'abierta' }] }));
  const antes = c.lee(), r = c.cambia((d) => anota(d, HOY, { cliente: 'a', resultado: 'pago', monto: 40 })); assert.equal(r.datos.abonos.length, 1); assert.equal(r.datos.version, antes.version + 1);
  const { version, ...queda } = c.deshaz().datos, { version: _, ...era } = antes; assert.deepEqual(queda, era); assert.ok(version > antes.version);
}));

test('Si otro guardó antes, no encima el cambio; si el motor dice que falta algo, no guarda', () => enCarpeta(async (c) => {
  c.empieza({ nombre: 'Mi Empresa' }); const v = c.lee().version; c.cambia((d) => ({ ...d, clientes: [{ id: 'a', nombre: 'Uno' }] }), { version: v });
  assert.throws(() => c.cambia((d) => d, { version: v }), (e) => e.clave === 'otra_version'); assert.throws(() => c.cambia((d) => anota(d, HOY, { cliente: 'zz', resultado: 'pago', monto: 1 })), (e) => e.clave === 'falta' && e.falta === 'cliente'); assert.equal(c.lee().version, v + 1);
}));

test('Nada se borra: ni un cliente ni una promesa', () => {
  const base = { clientes: [{ id: 'a', nombre: 'Uno' }], facturas: [], abonos: [], promesas: [], gestiones: [], aclaraciones: [] }; assert.deepEqual(revisa(base, base), []); assert.match(revisa(base, { ...base, clientes: [] })[0], /se perdió un cliente: Uno/); assert.match(revisa(base, { ...base, clientes: [...base.clientes, ...base.clientes] })[0], /repetidos/);
});

test('El servidor: carga, anota, quita, deshace, y solo presta lo suyo', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); mkdirSync(join(d, 'app')); writeFileSync(join(d, 'app', 'propio.css'), '/* la mía */'); const s = await sirve(c, { puerto: 0, hoy: HOY });
  try {
    const pide = async (ruta, x) => { const r = await fetch(s.url + ruta.slice(1), x === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) }); return [r.status, r.headers.get('content-type').includes('json') ? await r.json() : await r.text(), r]; };
    let [n, x, r] = await pide('/'); assert.equal(n, 200); assert.match(x, /<div id="app">/); assert.match(r.headers.get('content-security-policy'), /default-src 'self'.*connect-src 'self'.*form-action 'none'/); assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal((await pide('/app/propio.css'))[1], '/* la mía */', 'lo de la persona gana'); assert.match((await pide('/app/app.css'))[1], /Mis archivos/);
    [n, x] = await pide('/lee', { tipo: 'saldos', contenido: SALDOS }); assert.deepEqual([n, x.renglones, x.suma, x.muestra.length], [200, 2, 350.5, 2]); [n, x] = await pide('/carga', { version: 1, tipo: 'saldos', contenido: SALDOS, corte: '2027-03-08' }); assert.equal(n, 200); assert.equal(x.hizo.control.cuadra, true); assert.equal(x.hoy, HOY);
    const cliente = x.datos.clientes[0].id, version = x.datos.version; [n, x] = await pide('/anota', { version, dice: 'Uno prometió $60', cliente, resultado: 'prometio', para: '2027-03-12', monto: 60 }); assert.equal(n, 200); assert.equal(x.datos.promesas.length, 1); assert.equal(x.hizo.dice, 'Uno prometió $60');
    assert.equal((await pide('/anota', { version, cliente, resultado: 'no_contesto' }))[0], 409); const lleva = x.datos.version; [n, x] = await pide('/anota', { cliente, resultado: 'prometio', para: '2027-03-12', monto: 9999 }); assert.deepEqual([n, x.falta], [422, 'monto']); assert.equal(c.lee().version, lleva);
    [n, x] = await pide('/anota', { cliente, detenido: true }); assert.equal(n, 200); assert.equal(x.hizo.datos.resultado, 'detuvo'); [n, x] = await pide('/quita', { id: x.hizo.id }); assert.deepEqual([n, x.datos.surtido, x.datos.bitacora.length], [200, [], 1]);
    [n, x] = await pide('/quita', { id: 1 }); assert.equal(x.datos.promesas.length, 0); assert.equal((await pide('/quita', { id: 1 }))[0], 422); [n, x] = await pide('/deshaz', {}); assert.equal(x.datos.promesas.length, 1);
    [n, x] = await pide('/ajusta', { por_dia: 8, la_ia_ve_nombres: true }); assert.deepEqual([x.datos.ajustes, x.permisos], [{ por_dia: 8 }, { nombres: false }]); const con = x.datos.version; [n, x] = await pide('/permiso', { nombres: true }); assert.deepEqual([x.datos.version, x.permisos], [con, { nombres: true }]); [n, x] = await pide('/permiso', { nombres: false }); [n, x] = await pide('/deshaz', {}); assert.deepEqual([x.datos.ajustes?.por_dia, x.permisos], [undefined, { nombres: false }], 'deshacer no toca el permiso');
    assert.equal((await pide('/motor/logica.js'))[0], 200); for (const y of ['/herramientas/guarda.mjs', '/datos/cobranza.json', '/motor/../herramientas/sirve.mjs', '/%2e%2e/datos/cobranza.json', '/app/..%2f..%2fdatos/cobranza.json', '/app/.oculto.js', '/CONSTRUYELA.md', '/app/no-existe.js', '/app/%']) assert.ok([400, 403, 404].includes((await pide(y))[0]), y);
    const crudo = (h, metodo = 'GET', path = '/datos', cuerpo = '') => new Promise((si) => { const q = request({ port: s.puerto, path, method: metodo, headers: h }, (y) => { y.resume(); si(y.statusCode); }); q.end(cuerpo); }), suyo = { host: `127.0.0.1:${s.puerto}` };
    assert.equal(await crudo({ host: 'otra.com' }), 403); assert.equal(await crudo({ ...suyo, origin: 'https://otra.com' }), 403); assert.equal(await crudo({ ...suyo, 'content-type': 'text/plain' }, 'POST', '/deshaz', '{}'), 415, 'un formulario de otra página no entra'); assert.equal(await crudo({ ...suyo, 'content-type': 'application/json' }, 'POST', '/deshaz', '{mal'), 400); assert.equal(await crudo(suyo, 'DELETE'), 405); assert.equal(await crudo(suyo, 'GET', '//'), 400);
    assert.equal(await quienEsta(s.puerto), senaDe(d));
  } finally { await s.cierra(); }
}));

test('Deshacer no usa la copia de otra app, y una promesa quitada deja todo como estaba', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS, hoy: HOY, corte: '2027-03-08' })); const { version, guardado, bitacora, ...era } = c.lee(), id = era.clientes[0].id;
  c.cambia((x) => captura(x, HOY, { cliente: id, resultado: 'prometio', monto: 60, para: '2027-03-12' })); c.cambia((x) => captura(x, HOY, { cliente: id, resultado: 'prometio', monto: 100, para: '2027-03-19' })); assert.ok(c.lee().promesas[0].reemplazada);
  c.cambia((x) => quita(x, 2)); assert.equal(c.lee().promesas[0].reemplazada, undefined); c.cambia((x) => quita(x, 1)); { const { version: a, guardado: b, bitacora: e, ...queda } = c.lee(); assert.deepEqual(queda, era); assert.deepEqual(e, []); }
  const l = readdirSync(join(d, 'respaldos', 'cobranza')).filter((x) => /^\d/.test(x)).sort(); assert.equal(l.length, 5); const suya = join(d, 'respaldos', 'cobranza', l.at(-1)); writeFileSync(suya, JSON.stringify({ app: 'precios', version: 5 })); const antes = readFileSync(c.archivo, 'utf8'); assert.throws(() => c.deshaz(), /ya no está como la guardó la app/); assert.equal(readFileSync(c.archivo, 'utf8'), antes); assert.ok(existsSync(suya));
  writeFileSync(join(d, 'respaldos', 'cobranza', 'antes de la regla nueva.json'), '{}'); assert.equal(c.cuantosRespaldos(), 5, 'las copias que la IA saca a mano no se cuentan ni se borran');
}));

test('Deshacer guarda lo que quita, y no confunde un archivo ajeno con una copia', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS, hoy: HOY, corte: '2027-03-08' })); const id = c.lee().clientes[0].id, R = join(d, 'respaldos', 'cobranza'), copias = (r) => readdirSync(R).filter((x) => r.test(x)).sort();
  for (const monto of [10, 20, 30]) c.cambia((x) => captura(x, HOY, { cliente: id, resultado: 'pago', monto })); const tres = readFileSync(c.archivo, 'utf8'), version = c.lee().version; writeFileSync(join(R, '20270310.json'), readFileSync(join(R, '00000002.json')));
  assert.equal(c.cuantosRespaldos(), 4, 'el archivo ajeno no cuenta'); const r = c.deshaz(); assert.deepEqual([r.datos.abonos.length, r.quitado.abonos.length], [2, 3]); assert.equal(readFileSync(r.copia, 'utf8'), tres); assert.deepEqual(copias(/^deshecho_/), [`deshecho_${String(version).padStart(8, '0')}.json`]); assert.ok(existsSync(join(R, '20270310.json')));
  assert.equal(c.deshaz().datos.abonos.length, 1); assert.equal(copias(/^deshecho_/).length, 2); writeFileSync(c.archivo, tres); assert.equal(c.lee().abonos.length, 3, 'la copia sirve tal como está'); c.deshaz(); assert.equal(copias(/^deshecho_/).length, 3, 'no encima una copia con otra');
}));

test('Un archivo que la persona dejó entre los respaldos no se usa, no se borra y no se encima', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS, hoy: HOY, corte: '2027-03-08' })); const R = join(d, 'respaldos', 'cobranza'), W = join(d, 'datos', 'semanas'), id = c.lee().clientes[0].id, mio = JSON.stringify({ ...c.lee(), version: 1, empresa: { nombre: 'La mía' } }); mkdirSync(W, { recursive: true });
  const suyos = ['00000001_2.json', '00000002.json', '00000003.json', '00000020.json', '20270310.json', 'deshecho_00000004.json', 'deshecho_00000001.json'].map((x) => join(R, x)).concat([HOY, '2027-02-01'].map((x) => join(W, `${x}.json`))); for (const f of suyos) writeFileSync(f, mio);
  for (const monto of [10, 20]) c.cambia((x) => captura(x, HOY, { cliente: id, resultado: 'pago', monto })); assert.equal(c.cuantosRespaldos(), 3); assert.equal(c.deshaz().datos.abonos.length, 1); assert.equal(c.deshaz().datos.abonos.length, 0); c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS, hoy: '2027-03-16', corte: '2027-03-15' })); assert.deepEqual([c.compara('2027-03-16').antes.hoy, c.compara('2027-03-16').antes.datos.empresa.nombre], [HOY, 'Mi Empresa']);
  for (let i = 0; i < 320; i += 1) c.cambia((x) => ({ ...x, ajustes: { por_dia: i + 1 } })); assert.equal(c.cuantosRespaldos(), 300); for (const f of suyos) assert.equal(readFileSync(f, 'utf8'), mio, f); assert.equal(c.lee().empresa.nombre, 'Mi Empresa');
}));

test('Si falta la última copia no deshace otra, y si no puede guardar no deja nada a medias', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS, hoy: HOY, corte: '2027-03-08' })); const R = join(d, 'respaldos', 'cobranza'), id = c.lee().clientes[0].id, paga = (monto) => c.cambia((x) => captura(x, HOY, { cliente: id, resultado: 'pago', monto }));
  for (const monto of [10, 20, 30]) paga(monto); const antes = readFileSync(c.archivo, 'utf8'), suya = join(R, '00000004.json'); renameSync(suya, join(d, 'aparte.json')); assert.throws(() => c.deshaz(), (e) => e.clave === 'copia_distinta' && /falta su respaldo \(respaldos\/cobranza\/00000004\.json\)/.test(e.message)); assert.equal(readFileSync(c.archivo, 'utf8'), antes);
  renameSync(join(d, 'aparte.json'), suya); assert.equal(c.deshaz().datos.abonos.length, 2); const lista = readFileSync(join(R, 'copias.json'), 'utf8'), hay = readdirSync(R).sort(), iban = readFileSync(c.archivo, 'utf8');
  if (process.platform !== 'win32' && process.getuid() !== 0) { chmodSync(join(d, 'datos'), 0o555); try { assert.throws(() => paga(40), (e) => e.clave === 'no_se_pudo' && /todo quedó como estaba/.test(e.message)); assert.throws(() => c.deshaz(), (e) => e.clave === 'no_se_pudo'); } finally { chmodSync(join(d, 'datos'), 0o755); } assert.deepEqual(readdirSync(R).sort(), hay); assert.equal(readFileSync(join(R, 'copias.json'), 'utf8'), lista); assert.equal(readFileSync(c.archivo, 'utf8'), iban); }
}));

test('Con la lista de respaldos dañada o ajena la app sigue, y no la toca', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); const R = join(d, 'respaldos', 'cobranza'), L = join(R, 'copias.json'), pon = (n) => c.cambia((x) => ({ ...x, ajustes: { por_dia: n } })); mkdirSync(R, { recursive: true }); writeFileSync(L, '{"mio":1}'); writeFileSync(join(R, 'copias_2.json.nuevo'), 'mío');
  pon(5); assert.equal(c.listaDanada(), null, 'un archivo de la persona no es una lista dañada'); assert.equal(c.deshaz().datos.ajustes?.por_dia, undefined); assert.equal(readFileSync(L, 'utf8'), '{"mio":1}'); assert.equal(readFileSync(join(R, 'copias_2.json.nuevo'), 'utf8'), 'mío');
  for (const roto of ['', 'null', '{"app":"cobranza","copias":{}}', '{"app":"cobr']) { const suya = readdirSync(R).filter((x) => /^copias(_\d)?\.json$/.test(x)).sort().at(-1); writeFileSync(join(R, suya), roto); assert.equal(c.listaDanada(), join('respaldos', 'cobranza', suya)); assert.equal(c.cuantosRespaldos(), 0); assert.throws(() => c.deshaz(), /No hay nada que deshacer/); pon(6); pon(7); assert.equal(c.deshaz().datos.ajustes.por_dia, 6); assert.equal(readFileSync(join(R, suya), 'utf8'), roto); }
}));

test('Una carga que se deshizo ya no sirve para decir qué cambió', () => enCarpeta(async (c) => {
  c.empieza({ nombre: 'Mi Empresa' }); const carga = (hoy, saldo, corte) => c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS.replace('100,100', `9000,${saldo}`), hoy, corte })), de = () => c.compara('2027-03-17').antes; carga(HOY, 9000, '2027-03-08'); carga('2027-03-16', 500, '2027-03-15'); carga('2027-03-17', 400, '2027-03-16'); assert.equal(de().hoy, '2027-03-16');
  c.deshaz(); c.deshaz(); carga('2027-03-17', 8000, '2027-03-16'); assert.equal(de().hoy, HOY); assert.equal(de().datos.facturas[0].saldo, 9000);
}));

test('Quién es quién se pone al día al deshacer y al cambiar un contacto', () => enCarpeta(async (c, d) => {
  const lee = () => readFileSync(join(d, 'datos', 'quien_es_quien.csv'), 'utf8').replace('\uFEFF', ''); c.empieza({ nombre: 'Mi Empresa' }); assert.ok(!existsSync(join(d, 'datos', 'quien_es_quien.csv'))); c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS, hoy: HOY, corte: '2027-03-08' })); assert.equal(lee(), 'Clave,Cliente,Contacto\nCliente 1,Uno,\nCliente 2,Dos,\n');
  c.cambia((x) => cargaArchivo(x, { tipo: 'clientes', contenido: 'Cliente,Contacto\nDos,Ana Ruiz', hoy: HOY })); assert.match(lee(), /Cliente 2,Dos,Ana Ruiz\n/); c.deshaz(); assert.match(lee(), /Cliente 2,Dos,\n/); c.deshaz(); assert.equal(lee(), 'Clave,Cliente,Contacto\n'); assert.equal(c.quienesAlDia(), true);
}));

test('Lo que la persona escribió en quién es quién no se pierde: queda junto, con otro nombre', () => enCarpeta(async (c, d) => {
  const q = join(d, 'datos', 'quien_es_quien.csv'), suyos = () => readdirSync(join(d, 'datos')).filter((x) => /_antes/.test(x)), cambia = (n) => c.cambia((x) => ({ ...x, clientes: x.clientes.map((y, i) => (i ? y : { ...y, contacto: n })) }));
  c.empieza({ nombre: 'Mi Empresa' }); c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS, hoy: HOY, corte: '2027-03-08' })); cambia('Ana'); assert.deepEqual(suyos(), [], 'si nadie lo tocó, solo se actualiza');
  writeFileSync(q, readFileSync(q, 'utf8').replace('\uFEFF', '').replace(/\n/g, '\r\n')); cambia('Eva'); assert.deepEqual(suyos(), [], 'abrirlo y guardarlo en Excel no lo cambia');
  writeFileSync(q, `${readFileSync(q, 'utf8')}Llamar a Pepe,,\n`); cambia('Luz'); assert.deepEqual(suyos(), ['quien_es_quien_antes.csv']); assert.match(readFileSync(join(d, 'datos', suyos()[0]), 'utf8'), /Eva\r?\n[^]*Llamar a Pepe/); assert.match(readFileSync(q, 'utf8'), /Cliente 1,Uno,Luz\n/);
  writeFileSync(q, 'otra cosa'); c.deshaz(); assert.deepEqual(suyos(), ['quien_es_quien_antes.csv', 'quien_es_quien_antes_2.csv']); assert.match(readFileSync(q, 'utf8'), /Cliente 1,Uno,Eva\n/);
}));

test('Si empieza otra vez, no regresan los datos de antes, y el permiso se vuelve a pedir', () => enCarpeta(async (c, d) => {
  const f = join(d, 'datos', 'cobranza.json'), r = join(d, 'respaldos', 'cobranza'), carga = (hoy, n) => c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido: SALDOS.replace('Uno', n), hoy, corte: '2027-03-08' })); c.empieza({ nombre: 'Vieja' }); c.permite({ nombres: true }); carga(HOY, 'Rosales'); for (const firma of ['A', 'B', 'C']) c.cambia((x) => ({ ...x, empresa: { ...x.empresa, firma } }));
  const antes = readdirSync(r); renameSync(f, join(d, 'datos', 'vieja.json')); c.empieza({ nombre: 'Nueva' }); assert.deepEqual(c.permisos(), { nombres: false }); carga('2027-03-10', 'Lozano'); assert.equal(c.compara('2027-03-20').antes, null);
  c.deshaz(); assert.deepEqual([c.lee().empresa.nombre, c.lee().clientes.length], ['Nueva', 0]); assert.throws(() => c.deshaz(), /No hay nada que deshacer/); assert.ok(antes.every((x) => readdirSync(r).includes(x)), 'las copias de antes siguen en su carpeta');
}));

test('Si la persona regresa a mano una versión vieja, deshacer sigue desde ahí y no brinca adelante', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); const firma = (x) => c.cambia((y) => ({ ...y, empresa: { ...y.empresa, firma: x } })), cual = () => c.lee().empresa.firma; for (const x of ['1', '2', '3', '4', '5']) firma(x);
  writeFileSync(join(d, 'datos', 'cobranza.json'), readFileSync(join(d, 'respaldos', 'cobranza', '00000003.json'))); assert.equal(cual(), '2'); firma('otra'); c.deshaz(); assert.equal(cual(), '2'); c.deshaz(); assert.equal(cual(), '1'); c.deshaz(); assert.equal(cual(), ''); assert.throws(() => c.deshaz(), /No hay nada/);
  writeFileSync(join(d, 'datos', 'cobranza_permisos.json'), '{"mio":1,"nombres":true}'); assert.deepEqual(c.permisos(), { nombres: false }); assert.throws(() => c.permite({ nombres: true }), /La app no hizo/); assert.equal(readFileSync(join(d, 'datos', 'cobranza_permisos.json'), 'utf8'), '{"mio":1,"nombres":true}');
}));

test('Cada archivo de saldos deja su copia, y con ella se sabe qué cambió y cómo estaba hace una semana', () => enCarpeta(async (c, d) => {
  c.empieza({ nombre: 'Mi Empresa' }); const carga = (hoy, contenido, corte) => c.cambia((x) => cargaArchivo(x, { tipo: 'saldos', contenido, hoy, corte })); carga(HOY, SALDOS, '2027-03-08'); assert.deepEqual([c.compara(HOY).antes, c.compara(HOY).semana], [null, null]); assert.equal(c.compara('2027-03-16').semana.datos, 'los de ahora');
  const id = c.lee().clientes[0].id; c.cambia((x) => captura(x, '2027-03-11', { cliente: id, resultado: 'prometio', monto: 60, para: '2027-03-12', dice: 'Uno prometió $60' })); carga('2027-03-16', SALDOS.replace('100,100', '100,40'), '2027-03-15');
  const x = c.compara('2027-03-16'); assert.equal(x.antes.hoy, HOY); assert.equal(x.antes.datos.promesas.length, 0, 'la lista de ese lunes, sin lo que se anotó el jueves'); assert.deepEqual(x.antes.anotado.map((y) => y.dice), ['Uno prometió $60']); assert.equal(x.semana.datos, 'los de antes'); assert.equal(x.semana.hoy, HOY);
  assert.throws(() => c.cambia((y) => quita(y, 1)), /otros saldos/); assert.deepEqual(readdirSync(join(d, 'datos', 'semanas')), [`${HOY}.json`]); assert.ok(existsSync(join(d, 'datos', 'quien_es_quien.csv')));
}));

test('Las cuentas y las pantallas no salen a internet ni lanzan otros programas', () => {
  const todos = (d) => readdirSync(new URL(d, import.meta.url), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? todos(`${d}${x.name}/`) : /\.m?js$/.test(x.name) ? [`${d}${x.name}`] : [])), lee = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  for (const f of todos('../motor/')) assert.doesNotMatch(lee(f), /\bfetch\(|child_process|from 'node:|XMLHttpRequest|WebSocket|\beval\(|new Function/, f);
  for (const f of todos('../app/')) { assert.doesNotMatch(lee(f), /child_process|XMLHttpRequest|WebSocket|sendBeacon|\beval\(|new Function/, f); if (!/app\/app\.js$/.test(f)) assert.doesNotMatch(lee(f), /\bfetch\(/, f); }
  assert.equal(lee('../app/app.js').match(/\bfetch\(/g).length, 1, 'solo hay una puerta, y es a esta computadora');
  for (const f of todos('../herramientas/')) if (!/ordenes\.mjs$/.test(f)) assert.doesNotMatch(lee(f), /\bfetch\(|child_process|\beval\(|new Function/, f);
  assert.equal(lee('../herramientas/ordenes.mjs').match(/spawn\(/g).length, 1, 'el único programa que se abre es el navegador');
});

test('si la app abierta tarda en contestar porque la computadora está ocupada, no se toma por otro programa', async () => {
  const lenta = createServer((_, da) => { setTimeout(() => da.end(JSON.stringify({ app: 'cobranza', sena: 'la-misma' })), 2500); }); await new Promise((si) => lenta.listen(0, '127.0.0.1', si));
  try { assert.equal(await quienEsta(lenta.address().port), 'la-misma'); } finally { lenta.closeAllConnections?.(); await new Promise((si) => lenta.close(si)); }
});
