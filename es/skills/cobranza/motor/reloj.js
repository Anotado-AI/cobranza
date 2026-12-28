// Reloj: dice qué día es hoy y convierte entre días contados y fechas.
//
// En los registros, los días son números enteros, igual que en la empresa de ejemplo, y las cuentas de cada app los usan así.
// El reloj sabe a qué fecha corresponde cada número. Hay dos, con la misma interfaz:
//   relojDeEjemplo  es de la demostración del sitio de Anotado. Aquí no se usa.
//   relojReal       el día 0 es siempre el martes 4 de enero de 2000, así que un día guardado significa lo mismo mañana.
// En los dos el día 0 es martes, de modo que la fórmula del día de la semana de la empresa de ejemplo sirve igual.

import { ErrorDeApp, partesDe, numeroDeDia, diaDeNumero, aIso } from './comun.js';
import { fechaCorta, fechaLarga, nombreDelMes, cuando } from './formato.js';

export const DIA_CERO_REAL = '2000-01-04';                                    // no se cambia nunca: lo usan los datos guardados
// La demostración del sitio vive siempre en un mismo martes; la app de la persona usa la fecha de hoy. El año solo sirve para que ese día caiga en martes y febrero
// tenga 28 días: no se enseña en ninguna pantalla.
export const FECHA_DE_EJEMPLO = '2023-09-12';
const deFecha = (fecha) => { const { a, m, d } = partesDe(fecha); return numeroDeDia(a, m, d); };
const lunesDe = (dia) => Math.floor((dia + 1) / 7) * 7 - 1;                   // el día -1 es lunes

function creaReloj(cero, leeHoy, propio) {
  const oyentes = new Set();
  const reloj = {
    get hoy() { return leeHoy(); },
    dia_cero: aIso(diaDeNumero(cero)),
    // De día contado a fecha, y de regreso
    iso: (dia) => aIso(diaDeNumero(cero + dia)),
    fecha: (dia) => { const { a, m, d } = diaDeNumero(cero + dia); return new Date(a, m - 1, d); },
    dia: (fecha) => deFecha(fecha) - cero,
    // Las semanas van de lunes a domingo. La 0 es la que corre; -1, la pasada
    semanaDe: (dia) => (lunesDe(dia) - lunesDe(leeHoy())) / 7,
    lunesDe,
    domingoDe: (dia) => lunesDe(dia) + 6,
    // Para escribir: mar 12 sep · martes 12 de septiembre · hace 3 días. Con datos propios, la larga lleva el año
    corta: (dia, opciones) => fechaCorta(reloj.iso(dia), opciones),
    larga: (dia, opciones) => fechaLarga(reloj.iso(dia), { anio: reloj.modo === 'real', ...opciones }),
    cuando: (dia) => cuando(dia, leeHoy()),
    get mesEnCurso() { return reloj.mesDe(leeHoy()); },
    alCambiar: (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  Object.defineProperties(reloj, Object.getOwnPropertyDescriptors(propio(reloj, () => oyentes.forEach((fn) => fn(reloj)))));
  return Object.freeze(reloj);
}

// `meses` son las filas de EMPRESA.calendario.meses. El mes en curso se llama como el mes de hoy, y los demás se cuentan desde
// él: así no se repite ni se salta ninguno, aunque los meses del ejemplo no empiecen en día primero.
export function relojDeEjemplo({ ahora = FECHA_DE_EJEMPLO, meses = [], semanas = 8 } = {}) {
  const cero = lunesDe(deFecha(ahora) - deFecha(DIA_CERO_REAL)) + 1 + deFecha(DIA_CERO_REAL);
  const enCurso = meses.find((m) => m.dia_inicio <= 0 && 0 <= m.dia_fin);
  const hoy0 = diaDeNumero(cero);
  const tabla = new Map(!enCurso ? [] : meses.map((m) => {
    const n = hoy0.a * 12 + hoy0.m - 1 + m.mes - enCurso.mes, nombre = nombreDelMes((n % 12) + 1);
    return [m.mes, Object.freeze({ ...m, nombre, corto: nombre.slice(0, 3), anio: Math.floor(n / 12) })];
  }));
  const deLosMeses = { mes: (k) => tabla.get(k) ?? null, mesDe: (dia) => meses.find((m) => m.dia_inicio <= dia && dia <= m.dia_fin)?.mes ?? null };
  let semana = 0;
  // El mismo calendario, parado en una fecha: con él se calcula cómo estaba o cómo va a estar la empresa sin mover el reloj de todos
  const parado = (dia) => creaReloj(cero, () => dia, () => ({ modo: 'ejemplo', semana: dia / 7, semanas, puedeAvanzar: false, avanza: () => false, regresa: () => false, en: parado, ...deLosMeses }));
  return creaReloj(cero, () => semana * 7, (reloj, avisa) => ({
    modo: 'ejemplo',
    get semana() { return semana; },
    semanas,
    get puedeAvanzar() { return semana < semanas; },
    avanza() { if (semana >= semanas) return false; semana += 1; avisa(); return true; },
    regresa() { if (semana === 0) return false; semana = 0; avisa(); return true; },
    en: parado,
    ...deLosMeses,
  }));
}

// `ahora` es una función para poder probarlo con otra fecha. El mes 0 es enero de 2000, y el ejercicio, el año de calendario.
export function relojReal({ ahora = () => new Date() } = {}) {
  const cero = deFecha(DIA_CERO_REAL), [a0] = DIA_CERO_REAL.split('-').map(Number);
  return creaReloj(cero, () => deFecha(ahora()) - cero, (reloj) => ({
    modo: 'real',
    semana: 0,
    semanas: 0,
    puedeAvanzar: false,
    avanza() { throw new ErrorDeApp('solo_ejemplo', 'Solo se puede adelantar el tiempo en la empresa de ejemplo.'); },
    regresa: () => false,
    mes(k) {
      const a = a0 + Math.floor(k / 12), m = ((k % 12) + 12) % 12 + 1, nombre = nombreDelMes(m);
      const inicio = numeroDeDia(a, m, 1) - cero, fin = numeroDeDia(m === 12 ? a + 1 : a, m === 12 ? 1 : m + 1, 1) - 1 - cero;
      return { mes: k, dia_inicio: inicio, dia_fin: fin, mes_del_ejercicio: m, nombre, corto: nombre.slice(0, 3), anio: a };
    },
    mesDe(dia) { const { a, m } = diaDeNumero(cero + dia); return (a - a0) * 12 + m - 1; },
  }));
}
