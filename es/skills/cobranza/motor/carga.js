// Lee los archivos que exporta un sistema y los deja como los pide el motor. No usa la red ni guarda nada.
//
//   const t = await abreTabla(bytes);                        (de tabla.js) CSV, Excel o texto, en renglones y celdas
//   const r = leeArchivo('saldos', t, { hoy });              r.mapa dice qué columna tomó para cada dato y r.sin_usar cuáles dejó: enséñaselo a la persona
//   const c = concilia(datos, r.renglones, { corte, hoy });  (de logica.js) carga los saldos. r.corte es la fecha que dice el archivo
//   meteClientes(datos, filas), metePagadas(…), metePagos(…), meteVentas(…)   agregan lo demás
//
// Nunca adivina en silencio: lo que no entiende sale en `avisos` o en `saltados`, con su renglón.
import { sinAcentos } from './comun.js';
import { detectaDecimal, detectaOrdenDeFecha, leeFecha, leeMonto } from './formato.js';
import { A_LA_VISTA, cent, seResta, sumaC } from './base.js';
import { aDia, aFecha, enLista, pesosExactos, plural } from './textos.js';
import { buscaCliente, cierraRevision, diceParecidos, normaFolio, normaNombre } from './conciliacion.js';
import { aTexto, parteCSV } from './tabla.js';
import { juzgaTotales } from './totales.js';
export { aTexto, parteCSV };

// ---------------------------------------------------------------- los nombres de las columnas

/**
 * Los datos de cada archivo y los nombres con los que suelen venir, sin acentos, sin «de» y con las abreviaturas completas: «F. Vencto.» es «fecha vencimiento».
 * Gana el primero que coincida completo; después, el que empiece igual. Una columna de fechas solo se toma si trae fechas, y una de montos, si trae montos.
 */
export const TABLAS = {
  saldos: {
    pide: ['cliente', 'saldo'],
    columnas: {
      numero: ['numero cliente', 'clave cliente', 'codigo cliente', 'cliente numero', 'cliente clave', 'id cliente', 'cuenta cliente', 'cuenta deudor', 'numero deudor', 'clave'],
      cliente: ['cliente', 'nombre cliente', 'cliente nombre', 'razon social', 'nombre razon social', 'nombre', 'nombre 1', 'deudor', 'customer', 'partner', 'empresa'],
      serie: ['serie'], folio: ['folio', 'factura', 'numero factura', 'factura numero', 'serie folio', 'folio fiscal interno', 'documento', 'numero documento', 'documento numero', 'comprobante', 'referencia factura', 'invoice', 'number', 'numero', 'remision', 'referencia'],
      fecha: ['fecha factura', 'fecha emision', 'fecha documento', 'emision', 'emitida', 'fecha expedicion', 'fecha', 'invoice date', 'fecha contabilizacion', 'facturada'],
      vence: ['fecha vencimiento', 'vencimiento', 'fecha vence', 'vence', 'vencia', 'due date', 'vencimiento neto', 'fecha limite', 'fecha pago'],
      dias_vencido: ['dias vencidos', 'dias vencido', 'dias vencimiento', 'dias atraso', 'atraso', 'dias mora', 'dias transcurridos vencimiento', 'demora', 'dias'], por_vencer: ['dias por vencer', 'dias x vencer', 'dias vencer'], plazo: ['plazo', 'dias credito', 'credito dias', 'condiciones', 'condicion pago', 'condiciones pago'],
      importe: ['importe original', 'importe factura', 'monto original', 'monto factura', 'total factura', 'importe', 'total', 'cargo', 'cargos', 'monto', 'valor'],
      saldo: ['saldo', 'saldo actual', 'saldo pendiente', 'saldo factura', 'saldo insoluto', 'saldo documento', 'por cobrar', 'pendiente', 'pendiente pago', 'por pagar', 'adeudo', 'debe', 'resta', 'amount due', 'residual', 'importe pendiente', 'importe adeudado'],
      moneda: ['moneda', 'divisa', 'currency'], tipo_cambio: ['tipo cambio', 't c', 'tc', 'paridad'], vendedor: ['vendedor', 'agente', 'ejecutivo', 'asesor'], sucursal: ['sucursal', 'bodega', 'zona', 'plaza'],
    },
  },
  clientes: {
    pide: ['cliente'],
    columnas: {
      numero: ['numero cliente', 'clave cliente', 'codigo cliente', 'id cliente', 'numero', 'clave', 'codigo', 'id', 'cuenta', 'cuenta deudor', 'numero deudor', 'deudor'], cliente: ['cliente', 'nombre cliente', 'razon social', 'nombre razon social', 'nombre o razon social', 'nombre', 'nombre 1', 'customer', 'empresa', 'nombre comercial'],
      plazo: ['plazo', 'dias credito', 'plazo dias', 'credito dias', 'condiciones pago', 'condiciones', 'condicion pago', 'plazo pago', 'payment terms'], limite: ['limite credito', 'limite', 'linea credito', 'credito autorizado', 'monto credito', 'credit limit', 'tope'],
      contacto: ['contacto pagos', 'contacto', 'persona pagos', 'atencion', 'responsable pagos', 'encargado pagos', 'encargado', 'quien paga', 'nombre contacto', 'contacto cobranza'], puesto: ['puesto', 'cargo', 'departamento', 'area'],
      telefono: ['telefono', 'celular', 'whatsapp', 'telefono contacto', 'telefono 1', 'movil', 'phone'], correo: ['correo', 'correo electronico', 'email', 'e mail', 'mail', 'correo pagos'],
      vendedor: ['vendedor', 'agente', 'ejecutivo', 'asesor', 'representante', 'lo atiende', 'atiende', 'salesperson'], sucursal: ['sucursal', 'bodega', 'zona', 'plaza', 'region', 'ruta', 'almacen'], ciudad: ['ciudad', 'poblacion', 'municipio', 'localidad'],
      con_abogado: ['con abogado', 'abogado', 'juridico'], lo_ve: ['lo ve', 'quien lo ve', 'lo lleva', 'quien lo lleva', 'no buscar'],
    },
  },
  pagadas: {
    pide: ['cliente', 'pagada', 'importe'],
    columnas: {
      numero: ['numero cliente', 'clave cliente', 'codigo cliente', 'id cliente', 'cuenta cliente', 'cuenta deudor', 'numero deudor', 'clave'], cliente: ['cliente', 'nombre cliente', 'razon social', 'nombre razon social', 'nombre', 'nombre 1', 'customer', 'partner', 'empresa'],
      serie: ['serie'], folio: ['folio', 'factura', 'numero factura', 'serie folio', 'documento', 'numero documento', 'comprobante', 'invoice', 'factura pagada', 'documento pagado', 'numero', 'referencia'],
      fecha: ['fecha factura', 'fecha emision', 'emision', 'emitida', 'fecha documento', 'facturada', 'invoice date', 'fecha'], vence: ['fecha vencimiento', 'vencimiento', 'fecha vence', 'vence', 'vencia', 'due date'],
      pagada: ['fecha pago', 'fecha cobro', 'fecha cobrada', 'fecha deposito', 'fecha abono', 'fecha aplicacion', 'pagada', 'pagado', 'cobrada', 'cobrado', 'pago', 'cobro', 'deposito', 'payment date', 'compensacion', 'fecha compensacion', 'fecha'],
      importe: ['importe pagado', 'importe cobrado', 'monto pagado', 'monto cobrado', 'importe pago', 'monto pago', 'cobrado', 'pagado', 'abono', 'pago', 'cobro', 'importe', 'monto', 'total', 'amount'], moneda: ['moneda', 'divisa', 'currency'], tipo_cambio: ['tipo cambio', 't c', 'tc', 'paridad'],
    },
  },
};
/** Cobranza dice cuánto va a entrar. Lo que paga la empresa lo lleva la tesorería: quien ya lo había cargado lo conserva en sus datos. */
export const YA_NO_SE_USA = 'Cobranza ya no usa los pagos de tu empresa: si el dinero alcanza lo ve quien lleva la tesorería, y desde la pestaña Pronóstico le mandas lo que va a entrar. Si ya los habías cargado, siguen guardados en tus datos.';
const FECHAS = ['fecha', 'vence', 'pagada'], MONTOS = ['importe', 'saldo', 'monto', 'limite', 'tipo_cambio'], ENTEROS = ['plazo', 'dias_vencido', 'por_vencer'];
const COMPLETA = { f: 'fecha', fec: 'fecha', fch: 'fecha', fe: 'fecha', docto: 'documento', doc: 'documento', dcto: 'documento', docum: 'documento', vencto: 'vencimiento', vto: 'vencimiento', venc: 'vencimiento', vcto: 'vencimiento', emis: 'emision', cte: 'cliente', clte: 'cliente', cli: 'cliente', client: 'cliente', cve: 'clave', cod: 'codigo', num: 'numero', nro: 'numero', no: 'numero', n: 'numero', mon: 'moneda', imp: 'importe', lim: 'limite', cred: 'credito', tel: 'telefono', tels: 'telefono', telefonos: 'telefono', cta: 'cuenta', tpo: 'tipo', vta: 'venta', vtas: 'ventas', cond: 'condicion', compens: 'compensacion', acreed: 'acreedor', suc: 'sucursal', bod: 'bodega', agte: 'agente', vend: 'vendedor', sdo: 'saldo', fact: 'factura', fac: 'factura', depto: 'departamento', pob: 'poblacion', atn: 'atencion', orig: 'original', pend: 'pendiente', transc: 'transcurridos', facturas: 'factura', clientes: 'cliente' };
const llano = (x) => sinAcentos(String(x ?? '')).replace(/[^a-z0-9]+/g, ' ').trim(), vacia = (x) => String(x ?? '').trim() === '';
const titulo = (x) => llano(x).replace(/\bm (?:x )?n\b/g, 'mn').split(' ').filter((p) => p && !/^(de|del|la|el|los|las|a|al|en|su|mn|mxn)$/.test(p)).map((p) => COMPLETA[p] ?? p).join(' ');
/** Las columnas de saldo por antigüedad: «Por vencer», «1 a 30», «31-60», «Más de 90». */
const esTramo = (x) => /^(saldo )?(por vencer|x vencer|no vencido|sin vencer|corriente|al corriente|vigente|(de )?\d+ (a |y )?\d+( dias)?|(de |mas de |mayor a |mayor de |arriba de )\d+( dias)?|\d+ (dias )?(o mas|en adelante))$/.test(llano(x));
const esMontoSuelto = (x) => /^\(?-?\$?\s?[\d,]+(\.\d+)?\)?-?$/.test(String(x).trim()), esFecha = (x) => leeFecha(x).ok && (!/^\d+([.,]\d+)?$/.test(String(x).trim()) || /^[34567]\d{4}$/.test(String(x).trim()));
const OTRA = /\b(usd|us ?\$|dlls?|dls|dol|d[oó]lar(?:es)?)\b|us\$/i, claveMoneda = (x) => { const m = llano(x); return !m || /^(mxn|mn|m n|mxp|pesos?( mexicanos?)?|nacional|moneda nacional)$/.test(m) ? 'MXN' : /^(usd|us|usa|dlls?|dls|dol|dolar(es)?( americanos?)?)$/.test(m) ? 'USD' : /^(eur|euros?)$/.test(m) ? 'EUR' : m.toUpperCase(); };

/** Qué columna es cada dato. `cuerpo` son los renglones de abajo: con ellos se comprueba que una columna de fechas traiga fechas. */
function reconoce(celdas, columnas, cuerpo = null) {
  const nombres = celdas.map(titulo), mapa = {}, tomadas = new Set();
  const calza = (campo, j) => {
    if (!cuerpo || !(FECHAS.includes(campo) || MONTOS.includes(campo) || ENTEROS.includes(campo))) return true; const l = cuerpo.map((f) => f[j]).filter((x) => !vacia(x)).slice(0, 60); if (!l.length) return true;
    return l.filter((x) => (FECHAS.includes(campo) ? esFecha(x) : ENTEROS.includes(campo) ? /\d|contado/i.test(x) && !esFecha(x) : /^[-–]$/.test(x) || leeMonto(x.replace(OTRA, '').replace(/^(.*\d)-$/, '-$1')).ok)).length >= l.length * 0.4;
  };
  const toma = (campo, va) => { if (mapa[campo] !== undefined) return; const i = nombres.findIndex((x, j) => x && !tomadas.has(j) && !esTramo(celdas[j]) && va(x) && calza(campo, j)); if (i >= 0) { mapa[campo] = i; tomadas.add(i); } };
  for (const [campo, l] of Object.entries(columnas)) for (const n of l) toma(campo, (x) => x === n);
  for (const [campo, l] of Object.entries(columnas)) for (const n of l) if (n.length > 4) toma(campo, (x) => x.startsWith(`${n} `));
  return mapa;
}

// ---------------------------------------------------------------- leer un archivo

/** «Saldos al 19-may-27» → la fecha a la que está cortado el reporte, si la dice en sus títulos. */
function buscaCorte(filas, hoy) {
  const una = /(\d{4}-\d{2}-\d{2}|\d{1,2}(?:[-/.]| (?:de )?)(?:[a-záéíóú]{3,10}\.?|\d{1,2})(?:[-/.,]| (?:del? )?)\s?\d{2,4})/i, sale = [];
  for (const f of filas) {
    const t = f.filter((x) => !vacia(x)).join(' '); if (/impres|impresi|generad|elabor|emitid|hora/i.test(t) && !/corte|saldos? al/i.test(t)) continue;
    const m = new RegExp(`\\b(al|corte|cierre|hasta|clave)\\b\\D{0,25}?${una.source}`, 'i').exec(t), d = m && leeFecha(m[2], { orden: 'dma' }); if (d?.ok && (!hoy || d.valor <= hoy)) sale.push(d.valor);
  }
  return sale[0] ?? null;
}
/** «cuentas_por_cobrar_2026-12-08.xlsx», «CARTERA 30NOV26.xlsx», «saldos_23122026.csv» → la fecha que trae el nombre del archivo, si trae una sola. */
export function corteDelNombre(nombre, hoy) {
  const t = String(nombre ?? '').replace(/\.[a-z]+$/i, ''), l = [...t.matchAll(/(?<!\d)(?:(20\d{2})[-_. ]?(\d{2})[-_. ]?(\d{2})|(\d{2})[-_. ]?(\d{2})[-_. ]?(20\d{2})|(\d{1,2})[-_. ]?([a-z]{3,10})[-_. ]?(\d{4}|\d{2}))(?!\d)/gi)].map((m) => leeFecha(m[1] ? `${m[1]}-${m[2]}-${m[3]}` : m[4] ? `${m[4]}/${m[5]}/${m[6]}` : `${m[7]}/${m[8]}/${m[9]}`, { orden: 'dma' })).filter((d) => d.ok && (!hoy || d.valor <= hoy)).map((d) => d.valor), son = [...new Set(l)];
  return son.length === 1 ? son[0] : null;
}
/** «Tipo de cambio Dólar Americano: 18.0500», «T/C USD 17.6516»: si el reporte dice a cuánto tomó el dólar, no hace falta preguntarlo. */
function buscaCambio(filas) { for (const f of filas) { const m = /(?:tipo de cambio|\bt\.? ?\/ ?c\b|\btc\b)[^\d]{0,40}(\d{1,2}\.\d{2,6})\b/i.exec(f.filter((x) => !vacia(x)).join(' ')); if (m && Number(m[1]) > 5) return Number(m[1]); } return null; }
/** La columna ya viene en pesos aunque la factura sea en dólares: «Importe en ML», «Saldo M.N.» */
const enPesos = (x) => /\b(ml|mn|m n|mxn|moneda (local|nacional)|(en )?pesos)$/.test(llano(x));
/** Un letrero en llano, y «T O T A L» sin sus espacios. */
const letrero = (x) => llano(x).replace(/^([a-z] ){3,}[a-z](?![a-z])/, (l) => l.replaceAll(' ', '')), diceTotal = (x) => TOTAL.test(letrero(x));
const PIE = /^(pagina|hoja)( \d+)?( de \d+)?$|^(impreso|emitido|elaboro|elaborado|usuario|documentos|clientes|facturas|registros|renglones|partidas)\b.*\d|^fin (del|de) (reporte|listado|informe)|^continua\b/, TOTAL = /^(grand? |sub ?)?total(es)?\b|^suma[sn]?\b|^tot\b|^saldo total\b| total(es)?$/;
// «Total» solo, «Gran total», «Subtotal», «Total vencido» o «Total cliente 12» cierran una cuenta. «Total Pack» o «Sumas y Restas» son clientes.
const CIERRA = /^(grand? total|sub ?total|(saldo|importe|monto|adeudo|cartera) total)|^(total(es)?|tot|suma[sn]?)( (de|del|por|en|la|los|las|el))*( \d+| (gral|gen|clientes?|ctes?|cuentas?|vendedor|agente|ejecutivo|asesor|sucursal|zona|plaza|bodega|moneda|general|global|final|iguales|total(es)?|cartera|documentos?|doctos?|docs?|facturas?|registros|renglones|partidas|pagos?|pagad[oa]|cobrad[oa]|mxn|usd|mn|m n|pesos|dolares|vencid[oa]s?|vencer|corriente|saldos?|importe|adeudo|reporte|listado|pagina|mes|semana|dia|acumulado)\b.*)?$/, IMPUESTO = /^(\d+ )?(mas |menos )?(i ?v ?a|ieps|isr|impuestos?|retencion(es)?)( (de|del|al|por))*( (iva|isr|ieps|\d+|trasladad[oa]s?|retenid[oa]s?))*$/, CUENTA = /\b(doctos?|docs?|documentos?|facturas?|facts?|movs?|movimientos?|partidas?|registros?|renglones)\b/;
/** Los letreros que solo puede llevar un total, como se los dice seLlama() a la regla. «Total» solo puede ser un cliente. */
const SEGURO = new Set(['Total general', 'Subtotal', 'Total cliente', 'Totales']);
/** Lo que dice una columna cuando no trae al cliente, sino qué documento es: «FACTURA», «Nota de cargo». */
const DOCUMENTO = /^(facturas?|fact?|fv|fa|cfdi|ingresos?|cargos?|documentos?|doctos?|remision(es)?|pagares?|notas?( de)? (cargo|venta|remision)|ventas?( a)? credito)$/;
const nombra = (mapa, cabeza, dice) => Object.fromEntries(Object.entries(mapa).map(([k, j]) => [k, dice(cabeza[j], j)]));

/** El renglón de los encabezados: de los primeros 40, el que más datos reconoce. A veces son dos, uno encima del otro. */
function encabezado(filas, T, tipo, dicho) {
  const suyos = Object.values(dicho).filter((n) => n !== null).map((n) => llano(n).replace(/ \d+ de \d+$/, '')), vale = (f, i, largo) => { const m = reconoce(f, T.columnas), tramos = tipo === 'saldos' ? f.flatMap((x, j) => (esTramo(x) ? [j] : [])) : []; return { i, largo, f, m, tramos, n: Object.keys(m).length + tramos.length + f.filter((x) => !vacia(x) && suyos.includes(llano(x))).length + T.pide.filter((k) => m[k] !== undefined).length / 10 }; };
  const l = filas.slice(0, 40).flatMap((f, i) => [vale(f, i, 1), ...(filas[i + 1] && filas[i + 1].every((x) => vacia(x) || !/\d/.test(x) || esTramo(x)) ? [{ ...vale(Array.from({ length: Math.max(f.length, filas[i + 1].length) }, (_, j) => `${f[j] ?? ''} ${filas[i + 1][j] ?? ''}`.trim()), i, 2), dos: true }] : [])]);
  return l.sort((a, b) => b.n - (b.dos ? 1 : 0) - (a.n - (a.dos ? 1 : 0)) || a.i - b.i)[0];
}

/** La hoja que se pidió, por su nombre o por su número. */
export const laHoja = (hojas, cual) => hojas.find((h) => llano(h.nombre) === llano(cual)) ?? (/^\d+$/.test(String(cual).trim()) ? hojas[Number(cual) - 1] : undefined);

/**
 * Lee un archivo. tipo: 'saldos' | 'clientes' | 'pagadas'. `contenido` es lo que da abreTabla(), o el texto de un CSV.
 * archivo: su nombre; de ahí sale la fecha si el reporte no la dice. mapa: { saldo: 'Saldo MN' } corrige qué columna es cuál, por su encabezado; con null, ese dato no viene. cambio: { USD: 17.5 } convierte otras monedas. hoja: el nombre de la hoja o su número, si el Excel trae varias. ver: cómo se nombra cada cosa en lo que se devuelve; sin él sale tal como viene, y con reserva(), de reserva.js, sin nombres.
 * Devuelve { ok, mapa, sin_usar, encabezado, renglones, saltados, suma, corte, control: [{ moneda, dice, suman, cuadra }], cuadra, avisos } o { ok: false, texto, columnas }.
 */
export function leeArchivo(tipo, contenido, { hoy, mapa: dicho = {}, cambio: dichoCambio = {}, hoja = null, archivo = null, ver = A_LA_VISTA } = {}) {
  if (tipo === 'pagos' || tipo === 'ventas') return { ok: false, falta: 'tipo', texto: tipo === 'pagos' ? YA_NO_SE_USA : 'La app ya no pide lo que vendes a crédito. Si ya lo habías cargado, sigue guardado en tus datos.' };
  const T = TABLAS[tipo]; if (!T) return { ok: false, texto: `No conozco el archivo «${tipo}». Son: ${Object.keys(TABLAS).join(', ')}.` };
  if (contenido?.ok === false) return contenido;
  if (contenido instanceof Uint8Array && contenido[0] === 0x50 && contenido[1] === 0x4b) return { ok: false, falta: 'archivo', texto: 'Es un Excel: ábrelo primero con abreTabla(), de tabla.js.' };
  const hojas = contenido?.hojas ?? [{ nombre: '', filas: parteCSV(contenido) }], tiene = hojas.filter((h) => h.filas.some((f) => f.some((x) => !vacia(x)))); if (!tiene.length) return { ok: false, texto: 'El archivo está vacío.' };
  const pedida = hoja && laHoja(hojas, hoja); if (hoja && !pedida) return { ok: false, texto: `${ver.nombres ? `No hay una hoja «${hoja}». Trae: ${enLista(hojas.map((h) => h.nombre))}. También la` : 'No hay una hoja con ese nombre. La'} puedes pedir por su número, del 1 al ${hojas.length}.` };
  const de = (pedida ? [pedida] : tiene).map((h) => ({ ...h, mejor: encabezado(h.filas, T, tipo, dicho) })).sort((a, b) => (b.mejor?.n ?? 0) - (a.mejor?.n ?? 0) || b.filas.length - a.filas.length)[0], { filas } = de;
  const avisos = tiene.length > 1 && !hoja ? [`El Excel trae ${tiene.length} hojas y se leyó ${ver.nombres ? `«${de.nombre}», ` : ''}la número ${hojas.findIndex((h) => h.nombre === de.nombre) + 1}.`] : [], saltados = [];

  // 1. Las columnas. Un encabezado que diga la persona manda sobre lo que se reconoció.
  const conocidos = new Set(Object.values(T.columnas).flat()), titulos = de.mejor?.f ?? [], iguales = (x) => titulos.flatMap((y, i) => (!vacia(y) && llano(y) === llano(x) ? [i] : [])),
    // Dos columnas con el mismo título se distinguen por su orden: «Pesos (2 de 2)»
    conOrden = (t, x, j) => { const l = iguales(x); return l.length > 1 ? `${t} (${l.indexOf(j) + 1} de ${l.length})` : t; }, seVe = (x, j) => ver.columna(x, j, conocidos.has(titulo(x)) || esTramo(x)) === x, dice = (x, j) => (seVe(x, j) ? conOrden(x, x, j) : ver.columna(x, j, false)), sinColumna = (n) => (ver.nombres ? `No hay una columna «${n}».` : 'No hay una columna con ese título.');
  // Si un título no se enseña, se dice qué trae esa columna: con eso alcanza para saber cuál es cuál
  const trae = (j) => { const l = filas.slice(de.mejor.i + de.mejor.largo).map((f) => f[j]).filter((x) => !vacia(x)).slice(0, 60), casi = (va) => l.filter(va).length > l.length * 0.6; return casi(esFecha) ? 'fechas' : casi((x) => leeMonto(x.replace(OTRA, '')).ok && !/^\D*\d{10,}\D*$/.test(x)) ? 'cifras' : 'texto'; };          // diez dígitos seguidos son un teléfono
  const enLaLista = (x, j) => (seVe(x, j) ? dice(x, j) : `${dice(x, j)} (${trae(j)})`), losTitulos = (f) => f.map(enLaLista).filter((x, j) => !vacia(f[j]));
  const QUE = { cliente: 'el cliente', numero: 'el número de cliente', folio: 'el folio', saldo: 'el saldo', pagada: 'la fecha en que se pagó', importe: 'el importe', fecha: 'la fecha', vence: 'el vencimiento', monto: 'el monto', vendedor: 'el vendedor', sucursal: 'la sucursal' };
  // Los lugares que señala lo que se dijo: por su título, por su orden entre los que se llaman igual o por su número, como «columna 5». Si dos se llaman igual y solo una trae algo, es esa
  const lugares = (n) => {
    const t = llano(n), l = iguales(n), llenas = l.filter((j) => filas.slice(de.mejor.i + de.mejor.largo).some((f) => !vacia(f[j]))); if (l.length) return llenas.length ? llenas : [l[0]];
    const o = /^(.+) (\d+) de (\d+)$/.exec(t), son = o ? iguales(o[1]) : []; if (son.length > 1 && son.length === Number(o[3]) && son[o[2] - 1] !== undefined) return [son[o[2] - 1]];
    const m = /^columna (\d+)(?: (?:fechas|cifras|texto))?$/.exec(t); return m && !vacia(titulos[m[1] - 1]) ? [m[1] - 1] : [];
  };
  const son = Object.fromEntries(Object.entries(dicho).map(([k, n]) => [k, n === null ? null : lugares(n)]));
  const noHay = Object.entries(dicho).find(([k, n]) => n !== null && !son[k].length && !filas.slice(0, 40).some((x) => x.some((y) => llano(y) === llano(n)))); if (noHay) return { ok: false, texto: sinColumna(noHay[1]), columnas: ver.nombres ? losTitulos(titulos) : de.mejor?.n >= 2 ? losTitulos(titulos) : null };
  const varias = Object.entries(son).find(([, l]) => l?.length > 1); if (varias) return { ok: false, falta: 'mapa', texto: `Hay ${varias[1].length} columnas ${ver.nombres ? `«${titulos[varias[1][0]].trim()}»` : 'con ese título'}. Escoge cuál trae ${QUE[varias[0]] ?? varias[0]}.`, columnas: losTitulos(titulos) };
  dicho = Object.fromEntries(Object.entries(dicho).map(([k, n]) => [k, son[k]?.length ? conOrden(titulos[son[k][0]], titulos[son[k][0]], son[k][0]) : n]));          // así se recuerda para la siguiente vez
  const { mejor } = de; if (!mejor || mejor.n < 2) return { ok: false, texto: 'No encontré el renglón de los encabezados. Exporta el reporte con los nombres de las columnas.', columnas: ver.nombres ? filas.find((f) => !f.every(vacia)) ?? [] : null };
  const delTitulo = buscaCambio([...filas.slice(0, mejor.i), ...filas.slice(-6)]), cambio = { ...(delTitulo ? { USD: delTitulo } : {}), ...dichoCambio };
  const cabeza = mejor.f, cuerpo = filas.slice(mejor.i + mejor.largo), deTitulo = new Set(filas.slice(0, mejor.i).filter((f) => !f.every(vacia)).map((f) => llano(f.join(' ')).replace(/\d+/g, '#')));
  const mapa = reconoce(cabeza, T.columnas, cuerpo.filter((f) => !f.every(vacia) && f.filter((x) => !vacia(x)).length > 2));
  for (const [campo, nombre] of Object.entries(dicho)) { if (nombre === null) { delete mapa[campo]; continue; } const j = son[campo][0]; if (j === undefined) return { ok: false, texto: sinColumna(nombre), columnas: losTitulos(cabeza) }; for (const k of Object.keys(mapa)) if (mapa[k] === j) delete mapa[k]; mapa[campo] = j; }
  // Si la columna «Cliente» solo trae claves, esa es la clave y el nombre está en otra.
  if (mapa.cliente !== undefined && T.columnas.numero && dicho.cliente === undefined) { const l = cuerpo.map((f) => f[mapa.cliente]).filter((x) => !vacia(x) && !diceTotal(x)), claves = l.filter((x) => !/[a-záéíóúñ]{3}/i.test(x)).length; if (l.length && claves > l.length * 0.8) { const antes = mapa.cliente, otro = reconoce(cabeza.map((x, j) => (j === antes || Object.values(mapa).includes(j) ? '' : x)), { cliente: T.columnas.cliente }).cliente; if (otro !== undefined) { mapa.cliente = otro; if (dicho.numero !== null) mapa.numero = antes; } } }
  let sinSaldo = false; const tramos = tipo === 'saldos' && mapa.saldo === undefined && mejor.tramos.length >= 2 ? mejor.tramos : [];
  if (tipo === 'saldos' && mapa.saldo === undefined && !tramos.length && mapa.importe !== undefined && ['folio', 'vence', 'dias_vencido'].some((k) => mapa[k] !== undefined)) { mapa.saldo = mapa.importe; delete mapa.importe; sinSaldo = true; }
  // El mismo monto en dos monedas: se toma el que ya viene en pesos
  const deQue = { saldos: 'saldo', pagadas: 'importe' }[tipo]; let yaEnPesos = false;
  if (deQue && mapa[deQue] !== undefined && mapa.moneda !== undefined && dicho[deQue] === undefined) { const raiz = titulo(cabeza[mapa[deQue]]).replace(/ (md|moneda documento|documento|usd|dls)$/, ''), j = cabeza.findIndex((x, i) => i !== mapa[deQue] && enPesos(x) && titulo(x).replace(/ (ml|moneda local|moneda nacional|pesos)$/, '') === raiz); if (j >= 0) { for (const k of Object.keys(mapa)) if (mapa[k] === j) delete mapa[k]; mapa[deQue] = j; } }
  if (deQue && mapa[deQue] !== undefined && mapa.moneda !== undefined) yaEnPesos = enPesos(cabeza[mapa[deQue]]);
  if (sinSaldo) avisos.push(`No trae una columna de saldo. Se tomó «${dice(cabeza[mapa.saldo], mapa.saldo)}» como lo que falta de pagar: confírmalo.`);
  const llenasDe = (j) => cuerpo.map((f) => f[j]).filter((x) => !vacia(x));
  // «Crédito (invoiced)» junto a «Total Sales»: de la venta diaria solo cuenta la de crédito
  // «CONTADO» y «CRÉDITO» en una columna que no se llama condición
  // El número interno del documento y el folio de la factura en dos columnas: la persona conoce el folio
  if (T.columnas.folio && mapa.folio !== undefined && dicho.folio === undefined && titulo(cabeza[mapa.folio]) === 'numero documento') { const j = cabeza.findIndex((x) => titulo(x) === 'referencia'), l = j < 0 ? [] : llenasDe(j); if (l.length && l.filter((x) => /^[A-Z]{1,4}[- ]?\d{2,}$/i.test(x)).length > l.length * 0.8) mapa.folio = j; }
  // «Nombre / Concepto»: el cliente va en su renglón y, en los de abajo, la misma columna dice «FACTURA». Si se tomara como cliente, todo quedaría a nombre de uno solo
  if (tipo === 'saldos' && mapa.cliente !== undefined && dicho.cliente === undefined) {
    const conFecha = (f) => ['fecha', 'vence'].some((k) => mapa[k] !== undefined && esFecha(f[mapa[k]] ?? '')), dicen = (l) => new Set(l.map((f) => llano(f[mapa.cliente])).filter((x) => x && !TOTAL.test(x) && x !== llano(cabeza[mapa.cliente]))), abajo = cuerpo.filter(conFecha), suyos = dicen(abajo), arriba = dicen(cuerpo.filter((f) => !conFecha(f) && f.filter((x) => !vacia(x)).length <= 4));
    if (suyos.size && ([...suyos].every((x) => DOCUMENTO.test(x)) || (abajo.length >= 5 && suyos.size <= 2 && arriba.size >= 3))) delete mapa.cliente;
  }
  const agrupado = tipo === 'saldos' && mapa.cliente === undefined;                        // el nombre del cliente viene en su propio renglón, arriba de sus facturas
  const faltan = T.pide.filter((k) => mapa[k] === undefined && !(k === 'saldo' && tramos.length) && !(k === 'cliente' && (agrupado || (tipo === 'pagadas' && mapa.numero !== undefined))));
  if (faltan.length) return { ok: false, falta: 'mapa', faltan, texto: `Falta saber qué columna trae ${enLista(faltan.map((k) => QUE[k]))}. Dímelo con «mapa».`, columnas: losTitulos(cabeza), mapa: nombra(mapa, cabeza, dice) };
  if (tipo === 'saldos' && ['folio', 'fecha', 'vence', 'dias_vencido', 'por_vencer'].every((k) => mapa[k] === undefined)) return { ok: false, falta: 'detalle', texto: 'No encontré el folio, la fecha ni el vencimiento de cada factura. Si el archivo trae un renglón por cliente, pide el mismo reporte con el detalle por factura: sin él no se sabe qué venció ni qué se prometió. Si sí trae el detalle, dime con «mapa» qué columna es cada una.', columnas: losTitulos(cabeza) };

  // 2. Cómo vienen escritas las fechas y los decimales, viendo la columna completa.
  const columna = (j) => cuerpo.map((f) => f[j] ?? '').filter((x) => !vacia(x)), fechas = {}, decimales = {}, signo = (x) => x.trim().replace(OTRA, '').trim().replace(/^(.*\d)\s?-$/, '-$1').replace(/^(.*\d)\s?cr\.?$/i, '-$1');      // «1,234.50-» es negativo
  for (const k of FECHAS) if (mapa[k] !== undefined) { const x = detectaOrdenDeFecha(columna(mapa[k]).filter(esFecha)); fechas[k] = x.orden; if (!x.seguro) { const l = columna(mapa[k]).filter((y) => esFecha(y) && !/^\d{4}\D/.test(y.trim()) && /\D/.test(y.trim())), uno = l[0]; avisos.push(`En «${dice(cabeza[mapa[k]], mapa[k])}» ${l.length && l.length < columna(mapa[k]).filter(esFecha).length ? `hay ${plural(l.length, 'fecha escrita como texto que no deja', 'fechas escritas como texto que no dejan')}` : 'ninguna fecha deja'} claro si va primero el día o el mes${uno ? `, como «${ver.celda(uno)}»` : ''}. Se leyó día/mes/año.`); } }
  const conMonto = [...MONTOS.filter((k) => mapa[k] !== undefined).map((k) => mapa[k]), ...tramos], todas = detectaDecimal(conMonto.flatMap((j) => columna(j).map(signo).filter(esMontoSuelto))).decimal;
  for (const j of conMonto) { const l = columna(j).map(signo).filter(esMontoSuelto), x = detectaDecimal(l); decimales[j] = x.seguro === false ? todas : x.decimal; }
  const monto = (f, j) => { const x = f[j]; if (vacia(x) || /^[-–]$/.test(x.trim())) return null; return leeMonto(signo(x), { decimal: decimales[j] }); };
  const juntaTramos = (f) => { const l = tramos.map((j) => monto(f, j)).filter(Boolean); if (!l.length) return null; return l.find((x) => !x.ok) ?? { ok: true, valor: sumaC(l, (x) => cent(x.valor)) / 100 }; };
  const deUno = { saldos: 'saldo', pagadas: 'importe' }[tipo], montoDe = (f) => (tramos.length ? juntaTramos(f) : deUno && monto(f, mapa[deUno]));
  const tieneFecha = (f) => ['fecha', 'vence', 'pagada'].some((k) => mapa[k] !== undefined && esFecha(f[mapa[k]] ?? '')), conFechas = mapa.fecha !== undefined || mapa.vence !== undefined, PLAZO = ['dias_vencido', 'por_vencer'].filter((k) => mapa[k] !== undefined), sinPlazo = (f) => (conFechas || PLAZO.length > 0) && !tieneFecha(f) && PLAZO.every((k) => vacia(f[mapa[k]]));      // los demás dicen cuándo vencen, y este no

  // 3. Renglón por renglón.
  // Las columnas que casi todos los renglones traen, sin contar los que parecen totales: a un total le falta alguna
  const datosDe = (parece) => cuerpo.filter((f) => !f.every(vacia) && !f.some(parece) && !PIE.test(llano(f.find((x) => !vacia(x))))), muestras = [datosDe(diceTotal), datosDe((x) => CIERRA.test(letrero(x)))].filter((l) => l.length > 1); if (!muestras.length) muestras.push(datosDe(() => false));
  const seguidas = cabeza.map((_, j) => j).filter((j) => muestras.some((l) => l.filter((f) => !vacia(f[j])).length >= l.length * 0.6)), completo = (f) => seguidas.length > 1 && seguidas.every((j) => !vacia(f[j]));
  const nombres = new Map(); if (mapa.cliente !== undefined) for (const f of cuerpo) { const x = llano(f[mapa.cliente]); if (x) nombres.set(x, (nombres.get(x) ?? 0) + 1); }
  // Si casi todos traen a su cliente, uno sin cliente y sin folio puede ser el total que alguien puso abajo
  const conMontos = mapa.cliente === undefined ? [] : cuerpo.filter((f) => montoDe(f)?.ok), casiTodos = conMontos.length > 3 && conMontos.filter((f) => vacia(f[mapa.cliente])).length <= Math.max(1, conMontos.length * 0.1);
  /** Cuántos renglones de arriba suman este monto, desde el principio o desde algún otro total. Con varios se perdonan centavos, por el redondeo. */
  // Se llevan dos cuentas: con los renglones en duda y sin ellos. Si uno de verdad era un total, los de abajo suman sin él
  const cuantosSuma = (x) => {
    const iva = impuestos.get(x.moneda); let mas = 0;
    for (const [s, k, l] of [[suma, cuantos, cortes], [sumaSin, cuantosSin, cortesSin]]) {
      const c = s.get(x.moneda) ?? 0, van = k.get(x.moneda) ?? 0, y = l.get(x.moneda) ?? { son: [], por: new Map() };
      for (const d of iva ? [0, iva] : [0]) {
        const justo = y.por.get(c + d - x.c); if (justo !== undefined) mas = Math.max(mas, van - justo);                     // el corte más lejano desde el que la suma es exacta
        for (const z of [{ c: 0, n: 0 }, ...y.son.slice(-40)]) { const n = van - z.n; if (n > mas && Math.abs(c - z.c + d - x.c) <= Math.min(50, Math.floor(n / 2))) mas = n; }
      }
    }
    return mas;
  };
  const corte1 = (l, m, c = 0, n = 0) => { if (!l.has(m)) l.set(m, { son: [], por: new Map() }); const y = l.get(m); y.son.push({ c, n }); if (!y.por.has(c)) y.por.set(c, n); };
  const corta = (m) => { corte1(cortes, m, suma.get(m), cuantos.get(m)); corte1(cortesSin, m, sumaSin.get(m), cuantosSin.get(m)); };
  /** Un folio suyo, distinto de los demás y parecido a ellos: ese renglón es una factura, se llame como se llame su cliente. «2 doctos», o un 12 donde los folios son de cinco cifras, es la cuenta de las que trae. */
  const elFolio = (f) => String(f[mapa.folio] ?? '').trim(), vecesFolio = new Map(), largos = [], formas = new Set(), formasFechadas = new Set();
  if (mapa.folio !== undefined) for (const f of cuerpo) { const x = elFolio(f); if (!x) continue; vecesFolio.set(x, (vecesFolio.get(x) ?? 0) + 1); if (!f.some(diceTotal)) { if (/^\d+$/.test(x)) largos.push(x.length); formas.add(x.replace(/\d+/g, '9')); if (tieneFecha(f)) formasFechadas.add(x.replace(/\d+/g, '9')); } }
  const menosLargo = largos.reduce((m, x) => Math.min(m, x), Infinity), masLargo = largos.reduce((m, x) => Math.max(m, x), 0);
  const folioPropio = (f) => { const x = mapa.folio === undefined ? '' : elFolio(f); if (!x || vecesFolio.get(x) !== 1 || CUENTA.test(llano(x)) || diceTotal(x)) return null; return (/^\d+$/.test(x) ? x.length >= menosLargo && x.length <= masLargo + 1 : formas.has(x.replace(/\d+/g, '9')) || /^[a-z]{1,5}[-/ ]?\d/i.test(x)) ? x : null; };
  /** En un reporte por cliente, el «2» de «2,,300» es la cuenta de las facturas que suma, y el número del cliente puede venir en su total. Lo demás que traiga folio es una factura, aunque le falte la fecha. */
  const esSuCuenta = (f) => { const x = elFolio(f); return /^\d+$/.test(x) && (Number(x) === (grupo?.n ?? 0) || (grupo?.numero && Number(x) === Number(grupo.numero))); };
  // El folio se parece a los demás o es una clave, como «1003» o «NC-8». Si lo que trae es la suma de las facturas que siguen, es la clave del cliente
  const encabeza = (cifra, n) => { let c = 0, son = 0; for (const f of cuerpo.slice(n + 1)) { if (f.every(vacia)) continue; if (!tieneFecha(f)) break; c += cent(montoDe(f)?.valor ?? 0); son += 1; } return son > 0 && c === cifra.c; };
  const conFolio = (f, cifra, n) => { const x = mapa.folio === undefined ? '' : elFolio(f); if (!x || vecesFolio.get(x) !== 1 || CUENTA.test(llano(x)) || IMPUESTO.test(llano(x)) || diceTotal(x) || esSuCuenta(f)) return false; return (folioPropio(f) !== null && formasFechadas.has(x.replace(/\d+/g, '9'))) || (/^[a-z]{0,3}[-/]?\d+([-/]\d+)*$/i.test(x) && !encabeza(cifra, n)); };
  /**
   * ¿Parece el renglón de un total? La palabra «Total» no basta: puede ser el nombre de un cliente o una nota. Tampoco hace falta: si no trae folio y suma lo de arriba, lo es.
   * Devuelve 'total', 'duda' (se incluye y se avisa) o null. Es lo que parece por su forma: la última palabra la tiene el total de todo el archivo, en decide().
   */
  const esTotal = (f, cifra, fechada) => {
    const donde = f.map((x, j) => (diceTotal(x) ? j : -1)).filter((j) => j >= 0), propios = Object.values(mapa); if (folioPropio(f)) return null;
    const folio = mapa.folio === undefined || donde.includes(mapa.folio) || vacia(f[mapa.folio]) || CUENTA.test(llano(f[mapa.folio])) ? null : f[mapa.folio];
    if (!donde.length && folio) return null;
    const n = cifra?.c ? cuantosSuma(cifra) : 0, sinDia = sinPlazo(f), lleno = completo(f); if (!donde.length) return n < 2 ? (cifra?.c && casiTodos && vacia(f[mapa.cliente]) ? 'duda' : null) : lleno ? 'duda' : 'total';
    const suyo = llano((agrupado ? grupo : ultimo)?.cliente ?? ''), deCliente = (j) => { const x = letrero(f[j]); return x !== suyo && [x.replace(/^((sub ?|grand? )?total(es)?|tot|suma[sn]?)( (de|del))? /, ''), x.replace(/ total(es)?$/, '')].some((y) => y !== x && (nombres.has(y) || (y.length > 2 && (suyo.startsWith(y) || (suyo.length > 2 && y.startsWith(suyo)))))); };          // «Total Muebles Roble», y ese cliente está en el archivo
    const cierra = (j) => CIERRA.test(letrero(f[j])) || deCliente(j);
    const solo = (j) => /^total$/.test(letrero(f[j])), enOtro = !agrupado && donde.some((j) => j !== mapa.cliente && propios.includes(j)); if (enOtro && !fechada) return 'total';
    const claro = enOtro || donde.some((j) => cierra(j) && (j === mapa.cliente || !solo(j) || vacia(f[mapa.cliente])));
    const repite = !claro && (nombres.get(llano(f[mapa.cliente] ?? '')) ?? 0) > 1;            // un cliente con varias facturas
    if (fechada) return n > 1 && (claro || (!folio && !lleno)) ? 'total' : folio || (repite && !n) ? null : claro && n && (!lleno || donde.some(deCliente)) ? 'total' : 'duda';
    if (agrupado && !cifra && (!claro || donde.every(solo))) return null;                      // el nombre que encabeza sus facturas: un total trae su monto
    if (claro && agrupado) return 'total';                                                     // las facturas traen su fecha
    if (claro) return tipo === 'clientes' ? (mapa.numero !== undefined && !vacia(f[mapa.numero]) && lleno ? 'duda' : 'total') : lleno && !n && donde.every((j) => solo(j) || !CIERRA.test(letrero(f[j]))) ? 'duda' : 'total';
    if (agrupado) return n ? 'total' : null;
    if (folio) return null;
    if (tipo === 'clientes') return propios.some((j) => j !== mapa.cliente && !vacia(f[j])) ? null : 'duda';
    return lleno && !sinDia ? (n ? 'duda' : null) : (lleno ? n > 1 : n) || !cifra?.c ? 'total' : 'duda';
  };
  let renglones, totales, monedas, suma, negados, fuera, dudas, cortes, cuantos, sumaSin, cuantosSin, cortesSin, impuestos, vistos, aparte, encabezados, suya, grupo, ultimo, deGrupo, otras; const avisosAntes = avisos.length;
  // Se lee dos veces si algo parece un total: la primera junta lo que hay y la segunda ya sabe qué es cada renglón
  const lee = (fallo) => {
  [renglones, totales, fuera, dudas, vistos, aparte, encabezados] = [[], [], [], [], [], [], []]; [monedas, suma, negados, cortes, cuantos, sumaSin, cuantosSin, cortesSin, impuestos] = Array.from({ length: 9 }, () => new Map()); [suya, grupo, ultimo, deGrupo, otras] = [{}, null, null, {}, 0]; avisos.length = avisosAntes; saltados.length = 0;
  cuerpo.forEach((f, n) => {
    const renglon = mejor.i + mejor.largo + n + 1; if (f.every(vacia) || f.every((x, j) => vacia(x) || llano(x) === llano(cabeza[j]) || (mejor.dos && llano(cabeza[j]).includes(llano(x))))) return;                // vacío, o el encabezado repetido de otra página
    const llenas = f.filter((x) => !vacia(x)), primero = llenas[0], junto = llano(llenas.join(' ')), salta = (por) => saltados.push({ renglon, por, dice: ver.nombres ? llenas.slice(0, 4).join(' · ') : null }), s = montoDe(f), fechada = tieneFecha(f), sinMoneda = mapa.moneda === undefined || vacia(f[mapa.moneda]);
    const clave = () => (sinMoneda ? (OTRA.test(llenas.join(' ')) ? 'USD' : deGrupo.moneda ?? 'MXN') : claveMoneda(f[mapa.moneda]));
    if (!fechada && ((PIE.test(junto) && !(seguidas.length > 2 && completo(f))) || PIE.test(llano(primero)) || deTitulo.has(llano(f.join(' ')).replace(/\d+/g, '#')))) {
      const x = s?.ok && s.valor !== 0 ? { moneda: clave(), c: cent(s.valor) } : null, delPie = PIE.test(junto) && !deTitulo.has(llano(f.join(' ')).replace(/\d+/g, '#'));      // «Documentos: 3 … $180» trae el total; si no lo es, se dice
      if (x && delPie && cuantosSuma(x)) deja(renglon, x, 'Totales'); else if (delPie && (x || (tipo === 'clientes' && llenas.length > 1 && !PIE.test(llano(primero))))) salta('Parece una nota del archivo'); return;
    }
    const quien = mapa.cliente === undefined ? null : f[mapa.cliente], sinNombre = tipo === 'saldos' && s?.ok && !fechada && vacia(quien) && (mapa.folio === undefined || vacia(f[mapa.folio])) && !llenas.some((x) => /[a-záéíóúñ]{3}/i.test(x));
    const cifra = s?.ok ? { moneda: clave(), c: cent(s.valor) } : null, visto = fallo?.get(renglon), que = visto === 'dato' ? null : visto ?? esTotal(f, cifra, fechada), dicho = seLlama(f, que);
    // El IVA que se suma aparte, después del subtotal: no es de un cliente
    if (cifra && (mapa.folio === undefined || vacia(f[mapa.folio]) || CUENTA.test(llano(f[mapa.folio]))) && llenas.some((x) => IMPUESTO.test(llano(x)))) { fuera.push({ renglon, ...cifra, impuesto: true }); impuestos.set(cifra.moneda, (impuestos.get(cifra.moneda) ?? 0) + cifra.c); aparte.push({ renglon, ...cifra, nombre: 'Impuesto', grupo: [null, null], seguro: 'dato' }); return; }
    if (que === 'total' || (!fechada && (/^\*+$/.test(primero.trim()) || sinNombre))) { if (cifra) deja(renglon, cifra, dicho ?? 'Totales', suGrupo(f), f.some((x) => diceTotal(x) && /\b(vencid[oa]s?|vencer|corriente|pagina)\b/.test(letrero(x)))); else if (que) fuera.push({ renglon }); return; }
    if (tipo === 'saldos') {
      const rotulo = /^\s*(vendedor|agente|ejecutivo|asesor|sucursal|zona|plaza|bodega|moneda)\s*(?:[:.]\s*(.*))?$/i.exec(primero);
      if (rotulo && !fechada && (rotulo[2] || llenas.length > 1 || /:/.test(primero))) { const x = [rotulo[2], ...llenas.slice(1)].find((y) => !vacia(y) && /[a-záéíóúñ]{2}/i.test(y)) ?? '', k = llano(rotulo[1]); if (k === 'moneda') deGrupo.moneda = claveMoneda(x); else deGrupo[/vendedor|agente|ejecutivo|asesor/.test(k) ? 'vendedor' : 'sucursal'] = x.replace(/^\d+\s*[-–:]?\s*/, '').trim(); return; }
      const factura = fechada || (!agrupado && s?.ok && s.valor !== 0) || (['dias_vencido', 'por_vencer'].some((k) => mapa[k] !== undefined && !vacia(f[mapa[k]])) && s?.ok) || (!conFechas && mapa.folio !== undefined && !vacia(f[mapa.folio]) && s?.ok && s.valor !== 0) || (agrupado && cifra?.c && conFolio(f, cifra, n));          // sin fecha, pero con folio
      if (!factura) {
        const g = quienEs(llenas, quien); if (g && cifra?.c && grupo?.c && normaNombre(g.cliente) === normaNombre(grupo.cliente)) { deja(renglon, cifra, 'Total cliente', suGrupo(f), false, true); return; }                     // el mismo nombre, abajo de sus facturas y con lo que suman
        if (g) { grupo = g; if (cifra?.c) encabezados.push(Object.assign(g, { renglon, ...cifra, dice: cifra.c, c: 0 })); } else if (cifra?.c && grupo && mapa.folio !== undefined && !vacia(f[mapa.folio]) && esSuCuenta(f)) deja(renglon, cifra, 'Total cliente', suGrupo(f), false, true);
        else if (cifra?.c) salta(mapa.folio === undefined || vacia(f[mapa.folio]) ? 'No trae folio ni fecha' : 'No trae fecha, y ese folio no parece de una factura'); return;
      }
    }
    const r = {};
    for (const [campo, j] of Object.entries(mapa)) {
      const x = f[j]; if (vacia(x)) continue;
      if (FECHAS.includes(campo)) { const d = leeFecha(x, { orden: fechas[campo], hoy: hoy ? new Date(`${hoy}T12:00:00`) : undefined }); if (d.ok) r[campo] = d.valor; else if (T.pide.includes(campo)) { if (s?.ok || llenas.length > 2) salta(`No entendí la fecha «${ver.celda(x)}»`); return; } else avisos.push(`Renglón ${renglon}: no entendí la fecha «${ver.celda(x)}».`); }
      else if (MONTOS.includes(campo)) { const m = monto(f, j); if (m?.ok) r[campo] = m.valor; else if (m) { if (T.pide.includes(campo)) { salta(`No entendí el monto «${ver.celda(x)}»`); return; } avisos.push(`Renglón ${renglon}: no entendí el monto «${ver.celda(x)}».`); } if (sinMoneda && OTRA.test(x)) r.moneda = 'USD'; }
      else if (ENTEROS.includes(campo)) { const m = /-?\d+/.exec(x); if (m) r[campo] = Number(m[0]); else if (/contado/i.test(x)) r[campo] = 0; } else r[campo] = x.trim();
    }
    if (tramos.length && s?.ok) r.saldo = s.valor;
    if (tipo === 'saldos') {
      if (agrupado) { r.cliente = grupo?.cliente; if (grupo?.numero) r.numero ??= grupo.numero; } else { if (vacia(r.cliente)) { r.cliente = ultimo?.cliente ?? grupo?.cliente; if (ultimo?.numero ?? grupo?.numero) r.numero ??= ultimo?.numero ?? grupo.numero; } if (!vacia(r.cliente)) ultimo = { cliente: r.cliente, numero: r.numero }; }          // el nombre solo viene en la primera factura
      for (const k of ['vendedor', 'sucursal']) if (deGrupo[k]) r[k] ??= deGrupo[k];
      if (r.por_vencer !== undefined) { r.dias_vencido ??= -r.por_vencer; delete r.por_vencer; } if (!r.vence && r.fecha && Number.isFinite(r.plazo)) r.vence = aFecha(aDia(r.fecha) + r.plazo); delete r.plazo;
    }
    if (typeof r.cliente === 'string') r.cliente = limpiaNombre(r.cliente);
    if (r.serie) { if (r.folio && !llano(r.folio).startsWith(llano(r.serie))) r.folio = `${r.serie}-${r.folio}`; delete r.serie; }
    if (tipo === 'clientes' && /\bno usar\b|\bduplicad[oa]\b|\bdad[oa] de baja\b/.test(llano(r.cliente))) { salta('Dice que no se use'); return; }
    if (tipo === 'pagadas' && mapa.cliente === undefined && r.numero) r.cliente = `Cliente número ${String(r.numero).replace(/^0+(?=.)/, '')}`;                // solo viene su número: su nombre llega con el catálogo o con los saldos
    const falta = T.pide.find((k) => r[k] === undefined || r[k] === null || r[k] === ''); if (falta) { if (llenas.length > 1 || tipo === 'saldos') salta(`Falta ${QUE[falta]}`); return; }
    const m = yaEnPesos ? 'MXN' : r.moneda ? claveMoneda(r.moneda) : deGrupo.moneda ?? 'MXN'; if (yaEnPesos && r.moneda && claveMoneda(r.moneda) !== 'MXN') {                      // el saldo ya viene en pesos; el importe puede seguir en dólares
      const suya = claveMoneda(r.moneda), k = Object.keys(cambio).find((y) => claveMoneda(y) === suya), a = r.tipo_cambio > 1 ? r.tipo_cambio : k ? cambio[k] : null; otras += 1;
      if (deUno !== 'importe' && r.importe !== undefined && !enPesos(cabeza[mapa.importe])) { if (a) r.importe = Math.round(r.importe * a * 100) / 100; else delete r.importe; }
      if (a && tipo === 'saldos') Object.assign(r, { de_moneda: suya, cambio: a });
    }
    delete r.moneda;
    if (deUno) { const c = cent(r[deUno]), suyos = que === 'duda' && cifra ? abarca(cifra) : { n: 0 }; if (suyos.n) corte1(cortesSin, m, sumaSin.get(m), cuantosSin.get(m)); else { sumaSin.set(m, (sumaSin.get(m) ?? 0) + c); cuantosSin.set(m, (cuantosSin.get(m) ?? 0) + 1); } if (suya.cliente !== r.cliente || suya.m !== m) suya = { cliente: r.cliente, m, c: 0, n: 0 }; suya.c += c; suya.n += 1; if (agrupado && grupo) { grupo.c = (grupo.c ?? 0) + c; grupo.n = (grupo.n ?? 0) + 1; } suma.set(m, (suma.get(m) ?? 0) + c); cuantos.set(m, (cuantos.get(m) ?? 0) + 1); vistos.push({ renglon, moneda: m, c: cent(r[deUno]), que, nombre: dicho ?? r.cliente, dudoso: dicho !== null, folio: folioPropio(f), grupo: suGrupo(f), lleno: completo(f) && !sinPlazo(f), ...suyos }); }
    if (m !== 'MXN' && deUno) {
      const suyo = Object.keys(cambio).find((k) => claveMoneda(k) === m), a = suyo ? cambio[suyo] : r.tipo_cambio > 1 ? r.tipo_cambio : null; if (!a) { monedas.set(m, (monedas.get(m) ?? 0) + 1); salta(`Viene en ${ver.moneda(m)}`); return; }
      negados.set(m, { veces: (negados.get(m)?.veces ?? 0) + 1, a }); Object.assign(r, { moneda: m, cambio: a }); for (const k of ['saldo', 'importe', 'monto']) if (r[k] !== undefined) r[k] = Math.round(r[k] * a * 100) / 100;
    }
    if (r.de_moneda) { r.moneda = r.de_moneda; delete r.de_moneda; } delete r.tipo_cambio; renglones.push(r); if (que === 'duda') dudas.push({ renglon, r, dice: ver.nombres ? f.find((x) => diceTotal(x))?.trim() ?? null : null, ...cifra });
  });
  };
  let parecia = null; lee(); let { fallo, generales, deGrupos } = decide();
  if (fallo.size) {
    parecia = new Map([...totales.map((x) => [x.renglon, 'total']), ...vistos.map((x) => [x.renglon, x.que])]); lee(fallo);
    // Lo que no parecía un total solo se deja fuera si suma algo de lo de arriba. Que las cuentas salgan sin él puede ser casualidad
    const sinPrueba = totales.filter((x) => parecia.get(x.renglon) !== 'total' && !x.n && !SEGURO.has(x.nombre) && ![...generales.values()].some((g) => g.renglon === x.renglon));
    if (sinPrueba.length) { fallo = new Map([...fallo].map(([k]) => [k, parecia.get(k) ?? 'dato'])); generales = new Map([...generales].filter(([, g]) => parecia.get(g.renglon) === 'total')); lee(fallo); }
  }
  for (const [m, n] of monedas) avisos.push(`${plural(n, 'renglón viene', 'renglones vienen')} en ${ver.moneda(m)} y no se sumaron a los pesos. Dime a qué tipo de cambio se convierten.`);
  for (const [m, x] of negados) avisos.push(`${plural(x.veces, 'renglón viene', 'renglones vienen')} en ${ver.moneda(m)}. Se tomaron a $${x.a}${m === 'USD' && x.a === delTitulo && !Object.keys(dichoCambio).some((k) => claveMoneda(k) === 'USD') ? ', como dice tu archivo' : ''}.`);
  if (otras) avisos.push(`${plural(otras, 'renglón es', 'renglones son')} de otra moneda. Se tomó «${dice(cabeza[mapa[deUno]], mapa[deUno])}», que ya viene en pesos.`);
  if (!renglones.length) return { ok: false, texto: 'No encontré renglones con datos completos.', columnas: losTitulos(cabeza), mapa: nombra(mapa, cabeza, dice), saltados };
  if (saltados.length) avisos.push(`${plural(saltados.length, 'renglón se saltó', 'renglones se saltaron')}. Revísalos antes de seguir.`);
  const usadas = new Set([...Object.values(mapa), ...mejor.tramos, ...(agrupado ? cabeza.flatMap((x, j) => (/^(nombre|cliente|razon social)\b/.test(titulo(x)) ? [j] : [])) : [])]), sin_usar = cabeza.flatMap((x, j) => (!vacia(x) && !usadas.has(j) && cuerpo.some((f) => !vacia(f[j]) && !/^[-–0.,$ ]+$/.test(f[j])) ? [enLaLista(x, j)] : []));
  return cierra({ dicho, mapa: nombra(mapa, cabeza, dice), ...(agrupado ? { agrupado } : {}), sin_usar, ...(tramos.length ? { saldo_de: tramos.map((j) => dice(cabeza[j], j)) } : {}), encabezado: mejor.i + 1, renglones, totales, suma, de: deUno && ((r) => cent(r[deUno])), corte: tipo === 'saldos' ? buscaCorte([...filas.slice(0, mejor.i), ...filas.slice(-6)], hoy) ?? corteDelNombre(archivo, hoy) : null });

  /** Cómo se llama el renglón para la regla de los totales: su letrero, en palabras que ella conoce. Null si no parece un total. */
  function seLlama(f, que) {
    const x = [...(mapa.cliente === undefined ? [] : [f[mapa.cliente]]), ...f].find((y) => diceTotal(y)); if (!x) return que ? 'Total' : null; const t = letrero(x);
    return /^total$/.test(t) ? 'Total' : !CIERRA.test(t) ? x.trim() : /\b(grand?|general|gral|gen|global|final|cartera)\b/.test(t) ? 'Total general' : /^sub|\b(vencid[oa]s?|vencer|corriente|pagina)\b/.test(t) ? 'Subtotal' : /\b(clientes?|ctes?|cuentas?|vendedor|agente|ejecutivo|asesor|sucursal|zona|plaza|bodega)\b/.test(t) ? 'Total cliente' : 'Totales';
  }
  /** Lo que agrupa el reporte, si viene en columnas: un «Total» con el vendedor en su renglón es solo de ese vendedor. */
  function suGrupo(f) { return ['vendedor', 'sucursal'].map((k) => (mapa[k] === undefined || vacia(f[mapa[k]]) || diceTotal(f[mapa[k]]) ? null : f[mapa[k]])); }
  /** Cuántos renglones de arriba suma, y si son todos los que van. */
  function abarca(x) { const n = cuantosSuma(x); return { n, todo: n > 0 && (n === cuantos.get(x.moneda) || n === cuantosSin.get(x.moneda)) }; }
  /** Un total no se suma: se guarda con lo que lleva sumado el archivo, para saber qué abarca. */
  function deja(renglon, cifra, nombre, deQuien = [null, null], deOtraCosa = false, deUno = false) {
    const m = cifra.moneda, vanC = suma.get(m) ?? 0, l = cortes.get(m)?.son ?? [], desdeC = vanC - (l.at(-1)?.c ?? 0), suyaC = suya.m === m ? suya.c : 0, a = abarca(cifra), deUnCliente = !a.n && suyaC && suyaC === cifra.c;
    const tramoC = suyaC && Math.abs(cifra.c - suyaC) < Math.abs(cifra.c - desdeC) ? suyaC : desdeC;                 // lo que debía sumar: lo del último cliente, o todo desde el total anterior
    fuera.push({ renglon, ...cifra }); totales.push({ renglon, ...cifra, nombre, grupo: deQuien, de_otra_cosa: deOtraCosa, de_uno: deUno, ...a, ...(deUnCliente ? { n: suya.n } : {}), tramoC, deTramo: !a.n && !deUnCliente && l.length > 0 && (cuantos.get(m) ?? 0) > l.at(-1).n && Math.abs(cifra.c - tramoC) < Math.abs(cifra.c - vanC) }); corta(m);
  }
  /**
   * Qué es cada renglón que parece un total, con la regla que usan todas las apps, en totales.js. El total de todo el archivo decide lo que por su forma no es seguro.
   * Los totales que ya se sabe que son de un grupo, porque suman justo lo de ese grupo, no se le preguntan, salvo que sin ellos el archivo no cuadre.
   */
  function decide() {
    const fallo = new Map(), generales = new Map(), deGrupos = new Map();
    for (const m of new Set(totales.concat(vistos.filter((x) => x.dudoso)).map((x) => x.moneda))) {
      const datos = vistos.filter((x) => x.moneda === m), ultimoDato = datos.at(-1)?.renglon ?? 0, muchos = datos.filter((x) => x.dudoso && !x.que).length > 200, suyos = totales.filter((x) => x.moneda === m), parcial = (t) => t.deTramo || t.de_uno || (t.n > 0 && !(t.todo && t.renglon >= ultimoDato)), deGrupo = suyos.filter(parcial); deGrupos.set(m, deGrupo);
      const corre = (l) => {
        const van = [...datos, ...aparte.filter((x) => x.moneda === m), ...(l.length ? suyos : suyos.filter((t) => !parcial(t))).map((t) => ({ ...t, que: 'total', dudoso: true }))].sort((a, b) => a.renglon - b.renglon);
        const j = juzgaTotales(van.map((x) => ({ nombre: x.nombre, montos: [x.c / 100], grupo: x.grupo, folio: x.folio, ...(x.seguro || (muchos && x.dudoso && !x.que) ? { seguro: x.seguro ?? 'dato' } : !x.dudoso || SEGURO.has(x.nombre) ? {} : { pista: x.que ?? 'dato' }) }))); return { ...j, van };
      };
      let j = corre([]); if (j.cuadra === false && deGrupo.length && deGrupo.length <= 10) { const otro = corre(deGrupo); if (otro.cuadra) j = otro; }
      j.van.forEach((x, i) => { if (x.dudoso) fallo.set(x.renglon, j.renglones[i].es); });
      const g = j.cierres.filter((x) => x.general && !parcial(j.van[x.n]) && j.van[x.n].grupo.every((y) => y === null)).map((x) => j.van[x.n]).at(-1), otros = suyos.filter((t) => !parcial(t)); if (g) generales.set(m, g); else if (otros.length === 1 && otros[0].n && otros[0].nombre !== 'Subtotal') generales.set(m, otros[0]);          // «Muebles Roble Total», y suma todo
    }
    return { fallo, generales, deGrupos };
  }

  /** La suma contra el total de todo el archivo, cada moneda por su lado. Un subtotal no sirve para decir que cuadra. Si solo trae el total de cada grupo, entre todos deben sumar lo mismo. */
  function cierra({ totales: l, suma: por = new Map(), de: cuanto, corte = null, renglones: rs, ...mas }) {
    const todoC = cuanto ? sumaC(rs, cuanto) : null, control = [...new Set(l.map((t) => t.moneda))].map((m) => {
      const sumanC = por.get(m) ?? 0, iva = impuestos.get(m), suyos = l.filter((t) => t.moneda === m), conIva = iva && suyos.find((t) => Math.abs(t.c - sumanC - iva) <= 1), g = conIva || generales.get(m), bien = !conIva && g && (g.c === sumanC || (m === 'MXN' && g.c === todoC));
      const porGrupo = !g && suyos.length > 0 && suyos.every((t) => t.n) && sumaC(deGrupos.get(m) ?? [], (t) => t.c) === sumanC;
      return { moneda: m, dice: bien || porGrupo ? sumanC / 100 : g ? g.c / 100 : null, suman: sumanC / 100, cuadra: bien || porGrupo ? true : g ? false : null, ...(porGrupo ? { por_grupo: true } : {}), ...(conIva ? { impuestos: iva / 100 } : {}) };
    }).filter((x) => x.cuadra !== null && (x.cuadra || tipo === 'saldos' || tipo === 'pagadas'));
    const en = (m, x) => (m === 'MXN' ? pesosExactos(x) : `${pesosExactos(x).replace('$', m === 'USD' ? 'US$' : '$')}${m === 'USD' ? '' : ` ${ver.moneda(m)}`}`);
    for (const x of control) if (!x.cuadra) avisos.push(`Tu archivo dice que en total son ${en(x.moneda, x.dice)} y sus renglones suman ${en(x.moneda, x.suman)}. Hay ${en(x.moneda, Math.abs(cent(x.dice) - cent(x.suman)) / 100)} de diferencia.`);
    // El total de un grupo que no es la suma de sus renglones: ahí falta o sobra una factura. «Total vencido» no es de un grupo
    const sueltos = totales.filter((t) => !t.n && !t.de_otra_cosa && generales.get(t.moneda)?.renglon !== t.renglon && !impuestos.has(t.moneda));
    for (const t of sueltos.slice(0, 4)) avisos.push(t.tramoC ? `El total del renglón ${t.renglon} dice ${en(t.moneda, t.c / 100)}, pero los renglones que incluye suman ${en(t.moneda, t.tramoC / 100)}. Hay ${en(t.moneda, Math.abs(t.c - t.tramoC) / 100)} de diferencia.` : `El total del renglón ${t.renglon}, de ${en(t.moneda, t.c / 100)}, no es la suma de los renglones de arriba.`);
    if (sueltos.length > 4) avisos.push(`Hay otros ${sueltos.length - 4} totales que no coinciden con la suma de los renglones que incluyen.`);
    // El saldo que viene junto al nombre del cliente, arriba de sus facturas
    const mal = encabezados.filter((g) => g.dice !== (g.c ?? 0)); for (const g of mal.slice(0, 4)) avisos.push(`El cliente del renglón ${g.renglon} tiene un saldo de ${en(g.moneda, g.dice / 100)}, pero sus facturas suman ${en(g.moneda, (g.c ?? 0) / 100)}. Hay ${en(g.moneda, Math.abs(g.dice - (g.c ?? 0)) / 100)} de diferencia.`);
    if (mal.length > 4) avisos.push(`Hay otros ${mal.length - 4} clientes con un saldo que no coincide con la suma de sus facturas.`);
    const contados = vistos.filter((x) => x.que === null && (parecia?.get(x.renglon) === 'total' || (parecia?.get(x.renglon) === 'duda' && !x.lleno))); if (contados.length) avisos.push(`${contados.length === 1 ? `El renglón ${contados[0].renglon} parece un total` : `Los renglones ${enLista(contados.slice(0, 8).map((x) => String(x.renglon)))} parecen totales`}, pero sin ${contados.length === 1 ? 'él' : 'ellos'} tu archivo no cuadra. ${contados.length === 1 ? `Lo incluí, con ${en(contados[0].moneda, contados[0].c / 100)}` : 'Los incluí'}.`);
    for (const [m, c] of impuestos) avisos.push(`Tu archivo suma aparte ${en(m, c / 100)} de impuestos. Cada factura debe incluirlos. Saca el reporte con impuestos.`);
    if (tipo === 'saldos') avisos.push(...sinVencer(rs.filter((x) => x.folio && !x.fecha && !x.vence && x.dias_vencido === undefined && !dudas.some((y) => y.r === x)), rs, ver));
    if (fuera.length) avisos.push(loQueDejo(fuera, (m, c) => en(m, c / 100), por)); avisos.unshift(...lasDudas(dudas, (m, c) => en(m, c / 100)));
    const clientes = tipo === 'saldos' || tipo === 'pagadas' ? new Set(rs.map((x) => (x.numero ? `#${llano(x.numero).replace(/^0+(?=.)/, '')}` : normaNombre(x.cliente)))).size : null; if (clientes === 1 && rs.length >= 8) avisos.push(`Los ${rs.length} renglones quedaron a nombre de un solo cliente. Si no es así, revisa qué columna trae el nombre antes de cargarlo.`);
    return { ok: true, tipo, ...mas, ...(clientes ? { clientes } : {}), renglones: rs, saltados, suma: todoC === null ? null : todoC / 100, corte, control, total_del_archivo: control.find((x) => x.moneda === 'MXN')?.dice ?? null, cuadra: control.length ? control.every((x) => x.cuadra) : null, avisos };
  }
}

/** Las facturas con folio que no dicen cuándo vencen, si las demás sí. Se cargan, pero hace falta la fecha. */
function sinVencer(l, todas, ver) {
  if (!l.length || l.length === todas.length) return []; const uno = l.length === 1, van = l.slice(0, l.length > 5 ? 4 : 5).map((x) => ver.folio(x.folio));
  return [`${uno ? `La factura ${van[0]}, de` : `${l.length} facturas, por`} ${pesosExactos(sumaC(l, (x) => cent(x.saldo)) / 100)}, no ${uno ? 'trae' : 'traen'} fecha ni vencimiento${uno ? '' : `: ${enLista([...van, ...(l.length > van.length ? [`${l.length - van.length} más`] : [])])}`}. ${uno ? 'La incluí y la tomo como vencida desde el día del corte' : 'Las incluí y las tomo como vencidas desde el día del corte'}. Vuelve a sacar tu reporte con ${uno ? 'su fecha' : 'sus fechas'} de vencimiento.`];
}

const porMoneda = (l, junta) => [...new Set(l.filter((x) => x.moneda).map((x) => x.moneda))].map((m) => [m, junta(l.filter((x) => x.moneda === m).map((x) => x.c))]);
/** Los totales no se cuentan, y se dice cuáles son y de cuánto. Con muchos, si uno es el de todo el archivo se dice ese: sumarlo con los demás contaría lo mismo dos veces. */
function loQueDejo(l, en, suma) {
  const son = l.every((x) => x.impuesto) ? 'impuestos' : l.some((x) => x.impuesto) ? 'totales o impuestos' : 'totales';
  if (l.length === 1) return `Dejé fuera el renglón ${l[0].renglon}${l[0].moneda ? `, de ${en(l[0].moneda, l[0].c)},` : ''} porque es un ${l[0].impuesto ? 'impuesto' : 'total'}.`;
  if (l.length <= 4) return `Dejé fuera ${l.length} renglones porque son ${son}: ${enLista(l.map((x) => `el ${x.renglon}${x.moneda ? ` (${en(x.moneda, x.c)})` : ''}`))}.`;
  const deTodo = l.some((x) => x.moneda && x.c === suma.get(x.moneda)), cifras = porMoneda(l, (c) => (deTodo ? Math.max(...c) : c.reduce((s, y) => s + y, 0))).map(([m, c]) => en(m, c));
  return `Dejé fuera ${l.length} renglones porque son ${son}.${!cifras.length ? '' : deTodo ? ` El mayor es de ${enLista(cifras)}.` : ` Juntos suman ${enLista(cifras)}.`}`;
}
/** Lo que puede ser un total o un cliente se incluye, y se avisa. */
function lasDudas(l, en) {
  if (l.length <= 4) return l.map((x) => `El renglón ${x.renglon} ${x.dice ? `dice «${x.dice}» y no sé si es un total` : 'puede ser un total'}. Lo incluí${x.moneda ? `, con ${en(x.moneda, x.c)}` : ''}. Si es un total, bórralo del archivo.`);
  const cifras = porMoneda(l, (c) => c.reduce((s, y) => s + y, 0)).map(([m, c]) => en(m, c)); const van = l.length > 9 ? 8 : l.length; return [`Hay ${l.length} renglones que dicen «Total» y no sé si son totales: ${enLista([...l.slice(0, van).map((x) => String(x.renglon)), ...(van < l.length ? [`${l.length - van} más`] : [])])}. Los incluí${cifras.length ? ` y suman ${enLista(cifras)}` : ''}. Borra del archivo los que sí sean totales.`];
}

/** El cliente que encabeza sus facturas: «0103 | EMPACADORA GUAYABO», «Cliente: 0045 - Muebles Roble» → { numero, cliente } */
function quienEs(llenas, dicho) {
  const l = llenas.map((x) => x.replace(/^\s*(cliente|cte|clave|nombre|raz[oó]n social)\s*[:.]\s*/i, '').trim()).filter((x) => x && !/^(cliente|cte|clave|nombre|raz[oó]n social)$/i.test(x)), i = vacia(dicho) ? l.findIndex((x) => /[a-záéíóúñ]{3}/i.test(x)) : l.findIndex((x) => x === dicho.trim()), n = i < 0 ? l.findIndex((x) => /[a-záéíóúñ]/i.test(x)) : i; if (n < 0) return null;
  const pegada = /^([A-Z]{0,3}-?\d{2,})\s*[-–:|]?\s+/.exec(l[n])?.[1], suelta = l.slice(0, n).reverse().find((x) => /^[A-Z]{0,3}-?\d{1,10}$/i.test(x)), numero = pegada ?? suelta; return { cliente: limpiaNombre(l[n]), ...(numero ? { numero } : {}) };
}
/** «Cliente: 0045 - Muebles Roble» → «Muebles Roble» */
const limpiaNombre = (x) => String(x).trim().replace(/^cliente\s*[:.]\s*/i, '').replace(/^[A-Z]{0,3}-?\d{2,}\s*[-–:|]?\s+(?=\S{3})/, '').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- lo que no son saldos

const sinVacios = (r) => Object.fromEntries(Object.entries(r).filter(([, x]) => x !== undefined && x !== null && x !== ''));
/** Agrega o corrige clientes, reconociéndolos por su nombre o por su número. */
export function meteClientes(datos, filas, ver = A_LA_VISTA) {
  const clientes = [...(datos.clientes ?? [])], busca = buscaCliente(clientes, filas); let nuevos = 0, corregidos = 0, sinTope = 0; const tocados = new Set();
  for (const { cliente, con_abogado, ...r } of filas) {
    if (r.limite === 0) { delete r.limite; sinTope += 1; }
    const mas = { ...sinVacios(r), ...(con_abogado === undefined ? {} : { con_abogado: /^(s|si|x|1|true|verdadero)$/.test(llano(con_abogado)) }) }, id = busca({ cliente, numero: r.numero }), i = id === null ? -1 : clientes.findIndex((c) => c.id === id);
    if (i < 0) { const c = busca.nuevo({ cliente, ...mas }); clientes.push(c); tocados.add(c.id); nuevos += 1; continue; }
    tocados.add(id); const antes = normaNombre(clientes[i].nombre), completo = (antes.length >= 20 && normaNombre(cliente).startsWith(antes)) || /^CLIENTE NUMERO /.test(antes) ? { nombre: cliente } : {}; clientes[i] = { ...clientes[i], ...mas, ...completo }; corregidos += 1;       // el sistema lo cortaba en el otro reporte
  }
  const son = clientes.filter((c) => tocados.has(c.id)), faltan = [['telefono', 'teléfono'], ['plazo', 'días de plazo']].map(([k, que]) => [que, son.filter((c) => c[k] === undefined || c[k] === null || c[k] === '')]).filter(([, l]) => l.length);      // el límite en ceros ya se dice aparte
  return { datos: { ...datos, clientes }, nuevos, corregidos, avisos: [...diceParecidos(busca.parecidos, ver), ...faltan.map(([que, l]) => (l.length === son.length ? `Ninguno trae ${que}.` : `${plural(l.length, 'cliente no trae', 'clientes no traen')} ${que}${ver.nombres ? `: ${enLista(l.slice(0, 5).map((c) => c.nombre))}${l.length > 5 ? ` y ${l.length - 5} más` : ''}` : ''}.`)), ...(sinTope ? [`${plural(sinTope, 'cliente trae', 'clientes traen')} el límite de crédito en ceros y ${sinTope === 1 ? 'quedó' : 'quedaron'} sin límite.`] : [])] };
}

/**
 * Lo que ya se cobró: de ahí sale a cuántos días paga cada quien. Una factura cobrada en partes conserva cada pago con su fecha, y cargar dos veces el mismo archivo no los repite.
 * Con las facturas que ya conocía hace lo que toca: cierra las que estaban «por revisar», resta los cobros posteriores al corte de los saldos y pone la fecha exacta de los que se habían deducido.
 */
export function metePagadas(datos, filas, ver = A_LA_VISTA) {
  const clientes = [...(datos.clientes ?? [])], busca = buscaCliente(clientes, filas), facturas = (datos.facturas ?? []).map((f) => ({ ...f })), abonos = (datos.abonos ?? []).map((a) => ({ ...a })), ids = new Set(facturas.map((f) => f.id)), por = new Map(), ya = new Map(), suyos = new Map(), cobros = new Map();
  let nuevas = 0, repetidas = 0, partes = 0, cerradas = 0, descontadas = 0, contradicen = 0, sinMonto = 0;
  for (const f of facturas) por.set(f.folio ? `${normaFolio(f.folio)}@${f.cliente}` : f.id, f);
  const llaveDe = (a) => `${a.factura}|${a.fecha}|${cent(a.monto)}`; for (const a of abonos) { ya.set(llaveDe(a), (ya.get(llaveDe(a)) ?? 0) + 1); if (suyos.has(a.factura)) suyos.get(a.factura).push(a); else suyos.set(a.factura, [a]); }
  const pone = (f, r, mas) => { const l = suyos.get(f.id) ?? []; suyos.set(f.id, l); const n = l.length, a = { id: n ? `p-${f.id}-${n + 1}` : `p-${f.id}`, factura: f.id, fecha: r.pagada, monto: r.importe, origen: 'archivo', de_cobradas: true, ...mas }; abonos.push(a); l.push(a); };
  filas.forEach((r, i) => {
    if (cent(r.importe) <= 0) { sinMonto += 1; return; }                                     // una devolución no es un pago del cliente
    let c = busca(r); if (c === null) { const x = busca.nuevo(sinVacios({ cliente: r.cliente, numero: r.numero })); clientes.push(x); c = x.id; }
    const folio = r.folio ? String(r.folio).trim() : null, llave = folio ? `${normaFolio(folio)}@${c}` : `pagada-${c}|${r.fecha ?? r.vence ?? ''}|${cent(r.importe)}|${r.pagada}`, f = por.get(llave);
    if (!f) {
      let id = folio ? normaFolio(folio) : llave; if (ids.has(id)) id = `${id}@${c}-${i}`; ids.add(id); const plazo = clientes.find((x) => x.id === c).plazo;
      const x = { id, folio, cliente: c, fecha: r.fecha ?? null, vence: r.vence ?? (r.fecha && plazo != null ? aFecha(aDia(r.fecha) + plazo) : r.fecha ?? r.pagada), importe: r.importe, saldo: 0, estado: 'pagada', pagada: r.pagada, ...(r.moneda ? { moneda: r.moneda, cambio: r.cambio } : {}) };
      facturas.push(x); por.set(llave, x); pone(x, r); nuevas += 1; return;
    }
    const k = `${f.id}|${r.pagada}|${cent(r.importe)}`, veces = ya.get(k) ?? 0; if (veces) { ya.set(k, veces - 1); repetidas += 1; return; }
    const previos = suyos.get(f.id) ?? [], pagadoC = sumaC(previos, (a) => cent(a.monto));
    if (f.estado === 'por_revisar') cobros.set(f.id, [...(cobros.get(f.id) ?? []), r]);
    else if (f.estado === 'abierta') {
      const corte = f.corte ?? datos.corte ?? null, debeC = cent(f.saldo) - sumaC(previos.filter((a) => seResta(a, corte)), (a) => cent(a.monto));
      if (corte !== null && r.pagada > corte) { if (debeC <= 0) { repetidas += 1; return; } pone(f, { ...r, importe: Math.min(cent(r.importe), debeC) / 100 }, { origen: 'capturado', de_cobradas: undefined }); descontadas += 1; }      // los saldos todavía no lo traen
      else if (cent(f.importe) >= cent(f.saldo) + pagadoC + cent(r.importe)) { pone(f, r); partes += 1; }                                                                                       // ya se pagó una parte: el saldo ya la descontó
      else contradicen += 1;
    } else if (f.estado === 'pagada' && previos.length && previos.every((a) => a.de_cobradas)) { pone(f, r); f.importe = (cent(f.importe) + cent(r.importe)) / 100; if (r.pagada > f.pagada) f.pagada = r.pagada; partes += 1; }       // otra parte de la misma factura
    else { const a = previos.find((x) => x.desde && r.pagada > x.desde && r.pagada <= x.fecha && cent(x.monto) === cent(r.importe)); if (a) { a.fecha = r.pagada; delete a.desde; if (f.pagada) f.pagada = r.pagada; } repetidas += 1; }          // se había deducido de los saldos
  });
  let sal = { ...datos, clientes, facturas, abonos: abonos.map(({ de_cobradas, ...a }) => (de_cobradas ? { ...a, de_cobradas } : a)) };
  for (const [factura, l] of cobros) { const f = facturas.find((x) => x.id === factura); if (sumaC(l, (x) => cent(x.importe)) < cent(f.saldo)) continue; const r = cierraRevision(sal, { factura, decision: 'pagada', fecha: l.map((x) => x.pagada).sort().at(-1) }); if (r.ok) { sal = r.datos; cerradas += 1; } }
  const avisos = [...diceParecidos(busca.parecidos, ver)];
  if (cerradas) avisos.push(`${plural(cerradas, 'factura que faltaba revisar aparece pagada y se cerró', 'facturas que faltaba revisar aparecen pagadas y se cerraron')} con su fecha.`);
  if (descontadas) avisos.push(`${plural(descontadas, 'cobro es posterior', 'cobros son posteriores')} a tus saldos y ya se ${descontadas === 1 ? 'restó' : 'restaron'}.`);
  if (contradicen) avisos.push(`${plural(contradicen, 'cobro es de una factura', 'cobros son de facturas')} que tus saldos traen sin pagar. Mandan los saldos: pregunta en Finanzas.`);
  if (sinMonto) avisos.push(`${plural(sinMonto, 'renglón viene', 'renglones vienen')} en ceros o en contra y no se ${sinMonto === 1 ? 'contó' : 'contaron'} como pago.`);
  return { datos: sal, nuevas, repetidas, en_partes: partes, cerradas, descontadas, avisos };
}
