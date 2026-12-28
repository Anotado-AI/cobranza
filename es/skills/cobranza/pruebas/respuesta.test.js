// El lector de respuestas: solo propone, y lo que no entiende lo dice.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../motor/logica.js';

const HOY = '2027-01-12';

test('Lee lo que contestó el cliente: monto, fecha, dos pagos, «ya pagué» y un reclamo', () => {
  const lee_ = (t) => L.leeRespuesta(t, { hoy: HOY, debe: 412000 }), pagos = (t) => lee_(t).pagos.map((p) => [p.monto, p.para]);
  const casos = [
    ['Te deposito $242,000 el viernes y el resto el 22', [[242000, '2027-01-15'], [170000, '2027-01-22']]], ['Va, el viernes 15 te paso 200 mil', [[200000, '2027-01-15']]], ['mañana queda completo', [[412000, '2027-01-13']]],
    ['La mitad el viernes y la otra mitad el próximo viernes', [[206000, '2027-01-15'], [206000, '2027-01-22']]], ['el lunes te pago', [[null, '2027-01-18']]], ['Te puedo dar 150,000 pesos', [[150000, null]]], ['Pagamos el 5 de febrero los 412,000', [[412000, '2027-02-05']]],
    ['Entra en la quincena, son $100,000', [[100000, '2027-01-15']]], ['fin de mes todo', [[412000, '2027-01-31']]], ['Son 1.5 millones', []], ['El 32 te pago $100,000', [[100000, null]]], ['Mañana en la mañana $50,000', [[50000, '2027-01-13']]],
    ['Te deposito 200 mil el viernes y el resto el otro viernes', [[200000, '2027-01-15'], [212000, '2027-01-22']]], ['100 mil el lunes y lo demás el siguiente lunes', [[100000, '2027-01-18'], [312000, '2027-01-25']]],
    ['Todo en ocho días', [[412000, '2027-01-19']]], ['$80,000 en quince días', [[80000, '2027-01-26']]], ['En 3 días te paso 90 mil', [[90000, '2027-01-15']]],
  ];
  for (const [t, espera] of casos) assert.deepEqual(pagos(t), espera, t);
  assert.equal(lee_('Ya te deposité ayer').tipo, 'dice_que_pago'); assert.equal(lee_('Te mando el comprobante del pago').tipo, 'dice_que_pago'); assert.equal(lee_('Todavía no hemos pagado, el viernes sale').tipo, 'prometio'); assert.equal(lee_('Llegaron dos tarimas de menos, falta material').tipo, 'pidio_aclaracion');
  assert.deepEqual([lee_('Ok gracias').tipo, lee_('Ok gracias').falta], [null, 'fecha'], 'dijo que sí, y no hay una fecha que confirmar'); assert.deepEqual([lee_('No, todavía no').tipo, lee_('No, todavía no').falta], [null, 'todo']); assert.equal(lee_('').falta, 'texto'); assert.equal(lee_('el lunes te pago').falta, 'monto'); assert.equal(lee_('Te puedo dar 150,000 pesos').falta, 'para');
});

test('Lee mensajes como los que de verdad llegan: mal escritos, con porcentajes, cifras en letra y días abreviados', () => {
  const lee_ = (t) => L.leeRespuesta(t, { hoy: HOY, debe: 412000 }), va = (t) => { const r = lee_(t); return [r.tipo, ...r.pagos.map((p) => [p.monto, p.para])]; };
  const casos = [
    ['Buenas tardes, le deposito el vie 200mil y lo demas la otra semana', ['prometio', [200000, '2027-01-15'], [212000, null]]], ['Hola buen dia, se le programa pago para el viernes 15 x $412,000.00', ['prometio', [412000, '2027-01-15']]],
    ['hoy no puedo, mañana sin falta le deposito 100 mil', ['prometio', [100000, '2027-01-13']]], ['le puedo abonar 50% el viernes y 50% el sig viernes', ['prometio', [206000, '2027-01-15'], [206000, '2027-01-22']]],
    ['el viernes no se va a poder, mejor el miercoles de la otra semana', ['prometio', [null, '2027-01-20']]], ['doscientos mil el viernes y el resto a fin de mes', ['prometio', [200000, '2027-01-15'], [212000, '2027-01-31']]],
    ['ok, entre el 20 y el 25 le caen 300 mil', ['prometio', [300000, '2027-01-25']]], ['nomas le puedo dar 80k esta semana', ['prometio', [80000, null]]], ['Ciento cincuenta mil el viernes', ['prometio', [150000, '2027-01-15']]],
    ['te pago la mitad ahorita y la otra mitad en 15 dias', ['prometio', [206000, '2027-01-12'], [206000, '2027-01-26']]], ['Le confirmo que el dia 20 sale el pago de la factura 57788', ['prometio', [null, '2027-01-20']]],
  ];
  for (const [t, espera] of casos) assert.deepEqual(va(t), espera, t);
  for (const t of ['ya quedo el pago, ahorita le mando el comprobante', 'ya esta en transferencia, se refleja mañana', 'yo ya le pague a su vendedor el sabado', 'ya se le pagó la semana pasada']) assert.equal(lee_(t).tipo, 'dice_que_pago', t);
  for (const t of ['me llegaron 2 tarimas mal, no pago hasta que lo arreglen', 'El precio no es el que acordamos, eran 38.50 y me facturaron 41', 'no le voy a pagar hasta que me manden la nota de credito por $12,000']) assert.equal(lee_(t).tipo, 'pidio_aclaracion', t);
});

test('Un número suelto, una negación o un «te aviso» no se anotan como promesa', () => {
  const lee_ = (t, promesa) => L.leeRespuesta(t, { hoy: HOY, debe: 412000, promesa });
  for (const t of ['Le aviso el lunes cuando le pago', 'marcame el jueves porfavor', 'Ando de vacaciones, regreso el 25', 'ya le avise a mi jefe, el viernes le digo si sale', 'Todavia no autorizan, a ver si el viernes', 'Ahorita te marco']) assert.equal(lee_(t).tipo, 'buscar', t);
  for (const t of ['mi num de cliente es 57788, a que cuenta deposito?', 'no tengo dinero ahorita, le pago cuando pueda', 'Estamos esperando que nos paguen a nosotros, en cuanto caiga le aviso']) assert.equal(lee_(t).tipo, null, t);
  assert.deepEqual([lee_('No puedo pagar los $412,000 el viernes').tipo, lee_('No puedo pagar los $412,000 el viernes').falta], [null, 'niega']);
  const ya = lee_('El 14 le deposité 200 mil, revise por favor'); assert.deepEqual([ya.tipo, ya.pagos[0].monto], ['dice_que_pago', 200000]);
  assert.match(lee_('Le pago los $412,000 el viernes si me surten el pedido').aviso, /^Puso una condición para pagar\./); assert.match(lee_('Faltaron dos cajas, pero el viernes te pago lo demás').aviso, /^También reclama algo\./);
  // Con una promesa viva, un sí la confirma; otra fecha la cambia
  for (const t of ['Sí', 'Sí, sigue en pie', 'Va', 'Ya está programado para el jueves']) assert.equal(lee_(t, '2027-01-14').tipo, 'confirmo', t);
  assert.equal(lee_('Sí, pero mejor el lunes', '2027-01-14').tipo, 'prometio'); assert.equal(lee_('Sí').tipo, null, 'sin promesa no hay qué confirmar');
});
