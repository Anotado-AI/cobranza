// Las cuentas de Cobranza. Funciones puras: reciben registros y una fecha, y devuelven listas y cifras ya ordenadas.
// Uso:  const v = prepara(datos, '2027-01-12');  const p = pantallaHoy(v);
// Las pantallas importan todo de aquí. La forma de los datos está en guia/DATOS.md, y qué función alimenta cada pantalla, en guia/FUNCIONES.md.

import { aDia, aFecha, cuando, cuandoCorto, dePila, enLista, enPalabra, fechaCorta, fechaLarga, habil, llenaPlantilla, lunesDe, mayuscula, millones, ordinal, pesos, pesosExactos, plural, redondeaQueSume } from './textos.js';
import { revisaCifras } from './cifras.js';
import { POR_DIA, ROTAS, SIN_RESPUESTA, TRAMOS, abonoC, agrupa, cent, cifra, compara, juntaPares, pagoNuevo, porCliente, porFactura, prepara, reparte, seResta, sumaC } from './base.js';
import { conCostumbre, creditoDe, deQueEsLoVencido, porGrupo, riesgos, seLesSigueVendiendo, teToca, trabajoDeCobranza } from './director.js';
import { comoLlegan, dejoDePagar, dudaEnPesos, estaSemana, loQueYaEntro, repartoPorSemana, semanaEnPesos } from './pronostico.js';

export * from './textos.js';
export { POR_DIA, TOLERANCIA, TRAMOS, VACIO, prepara } from './base.js';
export { comparaPronostico, dudaEnPesos, semanaEnPesos } from './pronostico.js';
export { conCostumbre, creditoDe, deMas, deQueEsLoVencido, riesgos, trabajoDeCobranza } from './director.js';
export { leeRespuesta } from './respuesta.js';
export { bajasSinPago, cierraRevision, concilia, cuadraConArchivo, fueNota, porRevisar } from './conciliacion.js';

const orillas = (v) => v.facturas.length === 0;
const SIN_DATOS = {
  titulo: 'Todavía no hay facturas',
  que_hacer: 'Carga tu antigüedad de saldos (la lista de facturas que te deben) y aquí verás a quién buscar, qué te prometieron y cuánto va a entrar.',
};

// ================================================================ HOY

export const MOTIVOS = {
  promesa_rota: { lugar: 1, texto: 'Promesa rota', accion: 'llamar', boton: 'Llamar', tono: 'rojo', caso: 'promesa_rota' },
  vence_hoy: { lugar: 2, texto: 'Vence hoy', accion: 'recordatorio', boton: 'Mandar recordatorio', tono: 'ambar', caso: 'vence_hoy' },
  seguimiento: { lugar: 2.5, texto: 'Quedaste de buscarlo', accion: 'llamar', boton: 'Llamar', tono: 'ambar', caso: 'seguimiento' },
  resuelta: { lugar: 2.7, texto: 'Aclaración resuelta', accion: 'llamar', boton: 'Llamar', tono: 'ambar', caso: 'resuelta' },
  sin_gestion: { lugar: 3, texto: 'Vencido sin seguimiento', accion: 'llamar', boton: 'Llamar', tono: 'rojo', caso: 'sin_gestion' },
  confirmar_promesa: { lugar: 4, texto: 'Promesa de esta semana', accion: 'confirmar', boton: 'Confirmar promesa', tono: 'azul', caso: 'confirmar_promesa' },
  aclaracion: { lugar: 5, texto: 'En aclaración', accion: 'resolver', boton: 'Resolver aclaración', tono: 'ambar', caso: 'aclaracion' },
  primer_atraso: { lugar: 6, texto: 'Atraso mayor al de costumbre', accion: 'recordatorio_amable', boton: 'Mandar recordatorio', tono: 'ambar', caso: 'primer_atraso' },
};

/**
 * El escalón que le toca a un cliente hoy, o null. Los escalones y su orden son los de guia/REGLAS.md.
 * Si se quedó de buscarlo otro día, no sale hasta ese día. Al llegar sale por su escalón o, si ya no le toca ninguno, como «Quedaste de buscarlo».
 */
function gestionDe(v, id) {
  if (v.clientes.get(id)?.con_abogado) return null;
  const s = v.seguimiento(id);
  if (s.volverD !== null && s.volverD > v.H) return null;
  const x = porEscalon(v, id);
  if (x && !(s.de === 'dice_que_pago' && s.volverD !== null && x.motivo !== 'aclaracion')) return { ...x, intentos: s.intentos };
  if (s.volverD === null) return null;
  const pares = (v.deCliente.get(id) || []).filter((f) => f.abierta && !f.aclaracion && !v.vigenteDe.has(f.id) && f.dias >= 0).map((f) => [f, f.saldoC]);
  return pares.length ? { motivo: 'seguimiento', cliente: id, pares, montoC: sumaC(pares, (y) => y[1]), intentos: s.intentos, de: s.de } : null;
}
function porEscalon(v, id) {
  const abiertas = (v.deCliente.get(id) || []).filter((f) => f.abierta);
  if (!abiertas.length) return null;
  const H = v.H, promesas = v.promesasDe.get(id) || [], ultima = v.ultimoContacto(id), cumple = v.cumplimiento(id);
  const libres = abiertas.filter((f) => !f.aclaracion), sinPromesa = libres.filter((f) => !v.vigenteDe.has(f.id));
  const item = (motivo, pares, extra = {}) => ({ motivo, cliente: id, pares, montoC: sumaC(pares, (x) => x[1]), ...extra });
  const enteras = (fs) => fs.map((f) => [f, f.saldoC]);
  const vigentes = promesas.filter((p) => p.estado === 'vigente' && p.pendienteC > 0 && p.facturas.some((x) => { const f = v.porId.get(x); return f?.abierta && !f.aclaracion; }));

  // 1. Prometió, la fecha pasó y no hay una promesa nueva que cubra esa factura.
  const reclama = v.reclama(id);
  if (reclama.length) return item('promesa_rota', reclama.flatMap((x) => x.pares), { promesa: reclama[0].promesa, promesas_rotas: cumple.rotas });

  // 2. Vence hoy, o prometió para hoy.
  const hoyPromete = vigentes.filter((p) => p.paraD === H), venceHoy = sinPromesa.filter((f) => f.venceD === H);
  if (hoyPromete.length || venceHoy.length) {
    const ocupadas = new Map();
    return item('vence_hoy', [...hoyPromete.flatMap((p) => reparte(v, p, p.pendienteC, ocupadas)), ...enteras(venceHoy)], { promesa: hoyPromete[0] || null, confirmar: hoyPromete });
  }
  // Se le resolvió su aclaración y desde entonces nadie le ha pedido el pago: la factura vuelve a cobrarse.
  const trato = (v.gestionesDe.get(id) || []).find((g) => !SIN_RESPUESTA.includes(g.resultado));
  if (trato?.resultado === 'resuelta') {
    const ya = new Set(v.aclaraciones.filter((a) => a.cliente === id && !a.viva && aDia(a.cerrada) >= aDia(trato.fecha)).map((a) => a.factura)), listas = sinPromesa.filter((f) => ya.has(f.id) && f.dias >= 0);
    if (listas.length) return item('resuelta', enteras(listas));
  }
  // 3. Más de 30 días de vencido y 14 o más sin que nadie hable con él.
  const viejas = sinPromesa.filter((f) => f.dias > 30);
  if (viejas.length && (ultima === null || H - ultima >= 14)) return item('sin_gestion', enteras(viejas));

  // 4. Prometió para esta semana, que termina el domingo.
  const confirmo = (p) => (v.gestionesDe.get(id) || []).some((g) => g.resultado === 'confirmo' && aDia(g.fecha) >= p.hechaD), semana = vigentes.filter((p) => p.paraD <= v.domingo && !confirmo(p));
  if (semana.length) { const ocupadas = new Map(); return item('confirmar_promesa', semana.flatMap((p) => reparte(v, p, p.pendienteC, ocupadas)), { promesa: semana[0], confirmar: semana }); }

  // 5. En aclaración: no se cobra llamando.
  const detenidas = abiertas.filter((f) => f.aclaracion);
  if (detenidas.length) return item('aclaracion', enteras(detenidas), { aclaracion: detenidas[0].aclaracion });

  // 6. Lleva 10 días o más sobre su costumbre y nadie lo ha buscado desde que venció.
  const exceso = Math.max(0, v.costumbre(id).retraso);
  const nuevas = sinPromesa.filter((f) => f.dias > 0 && f.dias <= 30 && f.dias - exceso >= 10 && (ultima === null || ultima <= f.venceD));
  if (nuevas.length) return item('primer_atraso', enteras(nuevas));
  return null;
}

function ordena(v) {
  const lista = [...v.deCliente.keys()].map((id) => gestionDe(v, id)).filter(Boolean);
  return lista.sort((a, b) => MOTIVOS[a.motivo].lugar - MOTIVOS[b.motivo].lugar
    || (b.promesas_rotas || 0) - (a.promesas_rotas || 0) || b.montoC - a.montoC || compara(a.cliente, b.cliente));
}

/** Lo que falta de una factura ya vencida cuando la promesa que se va a confirmar no la cubre toda. */
function sinFechaC(v, x) {
  const suyas = new Set(x.pares.filter(([f]) => f.dias > 0).map(([f]) => f.id)), vivas = (v.promesasDe.get(x.cliente) || []).filter((p) => p.estado === 'vigente' && p.facturas.some((id) => suyas.has(id)));
  return Math.max(0, sumaC([...suyas].map((id) => v.porId.get(id)), (f) => f.saldoC) - sumaC(vivas, (p) => p.pendienteC));
}

/** Una fecha por pago. El total del renglón puede incluir también otras facturas. */
function acuerdos(v, promesas) {
  return enLista([...promesas].sort((a, b) => a.paraD - b.paraD).map((p) => {
    const dinero = enSuMoneda(reparte(v, p).map(([f]) => f));
    return `${dinero(p.pendienteC / 100)} para ${cuando(aFecha(p.paraD), v.hoy)}`;
  }));
}

/** Cómo se le dice al cliente un monto: en la moneda de sus facturas, si todas son de la misma. */
function enSuMoneda(fs) {
  const m = fs[0]?.moneda, k = fs[0]?.cambio; if (!m || !fs.every((f) => f.moneda === m && f.cambio === k)) return pesosExactos;
  return (x) => `${pesosExactos(Math.round(x * 100 / k) / 100).replace('$', m === 'USD' ? 'US$' : '$')}${m === 'USD' ? '' : ` ${m}`}`;
}

const sinPagosSuyos = (k) => (k.pagadas ? 'Tiene muy pocos pagos para saber cuánto suele tardar.' : 'Todavía no tiene pagos para saber cuánto suele tardar.');
/** Los dos textos del renglón: por qué está en la lista y qué conviene saber antes de marcar. */
function porque(v, x) {
  const r = porqueSale(v, x);
  return x.intentos && x.motivo !== 'seguimiento' ? { ...r, detalle: `${x.intentos === 1 ? 'Ya se le marcó una vez y no contestó' : `Van ${enPalabra(x.intentos)} llamadas y no contesta`}.` } : r;
}
function porqueSale(v, x) {
  const hoy = v.hoy, k = v.costumbre(x.cliente), cumple = v.cumplimiento(x.cliente), ultima = v.ultimoContacto(x.cliente);
  const dias = Math.max(...x.pares.map(([f]) => f.dias));
  const cumplio = cumple.frase;
  switch (x.motivo) {
    case 'promesa_rota': {
      const p = x.promesa, atras = v.H - p.paraD, n = x.promesas_rotas;
      return {
        titulo: `Prometió para ${atras === 1 ? 'ayer' : cuando(aFecha(p.paraD), hoy)} y ${p.estado === 'en_parte' ? 'pagó una parte' : 'no pagó'}`,
        detalle: p.estado === 'en_parte' ? `Pagó ${pesos(p.pagadoC / 100)} de ${pesos(p.montoC / 100)}.` : n === 1 ? 'Es la primera promesa que rompe.' : `Es la ${ordinal(n)} promesa que rompe.`,
      };
    }
    case 'vence_hoy': return x.promesa ? { titulo: 'Prometió pagar hoy', detalle: cumplio }
      : { titulo: 'Vence hoy', detalle: k.origen !== 'propia' ? sinPagosSuyos(k) : k.retraso > 0 ? `Suele pagar ${plural(k.retraso, 'día', 'días')} después de que vence.` : 'Suele pagar a tiempo.' };
    case 'resuelta': return { titulo: 'Se resolvió su aclaración y falta que pague', detalle: dias > 0 ? `Lleva ${plural(dias, 'día', 'días')} de vencido.` : 'Vence hoy.' };
    case 'sin_gestion': return { titulo: `${plural(dias, 'día', 'días')} de vencido`, detalle: ultima === null ? 'Nadie lo ha buscado.' : `Lleva ${v.H - ultima} días sin que nadie lo busque.` };
    case 'confirmar_promesa': { const resto = sinFechaC(v, x); return { titulo: x.confirmar.length > 1 ? `Prometió ${acuerdos(v, x.confirmar)}` : `Prometió pagar ${cuando(aFecha(x.promesa.paraD), hoy)}`, detalle: resto ? `Además debe ${pesos(resto / 100)} de esa factura, ya vencidos y sin fecha de pago.` : cumplio }; }
    case 'seguimiento': return x.de === 'dice_que_pago' ? { titulo: 'Dijo que ya pagó y no aparece', detalle: 'Pídele el comprobante.' } : x.de === 'mensaje' ? { titulo: 'Le escribiste y no ha contestado', detalle: 'Ahora márcale.' }
      : { titulo: x.intentos > 1 ? `No ha contestado ${enPalabra(x.intentos)} llamadas` : 'Quedaste de volver a marcarle', detalle: x.intentos >= 3 && v.clientes.get(x.cliente).vendedor ? `Pídele ayuda a su vendedor, ${v.clientes.get(x.cliente).vendedor}.` : x.de === 'otro' ? 'Así quedaron la última vez.' : 'La vez pasada no contestó.' };
    case 'aclaracion': return { titulo: v.H > aDia(x.aclaracion.abierta) ? `En aclaración desde hace ${plural(v.H - aDia(x.aclaracion.abierta), 'día', 'días')}` : 'En aclaración desde hoy', detalle: `${x.aclaracion.motivo}.${x.aclaracion.responsable ? ` Lo ve ${x.aclaracion.responsable}.` : ' Falta asignar quién la resuelve.'}` };
    default: {
      const puntual = k.origen === 'propia' && k.suyas.every((f) => f.pagadaD <= f.venceD);
      return { titulo: `${plural(dias, 'día', 'días')} de vencido`, detalle: puntual ? 'Es su primer atraso en 12 meses.' : k.origen !== 'propia' ? sinPagosSuyos(k) : k.retraso > 0 ? `Suele tardarse ${plural(k.retraso, 'día', 'días')}, y ya se pasó.` : 'No suele atrasarse así.' };
    }
  }
}

/** Los últimos pagos del cliente, del más viejo al más nuevo, para la micrográfica. */
export const ultimosPagos = (v, id, n = 8) => v.costumbre(id).suyas.slice(-n).map((f) => ({
  factura: f.id, folio: f.folio, pagada: aFecha(f.pagadaD), dias: f.fechaD === null ? null : f.pagadaD - f.fechaD, plazo: f.fechaD === null ? null : f.venceD - f.fechaD,
  atraso: f.pagadaD - f.venceD, importe: f.importeC / 100,
}));

function renglon(v, x, lugar) {
  const c = v.clientes.get(x.cliente), k = v.costumbre(x.cliente), m = MOTIVOS[x.motivo], ultima = v.ultimaGestion(x.cliente);
  const abiertas = v.deCliente.get(x.cliente).filter((f) => f.abierta), usadas = new Map(x.pares.map(([f, s]) => [f.id, s]));
  const otras = abiertas.filter((f) => f.dias > 0 && !f.aclaracion && f.saldoC > (usadas.get(f.id) || 0));
  const detenidas = x.motivo === 'aclaracion' ? [] : abiertas.filter((f) => f.aclaracion);
  return {
    lugar, cliente: x.cliente, nombre: c.nombre, contacto: c.contacto ?? null, puesto: c.puesto ?? null, vendedor: c.vendedor ?? null, sucursal: c.sucursal ?? null,
    motivo: x.motivo, motivo_texto: x.motivo === 'primer_atraso' && k.origen !== 'propia' ? 'Diez días o más de vencido' : m.texto, accion: m.accion, boton: m.boton, tono: m.tono, caso: x.motivo === 'promesa_rota' && x.promesa.estado === 'en_parte' ? 'promesa_en_parte' : x.motivo === 'vence_hoy' && x.promesa ? 'promesa_de_hoy' : x.de === 'dice_que_pago' ? 'comprobante' : m.caso,
    se_cobra_llamando: x.motivo !== 'aclaracion', ...porque(v, x),
    monto: cifra(`Lo que se le cobra hoy a ${c.nombre}`, x.pares.map(([f, s]) => ({ ...porFactura([f], () => s)[0] }))),
    facturas: [...new Set(x.pares.map(([f]) => f.id))],
    ...(x.confirmar?.length && { por_confirmar: acuerdos(v, x.confirmar) }),
    promesa_para: x.promesa ? aFecha(x.promesa.paraD) : null, promesas_rotas: x.promesas_rotas ?? v.cumplimiento(x.cliente).rotas, cumple_poco: v.cumplimiento(x.cliente).cumplidas < 0.75 * v.cumplimiento(x.cliente).de, telefono: c.telefono ?? null,
    dias_vencido: Math.max(0, ...x.pares.map(([f]) => f.dias)), ultima_gestion: aFecha(ultima), dias_sin_gestion: ultima === null ? null : v.H - ultima,
    intentos: x.intentos ?? 0, responsable: x.aclaracion?.responsable ?? null, aclaracion: x.aclaracion?.motivo ?? null,
    paga_a: k.paga_a, plazo: k.plazo, retraso: k.retraso, costumbre: k.origen, pagadas: k.pagadas, pagos: ultimosPagos(v, x.cliente),
    tambien: {
      vencido: otras.length ? cifra('Otras facturas vencidas', otras.map((f) => ({ ...porFactura([f], (g) => g.saldoC - (usadas.get(g.id) || 0))[0] }))) : null,
      en_aclaracion: detenidas.length ? cifra('Otras facturas en aclaración', porFactura(detenidas)) : null,
    },
  };
}

/** Quita lo que se anotó hoy, para saber cómo amaneció la lista. */
function alAbrir(datos, hoy) {
  const deHoy = (f) => aDia(f) === aDia(hoy);
  return {
    ...datos,
    gestiones: (datos.gestiones || []).filter((g) => !deHoy(g.fecha)),
    promesas: (datos.promesas || []).filter((p) => !deHoy(p.hecha)).map((p) => (p.reemplazada && deHoy(p.reemplazada) ? { ...p, reemplazada: null } : p)),
    abonos: (datos.abonos || []).filter((a) => !(a.origen !== 'archivo' && deHoy(a.fecha))),
    surtido: (datos.surtido || []).filter((x) => !deHoy(x.fecha)),
    aclaraciones: (datos.aclaraciones || []).filter((a) => !deHoy(a.abierta)).map((a) => (deHoy(a.cerrada) ? { ...a, cerrada: null } : a)),
  };
}

const RESULTADOS = {
  no_contesto: 'No contestó', prometio: 'Prometió', confirmo: 'Confirmó su promesa', pidio_aclaracion: 'Pidió aclaración', pago: 'Pagó', mensaje: 'Se le mandó mensaje', dice_que_pago: 'Dice que ya pagó', resuelta: 'Se resolvió la aclaración', otro: 'Se anotó la gestión',
};

/**
 * Pantalla «Hoy». La lista queda fija en la mañana (las doce primeras) y cada gestión anotada pasa a `hechas`.
 * `total` responde a lo que se va anotando: quien promete para la otra semana deja de contar en esta.
 */
export function pantallaHoy(v, { por_dia = v.datos.ajustes?.por_dia ?? POR_DIA } = {}) {
  if (orillas(v)) return { vacio: SIN_DATOS, hoy: v.hoy, lista: [], despues: [], hechas: [], total: cifra('Hoy no hay cobros', []), frase: SIN_DATOS.titulo };
  const tocadoHoy = (id) => v.ultimaGestion(id) === v.H, buscadoHoy = (id) => tocadoHoy(id) && v.seguimiento(id).volverD !== v.H;   // «márcale más tarde» lo deja en la lista
  const toco = [...v.gestionesDe.keys()].some(tocadoHoy);
  const manana = toco ? prepara(alAbrir(v.datos, v.hoy), v.hoy) : v;
  const orden = ordena(manana), delDia = orden.slice(0, por_dia), ahora = new Map(ordena(v).map((x) => [x.cliente, x]));
  const enOrden = new Set(orden.map((x) => x.cliente));
  const sigue = (x) => !buscadoHoy(x.cliente) && ahora.has(x.cliente);
  const lista = delDia.map((x, i) => [x, i + 1]).filter(([x]) => sigue(x)).map(([x, n]) => renglon(v, ahora.get(x.cliente), n));
  const despues = [...orden.slice(por_dia), ...[...ahora.values()].filter((x) => !enOrden.has(x.cliente))].filter(sigue).map((x, i) => renglon(v, ahora.get(x.cliente), por_dia + i + 1));

  // Qué pasó con cada una de las que ya se hicieron, y cuánto se espera de ella esta semana.
  const hecha = (id) => {
    const g = v.gestionesDe.get(id)[0], x = delDia.find((y) => y.cliente === id);
    const pagoC = sumaC(v.abonos.filter((a) => aDia(a.fecha) === v.H && v.porId.get(a.factura)?.cliente === id && a.origen !== 'archivo'), abonoC);
    const nuevas = (v.promesasDe.get(id) || []).filter((p) => p.hechaD === v.H && p.estado === 'vigente');
    const semanaC = sumaC(nuevas.filter((p) => p.paraD <= v.domingo), (p) => p.pendienteC);
    const aclaro = v.aclaraciones.some((a) => a.cliente === id && a.viva && aDia(a.abierta) === v.H);
    const p = nuevas[0], otraVez = aDia(g.volver), otraSemana = ['no_contesto', 'otro'].includes(g.resultado) && otraVez > v.domingo;   // si se le va a buscar hasta la otra semana, en esta no se cuenta
    let esperaC = 0;
    if (x && x.motivo !== 'aclaracion') esperaC = pagoC || nuevas.length ? pagoC + semanaC : aclaro || otraSemana ? 0 : x.montoC;
    return {
      cliente: id, nombre: v.nombre(id), lugar: x ? delDia.indexOf(x) + 1 : null, motivo: x?.motivo ?? null, resultado: g.resultado ?? 'otro', nota: g.nota ?? null, medio: g.medio ?? null,
      texto: g.resultado === 'confirmo' && x?.promesa ? `Confirmó ${acuerdos(v, x.confirmar ?? [x.promesa])}` : p ? nuevas.length === 1 ? `Prometió ${pesos((p.pendienteC + p.detenidoC) / 100)} para ${cuando(aFecha(p.paraD), v.hoy)}` : `Prometió ${enLista(nuevas.map((q) => `${pesos((q.pendienteC + q.detenidoC) / 100)} para ${cuando(aFecha(q.paraD), v.hoy)}`))}` : pagoC ? `Pagó ${pesos(pagoC / 100)}` : `${RESULTADOS[g.resultado] ?? RESULTADOS.otro}${otraVez ? `. ${g.resultado === 'dice_que_pago' ? 'Revísalo' : 'Búscalo'} ${cuando(g.volver, v.hoy)}` : ''}`,
      vuelve: g.volver ?? null, monto: x ? x.montoC / 100 : 0, pagado: pagoC / 100, esperaC, espera: esperaC / 100, pendientes: esperaC && !pagoC && !nuevas.length ? x.pares.map(([f, c]) => ({ factura: f.id, monto: c / 100 })) : null,
    };
  };
  const hechas = [...v.gestionesDe.keys()].filter(buscadoHoy).map(hecha).sort((a, b) => (a.lugar ?? 99) - (b.lugar ?? 99));

  const cobran = lista.filter((x) => x.se_cobra_llamando), aclaran = lista.filter((x) => !x.se_cobra_llamando);
  const sumando = (x) => ({ que: x.nombre, cliente: x.cliente, lugar: x.lugar, c: cent(x.monto.valor) });
  const sumandos = [...cobran.map(sumando), ...hechas.filter((h) => h.esperaC).map((h) => ({ que: h.nombre, cliente: h.cliente, lugar: h.lugar, hecha: true, texto: h.texto, c: h.esperaC }))].sort((a, b) => a.lugar - b.lugar);
  const total = cifra('Lo que entra esta semana de los clientes de la lista', sumandos), en_aclaracion = cifra('Lo que está detenido por una aclaración', aclaran.map(sumando));
  const p = {
    hoy: v.hoy, fecha_texto: mayuscula(fechaLarga(v.hoy)), lista, despues, hechas, avance: { hechas: hechas.filter((h) => h.lugar).length, de: delDia.length },
    total, en_aclaracion, por_buscar: { ...cifra('Lo que deben los clientes que faltan por buscar', lista.map(sumando)), vence: comoVence(v, lista) },
    entra: estaSemana(v, cobrosDeHoy(v, { lista, hechas })),                       // lo que entra de lunes a domingo, con la misma cuenta que «Pronóstico»
    cartera: cartera(v), vencido: vencido(v), del_vencido: delVencido(v, lista, despues), semana: semanaALaVista(v, delDia),
    aviso_archivo: avisoArchivo(v), problemas: v.problemas,
  };
  // De lo que deben los clientes por buscar a lo que está en duda: se quita lo que ya es probable y lo que está en aclaración.
  const pendC = sumaC(hechas.filter((h) => h.pendientes), (h) => h.esperaC), dudaC = cent(p.entra.depende.valor), dentroC = sumaC(cobran, (x) => cent(x.monto.valor)) + pendC - dudaC;
  p.en_duda = cifra('Cómo se calcula lo que está en duda', [{ que: 'Clientes que falta buscar hoy', clave: 'lista', c: cent(p.por_buscar.valor) }, { que: 'Ya los buscaste y falta que paguen', clave: 'pendientes', c: pendC }, { que: 'Ya cuenta como probable porque tiene fecha', clave: 'probable', c: -dentroC }, { que: 'Está en aclaración', clave: 'aclaracion', c: -cent(en_aclaracion.valor) }].filter((x) => x.c));
  Object.assign(p, fraseDeHoy(p, v));
  if (!delDia.length && !despues.length) p.vacio = nadaQueCobrar(v);
  return p;
}

/** Lo de la lista según su fecha: lo que ya se venció, lo que vence hoy y lo que vence después, como una promesa de esta semana. En centavos. */
function comoVence(v, lista) {
  const c = { vencido: 0, hoy: 0, despues: 0 };
  for (const x of lista) for (const p of x.monto.cuenta.partes) { const { dias } = v.porId.get(p.factura); c[dias > 0 ? 'vencido' : dias ? 'despues' : 'hoy'] += cent(p.valor); }
  return { vencido: c.vencido / 100, hoy: c.hoy / 100, despues: c.despues / 100 };
}

/** Lo primero que se lee en «Hoy»: a cuántos falta buscar y cuánto deben. `frase_vencido` dice cuánto de eso ya se venció y `frase_dudoso`, con quién hay que tener más cuidado. */
function fraseDeHoy(p, v) {
  const n = p.lista.length, falta = pesos(p.por_buscar.valor), van = p.avance.hechas, deben = n === 1 ? 'un cliente por' : `${enPalabra(n)} clientes por`;
  const frase = !n ? (p.hechas.length ? 'Ya buscaste a todos los de hoy.' : 'Hoy no hay a quién buscar.') : van ? `Ya buscaste a ${van === 1 ? 'uno' : enPalabra(van)}. ${n === 1 ? 'Falta' : 'Faltan'} ${deben} ${falta}.` : `Hoy toca buscar a ${deben} ${falta}.`;
  const { vencido, hoy, despues } = p.por_buscar.vence, [a, b, c] = redondeaQueSume([vencido, hoy, despues]), partes = [vencido && `${pesos(a)} ya se vencieron`, hoy && `${pesos(b)} vencen hoy`, despues && `${pesos(c)} vencen después`].filter(Boolean);
  // El pago más dudoso de la lista: quien cumple menos de lo que promete o, si nadie ha roto dos, quien vence hoy y por costumbre paga hasta la otra semana.
  const cobran = p.lista.filter((x) => x.se_cobra_llamando), monto = (x, y) => y.monto.valor - x.monto.valor, cumple = (x) => { const c = v.cumplimiento(x.cliente); return c.cumplidas / c.de; };
  const rompe = cobran.filter((x) => x.promesas_rotas >= 2 && x.cumple_poco).sort((x, y) => cumple(x) - cumple(y) || monto(x, y))[0], tarda = cobran.filter((x) => x.motivo === 'vence_hoy' && !x.promesa_para && x.costumbre === 'propia' && x.retraso > 0 && v.H + x.retraso > v.domingo).sort(monto)[0];
  return {
    frase, frase_vencido: !n ? null : partes.length === 1 ? (vencido ? (n === 1 ? 'Ya se venció.' : 'Todo eso ya se venció.') : hoy ? 'Vence hoy.' : null) : `${partes.length === 2 ? 'De eso, ' : ''}${enLista(partes)}.`,
    frase_dudoso: rompe ? `El pago más dudoso es el de ${rompe.nombre}, de ${pesos(rompe.monto.valor)}: ${v.cumplimiento(rompe.cliente).cumplidas ? `ha cumplido ${v.cumplimiento(rompe.cliente).cumplidas} de sus ${v.cumplimiento(rompe.cliente).de} promesas` : `no ha cumplido ninguna de sus ${v.cumplimiento(rompe.cliente).de} promesas`}.` : tarda ? `${tarda.nombre} suele pagar ${plural(tarda.retraso, 'día', 'días')} después de su fecha, así que sus ${pesos(tarda.monto.valor)} pueden llegar hasta la otra semana.` : null,
    frase_no_cuenta: p.en_aclaracion.valor ? `Los ${pesos(p.en_aclaracion.valor)} de ${n - cobran.length > 3 ? `${enPalabra(n - cobran.length)} clientes` : enLista(p.lista.filter((x) => !x.se_cobra_llamando).map((x) => x.nombre))} siguen en aclaración: salen en la lista, pero no se suman a lo que entra.` : null,
  };
}

function nadaQueCobrar(v) {
  const sig = v.abiertas.filter((f) => f.venceD > v.H && !f.aclaracion)[0], vencidas = v.abiertas.filter((f) => f.dias > 0);
  return {
    titulo: 'Hoy no hay a quién buscar',
    que_hacer: !v.abiertas.length ? 'Nadie te debe nada. Cuando cargues facturas nuevas, aquí sale a quién buscar.'
      : sig ? `${conCostumbre(v) ? 'Nadie se ha salido de su ritmo de pago. ' : ''}Lo que sigue es ${v.nombre(sig.cliente)}: le vence una factura de ${pesos(sig.saldoC / 100)} ${cuando(aFecha(sig.venceD), v.hoy)}.` : `Con lo que está vencido no hace falta actuar hoy: ${conCostumbre(v, vencidas) ? 'todavía va en su ritmo de pago' : 'lleva pocos días'}, ya buscaste al cliente o ya tiene fecha de pago. Revisa las promesas.`,
  };
}
function avisoArchivo(v) {
  if (!v.corte) return null;
  const dias = v.H - aDia(v.corte);
  return dias > 7 ? { dias, texto: `Tu archivo es ${cuando(v.corte, v.hoy).replace(/^el /, 'del ')} y ya tiene ${dias} días. Carga uno nuevo para no cobrarle a quien ya pagó.` } : null;
}

export const cartera = (v) => cifra('Todo lo que deben los clientes, por antigüedad', TRAMOS.map((t) => ({ que: t.texto, tramo: t.clave, c: sumaC(v.abiertas.filter((f) => f.tramo === t.clave), (f) => f.saldoC) })));
export const vencido = (v) => cifra('Lo que ya pasó de su fecha, por antigüedad', TRAMOS.slice(1).map((t) => ({ que: t.texto, tramo: t.clave, c: sumaC(v.abiertas.filter((f) => f.tramo === t.clave), (f) => f.saldoC) })));

/** Por qué la lista de hoy no trae todo lo vencido. Cada factura vencida cae en un solo renglón y suman el vencido. */
function delVencido(v, lista, despues) {
  const con = conCostumbre(v, v.abiertas.filter((f) => f.dias > 0)), T = {
    hoy: 'Está en la lista de hoy', aclaracion: 'Está en aclaración', despues: 'Quedó para mañana', abogado: 'Lo lleva el abogado', ritmo: con ? 'Va en su ritmo de pago' : 'Lleva pocos días de vencido', sin_historia: 'Todavía no se sabe cuánto tarda', promesa: 'Tiene promesa con fecha', saldo: 'Solo prometió una parte y el resto no tiene fecha',
    vuelve: 'Quedaste de buscarlo otro día', reciente: 'Ya se le buscó y no ha dado fecha', misma: 'Es de alguien que hoy ya vas a buscar por otra factura', otro: 'Tiene promesas rotas en otra factura y nadie lo ha buscado por esta',
  };
  const c = Object.fromEntries(Object.keys(T).map((k) => [k, 0])), n = Object.fromEntries(Object.keys(T).map((k) => [k, 0]));
  const de = (l) => { const m = new Map(); for (const x of l) for (const p of x.monto.cuenta.partes) m.set(p.factura, (m.get(p.factura) || 0) + cent(p.valor)); return m; };   // una factura con dos fechas sale dos veces
  const enHoy = de(lista), enDespues = de(despues), confirmado = de([...lista, ...despues].filter((x) => x.por_confirmar)), prometido = new Map(), ocupadas = new Map(), conGestion = new Set(lista.map((x) => x.cliente));
  for (const p of v.promesas) if (p.estado === 'vigente') for (const [f, s] of reparte(v, p, p.pendienteC, ocupadas)) prometido.set(f.id, (prometido.get(f.id) || 0) + s);
  const deben = new Set(), otros = new Set();                                                 // quién debe algo vencido, y de ellos quién no va solo unos días tarde
  for (const f of v.abiertas.filter((x) => x.dias > 0)) {
    let queda = f.saldoC; deben.add(f.cliente);
    const pon = (k, s = queda) => { if (s > 0) { if (k !== 'ritmo') otros.add(f.cliente); c[k] += s; n[k] += 1; queda -= s; } };
    if (f.aclaracion) { pon('aclaracion'); continue; }
    pon('hoy', Math.min(queda, enHoy.get(f.id) || 0)); pon('despues', Math.min(queda, enDespues.get(f.id) || 0));
    if (!queda) continue;
    const exceso = Math.max(0, v.costumbre(f.cliente).retraso), ultima = v.ultimoContacto(f.cliente);
    if (v.clientes.get(f.cliente).con_abogado) pon('abogado');
    else if (v.vigenteDe.has(f.id)) { pon('promesa', Math.min(queda, Math.max(0, (prometido.get(f.id) || 0) - (confirmado.get(f.id) || 0)))); pon('saldo'); }
    else if (v.seguimiento(f.cliente).volverD > v.H) pon('vuelve');
    else if (conGestion.has(f.cliente)) pon('misma');
    else if (f.dias <= 30 && f.dias - exceso < 10) pon(con && v.costumbre(f.cliente).origen !== 'propia' ? 'sin_historia' : 'ritmo');
    else if (ultima !== null && (f.dias > 30 ? v.H - ultima < 14 : ultima > f.venceD)) pon('reciente');
    else pon('otro');
  }
  const pagan_tarde = [...deben].filter((id) => !otros.has(id) && v.costumbre(id).origen === 'propia' && v.costumbre(id).retraso > 0).length;
  return { ...cifra('Dónde está lo vencido', Object.keys(T).filter((k) => c[k]).map((k) => ({ que: T[k], clave: k, facturas: n[k], c: c[k] }))), clientes: deben.size, pagan_tarde };
}

/** La línea de la semana, de lunes a domingo: promesas y vencimientos de la lista. */
function semanaALaVista(v, delDia) {
  const lunes = lunesDe(v.H), en = new Map(delDia.map((x) => [x.cliente, x]));
  return Array.from({ length: 7 }, (_, i) => {
    const D = lunes + i, hechos = [];
    for (const p of v.promesas) if ((p.estado === 'cumplida' && p.pagoD >= lunes ? Math.min(p.pagoD, p.paraD) : p.paraD) === D && !['reemplazada', 'sin_efecto'].includes(p.estado)) {   // la que ya se pagó va en el día en que se pagó
      const texto = { vigente: 'Quedó de pagar', cumplida: 'Pagó', en_parte: 'Pagó una parte', rota: 'No pagó', por_revisar: 'Falta revisar si pagó' }[p.estado];
      hechos.push({ tipo: 'promesa', estado: p.estado, cliente: p.cliente, que: v.nombre(p.cliente), texto, monto: p.montoC / 100 });
    }
    for (const x of en.values()) for (const [f, c] of x.pares) if (f.venceD === D && x.motivo === 'vence_hoy' && !x.promesa) hechos.push({ tipo: 'vence', cliente: x.cliente, que: v.nombre(x.cliente), texto: 'Vence', monto: c / 100 });
    return { fecha: aFecha(D), texto: fechaCorta(aFecha(D)), es_hoy: D === v.H, hechos: hechos.sort((a, b) => b.monto - a.monto) };
  });
}

// ================================================================ CLIENTES Y FICHA

/** El directorio: todos los que deben, y al final los que no deben nada. Filtros: 'todos', 'vencido', 'por_vencer', 'promesa', 'aclaracion', 'limite', 'sin_saldo'. */
export function pantallaClientes(v, { busca = '', filtro = 'todos' } = {}) {
  const limpio = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = limpio(busca).trim();
  const lista = [...v.clientes.values()].map((c) => {
    const fs = (v.deCliente.get(c.id) || []).filter((f) => f.abierta), venc = fs.filter((f) => f.dias > 0);
    const proxima = (v.promesasDe.get(c.id) || []).find((p) => p.estado === 'vigente'), saldoC = sumaC(fs, (f) => f.saldoC);
    return {
      limite: c.limite ?? null, sobre_limite: c.limite ? Math.max(0, saldoC - cent(c.limite)) / 100 : 0,
      cliente: c.id, nombre: c.nombre, sucursal: c.sucursal ?? null, vendedor: c.vendedor ?? null, facturas: fs.length, saldo: sumaC(fs, (f) => f.saldoC) / 100, vencido: sumaC(venc, (f) => f.saldoC) / 100,
      dias_vencido: Math.max(0, ...venc.map((f) => f.dias)), promesa_para: proxima ? aFecha(proxima.paraD) : null, promesa_monto: proxima ? proxima.pendienteC / 100 : null, en_aclaracion: fs.some((f) => f.aclaracion), con_abogado: !!c.con_abogado,
      paga_a: v.costumbre(c.id).paga_a, plazo: v.costumbre(c.id).plazo, costumbre: v.costumbre(c.id).origen, pagadas: v.costumbre(c.id).pagadas, no_cumplio: v.reclama(c.id).length > 0, se_salio: venc.some((f) => !f.aclaracion && !v.vigenteDe.has(f.id) && f.dias - Math.max(0, v.costumbre(c.id).retraso) >= 10),
    };
  });
  const pasa = { todos: () => true, vencido: (x) => x.vencido > 0, por_vencer: (x) => x.saldo > 0 && !x.vencido, promesa: (x) => x.promesa_para, aclaracion: (x) => x.en_aclaracion, limite: (x) => x.sobre_limite > 0, sin_saldo: (x) => !x.saldo };
  const encontrados = lista.filter((x) => (!q || limpio(x.nombre).includes(q)));
  const visibles = encontrados.filter(pasa[filtro]).sort((a, b) => b.vencido - a.vencido || b.saldo - a.saldo || compara(a.nombre, b.nombre));
  // Qué tan junta está la deuda vencida: con más de diez clientes atrasados, cuánto deben los diez primeros.
  const deben = lista.filter((x) => x.vencido > 0).sort((a, b) => b.vencido - a.vencido || compara(a.nombre, b.nombre)), todoC = sumaC(deben, (x) => cent(x.vencido));
  const concentrado = deben.length > 10 ? cifra('Lo vencido de los diez clientes que más deben', deben.slice(0, 10).map((x) => ({ que: x.nombre, cliente: x.cliente, c: cent(x.vencido) }))) : null;
  return {
    frase: !deben.length ? 'A nadie se le ha vencido nada.' : `${deben.length === 1 ? 'Un cliente tiene' : `${deben.length <= 10 ? mayuscula(enPalabra(deben.length)) : deben.length} clientes tienen`} algo vencido.${concentrado ? ` Los diez que más deben juntan el ${Math.round((cent(concentrado.valor) / todoC) * 100)}% de lo vencido.` : ''}`,
    concentrado, vencido: todoC / 100, los_demas: concentrado ? { clientes: deben.length - 10, valor: (todoC - cent(concentrado.valor)) / 100 } : null, lista: visibles, cuantos: Object.fromEntries(Object.entries(pasa).map(([k, f]) => [k, encontrados.filter(f).length])),
    vacio: !v.clientes.size ? SIN_DATOS : visibles.length ? null : { titulo: 'Ningún cliente coincide', que_hacer: q ? 'Revisa cómo está escrito el nombre o quita el filtro.' : 'Quita el filtro para ver a todos.' },
  };
}

/** Pantalla «Cliente». */
export function fichaCliente(v, id) {
  const c = v.clientes.get(id);
  if (!c) return { vacio: { titulo: 'No encontramos a ese cliente', que_hacer: 'Búscalo por su nombre en la lista de clientes.' } };
  const todas = v.deCliente.get(id) || [], abiertas = todas.filter((f) => f.abierta), venc = abiertas.filter((f) => f.dias > 0);
  const k = v.costumbre(id), x = gestionDe(v, id), promesas = v.promesasDe.get(id) || [], cumple = v.cumplimiento(id), ultima = v.ultimaGestion(id);
  const saldo = cifra(`Lo que debe ${c.nombre}`, porFactura(abiertas));
  const topeC = c.limite ? cent(c.limite) : null, debeC = cent(saldo.valor);
  const toca = new Map(), ocupadas = new Map();
  for (const p of promesas) if (p.estado === 'vigente') for (const [f, c1] of reparte(v, p, p.pendienteC, ocupadas)) if (!toca.has(f.id)) toca.set(f.id, { p, c: c1, partes: [{ para: aFecha(p.paraD), monto: c1 / 100 }] }); else toca.get(f.id).partes.push({ para: aFecha(p.paraD), monto: c1 / 100 });
  const ficha = {
    limite: topeC === null ? null : { valor: topeC / 100, libre: Math.max(0, topeC - debeC) / 100, pasado: Math.max(0, debeC - topeC) / 100, texto: debeC > topeC ? `Se pasó ${pesos((debeC - topeC) / 100)} de su límite de crédito, que es de ${pesos(topeC / 100)}.` : `Su límite de crédito es de ${pesos(topeC / 100)}. Le quedan ${pesos((topeC - debeC) / 100)}.` },
    cliente: id, nombre: c.nombre, contacto: c.contacto ?? null, puesto: c.puesto ?? null, telefono: c.telefono ?? null, correo: c.correo ?? null, vendedor: c.vendedor ?? null, sucursal: c.sucursal ?? null, ciudad: c.ciudad ?? null, con_abogado: !!c.con_abogado,
    saldo, vencido: cifra('Lo que ya se le venció', porFactura(venc)),
    frase: !abiertas.length ? 'No debe nada.' : `Debe ${pesos(saldo.valor)} en ${enPalabra(abiertas.length)} ${abiertas.length === 1 ? 'factura' : 'facturas'}. ${!venc.length ? 'Nada se le ha vencido.' : venc.length === abiertas.length ? 'Todo está vencido.' : `De eso, ya se vencieron ${pesos(sumaC(venc, (f) => f.saldoC) / 100)}.`}`,
    hoy: x ? renglon(v, x, null) : null, consejo: consejo(v, id, x), credito: creditoDe(v, id), vuelve: v.seguimiento(id).volverD > v.H ? aFecha(v.seguimiento(id).volverD) : null, dejo_de_pagar: dejoDePagar(v, id), ritmo: ritmoDe(v, id, venc),
    facturas: abiertas.map((f) => {
      const suya = toca.get(f.id), p = suya?.p;
      return {
        factura: f.id, folio: f.folio, fecha: aFecha(f.fechaD), vence: aFecha(f.venceD), importe: f.importeC / 100, saldo: f.saldoC / 100, dias: f.dias, tramo: f.tramo, estado: f.estado,
        texto: f.dias > 0 ? `Venció hace ${plural(f.dias, 'día', 'días')}` : f.dias === 0 ? 'Vence hoy' : `Vence en ${plural(-f.dias, 'día', 'días')}`,
        promesa: p ? { para: aFecha(p.paraD), monto: suya.c / 100, partes: suya.partes } : null, aclaracion: f.aclaracion ? { motivo: f.aclaracion.motivo, responsable: f.aclaracion.responsable ?? null, abierta: f.aclaracion.abierta } : null,
        se_espera: aFecha(p ? p.paraD : f.aclaracion || f.venceD + k.retraso < v.H ? null : f.venceD + k.retraso),
        abonos: f.abonos.map((a) => ({ fecha: a.fecha, monto: abonoC(a) / 100, origen: a.origen ?? 'capturado' })),
      };
    }),
    por_revisar: todas.filter((f) => f.estado === 'por_revisar').map((f) => ({ factura: f.id, folio: f.folio, vence: aFecha(f.venceD), monto: f.porRevisarC / 100 })),
    abonos: todas.flatMap((f) => f.abonos.map((a) => ({ fecha: a.fecha, factura: f.id, folio: f.folio, monto: abonoC(a) / 100, origen: a.origen ?? 'capturado', no_reflejado: a.no_reflejado || 0 }))).sort((a, b) => aDia(b.fecha) - aDia(a.fecha)),
    costumbre: {
      paga_a: { valor: k.paga_a, unidad: 'días', cuenta: k.origen === 'propia'
        ? { como: 'promedio', texto: 'Los días que tardó en pagar cada factura de los últimos 12 meses. Las de mayor monto pesan más.', partes: k.suyas.map((f) => ({ que: `Factura ${f.folio ?? 'sin folio'}`, factura: f.id, dias: f.fechaD === null ? k.plazo + f.pagadaD - f.venceD : f.pagadaD - f.fechaD, monto: f.importeC / 100 })) }
        : { como: 'suma', texto: k.origen === 'cartera' ? `Tiene ${k.pagadas === 0 ? 'cero facturas pagadas' : `${enPalabra(k.pagadas)} ${k.pagadas === 1 ? 'factura pagada' : 'facturas pagadas'}`}. Con menos de tres se usa su plazo más lo que se atrasa en promedio toda la cartera.` : 'Todavía no hay facturas pagadas en la cartera. Se usa su plazo.', partes: [{ que: 'Su plazo', valor: k.plazo }, { que: 'Atraso promedio de la cartera', valor: k.retraso }] } },
      plazo: k.plazo, retraso: k.retraso, origen: k.origen,
      texto: k.origen !== 'propia' ? `Tiene plazo de ${plural(k.plazo, 'día', 'días')}. Todavía no tiene suficientes pagos para saber cuánto suele tardar.` : `Paga ${k.paga_a < 0 ? 'por adelantado' : k.paga_a === 0 ? 'el mismo día' : k.paga_a === 1 ? 'al día siguiente' : `a los ${k.paga_a} días`} y ${v.clientes.get(id)?.plazo == null ? `sus facturas traen ${plural(k.plazo, 'día', 'días')} de plazo` : `su plazo es de ${k.plazo}`}${k.retraso > 0 ? `: se tarda ${k.retraso} de más` : k.retraso < 0 ? ': paga antes' : ''}.`,
      pagos: ultimosPagos(v, id),
    },
    cumplimiento: cumple,
    promesas: [...promesas].sort((a, b) => b.paraD - a.paraD).map((p) => renglonPromesa(v, p)),
    ultima_gestion: ultima === null ? null : { ...v.gestionesDe.get(id)[0], hace: v.H - ultima },
    historia: historia(v, id, todas, promesas),
  };
  if (!todas.length) ficha.vacio = { titulo: 'Todavía no tiene facturas', que_hacer: 'Cuando cargues tu archivo, aquí salen las suyas.' };
  return ficha;
}

/** Qué tan lejos va de lo que acostumbra. La ficha, Clientes y Pronóstico cuentan los mismos días. */
function ritmoDe(v, id, vencidas) {
  const k = v.costumbre(id), libres = vencidas.filter((f) => !f.aclaracion);
  if (k.origen !== 'propia' || !libres.length) return null;
  const mas = Math.max(...libres.map((f) => f.dias)) - Math.max(0, k.retraso);
  return { de_mas: Math.max(0, mas), texto: mas > 0 ? `Ya lleva ${plural(mas, 'día', 'días')} más de lo que acostumbra.` : 'Todavía va en su ritmo.' };
}

/** El motivo a media frase: «Faltaron dos tarimas» → «faltaron dos tarimas». Las siglas se quedan igual. */
const minuscula = (s) => (/^\p{Lu}\p{Ll}|^\p{Lu}\s/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** Lo que ha pasado con el cliente, de lo más nuevo a lo más viejo: gestiones, pagos, promesas que se cumplieron o no, y aclaraciones. */
function historia(v, id, facturas, promesas) {
  const h = [];
  const pagos = facturas.flatMap((f) => f.abonos).filter((a) => a.origen === 'capturado');
  const dio = (g) => { const l = promesas.filter((p) => aFecha(p.hechaD) === aFecha(aDia(g.fecha))); return l.length ? `Prometió ${enLista(l.map((p) => `${pesos(p.montoC / 100)} para ${cuando(aFecha(p.paraD), v.hoy)}`))}.` : null; };
  for (const g of v.gestionesDe.get(id) || []) if (!(g.resultado === 'pago' && !g.nota && pagos.some((a) => aDia(a.fecha) === aDia(g.fecha)))) h.push({ fecha: g.fecha, tipo: 'gestion', tono: 'nota', medio: g.medio ?? null, quien: g.quien ?? null, texto: g.nota || (g.resultado === 'prometio' && dio(g)) || RESULTADOS[g.resultado] || RESULTADOS.otro });
  for (const f of facturas) for (const a of f.abonos) h.push({ fecha: a.fecha, tipo: 'pago', tono: 'bien', monto: abonoC(a) / 100, factura: f.id, texto: `Pagó ${pesos(abonoC(a) / 100)}${f.folio ? ` de la factura ${f.folio}` : ''}.` });
  for (const p of promesas) if (p.yaPaso && ROTAS.includes(p.estado)) h.push({ fecha: aFecha(p.paraD), tipo: 'promesa', tono: 'mal', monto: p.montoC / 100, texto: p.estado === 'rota' ? `Prometió ${pesos(p.montoC / 100)} y no pagó.` : `Prometió ${pesos(p.montoC / 100)} y pagó ${pesos(p.pagadoC / 100)}.` });
  for (const a of v.aclaraciones) if (a.cliente === id) {
    h.push({ fecha: a.abierta, tipo: 'aclaracion', tono: 'detenido', texto: `Abrió una aclaración: ${minuscula(a.motivo)}.` });
    if (!a.viva) h.push({ fecha: a.cerrada, tipo: 'aclaracion', tono: 'bien', texto: `Se resolvió la aclaración: ${minuscula(a.motivo)}.` });
  }
  for (const x of v.datos.surtido) if (x.cliente === id && aDia(x.fecha) <= v.H) h.push({ fecha: x.fecha, tipo: 'surtido', tono: x.detenido ? 'detenido' : 'bien', quien: x.quien ?? null, texto: x.detenido ? ['Se detuvo su surtido.', x.nota].filter(Boolean).join(' ') : x.nota || 'Se le volvió a surtir.' });
  const peso = { promesa: 0, aclaracion: 1, pago: 2, surtido: 2.5, gestion: 3 };
  return h.sort((a, b) => aDia(b.fecha) - aDia(a.fecha) || peso[a.tipo] - peso[b.tipo]);
}

/** Una línea antes de marcar. Sale de reglas fijas, según el escalón y la historia del cliente. */
function consejo(v, id, x) {
  const cumple = v.cumplimiento(id), k = v.costumbre(id), parte = cumple.de ? cumple.cumplidas / cumple.de : 0, casi = cumple.de >= 4 && parte >= 0.75 && cumple.rotas > 0, seguido = `Casi siempre cumple: ${cumple.cumplidas} de ${cumple.de}.`;
  if (v.clientes.get(id)?.con_abogado) return 'Lo lleva el abogado. Consúltalo con él antes de llamarle al cliente.';
  if (!x) return null;
  switch (x.motivo) {
    case 'promesa_rota': return casi ? `${seguido} Pregunta qué pasó y pide una fecha nueva.` : cumple.rotas >= 2 ? 'No aceptes otra fecha por todo. Que deposite una parte esta semana.' : 'Pide una fecha nueva y que te la confirme por escrito.';
    case 'vence_hoy': return x.promesa ? 'Confirma en la mañana que el pago ya está programado.' : k.retraso > 0 && k.origen === 'propia' ? `Suele tardarse ${plural(k.retraso, 'día', 'días')}. Pide hoy la fecha del pago.` : 'Con un recordatorio basta.';
    case 'sin_gestion': return cumple.rotas >= 2 && !casi ? `Ya rompió ${enPalabra(cumple.rotas)} promesas. Pide un abono, no solo una fecha.` : 'Pregunta primero si recibió bien la factura. Después pide fecha y monto.';
    case 'confirmar_promesa': return sinFechaC(v, x) ? 'Confirma ese pago y pide la fecha de lo que falta.' : !cumple.de ? 'Confirma la fecha y el monto.' : !cumple.rotas ? 'Siempre ha cumplido. Solo confirma.' : casi ? `${seguido} Solo confirma.`
      : `${cumple.frase} ${parte < 0.5 ? 'Pide que te mande el comprobante el mismo día.' : 'Confirma la fecha y el monto.'}`;
    case 'aclaracion': return 'Primero contéstale lo que reclamó. Mientras, pídele que pague la parte en la que sí están de acuerdo.';
    case 'resuelta': return 'Dile en qué quedó su aclaración y pide la fecha del pago.';
    case 'seguimiento': return x.de === 'dice_que_pago' ? 'Pide el comprobante y búscalo en el banco antes de volver a cobrarle.' : x.intentos >= 3 ? 'Ya no le marques al mismo número. Que lo busque su vendedor.' : x.de === 'otro' ? 'Pídele el monto y la fecha del pago.' : 'Márcale en otro horario.';
    default: return k.origen === 'propia' && k.suyas.every((f) => f.pagadaD <= f.venceD) ? 'En 12 meses no se había atrasado. Pregunta si hubo algún problema, sin reclamar.' : 'Recuérdale el saldo con amabilidad y pide fecha de pago.';
  }
}

// ================================================================ PROMESAS

const ESTADOS_PROMESA = { vigente: 'Por cumplirse', cumplida: 'Cumplida', en_parte: 'Cumplida en parte', rota: 'Rota', por_revisar: 'Por revisar', sin_efecto: 'Ya no aplica', reemplazada: 'Cambió de fecha' };

function renglonPromesa(v, p) {
  const cumple = v.cumplimiento(p.cliente);
  return {
    id: p.id, cliente: p.cliente, nombre: v.nombre(p.cliente), para: aFecha(p.paraD), hecha: aFecha(p.hechaD), monto: p.montoC / 100, estado: p.estado, estado_texto: ESTADOS_PROMESA[p.estado],
    pagado: p.pagadoC / 100, falta: p.faltaC / 100, pendiente: p.pendienteC / 100, detenido: p.detenidoC / 100, pago_el: aFecha(p.pagoD), facturas: p.facturas, folios: p.facturas.map((x) => v.porId.get(x)?.folio).filter(Boolean),
    dias: p.paraD - v.H, cuando: cuandoCorto(aFecha(p.paraD), v.hoy), cumplio: cumple.frase,
  };
}

/** Las que el cliente movió antes de que se vencieran, con la fecha que vale hoy y cuántas veces la ha cambiado. */
function cambiaronDeFecha(v, dias) {
  const comparten = (p, q) => q !== p && q.cliente === p.cliente && q.facturas.some((x) => p.facturas.includes(x));
  return v.promesas.filter((p) => p.reemplazada && aDia(p.reemplazada) <= v.H && aDia(p.reemplazada) >= v.H - dias).map((p) => {
    const ahora = v.promesas.filter((q) => !q.reemplazada && comparten(p, q) && q.hechaD >= aDia(p.reemplazada)).sort((a, b) => b.hechaD - a.hechaD || b.paraD - a.paraD)[0];
    return { ...renglonPromesa(v, p), cambio: p.reemplazada, veces: 1 + v.promesas.filter((q) => q.reemplazada && comparten(p, q) && q.paraD < p.paraD).length, ahora: ahora ? { para: aFecha(ahora.paraD), monto: ahora.montoC / 100, cuando: cuandoCorto(aFecha(ahora.paraD), v.hoy), estado: ahora.estado } : null };
  }).sort((a, b) => aDia(b.cambio) - aDia(a.cambio) || aDia(b.para) - aDia(a.para));
}

/** Lo prometido para cada semana, partido en lo que llegó, lo que no llegó y lo que está por cumplirse. Ocho semanas, y las que sigan si ya hay promesas. */
function promesasPorSemana(v, atras = 7, adelante = 2) {
  const lunes = lunesDe(v.H), cuentan = v.promesas.filter((p) => ['vigente', 'cumplida', ...ROTAS].includes(p.estado));
  const de = (texto, l, c) => cifra(texto, l.filter((p) => c(p) > 0).map((p) => ({ que: v.nombre(p.cliente), cliente: p.cliente, promesa: p.id, para: aFecha(p.paraD), c: c(p) })));
  const semanas = Array.from({ length: atras + 1 + adelante }, (_, i) => {
    const desde = lunes + 7 * (i - atras), l = cuentan.filter((p) => p.paraD >= desde && p.paraD <= desde + 6), viva = (p) => p.estado === 'vigente';
    const llego = de('Lo que llegó', l, (p) => p.pagadoC), no_llego = de('Lo que no llegó', l, (p) => (viva(p) ? 0 : p.faltaC)), por_cumplirse = de('Lo que está por cumplirse', l, (p) => (viva(p) ? p.faltaC : 0));
    return { desde: aFecha(desde), hasta: aFecha(desde + 6), es_esta: i === atras, promesas: l.length, cumplidas: l.filter((p) => p.estado === 'cumplida').length, llego, no_llego, por_cumplirse, prometido: (cent(llego.valor) + cent(no_llego.valor) + cent(por_cumplirse.valor)) / 100 };
  });
  while (semanas.length > atras + 1 && !semanas.at(-1).promesas) semanas.pop();
  return semanas;
}

/** Pantalla «Promesas». `cumplidas` y `ya_cubiertas` traen las de los últimos `dias` días. */
export function pantallaPromesas(v, { dias = 30 } = {}) {
  const de = (f) => v.promesas.filter(f).map((p) => renglonPromesa(v, p)), nueva = (a, b) => aDia(b.para) - aDia(a.para) || b.monto - a.monto, pronto = (a, b) => aDia(a.para) - aDia(b.para) || b.monto - a.monto;
  const reciente = (p) => p.yaPaso && p.paraD >= v.H - dias;
  const pendientes = new Set([...v.promesasDe.keys()].flatMap((id) => v.reclama(id).map((x) => x.promesa)));   // las que todavía se reclaman
  const total = (texto, l, campo) => cifra(texto, l.map((p) => ({ que: p.nombre, cliente: p.cliente, promesa: p.id, para: p.para, c: cent(p[campo]) })));
  const esta_semana = de((p) => p.estado === 'vigente' && p.pendienteC > 0 && p.paraD <= v.domingo).sort(pronto), mas_adelante = de((p) => p.estado === 'vigente' && p.pendienteC > 0 && p.paraD > v.domingo).sort(pronto);
  const detenidas = de((p) => p.estado === 'vigente' && !p.pendienteC && p.detenidoC > 0).sort(pronto);   // la factura que ampara está en aclaración
  const vencidas = de((p) => pendientes.has(p)).sort(nueva), cumplidas = de((p) => p.estado === 'cumplida' && (reciente(p) || !p.yaPaso)).sort(nueva);
  const despues = (x) => { const p = v.promesas.find((y) => y.id === x.id), abiertas = p.facturas.map((y) => v.porId.get(y)).filter((f) => f?.abierta); return { ...x, despues: !abiertas.length ? 'Después pagó' : abiertas.every((f) => f.aclaracion) ? 'Ahora está en aclaración' : v.promesas.some((q) => q.cliente === p.cliente && q.hechaD > p.hechaD && q.facturas.some((y) => p.facturas.includes(y))) ? 'Dio otra fecha' : 'Después pagó una parte' }; };
  const ya_cubiertas = de((p) => ROTAS.includes(p.estado) && !pendientes.has(p) && reciente(p)).map(despues).sort(nueva), por_revisar = de((p) => p.estado === 'por_revisar').sort(nueva);
  const revisadas = v.promesas.filter((p) => reciente(p) && ['cumplida', ...ROTAS].includes(p.estado)), ok = revisadas.filter((p) => p.estado === 'cumplida').length;
  // Lo prometido en esos días: lo que llegó a tiempo, lo que llegó tarde y lo que se sigue debiendo. Dos promesas por la misma factura son el mismo dinero: de la de antes solo cuenta lo que la nueva no cubre.
  const llegoC = sumaC(revisadas, (p) => p.pagadoC), ocupadas = new Map(), vistas = []; let faltoC = 0, debeC = 0, otraFechaC = 0, sinFechaDebeC = 0, aclaracionC = 0; const libre = new Map(v.promesas.filter((q) => q.estado === 'vigente').map((q) => [q, q.pendienteC]));
  for (const p of [...revisadas].sort((a, b) => b.hechaD - a.hechaD || b.paraD - a.paraD)) {
    const nuevasC = sumaC(vistas.filter((q) => q.p.hechaD > p.hechaD && q.p.facturas.some((x) => p.facturas.includes(x))), (q) => q.c), suyoC = p.estado === 'cumplida' ? 0 : Math.max(0, p.faltaC - nuevasC);
    vistas.push({ p, c: p.pagadoC + suyoC }); if (!suyoC) continue;
    const partes = reparte(v, p, Math.min(p.pendienteC, suyoC), ocupadas), c = sumaC(partes, (x) => x[1]); faltoC += suyoC; debeC += c;
    if (!pendientes.has(p)) { const enAclaracion = sumaC(partes, ([f, m]) => (f.aclaracion ? m : 0)); aclaracionC += enAclaracion; let resta = c - enAclaracion;
      for (const [q, hayC] of libre) if (q.cliente === p.cliente && q.hechaD > p.hechaD && q.facturas.some((x) => p.facturas.includes(x))) { const u = Math.min(resta, hayC); libre.set(q, hayC - u); otraFechaC += u; resta -= u; }   // solo tiene otra fecha lo que cubre la promesa nueva
      sinFechaDebeC += resta; }
  }
  const tardeC = faltoC - debeC, prometidoC = llegoC + faltoC, cuantas = `En los últimos ${dias} días`;
  const [aTiempoP, tardeP, debeP] = redondeaQueSume([llegoC / 100, tardeC / 100, debeC / 100]);
  const dinero = !revisadas.length ? '' : !faltoC ? ` Llegaron ${pesos(llegoC / 100)}, todo a tiempo.` : ` De ${pesos(prometidoC / 100)}, ${enLista([llegoC && `llegaron a tiempo ${pesos(aTiempoP)}`, tardeC && `llegaron tarde ${pesos(tardeP)}`, debeC && `todavía se deben ${pesos(debeP)}`].filter(Boolean))}.`;
  // El título suma lo que se sigue reclamando; aquí se dice lo que ya no se reclama, para que las dos cifras se entiendan juntas.
  const aparte = [otraFechaC && `${pesos(otraFechaC / 100)} ya tienen otra fecha`, sinFechaDebeC && `${pesos(sinFechaDebeC / 100)} siguen sin fecha`, aclaracionC && `${pesos(aclaracionC / 100)} están en aclaración`].filter(Boolean);
  return {
    hoy: v.hoy, dias, esta_semana, mas_adelante, detenidas, vencidas, cumplidas, ya_cubiertas, por_revisar, cambiaron: cambiaronDeFecha(v, dias), por_semana: promesasPorSemana(v),
    total_semana: total('Lo prometido para esta semana', esta_semana, 'pendiente'), total_adelante: total('Lo prometido para después', mas_adelante, 'pendiente'),
    total_vencidas: total('Lo que prometieron y no llegó', vencidas, 'pendiente'), total_cumplidas: total(`Lo que pagaron como dijeron en los últimos ${dias} días`, cumplidas, 'pagado'),
    cumplimiento: { cumplidas: ok, de: revisadas.length, dinero: cifra(`Lo que prometieron para los últimos ${dias} días`, [{ que: 'Llegó a tiempo', clave: 'llego', c: llegoC }, { que: 'Llegó tarde', clave: 'tarde', c: tardeC }, { que: 'Todavía se debe', clave: 'debe', c: debeC }]), detalle: dinero.trim() || null, aparte: !aparte.length ? null : otraFechaC === debeC ? 'Todo eso ya tiene otra fecha.' : aclaracionC === debeC ? 'Todo eso está en aclaración.' : `De eso, ${enLista(aparte)}.`, texto: revisadas.length && !ok ? `${cuantas} ${revisadas.length === 1 ? `se venció una promesa y ${revisadas[0].estado === 'en_parte' ? 'se cumplió en parte' : 'no se cumplió'}` : `se vencieron ${enPalabra(revisadas.length)} promesas y ninguna se cumplió${revisadas.some((p) => p.estado === 'en_parte') ? ' completa' : ''}`}.` : revisadas.length ? `${cuantas} se ${ok === 1 ? 'cumplió' : 'cumplieron'} ${ok} de ${plural(revisadas.length, 'promesa', 'promesas')}.` : `${cuantas} no se venció ninguna promesa.` },
    frase: esta_semana.length ? `Esta semana ${esta_semana.length === 1 ? 'hay una promesa' : `hay ${enPalabra(esta_semana.length)} promesas`} por ${pesos(sumaC(esta_semana, (p) => cent(p.pendiente)) / 100)}.${vencidas.length ? ` ${vencidas.length === 1 ? 'Además sigue sin cumplirse una promesa vencida' : `Además siguen sin cumplirse ${enPalabra(vencidas.length)} promesas vencidas`} por ${pesos(sumaC(vencidas, (p) => cent(p.pendiente)) / 100)}.` : ''}`
      : vencidas.length ? `Nadie prometió pagar en lo que queda de la semana. ${vencidas.length === 1 ? 'Hay una promesa que no se cumplió' : `Hay ${enPalabra(vencidas.length)} promesas que no se cumplieron`} por ${pesos(sumaC(vencidas, (p) => cent(p.pendiente)) / 100)}.` : 'Nadie prometió pagar en lo que queda de la semana.',
    vacio: orillas(v) ? SIN_DATOS : v.promesas.length ? null : { titulo: 'Todavía no hay promesas', que_hacer: 'Cuando alguien te diga «te pago el viernes», anótalo con fecha y monto. Aquí ves si cumplió.' },
  };
}

// ================================================================ PRONÓSTICO: OCHO SEMANAS

const SEMANAS_FIRMES = 4;

/** Los cobros de la lista de hoy que siguen pendientes: [factura, centavos, ya se buscó]. Quien ya prometió o pagó hoy ya está en la semana. */
function cobrosDeHoy(v, h) {
  const pares = h.lista.filter((x) => x.se_cobra_llamando).flatMap((x) => x.monto.cuenta.partes.map((p) => [v.porId.get(p.factura), cent(p.valor)]));
  return [...pares, ...h.hechas.filter((x) => x.pendientes).flatMap((x) => x.pendientes.map((p) => [v.porId.get(p.factura), cent(p.monto), true]))];
}

/**
 * Pantalla «Pronóstico»: cuánto va a entrar y en qué semana. Cada factura abierta cae en una sola capa: prometido, por costumbre, sin fecha, en aclaración o después de la semana ocho.
 * La semana en curso trae además lo que ya entró desde el lunes. No compara contra los pagos de la empresa: eso lo lleva Tesorería, y para ella es `paraTesoreria()`.
 */
export function pantallaPronostico(v, { se_atrasan = false, sin = [], semanas: N = 8 } = {}) {
  const r0 = repartoPorSemana(v, { se_atrasan, sin, semanas: N }), { lunes, prometido, costumbre, dudosas, ...cae } = r0, junta = (texto, pares) => cifra(texto, juntaPares(v, pares)), ya = loQueYaEntro(v);
  let van = 0;
  const semanas = Array.from({ length: N }, (_, i) => {
    const desde = lunes + 7 * i, prom = junta('Lo que prometieron para esa semana', prometido[i]), cost = junta(`Lo que llega esa semana ${comoLlegan(v).si}`, costumbre[i]), entraC = cent(prom.valor) + cent(cost.valor), entro = i ? cifra('Lo que ya entró', []) : ya;
    van += entraC;
    return {
      semana: i + 1, firme: i < SEMANAS_FIRMES, desde: aFecha(desde), hasta: aFecha(desde + 6), texto: i === 0 ? 'Esta semana' : `Del ${fechaCorta(aFecha(desde)).replace(/^\S+ /, '')} al ${fechaCorta(aFecha(desde + 6)).replace(/^\S+ /, '')}`,
      ya_entro: entro, prometido: prom, por_costumbre: cost, entra: cifra('Lo que falta por entrar esa semana', [{ que: 'Prometido', c: cent(prom.valor) }, { que: comoLlegan(v).nombre, c: cent(cost.valor) }]), en_total: (cent(entro.valor) + entraC) / 100, acumulado: van / 100,
    };
  });
  const cobros = cobrosDeHoy(v, pantallaHoy(v)).filter(([f]) => !sin.includes(f.cliente));
  const r = {
    hoy: v.hoy, se_atrasan, sin, semanas, esta: estaSemana(v, cobros, r0),
    total: cifra(`Lo que entra en ${enPalabra(N)} semanas`, semanas.map((s) => ({ que: s.texto, semana: s.semana, c: cent(s.entra.valor) }))),
    sin_fecha: junta(`${comoLlegan(v).paso} y no han dicho cuándo pagan`, cae.sin_fecha), en_aclaracion: junta('Detenido por una aclaración', cae.aclaracion), despues: junta(`Llega después de la semana ${enPalabra(N)}`, cae.despues), no_paga: junta('Lo que supones que no te pagan', cae.no_paga),
    con_costumbre: conCostumbre(v), dudosas,
    grandes: juntaPares(v, [...prometido.flat(), ...costumbre.flat()]).slice(0, 5).map((x) => ({ cliente: x.cliente, nombre: x.que, monto: x.c / 100, sin_fecha: sumaC(cae.sin_fecha.filter(([f]) => f.cliente === x.cliente), (y) => y[1]) / 100 })),
  };
  r.lista_dentro = (sumaC(cobros, (x) => x[1]) - cent(r.esta.depende.valor)) / 100;                  // de la lista de hoy, lo que ya se cuenta como prometido o por costumbre
  const partes = [...semanas.map((s) => ({ que: s.texto, semana: s.semana, c: cent(s.entra.valor) })), { que: 'Sin fecha', c: cent(r.sin_fecha.valor) }, { que: 'En aclaración', c: cent(r.en_aclaracion.valor) }, { que: `Después de la semana ${enPalabra(N)}`, c: cent(r.despues.valor) }, ...(sin.length ? [{ que: 'Lo que supones que no te pagan', c: cent(r.no_paga.valor) }] : [])];
  const cuentaC = sumaC(partes, (p) => p.c), carteraC = sumaC(v.abiertas, (f) => f.saldoC);
  r.cuadre = { cartera: carteraC / 100, suma: cifra('Todo lo que deben, según cuándo llega', partes), diferencia: (carteraC - cuentaC) / 100, cuadra: carteraC === cuentaC };
  Object.assign(r, frasesDelPronostico(r, v, carteraC, sin.length || se_atrasan ? pantallaPronostico(v, { semanas: N }) : null));
  if (orillas(v)) r.vacio = SIN_DATOS;
  else if (!carteraC && !ya.valor) r.vacio = { titulo: 'No hay nada por cobrar', que_hacer: 'Cuando cargues facturas nuevas, aquí ves en qué semana entra cada una.' };
  return r;
}
/** «18 al 24 de septiembre», o «25 de septiembre al 1 de octubre» si la semana cambia de mes. */
function rango(s) {
  const [a, b] = [s.desde, s.hasta].map((f) => fechaLarga(f).split(' ').slice(1).join(' '));
  return a.split(' de ')[1] === b.split(' de ')[1] ? `${a.split(' ')[0]} al ${b}` : `${a} al ${b}`;
}
/** Los supuestos que se prendieron, en palabras: «Si los clientes se atrasan una semana» o «Si Alimentos La Meseta no paga». Sin `v` no dice nombres: así va en el pronóstico para la tesorería. Sin supuestos, null. */
function supuestos(r, v) {
  const n = r.sin.length, quien = !n ? null : v ? enLista(r.sin.map((id) => v.nombre(id))) : n === 1 ? 'un cliente' : `${enPalabra(n)} clientes`;
  return quien ? `Si ${quien} no ${r.sin.length === 1 ? 'paga' : 'pagan'}${r.se_atrasan ? ' y los demás se atrasan una semana' : ''}` : r.se_atrasan ? 'Si los clientes se atrasan una semana' : null;
}
/** Lo primero que se lee en «Pronóstico»: cuánto es probable que entre esta semana y cuánto está en duda. `antes` es la misma pantalla sin supuestos. */
function frasesDelPronostico(r, v, carteraC, antes) {
  if (orillas(v) || (!carteraC && !r.esta.ya_entro.valor)) return { frase: 'No hay nada por cobrar.', frase_detalle: null };
  const { ya_entro, probable, depende } = r.esta, si = supuestos(r, v), quedanC = cent(probable.valor) - cent(ya_entro.valor), { ya: yaP, falta: faltaP } = semanaEnPesos(r.esta);
  const viene = !probable.valor ? null : !ya_entro.valor ? null : quedanC ? `De eso, ya entraron ${pesos(yaP)} y se esperan ${pesos(faltaP)}.` : 'Todo eso ya entró.', d = dudaEnPesos(r.esta), duda = depende.valor ? `${viene ? 'Aparte, hay' : 'Hay'} ${pesos(depende.valor)} en duda: ${!d.buscado ? 'para que entren, hoy hay que buscar a los clientes de la lista' : d.falta ? `${pesos(d.falta)} de clientes que te falta buscar hoy y ${pesos(d.buscado)} de clientes que ya buscaste y no han confirmado su pago` : 'ya buscaste a esos clientes y no han confirmado su pago'}.` : null;
  if (!si && ya_entro.valor && !quedanC) return { frase: `Esta semana ya entraron ${pesos(yaP)}.`, frase_detalle: duda || 'No se esperan más pagos esta semana.' };
  if (!si && carteraC && cent(r.en_aclaracion.valor) === carteraC) return { frase: 'Toda la cartera está en aclaración.', frase_detalle: `Los ${pesos(r.en_aclaracion.valor)} quedan fuera del pronóstico hasta que se resuelvan las aclaraciones.` };
  if (!si) return { frase: probable.valor ? `Esta semana es probable que entren ${pesos(probable.valor)}.` : 'Esta semana no se espera ningún pago.', frase_detalle: [viene, duda].filter(Boolean).join(' ') || null };
  const menosC = cent(antes.esta.probable.valor) - cent(probable.valor), enOchoC = cent(antes.total.valor) - cent(r.total.valor), N = enPalabra(r.semanas.length), menos = Math.round(antes.esta.probable.valor) - Math.round(probable.valor);
  return {
    frase: menosC > 0 ? `${si}, esta semana ${probable.valor ? `entran ${pesos(probable.valor)}: ${pesos(menos)} menos` : 'no entra nada'}.` : `${si}, esta semana no cambia: es probable que entren ${pesos(probable.valor)}.`,
    frase_detalle: [menosC > 0 && viene, r.se_atrasan && !r.sin.length ? menosC > 0 && `Lo demás se recorre a las semanas que siguen${cent(r.sin_fecha.valor) > cent(antes.sin_fecha.valor) ? ' o se queda sin fecha' : ''}.` : enOchoC > 0 && enOchoC !== menosC && `En las ${N} semanas dejan de entrar ${pesos(enOchoC / 100)}.`].filter(Boolean).join(' ') || null,
  };
}

/**
 * El pronóstico para quien lleva la tesorería: cuánto entra cada semana, qué está en duda y qué no se debe contar. No lleva nombres de clientes.
 * Con supuestos prendidos lo dice en el primer renglón. `texto` es lo que se manda.
 */
export function paraTesoreria(v, op = {}) {
  const r = pantallaPronostico(v, op), si = supuestos(r), nombre = v.datos.empresa?.nombre, { probable, depende } = r.esta, d = dudaEnPesos(r.esta);
  if (r.vacio) return null;
  const { ya: yaP, falta: faltaP, prom: promP, cost: costP } = semanaEnPesos(r.esta), partes = [promP && `${pesos(promP)} están prometidos`, costP && `${pesos(costP)} llegan ${comoLlegan(v).si}`].filter(Boolean);
  const semana = [faltaP ? `De hoy al domingo es probable que entren ${pesos(faltaP)}${partes.length > 1 ? `: ${enLista(partes)}` : ''}.` : 'De hoy al domingo no se espera ningún otro pago.', yaP && `Desde el lunes ya entraron ${pesos(yaP)}${faltaP ? `, así que la semana cerraría en ${pesos(probable.valor)}` : ''}.`].filter(Boolean).join(' ');
  const renglon_ = (s) => `${mayuscula(rango(s))}: ${pesos(s.entra.valor)}`;
  const fuera = [r.sin_fecha.valor && `${pesos(r.sin_fecha.valor)} sin fecha de pago`, r.en_aclaracion.valor && `${pesos(r.en_aclaracion.valor)} detenidos por una aclaración`, r.no_paga.valor && `${pesos(r.no_paga.valor)} que aquí se supone que no pagan`].filter(Boolean), [firmes, lejos] = [r.semanas.slice(1, SEMANAS_FIRMES), r.semanas.slice(SEMANAS_FIRMES)];
  const asunto = `${si ? 'Escenario de' : 'Pronóstico de'} cobranza al ${fechaLarga(v.hoy).split(' ').slice(1).join(' ')}`;
  return {
    asunto, texto: [
      `${asunto}${nombre ? `, ${nombre}` : ''}`, si && `${si}, las cuentas quedan así.`,
      semana, depende.valor && `${!d.buscado ? `Hoy vamos a buscar a clientes que deben otros ${pesos(depende.valor)}.` : d.falta ? `Hay otros ${pesos(d.total)} en duda. Hoy nos falta buscar a clientes que deben ${pesos(d.falta)}. Ya buscamos a los que deben los otros ${pesos(d.buscado)} y no han confirmado su pago.` : `Hay otros ${pesos(d.total)} en duda. Hoy ya buscamos a esos clientes y no han confirmado su pago.`} Si pagan esta semana, ese monto saldrá de las semanas siguientes o de lo que aparece sin fecha.`,
      firmes.length && ['Las semanas que siguen:', ...firmes.map(renglon_)].join('\n'),
      lejos.length && ['Más adelante solo está lo que ya se facturó. Va a subir con lo que se venda:', ...lejos.map(renglon_)].join('\n'),
      fuera.length && `No cuentes todavía con esto: ${enLista(fuera)}.`,
    ].filter(Boolean).join('\n\n'),
  };
}

// ================================================================ RESUMEN PARA EL DIRECTOR

/** Lo que conviene guardar cada semana para comparar después. */
export const foto = (v) => ({ fecha: v.hoy, cartera: cartera(v).valor, vencido: vencido(v).valor });

/** La foto de la semana pasada: la más reciente de las que guarda cada carga del archivo, con cinco días o más. */
const fotoAnterior = (v) => (v.datos.fotos ?? []).filter((x) => v.H - aDia(x.fecha) >= 5).at(-1) ?? null;

/** Pantalla «Resumen». `anterior` es lo que devolvió prepara() para la semana pasada, o una foto(). Sin él, usa la que guardó la carga del archivo. */
export function resumenDirector(v, { anterior = fotoAnterior(v) } = {}) {
  if (orillas(v)) return { vacio: SIN_DATOS, hoy: v.hoy };
  const total = cartera(v), venc = vencido(v), lista = riesgos(v);
  const pct = total.valor ? Math.round((venc.valor / total.valor) * 100) : 0;
  let cambio = null;
  if (anterior) {
    const a = anterior.abiertas ? foto(anterior) : anterior, A = aDia(a.fecha);
    const abonos = v.abonos.filter((x) => (x.contado ? aDia(x.contado) > A : aDia(x.fecha) >= A) && abonoC(x) && v.porId.has(x.factura));   // `contado`: el día de la carga en que ya salió
    const porCli = new Map();
    for (const x of abonos) { const id = v.porId.get(x.factura).cliente; porCli.set(id, (porCli.get(id) || 0) + abonoC(x)); }
    const suyas = v.promesas.filter((p) => p.paraD >= A && p.paraD < v.H), n = (e) => suyas.filter((p) => p.estado === e).length;
    const difiere = (texto, ahora, antes) => cifra(texto, [{ que: 'Hoy', c: cent(ahora) }, { que: fechaCorta(a.fecha), c: -cent(antes) }]);
    cambio = {
      desde: a.fecha, cartera: { antes: a.cartera, ahora: total.valor, diferencia: difiere('Cuánto cambió la cartera', total.valor, a.cartera) }, vencido: { antes: a.vencido, ahora: venc.valor, diferencia: difiere('Cuánto cambió lo vencido', venc.valor, a.vencido) },
      cobrado: cifra('Lo que se cobró desde entonces', [...porCli].map(([id, c]) => ({ que: v.nombre(id), cliente: id, c })).sort((x, y) => y.c - x.c)),
      promesas: { cumplidas: n('cumplida'), en_parte: n('en_parte'), rotas: n('rota') },
    };
  }
  const r = {
    hoy: v.hoy, fecha_texto: mayuscula(fechaLarga(v.hoy)), cartera: total, vencido: venc, parte_vencida: { valor: pct, unidad: '%', cuenta: { como: 'division', texto: 'Lo vencido entre toda la cartera', partes: [{ que: 'Vencido', valor: venc.valor }, { que: 'Cartera', valor: total.valor }] } },
    tramos: TRAMOS.map((t) => { const s = v.abiertas.filter((f) => f.tramo === t.clave); return { clave: t.clave, texto: t.texto, facturas: s.length, parte: total.valor ? Math.round((sumaC(s, (f) => f.saldoC) / cent(total.valor)) * 1000) / 10 : 0, monto: cifra(t.texto, porCliente(v, s)) }; }),
    de_que_es: deQueEsLoVencido(v), por_sucursal: porGrupo(v, 'sucursal'), por_vendedor: porGrupo(v, 'vendedor'), se_les_vende: seLesSigueVendiendo(v), trabajo: trabajoDeCobranza(v), facturas_vencidas: v.abiertas.filter((f) => f.dias > 0).length, te_toca: teToca(v, pantallaHoy(v)), riesgos: lista, cambio, sin_cambio: cambio ? null : 'La próxima vez que cargues tu archivo, aquí ves qué cambió.',
  };
  r.frase = !total.valor ? 'Nadie nos debe nada.' : `Nos deben ${millones(total.valor)}. ${venc.valor ? `Ya se vencieron ${millones(venc.valor)}, el ${pct}%.` : 'Nada se ha vencido.'}`;
  r.texto = textoResumen(r, v);
  return r;
}

const sube = (x, que) => (Math.abs(x) < 0.5 ? `${que} quedó igual` : `${que} ${x > 0 ? 'subió' : 'bajó'} ${/millon|millón/.test(millones(Math.abs(x))) ? millones(Math.abs(x)) : pesos(Math.abs(x))}`);
/** El resumen en texto, listo para copiar. Lleva cifras del resumen, no la lista de facturas. */
function textoResumen(r, v) {
  const l = [`Cobranza${v.datos.empresa?.nombre && !v.datos.empresa.de_ejemplo ? ` de ${v.datos.empresa.nombre}` : ''}, ${fechaLarga(r.hoy)}`, '', r.frase, ...r.tramos.map((t) => `${t.texto}: ${pesos(t.monto.valor)}`)];
  if (r.cambio) {
    const p = r.cambio.promesas;
    l.push('', `Contra ${cuando(r.cambio.desde, r.hoy)}: ${sube(r.cambio.cartera.diferencia.valor, 'la cartera')} y ${sube(r.cambio.vencido.diferencia.valor, 'lo vencido')}. Cobramos ${millones(r.cambio.cobrado.valor)}.`);
    const s = [p.cumplidas && `${p.cumplidas === 1 ? 'una se cumplió' : `${enPalabra(p.cumplidas)} se cumplieron`}`, p.en_parte && `${p.en_parte === 1 ? 'una se cumplió en parte' : `${enPalabra(p.en_parte)} se cumplieron en parte`}`, p.rotas && `${p.rotas === 1 ? 'una no se cumplió' : `${enPalabra(p.rotas)} no se cumplieron`}`].filter(Boolean);
    l.push(s.length ? `De las promesas de esos días, ${enLista(s)}.` : 'No había promesas para esos días.');
  }
  const sin = v.facturas.filter((f) => f.estado === 'por_revisar'); if (sin.length) l.push('', `${sin.length === 1 ? 'Falta revisar una factura que ya no viene' : `Falta revisar ${sin.length} facturas que ya no vienen`} en el archivo, por ${pesos(sumaC(sin, (f) => f.porRevisarC) / 100)}. Si se ${sin.length === 1 ? 'pagó' : 'pagaron'}, ese monto todavía no se suma a lo cobrado.`);
  if (r.riesgos.length) l.push('', r.riesgos.length === 1 ? 'El cliente que más preocupa y su saldo vencido:' : `Los ${['', '', 'dos', 'tres', 'cuatro', 'cinco'][r.riesgos.length] ?? r.riesgos.length} clientes que más preocupan y su saldo vencido:`, ...r.riesgos.map((x, i) => `${i + 1}. ${x.nombre}, ${pesos(x.monto.valor)}. ${x.por_que}`));
  if (r.te_toca.length) l.push('', 'Lo que toca decidir a Dirección:', ...r.te_toca.map((x) => `- ${x.titulo}.`));
  return l.join('\n');
}

// ================================================================ QUÉ CAMBIÓ

/**
 * La hoja «Qué cambió». Compara dos lecturas de prepara(): la usan la segunda carga del archivo y «Pasa una semana».
 * La cuenta siempre cierra: cartera de antes + facturas nuevas − cobrado − notas de crédito − por revisar ± ajustes = cartera de hoy.
 */
export function queCambio(antes, v) {
  const corte0 = antes.corte, base = new Map(antes.facturas.filter((f) => f.alCorteC > 0).map((f) => [f.id, f]));
  // El saldo con el que se quedó la carga anterior: el del archivo menos los abonos que esa vez ya se contaron.
  const quedoC = (f) => (f ? Math.max(0, f.alCorteC - sumaC(f.abonos.filter((a) => a.contado && seResta(a, corte0)), abonoC)) : 0);
  const dichos = new Set(antes.datos.abonos.filter((a) => a.contado).map((a) => a.id));
  const nuevoPago = (a) => !dichos.has(a.id) && (!!a.contado || pagoNuevo(a, corte0));
  const pagos = agrupa(v.abonos.filter((a) => nuevoPago(a) && abonoC(a)), (a) => a.factura), notas = agrupa(v.notas.filter((n) => corte0 === null || aDia(n.fecha) > aDia(corte0)), (n) => n.factura);
  const L = { cobrado: [], nuevas: [], por_revisar: [], canceladas: [], notas: [], subieron: [], reaparecieron: [], bajaron: [], cambio: [], vencieron: [], vencidoCobrado: [], vencidoOtro: [] };
  const ids = new Set([...base.keys(), ...v.facturas.map((f) => f.id)]);
  let huboAntes = 0;
  for (const id of ids) {
    const f0 = base.get(id), f = v.porId.get(id) || f0, s1 = v.porId.get(id)?.saldoC ?? 0, conocida = antes.porId.has(id);
    const pagoC = sumaC(pagos.get(id) || [], abonoC), notaC = sumaC(notas.get(id) || [], (n) => cent(n.monto));
    if (!f0 && !s1 && !pagoC) continue;
    const s0 = quedoC(f0); huboAntes += s0;
    const entraC = !conocida ? s1 + pagoC + notaC : 0;
    if (entraC) L.nuevas.push([f, entraC]);
    if (pagoC) L.cobrado.push([f, pagoC]);
    if (notaC) L.notas.push([f, notaC]);
    let resto = s0 + entraC - pagoC - notaC - s1;                      // lo que bajó sin pago ni nota
    if (resto > 0 && f.estado === 'por_revisar') { L.por_revisar.push([f, resto]); resto = 0; }
    else if (resto > 0 && f.estado === 'cancelada') { L.canceladas.push([f, resto]); resto = 0; }
    const deCambio = resto && f0?.cambio && v.porId.get(id)?.cambio && f0.cambio !== f.cambio; if (deCambio) L.cambio.push([f, -resto]); else if (resto > 0) L.bajaron.push([f, resto]); else if (resto < 0) (conocida && !s0 ? L.reaparecieron : L.subieron).push([f, -resto]);
    const v0 = f0 && f0.venceD < antes.H ? s0 : 0, v1 = f.venceD < v.H ? s1 : 0;
    if (!v0 && v1) L.vencieron.push([f, v1]);
    if (v0) { const c = Math.min(pagoC, v0 - v1); if (c > 0) L.vencidoCobrado.push([f, c]); const o = v0 - v1 - Math.max(0, c); if (o) L.vencidoOtro.push([f, o]); }
  }
  const de = (l) => sumaC(l, (x) => x[1]), hoja = (texto, l) => ({ ...cifra(texto, juntaPares(v, l)), facturas: l.length });
  const paso = new Map(antes.promesas.map((p) => [p.id, p])), cambiaron = (e) => v.promesas.filter((p) => e.includes(p.estado) && p.yaPaso && (!paso.has(p.id) || !paso.get(p.id).yaPaso)).map((p) => renglonPromesa(v, p)).sort((a, b) => b.monto - a.monto);
  const c1 = sumaC(v.abiertas, (f) => f.saldoC), venc0 = sumaC([...base.values()].filter((f) => f.venceD < antes.H), quedoC);
  const linea = (que, clave, c) => (c ? [{ que, clave, c }] : []);
  const r = {
    desde: antes.hoy, hasta: v.hoy,
    cartera: cifra('De la cartera de antes a la de hoy', [{ que: `Cartera ${cuando(antes.hoy, v.hoy).replace(/^el /, 'del ')}`, clave: 'antes', c: huboAntes }, ...linea('Facturas nuevas', 'nuevas', de(L.nuevas)), ...linea('Cobrado', 'cobrado', -de(L.cobrado)), ...linea('Notas de crédito', 'notas', -de(L.notas)),
      ...linea('Por revisar', 'por_revisar', -de(L.por_revisar)), ...linea('Canceladas', 'canceladas', -de(L.canceladas)), ...linea('Regresaron en el archivo', 'reaparecieron', de(L.reaparecieron)), ...linea('Aumentó el saldo en tu archivo', 'subieron', de(L.subieron)), ...linea('Por el tipo de cambio', 'cambio', de(L.cambio)), ...linea('Bajó el saldo sin pago registrado', 'bajaron', -de(L.bajaron))]),
    cartera_antes: huboAntes / 100, cartera_hoy: c1 / 100,
    vencido: cifra('De lo vencido de antes a lo de hoy', [{ que: 'Vencido antes', clave: 'antes', c: venc0 }, ...linea('Se vencieron', 'vencieron', de(L.vencieron)), ...linea('Se cobró de lo vencido', 'cobrado', -de(L.vencidoCobrado)), ...linea('Otros cambios', 'otros', -de(L.vencidoOtro))]),
    vencido_antes: venc0 / 100, vencido_hoy: vencido(v).valor,
    cobrado: hoja('Lo que se cobró, por cliente', L.cobrado), nuevas: hoja('Facturas nuevas, por cliente', L.nuevas), vencieron: hoja('Lo que se venció, por cliente', L.vencieron),
    por_revisar: { ...hoja('Ya no vienen en el archivo', L.por_revisar), lista: L.por_revisar.map(([f, c]) => ({ factura: f.id, folio: f.folio, cliente: f.cliente, nombre: v.nombre(f.cliente), monto: c / 100, vence: aFecha(f.venceD) })).sort((a, b) => b.monto - a.monto) },
    subieron: hoja('El archivo trae más saldo del que tenías', L.subieron), notas_credito: hoja('Notas de crédito, por cliente', L.notas),
    promesas: { cumplidas: cambiaron(['cumplida']), en_parte: cambiaron(['en_parte']), rotas: cambiaron(['rota']), por_revisar: cambiaron(['por_revisar']) },
    de_la_lista: deLaLista(antes, v, pagos),
  };
  const n = r.promesas, p = r.por_revisar;
  r.frases = [
    r.cobrado.valor ? `Se cobraron ${millones(r.cobrado.valor)} en ${plural(L.cobrado.length, 'factura', 'facturas')}.` : 'No se cobró nada.',
    r.nuevas.valor ? `Entraron facturas nuevas por ${millones(r.nuevas.valor)}.` : 'No hubo facturas nuevas.',
    ...(p.valor ? [`${plural(p.facturas, 'factura ya no viene', 'facturas ya no vienen')} en tu archivo, por ${pesos(p.valor)}. Confirma si ya entró el pago.`] : []),
    n.cumplidas.length + n.en_parte.length + n.rotas.length ? `Promesas: ${enLista([n.cumplidas.length && `${n.cumplidas.length} ${n.cumplidas.length === 1 ? 'cumplida' : 'cumplidas'}`, n.en_parte.length && `${n.en_parte.length} en parte`, n.rotas.length && `${n.rotas.length} ${n.rotas.length === 1 ? 'rota' : 'rotas'}`].filter(Boolean))}.` : 'No se venció ninguna promesa.',
  ];
  return r;
}

/** Qué pasó con cada cliente que estaba en la lista anterior y cuánto entró de lo que se le iba a cobrar. */
function deLaLista(antes, v, pagos) {
  const p0 = pantallaHoy(prepara(alAbrir(antes.datos, antes.hoy), antes.hoy));
  if (!p0.lista.length) return null;
  const lista = p0.lista.map((x) => {
    const pagoC = Math.min(cent(x.monto.valor), sumaC(x.facturas.flatMap((id) => pagos.get(id) || []), abonoC)), vivas = x.facturas.some((id) => v.porId.get(id)?.aclaracion), promesa = x.facturas.map((id) => v.vigenteDe.get(id)).find(Boolean);
    const revisar = x.facturas.some((id) => v.porId.get(id)?.estado === 'por_revisar');
    const paso = pagoC >= cent(x.monto.valor) ? 'pago' : pagoC ? 'pago_parte' : revisar ? 'por_revisar' : vivas ? 'en_aclaracion' : x.motivo === 'aclaracion' ? 'resuelta' : promesa ? 'prometio' : 'no_pago', ahora = promesa ? `Ahora promete ${pesos(promesa.pendienteC / 100)} para ${cuando(aFecha(promesa.paraD), v.hoy)}` : '';
    const texto = { pago: 'Pagó', pago_parte: `Pagó ${pesos(pagoC / 100)} de ${pesos(x.monto.valor)}${ahora ? `. ${ahora}` : ''}`, por_revisar: 'Falta revisar si pagó', en_aclaracion: 'Sigue en aclaración', resuelta: `Se resolvió su aclaración. ${ahora || 'Falta que pague'}`, prometio: `No pagó. ${ahora}`, no_pago: 'No pagó' }[paso];
    return { cliente: x.cliente, nombre: x.nombre, monto: x.monto.valor, pagado: pagoC / 100, falta: (cent(x.monto.valor) - pagoC) / 100, paso, texto, se_cobra_llamando: x.se_cobra_llamando };
  });
  const entro = cifra('Lo que entró de la lista', lista.filter((x) => x.pagado).map((x) => ({ que: x.nombre, cliente: x.cliente, c: cent(x.pagado) }))), porCobrarC = sumaC(lista.filter((x) => x.se_cobra_llamando), (x) => cent(x.monto)), cobradoC = sumaC(lista.filter((x) => x.se_cobra_llamando), (x) => cent(x.pagado));
  return {
    lista, entro, por_cobrar: porCobrarC / 100, falto: (porCobrarC - cobradoC) / 100,
    frase: entro.valor ? `De la lista de la semana pasada entraron ${pesos(entro.valor)}${cobradoC < porCobrarC ? ` y faltaron ${pesos((porCobrarC - cobradoC) / 100)}` : ''}.` : 'De la lista de la semana pasada no entró nada.',
  };
}

// ================================================================ ANOTAR UNA GESTIÓN

/**
 * Anota el resultado de una gestión y devuelve los datos nuevos, sin tocar los que recibió.
 * resultado: 'no_contesto' {volver?} | 'confirmo' | 'prometio' {para, monto} o {pagos: [{para, monto}, …]} | 'dice_que_pago' {volver?} | 'pidio_aclaracion' {motivo, responsable?} | 'pago' {monto} | 'mensaje' {volver?} | 'resuelta' | 'otro' {volver?}.
 * `volver` es el día en que hay que buscarlo otra vez. Si no viene: mañana cuando no contestó o dice que ya pagó, y a los dos días hábiles cuando se le escribió.
 * `fecha` es el día en que se habló con él, si no fue hoy: sirve para meter los acuerdos que ya había.
 * `facturas` es opcional: sin ella se usan las del renglón de hoy y, si no alcanzan, las demás abiertas de la más vieja a la más nueva.
 */
export function anota(datos, hoy, { cliente, resultado, medio = 'Llamada', nota = null, quien = null, para = null, monto = null, motivo = null, responsable = null, facturas = null, pagos = null, volver = null, fecha = null }) {
  const soloDia = (x) => aFecha(aDia(x)) ?? x, dia = soloDia(fecha ?? hoy), fechados = (resultado === 'prometio' ? pagos ?? [{ para, monto }] : [{ para, monto }]).map((p) => ({ ...p, para: soloDia(p.para) }));   // se guarda el día, aunque traiga la hora
  const v = prepara(datos, hoy), falta = (campo, texto) => ({ ok: false, falta: campo, texto }), d = v.datos;
  if (!v.clientes.has(cliente)) return falta('cliente', 'Ese cliente no está en tu lista.');
  if (aDia(dia) === null || aDia(dia) > v.H) return falta('fecha', '¿Qué día hablaste con él? No puede ser después de hoy.');
  const abiertas = (v.deCliente.get(cliente) || []).filter((f) => f.abierta), ajenas = (facturas ?? []).filter((y) => !abiertas.some((f) => f.id === y)), cual = v.porId.get(ajenas[0])?.folio; if (ajenas.length) return falta('facturas', `${cual ? `La factura ${cual}` : 'Una de esas facturas'} no es de este cliente o ya no tiene saldo.`);   // su clave no se dice: puede traer el nombre del cliente
  const x = gestionDe(v, cliente), propias = facturas ?? x?.pares.map(([f]) => f.id) ?? [];
  const enFila = [...abiertas.filter((f) => propias.includes(f.id)), ...abiertas.filter((f) => !propias.includes(f.id) && !f.aclaracion)];
  const debeC = sumaC(enFila, (f) => f.saldoC), c = sumaC(fechados, (p) => cent(p.monto));
  const nuevos = {}, id = (tipo, lista) => { const base = `${tipo}-${cliente}-${hoy}-`, usado = new Set(lista.map((y) => String(y.id)).filter((y) => y.startsWith(base)).map((y) => parseInt(y.slice(base.length), 10))); let n = 1; while (usado.has(n)) n += 1; return base + n; };   // no se repite aunque se haya quitado una captura de en medio
  const abarca = () => { const l = []; let queda = c; for (const f of enFila) { if (queda <= 0) break; l.push([f, Math.min(queda, f.saldoC)]); queda -= f.saldoC; } return l; };
  const sal = { ...d };

  if (resultado === 'prometio' || resultado === 'pago') {
    if (!abiertas.length) return falta('monto', 'Este cliente no debe nada.');
    if (!fechados.every((p) => cent(p.monto) > 0)) return falta('monto', resultado === 'pago' ? '¿Cuánto pagó?' : '¿Cuánto prometió?');
    if (c > debeC) return falta('monto', `El monto supera lo que debe (${pesosExactos(debeC / 100)}).`);
  }
  if (resultado === 'prometio') {
    if (fechados.some((p) => aDia(p.para) === null)) return falta('para', '¿Para qué día?');
    if (fechados.some((p) => aDia(p.para) < v.H)) return falta('para', 'Esa fecha ya pasó. Escoge hoy o un día más adelante.');
    if (new Set(fechados.map((p) => aDia(p.para))).size < fechados.length) return falta('para', 'Los dos pagos tienen la misma fecha. Cambia una.');
    const reparto = abarca(), cubre = reparto.map(([f]) => f.id), vivas = v.promesas.filter((p) => p.estado === 'vigente' && p.facturas.some((y) => cubre.includes(y)));
    // Si con la nueva promete más de lo que debe, es que cambió la fecha: la anterior deja de contar. Si es para el mismo día, es la misma promesa.
    const dias = new Set(fechados.map((p) => aDia(p.para))), deMas = sumaC(vivas, (p) => p.pendienteC + p.detenidoC) + c > sumaC(cubre, (y) => v.porId.get(y).saldoC), dejan = vivas.filter((q) => deMas || dias.has(q.paraD));
    if (dejan.length) {
      nuevos.reemplazadas = dejan.map((q) => ({ id: q.id, fecha: hoy }));
      sal.promesas = d.promesas.map((p) => (nuevos.reemplazadas.some((q) => q.id === p.id) ? { ...p, reemplazada: hoy } : p));
    }
    const pagado_antes = sumaC(v.abonos.filter((a) => cubre.includes(a.factura) && aDia(a.fecha) === v.H), abonoC) / 100;
    // Con dos fechas, cada pago toma sus facturas de la más vieja a la más nueva, a partir de donde se quedó el anterior.
    const queda = reparto.map(([f, s]) => [f.id, s]);
    nuevos.promesas = [...fechados].sort((a, b) => aDia(a.para) - aDia(b.para)).map((p, i) => {
      const suyas = []; let faltaC = cent(p.monto);
      for (const q of queda) { const t = Math.min(q[1], faltaC); if (t > 0) { suyas.push(q[0]); q[1] -= t; faltaC -= t; } }
      return { id: `${id('promesa', d.promesas)}${i ? `-${i + 1}` : ''}`, cliente, facturas: suyas, hecha: dia, para: p.para, monto: cent(p.monto) / 100, ...(pagado_antes && !i ? { pagado_antes } : {}) };
    });
    sal.promesas = [...sal.promesas, ...nuevos.promesas];
  }
  if (resultado === 'pago') {
    nuevos.abonos = abarca().map(([f, s], i) => ({ id: `${id('abono', d.abonos)}-${i + 1}`, factura: f.id, fecha: hoy, monto: s / 100, origen: 'capturado', ...(d.corte === hoy ? { tras_corte: hoy } : {}) }));
    sal.abonos = [...d.abonos, ...nuevos.abonos];
  }
  if (resultado === 'confirmo' && !v.promesas.some((p) => p.cliente === cliente && p.estado === 'vigente' && p.pendienteC > 0)) return falta('para', 'No tiene una promesa que confirmar. Anota cuánto y para cuándo.');
  if (resultado === 'pidio_aclaracion') {
    if (!motivo?.trim()) return falta('motivo', '¿Qué reclama?');
    const cuales = propias.length ? propias : abiertas.slice(0, 1).map((f) => f.id);
    if (!cuales.length) return falta('facturas', '¿De qué factura?');
    nuevos.aclaraciones = cuales.filter((y) => !v.porId.get(y)?.aclaracion).map((y, i) => ({ id: `${id('aclaracion', d.aclaraciones)}-${i + 1}`, factura: y, cliente, abierta: dia, cerrada: null, motivo: motivo.trim(), responsable }));
    sal.aclaraciones = [...d.aclaraciones, ...nuevos.aclaraciones];
  }
  if (resultado === 'resuelta') {
    nuevos.cerradas = v.aclaraciones.filter((a) => a.cliente === cliente && a.viva && (!facturas || facturas.includes(a.factura))).map((a) => ({ id: a.id, fecha: hoy }));
    if (!nuevos.cerradas.length) return falta('facturas', 'Este cliente no tiene aclaraciones abiertas.');
    sal.aclaraciones = d.aclaraciones.map((a) => (nuevos.cerradas.some((x) => x.id === a.id) ? { ...a, cerrada: hoy } : a));
  }
  // Al resolverse una aclaración, la factura que ya venció se cobra ese mismo día.
  const cobrable = resultado === 'resuelta' && nuevos.cerradas.some((a) => { const f = v.porId.get(v.aclaraciones.find((y) => y.id === a.id).factura); return f?.abierta && f.dias >= 0 && !v.vigenteDe.has(f.id); });
  const espera = { no_contesto: 1, dice_que_pago: 1, mensaje: 2 }[resultado], regresa = volver !== null ? soloDia(volver) : (espera ? aFecha(habil(v.H, espera)) : cobrable ? v.hoy : null);
  if (regresa !== null && (aDia(regresa) === null || aDia(regresa) < v.H)) return falta('volver', 'Escoge hoy o un día más adelante.');
  nuevos.gestion = { id: id('gestion', d.gestiones), cliente, fecha: dia, medio, resultado, nota: nota || null, quien, ...(regresa ? { volver: regresa } : {}) };
  sal.gestiones = [...d.gestiones, nuevos.gestion];
  return { ok: true, datos: sal, nuevos };
}

/** Anota si a un cliente se le detiene el surtido o se le vuelve a surtir. La app no detiene nada: guarda la decisión. */
export function decideSurtido(datos, hoy, { cliente, detenido, quien = null }) {
  if (!(datos.clientes ?? []).some((c) => c.id === cliente)) return { ok: false, falta: 'cliente', texto: 'Ese cliente no está en tu lista.' };
  const nuevo = { cliente, fecha: hoy, detenido: !!detenido, quien };
  return { ok: true, datos: { ...datos, surtido: [...(datos.surtido ?? []), nuevo] }, nuevos: { surtido: [nuevo] } };
}

/** Qué se le puede reclamar a una factura, y a quién le toca verlo adentro. */
export const RECLAMOS = [
  { id: 'faltante', texto: 'Llegó menos de lo que pidió', al_cliente: 'llegó menos de lo que pediste', area: 'Almacén' }, { id: 'danado', texto: 'Llegó dañado o equivocado', al_cliente: 'llegó dañado o equivocado', area: 'Almacén' }, { id: 'precio', texto: 'El precio no es el acordado', al_cliente: 'el precio no es el acordado', area: 'Ventas' },
  { id: 'papeles', texto: 'Le falta un documento para pagar', al_cliente: 'te falta un documento para poder pagar', area: 'Facturación' }, { id: 'nota', texto: 'Espera una nota de crédito', al_cliente: 'esperas una nota de crédito', area: 'Facturación' },
];

// ================================================================ MENSAJES

/** Lo más que un cliente ha pagado en una semana, de lunes a domingo, en los últimos 12 meses. Sin pagos conocidos, null. En centavos. */
function mayorSemana(v, id) {
  const por = new Map();
  for (const a of v.abonos) { const D = aDia(a.fecha); if (D >= v.H - 365 && D <= v.H && v.porId.get(a.factura)?.cliente === id) por.set(lunesDe(D), (por.get(lunesDe(D)) || 0) + abonoC(a)); }
  const mayor = Math.max(0, ...por.values());
  return mayor || null;
}
/**
 * Qué pedirle a un cliente en la llamada, según lo que debe y lo que puede: todo para este viernes, o dos pagos con una semana de diferencia.
 * Se piden dos cuando ya no cumplió una promesa o cuando debe más de lo que ha pagado en su mejor semana del año (se le deja un 10% de margen). Entonces el primero es la mitad.
 */
export function quePedir(v, id, { primero = null } = {}) {
  const x = gestionDe(v, id);
  if (!x || x.motivo === 'aclaracion' || x.de === 'dice_que_pago') return null;
  const viernes = lunesDe(v.H) + 4, D = viernes > v.H ? viernes : viernes + 7, totalC = x.montoC, mayorC = mayorSemana(v, id);
  const paso = totalC >= 20000000 ? 100000 : totalC >= 2000000 ? 10000 : 100, mitadC = Math.min(totalC, Math.ceil(totalC / 2 / paso) * paso);   // cifras cerradas, fáciles de decir
  const rompio = x.motivo === 'promesa_rota', esMucho = mayorC !== null && totalC > mayorC * 1.1, completo = !rompio && !esMucho;
  const primeroC = primero === null ? (completo ? totalC : mitadC) : Math.min(totalC, Math.max(0, cent(primero)));
  const excede = mayorC !== null && primeroC > mayorC && primeroC < totalC;
  return {
    total: totalC / 100, fecha: aFecha(D), completo, primero: primeroC / 100, mitad: mitadC / 100, paso: paso / 100, mejor_semana: mayorC === null ? null : mayorC / 100,
    en_dos: cifra('El mismo monto en dos pagos', [{ que: mayuscula(cuando(aFecha(D), v.hoy)), fecha: aFecha(D), c: primeroC }, ...(totalC > primeroC ? [{ que: mayuscula(cuando(aFecha(D + 7), v.hoy)), fecha: aFecha(D + 7), c: totalC - primeroC }] : [])]),
    por_que: rompio ? `No cumplió su última fecha.${excede ? ` Lo más que te ha pagado en una semana son ${pesos(mayorC / 100)}: pregúntale cuánto puede cubrir cada viernes.` : ' Un primer pago más chico es más fácil de cumplir.'}`
      : esMucho ? `Lo más que te ha pagado en una semana son ${pesos(mayorC / 100)}${excede ? ', menos que este primer pago. Pregúntale cuánto puede cubrir cada viernes.' : '. En dos pagos es más fácil que cumpla.'}`
      : mayorC !== null ? `Pídele todo: ya te ha pagado ${pesos(mayorC / 100)} en una semana.` : 'Pídele todo. Si no puede, ofrécele dos pagos.',
  };
}

export const CASOS = {
  promesa_rota: 'No cumplió su promesa', promesa_en_parte: 'Cumplió una parte', promesa_de_hoy: 'Prometió pagar hoy', vence_hoy: 'Vence hoy', sin_gestion: 'Mucho tiempo vencido', confirmar_promesa: 'Confirmar una promesa',
  aclaracion: 'Está en aclaración', resuelta: 'Se resolvió su aclaración', primer_atraso: 'Primer atraso', seguimiento: 'No ha contestado', comprobante: 'Pedir el comprobante',
};

/** Las facturas y la promesa de las que habla un mensaje de ese caso, o null si hoy ese caso no aplica al cliente. */
function delCaso(v, id, caso) {
  const x = gestionDe(v, id);
  if (x && renglon(v, x, null).caso === caso) return { pares: x.pares, promesa: x.promesa ?? null, confirmar: x.confirmar, sinFecha: x.motivo === 'confirmar_promesa' && sinFechaC(v, x) > 0 };
  const fs = (v.deCliente.get(id) || []).filter((f) => f.abierta), libres = fs.filter((f) => !f.aclaracion && !v.vigenteDe.has(f.id)), enteras = (l) => (l.length ? { pares: l.map((f) => [f, f.saldoC]), promesa: null } : null);
  const promesas = v.promesasDe.get(id) || [], con = (p) => { const pares = p ? reparte(v, p) : []; return pares.length ? { pares, promesa: p } : null; };
  const rota = (e) => v.reclama(id).find((r) => r.promesa.estado === e) ?? null;
  switch (caso) {
    case 'promesa_rota': return rota('rota');
    case 'promesa_en_parte': return rota('en_parte');
    case 'promesa_de_hoy': return con(promesas.find((p) => p.estado === 'vigente' && p.paraD === v.H));
    case 'confirmar_promesa': return con(promesas.find((p) => p.estado === 'vigente' && p.paraD > v.H));
    case 'vence_hoy': return enteras(libres.filter((f) => f.dias === 0));
    case 'sin_gestion': return enteras(libres.filter((f) => f.dias > 30));
    case 'primer_atraso': return enteras(libres.filter((f) => f.dias > 0 && f.dias <= 30));
    case 'aclaracion': return enteras(fs.filter((f) => f.aclaracion));
    case 'comprobante': return v.seguimiento(id).de === 'dice_que_pago' ? enteras(libres.filter((f) => f.dias >= 0)) : null;
    default: return null;
  }
}
/** El estado de cuenta de un cliente, en texto: es lo primero que pide quien va a pagar. Lo vencido va primero. Devuelve null si no debe nada. */
export function estadoDeCuenta(v, id, { max = 12 } = {}) {
  const fs = (v.deCliente.get(id) || []).filter((f) => f.abierta), c = v.clientes.get(id), e = v.datos.empresa ?? {}, monedas = [...new Set(fs.map((f) => `${f.moneda ?? ''}|${f.cambio ?? ''}`))];
  if (!fs.length) return null;
  const linea = (f) => `Factura ${f.folio ?? 'sin folio'}, ${f.dias > 0 ? 'venció' : 'vence'} ${cuando(aFecha(f.venceD), v.hoy)}: ${enSuMoneda([f])(f.saldoC / 100)}${f.aclaracion ? ' (en aclaración)' : ''}`;
  const suma = (l) => (monedas.length > 1 ? enLista([...agrupa(l, (f) => `${f.moneda ?? ''}|${f.cambio ?? ''}`).values()].map((g) => enSuMoneda(g)(sumaC(g, (f) => f.saldoC) / 100))) : enSuMoneda(l)(sumaC(l, (f) => f.saldoC) / 100)), venc = fs.filter((f) => f.dias > 0), resto = fs.filter((f) => f.dias <= 0);
  const grupo = (titulo, l) => (l.length ? ['', titulo, ...l.slice(0, max).map(linea), ...(l.length > max ? [`Y otras ${l.length - max}, por ${suma(l.slice(max))}`] : [])] : []);
  const texto = [`Estado de cuenta de ${c.nombre}`, `${e.nombre ? `${e.nombre}, ` : ''}${fechaLarga(v.hoy)}`, ...grupo('Vencidas:', venc), ...grupo('Por vencer:', resto), '', ...(venc.length && resto.length ? [`Vencido: ${suma(venc)}`] : []), `En total: ${suma(fs)}`].join('\n');
  return { cliente: id, texto, facturas: fs.length, total: sumaC(fs, (f) => f.saldoC) / 100, vencido: sumaC(venc, (f) => f.saldoC) / 100 };
}

/** Los casos que hoy se le pueden escribir a un cliente. El primero es el de la lista de hoy. */
export function casosPosibles(v, id) {
  const x = gestionDe(v, id), hoy = x ? renglon(v, x, null).caso : null;
  return Object.keys(CASOS).filter((c) => delCaso(v, id, c)).map((caso) => ({ caso, texto: CASOS[caso], de_hoy: caso === hoy })).sort((a, b) => b.de_hoy - a.de_hoy);
}

/** Los datos con los que se llena un mensaje, ya escritos como van en el texto, y las cifras que puede llevar: se revisa que cada una haya salido de las cuentas. */
export function datosDelMensaje(v, id, caso = null, { primero = null } = {}) {
  caso ??= casosPosibles(v, id)[0]?.caso ?? null;
  const de = caso && delCaso(v, id, caso);
  if (!de) return { cliente: id, caso, aplica: false };
  const c = v.clientes.get(id), e = v.datos.empresa ?? {}, { pares, promesa: p } = de, fs = [...new Set(pares.map(([f]) => f))], folios = fs.map((f) => f.folio).filter(Boolean), todo = quePedir(v, id), pide = todo && quePedir(v, id, { primero: primero ?? todo.mitad }), dinero = enSuMoneda(fs);
  const montoC = sumaC(pares, (y) => y[1]), monto = dinero(montoC / 100), rotas = v.cumplimiento(id).rotas, viernes = lunesDe(v.H) + 4, aclara = fs.find((f) => f.aclaracion)?.aclaracion ?? null;
  const acordadas = de.confirmar?.length ? de.confirmar : [p], varias = fs.length > 1, conFolio = folios.length === fs.length && folios.length <= 4;
  const la_factura = !varias ? (folios.length ? `la factura ${folios[0]}` : 'tu factura') : conFolio ? `las facturas ${enLista(folios)}` : `${enPalabra(fs.length)} facturas`;
  const vence = !varias ? (fs[0].dias > 0 ? `venció ${cuando(aFecha(fs[0].venceD), v.hoy)}` : `vence ${cuando(aFecha(fs[0].venceD), v.hoy)}`) : fs.every((f) => f.dias > 0) ? 'y ya vencieron' : fs.every((f) => f.dias === 0) ? 'y vencen hoy' : '';
  const la_deuda = varias ? `${la_factura} suman ${monto} ${vence}`.trim() : `${la_factura}, de ${monto}, ${vence}`, [uno, dos] = pide?.en_dos.cuenta.partes ?? [];
  const campos = {
    saludo: c.contacto ? `Hola, ${dePila(c.contacto)}` : 'Hola', contacto: dePila(c.contacto), cliente: c.nombre, empresa: e.nombre ?? '', firma: e.firma ?? '',
    soy: e.nombre ? (e.firma ? `Soy ${e.firma}, de ${e.nombre}.` : `Te escribo de ${e.nombre}.`) : '', monto, folio: folios.join(', ') || null, la_factura, la_deuda, La_deuda: mayuscula(la_deuda), atraso: fs[0].dias > 0 ? `${varias ? 'La más vieja' : 'Ya'} lleva ${plural(Math.max(...fs.map((f) => f.dias)), 'día', 'días')} de atraso` : null,
    fecha_prometida: p ? cuando(aFecha(p.paraD), v.hoy) : null, monto_prometido: p ? dinero(p.montoC / 100) : null, pagado: p?.pagadoC ? dinero(p.pagadoC / 100) : null, falta: p ? dinero(sumaC(acordadas, (y) => y.pendienteC) / 100) : null, cuantas_rotas: rotas ? ordinal(rotas) : null,
    motivo: aclara ? RECLAMOS.find((y) => y.texto === aclara.motivo)?.al_cliente ?? minuscula(aclara.motivo).replace(/\.$/, '') : null, quien_lo_ve: aclara ? (!aclara.responsable ? 'Lo estamos revisando' : minuscula(aclara.responsable.trim()) === minuscula((e.firma ?? '').trim()) ? 'Lo estoy viendo yo' : `Lo está viendo ${aclara.responsable}`) : null, contesta: cuando(aFecha(habil(v.H, 2)), v.hoy),
    pagos_acordados: p ? acuerdos(v, acordadas) : null, pide_pendiente: de.sinFecha ? '¿Y qué día pagas lo que falta? ' : '',
    propuesta: !pide || cent(pide.total) !== montoC ? '¿Qué día puedes pagar y cuánto?' : primero === null ? `¿Puedes pagar los ${monto} ${cuando(pide.fecha, v.hoy)}?` : `¿Puedes pagar ${enLista(pide.en_dos.cuenta.partes.map((y) => `${dinero(y.valor)} ${cuando(y.fecha, v.hoy)}`))}?`,   // lo que se escogió en la llamada, o todo si no se ha escogido
    pide_fecha: cuando(aFecha(viernes > v.H ? viernes : viernes + 7), v.hoy), primer_pago: uno ? dinero(uno.valor) : null, resto: dos ? dinero(dos.valor) : null, fecha_resto: dos ? cuando(dos.fecha, v.hoy) : null, por_que_ese_monto: pide?.por_que ?? null,
  };
  const abiertas = v.deCliente.get(id).filter((f) => f.abierta);
  const montos = [montoC / 100, ...abiertas.flatMap((f) => [f.saldoC / 100, f.importeC / 100]), ...(p ? [p.montoC, p.pagadoC, p.pendienteC].map((y) => y / 100) : []), ...(pide ? pide.en_dos.cuenta.partes.map((y) => y.valor) : [])];
  const k = v.costumbre(id), ultima = v.ultimaGestion(id), dias = [...abiertas.map((f) => Math.abs(f.dias)), k.plazo, k.paga_a, Math.abs(k.retraso), ...(ultima === null ? [] : [v.H - ultima])];
  // Las cifras que puede llevar el texto, como las pide la revisión del armazón: montos, días, folios, la fecha de hoy y lo que ya dicen los campos.
  const cifras = [...new Set(montos)].map((x) => ({ pesos: x })).concat([...new Set(dias)].map((x) => ({ dias: x })), { fecha: v.hoy }, pide ? { numero: pide.en_dos.cuenta.partes.length } : [], abiertas.map((f) => f.folio).filter(Boolean), Object.values(campos).filter((t) => typeof t === 'string' && t).map((t) => ({ texto: t })));
  return { cliente: id, caso, aplica: true, campos, cifras };
}

/**
 * «Escribe el mensaje». `plantillas` son las de motor/plantillas.json, con las que cambie la persona en app/plantillas.json. `escritos` aquí no se usa.
 * Usa el escrito si sus datos están completos y todas sus cifras salen de la cuenta; si no, la plantilla fija.
 */
export function mensaje(v, id, { caso = null, canal = 'whatsapp', plantillas, escritos = null, primero = null } = {}) {
  if (v.clientes.get(id)?.con_abogado) return { caso: null, texto: null, vacio: { titulo: 'Lo lleva el abogado', que_hacer: 'Consúltalo con él antes de escribirle al cliente.' } };
  const d = datosDelMensaje(v, id, caso, { primero });
  if (!d.aplica) return { caso: d.caso, texto: null, vacio: { titulo: 'No hay qué escribirle', que_hacer: d.caso ? 'Ese mensaje no le toca hoy a este cliente. Escoge otro.' : 'Este cliente no tiene nada pendiente hoy.' } };
  const arma = (t) => {
    const partes = canal === 'correo' ? t?.correo : t?.whatsapp && { texto: t.whatsapp };
    if (!partes) return null;
    const lleno = Object.entries(partes).map(([k, s]) => [k, llenaPlantilla(s, d.campos)]), faltan = [...new Set(lleno.flatMap(([, x]) => x.faltan))];
    const { ok, ajenas } = revisaCifras(lleno.map(([, x]) => x.texto).join('\n'), d.cifras);
    return { ...Object.fromEntries(lleno.map(([k, x]) => [k, x.texto])), faltan, cifras_ajenas: ajenas, sirve: ok && !faltan.length };
  };
  const escrito = arma(escritos?.clientes?.[id]?.casos?.[d.caso]);
  if (escrito?.sirve) return { caso: d.caso, canal, origen: 'escrito', ...escrito };
  return { caso: d.caso, canal, origen: 'plantilla', ...arma(plantillas.casos[d.caso]) };
}

/** Los textos que salen después de una gestión: `confirma` lo que se acaba de prometer, y `detiene` o `surte` le avisa al vendedor. Salen de las plantillas fijas. */
export function aviso(v, id, cual, plantillas) {
  const c = v.clientes.get(id), e = v.datos.empresa ?? {}, k = creditoDe(v, id), vivas = (v.promesasDe.get(id) || []).filter((p) => p.estado === 'vigente' && p.pendienteC > 0), vencC = sumaC((v.deCliente.get(id) || []).filter((f) => f.abierta && f.dias > 0), (f) => f.saldoC);
  if (cual === 'confirma' && !vivas.length) return null;
  const campos = {
    saludo: c.contacto ? `Hola, ${dePila(c.contacto)}` : 'Hola', soy: e.nombre ? (e.firma ? `Soy ${e.firma}, de ${e.nombre}.` : `Te escribo de ${e.nombre}.`) : '', vendedor: dePila(c.vendedor), saludo_vendedor: c.vendedor ? `Hola, ${dePila(c.vendedor)}` : 'Hola', cliente: c.nombre,
    lo_prometido: enLista(vivas.map((p) => `${pesosExactos(p.pendienteC / 100)} ${cuando(aFecha(p.paraD), v.hoy)}`)), vencido: pesosExactos(vencC / 100), debe: pesosExactos(k.usado),
  };
  const r = llenaPlantilla(plantillas.avisos[cual], campos);
  return { texto: r.texto, faltan: r.faltan, para: cual === 'confirma' ? c.contacto : c.vendedor };
}
