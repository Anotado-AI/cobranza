// El pronóstico: en qué semana llega cada factura, qué tan seguro es y qué tanto se atinó.
// repartoPorSemana() solo reparte; las frases y la pantalla están en logica.js. Cuánto paga la empresa no se sabe ni se pregunta: si alcanza, lo decide Tesorería.

import { conCostumbre } from './director.js';
import { aDia, aFecha, cuando, lunesDe } from './textos.js';
import { ROTAS, abonoC, cent, cifra, juntaPares, reparte, sumaC } from './base.js';

/**
 * Cada factura abierta cae en un solo lugar: prometido o por costumbre en una de las N semanas, sin fecha, en aclaración, después, o `no_paga`.
 * `se_atrasan`: lo que tiene fecha por costumbre llega una semana después; lo que ya estaba sin fecha se queda sin fecha. Las promesas conservan su fecha, menos las de quien ha cumplido menos de la mitad, que pasan a «Sin fecha».
 * `sin`: clientes que se supone que no pagan.
 */
export function repartoPorSemana(v, { se_atrasan = false, sin = [], semanas: N = 8 } = {}) {
  const lunes = lunesDe(v.H), corre = se_atrasan ? 7 : 0, k = (D) => Math.floor((D - lunes) / 7), capa = () => Array.from({ length: N }, () => []);
  const prometido = capa(), costumbre = capa(), sin_fecha = [], aclaracion = [], despues = [], no_paga = [], dudosas = [], ocupadas = new Map(), fuera = new Set(sin), dejo = new Map(), yaNoPaga = (id) => dejo.get(id) ?? dejo.set(id, !!dejoDePagar(v, id)).get(id);
  const pon = (capaDe, f, c, D) => (k(D) < N ? capaDe[k(D)] : despues).push([f, c, D]);
  for (const p of v.promesas) if (p.estado === 'vigente') {
    const pares = reparte(v, { ...p, facturas: p.facturas.filter((x) => v.porId.get(x)?.abierta && !v.porId.get(x).aclaracion) }, p.pendienteC, ocupadas);
    if (!pares.length) continue;
    const cumple = v.cumplimiento(p.cliente), duda = se_atrasan && cumple.de >= 3 && cumple.cumplidas / cumple.de < 0.5;
    if (duda && !fuera.has(p.cliente)) dudosas.push({ cliente: p.cliente, nombre: v.nombre(p.cliente), para: aFecha(p.paraD), monto: sumaC(pares, (x) => x[1]) / 100, cumplio: cumple.texto });
    for (const [f, c] of pares) if (fuera.has(f.cliente)) no_paga.push([f, c]); else if (duda) sin_fecha.push([f, c]); else pon(prometido, f, c, p.paraD);
  }
  for (const f of v.abiertas) {
    if (f.aclaracion) { aclaracion.push([f, f.saldoC]); continue; }
    const c = f.saldoC - (ocupadas.get(f.id) || 0), llega = f.venceD + v.costumbre(f.cliente).retraso;
    if (c <= 0) continue;
    if (fuera.has(f.cliente)) no_paga.push([f, c]); else if (llega < v.H || yaNoPaga(f.cliente)) sin_fecha.push([f, c]); else pon(costumbre, f, c, llega + corre);
  }
  return { lunes, N, prometido, costumbre, sin_fecha, aclaracion, despues, no_paga, dudosas };
}

/** Quien pagaba, lleva 90 días sin pagar nada y ya se pasó de lo que acostumbra en algo vencido. El promedio de antes ya no dice cuándo va a pagar. */
export function dejoDePagar(v, id) {
  const k = v.costumbre(id), suyas = v.deCliente.get(id) ?? []; if (k.origen !== 'propia' || !suyas.some((f) => f.abierta && !f.aclaracion && f.dias > Math.max(0, k.retraso))) return null;
  const ultimo = Math.max(...suyas.flatMap((f) => [...f.abonos.map((a) => aDia(a.fecha)), ...(f.pagadaD === null ? [] : [f.pagadaD])]));
  return Number.isFinite(ultimo) && v.H - ultimo >= 90 ? { desde: aFecha(ultimo), texto: `Pagaba a los ${k.paga_a} días. No paga nada desde ${cuando(aFecha(ultimo), v.hoy)}.` } : null;
}

/** Cómo se dice lo que no está prometido. Si nadie tiene tres pagos todavía, no se sabe cuánto acostumbran tardar y se usa el vencimiento. */
export const comoLlegan = (v) => (conCostumbre(v) ? { nombre: 'Como suelen pagar', si: 'si pagan como acostumbran', paso: 'Ya pasó el día en que suelen pagar' } : { nombre: 'Cuando vence', si: 'si pagan el día en que vence', paso: 'Ya se venció' });

/** Los abonos entre dos días, en pares [factura, centavos]. */
const abonosEntre = (v, desde, hasta) => v.abonos.filter((a) => aDia(a.fecha) >= desde && aDia(a.fecha) <= hasta && abonoC(a) && v.porId.has(a.factura)).map((a) => [v.porId.get(a.factura), abonoC(a)]);
export const loQueYaEntro = (v) => cifra('Lo que ya entró de lunes a hoy', juntaPares(v, abonosEntre(v, lunesDe(v.H), v.H)));

/** De los cobros de la lista de hoy, lo que esta semana todavía no se cuenta en Pronóstico. `cobros` son [factura, centavos, ya se buscó]: `buscado` es la parte de clientes que hoy ya se buscaron. */
function fueraDeLaSemana(v, cobros, dentro) {
  const ya = new Map();
  for (const [f, c] of dentro) ya.set(f.id, (ya.get(f.id) || 0) + c);
  const l = cobros.map(([f, c, si]) => { const u = Math.min(c, ya.get(f.id) || 0); ya.set(f.id, (ya.get(f.id) || 0) - u); return [f, c - u, si]; }).filter((x) => x[1] > 0);
  return { depende: cifra('Lo de la lista de hoy que todavía está en duda', juntaPares(v, l)), buscado: sumaC(l.filter((x) => x[2]), (x) => x[1]) / 100 };
}

/**
 * Lo que entra de lunes a domingo, de lo más seguro a lo menos seguro: lo que ya entró, lo prometido, lo que llega por costumbre y lo que depende de los clientes que se buscan hoy.
 * `probable` suma los tres primeros. La usan Hoy, Pronóstico y el resumen, para que los tres digan lo mismo. `cobros` son los de la lista de hoy, y `buscado`, la parte de lo que está en duda que es de clientes que hoy ya se buscaron.
 */
export function estaSemana(v, cobros, r = repartoPorSemana(v)) {
  const junta = (que, pares) => cifra(que, juntaPares(v, pares)), ya_entro = loQueYaEntro(v), prometido = junta('Lo que prometieron para esta semana', r.prometido[0]), por_costumbre = junta(`Lo que llega esta semana ${comoLlegan(v).si}`, r.costumbre[0]), { depende, buscado } = fueraDeLaSemana(v, cobros, [...r.prometido[0], ...r.costumbre[0]]);
  const partes = [{ que: 'Ya entró', c: cent(ya_entro.valor) }, { que: 'Prometido', c: cent(prometido.valor) }, { que: comoLlegan(v).nombre, c: cent(por_costumbre.valor) }];
  return { ya_entro, prometido, por_costumbre, depende, buscado, probable: cifra('Lo que es probable que entre esta semana', partes), si_todos: cifra('Lo que entra si también pagan los que se buscan hoy', [...partes, { que: 'Depende de hoy', c: cent(depende.valor) }]) };
}

/** Lo que está en duda, en pesos cerrados: lo que falta por buscar y lo que ya se buscó suman el total. */
export function dudaEnPesos({ depende, buscado }) { const total = Math.round(depende.valor), ya = buscado === depende.valor ? total : Math.min(Math.round(buscado), total); return { total, buscado: ya, falta: total - ya }; }

/** La semana en pesos cerrados: ya entró, prometido y por costumbre suman lo probable. Lo que ya entró no cambia de un supuesto a otro ni por un peso. */
export function semanaEnPesos({ ya_entro, prometido, por_costumbre, probable }) {
  const ya = Math.round(ya_entro.valor), falta = Math.round(probable.valor) - ya, prom = por_costumbre.valor ? Math.min(Math.round(prometido.valor), falta) : falta;
  return { ya, falta, prom, cost: falta - prom };
}

/**
 * «¿Le atinamos?»: lo que el pronóstico esperaba de una fecha al domingo contra lo que entró en esos días. `antes` es la lectura de esa fecha.
 * Las diferencias por cliente suman la diferencia total.
 */
export function comparaPronostico(antes, v, { cuantos = 3 } = {}) {
  const r = repartoPorSemana(antes), junta = (l) => juntaPares(v, l), prometido = new Set(r.prometido[0].map(([f]) => f.cliente)), sin = new Set(r.sin_fecha.map(([f]) => f.cliente));
  const esperado = cifra('Lo que se esperaba', junta([...r.prometido[0], ...r.costumbre[0]])), entro = cifra('Lo que entró', junta(abonosEntre(v, antes.H, antes.domingo)));
  const por = new Map(), suma = (x, campo) => { const y = por.get(x.cliente) ?? { cliente: x.cliente, nombre: x.que, e: 0, r: 0 }; y[campo] += cent(x.valor); por.set(x.cliente, y); };
  esperado.cuenta.partes.forEach((x) => suma(x, 'e')); entro.cuenta.partes.forEach((x) => suma(x, 'r'));
  const causa = (x) => (x.r > x.e ? (sin.has(x.cliente) ? 'Pagó algo atrasado que no se esperaba' : 'Pagó antes de lo que acostumbra')
    : (v.deCliente.get(x.cliente) ?? []).some((f) => f.aclaracion) ? 'Quedó en aclaración' : prometido.has(x.cliente) && (v.promesasDe.get(x.cliente) ?? []).some((p) => ROTAS.includes(p.estado) && p.paraD >= antes.H && p.paraD <= antes.domingo) ? 'No cumplió su promesa' : 'Se tardó más de lo que acostumbra');
  const todos = [...por.values()].filter((x) => x.r !== x.e).sort((a, b) => Math.abs(b.r - b.e) - Math.abs(a.r - a.e)), demas = todos.slice(cuantos), quien = todos.slice(0, cuantos).map((x) => ({ cliente: x.cliente, nombre: x.nombre, esperado: x.e / 100, entro: x.r / 100, diferencia: (x.r - x.e) / 100, causa: causa(x) }));
  return { desde: antes.hoy, hasta: aFecha(antes.domingo), esperado, entro, diferencia: (cent(entro.valor) - cent(esperado.valor)) / 100, quien, los_demas: demas.length ? { clientes: demas.length, diferencia: sumaC(demas, (x) => x.r - x.e) / 100 } : null };
}
