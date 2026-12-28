// «El segundo lunes»: cargar otra vez el archivo de antigüedad de saldos. La empresa de ejemplo no trae este caso, así que todo va a mano.
// Calendario de referencia: lunes 11, viernes 15 y lunes 18 de enero de 2027.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../motor/logica.js';
import { base, fac, revisaCuentas } from './ayuda.js';

const L1 = '2027-01-11', V = '2027-01-15', L2 = '2027-01-18';
const ren = (folio, saldo, mas = {}) => ({ cliente: 'Cliente A', folio, vence: '2027-01-10', importe: saldo, saldo, ...mas });
const carga = (datos, renglones, corte, hoy = corte) => { const r = L.concilia(datos, renglones, { corte, hoy }); assert.ok(r.ok, r.texto); revisaCuentas(r); return r; };
const deuda = (r, h = L2) => L.cartera(L.prepara(r.datos ?? r, h)).valor;
const promesa = (monto, para = V) => ({ resultado: 'prometio', cliente: 'a', para, monto });
const anota = (datos, hoy, x) => { const r = L.anota(datos, hoy, { cliente: 'a', ...x }); assert.ok(r.ok, r.texto); return r.datos; };
const inicio = (renglones = [ren('F1', 100000)]) => carga(base(), renglones, L1).datos;

test('2. Debía $100,000, pagó $30,000 el viernes y el archivo del lunes trae $70,000: debe $70,000', () => {
  let d = anota(inicio(), L1, promesa(30000));
  d = anota(d, V, { resultado: 'pago', monto: 30000 });
  assert.equal(deuda(d, V), 70000, 'el mismo viernes ya se ve');
  const r = carga(d, [ren('F1', 70000)], L2);
  assert.equal(deuda(r), 70000); assert.ok(r.control.cuadra); assert.equal(r.control.frase, 'Cuadra con tu archivo: $70,000.');
  assert.equal(r.cambios.cobrado.valor, 30000, 'se cobró una vez, no dos'); assert.equal(r.cambios.promesas.cumplidas.length, 1); assert.equal(r.datos.abonos.length, 1);
  assert.equal(deuda(carga(r.datos, [ren('F1', 70000)], '2027-01-25'), '2027-01-25'), 70000, 'ni en la tercera carga se vuelve a restar');
});

test('3. Un abono capturado después del corte sí se resta', () => {
  // El archivo es del jueves 14 y se carga el lunes 18. El pago fue el viernes 15.
  const d = anota(inicio(), V, { resultado: 'pago', monto: 30000 }), r = carga(d, [ren('F1', 100000)], '2027-01-14', L2);
  assert.equal(deuda(r), 70000); assert.ok(r.control.cuadra);
  assert.deepEqual(r.control.cuenta.cuenta.partes.map((p) => p.valor), [100000, -30000]);
  const s = carga(r.datos, [ren('F1', 70000)], L2); assert.equal(deuda(s), 70000); 
  assert.equal(r.cambios.cobrado.valor, 30000); assert.equal(s.cambios.cobrado.valor, 0, 'ese pago ya se había contado en la carga anterior'); assert.equal(s.cambios.cartera_antes, 70000); assert.equal(s.cambios.cartera.valor, 70000);
});

test('Un pago capturado el día de la carga, después de cargar, sale en la hoja siguiente', () => {
  // El archivo del domingo 10 se carga el lunes 11, y ese mismo lunes pagan.
  const d = anota(L.concilia(base(), [ren('F1', 100000)], { corte: '2027-01-10', hoy: L1 }).datos, L1, { resultado: 'pago', monto: 30000 }), r = carga(d, [ren('F1', 70000)], '2027-01-17', L2);
  assert.equal(r.cambios.cartera_antes, 100000); assert.equal(r.cambios.cobrado.valor, 30000); assert.equal(deuda(r), 70000);
});

test('Cada carga guarda su foto, y el resumen compara contra la de la semana pasada', () => {
  const r = carga(inicio(), [ren('F1', 70000), ren('F2', 5000)], L2); assert.deepEqual(r.datos.fotos, [{ fecha: L1, cartera: 100000, vencido: 100000 }, { fecha: L2, cartera: 75000, vencido: 75000 }]);
  const k = L.resumenDirector(L.prepara(r.datos, L2)).cambio; assert.deepEqual([k.desde, k.cartera.diferencia.valor, k.cobrado.valor], [L1, -25000, 30000]);
  assert.equal(L.resumenDirector(L.prepara(r.datos, '2027-01-20')).cambio.desde, L1, 'a los dos días todavía compara contra la semana pasada'); assert.equal(L.resumenDirector(L.prepara(inicio(), L1)).cambio, null);
});

test('Un abono capturado el mismo día del corte: antes de cargar ya viene incluido y después se resta', () => {
  const antes = anota(inicio(), L2, { resultado: 'pago', monto: 30000 });
  assert.equal(deuda(carga(antes, [ren('F1', 70000)], L2)), 70000);
  const despues = anota(carga(inicio(), [ren('F1', 100000)], L2).datos, L2, { resultado: 'pago', monto: 30000 });
  assert.equal(deuda(despues), 70000); assert.ok(L.cuadraConArchivo(L.prepara(despues, L2)).cuadra);
  assert.equal(deuda(carga(despues, [ren('F1', 70000)], '2027-01-25'), '2027-01-25'), 70000);
});

test('Si el saldo bajó y nadie capturó el abono, se deduce con la fecha de corte y la promesa se revisa contra él', () => {
  const r = carga(anota(inicio(), L1, promesa(30000)), [ren('F1', 70000)], L2), a = r.datos.abonos[0];
  assert.deepEqual([a.monto, a.fecha, a.origen, a.desde], [30000, L2, 'archivo', L1]); assert.equal(deuda(r), 70000);
  assert.equal(L.prepara(r.datos, L2).promesas[0].estado, 'cumplida', 'no se sabe qué día pagó: se le da por bueno');
  const parte = carga(anota(inicio(), L1, promesa(50000)), [ren('F1', 70000)], L2), p = L.prepara(parte.datos, L2).promesas[0];
  assert.deepEqual([p.estado, p.faltaC / 100], ['en_parte', 20000]); assert.equal(L.pantallaHoy(L.prepara(parte.datos, L2)).lista[0].monto.valor, 20000);
  const nada = carga(anota(inicio(), L1, promesa(50000)), [ren('F1', 100000)], L2); assert.equal(nada.cambios.promesas.rotas.length, 1);
});

test('Capturó una parte y el archivo bajó más: solo se deduce la diferencia', () => {
  const r = carga(anota(inicio(), V, { resultado: 'pago', monto: 30000 }), [ren('F1', 55000)], L2);
  assert.deepEqual(r.datos.abonos.map((a) => [a.origen, a.monto]), [['capturado', 30000], ['archivo', 15000]]); assert.equal(deuda(r), 55000); assert.equal(r.cambios.cobrado.valor, 45000);
});

test('Capturó un abono que el archivo no trae: manda el archivo y se avisa', () => {
  const d = anota(anota(inicio(), L1, promesa(30000)), V, { resultado: 'pago', monto: 30000 }), r = carga(d, [ren('F1', 100000)], L2);
  assert.equal(deuda(r), 100000); assert.equal(r.no_reflejados[0].falta, 30000); assert.ok(r.avisos.some((a) => /\$30,000 en abonos que tu archivo no trae/.test(a)));
  assert.equal(L.prepara(r.datos, L2).promesas[0].estado, 'rota', 'si el dinero no llegó, la promesa no se cumplió'); assert.equal(r.cambios.cobrado.valor, 0);
});

test('4. Una factura que ya no viene pasa a «por revisar», baja la cartera por su saldo y se cierra con un toque', () => {
  const d = anota(inicio([ren('F1', 100000), ren('F2', 40000)]), L1, promesa(100000)), r = carga(d, [ren('F2', 40000)], L2);
  assert.equal(deuda(d, L1), 140000); assert.equal(deuda(r), 40000);
  assert.deepEqual(r.por_revisar.map((x) => [x.folio, x.monto]), [['F1', 100000]]); assert.equal(r.cambios.por_revisar.valor, 100000); assert.equal(r.cambios.cobrado.valor, 0, 'todavía no se sabe si se pagó');
  assert.equal(L.prepara(r.datos, L2).promesas[0].estado, 'por_revisar'); assert.ok(r.control.cuadra);
  const cierra = (decision, fecha) => { const c = L.cierraRevision(r.datos, { factura: 'F1', decision, fecha }); assert.ok(c.ok); return L.prepara(c.datos, L2); };
  const pagada = cierra('pagada'); assert.equal(L.cartera(pagada).valor, 40000); assert.equal(pagada.promesas[0].estado, 'cumplida'); assert.ok(L.cuadraConArchivo(pagada).cuadra);
  assert.equal(L.queCambio(L.prepara(d, L1), pagada).cobrado.valor, 100000, 'al cerrarla como pagada ya cuenta como cobrada');
  const luego = carga(L.cierraRevision(r.datos, { factura: 'F1', decision: 'pagada' }).datos, [ren('F2', 40000)], '2027-01-25').cambios; assert.equal(luego.cobrado.valor, 0, 'y no se vuelve a contar en la hoja siguiente'); assert.equal(luego.cartera.valor, 40000);
  assert.equal(L.resumenDirector(pagada).cambio.cobrado.valor, 100000); assert.equal(cierra('pagada', L2).promesas[0].estado, 'rota', 'si dice que pagó el lunes, llegó tarde'); assert.equal(cierra('cancelada').promesas[0].estado, 'sin_efecto');
  const sigue = cierra('sigue_abierta'), control = L.cuadraConArchivo(sigue);
  assert.equal(L.cartera(sigue).valor, 140000); assert.equal(control.cuadra, false); assert.equal(control.diferencia, 100000); assert.match(control.explica[0].que, /F1.*no viene en el archivo/); assert.match(control.frase, /No cuadra.*\$100,000 de más/);
  assert.equal(L.cierraRevision(r.datos, { factura: 'F2', decision: 'pagada' }).ok, false); assert.equal(L.cierraRevision(r.datos, { factura: 'F1', decision: '' }).ok, false);
});

test('Una factura que ya se había cobrado completa y no viene no molesta: queda pagada', () => {
  const r = carga(anota(inicio([ren('F1', 100000), ren('F2', 40000)]), V, { resultado: 'pago', monto: 100000, facturas: ['F1'] }), [ren('F2', 40000)], L2);
  assert.equal(r.por_revisar.length, 0); assert.equal(r.datos.facturas.find((f) => f.id === 'F1').pagada, V); assert.equal(r.cambios.cobrado.valor, 100000);
});

test('Por revisar que vuelve a venir se abre otra vez, y pagada que vuelve también', () => {
  const r = carga(inicio([ren('F1', 100), ren('F2', 40)]), [ren('F2', 40)], L2), s = carga(r.datos, [ren('F1', 100), ren('F2', 40)], '2027-01-25');
  assert.equal(deuda(s, '2027-01-25'), 140); assert.deepEqual(s.reaparecieron, ['F1']);
  const pagada = L.cierraRevision(r.datos, { factura: 'F1', decision: 'pagada' }).datos, t = carga(pagada, [ren('F1', 100), ren('F2', 40)], '2027-01-25');
  assert.equal(deuda(t, '2027-01-25'), 140); assert.equal(t.no_reflejados[0].falta, 100); revisaCuentas(t.cambios); assert.equal(t.cambios.cartera.valor, 140);
});

test('Facturas nuevas: se agregan. Las promesas y las gestiones de antes se conservan', () => {
  const d = anota(inicio(), L1, promesa(30000, '2027-01-22')), r = carga(d, [ren('F1', 100000), ren('F9', 5000, { vence: '2027-02-10' }), ren('Z1', 700, { cliente: 'Cliente Nuevo', fecha: '2027-01-12', vence: '2027-02-11' })], L2);
  assert.equal(deuda(r), 105700); assert.equal(r.cambios.nuevas.valor, 5700); assert.equal(r.cambios.nuevas.facturas, 2); assert.deepEqual(r.clientes_nuevos, ['Cliente Nuevo']);
  assert.equal(r.datos.clientes.find((c) => c.nombre === 'Cliente Nuevo').plazo, 30, 'el plazo sale de sus facturas');
  assert.equal(r.datos.promesas.length, 1); assert.equal(r.datos.gestiones.length, 1); assert.equal(L.prepara(r.datos, L2).promesas[0].estado, 'vigente');
});

test('El folio se reconoce sin espacios ni mayúsculas, y el cliente sin acentos ni puntos', () => {
  const d = carga(base(), [ren(' a-10 1 ', 50, { cliente: 'Óptica del Río, S.A.' })], L1).datos, r = carga(d, [ren('A-101', 30, { cliente: 'OPTICA DEL RIO SA', importe: 50 })], L2);
  assert.equal(r.datos.facturas.length, 1); assert.equal(deuda(r), 30); assert.equal(r.cambios.cobrado.valor, 20);
  const n = carga(base(), [ren('B1', 50, { cliente: 'Óptica  del río S.A.' })], L1).datos; assert.equal(carga(n, [ren('b1', 50, { cliente: 'OPTICA DEL RIO S.A.' })], L2).datos.clientes.length, 2, 'el Cliente A y la óptica, sin repetirla');
});

test('Sin folio se reconoce por cliente, fecha e importe, aunque haya dos iguales', () => {
  const sf = (saldo, importe = 100, fecha = '2026-12-10') => ({ cliente: 'Cliente A', fecha, vence: '2027-01-09', importe, saldo }), d = carga(base(), [sf(100), sf(100), sf(80, 80)], L1).datos;
  assert.equal(deuda(d, L1), 280);
  const r = carga(d, [sf(100), sf(60), sf(80, 80)], L2); assert.equal(deuda(r), 240); assert.equal(r.cambios.cobrado.valor, 40); assert.equal(r.cambios.nuevas.valor, 0); assert.equal(r.por_revisar.length, 0);
});

test('El mismo folio en dos clientes son dos facturas; repetido en el mismo cliente se suma y se avisa', () => {
  const r = carga(base(), [ren('1', 10), ren('1', 20, { cliente: 'Cliente B' }), ren('1', 5, { importe: 10 })], L1);
  assert.equal(r.datos.facturas.length, 2); assert.equal(deuda(r, L1), 35); assert.match(r.avisos[0], /1 folio viene más de una vez/); assert.ok(r.control.cuadra);
});

test('Renglones sin saldo, saldos a favor y ceros: se separan y se dicen', () => {
  const r = carga(base(), [ren('F1', 100), ren('F2', ''), ren('F3', -30), ren('F4', 0), { saldo: 5 }, ren('F5', 'abc')], L1);
  assert.equal(deuda(r, L1), 100); assert.equal(r.saltados.length, 3); assert.deepEqual(r.a_favor.map((x) => x.monto), [30]); assert.equal(r.datos.facturas.length, 1); assert.ok(r.control.cuadra); assert.equal(r.avisos.length, 2);
});

test('Archivos que no se deben cargar', () => {
  const d = inicio(), no = (r, o) => { const x = L.concilia(d, r, o); assert.equal(x.ok, false); return x; };
  assert.equal(no([ren('F1', 1)], { corte: null, hoy: L2 }).texto, '¿De qué fecha es tu archivo?'); assert.match(no([ren('F1', 1)], { corte: '2027-01-04', hoy: L2 }).texto, /ya cargaste uno más nuevo/);
  assert.match(no([ren('F1', 1)], { corte: '2027-01-19', hoy: L2 }).texto, /todavía no llega/); assert.match(no([], { corte: L2, hoy: L2 }).texto, /No encontramos saldos/);
});

test('Cargar dos veces el mismo archivo no mueve nada', () => {
  const d = anota(inicio([ren('F1', 100), ren('F2', 40)]), L1, promesa(30)), r = carga(d, [ren('F1', 100), ren('F2', 40)], L1);
  assert.equal(deuda(r, L1), 140); assert.equal(r.cambios.cobrado.valor, 0); assert.equal(r.cambios.nuevas.valor, 0); assert.equal(r.datos.abonos.length, 0); assert.equal(r.datos.facturas.length, 2);
});

test('Si el archivo nuevo trae solo una parte de la cartera, avisa antes de dar por pagado lo demás', () => {
  const todo = Array.from({ length: 10 }, (_, i) => ren(`F${i}`, 100)), r = carga(inicio(todo), todo.slice(0, 2), L2);
  assert.equal(r.por_revisar.length, 8); assert.ok(r.avisos.some((a) => /Más de la mitad/.test(a)));
});

test('Si deja de venir una sucursal completa, la nombra aunque sea poco de la cartera', () => {
  const de = (i, sucursal, saldo) => ren(`${sucursal[0]}${i}`, saldo, { cliente: `Cliente ${sucursal} ${i}`, sucursal }), norte = Array.from({ length: 6 }, (_, i) => de(i, 'Norte', 1000)), sur = Array.from({ length: 5 }, (_, i) => de(i, 'Sur', 100));
  const r = carga(inicio([...norte, ...sur]), norte, L2); assert.ok(r.avisos.some((a) => /Sur/.test(a) && !/Norte/.test(a)), r.avisos.join(' | '));
  assert.ok(!carga(inicio([...norte, ...sur]), [...norte, ...sur.slice(0, 1)], L2).avisos.some((a) => /Sur/.test(a)), 'con una que venga, no es la sucursal completa');
});

test('El número de cliente manda sobre el nombre: el mismo número es el mismo cliente, y dos números son dos', () => {
  const r = carga(base(), [ren('F1', 100, { cliente: 'Comercial del Sol', numero: '10' }), ren('F2', 200, { cliente: 'COMERCIAL DEL SOL SA DE CV', numero: '10' }), ren('F3', 300, { cliente: 'Comercial del Sol', numero: '11' })], L1), de = (f) => r.datos.facturas.find((x) => x.folio === f).cliente;
  assert.equal(de('F1'), de('F2')); assert.notEqual(de('F1'), de('F3'));
});

test('Un saldo que bajó por una nota de crédito no cuenta como cobro ni cumple la promesa', () => {
  const con = anota(inicio(), L1, promesa(30000)), r = carga(con, [ren('F1', 70000)], L2), v = L.prepara(r.datos, L2), [baja] = L.bajasSinPago(v);
  assert.equal(v.promesas[0].estado, 'cumplida', 'mientras nadie diga otra cosa, bajó porque pagó');
  const n = L.fueNota(r.datos, { abono: baja.abono }); assert.ok(n.ok, n.texto); const w = L.prepara(n.datos, L2);
  assert.notEqual(w.promesas[0].estado, 'cumplida'); assert.equal(L.cartera(w).valor, 70000, 'lo que debe no se mueve'); assert.equal(L.bajasSinPago(w).length, 0);
  assert.equal(L.prepara(L.fueNota(n.datos, { abono: baja.abono, si: false }).datos, L2).promesas[0].estado, 'cumplida', 'y se puede regresar');
});

test('Varias facturas que ya no vinieron se cierran juntas, y si una no se puede no se guarda ninguna', () => {
  const r = carga(inicio([ren('F1', 100), ren('F2', 200), ren('F3', 300)]), [ren('F3', 300)], L2), ids = r.por_revisar.map((x) => x.factura);
  const j = L.cierraRevision(r.datos, { facturas: ids, decision: 'pagada', fecha: V }); assert.ok(j.ok); assert.equal(L.porRevisar(L.prepara(j.datos, L2)).length, 0);
  assert.deepEqual(j.datos.abonos.map((a) => [a.monto, a.fecha]).sort(), [[100, V], [200, V]]);
  const mal = L.cierraRevision(r.datos, { facturas: [ids[0], 'no-existe'], decision: 'pagada' }); assert.equal(mal.ok, false); assert.equal(mal.datos, undefined); assert.equal(L.porRevisar(L.prepara(r.datos, L2)).length, 2, 'los datos de antes no se tocan');
});

test('Una factura posterior al corte que la persona ya tenía no se pierde', () => {
  const d = inicio(); d.facturas.push(fac('NUEVA', '2027-02-14', 900, { fecha: '2027-01-16' }));
  const r = carga(d, [ren('F1', 100000)], '2027-01-14', L2);
  assert.equal(deuda(r), 100900); assert.equal(r.control.cuadra, false); assert.match(r.control.explica[0].que, /es posterior al archivo/); assert.equal(r.por_revisar.length, 0);
});

test('Solo con días de vencido, sin fechas: se calcula el vencimiento desde el corte', () => {
  const r = carga(base(), [{ cliente: 'Cliente A', folio: 'F1', saldo: 100, dias_vencido: 40 }, { cliente: 'Cliente A', folio: 'F2', saldo: 50, dias_vencido: -5 }], L1), v = L.prepara(r.datos, L1);
  assert.deepEqual(v.abiertas.map((f) => [f.folio, f.dias, f.tramo]), [['F1', 40, '31_a_60'], ['F2', -5, 'por_vencer']]);
});

test('La cuenta de «Qué cambió» siempre cierra, con cartera, vencido y todo mezclado', () => {
  const d = anota(inicio([ren('F1', 100), ren('F2', 40), ren('F3', 60), ren('F4', 10, { vence: '2027-01-14' })]), V, { resultado: 'pago', monto: 30, facturas: ['F1'] });
  const r = carga(d, [ren('F1', 75, { importe: 100 }), ren('F3', 65, { importe: 60 }), ren('F4', 10, { vence: '2027-01-14' }), ren('F5', 8, { vence: '2027-01-16' })], L2), k = r.cambios;
  assert.equal(k.cartera_antes, 210); assert.equal(k.cartera.valor, k.cartera_hoy); assert.equal(k.cartera_hoy, deuda(r)); assert.equal(k.vencido.valor, k.vencido_hoy); assert.equal(deuda(r), 158);
  assert.deepEqual(k.cartera.cuenta.partes.map((p) => [p.clave, p.valor]), [['antes', 210], ['nuevas', 8], ['cobrado', -25], ['por_revisar', -40], ['subieron', 5]]);
});

test('Una factura con fecha posterior a hoy se avisa al cargar, y la cuenta de control dice que es ella', () => {
  const r = carga(base(), [ren('A1', 9000), ren('A2', 2000, { fecha: '2027-01-20', vence: '2027-02-19' })], L1); assert.equal(deuda(r, L1), 9000);
  assert.ok(r.avisos.some((a) => a.startsWith('Hay 1 factura por $2,000 con fecha después de hoy: A2. No entra en la cuenta hasta ese día.')), JSON.stringify(r.avisos));
  assert.equal(r.control.cuadra, false); assert.equal(r.control.diferencia, -2000); assert.deepEqual(r.control.explica.map((x) => x.valor), [-2000]); assert.equal(r.control.explica[0].que, 'Factura A2, de Cliente A: trae fecha del miércoles 20 de enero de 2027, después de hoy');
  assert.equal(L.cuadraConArchivo(L.prepara(r.datos, '2027-01-20')).cuadra, true, 'llegado el día, se cuenta sola');
  const dos = carga(base(), [ren('A1', 9000), ren('A2', 2000, { fecha: '2028-01-05', vence: '2028-02-05' }), ren('A3', 500, { fecha: '2027-01-12', vence: '2027-02-11' })], L1); assert.ok(dos.avisos.some((a) => a.startsWith('Hay 2 facturas por $2,500 con fecha después de hoy: A2 y A3. No entran en la cuenta hasta la fecha que trae cada una.')), JSON.stringify(dos.avisos));
});

test('Con saldos a favor, la frase dice cuánto se cuenta y cuánto no', () => {
  const r = carga(base(), [ren('A1', 9000), ren('N1', -1500)], L1); assert.equal(r.control.frase, 'Cuadra con tu archivo: $9,000, sin contar $1,500 de saldos a favor.'); assert.equal(L.cuadraConArchivo(L.prepara(r.datos, L1)).frase, r.control.frase);
});

test('Un archivo incompleto se avisa aunque falten pocas facturas', () => {
  const dos = [{ id: 'a', nombre: 'Cliente A', plazo: 30, sucursal: 'León', vendedor: 'Eva' }, { id: 'b', nombre: 'Cliente B', plazo: 30, sucursal: 'Puebla', vendedor: 'Luis' }, { id: 'd', nombre: 'Cliente D', plazo: 30, sucursal: 'León', vendedor: 'Eva' }], de = (cliente, l, saldo) => l.map((x) => ren(x, saldo, { cliente })), avisos = (antes, luego) => carga(carga(base({ clientes: dos }), antes, L1).datos, luego, L2).avisos.join(' ');
  assert.match(avisos([...de('Cliente A', ['A1', 'A2', 'A3', 'A4'], 50000), ...de('Cliente B', ['B1'], 6000)], de('Cliente B', ['B1'], 6000)), /Más de la mitad de lo que te debían ya no viene en este archivo/);
  const muchas = de('Cliente A', ['A1', 'A2', 'A3', 'A4', 'A5'], 50000); assert.match(avisos([...muchas, ...de('Cliente B', ['B1', 'B2'], 1000)], muchas), /no viene ninguna factura de Puebla/);
  assert.doesNotMatch(avisos([...muchas, ...de('Cliente B', ['B1'], 1000)], muchas), /ninguna factura de/, 'con una sola factura es normal que se haya pagado');
});

test('Si la persona corrige en su sistema la fecha que la app le señaló, la factura se cuenta al volver a cargar', () => {
  // El error de siempre: el año. Se carga, la app avisa, se corrige en el sistema y se carga otra vez el mismo día o la semana que sigue.
  const mal = carga(base({ clientes: [] }), [ren('A1', 9000, { fecha: '2026-12-11' }), { ...ren('B7', 2000), cliente: 'Telas Olmo', fecha: '2028-12-01', vence: '2027-01-05' }], L1);
  for (const [corte, vencido] of [[L1, 11000], [L2, 11000]]) {
    const r = carga(mal.datos, [ren('A1', 9000, { fecha: '2026-12-11' }), { ...ren('B7', 2000), cliente: 'Telas Olmo', fecha: '2026-12-01', vence: '2027-01-05' }], corte), v = L.prepara(r.datos, corte);
    assert.equal(r.control.cuadra, true, corte); assert.equal(deuda(r, corte), 11000); assert.equal(L.vencido(v).valor, vencido); assert.ok(!r.avisos.some((a) => /después de hoy/.test(a)), JSON.stringify(r.avisos)); assert.equal(r.datos.facturas.find((f) => f.folio === 'B7').fecha, '2026-12-01'); assert.equal(r.por_revisar.length, 0);
    assert.equal(r.datos.clientes.find((c) => c.nombre === 'Telas Olmo').plazo, 35, 'el plazo sale de la fecha buena, no de la que venía mal'); assert.equal(r.cambios.nuevas.valor, 2000);
  }
  assert.ok(!(mal.datos.clientes.find((c) => c.nombre === 'Telas Olmo').plazo < 0));
});

test('La fecha corregida también mueve el vencimiento que la app había calculado, y encuentra la factura aunque no traiga folio', () => {
  const clientes = [{ id: 'a', nombre: 'Cliente A', plazo: 30 }], f = (fecha, mas = {}) => [{ cliente: 'Cliente A', folio: 'A2', fecha, importe: 2000, saldo: 2000, ...mas }];
  const uno = carga(carga(base({ clientes }), f('2027-12-01'), L1).datos, f('2026-12-01'), L1); assert.equal(uno.datos.facturas[0].vence, '2026-12-31'); assert.equal(L.vencido(L.prepara(uno.datos, L1)).valor, 2000);
  const sin = (fecha, vence) => f(fecha, { folio: undefined, vence }); let d = carga(base({ clientes }), sin('2027-01-14', '2027-02-13'), L1).datos;
  const dos = carga(d, sin('2027-01-04', '2027-02-03'), L2); assert.equal(dos.datos.facturas.length, 1); assert.equal(dos.control.cuadra, true); assert.equal(deuda(dos), 2000); assert.equal(dos.por_revisar.length, 0);
  const tres = carga(dos.datos, sin('2027-01-04', '2027-02-03'), '2027-01-25'); assert.equal(tres.datos.facturas.length, 1, 'y la reconoce otra vez a la semana'); assert.equal(tres.por_revisar.length, 0); assert.equal(deuda(tres, '2027-01-25'), 2000);
});

test('Si la fecha que llega es posterior a hoy y la que había era buena, se queda la buena y se dice', () => {
  const r = carga(carga(base(), [ren('A1', 9000, { fecha: '2026-12-11' })], L1).datos, [ren('A1', 9000, { fecha: '2028-12-11', vence: '2029-01-10' })], L2), f = r.datos.facturas[0];
  assert.deepEqual([f.fecha, f.vence], ['2026-12-11', '2027-01-10']); assert.equal(r.control.cuadra, true); assert.equal(L.vencido(L.prepara(r.datos, L2)).valor, 9000);
  assert.ok(r.avisos.some((a) => a === 'La factura A1 ahora trae fecha del lunes 11 de diciembre de 2028, después de hoy. Se dejaron las fechas que ya tenía. Corrígela en tu sistema.'), JSON.stringify(r.avisos));
  const buena = carga(carga(base(), [ren('A1', 9000, { fecha: '2026-12-11' })], L1).datos, [ren('A1', 9000, { fecha: '2026-12-01' })], L2); assert.equal(buena.datos.facturas[0].fecha, '2026-12-01', 'entre dos fechas buenas manda la del archivo');
});

test('dos clientes con nombre en otro alfabeto no se juntan, y «1º de Mayo» sigue siendo «1° de Mayo»', () => {
  const l = [['北京贸易有限公司', 100], ['上海电子有限公司', 200], ['한국전자', 300], ['대한무역', 400], ['ガス工業', 500], ['カス工業', 600], ['ТОО Восток', 700], ['Refacciones 1º de Mayo', 800]];
  const suyas = (r) => l.map(([n]) => { const c = r.datos.clientes.filter((x) => x.nombre === n); assert.equal(c.length, 1, n); return r.datos.facturas.filter((f) => f.cliente === c[0].id).map((f) => f.saldo); });
  const r = carga(base({ clientes: [] }), l.map(([cliente, saldo], i) => ren(`F${i}`, saldo, { cliente })), L1);
  assert.deepEqual(suyas(r), l.map(([, s]) => [s]));
  // El segundo lunes: cada factura nueva se va con su cliente, también cuando el sistema escribe «1°» con el signo de grados
  const otra = carga(r.datos, l.flatMap(([cliente, saldo], i) => { const suyo = cliente.replace('º', '°'); return [ren(`F${i}`, saldo, { cliente: suyo }), ren(`G${i}`, saldo + 5, { cliente: suyo })]; }), L2);
  assert.equal(otra.datos.clientes.length, l.length); assert.deepEqual(suyas(otra), l.map(([, s]) => [s, s + 5]));
});
