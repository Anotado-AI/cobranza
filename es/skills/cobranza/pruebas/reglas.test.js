// Las reglas de guia/REGLAS.md con casos hechos a mano. node --test pruebas/
// Calendario de referencia: lunes 4, martes 5, viernes 8 y domingo 10 de enero de 2027.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../motor/logica.js';
import { base, c, fac, revisaCuentas, textos } from './ayuda.js';

const HOY = '2027-01-12';                                    // martes
const hoy = (datos, h = HOY) => L.pantallaHoy(L.prepara(datos, h));

test('5. Promesa cumplida, en parte y rota, con el día de tolerancia', () => {
  // Debe $100,000 y promete $50,000 para el viernes 8.
  const con = (pagos, h) => L.prepara(base({
    facturas: [fac('F1', '2026-12-20', 100000)], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 50000 }],
    abonos: pagos.map(([fecha, monto], i) => ({ id: `x${i}`, factura: 'F1', fecha, monto, origen: 'capturado' })),
  }), h).promesas[0];
  assert.equal(con([], '2027-01-08').estado, 'vigente', 'el mismo día todavía puede pagar');
  assert.equal(con([], '2027-01-09').estado, 'rota');
  assert.equal(con([['2027-01-08', 50000]], '2027-01-09').estado, 'cumplida');
  assert.equal(con([['2027-01-09', 50000]], '2027-01-12').estado, 'cumplida', 'un día después todavía cuenta');
  assert.equal(con([['2027-01-10', 50000]], '2027-01-12').estado, 'rota', 'dos días después ya no');
  assert.equal(con([['2027-01-06', 60000]], '2027-01-07').estado, 'cumplida', 'pagó de más y antes');
  const parte = con([['2027-01-08', 20000]], '2027-01-12');
  assert.equal(parte.estado, 'en_parte'); assert.equal(parte.pagadoC, c(20000)); assert.equal(parte.pendienteC, c(30000));
  assert.equal(con([['2027-01-05', 20000], ['2027-01-09', 30000]], '2027-01-12').estado, 'cumplida', 'dos pagos que juntos dan lo prometido');
});

test('Lo que faltó de una promesa cumplida en parte vuelve a la lista como promesa rota, por ese resto', () => {
  const p = hoy(base({ facturas: [fac('F1', '2026-12-20', 100000)], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 50000 }], abonos: [{ id: 'x', factura: 'F1', fecha: '2027-01-08', monto: 20000, origen: 'capturado' }] }));
  assert.equal(p.lista[0].motivo, 'promesa_rota'); assert.equal(p.lista[0].monto.valor, 30000); assert.equal(p.lista[0].detalle, 'Pagó $20,000 de $50,000.');
  assert.equal(p.lista[0].tambien.vencido.valor, 50000, 'los otros $50,000 de la factura no estaban prometidos, pero también están vencidos');
});

test('Un pago cuenta para una sola promesa', () => {
  // Promete $200 para el 8 y, el día 7, otros $212 para el 22. Llegan $200 el día 8.
  const v = L.prepara(base({
    facturas: [fac('F1', '2026-12-01', 412)], abonos: [{ id: 'x', factura: 'F1', fecha: '2027-01-08', monto: 200, origen: 'capturado' }],
    promesas: [{ id: 'p1', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 200 }, { id: 'p2', cliente: 'a', facturas: ['F1'], hecha: '2027-01-07', para: '2027-01-22', monto: 212 }],
  }), '2027-01-25');
  assert.deepEqual(v.promesas.map((p) => [p.id, p.estado]), [['p1', 'cumplida'], ['p2', 'rota']]);
  assert.equal(v.cumplimiento('a').texto, 'cumplió 1 de 2');
});

test('«Te deposito una parte ahorita y el resto el viernes»: el abono de antes no cuenta para la promesa del resto', () => {
  // Debe $94,000. Promete los $47,100 que quedan después de abonar $46,900 dos días antes.
  const datos = base({ facturas: [fac('F1', '2026-12-20', 94000)], abonos: [{ id: 'x', factura: 'F1', fecha: '2027-01-12', monto: 46900, origen: 'capturado' }], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-11', para: '2027-01-15', monto: 47100 }] });
  assert.equal(L.prepara(datos, '2027-01-13').promesas[0].pendienteC, c(47100));
  assert.equal(L.prepara(datos, '2027-01-18').promesas[0].estado, 'rota');
});

test('Un acuerdo en dos pagos sobre la misma factura: el que faltó se reclama aunque el otro siga vigente', () => {
  const con = (h, abonos = [], mas = []) => { const v = L.prepara(base({
    facturas: [fac('F1', '2026-12-20', 27330)], abonos: abonos.map(([fecha, monto], i) => ({ id: `x${i}`, factura: 'F1', fecha, monto, origen: 'capturado' })),
    promesas: [{ id: 'p1', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 15000 }, { id: 'p2', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-15', monto: 12330 }, ...mas],
  }), h); const p = L.pantallaPromesas(v), x = L.pantallaHoy(v).lista[0]; return [x?.motivo, x?.monto.valor, p.vencidas.map((q) => q.pendiente), p.esta_semana.map((q) => q.pendiente)]; };
  assert.deepEqual(con('2027-01-12'), ['promesa_rota', 15000, [15000], [12330]], 'faltó el primero');
  assert.deepEqual(con('2027-01-12', [['2027-01-08', 15000]]), ['confirmar_promesa', 12330, [], [12330]], 'llegó el primero');
  assert.deepEqual(con('2027-01-12', [['2027-01-08', 5000]]), ['promesa_rota', 10000, [10000], [12330]], 'llegó una parte del primero');
  assert.deepEqual(con('2027-01-18', [['2027-01-08', 15000]]), ['promesa_rota', 12330, [12330], []], 'faltó el segundo');
  assert.deepEqual(con('2027-01-18'), ['promesa_rota', 27330, [12330, 15000], []], 'faltaron los dos');
  assert.deepEqual(con('2027-01-12', [], [{ id: 'p3', cliente: 'a', facturas: ['F1'], hecha: '2027-01-11', para: '2027-01-14', monto: 15000 }])[2], [], 'un acuerdo posterior la cubre');
});

test('Una nota de crédito baja la promesa, y una factura cancelada la deja sin efecto', () => {
  const f = fac('F1', '2026-12-20', 0, { importe: 1000, estado: 'pagada', pagada: '2027-01-08' });
  const v = L.prepara(base({ facturas: [f], notas_credito: [{ factura: 'F1', fecha: '2027-01-07', monto: 100 }], abonos: [{ factura: 'F1', fecha: '2027-01-08', monto: 900, origen: 'archivo' }], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 1000 }] }), HOY);
  assert.equal(v.promesas[0].estado, 'cumplida', 'pagó los $900 que quedaron');
  const w = L.prepara(base({ facturas: [{ ...f, estado: 'cancelada' }], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 1000 }] }), HOY);
  assert.equal(w.promesas[0].estado, 'sin_efecto'); assert.equal(w.cumplimiento('a').de, 0);
});

test('6. Pronóstico: lo que vence en domingo y en lunes cae en la semana correcta', () => {
  const llega = L.pantallaPronostico(L.prepara(base({ facturas: [fac('DOM', '2027-01-17', 100), fac('LUN', '2027-01-18', 200), fac('DOM8', '2027-03-07', 400), fac('LUN9', '2027-03-08', 800)] }), HOY));
  assert.equal(llega.semanas[0].desde, '2027-01-11'); assert.equal(llega.semanas[0].hasta, '2027-01-17');
  assert.equal(llega.semanas[0].entra.valor, 100); assert.equal(llega.semanas[1].entra.valor, 200);
  assert.equal(llega.semanas[7].entra.valor, 400, 'el domingo de la semana ocho todavía entra'); assert.equal(llega.despues.valor, 800, 'el lunes siguiente ya no');
  assert.ok(llega.cuadre.cuadra);
});

test('La semana empieza en lunes sin importar qué día se abre la app', () => {
  for (const h of ['2027-01-11', '2027-01-13', '2027-01-17']) assert.equal(L.pantallaPronostico(L.prepara(base({ facturas: [fac('X', '2027-02-01', 1)] }), h)).semanas[0].desde, '2027-01-11', h);
});

const pagadas = (cliente, dias) => dias.map(([d, importe], i) => ({ id: `${cliente}-${i}`, folio: `${cliente}-${i}`, cliente, fecha: '2026-10-01', vence: '2026-10-31', importe, saldo: 0, estado: 'pagada', pagada: L.masDias('2026-10-01', d) }));

test('A cuántos días paga: promedio pesado por monto. El retraso es eso menos su plazo', () => {
  // (40×100 + 50×100 + 70×200) / 400 = 23,000 / 400 = 57.5, que se redondea a 58
  const k = L.prepara(base({ facturas: pagadas('a', [[40, 100], [50, 100], [70, 200]]) }), HOY).costumbre('a');
  assert.deepEqual([k.paga_a, k.plazo, k.retraso, k.origen], [58, 30, 28, 'propia']);
});

test('7. Con menos de tres facturas pagadas usa su plazo más el retraso promedio de la cartera', () => {
  const clientes = [{ id: 'a', nombre: 'A', plazo: 30 }, { id: 'b', nombre: 'B', plazo: 45 }];
  // La cartera se atrasa (10×100 + 20×100 + 30×200 + 0×100) / 500 = 18 días. La pagada de B pesa en ese promedio.
  const v = L.prepara(base({ clientes, facturas: [...pagadas('a', [[40, 100], [50, 100], [60, 200]]), ...pagadas('b', [[30, 100]])] }), HOY), k = v.costumbre('b');
  assert.deepEqual([k.paga_a, k.retraso, k.origen], [63, 18, 'cartera']);
  assert.equal(L.prepara(base(), HOY).costumbre('a').paga_a, 30, 'sin ninguna pagada, su plazo');
  assert.match(L.fichaCliente(v, 'b').costumbre.texto, /Todavía no tiene suficientes pagos/);
});

test('Las pagadas hace más de 12 meses no cuentan', () => {
  const f = (id, pagada) => ({ ...pagadas('a', [[40, 100]])[0], id, pagada });
  const v = (viejas) => L.prepara(base({ facturas: ['1', '2', '3'].map((id) => f(id, viejas)) }), HOY).costumbre('a').origen;
  assert.equal(v('2026-01-12'), 'propia', 'justo 365 días'); assert.equal(v('2026-01-11'), 'sin_historia');
});

// ---------------------------------------------------------------- la lista de hoy

const seis = () => {
  const cl = ['rota2', 'rota1', 'hoy', 'olvidado', 'semana', 'aclara', 'atraso'], f = (id, vence, saldo) => fac(`F-${id}`, vence, saldo, { cliente: id });
  return base({
    clientes: cl.map((id) => ({ id, nombre: id, plazo: 30 })),
    facturas: [f('rota2', '2026-12-28', 10), f('rota1', '2026-12-28', 999), f('hoy', HOY, 50), f('olvidado', '2026-12-10', 60), f('semana', '2027-01-04', 70), f('aclara', '2026-12-20', 80), f('atraso', '2027-01-02', 90)],
    promesas: [['rota2', '2026-12-28', '2026-12-30', 10], ['rota2', '2027-01-04', '2027-01-08', 10], ['rota1', '2027-01-04', '2027-01-08', 999], ['semana', '2027-01-08', '2027-01-17', 70]].map(([cliente, hecha, para, monto], i) => ({ id: `p${i}`, cliente, facturas: [`F-${cliente}`], hecha, para, monto })),
    aclaraciones: [{ id: 'ac', factura: 'F-aclara', cliente: 'aclara', abierta: '2027-01-02', cerrada: null, motivo: 'Faltó una tarima', responsable: 'Martín' }],
  });
};

test('Los seis escalones salen en su orden, y primero quien rompió más promesas aunque deba menos', () => {
  const p = hoy(seis());
  assert.deepEqual(p.lista.map((x) => [x.cliente, x.motivo, x.accion]), [
    ['rota2', 'promesa_rota', 'llamar'], ['rota1', 'promesa_rota', 'llamar'], ['hoy', 'vence_hoy', 'recordatorio'], ['olvidado', 'sin_gestion', 'llamar'],
    ['semana', 'confirmar_promesa', 'confirmar'], ['aclara', 'aclaracion', 'resolver'], ['atraso', 'primer_atraso', 'recordatorio_amable'],
  ]);
  assert.equal(p.total.valor, 10 + 999 + 50 + 60 + 70 + 90); assert.equal(p.en_aclaracion.valor, 80); assert.equal(p.por_buscar.valor, 1359);
  assert.equal(p.frase, 'Hoy toca buscar a siete clientes por $1,359.');
});

test('Los límites de cada escalón', () => {
  const uno = (facturas, mas) => hoy(base({ facturas, ...mas })).lista[0]?.motivo ?? null, g = (fecha) => ({ gestiones: [{ cliente: 'a', fecha }] });
  assert.equal(uno([fac('F', '2026-12-13', 1)], g('2026-12-20')), null, '30 días de vencido y ya se le buscó después: no entra');
  assert.equal(uno([fac('F', '2026-12-12', 1)], g('2026-12-29')), 'sin_gestion', '31 días y 14 sin gestión');
  assert.equal(uno([fac('F', '2026-12-12', 1)], g('2026-12-30')), null, '31 días y 13 sin gestión');
  assert.equal(uno([fac('F', '2027-01-02', 1)]), 'primer_atraso', '10 días de atraso de alguien puntual'); assert.equal(uno([fac('F', '2027-01-03', 1)]), null, '9 días');
  assert.equal(uno([fac('F', '2027-01-02', 1)], g('2027-01-02')), 'primer_atraso', 'el recordatorio del día que venció no cuenta como buscarlo'); assert.equal(uno([fac('F', '2027-01-02', 1)], g('2027-01-03')), null);
  // Quien suele tardarse 12 días entra hasta los 22 de vencido.
  const lento = pagadas('a', [[42, 1], [42, 1], [42, 1]]);
  assert.equal(uno([...lento, fac('F', '2026-12-22', 1)]), null, '21 días'); assert.equal(uno([...lento, fac('F', '2026-12-21', 1)]), 'primer_atraso', '22 días');
});

test('Prometió para hoy va en «Vence hoy», y quien lleva el abogado no sale', () => {
  const p = { promesas: [{ id: 'p', cliente: 'a', facturas: ['F'], hecha: '2027-01-08', para: HOY, monto: 40 }], facturas: [fac('F', '2026-12-20', 100)] };
  const x = hoy(base(p)).lista[0];
  assert.deepEqual([x.motivo, x.monto.valor, x.titulo, x.caso], ['vence_hoy', 40, 'Prometió pagar hoy', 'promesa_de_hoy']);
  const q = hoy(base({ ...p, clientes: [{ id: 'a', nombre: 'A', plazo: 30, con_abogado: true }] }));
  assert.equal(q.lista.length, 0); assert.equal(q.del_vencido.cuenta.partes[0].clave, 'abogado');
});

test('Un cliente con varios motivos sale una vez, con el monto de su escalón más alto', () => {
  const p = hoy(base({ facturas: [fac('F1', '2026-12-01', 500), fac('F2', HOY, 30)], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 200 }] }));
  assert.equal(p.lista.length, 1); assert.equal(p.lista[0].monto.valor, 200); assert.equal(p.lista[0].tambien.vencido.valor, 300);
});

test('10. Con más de doce, las demás pasan a «Después» y la frase suma solo las de hoy', () => {
  const ids = Array.from({ length: 15 }, (_, i) => `c${String(i).padStart(2, '0')}`);
  const p = hoy(base({ clientes: ids.map((id) => ({ id, nombre: id, plazo: 30 })), facturas: ids.map((id, i) => fac(`F-${id}`, HOY, 1000 - i, { cliente: id })) }));
  assert.equal(p.lista.length, 12); assert.deepEqual(p.despues.map((x) => [x.cliente, x.lugar]), [['c12', 13], ['c13', 14], ['c14', 15]]);
  assert.equal(p.total.valor, 12 * 1000 - 66); assert.equal(p.frase, 'Hoy toca buscar a doce clientes por $11,934.');
});

test('Empates: mismo escalón y mismo monto salen siempre en el mismo orden', () => {
  const f = [['b', 5], ['c', 5], ['a', 5]].map(([id, m]) => fac(`F-${id}`, HOY, m, { cliente: id })), clientes = ['c', 'a', 'b'].map((id) => ({ id, nombre: id, plazo: 0 }));
  assert.deepEqual(hoy(base({ clientes, facturas: f })).lista.map((x) => x.cliente), ['a', 'b', 'c']);
  assert.deepEqual(hoy(base({ clientes: [...clientes].reverse(), facturas: [...f].reverse() })).lista.map((x) => x.cliente), ['a', 'b', 'c']);
});

// ---------------------------------------------------------------- la frase

test('La frase dice a cuántos buscar, cuánto deben, qué parte ya se venció y cuál es el pago más dudoso', () => {
  const clientes = ['a', 'b'].map((id) => ({ id, nombre: `Cliente ${id.toUpperCase()}`, plazo: 0 })), de = (facturas, mas = {}) => hoy(base({ clientes, facturas, ...mas })), F = (id, vence, saldo, cliente) => fac(id, vence, saldo, { cliente });
  const uno = de([F('F1', HOY, 700, 'a')]); assert.deepEqual([uno.frase, uno.frase_vencido], ['Hoy toca buscar a un cliente por $700.', 'Vence hoy.']);
  const dos = de([F('F1', '2026-11-01', 700, 'a'), F('F2', HOY, 300, 'b')]); assert.deepEqual([dos.frase, dos.frase_vencido, dos.frase_dudoso], ['Hoy toca buscar a dos clientes por $1,000.', 'De eso, $700 ya se vencieron y $300 vencen hoy.', null]);
  assert.equal(de([F('F1', '2026-11-01', 700, 'a'), F('F2', '2026-11-02', 300, 'b')]).frase_vencido, 'Todo eso ya se venció.'); assert.equal(de([F('F1', '2027-02-01', 700, 'a')]).frase, 'Hoy no hay a quién buscar.');
  // B cumplió una de tres: es el más dudoso aunque deba menos.
  const p = (id, para, factura) => ({ id, cliente: 'b', facturas: [factura], hecha: '2026-12-01', para, monto: 300 }), rompe = de([F('F1', '2026-11-01', 700, 'a'), F('F2', '2026-11-02', 300, 'b'), { ...F('F0', '2026-11-02', 0, 'b'), importe: 300, estado: 'pagada', pagada: '2026-12-05' }], { abonos: [{ id: 'x', factura: 'F0', fecha: '2026-12-05', monto: 300 }], promesas: [p('p0', '2026-12-05', 'F0'), p('p1', '2026-12-10', 'F2'), { ...p('p2', '2027-01-08', 'F2'), hecha: '2027-01-04' }] });
  assert.equal(rompe.frase_dudoso, 'El pago más dudoso es el de Cliente B, de $300: ha cumplido 1 de sus 3 promesas.');
});

test('Con uno solo, las frases van en singular', () => {
  // Tres facturas de contado que pagó al día siguiente, y una promesa que no cumplió
  const f = ['2026-11-02', '2026-11-09', '2026-11-16'].map((d, i) => fac(`P${i}`, d, 100, { fecha: d, saldo: 0, estado: 'pagada', pagada: L.masDias(d, 1) })), v = L.prepara(base({ facturas: [...f, fac('F1', '2027-01-02', 100)], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-03', para: '2027-01-08', monto: 100 }] }), HOY);
  assert.match(L.fichaCliente(v, 'a').costumbre.texto, /^Paga al día siguiente y su plazo es de/);
  assert.match(L.pantallaPromesas(v).cumplimiento.texto, /se venció una promesa y no se cumplió\.$/);
});

// ---------------------------------------------------------------- anotar

test('Cada resultado saca al cliente de la lista y mueve la cuenta de la semana', () => {
  const clientes = ['a', 'b'].map((id) => ({ id, nombre: id, plazo: 0 })), d0 = base({ corte: '2027-01-11', clientes, facturas: [fac('F1', HOY, 700, { cliente: 'a' }), fac('F2', HOY, 300, { cliente: 'b' })] });
  const tras = (x) => { const r = L.anota(d0, HOY, { cliente: 'a', ...x }); assert.ok(r.ok, r.texto); const p = hoy(r.datos); assert.deepEqual(p.lista.map((y) => y.cliente), ['b']); assert.deepEqual(p.avance, { hechas: 1, de: 2 }); revisaCuentas(p); return p; };
  assert.equal(tras({ resultado: 'no_contesto' }).total.valor, 1000, 'no contestar no quita el dinero de la semana');
  assert.equal(tras({ resultado: 'pago', monto: 700 }).total.valor, 1000); assert.equal(tras({ resultado: 'pago', monto: 200 }).total.valor, 500, 'pagó $200 y los otros $500 ya no se cuentan');
  assert.equal(tras({ resultado: 'prometio', para: '2027-01-15', monto: 700 }).total.valor, 1000);
  const lejos = tras({ resultado: 'prometio', para: '2027-01-20', monto: 700 });
  assert.equal(lejos.total.valor, 300); assert.equal(lejos.frase, 'Ya buscaste a uno. Falta un cliente por $300.'); assert.equal(lejos.hechas[0].texto, 'Prometió $700 para el miércoles 20 de enero');
  assert.equal(tras({ resultado: 'pidio_aclaracion', motivo: 'Faltó una caja' }).total.valor, 300);
  assert.deepEqual(d0.gestiones, [], 'no toca los datos que recibió');
});

test('Al día siguiente, quien no contestó vuelve a salir si su promesa sigue rota', () => {
  const d = base({ facturas: [fac('F1', '2026-12-20', 100)], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 100 }] }), r = L.anota(d, HOY, { cliente: 'a', resultado: 'no_contesto' });
  assert.equal(hoy(r.datos).lista.length, 0); assert.equal(hoy(r.datos, '2027-01-13').lista[0].motivo, 'promesa_rota');
});

test('Anotar pide lo que falta y no acepta cifras imposibles', () => {
  const d = base({ facturas: [fac('F1', HOY, 100)] }), falta = (x) => L.anota(d, HOY, { cliente: 'a', ...x }).falta;
  assert.equal(falta({ resultado: 'prometio', monto: 50 }), 'para'); assert.equal(falta({ resultado: 'prometio', para: '2027-01-15' }), 'monto'); assert.equal(falta({ resultado: 'prometio', para: '2027-01-11', monto: 5 }), 'para');
  assert.equal(falta({ resultado: 'pago', monto: 0 }), 'monto'); assert.equal(falta({ resultado: 'pago', monto: 101 }), 'monto'); assert.equal(falta({ resultado: 'pidio_aclaracion', motivo: ' ' }), 'motivo'); assert.equal(L.anota(d, HOY, { cliente: 'zz', resultado: 'otro' }).falta, 'cliente');
});

test('Un pago cubre primero lo que se cobraba y después lo más viejo', () => {
  const d = base({ facturas: [fac('F1', '2027-01-02', 100), fac('F2', HOY, 50), fac('F3', '2027-02-01', 80)] }), r = L.anota(d, HOY, { cliente: 'a', resultado: 'pago', monto: 200 });
  assert.deepEqual(r.nuevos.abonos.map((a) => [a.factura, a.monto]), [['F2', 50], ['F1', 100], ['F3', 50]]);
  assert.equal(L.prepara(r.datos, HOY).abiertas.length, 1);
});

test('Cambiar la fecha de una promesa antes de que venza la reemplaza; prometer en dos partes no', () => {
  const d = base({ facturas: [fac('F1', '2026-12-20', 100)], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-08', para: '2027-01-14', monto: 100 }] });
  const cambia = L.prepara(L.anota(d, HOY, { cliente: 'a', resultado: 'prometio', para: '2027-01-22', monto: 100 }).datos, '2027-01-18');
  assert.deepEqual(cambia.promesas.map((p) => p.estado), ['reemplazada', 'vigente']); assert.equal(cambia.cumplimiento('a').de, 0);
  const d2 = { ...d, promesas: [{ ...d.promesas[0], monto: 40 }] }, dos = L.prepara(L.anota(d2, HOY, { cliente: 'a', resultado: 'prometio', para: '2027-01-22', monto: 60 }).datos, HOY);
  assert.deepEqual(dos.promesas.map((p) => [p.estado, p.pendienteC / 100]), [['vigente', 40], ['vigente', 60]]);
  const llega = L.pantallaPronostico(dos); assert.deepEqual(llega.semanas.slice(0, 2).map((s) => s.prometido.valor), [40, 60]);
});

test('Dos promesas por lo mismo: si pagó todo a tiempo no queda ninguna rota, y nadie debe más de lo que faltaba', () => {
  // Debe $100. Prometió $100 para el jueves 14 y después $100 para el viernes 15: el mismo dinero anotado dos veces
  const d = (monto, fecha) => L.prepara(base({ facturas: [fac('F1', '2026-12-20', 100, { saldo: 100 - monto })], abonos: monto ? [{ id: 'x', factura: 'F1', fecha, monto, origen: 'archivo' }] : [],
    promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: HOY, para: '2027-01-14', monto: 100 }, { id: 'q', cliente: 'a', facturas: ['F1'], hecha: '2027-01-13', para: '2027-01-15', monto: 100 }] }), '2027-01-18'), ve = (v) => v.promesas.map((p) => [p.estado, p.faltaC / 100]);
  assert.deepEqual(ve(d(100, '2027-01-15')), [['cumplida', 0], ['cumplida', 0]]);
  assert.deepEqual(ve(d(60, '2027-01-14')), [['en_parte', 40], ['rota', 40]], 'pagó $60: cuentan para la que vence antes, y a las dos les faltan los $40 que debe, no $100');
  assert.deepEqual(ve(d(100, '2027-01-16')), [['rota', 100], ['cumplida', 0]], 'el sábado ya es tarde para la del jueves y a tiempo para la del viernes');
  assert.deepEqual(ve(d(0)), [['rota', 100], ['rota', 100]]);
});

test('Si paga una parte y promete el resto el mismo día, ese pago no se cuenta para la promesa', () => {
  let d = base({ facturas: [fac('F1', '2026-12-20', 100)] });
  d = L.anota(d, HOY, { cliente: 'a', resultado: 'pago', monto: 30 }).datos; d = L.anota(d, HOY, { cliente: 'a', resultado: 'prometio', para: '2027-01-15', monto: 70 }).datos;
  assert.equal(L.prepara(d, HOY).promesas[0].pendienteC, c(70)); assert.equal(hoy(d).hechas[0].espera, 100);
  assert.equal(L.prepara(d, '2027-01-18').promesas[0].estado, 'rota');
});

// ---------------------------------------------------------------- pronóstico

test('«¿Y si se atrasan?» recorre una semana y saca las promesas de quien casi no cumple', () => {
  const rota = (i, estado) => ({ id: `v${i}`, cliente: 'a', facturas: ['VIEJA'], hecha: `2026-12-0${i}`, para: `2026-12-0${i + 1}`, monto: 10 });
  const d = (cuantas) => base({
    clientes: [{ id: 'a', nombre: 'A', plazo: 0 }, { id: 'b', nombre: 'B', plazo: 0 }],
    facturas: [fac('VIEJA', '2026-12-01', 5), fac('F1', '2027-01-04', 100), fac('F2', '2027-01-20', 300, { cliente: 'b' }), fac('F3', '2027-03-04', 7, { cliente: 'b' })],
    promesas: [...[1, 3, 5].slice(0, cuantas).map((i) => rota(i)), { id: 'nueva', cliente: 'a', facturas: ['F1'], hecha: '2027-01-11', para: '2027-01-15', monto: 100 }],
  });
  const normal = L.pantallaPronostico(L.prepara(d(3), HOY)), tarde = L.pantallaPronostico(L.prepara(d(3), HOY), { se_atrasan: true }), dos = L.pantallaPronostico(L.prepara(d(2), HOY), { se_atrasan: true });
  assert.deepEqual(normal.semanas.map((s) => s.entra.valor), [100, 300, 0, 0, 0, 0, 0, 7]); assert.equal(normal.sin_fecha.valor, 5);
  assert.deepEqual(tarde.semanas.map((s) => s.entra.valor), [0, 0, 300, 0, 0, 0, 0, 0]); assert.equal(tarde.sin_fecha.valor, 105); assert.equal(tarde.despues.valor, 7); assert.equal(tarde.dudosas[0].cumplio, 'cumplió 0 de 3');
  assert.equal(dos.semanas[0].prometido.valor, 100, 'con dos promesas todavía no hay historia para dudar, y conserva su fecha'); [normal, tarde, dos].forEach((x) => assert.ok(x.cuadre.cuadra));
});

// ---------------------------------------------------------------- resumen

test('Los tramos de antigüedad se parten donde deben', () => {
  const dias = [0, 1, 30, 31, 60, 61, 90, 91], v = L.prepara(base({ facturas: dias.map((d, i) => fac(`F${d}`, L.masDias(HOY, -d), 2 ** i)) }), HOY);
  assert.deepEqual(L.resumenDirector(v).tramos.map((t) => t.monto.valor), [1, 6, 24, 96, 128]); assert.equal(L.vencido(v).valor, 254);
});

test('Quien pagó una parte de lo que prometió no sale como que no pagó', () => {
  const con = (pagado) => L.prepara(base({ facturas: [fac('F', '2027-01-01', 1000 - pagado, { importe: 1000 })], promesas: [{ id: 'p', cliente: 'a', facturas: ['F'], hecha: '2027-01-05', para: '2027-01-10', monto: 1000 }], abonos: pagado ? [{ id: '1', factura: 'F', fecha: '2027-01-09', monto: pagado, origen: 'archivo' }] : [] }), HOY);
  const parte = con(600), nada = con(0), t = (v) => L.pantallaHoy(v).lista[0].titulo;
  assert.match(t(parte), /^Prometió para el .* y pagó una parte$/); assert.match(t(nada), /^Prometió para el .* y no pagó$/);
  assert.equal(L.pantallaPromesas(parte).cumplimiento.texto, 'En los últimos 30 días se venció una promesa y se cumplió en parte.'); assert.equal(L.pantallaPromesas(nada).cumplimiento.texto, 'En los últimos 30 días se venció una promesa y no se cumplió.');
  assert.equal(parte.cumplimiento('a').frase, 'Cumplió en parte la única promesa que ha hecho.'); assert.equal(nada.cumplimiento('a').frase, 'No cumplió la única promesa que ha hecho.');
});

test('A quien lleva el abogado no se le escribe un cobro', () => {
  const plantillas = { casos: { sin_gestion: { whatsapp: '{monto}' }, primer_atraso: { whatsapp: '{monto}' } } }, de = (con_abogado) => L.mensaje(L.prepara(base({ clientes: [{ id: 'a', nombre: 'A', plazo: 30, con_abogado }], facturas: [fac('F', '2026-12-01', 900)] }), HOY), 'a', { plantillas });
  assert.equal(de(false).texto, '$900'); assert.equal(de(true).texto, null); assert.match(de(true).vacio.titulo, /abogado/);
});

test('Preocupa lo que se salió de la costumbre, la promesa rota y la aclaración vieja, sin contar dos veces una factura ni lo del abogado', () => {
  const clientes = ['a', 'b', 'w', 'x', 'y', 'z'].map((id) => ({ id, nombre: id.toUpperCase(), plazo: 30, con_abogado: id === 'z' }));
  const r = L.riesgos(L.prepara(base({ clientes, facturas: [fac('F1', '2026-10-01', 100), fac('F2', '2027-01-06', 40), fac('F3', '2027-01-05', 900, { cliente: 'b' }), fac('F4', '2027-01-02', 70, { cliente: 'x' }), fac('F5', '2026-12-20', 60, { cliente: 'y' }), fac('F6', '2026-06-20', 500, { cliente: 'z' }), fac('F7', '2026-12-20', 5, { cliente: 'w' })],
    promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-08', monto: 100 }, { id: 'q', cliente: 'a', facturas: ['F2'], hecha: '2027-01-05', para: '2027-01-08', monto: 40 }], aclaraciones: [{ id: 'c', factura: 'F5', cliente: 'y', abierta: '2026-12-01', motivo: 'Faltó una caja', responsable: null }] }), HOY));
  assert.deepEqual(r.map((x) => [x.cliente, x.monto.valor]), [['a', 140], ['x', 70], ['y', 60]], 'b lleva siete días: todavía no preocupa. w debe menos del 1% de lo vencido');
  assert.equal(r[0].por_que, 'No ha cumplido ninguna de sus 2 promesas.'); assert.equal(r[1].por_que, 'Lleva 10 días de vencido.'); assert.equal(r[2].por_que, 'Su aclaración lleva 42 días abierta.');
});

// ---------------------------------------------------------------- orillas

test('9. Sin clientes, sin promesas y sin vencido: cada pantalla dice qué falta y qué hacer', () => {
  const pantallas = (d) => { const v = L.prepara(d, HOY); return { hoy: L.pantallaHoy(v), clientes: L.pantallaClientes(v), promesas: L.pantallaPromesas(v), pronostico: L.pantallaPronostico(v), resumen: L.resumenDirector(v) }; };
  for (const [k, p] of Object.entries(pantallas({}))) { assert.ok(p.vacio?.titulo && p.vacio.que_hacer, `${k} sin nada`); revisaCuentas(p); }
  const alCorriente = pantallas(base({ facturas: [fac('F', '2027-01-20', 100)] }));
  assert.equal(alCorriente.hoy.vacio.titulo, 'Hoy no hay a quién buscar'); assert.match(alCorriente.hoy.vacio.que_hacer, /Cliente A.*\$100 el miércoles 20 de enero/); assert.equal(alCorriente.promesas.vacio.titulo, 'Todavía no hay promesas'); assert.equal(alCorriente.pronostico.vacio, undefined);
  const pagado = pantallas(base({ facturas: pagadas('a', [[30, 100]]) }));
  assert.match(pagado.hoy.vacio.que_hacer, /Nadie te debe nada/); assert.equal(pagado.pronostico.vacio.titulo, 'No hay nada por cobrar'); assert.equal(pagado.resumen.frase, 'Nadie nos debe nada.');
  assert.ok(L.fichaCliente(L.prepara(base(), HOY), 'a').vacio); assert.ok(L.fichaCliente(L.prepara(base(), HOY), 'nadie').vacio);
});

test('Datos incompletos: no truena, avisa y no inventa', () => {
  const v = L.prepara({ facturas: [{ id: '1', cliente: 'nuevo', saldo: 10 }, { id: '2', cliente: 'nuevo', fecha: '2027-01-01', saldo: 0, estado: 'abierta' }, { id: '3', cliente: 'nuevo', vence: '2027-01-01', saldo: -50 }], corte: '2027-01-11' }, HOY);
  assert.equal(L.cartera(v).valor, 10, 'los ceros y los saldos a favor no suman'); assert.ok(v.problemas.some((p) => /favor/.test(p.que)) && v.problemas.some((p) => /fecha/.test(p.que)));
  [L.pantallaHoy, L.pantallaPromesas, L.pantallaPronostico, L.resumenDirector, L.pantallaClientes].forEach((f) => revisaCuentas(f(v))); assert.throws(() => L.prepara({}, 'ayer'), /no se entiende/);
});

// ---------------------------------------------------------------- formato

test('Pesos, fechas y listas', () => {
  assert.deepEqual([L.pesos(1790800), L.pesos(-0.2), L.pesos(1234.5), L.pesosExactos(495370.54), L.pesosExactos(1000), L.pesosExactos(0.05)], ['$1,790,800', '$0', '$1,235', '$495,370.54', '$1,000', '$0.05']);
  assert.deepEqual([L.millones(38440851.69), L.millones(1000000), L.millones(999999), L.millones(715000)], ['$38.4 millones', '$1.0 millón', '$1.0 millón', '$715,000']);
  assert.deepEqual([L.fechaCorta('2026-12-22'), L.fechaLarga('2026-12-22'), L.cuando('2026-12-25', '2026-12-22'), L.cuando('2026-12-28', '2026-12-22'), L.cuando('2026-12-21', '2026-12-22')], ['mar 22 dic', 'martes 22 de diciembre', 'el viernes', 'el lunes 28 de diciembre', 'ayer']);
  assert.deepEqual([L.aDia('2027-02-29'), L.aDia('22/12/2026'), L.aDia(null)], [null, null, null]); assert.equal(L.masDias('2028-02-28', 1), '2028-02-29');
  assert.deepEqual([L.enLista(['a', 'b', 'c']), L.enLista(['a', 'Industrias']), L.enLista(['a', 'Hielo']), L.enLista(['a', 'Óptica'], 'o')], ['a, b y c', 'a e Industrias', 'a y Hielo', 'a u Óptica']);
});

test('Un abono antes de la fecha no se come la promesa si lo que queda a deber es lo prometido, aunque sobre o falte un peso', () => {
  // Debe $100,000. Promete $60,000 para el viernes 15 y el miércoles deposita lo demás.
  const con = (antes, h) => L.prepara(base({ facturas: [fac('F1', '2026-12-20', 100000, { saldo: 100000 - antes })], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-11', para: '2027-01-15', monto: 60000 }], abonos: [{ id: 'x', factura: 'F1', fecha: '2027-01-13', monto: antes, origen: 'archivo' }] }), h).promesas[0];
  for (const m of [40000, 39999.5, 40000.4]) { assert.equal(con(m, '2027-01-14').estado, 'vigente', String(m)); assert.ok(con(m, '2027-01-14').pendienteC >= c(59999), String(m)); assert.equal(con(m, '2027-01-18').estado, 'rota', String(m)); }
  assert.equal(con(30000, '2027-01-14').faltaC, c(30000), 'si queda a deber más de lo prometido, el abono sí es de la promesa');
});

test('Si prometió una parte y luego el resto, el pago cuenta para la que vence antes', () => {
  // Debe $412,000. Promete $200,000 para el 15 y después el resto para el 29, con un monto que no es exacto.
  for (const resto of [212000, 210000]) {
    const v = L.prepara(base({ facturas: [fac('F1', '2026-12-01', 412000, { saldo: 212000 })], abonos: [{ id: 'x', factura: 'F1', fecha: '2027-01-15', monto: 200000, origen: 'archivo' }], promesas: [{ id: 'p', cliente: 'a', facturas: ['F1'], hecha: '2027-01-05', para: '2027-01-15', monto: 200000 }, { id: 'q', cliente: 'a', facturas: ['F1'], hecha: '2027-01-14', para: '2027-01-29', monto: resto }] }), '2027-01-19');
    assert.deepEqual(v.promesas.map((p) => [p.id, p.estado, p.faltaC]), [['p', 'cumplida', 0], ['q', 'vigente', c(resto)]], String(resto));
  }
});

test('Si no cumplió una promesa y luego cumplió otra por una parte, lo que falta de la primera se sigue debiendo', () => {
  const con = (promesas, saldo, abonos) => L.pantallaPromesas(L.prepara(base({ facturas: [fac('F1', '2026-12-01', 412000, { saldo })], abonos, promesas: promesas.map((p, i) => ({ id: `p${i}`, cliente: 'a', facturas: ['F1'], ...p })) }), '2027-01-19')).cumplimiento;
  const falto = { hecha: '2027-01-04', para: '2027-01-08', monto: 412000 }, nueva = { hecha: '2027-01-11', para: '2027-01-15', monto: 200000 }, pago = (monto, fecha = '2027-01-15') => [{ id: 'x', factura: 'F1', fecha, monto, origen: 'archivo' }], ve = (x) => x.dinero.cuenta.partes.map((y) => y.valor);
  assert.deepEqual(ve(con([falto, nueva], 212000, pago(200000))), [200000, 0, 212000]);
  assert.match(con([falto, nueva], 212000, pago(200000)).detalle, /todavía se deben \$212,000/);
  assert.deepEqual(ve(con([falto, nueva], 412000, [])), [0, 0, 412000], 'si tampoco cumplió la segunda, es el mismo dinero y no se suma dos veces');
  assert.deepEqual(ve(con([falto, { ...nueva, monto: 412000 }], 0, pago(412000))), [412000, 0, 0]);
});

test('Quien faltó alguna vez también entra a los diez días de atraso, no hasta los treinta', () => {
  // Hace meses no cumplió una promesa y ya la pagó. Hoy tiene una factura con 12 días de vencido y nadie lo ha buscado.
  const d = base({ facturas: [fac('V', '2026-10-01', 500, { saldo: 0, estado: 'pagada' }), fac('F', '2026-12-31', 100)], abonos: [{ id: 'x', factura: 'V', fecha: '2026-11-20', monto: 500, origen: 'archivo' }], promesas: [{ id: 'p', cliente: 'a', facturas: ['V'], hecha: '2026-10-20', para: '2026-10-30', monto: 500 }] });
  assert.equal(L.prepara(d, HOY).promesas[0].estado, 'rota'); assert.equal(hoy(d).lista[0]?.motivo, 'primer_atraso');
});

test('Sin tres pagos suyos no se dice cuánto suele tardar un cliente, en ninguna salida', () => {
  // Lo primero que carga cualquiera: sus saldos. Uno lleva 40 días de vencido, otro 14 y a otro le vence hoy.
  const COSTUMBRE = /[Ss]uele|siempre pag|como siempre|a tiempo|acostumbr|de costumbre|ritmo de pago|atrasarse así/, clientes = ['a', 'b', 'c'].map((id) => ({ id, nombre: `Cliente ${id.toUpperCase()}`, plazo: 30, limite: 5000 })), facturas = [fac('F1', '2026-12-03', 9000), fac('F2', '2026-12-29', 4000, { cliente: 'b' }), fac('F3', HOY, 1000, { cliente: 'c' })], v = L.prepara(base({ clientes, facturas }), HOY);
  const salen = { hoy: L.pantallaHoy(v), pronostico: L.pantallaPronostico(v), pronostico: L.paraTesoreria(v), clientes: L.pantallaClientes(v), director: L.resumenDirector(v), credito: L.creditoDe(v, 'a'), ficha: L.fichaCliente(v, 'a') }; for (const [k, x] of Object.entries(salen)) for (const t of textos(x)) assert.doesNotMatch(t.replace(/(?:muy pocos|no tiene(?: suficientes)?) pagos para saber cuánto suele tardar\./, ''), COSTUMBRE, `${k}: ${t}`);
  assert.match(salen.credito.decide, /^Debe \$9,000 con 40 días de vencido/); const b_ = salen.hoy.lista.find((x) => x.cliente === 'b'); assert.equal(b_.detalle, 'Todavía no tiene pagos para saber cuánto suele tardar.'); assert.deepEqual([b_.pagadas, salen.clientes.lista[0].pagadas], [0, 0]);
  // Con dos pagos suyos tampoco alcanza, pero no se dice que no hay ninguno.
  const dos = L.pantallaHoy(L.prepara(base({ clientes, facturas: [...facturas, ...[1, 2].map((i) => fac(`P${i}`, '2026-10-01', 500, { cliente: 'b', saldo: 0, estado: 'pagada', pagada: '2026-10-21' }))] }), HOY)).lista.find((x) => x.cliente === 'b'); if (dos) assert.equal(dos.detalle, 'Tiene muy pocos pagos para saber cuánto suele tardar.');
});

test('Si lo vencido va empezando y nadie lo ha buscado, no se dice que ya se buscó', () => {
  const v = L.prepara(base({ facturas: [fac('F1', '2027-01-07', 500), fac('F2', '2027-01-06', 700)] }), HOY), p = L.pantallaHoy(v); assert.equal(p.lista.length, 0); assert.match(p.vacio.que_hacer, /^Con lo que está vencido no hace falta actuar hoy: lleva pocos días, ya buscaste al cliente o ya tiene fecha de pago\./);
  assert.deepEqual([p.del_vencido.clientes, p.del_vencido.pagan_tarde], [1, 0]);
});

test('En una cartera con historia, a quien no tiene pagos no se le dice «como siempre»', () => {
  // «a» ya pagó cinco facturas 20 días tarde. «b» es nuevo y no ha pagado ninguna.
  const clientes = [{ id: 'a', nombre: 'Cliente A', plazo: 30 }, { id: 'b', nombre: 'Cliente B', plazo: 30 }], pago = (i) => fac(`P${i}`, '2026-10-01', 1000, { fecha: '2026-09-01', saldo: 0, estado: 'pagada', pagada: '2026-10-21' });
  const r = (mas) => L.deQueEsLoVencido(L.prepara(base({ clientes, facturas: [...[1, 2, 3, 4, 5].map(pago), ...mas] }), HOY)).cuenta.partes.map((p) => [p.clave, p.que, p.valor, p.nota]), A = fac('F1', '2027-01-07', 500), B = (vence) => fac('F2', vence, 700, { cliente: 'b' });
  assert.deepEqual(r([A, B('2027-01-07')]), [['ritmo', 'Paga tarde, como siempre', 500, 'Lleva menos de diez días sobre lo que suele tardar.'], ['sin_historia', 'Todavía no se sabe cuánto tarda', 700, 'Tiene menos de tres pagos y lleva menos de diez días sobre el promedio de los demás clientes.']]);
  assert.match(r([A, B('2026-11-01')]).find((p) => p[0] === 'fuera')[3], /Si tiene menos de tres pagos, se compara con el promedio de los demás clientes\.$/); assert.deepEqual(r([A]).map((p) => p[0]), ['ritmo']);
  const del = L.pantallaHoy(L.prepara(base({ clientes, facturas: [...[1, 2, 3, 4, 5].map(pago), A, B('2027-01-07')] }), HOY)).del_vencido.cuenta.partes; assert.deepEqual(del.map((p) => [p.que, p.valor]), [['Va en su ritmo de pago', 500], ['Todavía no se sabe cuánto tarda', 700]]);
});
