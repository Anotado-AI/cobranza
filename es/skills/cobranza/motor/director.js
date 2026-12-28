// Lo que lee quien dirige: a quién se le sigue surtiendo, qué clientes preocupan, de qué está hecho lo vencido y qué le toca decidir.

import { aDia, aFecha, cuando, enLista, enPalabra, mayuscula, pesos, plural, redondeaQueSume } from './textos.js';
import { normaNombre } from './conciliacion.js';
import { ROTAS, agrupa, cent, cifra, compara, porCliente, porFactura, sumaC } from './base.js';

const exceso = (v, f) => f.dias - Math.max(0, v.costumbre(f.cliente).retraso);
/** Si hay de dónde hablar de costumbre: alguien de los que deben ya tiene tres pagos o más. Con puros saldos no se dice «como siempre». */
export const conCostumbre = (v, l = v.abiertas) => l.some((f) => v.costumbre(f.cliente).origen === 'propia');
/** Cómo se dice que alguien se atrasó de más: contra su costumbre o, si todavía no se conoce la de nadie, contra su vencimiento. */
export const deMas = (v) => (conCostumbre(v, v.abiertas.filter((f) => f.dias > 0)) ? 'más que de costumbre' : 'diez días o más');
const conAbogado = (v, id) => !!v.clientes.get(id)?.con_abogado;
export const DE_MAS = 10;                 // días sobre su costumbre a partir de los que un atraso ya no es el de siempre
export const ACLARACION_VIEJA = 30;       // días con una aclaración abierta a partir de los que preocupa
const ACLARACION_DE_DIRECCION = 14;       // y a partir de los que ya le toca destrabarla a Dirección

/** Las facturas abiertas que ampara una promesa que no se cumplió. */
function rotasDe(v) { const m = new Set(); for (const p of v.promesas) if (ROTAS.includes(p.estado) && p.yaPaso) p.facturas.forEach((id) => m.add(id)); return m; }

/**
 * Los clientes que más preocupan. Cuenta lo que se salió de la costumbre del cliente por diez días o más, lo que prometieron y no llegó, y las aclaraciones de más de 30 días.
 * Lo que lleva el abogado va aparte, porque ya tiene quien lo vea. Van de mayor a menor por todo lo que tienen vencido.
 */
export function riesgos(v, cuantos = 5) {
  const rotas = rotasDe(v), vieja = (f) => f.aclaracion && v.H - aDia(f.aclaracion.abierta) > ACLARACION_VIEJA;
  const enRiesgo = v.abiertas.filter((f) => !conAbogado(v, f.cliente) && (f.aclaracion ? vieja(f) : f.dias > 0 && (rotas.has(f.id) || exceso(v, f) >= DE_MAS)));
  // El monto es todo lo vencido del cliente, el mismo que enseñan Clientes y su ficha.
  const todo = (id) => v.deCliente.get(id).filter((f) => f.abierta && (f.dias > 0 || enRiesgo.includes(f))), debeVencidoC = (x) => sumaC(todo(x.cliente), (f) => f.saldoC);
  const chica = 0.01 * sumaC(v.abiertas.filter((f) => f.dias > 0), (f) => f.saldoC);   // con menos del 1% de lo vencido no preocupa
  return porCliente(v, enRiesgo).filter((x) => debeVencidoC(x) >= chica).sort((a, b) => debeVencidoC(b) - debeVencidoC(a) || compara(a.cliente, b.cliente)).slice(0, cuantos).map((x) => {
    const suyas = enRiesgo.filter((f) => f.cliente === x.cliente), cumple = v.cumplimiento(x.cliente), k = v.costumbre(x.cliente), tarde = suyas.filter((f) => !f.aclaracion), detenidas = suyas.filter((f) => f.aclaracion), por = [];
    const vig = (v.promesasDe.get(x.cliente) || []).find((p) => p.estado === 'vigente' && p.facturas.some((id) => suyas.some((f) => f.id === id))), dias = Math.max(0, ...tarde.map((f) => f.dias)), debeC = sumaC(v.deCliente.get(x.cliente), (f) => f.saldoC);
    if (tarde.some((f) => rotas.has(f.id))) por.push(cumple.frase.replace(/\.$/, ''));
    if (tarde.some((f) => !rotas.has(f.id))) por.push(`${tarde.length > 1 ? 'lleva hasta' : 'lleva'} ${plural(dias, 'día', 'días')} de vencido${k.origen === 'propia' ? ` y ${k.retraso > 0 ? `suele tardarse ${plural(k.retraso, 'día', 'días')}` : 'siempre pagaba a tiempo'}` : ''}`);
    if (detenidas.length) por.push(`su aclaración lleva ${v.H - Math.min(...detenidas.map((f) => aDia(f.aclaracion.abierta)))} días abierta`);
    if (vig) por.push(`ahora promete ${pesos(vig.pendienteC / 100)} para ${cuando(aFecha(vig.paraD), v.hoy)}`);
    if (debeC > debeVencidoC(x)) por.push(`debe ${pesos(debeC / 100)} en total`);
    return { cliente: x.cliente, nombre: x.que, monto: cifra('Todo lo vencido de este cliente', porFactura(todo(x.cliente))), saldo: debeC / 100, dias_vencido: dias, por_que: `${mayuscula(por.join('. ').replace(/\. (.)/g, (_, l) => `. ${l.toUpperCase()}`))}.` };
  });
}

/** De qué está hecho lo vencido. Cada factura vencida cae en un solo renglón y suman lo vencido. */
export function deQueEsLoVencido(v) {
  const rotas = rotasDe(v), venc = v.abiertas.filter((f) => f.dias > 0), con = conCostumbre(v, venc), nuevo = (f) => con && v.costumbre(f.cliente).origen !== 'propia';   // en una cartera con historia, quien todavía no la tiene va en su propio renglón
  const T = { ...(con ? { ritmo: ['Paga tarde, como siempre', 'Lleva menos de diez días sobre lo que suele tardar.'], sin_historia: ['Todavía no se sabe cuánto tarda', 'Tiene menos de tres pagos y lleva menos de diez días sobre el promedio de los demás clientes.'], fuera: ['Se atrasó más que de costumbre', 'Lleva diez días o más sobre lo que suele tardar, o no cumplió una promesa.'] } : { ritmo: ['Lleva pocos días', 'Menos de diez días de vencido.'], fuera: ['Ya se atrasó', 'Lleva diez días o más de vencido, o no cumplió una promesa.'] }), aclaracion: ['Está en aclaración', 'No cuentes con este dinero hasta que se resuelva.'], abogado: ['Lo lleva el abogado', null] };
  const clase = (f) => (f.aclaracion ? 'aclaracion' : conAbogado(v, f.cliente) ? 'abogado' : rotas.has(f.id) || exceso(v, f) >= DE_MAS ? 'fuera' : nuevo(f) ? 'sin_historia' : 'ritmo'), en = agrupa(venc, clase);
  if (en.get('fuera')?.some((f) => nuevo(f) && !rotas.has(f.id))) T.fuera[1] += ' Si tiene menos de tres pagos, se compara con el promedio de los demás clientes.';
  return cifra('De qué está hecho lo vencido', Object.keys(T).filter((k) => en.has(k)).map((k) => ({ que: T[k][0], clave: k, nota: T[k][1], facturas: en.get(k).length, clientes: new Set(en.get(k).map((f) => f.cliente)).size, c: sumaC(en.get(k), (f) => f.saldoC) })));
}

/** Lo que debe cada sucursal o cada vendedor, con lo vencido y lo que se salió de la costumbre. «Torreon» y «Torreón» son la misma: se enseña como más viene y, si empatan, con acento. */
export function porGrupo(v, campo) {
  const formas = new Map(); for (const c of v.clientes.values()) if (c[campo]) { const k = normaNombre(c[campo]), m = formas.get(k) ?? formas.set(k, new Map()).get(k); m.set(c[campo], (m.get(c[campo]) ?? 0) + 1); }
  const acentos = (x) => x.normalize('NFD').length - x.length, como = (x) => (x ? [...formas.get(normaNombre(x))].sort((a, b) => b[1] - a[1] || acentos(b[0]) - acentos(a[0]) || compara(a[0], b[0]))[0][0] : null);
  const rotas = rotasDe(v), en = agrupa(v.abiertas, (f) => como(v.clientes.get(f.cliente)?.[campo]));
  if (en.size < 2) return [];
  return [...en].map(([nombre, fs]) => ({ nombre: nombre ?? 'Sin asignar', clientes: new Set(fs.map((f) => f.cliente)).size, saldo: sumaC(fs, (f) => f.saldoC) / 100, vencido: sumaC(fs.filter((f) => f.dias > 0), (f) => f.saldoC) / 100, fuera: sumaC(fs.filter((f) => !f.aclaracion && !conAbogado(v, f.cliente) && f.dias > 0 && (rotas.has(f.id) || exceso(v, f) >= DE_MAS)), (f) => f.saldoC) / 100 }))
    .sort((a, b) => b.vencido - a.vencido || b.saldo - a.saldo);
}

// ================================================================ el crédito y el surtido

/** Cuánto se le ha vendido a un cliente en los últimos `dias` días. */
const vendidoC = (v, id, dias = 30) => sumaC((v.deCliente.get(id) || []).filter((f) => f.fechaD !== null && f.fechaD >= v.H - dias && f.fechaD < v.H), (f) => f.importeC);

/**
 * El crédito del cliente: su límite, lo que lleva usado y si se le sigue surtiendo. `decide` es la razón para pensarlo, o null si no la hay.
 * Cuando alguien ya autorizó volver a surtirle (`autorizado`), no se vuelve a preguntar hasta que rompa otra promesa o pasen 30 días.
 * La app no detiene nada: anota la decisión y escribe el aviso para el vendedor.
 */
export function creditoDe(v, id) {
  const c = v.clientes.get(id), fs = (v.deCliente.get(id) || []).filter((f) => f.abierta), debeC = sumaC(fs, (f) => f.saldoC), topeC = c?.limite ? cent(c.limite) : null, s = v.surtido.get(id) ?? null;
  const cumple = v.cumplimiento(id), debeRota = v.reclama(id).length > 0, vig = (v.promesasDe.get(id) || []).find((p) => p.estado === 'vigente' && p.pendienteC > 0), viejas = fs.filter((f) => !f.aclaracion && !v.vigenteDe.has(f.id) && f.dias > 30 && exceso(v, f) >= DE_MAS), pasadoC = topeC === null ? 0 : Math.max(0, debeC - topeC), vend = vendidoC(v, id);
  // Sigue debiendo la factura de una promesa que no cumplió, aunque ya haya dado otra fecha: una promesa más no borra las que rompió.
  const sigueDebiendo = (v.promesasDe.get(id) || []).some((p) => ROTAS.includes(p.estado) && p.yaPaso && p.facturas.some((x) => { const f = v.porId.get(x); return f?.abierta && !f.aclaracion; })), rompio = cumple.rotas >= 2 && (debeRota || (sigueDebiendo && pasadoC > 0));
  const por = [rompio && `ya rompió ${enPalabra(cumple.rotas)} promesas`, viejas.length && `debe ${pesos(sumaC(viejas, (f) => f.saldoC) / 100)} con ${viejas.length > 1 ? 'hasta ' : ''}${Math.max(...viejas.map((f) => f.dias))} días de vencido${v.costumbre(id).origen === 'propia' ? (v.costumbre(id).retraso > 0 ? `, cuando suele tardarse ${plural(v.costumbre(id).retraso, 'día', 'días')}` : ', cuando suele pagar a tiempo') : ''}`, pasadoC > 0 && (rompio || debeRota || viejas.length || fs.some((f) => f.dias > 0 && exceso(v, f) >= DE_MAS)) && `se pasó ${pesos(pasadoC / 100)} de su límite`].filter(Boolean);
  const autorizo = s && !s.detenido && v.H - aDia(s.fecha) <= 30 && !(v.promesasDe.get(id) || []).some((p) => ROTAS.includes(p.estado) && p.yaPaso && p.paraD > aDia(s.fecha));
  const ahora = vig ? ` Ahora promete ${pesos(vig.pendienteC / 100)} para ${cuando(aFecha(vig.paraD), v.hoy)}.` : '';
  return {
    limite: topeC === null ? null : topeC / 100, usado: debeC / 100, libre: topeC === null ? null : Math.max(0, topeC - debeC) / 100, pasado: pasadoC / 100, vendido_30: vend / 100,
    detenido: !!s?.detenido, desde: s?.fecha ?? null, autorizado: autorizo ? { fecha: s.fecha, quien: s.quien ?? null, nota: s.nota ?? null } : null, decide: !conAbogado(v, id) && !s?.detenido && !autorizo && por.length ? `${mayuscula(por.length > 1 && viejas.length ? `${por.slice(0, -1).join(', ')}, y ${por.at(-1)}` : enLista(por))}.${ahora}${vend ? ` En los últimos 30 días se le facturaron ${pesos(vend / 100)} con IVA.` : v.facturas.some((f) => !f.abierta) ? ' En los últimos 30 días no se le facturó nada.' : ''}` : null,
  };
}

/** A quién se le sigue vendiendo aunque no paga: los que tienen razón para pensarlo y compraron en los últimos 30 días. */
export function seLesSigueVendiendo(v) {
  const l = [...v.deCliente.keys()].map((id) => ({ id, k: creditoDe(v, id) })).filter((x) => x.k.decide && x.k.vendido_30 > 0);
  return cifra('Lo que se les facturó en los últimos 30 días', l.map(({ id, k }) => ({ que: v.nombre(id), cliente: id, nota: k.decide, c: cent(k.vendido_30) })).sort((a, b) => b.c - a.c));
}

/** Lo que hizo quien cobra en los últimos siete días, y a quién le falta buscar: los que se salieron de su costumbre o rompieron una promesa y llevan 14 días o más sin que nadie hable con ellos. */
export function trabajoDeCobranza(v) {
  const desde = v.H - 7, buscados = [...v.gestionesDe].filter(([, l]) => l.some((g) => aDia(g.fecha) >= desde && aDia(g.fecha) < v.H)).map(([id]) => id), dieron = v.promesas.filter((p) => p.hechaD >= desde && p.hechaD < v.H), rotas = rotasDe(v);
  const solas = v.abiertas.filter((f) => !f.aclaracion && !conAbogado(v, f.cliente) && !v.vigenteDe.has(f.id) && f.dias > 0 && (rotas.has(f.id) || exceso(v, f) >= DE_MAS) && (v.ultimoContacto(f.cliente) === null || v.H - v.ultimoContacto(f.cliente) >= 14));
  return { desde: aFecha(desde), buscados: buscados.length, dieron_fecha: { clientes: new Set(dieron.map((p) => p.cliente)).size, monto: sumaC(dieron, (p) => p.montoC) / 100 }, sin_buscar: cifra(`Se atrasaron ${deMas(v)} y nadie los ha buscado en 14 días o más`, porCliente(v, solas)) };
}

/** «Lo que te toca a ti»: tres cosas, a lo mucho, que no resuelve quien cobra. Cada una de un cliente distinto. */
export function teToca(v, h) {
  const chica = 0.01 * sumaC(v.abiertas.filter((f) => f.dias > 0), (f) => f.saldoC);                 // menos del 1% de lo vencido no le toca a Dirección
  const l = [], ya = new Set(), pon = (x) => { if (!ya.has(x.cliente) && l.length < 3) { ya.add(x.cliente); l.push(x); } }, debe = (id) => sumaC(v.deCliente.get(id), (f) => f.saldoC);
  const surtir = [...v.deCliente.keys()].map((id) => [id, creditoDe(v, id)]).filter(([id, k]) => k.decide && debe(id) >= chica).sort((a, b) => b[1].pasado - a[1].pasado || debe(b[0]) - debe(a[0]))[0];
  if (surtir) pon({ clave: 'surtido', cliente: surtir[0], nombre: v.nombre(surtir[0]), titulo: `Decide si se le sigue surtiendo a ${v.nombre(surtir[0])}`, texto: surtir[1].decide, monto: surtir[1].usado, boton: 'Ver su crédito' });
  const detenidas = v.abiertas.filter((f) => f.aclaracion && v.H - aDia(f.aclaracion.abierta) > ACLARACION_DE_DIRECCION).sort((a, b) => b.saldoC - a.saldoC)[0];
  if (detenidas) { const a = detenidas.aclaracion; pon({ clave: 'aclaracion', cliente: detenidas.cliente, nombre: v.nombre(detenidas.cliente), titulo: `Destraba la aclaración de ${v.nombre(detenidas.cliente)}`, texto: `${a.motivo.replace(/\.$/, '')}. Lleva ${v.H - aDia(a.abierta)} días abierta. ${a.responsable ? `La ve ${a.responsable}.` : 'Nadie la está viendo.'}`, monto: detenidas.saldoC / 100, boton: 'Ver la aclaración' }); }
  // A quien va en su costumbre y no ha faltado dos veces a su palabra le habla quien cobra, no Dirección.
  for (const x of h.lista ?? []) {
    const cumple = v.cumplimiento(x.cliente), fuera = v.deCliente.get(x.cliente).some((f) => f.abierta && !f.aclaracion && f.dias > 0 && exceso(v, f) >= DE_MAS);
    const detenido = !!v.surtido.get(x.cliente)?.detenido;
    if (cent(x.monto.valor) < chica || !(x.intentos >= 3 || (detenido && x.motivo === 'promesa_rota') || (x.motivo === 'sin_gestion' && (fuera || cumple.rotas >= 2)))) continue;
    pon({ clave: 'hablale', cliente: x.cliente, nombre: x.nombre, titulo: `Háblale tú a ${x.nombre}`, texto: `${x.titulo}. ${x.detalle}${cumple.rotas >= 2 && x.motivo !== 'promesa_rota' ? ` Ya rompió ${enPalabra(cumple.rotas)} promesas.` : ''}${detenido ? ' Su surtido ya está detenido.' : ''}`, monto: sumaC(v.deCliente.get(x.cliente).filter((f) => f.abierta && f.dias > 0), (f) => f.saldoC) / 100, boton: 'Ver al cliente' });
  }
  return l;
}
