// Lo que comparten todas las pantallas: lee los registros a una fecha y deja saldos, costumbre de pago y promesas ya revisadas.
// La forma de las entradas está en guia/DATOS.md.

import { aDia, aFecha, domingoDe, pesosExactos } from './textos.js';

export const VACIO = Object.freeze({
  corte: null, clientes: [], facturas: [], abonos: [], notas_credito: [], promesas: [], gestiones: [], aclaraciones: [], surtido: [],
});
export const SIN_RESPUESTA = ['no_contesto', 'mensaje'];
export const TOLERANCIA = 1;             // días después de la fecha prometida en que un pago todavía cuenta
export const POR_DIA = 12;               // gestiones que una persona alcanza a hacer en un día
export const TRAMOS = [
  { clave: 'por_vencer', texto: 'Por vencer', hasta: 0 },
  { clave: '1_a_30', texto: 'De 1 a 30 días', hasta: 30 },
  { clave: '31_a_60', texto: 'De 31 a 60 días', hasta: 60 },
  { clave: '61_a_90', texto: 'De 61 a 90 días', hasta: 90 },
  { clave: 'mas_de_90', texto: 'Más de 90 días', hasta: Infinity },
];

// ---------------------------------------------------------------- dinero y cuentas

/** Todo se suma en centavos enteros, para que las sumas den exacto. */
export const cent = (x) => Math.round((Number(x) || 0) * 100);
export const redondea = (x) => Math.floor(x + 0.5);
export const sumaC = (v, de = (x) => x) => v.reduce((s, x) => s + de(x), 0);

/**
 * Una cifra con la cuenta que la explica. `sumandos` trae {que, c, ...}: c son centavos, con signo.
 * La suma de cuenta.partes siempre da valor.
 */
export function cifra(texto, sumandos) {
  return {
    valor: sumaC(sumandos, (s) => s.c) / 100, unidad: 'pesos',
    cuenta: { como: 'suma', texto, partes: sumandos.map(({ c, ...resto }) => ({ ...resto, valor: c / 100 })) },
  };
}

/** Junta por cliente varias facturas y las ordena de mayor a menor. */
export function porCliente(v, facturas, de = (f) => f.saldoC) {
  const m = new Map();
  for (const f of facturas) {
    const c = de(f);
    if (!c) continue;
    const x = m.get(f.cliente) || { que: v.nombre(f.cliente), cliente: f.cliente, c: 0, facturas: [] };
    x.c += c; x.facturas.push(f.id); m.set(f.cliente, x);
  }
  return [...m.values()].sort((a, b) => b.c - a.c || compara(a.cliente, b.cliente));                    // el empate se resuelve por su clave, no por su nombre: sin permiso de ver nombres sale el mismo orden
}
export const compara = (a, b) => String(a).localeCompare(String(b), 'es', { numeric: true });
/** Cómo se dice cada cosa en los avisos de un archivo: tal como viene. El paquete para armar la app con una IA usa otra manera cuando no hay permiso de ver nombres. */
export const A_LA_VISTA = { nombres: true, conoce: () => {}, celda: (x) => String(x).trim(), folio: (x) => x, moneda: (m) => m, columna: (titulo) => titulo };
/** Un sumando por factura: la más vieja primero. */
export const porFactura = (facturas, de = (f) => f.saldoC) => facturas.map((f) => ({
  que: f.folio ? `Factura ${f.folio}` : 'Factura sin folio', factura: f.id, folio: f.folio, vence: aFecha(f.venceD), dias: f.dias, c: de(f),
}));

// ---------------------------------------------------------------- saldos

/**
 * El archivo manda en el saldo. Un abono se resta solo si es posterior al corte del archivo.
 * `tras_corte` marca el que se capturó el mismo día del corte, pero después de cargar el archivo; `incluido`, el que un archivo posterior ya trae.
 */
export const seResta = (abono, corte) => abono.origen !== 'archivo' && !abono.incluido
  && (corte === null || corte === undefined || aDia(abono.fecha) > aDia(corte) || (!!abono.tras_corte && abono.tras_corte === corte));

/** Si un pago es posterior a la carga anterior y todavía no salía en ninguna hoja «Qué cambió». */
export const pagoNuevo = (abono, corte0) => corte0 === null || corte0 === undefined || aDia(abono.fecha) > aDia(corte0) || abono.tras_corte === corte0;

/** Lo que de verdad entró con un abono: si el archivo dijo que no llegó completo, se descuenta. */
export const abonoC = (a) => Math.max(0, cent(a.monto) - cent(a.no_reflejado));

export const tramoDe = (dias) => TRAMOS.find((t) => dias <= t.hasta).clave;

// ---------------------------------------------------------------- lectura a una fecha

/**
 * Lee los registros tal como están en la fecha `hoy`. Lo que trae fecha posterior no se ve.
 * Todas las funciones de pantalla reciben lo que devuelve esta.
 */
export function prepara(datos, hoy) {
  const d = { ...VACIO, ...datos }, H = aDia(hoy);
  if (H === null) throw new Error(`La fecha de hoy no se entiende: ${hoy}`);
  const problemas = [];
  const clientes = new Map(d.clientes.map((c) => [c.id, c]));
  const yaPaso = (fecha) => { const x = aDia(fecha); return x !== null && x <= H; };

  // Lo que bajó en el archivo se toma como pago, salvo que la persona diga que fue una nota de crédito: esa baja la deuda y no cuenta como cobro ni cumple una promesa.
  const abonos = d.abonos.filter((a) => yaPaso(a.fecha) && !a.fue_nota);
  const notas = [...d.notas_credito, ...d.abonos.filter((a) => a.fue_nota)].filter((n) => yaPaso(n.fecha));
  const abonosDe = agrupa(abonos, (a) => a.factura), notasDe = agrupa(notas, (n) => n.factura);
  const aclaraciones = d.aclaraciones.filter((a) => yaPaso(a.abierta)).map((a) => ({ ...a, viva: !yaPaso(a.cerrada) }));
  const aclaraDe = new Map(aclaraciones.filter((a) => a.viva).map((a) => [a.factura, a]));

  const facturas = [];
  for (const f of d.facturas) {
    let fechaD = aDia(f.fecha), venceD = aDia(f.vence);
    if (fechaD !== null && fechaD > H) continue;
    if (!clientes.has(f.cliente)) clientes.set(f.cliente, { id: f.cliente, nombre: String(f.cliente) });
    const plazo = clientes.get(f.cliente).plazo;
    if (venceD === null) {
      venceD = fechaD !== null ? fechaD + (plazo || 0) : aDia(d.corte) ?? H;
      problemas.push({ factura: f.id, que: fechaD === null ? 'No trae fecha de factura ni de vencimiento. Se tomó como vencida el día del corte.' : `No trae vencimiento. Se usó ${plazo ? `el plazo de ${plazo} días` : 'la misma fecha de la factura'}.` });
    }
    const corte = f.corte === undefined ? d.corte : f.corte;
    const alCorteC = cent(f.saldo ?? f.importe);
    if (alCorteC < 0) problemas.push({ factura: f.id, que: 'Tiene saldo a favor del cliente. No se cuenta como cobro.' });
    const suyos = abonosDe.get(f.id) || [];
    const despuesC = sumaC(suyos.filter((a) => seResta(a, corte)), abonoC);
    const cuenta = f.estado !== 'pagada' && f.estado !== 'cancelada' && f.estado !== 'por_revisar';
    const saldoC = cuenta && !(despuesC > 0 && alCorteC - despuesC < 100) ? Math.max(0, alCorteC - despuesC) : 0;   // si al pago le faltaron centavos, la factura quedó pagada
    if (cuenta && despuesC > Math.max(0, alCorteC)) problemas.push({ factura: f.id, que: `Se capturaron ${pesosExactos((despuesC - Math.max(0, alCorteC)) / 100)} en abonos por encima del saldo.` });
    let pagadaD = aDia(f.pagada), estado = f.estado || 'abierta';
    if (cuenta && saldoC === 0) {
      estado = 'pagada';
      pagadaD ??= suyos.length ? Math.max(...suyos.map((a) => aDia(a.fecha))) : null;
    }
    const dias = H - venceD, abierta = saldoC > 0;
    const aclaracion = abierta ? aclaraDe.get(f.id) || null : null;
    facturas.push({
      id: f.id, folio: f.folio ?? null, cliente: f.cliente, fechaD, venceD, importeC: cent(f.importe ?? f.saldo), alCorteC: cuenta ? Math.max(0, alCorteC) : 0,
      saldoC, dias, tramo: tramoDe(dias), pagadaD: estado === 'pagada' ? pagadaD : null, porRevisarC: estado === 'por_revisar' ? cent(f.saldo) : 0,
      ...(f.moneda && f.moneda !== 'MXN' && f.cambio > 0 ? { moneda: f.moneda, cambio: f.cambio } : {}), estado: aclaracion ? 'en_aclaracion' : estado, abierta, aclaracion, abonos: suyos, notas: notasDe.get(f.id) || [],
    });
  }
  facturas.sort((a, b) => a.venceD - b.venceD || compara(a.id, b.id));

  const v = {
    datos: d, hoy: aFecha(H), H, corte: d.corte, domingo: domingoDe(H), clientes, facturas, abonos, notas, aclaraciones, problemas,
    porId: new Map(facturas.map((f) => [f.id, f])), abiertas: facturas.filter((f) => f.abierta),
    deCliente: agrupa(facturas, (f) => f.cliente),
    gestionesDe: agrupa(d.gestiones.filter((g) => yaPaso(g.fecha)), (g) => g.cliente),
    nombre: (id) => clientes.get(id)?.nombre ?? String(id),
  };
  for (const g of v.gestionesDe.values()) g.reverse().sort((a, b) => aDia(b.fecha) - aDia(a.fecha));   // la más nueva primero, también en el mismo día
  v.ultimaGestion = (id) => { const g = v.gestionesDe.get(id); return g ? aDia(g[0].fecha) : null; };
  // Marcar sin que conteste o mandar un mensaje no es haber hablado con él: no cuenta como contacto y el cliente regresa el día en que se quedó de buscarlo.
  v.ultimoContacto = (id) => { const g = (v.gestionesDe.get(id) || []).find((x) => !SIN_RESPUESTA.includes(x.resultado)); return g ? aDia(g.fecha) : null; };
  v.seguimiento = (id) => {
    const l = v.gestionesDe.get(id) || [], sinRespuesta = l.findIndex((x) => !SIN_RESPUESTA.includes(x.resultado));
    return { volverD: aDia(l[0]?.volver), de: l[0]?.resultado ?? null, intentos: (sinRespuesta < 0 ? l : l.slice(0, sinRespuesta)).filter((x) => x.resultado === 'no_contesto').length };
  };
  v.surtido = new Map(d.surtido.filter((x) => yaPaso(x.fecha)).map((x) => [x.cliente, x]));
  v.costumbre = costumbres(v);
  v.promesas = revisaPromesas(v);
  v.promesasDe = agrupa(v.promesas, (p) => p.cliente);
  v.vigenteDe = new Map();
  for (const p of v.promesas) if (p.estado === 'vigente') for (const id of p.facturas) if (!v.vigenteDe.has(id)) v.vigenteDe.set(id, p);
  v.cumplimiento = (id) => cumplimiento(v, id);
  const reclamos = new Map();
  v.reclama = (id) => reclamos.get(id) || reclamos.set(id, rotasPendientes(v, id)).get(id);
  return v;
}

export function agrupa(lista, clave) {
  const m = new Map();
  for (const x of lista) { const k = clave(x), g = m.get(k); if (g) g.push(x); else m.set(k, [x]); }
  return m;
}

// ---------------------------------------------------------------- la costumbre de cada cliente

/**
 * A cuántos días paga de verdad: promedio de los días entre la factura y su pago, pesado por monto, en las pagadas de los últimos 12 meses.
 * Con menos de tres, su plazo más el retraso promedio de toda la cartera.
 */
function costumbres(v) {
  const de = new Map(); let atraso = 0, peso = 0;
  for (const f of v.facturas) {
    if (f.pagadaD === null || f.pagadaD < v.H - 365 || f.importeC <= 0) continue;
    (de.get(f.cliente) || de.set(f.cliente, []).get(f.cliente)).push(f);
    atraso += (f.pagadaD - f.venceD) * f.importeC; peso += f.importeC;
  }
  const general = peso ? atraso / peso : 0, hechas = new Map();
  const mide = (id) => {
    const suyas = (de.get(id) || []).sort((a, b) => a.pagadaD - b.pagadaD), pactado = v.clientes.get(id)?.plazo ?? null;
    const pesoC = sumaC(suyas, (f) => f.importeC), prom = (dias) => sumaC(suyas, (f) => dias(f) * f.importeC) / pesoC;
    if (suyas.length >= 3) {
      const conFecha = suyas.every((f) => f.fechaD !== null);
      const plazo = conFecha ? redondea(prom((f) => f.venceD - f.fechaD)) : pactado ?? 0;
      const paga_a = conFecha ? redondea(prom((f) => f.pagadaD - f.fechaD)) : plazo + redondea(prom((f) => f.pagadaD - f.venceD));
      return { paga_a, plazo, retraso: paga_a - plazo, origen: 'propia', pagadas: suyas.length, suyas, general };
    }
    const abiertas = (v.deCliente.get(id) || []).filter((f) => f.fechaD !== null);
    const plazo = pactado ?? (abiertas.length ? redondea(sumaC(abiertas, (f) => f.venceD - f.fechaD) / abiertas.length) : 0);
    const paga_a = redondea(plazo + general);
    return { paga_a, plazo, retraso: paga_a - plazo, origen: peso ? 'cartera' : 'sin_historia', pagadas: suyas.length, suyas, general };
  };
  return (id) => hechas.get(id) || hechas.set(id, mide(id)).get(id);
}

// ---------------------------------------------------------------- promesas

/**
 * Revisa cada promesa contra lo que se pagó de las facturas que cubre, desde el día en que se hizo hasta un día después de la fecha.
 * Un pago cuenta para una sola promesa: primero la que vence antes y, si vencen el mismo día, la que se hizo después. Lo prometido de una factura en aclaración queda detenido.
 */
function revisaPromesas(v) {
  const bolsa = new Map(v.facturas.map((f) => [f.id, f.abonos.map((a) => ({
    dia: aDia(a.fecha), desde: a.desde ? aDia(a.desde) + 1 : aDia(a.fecha), c: abonoC(a), queda: abonoC(a),
  }))]));
  const lista = v.datos.promesas.filter((p) => aDia(p.hecha) !== null && aDia(p.hecha) <= v.H && aDia(p.para) !== null)
    .map((p) => ({ ...p, hechaD: aDia(p.hecha), paraD: aDia(p.para), montoC: cent(p.monto), facturas: p.facturas?.length ? p.facturas : (v.deCliente.get(p.cliente) || []).map((f) => f.id) }));
  lista.sort((a, b) => a.paraD - b.paraD || a.hechaD - b.hechaD || compara(a.id, b.id));

  for (const p of [...lista].sort((a, b) => a.paraD - b.paraD || b.hechaD - a.hechaD)) {
    const suyas = p.facturas.map((id) => v.porId.get(id)).filter(Boolean), limite = p.paraD + TOLERANCIA, tomados = [];
    let pagadoC = 0, despuesC = 0, tardeC = 0, ultimo = null, antesC = cent(p.pagado_antes);   // lo que ya había pagado ese mismo día, antes de prometer
    if (!p.reemplazada) for (const f of suyas) for (const a of bolsa.get(f.id)) {
      if (a.dia < p.hechaD) continue;
      const previo = a.dia === p.hechaD ? Math.min(antesC, a.c) : 0;
      antesC -= previo; despuesC += a.c - previo;
      if (a.desde > limite) { tardeC += a.c; continue; }
      const c = Math.min(a.queda - previo, p.montoC - pagadoC);
      if (c > 0) { a.queda -= c; pagadoC += c; tomados.push([a, c]); ultimo = Math.max(ultimo ?? a.dia, a.dia); }
    }
    // Lo que se podía cobrar: si una nota de crédito o una cancelación bajó la deuda, la promesa baja con ella.
    const saldoC = sumaC(suyas, (f) => f.saldoC), revisar = suyas.some((f) => f.estado === 'por_revisar');
    const notasC = sumaC(suyas, (f) => sumaC(f.notas.filter((n) => aDia(n.fecha) > limite), (n) => cent(n.monto)));
    // «Te deposito $47,000 ahorita y el resto el viernes»: si abonó antes de la fecha y lo que quedó a deber es lo prometido, peso más o menos, ese abono no era de la promesa.
    if (pagadoC > 0 && pagadoC < p.montoC && ultimo < p.paraD && Math.abs(saldoC + tardeC + notasC - p.montoC) <= 100) { tomados.forEach(([a, c]) => { a.queda += c; }); pagadoC = 0; ultimo = null; }
    const topeC = revisar ? p.montoC : Math.min(p.montoC, saldoC + despuesC + notasC);
    // Si otra promesa por la misma factura ya se quedó con el pago, a esta no le falta más de lo que se debía al vencer el plazo.
    const debiaC = revisar ? topeC : saldoC + tardeC + notasC, faltaC = Math.max(0, Math.min(topeC - pagadoC, debiaC));
    p.estado = p.reemplazada ? 'reemplazada'
      : topeC === 0 ? 'sin_efecto'
      : faltaC === 0 ? 'cumplida'
      : revisar ? 'por_revisar'
      : v.H <= p.paraD ? 'vigente'
      : pagadoC > 0 ? 'en_parte' : 'rota';
    p.pagadoC = pagadoC; p.faltaC = p.reemplazada ? 0 : faltaC; p.pagoD = ultimo;
    const cobrableC = sumaC(suyas.filter((f) => !f.aclaracion), (f) => f.saldoC);
    p.pendienteC = p.reemplazada ? 0 : Math.min(faltaC, cobrableC); p.detenidoC = p.reemplazada ? 0 : Math.min(faltaC, saldoC) - p.pendienteC;
    p.yaPaso = p.paraD < v.H;
  }
  return lista;
}
export const ROTAS = ['rota', 'en_parte'];

/** Qué tanto cumple: solo cuentan las promesas cuya fecha ya pasó. */
function cumplimiento(v, id) {
  const ya = (v.promesasDe.get(id) || []).filter((p) => p.yaPaso && ['cumplida', ...ROTAS].includes(p.estado));
  const cumplidas = ya.filter((p) => p.estado === 'cumplida').length, en_parte = ya.filter((p) => p.estado === 'en_parte').length;
  return {
    cumplidas, de: ya.length, rotas: ya.length - cumplidas, en_parte,
    texto: ya.length ? `cumplió ${cumplidas} de ${ya.length}` : 'todavía no hay promesas que revisar',
    frase: !ya.length ? 'Es su primera promesa.' : ya.length === 1 ? `${cumplidas ? 'Cumplió' : en_parte ? 'Cumplió en parte' : 'No cumplió'} la única promesa que ha hecho.` : cumplidas ? `Cumplió ${cumplidas} de ${ya.length} promesas.` : `No ha cumplido ${en_parte ? 'por completo ' : ''}ninguna de sus ${ya.length} promesas.`,
    como: ya.map((p) => p.estado),
  };
}

// ---------------------------------------------------------------- repartir y juntar

/** Reparte lo que falta de una promesa entre sus facturas sin aclaración, de la más vieja a la más nueva. Devuelve pares [factura, centavos]. */
export function reparte(v, promesa, faltaC = promesa.pendienteC, ocupadas = new Map()) {
  const out = [];
  for (const f of promesa.facturas.map((id) => v.porId.get(id)).filter((f) => f?.abierta && !f.aclaracion).sort((a, b) => a.venceD - b.venceD)) {
    const c = Math.min(faltaC, f.saldoC - (ocupadas.get(f.id) || 0));
    if (c > 0) { out.push([f, c]); faltaC -= c; ocupadas.set(f.id, (ocupadas.get(f.id) || 0) + c); }
  }
  return out;
}

/**
 * Las promesas de un cliente que no se cumplieron y todavía se reclaman, con lo que falta de cada una: [{ promesa, pares }], la más nueva primero.
 * De cada factura manda el último acuerdo. Si fue en dos pagos, cada pago se reclama solo: que siga vigente el segundo no tapa que faltó el primero.
 */
function rotasPendientes(v, id) {
  const suyas = v.promesasDe.get(id) || [], ocupadas = new Map(), nueva = new Map(), vista = new Map(), sale = [];
  for (const q of suyas) if (q.estado === 'vigente') { reparte(v, q, q.pendienteC, ocupadas); for (const x of q.facturas) nueva.set(x, Math.max(nueva.get(x) ?? -Infinity, q.hechaD)); }
  for (const p of suyas.filter((x) => ROTAS.includes(x.estado) && x.yaPaso && x.pendienteC > 0).sort((a, b) => b.hechaD - a.hechaD || b.paraD - a.paraD)) {
    const facturas = p.facturas.filter((x) => { const f = v.porId.get(x); return f?.abierta && !f.aclaracion && !(nueva.get(x) > p.hechaD) && (vista.get(x) ?? p.hechaD) === p.hechaD; });
    const pares = reparte(v, { ...p, facturas }, p.pendienteC, ocupadas);
    if (pares.length) { facturas.forEach((x) => vista.set(x, p.hechaD)); sale.push({ promesa: p, pares }); }
  }
  return sale;
}

/** Junta por cliente una lista de pares [factura, centavos], de mayor a menor. */
export function juntaPares(v, pares) {
  const m = new Map();
  for (const [f, c] of pares) { const x = m.get(f.cliente) || { que: v.nombre(f.cliente), cliente: f.cliente, facturas: [], c: 0 }; x.c += c; if (!x.facturas.includes(f.id)) x.facturas.push(f.id); m.set(f.cliente, x); }
  return [...m.values()].sort((a, b) => b.c - a.c || compara(a.cliente, b.cliente));
}
