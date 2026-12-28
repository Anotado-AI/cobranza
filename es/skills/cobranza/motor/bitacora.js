// Lo que la persona anota desde la app, en su orden y con sus palabras, para enseñárselo, compararlo con el archivo que sigue y poder quitarlo. No guarda nada.
import { anota, decideSurtido } from './logica.js';
import { mayuscula } from './textos.js';

const DICE = { prometio: 'prometió pagar', pago: 'ya pagó', dice_que_pago: 'dice que ya pagó', confirmo: 'confirmó su pago', no_contesto: 'no contestó', mensaje: 'recibió un mensaje', pidio_aclaracion: 'pidió una aclaración', resuelta: 'ya tiene resuelta su aclaración', otro: 'tiene una nota nueva' };
const nombreDe = (datos, id) => datos.clientes.find((c) => c.id === id)?.nombre ?? 'El cliente';

/** «Cliente 9 prometió pagar»: qué pasó con un cliente, según lo que se anotó. `lo` lleva el resultado, que en el surtido es 'detuvo' o 'surte'. */
export const loQueDice = (nombre, { resultado }) => `${mayuscula(nombre)} ${{ detuvo: 'tiene el surtido detenido', surte: 'se surte otra vez' }[resultado] ?? DICE[resultado] ?? 'tiene una nota nueva'}`;

/**
 * Anota una gestión o una decisión de surtido. `lo` lleva los campos de anota() o los de decideSurtido(), que son { cliente, detenido }, y además `dice`, la frase que se va a leer.
 * Devuelve { ok, datos, anotado } o { ok: false, falta, texto }.
 */
export function captura(datos, hoy, { dice = null, ...lo }) {
  const surte = 'detenido' in lo, resultado = surte ? (lo.detenido ? 'detuvo' : 'surte') : lo.resultado, r = surte ? decideSurtido(datos, hoy, lo) : anota(datos, hoy, lo); if (!r.ok) return r;
  const antes = datos.bitacora ?? [], anotado = {
    id: Math.max(0, ...antes.map((x) => x.id)) + 1, fecha: hoy, saldos_de: datos.cargado ?? null, clase: surte ? 'surtido' : 'gestion', dice: dice || loQueDice(nombreDe(datos, lo.cliente), { resultado }),
    datos: { cliente: lo.cliente, resultado, monto: lo.monto ?? (lo.pagos?.reduce((s, p) => s + p.monto, 0) || null), para: lo.para ?? null, nuevos: r.nuevos },
  };
  return { ok: true, datos: { ...r.datos, bitacora: [...antes, anotado] }, anotado };
}

/** Quita algo que se anotó y deja todo como si no se hubiera anotado. Ya no se puede cuando otro archivo de saldos lo tomó en cuenta. */
export function quita(datos, id) {
  const x = (datos.bitacora ?? []).find((y) => y.id === id), no = (texto) => ({ ok: false, falta: 'id', texto }); if (!x) return no('Eso ya no está anotado.');
  if ((x.saldos_de ?? null) !== (datos.cargado ?? null)) return no('Ya cargaste otros saldos después de anotarlo, así que no se puede quitar. Anota lo que pasó después.');
  const n = x.datos.nuevos, son = (l) => new Set((l ?? []).map((y) => y.id)), ids = { gestiones: son(n.gestion ? [n.gestion] : []), promesas: son(n.promesas), abonos: son(n.abonos), aclaraciones: son(n.aclaraciones) }, sin = (k) => datos[k].filter((y) => !ids[k].has(y.id));
  if (datos.abonos.some((a) => ids.abonos.has(a.id) && a.contado)) return no('Ese pago ya se comparó con tu archivo, así que no se puede quitar.');
  const otra = son(n.reemplazadas), abre = son(n.cerradas), surtido = [...(datos.surtido ?? [])];
  for (const s of n.surtido ?? []) { const i = surtido.findLastIndex((y) => y.cliente === s.cliente && y.fecha === s.fecha && y.detenido === s.detenido); if (i >= 0) surtido.splice(i, 1); }
  const sal = { ...datos, gestiones: sin('gestiones'), abonos: sin('abonos'), surtido, bitacora: datos.bitacora.filter((y) => y !== x),
    promesas: sin('promesas').map((p) => { if (!otra.has(p.id)) return p; const { reemplazada, ...queda } = p; return queda; }), aclaraciones: sin('aclaraciones').map((a) => (abre.has(a.id) ? { ...a, cerrada: null } : a)) };
  return { ok: true, datos: sal, quitado: x, quitados: Object.fromEntries(Object.entries(ids).map(([k, s]) => [k, [...s]])) };
}

/** Lo que se anotó entre el archivo de saldos anterior y el de ahora. */
export const anotadoAntes = (datos, antes) => (antes ? (datos.bitacora ?? []).filter((x) => (x.saldos_de ?? null) === (antes.cargado ?? null)) : []);

/** Los datos como estaban el día que se cargaron esos saldos, sin lo que se anotó después. */
export function comoEmpezo(datos) {
  let d = datos; for (const x of [...(datos?.bitacora ?? [])].reverse()) if (x.fecha > datos.cargado) { const r = quita(d, x.id); if (r.ok) d = r.datos; } return d;
}

/** Los datos como estaban hace una semana, o null si todavía no la hay. `copias` son las que se guardan antes de cada archivo de saldos. */
export function haceUnaSemana(datos, copias, dia) {
  const son = [...copias, datos].filter((d) => d.cargado && d.cargado <= dia).sort((a, b) => (a.cargado < b.cargado ? -1 : 1)); return son.length ? son.at(-1) : null;
}
