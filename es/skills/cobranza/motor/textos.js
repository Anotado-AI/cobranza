// Cómo se escriben las cifras, las fechas y los mensajes de Cobranza. No calcula saldos: recibe lo ya calculado.

// ---------------------------------------------------------------- fechas
// Por fuera, toda fecha es texto 'AAAA-MM-DD'. Por dentro es un número de día, para restar sin líos de horario.

const MS = 86400000;
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** '2026-12-22' → número de día. Devuelve null si no es una fecha que exista. */
export function aDia(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? '');
  if (!m) return null;
  const dia = Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / MS);
  return aFecha(dia) === m[0] ? dia : null;
}
/** Número de día → '2026-12-22'. */
export const aFecha = (dia) => (dia === null || dia === undefined ? null : new Date(dia * MS).toISOString().slice(0, 10));
/** 0 es lunes y 6 es domingo. */
export const diaDeLaSemana = (dia) => (((dia + 3) % 7) + 7) % 7;
export const lunesDe = (dia) => dia - diaDeLaSemana(dia);
export const domingoDe = (dia) => lunesDe(dia) + 6;
/** El día hábil que cae `n` días después, sin contar sábados ni domingos. */
export function habil(dia, n) { while (n > 0) { dia += 1; if (diaDeLaSemana(dia) < 5) n -= 1; } return dia; }
/** Suma días a una fecha en texto. */
export const masDias = (fecha, n) => aFecha(aDia(fecha) + n);

const partes = (dia) => { const [a, m, d] = aFecha(dia).split('-').map(Number); return { a, m, d }; };

/** 'mar 22 dic' */
export function fechaCorta(fecha) {
  const dia = aDia(fecha), { m, d } = partes(dia);
  return `${DIAS[diaDeLaSemana(dia)].slice(0, 3)} ${d} ${MESES[m - 1].slice(0, 3)}`;
}
/** 'martes 22 de diciembre' */
export function fechaLarga(fecha) {
  const dia = aDia(fecha), { m, d } = partes(dia);
  return `${DIAS[diaDeLaSemana(dia)]} ${d} de ${MESES[m - 1]}`;
}
/** 'hoy', 'ayer', 'mañana', 'el viernes' si cae en la misma semana, y si no 'el viernes 8 de enero'. */
export function cuando(fecha, hoy) {
  const dia = aDia(fecha), h = aDia(hoy);
  if (dia === h) return 'hoy';
  if (dia === h - 1) return 'ayer';
  if (dia === h + 1) return 'mañana';
  if (lunesDe(dia) === lunesDe(h)) return `el ${DIAS[diaDeLaSemana(dia)]}`;
  return `el ${fechaLarga(fecha)}`;
}

/** Lo mismo, para un renglón angosto: 'el jueves' en esta semana y 'el 20 de septiembre' en las demás. */
export function cuandoCorto(fecha, hoy) { return cuando(fecha, hoy).replace(/^el [a-záéíóú]+ (?=[0-9])/, 'el '); }

// ---------------------------------------------------------------- cifras

const comas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** $1,790,800. Redondea al peso; para el monto exacto está pesosExactos. */
export function pesos(x) {
  const n = Math.round(Math.abs(x));
  return `${x < 0 && n ? '-' : ''}$${comas(n)}`;
}
/** $495,370.54, y sin centavos cuando son cero. Es la que va en los mensajes al cliente. */
export function pesosExactos(x) {
  const c = Math.round(Math.abs(x) * 100), resto = c % 100;
  return `${x < 0 && c ? '-' : ''}$${comas(Math.floor(c / 100))}${resto ? `.${String(resto).padStart(2, '0')}` : ''}`;
}
/** Pesos cerrados que suman lo mismo que el total cerrado. Los que quedaron más cerca del siguiente peso suben uno. Es para las columnas que alguien puede sumar a mano. */
export function redondeaQueSume(valores) {
  const c = valores.map((x) => Math.round(x * 100)), r = c.map((x) => Math.floor(x / 100));
  const faltan = Math.round(c.reduce((s, x) => s + x, 0) / 100) - r.reduce((s, x) => s + x, 0);
  c.map((x, i) => [x - r[i] * 100, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, faltan).forEach(([, i]) => { r[i] += 1; });
  return r;
}
/** $38.4 millones. Abajo de un millón escribe los pesos completos. Con `decimales: 2`, las cifras que se restan a la vista dan la misma cuenta. */
export function millones(x, decimales = 1) {
  if (Math.abs(x) < 999500) return pesos(x);
  const n = (Math.abs(x) / 1e6).toFixed(decimales);
  return `${x < 0 ? '-' : ''}$${n} ${Number(n) === 1 ? 'millón' : 'millones'}`;
}
export const plural = (n, uno, varios) => `${comas(n)} ${n === 1 ? uno : varios}`;

const CARDINAL = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
const ORDINAL = ['', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava', 'novena', 'décima'];
/** 5 → 'cinco'. En femenino, porque cuenta llamadas, promesas y facturas. De 13 en adelante, con número. */
export const enPalabra = (n) => CARDINAL[n] ?? comas(n);
export const ordinal = (n) => ORDINAL[n] ?? `número ${n}`;
/** ['a','b','c'] → 'a, b y c'. Con 'o' como segundo dato, 'a, b o c'. */
export function enLista(v, une = 'y') {
  if (v.length < 2) return v.join('');
  const u = v[v.length - 1], nexo = une === 'y' ? (/^h?[ií](?!e)/i.test(u) ? 'e' : 'y') : /^h?[oó]/i.test(u) ? 'u' : 'o';
  return `${v.slice(0, -1).join(', ')} ${nexo} ${u}`;
}
const TITULOS = /^(lic|licda|ing|c\.?\s?p|dra?|arq|mtr[oa]|profr?a?|sra?|srta|don|doña|d)(\.\s*|\s+)(?=\S)/i;
/** El nombre con el que se saluda: «Lic. Marta Ruiz» → «Marta». Nulo si no hay contacto. */
export function dePila(nombre) { let t = String(nombre ?? '').trim(); while (TITULOS.test(t)) t = t.replace(TITULOS, ''); return t.split(/\s+/)[0] || null; }
export const mayuscula = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- mensajes

/** Cambia cada {campo} por su dato. Si falta uno, lo dice en vez de dejar un hueco en el mensaje. Un dato vacío ('') sí se vale: no sale nada. */
export function llenaPlantilla(texto, campos) {
  const faltan = [];
  const lleno = texto.replace(/\{(\w+)\}/g, (_, k) => {
    if (campos[k] === undefined || campos[k] === null) { faltan.push(k); return ''; }
    return campos[k];
  });
  return { texto: lleno.replace(/ {2,}/g, ' ').replace(/ *\n */g, '\n').trim(), faltan };
}
/** Lo que ve Tesorería y no Cobranza: cuánto paga la empresa y de dónde sale. Sirve para no repetirlo aquí. */
export const DE_TESORERIA = /nómina|línea de crédito/i;
