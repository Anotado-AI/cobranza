// Decide qué renglones de un archivo son totales. Es la misma regla con que leen las demás apps.
import { sinAcentos } from './comun.js';

const DICE_TOTAL = /^((gran |grand |sub[ -]?)?total(es)?( general(es)?)?|sumas?|suman|suma total)[: ]*$/;                       // «Total» y nada más
const SIN_DUDA = /^(gran(d)? total|sub[ -]?total(es)?|totales|total(es)? general(es)?|sumas|suman|suma total)[: ]*$/;              // nadie se llama así
const EMPIEZA_TOTAL = /^((gran |grand |sub[ -]?)?total(es)?|sumas?|suman)\b/, ACABA_TOTAL = /[ :-]+total(es)?[: ]*$/;             // «Total Celaya» y «Celaya Total»
const PUEDE_SER = /^[^\p{L}\d]*((gran |grand |sub[ -]?)?total|suma|(\p{L} ){4,}\p{L}([^\p{L}]|$))|total(es)?[^\p{L}\d]*$/iu;
const IMPUESTO = /^(mas |menos )?(i\.?v\.?a\.?|ieps|isr|impuestos?|retencion(es)?|descuentos?)( (de|del|iva|isr|ieps|trasladad[oa]s?|retenid[oa]s?|al|tasa)\b)*[\s\d%.,:()]*$/;          // el de la factura; «Impuestos sobre nómina» es un gasto
// «Total de ventas», «Saldo total por cobrar» o «Total noviembre 2026»: palabras de un reporte, no de una empresa
const DE_REPORTE = new Set('de del la las los el en por al a y con sin mas antes iva neto bruto cliente clientes cte ctes factura facturas documento documentos doctos docs registros renglones partidas venta ventas cartera saldo saldos cobrar pagar vencido vencida vencidos vencidas vencer periodo mes ano dia semana reporte hoja pagina archivo facturado final acumulado pesos mxn mn usd dolares importe importes monto montos gasto gastos ingreso ingresos costo costos contado credito adeudo pendiente cobrado pagado utilidad piezas enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' '));
const DE_UN_GRUPO = /^(clientes?|ctes?|sucursal(es)?|vendedor(es)?|agentes?|zona|ruta|tienda|almacen|bodega|plaza|linea|familia|departamento|categoria|proveedor|mes|dia|semana|caja|turno|cuenta)\b/;
const deReporte = (x) => DE_UN_GRUPO.test(x) || x.replace(/[^a-z ]+/g, ' ').split(' ').filter(Boolean).every((p) => DE_REPORTE.has(p));
const sinAdorno = (x) => sinAcentos(x ?? '').replace(/^[^a-z0-9]+/, '').replace(/[*=_\s-]+$/, '').replace(/^([a-z] ){4,}[a-z](?![a-z])/, (l) => l.replace(/ /g, ''));   // «*** TOTAL ***» y «T O T A L» también lo son
const ES_CLAVE = /^[a-z]{0,5}[-/]?\d[\d/-]*$/i;                                // «A-1024» o «15/11/2026»: en esa columna no va un nombre
const SON_MARCA = new Set(['linea', 'marca', 'unidad']);                       // columnas que se usan y no traen el nombre de quien compra ni de lo que se vende

/** Qué tan claro dice un renglón que es un total: 'claro', 'solo' («Total» y nada más), 'nombre' («Total Celaya», y Celaya está en la tabla), 'quiza', 'acaba' o null. `nombra` dice si un nombre está en la tabla. */
const restoDe = (t) => (EMPIEZA_TOTAL.test(t) ? t.replace(EMPIEZA_TOTAL, '') : t.replace(ACABA_TOTAL, '')).replace(/^[: -]+/, '').replace(/^(de|del|por) (la |el |los |las )?/, '');
function dichoDe(x, nombra) {
  const t = sinAdorno(x);
  if (DICE_TOTAL.test(t)) return SIN_DUDA.test(t) ? 'claro' : 'solo';
  const empieza = EMPIEZA_TOTAL.test(t);
  if (!empieza && !ACABA_TOTAL.test(t)) return null;
  const resto = restoDe(t);
  return deReporte(resto) ? 'claro' : nombra(resto) ? 'nombre' : empieza ? 'quiza' : 'acaba';
}
const cortes = (x) => { const p = x.split(' '); return p.slice(1).map((_, i) => p.slice(0, i + 1).join(' ')).filter((y) => y.length > 3 && !/\d/.test(y)); };
// «Total Celaya» o «Total Muebles Roble», y ese nombre está en la tabla, completo o con su razón social
function creaNombra(nombres) {
  const vistos = new Set(nombres.filter((y) => y.length > 1 && !DICE_TOTAL.test(y))), comienzos = new Set([...vistos].filter((y) => !ACABA_TOTAL.test(y)).flatMap(cortes));          // el cliente «Energía Total» no prueba que haya uno que se llame «Energía»
  return (x) => x.length > 1 && (vistos.has(x) || comienzos.has(x) || cortes(x).some((y) => vistos.has(y)));
}
// Qué tanto abarca un total por lo que dice: 3 todo el archivo, 2 no lo aclara, 1 un grupo, 0 un nombre
const alcanceDe = (t, dicho) => (dicho === 'nombre' || dicho === 'quiza' || dicho === 'acaba' ? 0 : /general|^gran/.test(t) ? 3 : /^sub/.test(t) || DE_UN_GRUPO.test(restoDe(t)) ? 1 : 2);

/**
 * Decide qué renglones son totales y cuáles son datos, sin leer ningún archivo. Es la regla de todas las apps:
 *   1. Un renglón con un folio suyo es una operación, se llame como se llame.
 *   2. El total más amplio es el árbitro: entre contar un renglón o dejarlo fuera, gana la lectura con la que el detalle cuadra con ese total.
 *   3. Sin árbitro, lo que no es seguro queda en duda: se cuenta y la persona decide.
 *
 *   renglones   [{ nombre, montos: [número o null, …], grupo, folio }]. `grupo` es la lista de lo que agrupa, siempre en el mismo orden y con
 *               null donde el renglón no lo trae: ['2026-01'] es un total de enero, y [null], uno de todo el archivo. `folio`, solo si el archivo trae uno
 *   conocidos   nombres que ya son de la empresa: son datos mientras el árbitro no diga lo contrario. Si uno sale dos veces en el mismo grupo, el que
 *               más se parece a la suma de los demás queda en duda
 *
 * Devuelve { renglones: [{ es: 'dato' | 'total' | 'duda', porque, montos }], cierres: [{ n, general, archivo, leido, falta, cuadra }], cuadra }.
 * `cierres` compara cada total con lo que abarca; `general` dice si ningún otro lo abarca a él. `cuadra` es null si no hay un total general.
 * Un renglón también puede traer `pista` ('dato', 'total' o 'duda'), lo que parece por su forma y el árbitro puede cambiar; `seguro` ('dato' o 'total'), lo
 * que la app sabe y nada cambia; y `cuantos`, si resume varios.
 */
export function juzgaTotales(renglones, { conocidos = [] } = {}) {
  const cent = (x) => (Number.isFinite(x) ? Math.round(x * 100) : null), nada = (x) => x === null || x === undefined || x === '', son = new Set(conocidos.map(sinAdorno));
  const R = renglones.map((r, n) => ({ n, t: sinAdorno(r.nombre), nombre: String(r.nombre ?? '').trim(), folio: nada(r.folio) ? null : String(r.folio).trim(), pista: r.pista, seguro: r.seguro, cuantos: r.cuantos ?? 1, montos: (r.montos ?? []).map(cent), grupo: (Array.isArray(r.grupo) ? r.grupo : [r.grupo]).map((x) => (nada(x) ? null : sinAcentos(String(x)).trim())) }));
  const nombra = creaNombra(R.flatMap((r) => [r.t, ...r.grupo.filter(Boolean)])), folios = new Map(); for (const r of R) if (r.folio) folios.set(r.folio, (folios.get(r.folio) ?? 0) + 1);
  const ancho = R.reduce((m, r) => Math.max(m, r.montos.length), 0), clave = (r) => (r.clave ??= JSON.stringify(r.grupo)), abarca = (t, r) => t.grupo.every((x, i) => x === null || x === r.grupo[i]);
  const es = Array(R.length).fill(null), porque = Array(R.length).fill(null), pon = (r, que, por) => { es[r.n] = que; porque[r.n] = por; };
  for (const r of R) {
    r.dicho = r.t ? dichoDe(r.nombre, nombra) : null; r.alcance = alcanceDe(r.t, r.dicho); r.resto = r.dicho === 'nombre' ? restoDe(r.t) : null;
    if (r.seguro) pon(r, r.seguro, 'así lo dice la app');
    else if (!r.dicho) pon(r, 'dato', null);
    else if (r.folio && folios.get(r.folio) === 1) pon(r, 'dato', 'trae un folio suyo');
    else if (r.dicho === 'claro' && !r.pista && !son.has(r.t)) pon(r, 'total', 'dice que es un total');
  }
  const fijos = R.filter((r) => es[r.n] === 'dato'), dudosos = R.filter((r) => !es[r.n]), suyo = (t, r) => r.t === t.resto || r.t.startsWith(`${t.resto} `) || t.resto.startsWith(`${r.t} `) || r.grupo.includes(t.resto);
  const agrega = (s, r) => { r.montos.forEach((x, i) => { s.montos[i] += x ?? 0; }); s.cuantos += r.cuantos; return s; }, vacia = () => ({ montos: Array(ancho).fill(0), cuantos: 0 }), bases = new Map();
  const entra = (t, r) => r !== t && abarca(t, r) && (t.resto === null || (r.t !== '' && suyo(t, r)));
  const sumaDe = (t, S) => {                                                   // lo que abarca un total, con los dudosos que se cuentan
    const k = `${clave(t)} ${t.resto ?? ''}`; if (!bases.has(k)) bases.set(k, fijos.filter((r) => entra(t, r)).reduce(agrega, vacia()));
    const b = bases.get(k), s = { montos: [...b.montos], cuantos: b.cuantos }; for (const r of S) if (entra(t, r)) agrega(s, r); return s;
  };
  const igual = (t, s) => t.montos.some((x) => x) && s.cuantos > 0 && t.montos.every((x, i) => x === null || Math.abs(s.montos[i] - x) <= Math.min(50, s.cuantos / 2));
  const mayor = (l) => l.reduce((m, r) => (!m || r.alcance >= m.alcance ? r : m), null);
  // «Total Celaya», y su monto es el de Celaya. Si hay varios así, el archivo trae un total por nombre
  const porNombre = dudosos.filter((r) => r.resto !== null && igual(r, sumaDe(r, []))); for (const r of porNombre) if (porNombre.length > 1) pon(r, 'total', 'su monto es la suma de ese nombre'); else r.pista ??= 'total';

  // Prueba qué dudosos hay que contar para que el detalle cuadre con el total más amplio de cada grupo. Va del grupo más chico al archivo completo, que tiene la última palabra
  const quedan = dudosos.filter((r) => !es[r.n]), claves = new Map(); for (const r of R) if (r.dicho && es[r.n] !== 'dato' && !claves.has(clave(r))) claves.set(clave(r), r.grupo);
  const prueba = (g, partes) => {                                              // partes: listas de renglones que se cuentan o se dejan fuera juntos
    const deG = clave({ grupo: g }), enG = (r) => clave(r) === deG, libres = new Set(partes.flat()), yaSon = quedan.filter((r) => !libres.has(r) && es[r.n] === 'dato' && abarca({ grupo: g }, r)), fuera = R.filter((r) => enG(r) && !libres.has(r) && es[r.n] === 'total' && r.alcance > 0), buenas = [];
    for (let b = 0; b < 2 ** partes.length; b++) {
      const S = partes.filter((_, i) => b & (1 << i)).flat(), no = partes.filter((_, i) => !(b & (1 << i))).flat(), t = mayor([...fuera, ...no.filter((r) => enG(r) && r.dicho === 'solo')].sort((x, y) => x.n - y.n));
      if (!t || (libres.has(t) && !S.length && no.length < 2) || !igual(t, sumaDe(t, [...yaSon, ...S]))) continue;
      buenas.push({ S: new Set(S), van: S.filter((r) => r.pista === 'dato' || son.has(r.t)).length + no.filter((r) => r.pista === 'total').length });
    }
    const mejores = buenas.filter((x) => x.van === Math.max(...buenas.map((y) => y.van))); if (!mejores.length) return false;
    for (const r of libres) {
      const dentro = mejores.filter((x) => x.S.has(r)).length;
      if (dentro === mejores.length) pon(r, 'dato', 'con él, el detalle cuadra con el total que trae el archivo'); else if (!dentro) pon(r, 'total', 'sin él, el detalle cuadra con el total que trae el archivo'); else es[r.n] = porque[r.n] = null;
    }
    return true;
  };
  const juntos = (l) => { const m = new Map(); for (const r of l) if (m.has(r.nombre)) m.get(r.nombre).push(r); else m.set(r.nombre, [r]); return [...m.values()]; }, sueltos = (l) => l.map((r) => [r]);
  for (const g of [...claves.values()].sort((a, b) => b.filter(Boolean).length - a.filter(Boolean).length)) {
    const todos = quedan.filter((r) => abarca({ grupo: g }, r)), nuevos = todos.filter((r) => !es[r.n]);
    for (const [partes, tope] of [[sueltos(nuevos), 10], [juntos(nuevos), 10], [sueltos(todos), 12], [juntos(todos), 10]]) if (partes.length && partes.length <= tope && prueba(g, partes)) break;
  }
  // Un mismo nombre se decide junto: si la venta prueba que TOTAL es una familia, sus piezas y su costo también se cuentan
  for (const l of juntos(quedan)) { const que = new Set(l.map((r) => es[r.n]).filter(Boolean)); if (que.size === 1) for (const r of l) if (!es[r.n]) pon(r, [...que][0], porque[l.find((x) => es[x.n]).n]); }
  // Un nombre conocido prueba un renglón por grupo. De los repetidos, el que más se parece a la suma de los demás es el que se pregunta
  const repetidos = new Set(), porGrupo = new Map(); for (const r of quedan) if (es[r.n] !== 'total' && son.has(r.t)) { const k = `${clave(r)} ${r.t}`; porGrupo.set(k, [...(porGrupo.get(k) ?? []), r]); }
  for (const l of porGrupo.values()) if (l.length > 1) {
    const lejos = (r) => { const i = r.montos.findIndex((x) => x), s = i < 0 ? 0 : sumaDe(r, l).montos[i]; return i < 0 ? Infinity : Math.abs(r.montos[i] - s); }; repetidos.add(l.reduce((m, r) => (lejos(r) < lejos(m) ? r : m)));
  }
  for (const r of quedan.filter((x) => !es[x.n])) {
    const s = sumaDe(r, quedan.filter((x) => es[x.n] === 'dato'));
    if (r.pista === 'total') pon(r, 'total', r.resto === null ? 'dice que es un total' : 'su monto es la suma de ese nombre');
    else if (r.pista !== 'dato' && repetidos.has(r)) pon(r, 'duda', 'ese nombre sale dos veces en su grupo, y uno de los dos parece el total');
    else if (r.pista === 'dato' || son.has(r.t)) pon(r, 'dato', son.has(r.t) ? 'ese nombre ya es de la empresa' : null);
    else if (!r.pista && r.dicho === 'acaba') pon(r, 'dato', null);
    else if (!r.pista && r.dicho === 'solo' && s.cuantos > 1 && igual(r, s)) pon(r, 'total', 'su monto es la suma de los demás');
    else pon(r, 'duda', 'dice «total», y ningún otro total del archivo lo aclara');
  }

  const totales = R.filter((r) => es[r.n] === 'total'), datos = quedan.filter((r) => es[r.n] !== 'total'), cuentan = R.filter((r) => es[r.n] !== 'total');
  const cierres = totales.map((t) => {
    const suyos = totales.filter((x) => x.alcance > 0 && clave(x) === clave(t)), arriba = totales.some((x) => x.alcance > 0 && clave(x) !== clave(t) && abarca(x, t)), dentro = cuentan.filter((r) => entra(t, r)); let s = sumaDe(t, datos);
    const alFinal = dentro.every((r) => r.n < t.n) || dentro.every((r) => r.n > t.n), unSubtotal = suyos.every((x) => x.alcance === 1);
    const general = t.alcance > 0 && !arriba && mayor(suyos) === t && !unSubtotal && (alFinal || igual(t, s));
    if (!general && t.alcance > 0 && suyos.length > 1 && !igual(t, s)) {       // uno de varios del mismo grupo: suma lo que va desde el anterior
      const antes = suyos.filter((x) => x.n < t.n).at(-1)?.n ?? -1, tramo = dentro.filter((r) => r.n > antes && r.n < t.n); if (tramo.length) s = tramo.reduce(agrega, vacia());
    }
    const de = (f) => t.montos.map((x, i) => (x === null ? null : f(x, i) / 100));
    return { n: t.n, general, archivo: de((x) => x), leido: de((_, i) => s.montos[i]), falta: de((x, i) => x - s.montos[i]), cuadra: igual(t, s) || t.montos.every((x, i) => x === null || x === s.montos[i]) };
  });
  const generales = cierres.filter((c) => c.general);
  return { renglones: R.map((r) => ({ es: es[r.n], porque: porque[r.n], montos: renglones[r.n].montos ?? [] })), cierres, cuadra: generales.length ? generales.every((c) => c.cuadra) : null };
}
