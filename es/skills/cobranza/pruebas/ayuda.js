// Lo que usan todas las pruebas.
import assert from 'node:assert/strict';

export const c = (x) => Math.round(x * 100);

/** Recorre una salida completa y revisa que toda cifra que dice ser una suma dé lo que suman sus partes. Devuelve cuántas revisó. */
export function revisaCuentas(x, camino = '') {
  if (x === null || typeof x !== 'object') return 0;
  let n = 0;
  if (x.cuenta?.como === 'suma') {
    assert.equal(x.cuenta.partes.reduce((s, p) => s + c(p.valor), 0), c(x.valor), `No suma: ${camino} (${x.cuenta.texto})`);
    n += 1;
  }
  if (x.cuenta?.como === 'division') { const [a, b] = x.cuenta.partes; n += 1; assert.ok(Number.isFinite(a.valor / b.valor)); }
  if (x.cuenta?.como === 'promedio') {
    const peso = x.cuenta.partes.reduce((s, p) => s + p.monto, 0), dias = x.cuenta.partes.reduce((s, p) => s + p.monto * p.dias, 0);
    assert.equal(Math.floor(dias / peso + 0.5), x.valor, `No da el promedio: ${camino}`); n += 1;
  }
  for (const [k, y] of Object.entries(x)) n += revisaCuentas(y, `${camino}/${k}`);
  return n;
}

/** Todos los textos de una salida, para revisar cómo están escritos. */
export function textos(x) {
  if (typeof x === 'string') return [x];
  if (x === null || typeof x !== 'object') return [];
  return Object.values(x).flatMap(textos);
}

/** Un juego de datos chico: un cliente, sin facturas. Cada prueba le agrega lo suyo. */
export const base = (mas = {}) => ({
  corte: null, empresa: { nombre: 'Mi Empresa', firma: 'Ana Ruiz' },
  clientes: [{ id: 'a', nombre: 'Cliente A', plazo: 30, contacto: 'Luis Mora' }],
  facturas: [], abonos: [], notas_credito: [], promesas: [], gestiones: [], aclaraciones: [], ...mas,
});
export const fac = (id, vence, saldo, mas = {}) => ({ id, folio: id, cliente: 'a', fecha: null, vence, importe: saldo, saldo, estado: 'abierta', ...mas });
