// La empresa de ejemplo de punta a punta: cargar, anotar una semana y cargar otra vez. Lo esperado sale de quien hizo los datos, no del motor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../motor/logica.js';
import { cargaArchivo } from '../motor/carga_datos.js';
import { revisaCuentas } from './ayuda.js';

const lee = (n) => readFileSync(new URL(`../ejemplo/${n}`, import.meta.url)), DEBE = JSON.parse(lee('debe_salir.json')), HOY = DEBE.hoy;
const carga = (d, tipo, archivo, mas = {}) => { const r = cargaArchivo(d, { tipo, contenido: lee(archivo), hoy: HOY, ...mas }); assert.ok(r.ok, r.texto); return r; };
export function empieza() {
  let d = { ...L.VACIO, empresa: { nombre: 'Herrajes Monte Cedro', firma: 'Fabiola Rentería' } };
  for (const [tipo, archivo] of [['clientes', 'clientes.csv'], ['pagadas', 'facturas_pagadas.csv']]) d = carga(d, tipo, archivo).datos;
  return carga(d, 'saldos', 'saldos_8_marzo.csv', { corte: DEBE.corte });
}
const cent = (x) => Math.round(x * 100), id = (v, nombre) => [...v.clientes.values()].find((c) => c.nombre === nombre).id;

test('La primera carga cuadra al centavo con el archivo', () => {
  const r = empieza(), v = L.prepara(r.datos, HOY);
  assert.equal(r.primera, true); assert.equal(r.control.cuadra, true); assert.equal(cent(L.cartera(v).valor), cent(DEBE.saldos.suma)); assert.equal(v.abiertas.length, DEBE.saldos.facturas);
  assert.equal(cent(L.vencido(v).valor), cent(DEBE.saldos.vencido)); assert.equal(v.abiertas.filter((f) => f.dias > 0).length, DEBE.saldos.facturas_vencidas); assert.equal(v.clientes.size, DEBE.clientes); assert.equal(v.facturas.filter((f) => f.estado === 'pagada').length, DEBE.pagadas);
});

test('Cada pantalla suma lo que dice, y Pronóstico reparte toda la cartera', () => {
  const v = L.prepara(empieza().datos, HOY); for (const p of [L.pantallaHoy(v), L.pantallaClientes(v), L.pantallaPromesas(v), L.pantallaPronostico(v), L.pantallaPronostico(v, { se_atrasan: true }), L.resumenDirector(v)]) assert.ok(revisaCuentas(p) >= 0);
  assert.equal(L.pantallaPronostico(v).cuadre.cuadra, true); assert.equal(L.pantallaPronostico(v, { se_atrasan: true }).cuadre.cuadra, true); assert.ok(L.pantallaHoy(v).lista.length >= 4);
});

test('Una semana de trabajo: promesa en dos pagos, no contestó, dice que pagó, aclaración y el segundo archivo', () => {
  let d = empieza().datos; const v0 = L.prepara(d, HOY), casa = id(v0, 'Remodelaciones Casa Lista'), hilo = id(v0, 'Muebles Hilo Negro'), maderas = id(v0, 'Maderas Paso Hondo'), hoteles = id(v0, 'Hoteles Bahía Serena');
  const anota = (hoy, x) => { const r = L.anota(d, hoy, x); assert.ok(r.ok, r.texto); d = r.datos; }, monto = (c) => L.pantallaHoy(L.prepara(d, HOY)).lista.find((x) => x.cliente === c).monto.valor, total = monto(casa);
  anota(HOY, { cliente: casa, resultado: 'prometio', pagos: [{ para: '2027-03-12', monto: 10000 }, { para: '2027-03-19', monto: total - 10000 }] }); anota(HOY, { cliente: hilo, resultado: 'no_contesto' }); anota(HOY, { cliente: maderas, resultado: 'dice_que_pago' }); anota(HOY, { cliente: hoteles, resultado: 'pidio_aclaracion', motivo: 'Llegó menos de lo que pidió', responsable: 'Almacén' });
  const p = L.pantallaHoy(L.prepara(d, HOY)); assert.deepEqual(p.hechas.map((x) => x.cliente).sort(), [casa, hilo, maderas, hoteles].sort()); assert.equal(cent(L.cartera(L.prepara(d, HOY)).valor), cent(DEBE.saldos.suma), 'anotar no cambia lo que deben');
  const manana = L.pantallaHoy(L.prepara(d, '2027-03-10')).lista; assert.ok(manana.some((x) => x.cliente === hilo)); assert.equal(manana.find((x) => x.cliente === maderas).caso, 'comprobante'); assert.equal(manana.some((x) => x.cliente === casa && x.motivo === 'sin_gestion'), false);
  const S = DEBE.segunda_carga, r = cargaArchivo(d, { tipo: 'saldos', contenido: lee('saldos_15_marzo.csv'), hoy: S.hoy, corte: S.corte }); assert.ok(r.ok, r.texto);
  const v = L.prepara(r.datos, S.hoy); assert.equal(r.control.cuadra, true); assert.equal(cent(L.cartera(v).valor), cent(S.suma)); assert.equal(v.abiertas.length, S.facturas); assert.equal(r.cambios.nuevas.facturas, S.nuevas); revisaCuentas(r.cambios);
  const suyas = v.promesasDe.get(casa); assert.deepEqual(suyas.map((x) => x.estado), ['rota', 'vigente'], 'el primer pago no llegó y el segundo todavía no se vence'); assert.ok(r.por_revisar.length > 0); assert.equal(L.pantallaPronostico(v).cuadre.cuadra, true);
});
