// Leer los archivos como salen de los sistemas: con títulos, totales, acentos de Windows, saldos por tramo y clientes agrupados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { corteDelNombre, leeArchivo, meteClientes, metePagadas, parteCSV } from '../motor/carga.js';
import { ajusta, cargaArchivo } from '../motor/carga_datos.js';
import { concilia, cuadraConArchivo } from '../motor/conciliacion.js';
import { abreTabla } from '../motor/tabla.js';
import { VACIO, prepara } from '../motor/base.js';

const HOY = '2027-03-09', lee = (tipo, l, mas = {}) => leeArchivo(tipo, Array.isArray(l) ? l.join('\n') : l, { hoy: HOY, ...mas });

test('El archivo común: títulos arriba, total abajo, montos con signo de pesos y fechas día/mes/año', () => {
  const r = lee('saldos', ['MI EMPRESA', 'Antigüedad de saldos', '', 'Cliente,Factura,Fecha,Vencimiento,Importe,Saldo', 'Cocinas Uno,A-1,05/02/2027,07/03/2027,"$1,200.50","$1,000.50"', 'Cocinas Dos,A-2,20/02/2027,22/03/2027,"$2,000.00","$2,000.00"', 'Total,,,,,"$3,000.50"']);
  assert.ok(r.ok, r.texto); assert.equal(r.encabezado, 4); assert.equal(r.suma, 3000.5); assert.equal(r.cuadra, true); assert.deepEqual(r.avisos, ['Dejé fuera el renglón 7, de $3,000.50, porque es un total.']);
  assert.deepEqual(r.renglones[0], { cliente: 'Cocinas Uno', folio: 'A-1', fecha: '2027-02-05', vence: '2027-03-07', importe: 1200.5, saldo: 1000.5 });
});

test('Si el total del archivo no es la suma de sus renglones, lo dice con la diferencia', () => {
  const r = lee('saldos', ['Cliente,Factura,Vencimiento,Saldo', 'Uno,1,20/02/2027,100', 'Dos,2,20/02/2027,200', 'Gran total,,,350']);
  assert.equal(r.cuadra, false); assert.match(r.avisos.join(' '), /\$350.*\$300.*\$50/);
});

test('Un cliente que se llama «Total…» o una nota que dice «Total» no son el renglón del total', () => {
  // Sin fecha en el renglón es cuando se confundían: solo días vencidos, la lista de clientes y los reportes agrupados.
  const dias = lee('saldos', ['Cliente,Factura,Días vencido,Saldo', 'Uno,1001,10,100', 'Uno,1002,12,40', 'Total Uno,2,,140', 'Total Pack SA,1003,20,250', 'Total Total Pack SA,1,,250', 'TOTAL,3,,390']);
  assert.deepEqual(dias.renglones.map((x) => [x.cliente, x.saldo]), [['Uno', 100], ['Uno', 40], ['Total Pack SA', 250]]); assert.equal(dias.cuadra, true);
  const nota = lee('saldos', ['Cliente,Factura,Saldo,Observaciones', 'Uno,F1,100,Total', 'Dos,F2,250,', 'Tres,F3,50,Total pendiente', 'Total,,400,']); assert.equal(nota.suma, 400); assert.equal(nota.cuadra, true);
  const lista = lee('clientes', ['Número,Cliente,Días de crédito', '1,Uno,30', '2,Total Pack SA,30', '3,Sumas y Restas SC,30', '4,Registros y Marcas SA,30', 'Total de clientes,4,']); assert.deepEqual(lista.renglones.map((x) => x.cliente), ['Uno', 'Total Pack SA', 'Sumas y Restas SC', 'Registros y Marcas SA']);
  // En un reporte agrupado, sus facturas no se le cargan al cliente de arriba.
  const grupos = lee('saldos', ['Factura,Fecha,Vence,Saldo', 'Muebles Roble,,,', 'F1,15/02/2027,17/03/2027,100', 'Total Muebles Roble,,,100', 'Total Pack SA,,,', 'F2,15/02/2027,17/03/2027,250', 'Total Total Pack SA,,,250', 'Gran total,,,350']);
  assert.deepEqual(grupos.renglones.map((x) => [x.cliente, x.saldo]), [['Muebles Roble', 100], ['Total Pack SA', 250]]); assert.equal(grupos.cuadra, true);
});

test('Siempre dice qué renglones dejó fuera, de cuánto y por qué, y con duda incluye y avisa primero', () => {
  const ENC = 'Cliente,Factura,Días vencido,Saldo', dejo = (l) => lee('saldos', l).avisos.filter((a) => /^Dejé fuera/.test(a));
  assert.deepEqual(dejo([ENC, 'Uno,1001,10,100', 'Uno,1002,12,50', 'Total Uno,,,150', 'Dos,1003,20,60', 'Total Dos,,,60', 'TOTAL,,,210']), ['Dejé fuera 3 renglones porque son totales: el 4 ($150), el 6 ($60) y el 7 ($210).']);
  const muchos = Array.from({ length: 30 }, (_, i) => [`Cliente ${i}x,${1000 + i},5,10`, `Total Cliente ${i}x,,,10`]).flat();
  assert.deepEqual(dejo([ENC, ...muchos]), ['Dejé fuera 30 renglones porque son totales. Juntos suman $300.']); assert.deepEqual(dejo([ENC, ...muchos, 'Gran total,,,300']), ['Dejé fuera 31 renglones porque son totales. El mayor es de $300.'], 'no suma dos veces lo mismo');
  assert.deepEqual(dejo([ENC, 'Uno,1001,10,100', 'Dos,1002,12,50']), []);
  // Sin folio y con un monto que no es la suma de nada: puede ser un cliente.
  const duda = lee('saldos', [ENC, 'Uno,1001,10,100', 'Total Empaques,,,5000', 'Dos,1002,12,50', 'TOTAL,,,5150']); assert.equal(duda.suma, 5150); assert.equal(duda.cuadra, true);
  assert.deepEqual(duda.avisos, ['El renglón 3 parece un total, pero sin él tu archivo no cuadra. Lo incluí, con $5,000.', 'Dejé fuera el renglón 5, de $5,150, porque es un total.']);
  const sin = lee('saldos', [ENC, 'Uno,1001,10,100', 'Total Empaques,,,5000', 'Dos,1002,12,50']); assert.deepEqual([sin.suma, sin.cuadra], [5150, null]); assert.deepEqual(sin.avisos, ['El renglón 3 dice «Total Empaques» y no sé si es un total. Lo incluí, con $5,000. Si es un total, bórralo del archivo.']);
  const dudas = (n) => lee('clientes', ['Cliente,Teléfono', 'Uno,4421111111', ...Array.from({ length: n }, (_, i) => `Total Marca ${'ABCDEFGHIJKL'[i]}${i}x,`)]).avisos[0];
  assert.equal(dudas(5), 'Hay 5 renglones que dicen «Total» y no sé si son totales: 3, 4, 5, 6 y 7. Los incluí. Borra del archivo los que sí sean totales.'); assert.match(dudas(11), /: 3, 4, 5, 6, 7, 8, 9, 10 y 3 más\. Los incluí\./);
  const zona = lee('saldos', [ENC, 'Uno,1001,10,100', 'Dos,1002,12,50', 'Total Juan Pérez,,,150', 'Tres,1003,12,70', 'Total Luis Gómez,,,70']); assert.equal(zona.suma, 220, 'lo que suma lo de arriba es un total, aunque el nombre no se conozca');
  const cat = lee('clientes', ['Cliente,Teléfono', 'Uno,4421111111', 'Total Empaques,', 'Dos,4422222222', 'Total de clientes: 3,']); assert.equal(cat.renglones.length, 3); assert.match(cat.avisos[0], /^El renglón 3 dice «Total Empaques» y no sé si es un total\. Lo incluí\. Si es un total/); assert.ok(cat.avisos.includes('Dejé fuera el renglón 5 porque es un total.'));
  assert.deepEqual(dejo([ENC, 'Uno,1001,10,100', 'Dos,1002,12,50', 'Documentos: 2,,,150']), ['Dejé fuera el renglón 4, de $150, porque es un total.']); assert.equal(lee('saldos', [ENC, 'Uno,1001,10,100', 'Dos,1002,12,50', 'Documentos: 2,,,999']).saltados[0].por, 'Parece una nota del archivo');
});

test('Un total se reconoce por lo que suma, aunque traiga fecha, otro letrero o el nombre antes', () => {
  const dos = ['Cliente,Factura,Vence,Saldo', 'Uno,A1,20/01/2027,100', 'Dos,A2,20/01/2027,200'], suma = (...l) => { const r = lee('saldos', [...dos, ...l]); assert.ok(r.ok, r.texto); return r; };
  for (const x of ['Suman:', 'T O T A L', 'Grand Total', 'Dos Total', 'Tot. Gral.', 'Importe de la cartera', '*** TOTAL ***']) { const r = suma(`${x},,,300`); assert.equal(r.suma, 300, x); assert.equal(r.cuadra, true, x); assert.ok(r.avisos.includes('Dejé fuera el renglón 4, de $300, porque es un total.'), x); }
  assert.equal(suma('Total,,30/01/2027,300').suma, 300); assert.equal(suma(',,30/01/2027,300').suma, 300);
  assert.equal(suma('Tres,,,300').suma, 300, 'sin folio ni fecha, y es justo la suma'); assert.equal(suma('Tres,,,301').suma, 601); assert.equal(suma('Tres,A3,20/01/2027,300').suma, 600);
  // Un cliente con «Total» en su nombre conserva todas sus facturas, y el que se llama solo «Total» también.
  for (const quien of ['Energía Total', 'Distribuidora TOTAL', 'TOTAL', 'Sumas y Restas SC']) for (const [enc, fila] of [['Cliente,Factura,Días vencido,Saldo', (n, s) => `${quien},${n},${n % 90},${s}`], ['Cliente,Días vencido,Saldo', (n, s) => `${quien},${n % 90},${s}`]]) {
    const r = lee('saldos', [enc, enc.includes('Factura') ? 'Uno,1001,5,70.10' : 'Uno,5,70.10', fila(1002, 41.5), fila(1003, 88.25), fila(1004, 12.4), `Gran total,,${enc.includes('Factura') ? ',' : ''}212.25`]); assert.equal(r.suma, 212.25, `${quien}: ${enc}`); assert.equal(r.renglones.filter((x) => x.cliente === quien).length, 3); assert.equal(r.cuadra, true);
  }
});

test('Si el archivo suma el IVA aparte no lo carga como cliente, no dice que cuadra y pide el reporte con IVA', () => {
  const r = lee('saldos', ['Cliente,Factura,Vence,Saldo', 'Uno,A1,20/01/2027,1000', 'Dos,A2,20/01/2027,2000', 'Subtotal,,,3000', 'I.V.A. 16%,,,480', 'Total,,,3480']);
  assert.equal(r.suma, 3000); assert.equal(r.cuadra, false); assert.equal(r.total_del_archivo, 3480); assert.equal(r.control[0].impuestos, 480); assert.match(r.avisos.join(' '), /Tu archivo suma aparte \$480 de impuestos\. Cada factura debe incluirlos\./); assert.ok(r.avisos.includes('Dejé fuera 3 renglones porque son totales o impuestos: el 4 ($3,000), el 5 ($480) y el 6 ($3,480).'));
});

test('Lo que suma solo una parte no se toma como el total del archivo', () => {
  const r = lee('saldos', ['Cliente,Factura,Vence,Saldo', 'Uno,A1,20/01/2027,100', 'Uno,A2,20/01/2027,50', 'Total Uno,,,150', 'Dos,A3,20/01/2027,70', 'Dos,A4,20/01/2027,30', 'Tres,A5,20/01/2027,10', 'Total Tres,,,10']); assert.equal(r.suma, 260); assert.equal(r.cuadra, null); assert.ok(!r.avisos.some((a) => /diferencia/.test(a)));
});

test('Una factura con folio propio siempre cuenta, y el total de todo el archivo decide lo demás', () => {
  const ENC = 'Cliente,Factura,Vence,Saldo', tres = lee('saldos', [ENC, 'Uno,A1,20/01/2027,100', 'Total,A2,20/01/2027,200', 'Dos,A3,20/01/2027,300', 'Total,,,600']); assert.deepEqual([tres.renglones.length, tres.suma, tres.cuadra], [3, 600, true]);
  const falta = lee('saldos', [ENC, 'Uno,A1,20/01/2027,100', 'Uno,A2,20/01/2027,50', 'Total Uno,,,150', 'Dos,A3,20/01/2027,150', 'Total Dos,,,150', 'Total general,,,350']); assert.deepEqual([falta.suma, falta.cuadra, falta.total_del_archivo], [300, false, 350]); assert.match(falta.avisos[0], /en total son \$350 y sus renglones suman \$300\. Hay \$50 de diferencia/);
  const grupos = lee('saldos', [ENC, 'Uno,A1,20/01/2027,100', 'Uno,A2,20/01/2027,50', 'Total Uno,,,150', 'Dos,A3,20/01/2027,70', 'Total Dos,,,70']); assert.deepEqual([grupos.suma, grupos.cuadra, grupos.control[0].por_grupo], [220, true, true], 'sin total general, se compara con la suma de los totales de cada grupo');
  const uno = lee('saldos', [ENC, 'Uno,A1,20/01/2027,100', 'Uno,A2,20/01/2027,50', 'Total Uno,,,180', 'Dos,A3,20/01/2027,70', 'Total Dos,,,70']); assert.deepEqual([uno.suma, uno.cuadra], [220, null]); assert.equal(uno.avisos[0], 'El total del renglón 4 dice $180, pero los renglones que incluye suman $150. Hay $30 de diferencia.');
  const solo = lee('saldos', ['Cliente,Vence,Saldo', 'Total Papelera Luna,,69', 'Dos,14/02/2027,67', 'Subtotal,,67', 'Total general,,136']); assert.deepEqual([solo.suma, solo.cuadra], [136, true]); assert.equal(solo.avisos[0], 'El renglón 2 parece un total, pero sin él tu archivo no cuadra. Lo incluí, con $69.');
  const sub = lee('saldos', [ENC, 'Uno,A1,20/01/2027,100', 'Dos,A2,20/01/2027,200', 'Subtotal,,,300']), con = lee('saldos', [ENC, 'Uno,A1,20/01/2027,100', 'Dos,A2,20/01/2027,200', 'TOTAL,,20/01/2027,350']); assert.deepEqual([sub.suma, sub.cuadra], [300, null], 'un subtotal solo no es el total del archivo'); assert.deepEqual([con.suma, con.cuadra], [650, null]); assert.equal(con.avisos[0], 'El renglón 4 dice «TOTAL» y no sé si es un total. Lo incluí, con $350. Si es un total, bórralo del archivo.', 'un total con fecha y sin folio se pregunta');
  const abajo = lee('saldos', [ENC, 'Uno,A1,20/01/2027,100', 'Uno,A2,20/01/2027,50', 'Dos,A3,20/01/2027,70', 'Dos,A4,20/01/2027,30', ',,08/03/2027,290']); assert.equal(abajo.suma, 540); assert.equal(abajo.avisos[0], 'El renglón 6 puede ser un total. Lo incluí, con $290. Si es un total, bórralo del archivo.', 'el renglón sin cliente que alguien puso abajo, y al archivo le falta una factura');
});

test('Con el cliente arriba de sus facturas, ningún monto se queda fuera sin decirlo', () => {
  const ENC = ['Factura,Vence,Saldo', 'Muebles Roble,,', 'F-1001,22/02/2027,100', 'F-1002,25/02/2027,200'], sin = lee('saldos', [...ENC, 'F-1003,,500', 'Total Muebles Roble,,800', 'Papelera Luna,,', 'F-1004,22/02/2027,50', 'Total,,850']);
  assert.deepEqual(sin.renglones.map((x) => [x.cliente, x.folio, x.saldo]), [['Muebles Roble', 'F-1001', 100], ['Muebles Roble', 'F-1002', 200], ['Muebles Roble', 'F-1003', 500], ['Papelera Luna', 'F-1004', 50]], 'la que no trae fecha también se cuenta'); assert.equal(sin.cuadra, true);
  const raro = lee('saldos', [...ENC, '1003,,500', 'Papelera Luna,,', 'F-1004,22/02/2027,50']); assert.deepEqual([raro.suma, raro.saltados], [850, []], 'con folio siempre cuenta, aunque sea distinto de los demás'); assert.match(raro.avisos.join(' '), /La factura 1003, de \$500, no trae fecha ni vencimiento\./);
  const cuenta = (x) => { const r = lee('saldos', [...ENC, x, 'Papelera Luna,,', 'F-1004,22/02/2027,50', 'Total,,350']); return [r.suma, r.cuadra]; }; assert.deepEqual([cuenta('2,,300'), cuenta(',,300')], [[350, true], [350, true]], '«2» es la cuenta de las facturas que suma, no un folio');
  const clave = lee('saldos', ['Factura,Vence,Saldo', 'C01,,300', 'F-1001,22/02/2027,100', 'F-1002,25/02/2027,200', 'C02,,50', 'F-1004,22/02/2027,50', 'IVA 16%,,56', 'Total,,406']); assert.deepEqual([clave.suma, clave.renglones.map((x) => x.cliente)], [350, ['C01', 'C01', 'C02']], 'la clave del cliente con lo que debe, y el IVA, no son facturas');
  const varias = lee('saldos', [...ENC, '1003,,500', '1005,,40', 'Total,,840']); assert.equal(varias.cuadra, true); assert.match(varias.avisos.join(' '), /2 facturas, por \$540, no traen fecha ni vencimiento: 1003 y 1005\./);
  const arriba = (n) => lee('saldos', ['Factura,Vence,Saldo', `Muebles Roble,,${n}`, 'F-1001,22/02/2027,100', 'F-1002,25/02/2027,200', 'Papelera Luna,,50', 'F-1004,22/02/2027,50']); assert.deepEqual([arriba(300).suma, arriba(300).avisos], [350, []]); assert.deepEqual([arriba(350).suma, arriba(350).avisos], [350, ['El cliente del renglón 2 tiene un saldo de $350, pero sus facturas suman $300. Hay $50 de diferencia.']]);
  const nada = lee('saldos', ['Factura,Vence,Saldo', 'Hoteles Bahía,,', 'Hoteles Bahía Total,,43', 'Grupo Norte,,', 'F-1002,22/02/2027,16', 'Total Grupo Norte,,16', 'Total,,59']); assert.deepEqual([nada.suma, nada.cuadra, nada.total_del_archivo], [16, false, 59]);
});

test('El cliente en su propio renglón, arriba de sus facturas, con subtotales', () => {
  const r = lee('saldos', ['Factura\tFecha\tVence\tSaldo', '0045 - Muebles Roble', 'F1\t01/02/2027\t03/03/2027\t100', 'F2\t10/02/2027\t12/03/2027\t50.25', 'Subtotal\t\t\t150.25', '0046 - Muebles Nogal', 'F3\t15/02/2027\t17/03/2027\t70', 'Subtotal\t\t\t70', 'Total\t\t\t220.25']);
  assert.ok(r.ok, r.texto); assert.deepEqual(r.renglones.map((x) => [x.cliente, x.folio, x.saldo]), [['Muebles Roble', 'F1', 100], ['Muebles Roble', 'F2', 50.25], ['Muebles Nogal', 'F3', 70]]); assert.equal(r.cuadra, true);
});

test('El nombre solo en la primera factura de cada cliente', () => {
  const r = lee('saldos', ['Cliente;Folio;Vencimiento;Saldo', 'Uno;1;20/02/2027;100', ';2;25/02/2027;200', 'Dos;3;25/02/2027;300']);
  assert.deepEqual(r.renglones.map((x) => x.cliente), ['Uno', 'Uno', 'Dos']);
});

test('El saldo repartido en columnas de antigüedad se junta', () => {
  const r = lee('saldos', ['Cliente,Factura,Vencimiento,Por vencer,1 a 30,31 a 60,Más de 60', 'Uno,1,20/03/2027,100,,,', 'Uno,2,20/02/2027,,200,,', 'Dos,3,20/01/2027,0,0,300,0']);
  assert.ok(r.ok, r.texto); assert.equal(r.suma, 600); assert.equal(r.saldo_de.length, 4);
});

test('Un renglón por cliente no sirve, y dice qué pedir', () => {
  const r = lee('saldos', ['Cliente,Por vencer,1 a 30,31 a 60,Saldo', 'Uno,100,50,0,150']);
  assert.equal(r.ok, false); assert.match(r.texto, /detalle por factura/);
});

test('Las columnas con otro nombre se corrigen con mapa, y si falta una lo dice con las que hay', () => {
  const l = ['Titular,Doc,Vto,Resta', 'Uno,1,20/02/2027,100'], r = lee('saldos', l);
  assert.equal(r.ok, false); const s = lee('saldos', l, { mapa: { cliente: 'Titular', folio: 'Doc', vence: 'Vto', saldo: 'Resta' } });
  assert.ok(s.ok, s.texto); assert.equal(s.renglones[0].vence, '2027-02-20'); assert.match(lee('saldos', l, { mapa: { saldo: 'No existe' } }).texto, /No hay una columna/);
});

test('Otra moneda no se suma a los pesos hasta saber el tipo de cambio', () => {
  const l = ['Cliente,Factura,Vencimiento,Saldo,Moneda', 'Uno,1,20/02/2027,100,MXN', 'Dos,2,20/02/2027,10,USD'], r = lee('saldos', l);
  assert.equal(r.suma, 100); assert.match(r.avisos.join(' '), /USD/); assert.equal(lee('saldos', l, { cambio: { USD: 17.5 } }).suma, 275);
  const f = concilia(VACIO, lee('saldos', l, { cambio: { USD: 17.5 } }).renglones, { corte: '2027-03-08', hoy: HOY }).datos.facturas.find((x) => x.folio === '2'); assert.deepEqual([f.saldo, f.moneda, f.cambio], [175, 'USD', 17.5], 'la factura recuerda su moneda y a cuánto se tomó');
});

test('Comillas, saltos de línea y acentos de Windows', () => {
  assert.deepEqual(parteCSV('a,b\n"x, ""y""",2\n'), [['a', 'b'], ['x, "y"', '2']]);
  assert.equal(parteCSV(Buffer.from('Razón social,Saldo', 'latin1'))[0][0], 'Razón social'); assert.equal(parteCSV('\uFEFFCliente;Saldo')[0][0], 'Cliente');
});

test('Un renglón con el saldo ilegible se salta y se dice cuál', () => {
  const r = lee('saldos', ['Cliente,Factura,Vencimiento,Saldo', 'Uno,1,20/02/2027,100', 'Dos,2,20/02/2027,pendiente']);
  assert.equal(r.renglones.length, 1); assert.equal(r.saltados[0].renglon, 3); assert.match(r.avisos.join(' '), /se saltó/);
});

test('Clientes: se reconocen aunque cambien acentos y puntos, y no se borra lo que ya tenían', () => {
  const uno = meteClientes(VACIO, [{ cliente: 'Óptica del Río, S.A.', plazo: 30, telefono: '55 0000 1111' }]).datos, r = meteClientes(uno, [{ cliente: 'OPTICA DEL RIO SA', limite: 5000, con_abogado: 'Sí' }]);
  assert.equal(r.datos.clientes.length, 1); assert.deepEqual([r.nuevos, r.corregidos], [0, 1]); assert.deepEqual([r.datos.clientes[0].plazo, r.datos.clientes[0].limite, r.datos.clientes[0].con_abogado], [30, 5000, true]);
});

test('Pagadas: cargar dos veces el mismo archivo no las repite', () => {
  const f = [{ cliente: 'Uno', folio: 'A1', fecha: '2026-12-01', vence: '2026-12-31', importe: 100, pagada: '2027-01-05' }], a = metePagadas(VACIO, f), b = metePagadas(a.datos, f);
  assert.deepEqual([a.nuevas, b.nuevas, b.repetidas], [1, 0, 1]); assert.equal(b.datos.facturas.length, 1); assert.equal(b.datos.abonos.length, 1);
});

test('Los pagos de la empresa y las ventas ya no se cargan: lo dice, y a quien los tenía no se le pierden', () => {
  const viejo = { ventas: { desde: '2027-01-01', lista: [{ fecha: '2027-01-01', monto: 5 }] }, compromisos: [{ fecha: '2027-03-12', concepto: 'Nómina', nombre: 'Nómina', monto: 100, corto: 'la nómina' }], otros_pagos: [{ fecha: '2027-03-12', concepto: 'Proveedor', monto: 50 }], otros_ingresos: { concepto: 'Venta de mostrador', por_semana: 900 } }, cargas = { pagos: { fecha: '2027-03-01', renglones: 2, desde: '2027-03-12', hasta: '2027-03-12' } }, como_se_leen = { pagos: { mapa: { monto: 'Importe' }, hoja: null } };
  let d = { ...VACIO, empresa: { nombre: 'E', firma: '' }, ...viejo, cargas, como_se_leen }; const siguen = (que) => { for (const [k, x] of Object.entries(viejo)) assert.deepEqual(d[k], x, `${k}, ${que}`); assert.deepEqual([d.cargas.pagos, d.como_se_leen.pagos], [cargas.pagos, como_se_leen.pagos], que); };
  const r = cargaArchivo(d, { tipo: 'pagos', contenido: 'Fecha,Concepto,Monto\n19/03/2027,Nómina,300', hoy: HOY }); assert.equal(r.ok, false); assert.match(r.texto, /ya no usa los pagos de tu empresa.*siguen guardados/); const y = cargaArchivo(d, { tipo: 'ventas', contenido: 'Fecha,Venta a crédito\n01/03/2027,100', hoy: HOY }); assert.equal(y.ok, false); assert.match(y.texto, /ya no pide lo que vendes a crédito.*sigue guardado/);
  for (const [tipo, l] of [['clientes', ['Cliente,Teléfono', 'Uno,5550001111']], ['pagadas', ['Cliente,Folio,Fecha,Vencimiento,Importe,Fecha de pago', 'Uno,A1,01/12/2026,31/12/2026,100,05/01/2027']], ['saldos', ['Cliente,Factura,Fecha,Vencimiento,Saldo', 'Uno,A2,01/02/2027,01/03/2027,500']]]) { const x = cargaArchivo(d, { tipo, contenido: l.join('\n'), hoy: HOY, corte: tipo === 'saldos' ? HOY : null }); assert.ok(x.ok, x.texto); d = x.datos; siguen(`al cargar ${tipo}`); }
  const a = ajusta(d, { por_dia: 8, firma: 'Ana' }); assert.ok(a.ok); d = a.datos; siguen('al cambiar los ajustes');
});

// ---------------------------------------------------------------- formatos de otros sistemas
const abre = async (tipo, l, mas = {}) => leeArchivo(tipo, await abreTabla(new TextEncoder().encode(l.join('\n'))), { hoy: HOY, ...mas });

test('El reporte de texto acomodado con espacios: miles con coma, negativos con el signo al final y columnas que casi siempre vienen vacías', async () => {
  const r = await abre('saldos', ['PINTURAS EJEMPLO SA DE CV                                                                             PAG.   1', 'ANTIG. DE SALDOS X CTE. Y DOCTO.   AL 08/03/27                                          08/03/27  19:05 HRS.', '-'.repeat(108), 'CVE                                 FECHA    FECHA               ------------ V E N C I D O ------------', 'CTE NOMBRE              DOCTO    T  DOCTO    VENC          X VENCER       1 A 30      31 A 60      + DE 90', '-'.repeat(108),
    '12 PINTURAS EL ROBLE S 0042453  F  23/01/27 22/02/27                  12,469.86', '12 PINTURAS EL ROBLE S NC00318  NC 12/02/27 12/02/27     2,154.60-', '* TOTAL CTE. 12                                          2,154.60-   12,469.86', '23 CONSTRUCCIONES Y RE 0042289  F  26/12/26 25/01/27                              27,217.80', '23 CONSTRUCCIONES Y RE 0042530  F  21/02/27 21/03/27    50,174.40', '* TOTAL CTE. 23                                         50,174.40                27,217.80', 'TOTAL GENERAL                                           48,019.80    12,469.86   27,217.80']);
  assert.ok(r.ok, r.texto); assert.equal(r.corte, '2027-03-08'); assert.deepEqual(r.renglones.map((x) => [x.numero, x.folio, x.vence, x.saldo]), [['12', '0042453', '2027-02-22', 12469.86], ['12', 'NC00318', '2027-02-12', -2154.6], ['23', '0042289', '2027-01-25', 27217.8], ['23', '0042530', '2027-03-21', 50174.4]]); assert.equal(r.renglones[2].cliente, 'CONSTRUCCIONES Y RE'); assert.equal(r.cuadra, true);
});
test('El reporte agrupado por cliente, con el tipo de cambio escrito arriba', async () => {
  const g = (f, folio, v, m, x) => `${f}  FA  ${folio}  Factura crédito   ${v}  ${m}  ${x.padStart(14)}  ${'0.00'.padStart(9)}  ${x.padStart(14)}`;
  const r = await abre('saldos', ['FERRETERA EJEMPLO, S.A. DE C.V.', 'Saldos al 08/Mar/2027', 'Tipo de cambio Dólar Americano: 18.0500', '='.repeat(100), 'Fecha        Serie Folio  Concepto       Vencimiento  Moneda        Importe     Abonos           Saldo', '='.repeat(100), 'Cliente: 00101  Constructora Uno, S.A. de C.V.   Agente: Rita Soto       Días de crédito: 30', g('18/Feb/2027', '10552', '20/Mar/2027', 'MXN', '54,198.17'), g('20/Ene/2027', '10556', '19/Feb/2027', 'USD', '1,000.00'), 'Total del cliente MXN                                               54,198.17       0.00       54,198.17', '', 'Cliente: 00104  Maquinados Dos, S.A.   Agente: Rita Soto       Días de crédito: 30', g('12/Feb/2027', '10535', '14/Mar/2027', 'MXN', '18,036.07')]);
  assert.ok(r.ok, r.texto); assert.deepEqual(r.renglones.map((x) => [x.numero, x.cliente, x.folio, x.saldo]), [['00101', 'Constructora Uno, S.A. de C.V.', 'FA-10552', 54198.17], ['00101', 'Constructora Uno, S.A. de C.V.', 'FA-10556', 18050], ['00104', 'Maquinados Dos, S.A.', 'FA-10535', 18036.07]]); assert.match(r.avisos.join(' '), /\$18\.05, como dice tu archivo/);
  const otro = await abre('saldos', ['Tipo de cambio: 18.05', 'Cliente,Factura,Vencimiento,Moneda,Saldo', 'Uno,A1,01/03/2027,USD,100'], { cambio: { USD: 20 } }); assert.equal(otro.suma, 2000, 'lo que diga la persona manda');
});
test('El monto en dos monedas: se toma el que ya viene en pesos, y el folio que la persona conoce', async () => {
  const l = ['Fecha clave   08.03.2027        T/C USD  17.6516', '-'.repeat(90), '|Cta.deudor|Nombre 1        |Nº doc.   |Referencia|Venc.neto |Importe en MD|Mon.|Importe en ML|', '|100210    |HOTELERA BAHÍA  |1800044071|F-48688   |01.03.2027|     1,438.40|USD |    25,390.06|', '|100211    |HOTELERA BAHÍA  |1800044236|F-48708   |27.03.2027|   590,195.24|MXN |   590,195.24|', '|100210    |HOTELERA BAHÍA  |1800044237|F-48709   |28.03.2027|       100.00|MXN |       100.00|', '|*         |                |          |          |          |             |MXN |   615,685.30|'];
  const r = await abre('saldos', l); assert.ok(r.ok, r.texto); assert.equal(r.corte, '2027-03-08'); assert.deepEqual(r.renglones.map((x) => [x.numero, x.folio, x.saldo]), [['100210', 'F-48688', 25390.06], ['100211', 'F-48708', 590195.24], ['100210', 'F-48709', 100]]); assert.equal(r.cuadra, true);
  const d = concilia(VACIO, r.renglones, { corte: r.corte, hoy: HOY }).datos; assert.equal(d.clientes.length, 2, 'dos números con el mismo nombre cortado son dos clientes'); assert.equal(new Set(d.facturas.filter((f) => f.cliente === d.clientes[0].id).map((f) => f.folio)).size, 2);
});
test('Los cobros que solo traen el número del cliente toman su nombre cuando llega', async () => {
  const r = await abre('pagadas', ['Cta.deudor\tReferencia\tFecha doc.\tVenc.neto\tCompens.\tImp.cobrado ML\tMon.', '0000100268\tF-1\t26.09.2026\t10.11.2026\t02.01.2027\t142,214.84\tMXN', '**\t\t\t\t\t142,214.84\tMXN']); assert.ok(r.ok, r.texto); assert.deepEqual([r.renglones.length, r.saltados.length, r.cuadra], [1, 0, true]);
  const uno = metePagadas(VACIO, r.renglones).datos; assert.equal(uno.clientes[0].nombre, 'Cliente número 100268'); const dos = meteClientes(uno, [{ cliente: 'Desarrollos Laguna, S.A.', numero: '100268' }]).datos; assert.deepEqual(dos.clientes.map((c) => c.nombre), ['Desarrollos Laguna, S.A.']); assert.equal(dos.facturas[0].cliente, dos.clientes[0].id);
});
test('La fecha del nombre del archivo, cuando el reporte no la dice', () => {
  for (const [n, f] of [['cuentas_por_cobrar_2026-12-08.xlsx', '2026-12-08'], ['CARTERA 30NOV26.xlsx', '2026-11-30'], ['Cartera_23122026.csv', '2026-12-23'], ['saldos 5 mar 2027.csv', '2027-03-05'], ['pagos_2025-12-09_2026-12-08.csv', null], ['saldos.csv', null], ['saldos 12345678.csv', null]]) assert.equal(corteDelNombre(n, HOY), f, n);
  assert.equal(lee('saldos', ['Cliente,Factura,Vencimiento,Saldo', 'Uno,A1,01/03/2027,100'], { archivo: 'saldos_2027-03-08.csv' }).corte, '2027-03-08');
});

test('«Nombre / Concepto»: el cliente va arriba y abajo la misma columna dice «FACTURA»', () => {
  const uno = (cual, abajo) => [`${cual},,,,`, ...abajo.map(([folio, vence, saldo]) => `,FACTURA,${folio},${vence},${saldo}`), `,Subtotal cliente,${abajo.length} doctos.,,${abajo.reduce((s, x) => s + x[2], 0)}`, ''];
  const r = lee('saldos', ['Cve. Cte.,Nombre / Concepto,Serie-Folio,F. Vencto.,Saldo Docto.', ...uno('0103,CAÑADA HONDA SA DE CV', [['A-1', '01/02/2027', 100], ['A-2', '15/02/2027', 200]]), ...uno('0107,FLETES ARIZMENDI', [['A-3', '16/02/2027', 50]]), ...uno('0109,MEZQUITAL ROJO', [['B-4', '20/03/2027', 70]]), 'TOTAL GENERAL,3 clientes,4 doctos.,,420']);
  assert.ok(r.ok, r.texto); assert.equal(r.clientes, 3); assert.equal(r.agrupado, true); assert.equal(r.cuadra, true);
  assert.deepEqual(r.renglones.map((x) => [x.numero, x.cliente, x.folio, x.saldo]), [['0103', 'CAÑADA HONDA SA DE CV', 'A-1', 100], ['0103', 'CAÑADA HONDA SA DE CV', 'A-2', 200], ['0107', 'FLETES ARIZMENDI', 'A-3', 50], ['0109', 'MEZQUITAL ROJO', 'B-4', 70]]);
});

test('Si muchas facturas quedan a nombre de un solo cliente, avisa antes de cargarlas', () => {
  const de = (n, quien) => lee('saldos', ['Cliente,Factura,Vencimiento,Saldo', ...Array.from({ length: n }, (_, i) => `${quien(i)},F${i},20/02/2027,100`)]);
  assert.match(de(9, () => 'Uno').avisos.join(' '), /un solo cliente/); assert.doesNotMatch(de(9, (i) => `Uno ${i % 2}`).avisos.join(' '), /un solo cliente/); assert.equal(de(9, (i) => `Uno ${i % 2}`).clientes, 2);
});


test('«Saldo M.N.» junto a «Saldo Docto.»: se toma el que ya viene en pesos, con su importe y su moneda', () => {
  const r = lee('saldos', ['Cliente,Folio,F. Vencto.,Mon.,T.C.,Importe Docto.,Saldo Docto.,Saldo M.N.', 'Uno,A-1,01/02/2027,MXN,1,200,150.5,150.5', 'Dos,A-2,15/02/2027,USD,18.4215,"5,000.00","1,000.00","18,421.50"', 'TOTAL GENERAL,,,,,,,"18,572.00"']);
  assert.ok(r.ok, r.texto); assert.equal(r.mapa.saldo, 'Saldo M.N.'); assert.equal(r.suma, 18572); assert.equal(r.cuadra, true); assert.equal(r.total_del_archivo, 18572);
  assert.deepEqual(r.renglones.map((x) => [x.folio, x.importe, x.saldo, x.moneda ?? 'MXN', x.cambio ?? null]), [['A-1', 200, 150.5, 'MXN', null], ['A-2', 92107.5, 18421.5, 'USD', 18.4215]]); assert.match(r.avisos.join(' '), /ya viene en pesos/);
  const sinCambio = lee('saldos', ['Cliente,Folio,F. Vencto.,Mon.,Importe Docto.,Saldo M.N.', 'Dos,A-2,15/02/2027,USD,"5,000.00","18,421.50"', 'Uno,A-1,15/02/2027,MXN,300,300']);
  assert.deepEqual(sinCambio.renglones.map((x) => [x.importe ?? null, x.saldo]), [[null, 18421.5], [300, 300]], 'sin tipo de cambio, el importe en dólares no se toma como pesos');
});
test('Avisa qué clientes vienen sin teléfono o sin plazo, y cuáles aparecen en los saldos sin estar en la lista', () => {
  const lista = 'Cliente,Teléfono,Días de crédito\nAceros del Sur,55 1234 5678,30\nMuebles Roble,,\nPinturas Norte,55 1111 2222,15', a = cargaArchivo(VACIO, { tipo: 'clientes', contenido: lista, hoy: HOY });
  assert.ok(a.avisos.includes('1 cliente no trae teléfono: Muebles Roble.'), a.avisos.join(' ')); assert.ok(a.avisos.includes('1 cliente no trae días de plazo: Muebles Roble.'));
  const b = cargaArchivo(a.datos, { tipo: 'saldos', contenido: 'Cliente,Factura,Fecha,Vencimiento,Saldo\nAceros del Sur,F1,01/02/2027,03/03/2027,100\nTapices Luna,F2,01/02/2027,03/03/2027,200', corte: '2027-03-08', hoy: HOY });
  assert.ok(b.avisos.some((x) => /^Hay un cliente que no estaba en tu lista: Tapices Luna\. Quedó sin teléfono/.test(x)), b.avisos.join(' '));
  assert.ok(!cargaArchivo(VACIO, { tipo: 'saldos', contenido: 'Cliente,Factura,Fecha,Vencimiento,Saldo\nAceros del Sur,F1,01/02/2027,03/03/2027,100', corte: '2027-03-08', hoy: HOY }).avisos.some((x) => /no estaba/.test(x)), 'sin lista de clientes no hay contra qué comparar');
});

test('Una columna que la persona dice que no viene no se toma, aunque la app la reconozca', () => {
  const l = ['Cliente,Factura,Vencimiento,Saldo,Vendedor', 'Uno,1,20/02/2027,100,Ruta 5', 'Dos,2,20/02/2027,200,Ruta 6'];
  assert.equal(lee('saldos', l).renglones[0].vendedor, 'Ruta 5'); const r = lee('saldos', l, { mapa: { vendedor: null } }); assert.ok(r.ok, r.texto); assert.equal(r.mapa.vendedor, undefined); assert.equal(r.renglones[0].vendedor, undefined); assert.equal(r.suma, 300); assert.ok(r.sin_usar.includes('Vendedor'));
  const s = lee('saldos', l, { mapa: { saldo: null } }); assert.equal(s.ok, false); assert.match(s.texto, /Falta saber qué columna trae el saldo/); assert.match(lee('saldos', l, { mapa: { vendedor: null, saldo: 'Otra' } }).texto, /No hay una columna «Otra»/);
  const uno = cargaArchivo(VACIO, { tipo: 'saldos', contenido: l.join('\n'), hoy: HOY, corte: '2027-03-08', mapa: { vendedor: null } }), dos = cargaArchivo(uno.datos, { tipo: 'saldos', contenido: l.join('\n'), hoy: HOY, corte: '2027-03-09' }); assert.ok(dos.ok, dos.texto); assert.ok(dos.datos.clientes.every((c) => !c.vendedor), 'la próxima vez se acuerda');
});

test('«No viene» también vale para el número de cliente, que la app reconoce por lo que trae', () => {
  const s = ['Cliente,Razón social,Factura,Vencimiento,Saldo', '1001,Refacciones Loma,A1,01/03/2027,100', '1002,Pinturas Encino,A2,02/03/2027,200', '1003,Telas Olmo,A3,03/03/2027,300']; assert.equal(lee('saldos', s).mapa.numero, 'Cliente'); const x = lee('saldos', s, { mapa: { numero: null } }); assert.ok(x.ok, x.texto); assert.equal(x.mapa.numero, undefined); assert.equal(x.mapa.cliente, 'Razón social'); assert.ok(x.renglones.every((y) => !y.numero));
});

test('Con dos columnas que se llaman igual lee la que se señala, y así la recuerda', () => {
  const T = 'Folio,Cliente,Fecha,Pesos,Pesos\n101,Norte,2026-12-01,100,450\n102,Sur,2026-12-02,200,650\n', hoy = '2026-12-20', con = (datos, contenido, mapa = {}) => cargaArchivo(datos, { tipo: 'saldos', contenido, hoy, corte: '2026-12-19', mapa });
  const pide = (saldo) => { const r = leeArchivo('saldos', T, { hoy, mapa: { saldo } }); return [r.suma, r.mapa?.saldo, r.sin_usar]; };
  assert.deepEqual(pide('columna 5'), [1100, 'Pesos (2 de 2)', ['Pesos (1 de 2)']]); assert.deepEqual(pide('columna 4'), [300, 'Pesos (1 de 2)', ['Pesos (2 de 2)']]); assert.deepEqual(pide('Pesos (2 de 2)'), pide('columna 5'));
  const duda = leeArchivo('saldos', T, { hoy, mapa: { saldo: 'Pesos' } }); assert.deepEqual([duda.ok, duda.texto, duda.columnas], [false, 'Hay 2 columnas «Pesos». Escoge cuál trae el saldo.', ['Folio', 'Cliente', 'Fecha', 'Pesos (1 de 2)', 'Pesos (2 de 2)']], 'no escoge por la persona');
  const r = con(VACIO, T, { saldo: 'columna 5' }); assert.equal(r.datos.archivo.suma, 1100); assert.equal(con(r.datos, T).leido.suma, 1100, 'la vez siguiente también'); assert.equal(con(r.datos, T.replace(/^([^,]+),/gm, (x) => `${x}x,`).replace('Folio,x', 'Folio,Notas')).leido.suma, 1100, 'aunque se recorra de lugar');
  assert.equal(con(r.datos, T.replace('Pesos,Pesos', 'Pesos,Dólares')).ok, false, 'si ya no hay dos, vuelve a preguntar');
  const vacia = leeArchivo('saldos', 'Folio,Cliente,Fecha,Pesos,Pesos\n101,Norte,2026-12-01,,450\n102,Sur,2026-12-02,,650\n', { hoy, mapa: { saldo: 'Pesos' } }); assert.equal(vacia.suma, 1100, 'si solo una trae algo, es esa');
});

test('Si el archivo no suma lo que dice su total, se dice al cargarlo y también después', () => {
  const G = 'Folio,Cliente,Fecha,Saldo\nF1,Norte,2026-12-01,100\nF2,Sur,2026-12-02,200\n', hoy = '2026-12-20', carga = (mas, datos = VACIO) => cargaArchivo(datos, { tipo: 'saldos', contenido: G + mas, hoy, corte: '2026-12-19' }), luego = (r) => cuadraConArchivo(prepara(JSON.parse(JSON.stringify(r.datos)), '2026-12-22'));
  const mal = carga(',Subtotal,,300\n,Total general,,350\n'), dice = 'No cuadra con tu archivo. Sus renglones suman $300 y su total general es de $350. Faltan $50.';
  assert.deepEqual([mal.control.frase, luego(mal).frase, luego(mal).cuadra, luego(mal).diferencia, luego(mal).cartera], [dice, dice, false, -50, 300]); assert.equal(luego(carga(',Total general,,350\n', mal.datos)).frase, dice, 'cargarlo otra vez no lo borra'); assert.match(luego(carga(',Total general,,290\n')).frase, /Sobran \$10\./);
  const bien = luego(carga(',Total general,,300\n', mal.datos)); assert.deepEqual([bien.frase, bien.comprobado], ['Cuadra con tu archivo: $300.', 'total'], 'un archivo que sí cuadra lo corrige');
  const sin = luego(carga('')); assert.deepEqual([sin.frase, sin.comprobado], ['Te deben $300. Tu archivo no trae un total general para comprobarlo.', null]);
  const grupos = carga('').ok && cargaArchivo(VACIO, { tipo: 'saldos', contenido: 'Folio,Cliente,Fecha,Saldo\nF1,Norte,2026-12-01,100\n,Subtotal,,100\nF2,Sur,2026-12-02,200\n,Subtotal,,200\n', hoy, corte: '2026-12-19' }); assert.deepEqual([luego(grupos).frase, luego(grupos).comprobado], ['Cuadra con la suma de los subtotales de tu archivo: $300.', 'subtotales']);
});
