// «Mis archivos»: la persona carga lo que exporta de su sistema, ve qué entendió la app, corrige una columna si hace falta y dice qué pasó con las facturas que ya no vienen.
// El archivo se abre aquí, en el navegador, y se guarda en la carpeta de la persona. No sale de su computadora.
import * as v from './piezas/componentes.js';
import { abreTabla } from '../motor/tabla.js';
import { TABLAS } from '../motor/carga.js';
import { POR_DIA, aDia, aFecha, cuando, enLista, fechaLarga, mayuscula, pesos, pesosExactos, plural } from '../motor/logica.js';

const { crea, b } = v;
const TIPOS = {
  saldos: { nombre: 'Lo que te deben', corto: 'los saldos', icono: 'cobranza', trae: 'Un renglón por factura: cliente, folio, fecha, vencimiento y saldo. Suele llamarse «antigüedad de saldos».', sirve: 'Con este ya puedes empezar. Cárgalo cada lunes.' },
  clientes: { nombre: 'Tus clientes', corto: 'tus clientes', icono: 'clientes', trae: 'Cliente, días de crédito, límite, quién paga, su teléfono y su vendedor.', sirve: 'Con él sabes a quién llamarle y quién ya se pasó de su límite.' },
  pagadas: { nombre: 'Lo que ya te pagaron', corto: 'las facturas pagadas', icono: 'dinero', trae: 'Las facturas pagadas en los últimos 12 meses: cliente, folio, vencimiento, fecha de pago e importe.', sirve: 'De ahí sale cuánto tarda en pagar cada cliente. Sin él, la app usa solo su vencimiento.' },
};
const ORDEN = Object.keys(TIPOS);
const CAMPO = { cliente: 'Cliente', numero: 'Número de cliente', folio: 'Folio de la factura', serie: 'Serie', fecha: 'Fecha', vence: 'Vencimiento', dias_vencido: 'Días de vencido', por_vencer: 'Días por vencer', plazo: 'Días de crédito', importe: 'Importe', saldo: 'Saldo', moneda: 'Moneda', tipo_cambio: 'Tipo de cambio', vendedor: 'Vendedor', sucursal: 'Sucursal', limite: 'Límite de crédito', contacto: 'Quién paga', puesto: 'Su puesto', telefono: 'Teléfono', correo: 'Correo', ciudad: 'Ciudad', con_abogado: 'Está con abogado', lo_ve: 'Lo ve otra persona', pagada: 'Fecha de pago', monto: 'Monto', condicion: 'Crédito o contado' };
const DEJA = { cliente: 'su nombre', saldo: 'lo que falta de pagar', importe: 'de cuánto es la factura', limite: 'lo más que le fías' };
const hoja = (o) => v.abreHoja({ imagen: 'documento', ...o });

/** La primera vez: el nombre de la empresa y nada más. */
export function empieza(c) {
  let nombre = '', firma = '';
  const pide = (mal = {}) => crea('main.v-contenido', { id: 'contenido', estilo: { maxWidth: '620px', margin: '0 auto', padding: '28px 16px' } }, v.frase({ titulo: 'Arma tu cobranza', texto: 'Primero dime cómo se llama tu empresa. Luego cargas la lista de lo que te deben.' }), v.panel({}, crea('div.v-pila', null,
    v.campo({ nombre: 'Tu empresa', valor: nombre, error: mal.nombre, alCambiar: (t) => { nombre = t; } }), v.campo({ nombre: 'Quién firma los mensajes', valor: firma, ayuda: 'Es el nombre que va al final de los mensajes a tus clientes. Lo puedes dejar para después.', alCambiar: (t) => { firma = t; } }),
    v.boton({ texto: 'Seguir', icono: 'si', tipo: 'fuerte', alTocar: () => (nombre.trim() ? c.conAviso(async () => { await c.pide('/empieza', { nombre, firma }); location.hash = c.liga('archivos'); }) : vuelve({ nombre: 'Escribe el nombre de tu empresa.' })) }))));
  let nodo = null; const vuelve = (mal) => { const otra = pide(mal); nodo.replaceWith(otra); nodo = otra; }; nodo = pide(); return nodo;
}

/** El total general que trae el archivo de saldos, si sus renglones no suman lo mismo. */
const noCuadra = (S) => (S.datos.archivo?.control ?? []).find((x) => !x.cuadra);
const cuantosSaldos = (S) => { const a = S.datos.archivo; return a ? `${plural(S.datos.cargas?.saldos?.renglones ?? a.leidos, 'factura', 'facturas')} por ${pesos(a.suma)}, ${cuando(a.corte, S.hoy).replace(/^el /, 'al cierre del ').replace(/^(ayer|hoy)$/, 'al cierre de $1')}${noCuadra(S) ? '. No cuadra con el total general de tu archivo' : ''}` : null; };
function estado(tipo, S) {
  const x = S.datos.cargas?.[tipo]; if (tipo === 'saldos') return cuantosSaldos(S); if (!x) return null;
  const n = { clientes: () => plural(S.datos.clientes.length, 'cliente', 'clientes'), pagadas: () => plural(x.renglones, 'pago', 'pagos') }[tipo]();
  return `${n}. Lo cargaste ${cuando(x.fecha, S.hoy)}`;
}
/** Lo que ya le toca renovar: saldos de más de siete días, o lo demás de más de cuatro semanas. */
function vencio(tipo, S) {
  const H = aDia(S.hoy), d = S.datos; if (tipo === 'saldos') return d.cargado && H - aDia(d.cargado) >= 7; if (tipo === 'pagadas') return d.cargas?.[tipo] && H - aDia(d.cargas[tipo].fecha) >= 28; return false;
}

export function archivos(e, c) {
  const { S } = c, d = S.datos, primera = !d.cargado, faltan = ORDEN.filter((t) => t !== 'saldos' && !d.cargas?.[t]), viejos = ORDEN.filter((t) => vencio(t, S)), rev = S.por_revisar ?? [], bajas = S.bajas ?? [];
  const titulo = primera ? 'Carga la lista de lo que te deben' : vencio('saldos', S) ? `Tus saldos son de hace ${aDia(S.hoy) - aDia(d.cargado)} días. Carga los de esta semana` : rev.length ? `${plural(rev.length, 'factura ya no vino', 'facturas ya no vinieron')} en tu archivo. Dime qué pasó con ${rev.length === 1 ? 'ella' : 'ellas'}` : viejos.length ? `Ya toca renovar ${enLista(viejos.map((t) => TIPOS[t].corto))}` : faltan.length ? `Te ${faltan.length === 1 ? 'falta' : 'faltan'} ${enLista(faltan.map((t) => TIPOS[t].corto))}` : 'Tus archivos están al día';
  return [
    v.frase({ titulo, texto: primera ? 'Con esa lista ya sale a quién buscar hoy. Expórtala de tu sistema en Excel o en CSV y escógela aquí. No sale de tu computadora.' : 'Los saldos se cargan cada lunes, antes de empezar a llamar. Lo que anotaste se queda.', acciones: v.boton({ texto: 'Cargar los saldos', icono: 'sube', tipo: 'fuerte', foco: 'carga-saldos', alTocar: () => carga('saldos', c) }) }),
    v.rejilla('mitades',
      crea('div.v-pila', null,
        v.panel({ titulo: 'Tus archivos', sub: primera ? 'El primero es el único que hace falta para empezar' : null }, v.opciones(ORDEN.map((t) => ({ texto: TIPOS[t].nombre, nota: [estado(t, S) ?? TIPOS[t].sirve, vencio(t, S) && t !== 'saldos' && 'Ya toca renovarlo'].filter(Boolean).join('. ').replace(/\.\./g, '.'), icono: estado(t, S) && !vencio(t, S) && !(t === 'saldos' && noCuadra(S)) ? 'si' : TIPOS[t].icono, alTocar: () => carga(t, c) }))), d.cargas?.pagos && crea('p.v-nota', null, 'Los pagos de tu empresa que habías cargado siguen guardados. Cobranza ya no los usa: si el dinero alcanza lo ve quien lleva la tesorería.')),
        !primera && ajustes(c)),
      !primera && crea('div.v-pila', null,
        rev.length > 0 && v.lista({ titulo: 'Ya no vinieron en tu archivo', sub: `Suman ${pesos(rev.reduce((s, f) => s + Math.round(f.monto * 100), 0) / 100)}. Mientras no digas qué pasó, no se cuentan como cobro ni como deuda.`, compacta: true, limite: 12, filas: rev.map((f) => ({ id: f.factura, nombre: f.nombre, monto: pesos(f.monto), contexto: `${f.folio ? `Factura ${f.folio}` : 'Sin folio'}${aDia(f.vence) === null ? '' : `, ${aDia(f.vence) < aDia(S.hoy) ? 'venció' : 'vence'} ${cuando(f.vence, S.hoy)}`}`, alTocar: () => quePaso([f], c), punta: true })) }),
        rev.length > 1 && v.boton({ texto: `Las ${rev.length} se pagaron`, icono: 'si', tipo: 'verde', alTocar: () => cierra(rev, 'pagada', c) }),
        bajas.length > 0 && v.lista({ titulo: 'Bajó su saldo sin que anotaras un pago', sub: 'La app lo contó como cobro. Si le hiciste una nota de crédito, dilo aquí.', compacta: true, limite: 8, filas: bajas.map((x) => ({ id: x.abono, nombre: x.nombre, monto: pesos(x.monto), contexto: x.folio ? `Factura ${x.folio}` : 'Sin folio', alTocar: () => fueNota(x, c), punta: true })) }),
        !rev.length && !bajas.length && v.panel({}, v.vacio({ icono: 'si', titulo: 'No hay nada que aclarar', texto: 'Cuando una factura deje de venir en tu archivo, aquí te pregunto si se pagó.' })))),
  ];
}

/** El renglón de arriba de «Hoy», solo cuando hay algo que hacer con los archivos. */
export function avisoDeArchivos(e, c) {
  const { S } = c, rev = S.por_revisar ?? [], viejo = vencio('saldos', S); if (!viejo && !rev.length) return null;
  return v.consejo({ tono: 'cuidado', titulo: viejo ? `Tus saldos son de hace ${aDia(S.hoy) - aDia(S.datos.cargado)} días` : `${plural(rev.length, 'factura ya no vino', 'facturas ya no vinieron')} en tu archivo`, texto: viejo ? 'Carga los de esta semana antes de llamar, para no cobrarle a quien ya pagó.' : `Suman ${pesos(rev.reduce((s, f) => s + Math.round(f.monto * 100), 0) / 100)}. Dime si se pagaron.`, lado: v.boton({ texto: viejo ? 'Cargar los saldos' : 'Revisarlas', chico: true, href: viejo ? null : c.liga('archivos'), alTocar: viejo ? () => carga('saldos', c) : null }) });
}

// ---------------------------------------------------------------- lo que ya no vino y lo que bajó
const cierra = (l, decision, c, fecha = null) => c.conAviso(async () => { await c.pide('/revision', { facturas: l.map((f) => f.factura), decision, fecha }); v.cierraHoja(); v.aviso(decision === 'pagada' ? (l.length === 1 ? 'Quedó pagada' : `Quedaron pagadas ${l.length} facturas`) : decision === 'cancelada' ? 'Ya no se cuenta' : 'Se sigue cobrando', { tono: 'bien', deshacer: () => c.conAviso(() => c.pide('/deshaz', {})) }); });
function quePaso([f], c) {
  hoja({ titulo: `¿Qué pasó con ${f.folio ? `la factura ${f.folio}` : 'esta factura'}?`, sub: `${f.nombre}. Debía ${pesosExactos(f.monto)}`, cuerpo: v.panel({}, v.opciones([
    { texto: 'Se pagó', nota: 'Cuenta como cobro', icono: 'dinero', alTocar: () => cierra([f], 'pagada', c) }, { texto: 'Se canceló o le hiciste una nota de crédito', nota: 'Deja de contarse, sin ser un cobro', icono: 'no', alTocar: () => cierra([f], 'cancelada', c) }, { texto: 'Todavía la debe', nota: 'El archivo no la trajo, pero la sigues cobrando', icono: 'reloj', alTocar: () => cierra([f], 'sigue_abierta', c) }])) });
}
function fueNota(x, c) {
  hoja({ titulo: `¿Por qué bajó ${x.folio ? `la factura ${x.folio}` : 'esta factura'}?`, sub: `${x.nombre}. Bajó ${pesosExactos(x.monto)}`, cuerpo: v.panel({}, v.opciones([
    { texto: 'Pagó una parte', nota: 'Así quedó anotado', icono: 'dinero', alTocar: () => v.cierraHoja() }, { texto: 'Le hiciste una nota de crédito', nota: 'Ya no se cuenta como cobro ni como promesa cumplida', icono: 'no', alTocar: () => c.conAviso(async () => { await c.pide('/nota', { abono: x.abono, si: true }); v.cierraHoja(); v.aviso('Ya no se cuenta como cobro', { tono: 'bien', deshacer: () => c.conAviso(() => c.pide('/deshaz', {})) }); }) }])) });
}

// ---------------------------------------------------------------- cómo trabaja la app
function ajustes(c) {
  const { S } = c, a = S.datos.ajustes ?? {}, abre = () => {
    const x = { nombre: S.datos.empresa.nombre, firma: S.datos.empresa.firma ?? '', por_dia: String(a.por_dia ?? POR_DIA), ve: S.permisos.nombres }, era = { ...x };
    const h = hoja({ titulo: 'Cómo trabaja tu app', cuerpo: v.panel({}, crea('div.v-pila', null,
      v.campo({ nombre: 'Tu empresa', valor: x.nombre, alCambiar: (t) => { x.nombre = t; } }), v.campo({ nombre: 'Quién firma los mensajes', valor: x.firma, alCambiar: (t) => { x.firma = t; } }),
      v.campo({ nombre: 'A cuántos clientes alcanzas a buscar al día', tipo: 'number', valor: x.por_dia, alCambiar: (t) => { x.por_dia = t; } }),
      v.interruptor({ texto: 'Mi IA puede ver los nombres de mis clientes', nota: 'Apagado, cuando tu IA consulta tu cobranza ve «Cliente 14» en lugar del nombre. Tú siempre ves los nombres.', prendido: x.ve, alCambiar: (si) => { x.ve = si; } }))),
    botones: [v.boton({ texto: 'Guardar', icono: 'si', tipo: 'verde', alTocar: () => c.conAviso(async () => { if (['nombre', 'firma', 'por_dia'].some((k) => x[k] !== era[k])) await c.pide('/ajusta', { nombre: x.nombre, firma: x.firma, por_dia: Number(x.por_dia) }); if (x.ve !== era.ve) await c.pide('/permiso', { nombres: x.ve }); h.cierra(); v.aviso('Guardado', { tono: 'bien' }); }) })] });
  };
  return v.panel({ titulo: 'Cómo trabaja tu app', lado: v.enlace({ texto: 'Cambiar', icono: 'edita', alTocar: abre }) }, v.datos([{ nombre: 'Al día buscas a', valor: `${a.por_dia ?? POR_DIA} clientes` }, { nombre: 'Tu IA ve los nombres', valor: S.permisos.nombres ? 'Sí' : 'No' }]),
    S.respaldos > 0 && crea('div.cob-ligas', null, v.enlace({ texto: 'Deshacer el último cambio', icono: 'reinicia', alTocar: () => { const h = hoja({ titulo: '¿Deshacer el último cambio?', sub: 'Tus datos quedan como estaban antes de lo último que anotaste o cargaste', cuerpo: v.panel({}, crea('p', null, 'Cada cambio guarda un respaldo, así que puedes deshacer varias veces para regresar más atrás. Lo que deshagas queda en respaldos/cobranza, pero no puedes recuperarlo desde aquí.')), botones: [v.boton({ texto: 'No', alTocar: () => h.cierra() }), v.boton({ texto: 'Sí, deshacer', icono: 'reinicia', tipo: 'fuerte', alTocar: () => c.conAviso(async () => { await c.pide('/deshaz', {}); h.cierra(); v.aviso('Quedó como antes'); }) })] }); } })));
}

// ---------------------------------------------------------------- cargar un archivo
/** Escoger, revisar y cargar. Nada se guarda hasta que la persona toca «Cargarlo». */
export function carga(tipo, c) {
  const T = TIPOS[tipo], { S } = c, h = hoja({ titulo: T.nombre, sub: 'Se queda en tu computadora' }), x = { archivo: null, contenido: null, mapa: {}, cambio: {}, hoja: null, corte: null, r: null };
  const pide = (mal) => {
    const abre = async (f) => { if (!f) return; h.pon({ sub: f.name, cuerpo: v.espera(4, 'Leyendo') }); try { const t = await abreTabla(new Uint8Array(await f.arrayBuffer())); if (!t.ok) return pide(t.texto); Object.assign(x, { archivo: f.name, contenido: t, mapa: {}, cambio: {}, hoja: null, corte: null }); await lee(); } catch (e) { console.error(e); pide(e.propio ? e.message : 'No pude abrir ese archivo. Guárdalo otra vez en Excel o en CSV y vuelve a escogerlo.'); } };
    const suelta = crea('label.a-suelta', null, crea('input', { type: 'file', accept: '.xlsx,.csv,.txt,.tsv,.xls', onchange: (ev) => abre(ev.target.files[0]) }), b('Escoge tu archivo'), crea('small', null, 'Excel (.xlsx) o CSV. También lo puedes soltar aquí.'));
    for (const [ev, si] of [['dragover', true], ['dragleave', false], ['drop', false]]) suelta.addEventListener(ev, (y) => { y.preventDefault(); if (si) suelta.dataset.encima = ''; else delete suelta.dataset.encima; if (ev === 'drop') abre(y.dataTransfer.files[0]); });
    h.pon({ titulo: T.nombre, sub: 'Se queda en tu computadora', cuerpo: [mal && v.consejo({ titulo: mal, tono: 'mal' }), suelta, v.panel({ titulo: 'Qué debe traer' }, crea('p', null, T.trae), crea('p.v-nota', null, `${T.sirve} No importa cómo se llamen las columnas: la app las reconoce y tú las corriges si se equivoca.`))].filter(Boolean) });
  };
  const lee = async () => { const r = await c.pide('/lee', { tipo, archivo: x.archivo, contenido: x.contenido, mapa: x.mapa, cambio: x.cambio, hoja: x.hoja }); x.r = r; if (tipo === 'saldos') x.corte ??= r.corte ?? S.datos.corte_propuesto ?? aFecha(aDia(S.hoy) - 1); revisa(); };
  const otraVez = async () => { try { await lee(); } catch (e) { v.aviso(e.message, { tono: 'mal' }); } };

  /** Los controles para decir qué columna es cada dato. Las que pide el archivo van primero. */
  function columnas(r, abierta) {
    const pide_ = TABLAS[tipo].pide, campos = Object.keys(TABLAS[tipo].columnas).filter((k) => !['serie', 'por_vencer'].includes(k)), todas = [...new Set([...(r.columnas ?? []), ...Object.values(r.mapa ?? {}), ...(r.sin_usar ?? []), ...(r.saldo_de ?? [])])].filter((y) => String(y).trim());
    const fila = (k) => { const suya = r.mapa?.[k] ?? '', falta = r.faltan?.includes(k); return crea('label', { datos: { falta: falta ? '' : null } }, crea('span', null, CAMPO[k] ?? k, DEJA[k] && crea('small', null, DEJA[k])), crea('select', { onchange: (ev) => { const t = ev.target.value; for (const q of Object.keys(x.mapa)) if (x.mapa[q] === t) delete x.mapa[q]; x.mapa[k] = t || null; otraVez(); } }, crea('option', { value: '', selected: !suya }, r.saldo_de && k === 'saldo' ? 'Se suman sus columnas' : falta ? 'Escoge la columna' : 'No viene'), todas.map((y) => crea('option', { value: y, selected: y === suya }, y)))); };
    const van = [...pide_, ...campos.filter((k) => !pide_.includes(k) && (r.mapa?.[k] || k in x.mapa || r.falta === 'detalle' && ['folio', 'vence', 'fecha'].includes(k)))], demas = campos.filter((k) => !van.includes(k));
    const mas = crea('div.a-columnas', { hidden: true }, demas.map(fila));
    return v.panel({ titulo: abierta ? '¿Qué columna es cada dato?' : 'Qué columna tomé para cada dato', sub: abierta ? null : 'Si alguna no es, cámbiala. La próxima vez la recuerdo.' }, crea('div.a-columnas', null, van.map(fila)), demas.length > 0 && crea('div.cob-ligas', null, v.enlace({ texto: 'Ver los demás datos', icono: 'mas', alTocar: (ev) => { mas.hidden = false; ev.currentTarget.remove(); } })), mas);
  }
  function revisa() {
    const r = x.r, hojas = x.contenido.hojas.filter((y) => y.nombre), cualHoja = hojas.length > 1 && v.panel({ titulo: 'Qué hoja del Excel leo' }, crea('select.a-escoge', { 'aria-label': 'Hoja del Excel', onchange: (ev) => { x.hoja = ev.target.value || null; x.mapa = {}; otraVez(); } }, hojas.map((y) => crea('option', { value: y.nombre, selected: y.nombre === (x.hoja ?? r.como?.hoja) || (!x.hoja && !r.como?.hoja && r.avisos?.some((a) => a.includes(`se leyó «${y.nombre}»`))) }, y.nombre))));
    const otro = v.boton({ texto: 'Escoger otro', alTocar: () => pide() });
    if (!r.ok) return h.pon({ titulo: 'Todavía no lo entiendo', sub: x.archivo, regresar: () => pide(), cuerpo: [v.consejo({ titulo: r.texto.replace(/ (Dímelo|dime) con «mapa».?/i, ''), tono: 'cuidado' }), cualHoja, r.columnas?.length > 0 && columnas(r, true)].filter(Boolean), botones: [otro] });
    const mon = [...new Set((r.saltados ?? []).map((s) => /^Viene en (\w+)$/.exec(s.por)?.[1]).filter(Boolean))], negadas = Object.keys(x.cambio), otras = (r.saltados ?? []).filter((s) => !/^Viene en /.test(s.por)), ctl = r.control?.find((y) => !y.cuadra), fuera = (r.avisos ?? []).find((a) => /^Dejé fuera/.test(a)), avisos = (r.avisos ?? []).filter((a) => !/^El Excel trae|^Dejé fuera|renglones? se salt|no se sumaron a los pesos|Tu archivo dice que en total/.test(a) && !(ctl?.impuestos && /^Tu archivo suma aparte/.test(a))).map((a) => a.replace(/ (Dímela|dímela|Dímelo) con «mapa».?/, ' Cámbiala abajo.'));
    const cuantos = plural(r.renglones, { saldos: 'factura', clientes: 'cliente', pagadas: 'pago' }[tipo], { saldos: 'facturas', clientes: 'clientes', pagadas: 'pagos' }[tipo]);
    h.pon({ titulo: 'Esto entendí', sub: x.archivo, regresar: () => pide(), cuerpo: [
      v.panel({}, crea('p.a-suma', null, r.suma === null || r.suma === undefined ? cuantos : `${cuantos}${r.clientes ? ` de ${plural(r.clientes, 'cliente', 'clientes')}` : ''}, suman ${pesosExactos(r.suma)}`), crea('p.v-nota', null, r.control?.some((y) => y.por_grupo) ? 'Coincide con la suma de los subtotales de tu archivo.' : r.cuadra === true ? 'Es lo mismo que dice el total de tu archivo.' : r.cuadra === false ? '' : r.suma === null || r.suma === undefined ? 'Compara el número con tu archivo.' : 'Tu archivo no trae un total general. Compara esta suma con la de tu sistema.'), fuera && crea('p.v-nota', null, fuera)),
      ctl && v.consejo({ titulo: `El total de tu archivo es ${pesosExactos(ctl.dice)}, y sus renglones suman ${pesosExactos(ctl.suman)}`, texto: ctl.impuestos ? `La diferencia son ${pesosExactos(ctl.impuestos)} de impuestos, que tu archivo suma aparte. Cada factura debe incluirlos. Saca el reporte con impuestos.` : `Hay ${pesosExactos(Math.abs(Math.round(ctl.dice * 100) - Math.round(ctl.suman * 100)) / 100)} de diferencia. Puede ser un renglón que no se leyó o una columna equivocada. Revísalo antes de cargarlo.`, tono: 'mal' }),
      [...new Set([...mon, ...negadas])].map((m) => v.panel({ titulo: `Hay facturas en ${m === 'USD' ? 'dólares' : m === 'EUR' ? 'euros' : m}` }, v.campo({ nombre: 'A cuánto está el tipo de cambio', tipo: 'number', valor: x.cambio[m] ?? '', ejemplo: '17.50', ayuda: 'Sin él, esas facturas no se cargan.', alCambiar: (t) => { x.escrito = { ...x.escrito, [m]: Number(t) }; } }), v.boton({ texto: 'Usarlo', chico: true, alTocar: () => { if (x.escrito?.[m] > 1) { x.cambio = { ...x.cambio, [m]: x.escrito[m] }; otraVez(); } else v.aviso('Escribe el tipo de cambio.', { tono: 'mal' }); } }))),
      tipo === 'saldos' && v.panel({ titulo: '¿Al cierre de qué día son estos saldos?', sub: r.corte ? `Tu archivo dice ${fechaLarga(r.corte)}` : 'Si lo sacaste en la mañana, antes de registrar los pagos de hoy, es ayer' }, dias()),
      cualHoja, otras.length > 0 && v.panel({ titulo: `Me salté ${plural(otras.length, 'renglón', 'renglones')}` }, crea('ul.a-avisos', null, otras.slice(0, 6).map((s) => crea('li', null, `Renglón ${s.renglon}. ${s.por}: ${s.dice}`))), otras.length > 6 && crea('p.v-nota', null, `Y otros ${otras.length - 6}.`)),
      avisos.length > 0 && v.panel({ titulo: 'Fíjate en esto' }, crea('ul.a-avisos', null, avisos.slice(0, 6).map((a) => crea('li', null, a)))), r.mapa?.fecha !== 'una columna por fecha' && columnas(r, false)].flat().filter(Boolean),
    botones: [otro, v.boton({ texto: ctl ? 'Cargarlo así' : 'Cargarlo', icono: 'si', tipo: ctl ? 'suave' : 'verde', alTocar: mete })] });
  }
  /** Los días que puede tener el corte: los últimos catorce, sin los que quedan antes de los saldos que ya se cargaron. */
  function dias() {
    const H = aDia(S.hoy), desde = Math.max(H - 13, aDia(S.datos.corte) ?? -Infinity), l = Array.from({ length: H - desde + 1 }, (_, i) => aFecha(H - i)); if (!l.includes(x.corte)) { if (aDia(x.corte) < desde && aDia(x.corte) >= (aDia(S.datos.corte) ?? -Infinity)) l.push(x.corte); else x.corte = l[1] ?? l[0]; }
    return crea('select.a-escoge', { 'aria-label': 'Día de los saldos', onchange: (ev) => { x.corte = ev.target.value; } }, l.map((f) => crea('option', { value: f, selected: f === x.corte }, [cuando(f, S.hoy), fechaLarga(f)].filter((y, i, z) => !i || !z[0].includes(y)).map((y, i) => (i ? `, ${y}` : mayuscula(y).replace(/^El /, ''))).join(''))));
  }
  const mete = () => c.conAviso(async () => {
    let r = await c.pide('/carga', { tipo, archivo: x.archivo, contenido: x.contenido, corte: tipo === 'saldos' ? x.corte : null, mapa: x.mapa, cambio: x.cambio, hoja: x.hoja }), l = (r?.avisos ?? []).filter((a) => !(x.r.avisos ?? []).includes(a));
    if (tipo === 'saldos') {
      // Lo primero que se dice es si la app quedó igual que el archivo. Si no, o si hay algo que revisar, se queda en una hoja hasta que la persona la cierre
      const k = r.control, antes = c.hayCambio(), sigue = () => { if (antes) c.queCambio(); }; h.cierra(true); await c.ve(r.por_revisar?.length ? 'archivos' : 'hoy'); if (k?.cuadra) l = l.filter((a) => !/saldo a favor del cliente/.test(a)); if (k?.cuadra && !l.length) {   // los saldos a favor ya van en la frase
        sigue(); return v.aviso(k.frase, k.comprobado ? { tono: 'bien' } : {}); }
      const y = hoja({ titulo: k && !k.cuadra ? 'No cuadra con tu archivo' : 'Fíjate en esto', sub: x.archivo, cuerpo: [k && v.panel({}, crea('p', null, k.frase.replace(/^No cuadra con tu archivo\. /, '')), !k.cuadra && v.cuenta({ renglones: k.explica.map((z) => ({ nombre: z.que, valor: z.valor, exacto: true })), total: { nombre: 'Diferencia', valor: k.diferencia, exacto: true } })), l.length > 0 && v.panel({}, crea('ul.a-avisos', null, l.map((t) => crea('li', null, t))))].filter(Boolean), botones: [v.boton({ texto: antes ? 'Ver qué cambió' : 'Ver a quién buscar hoy', tipo: 'fuerte', alTocar: () => { y.cierra(true); sigue(); } })] });
    }
    else h.pon({ titulo: 'Ya quedó', sub: x.archivo, cuerpo: v.panel({}, crea('ul.a-avisos', null, frases(tipo, r).map((t) => crea('li', null, t)))), botones: [v.boton({ texto: 'Listo', tipo: 'fuerte', alTocar: () => h.cierra() })] });
  });
  pide();
}
const frases = (tipo, r) => ({
  clientes: () => [r.nuevos && `${plural(r.nuevos, 'cliente nuevo', 'clientes nuevos')}.`, r.corregidos && `${plural(r.corregidos, 'cliente con datos nuevos', 'clientes con datos nuevos')}.`, ...(r.avisos ?? [])],
  pagadas: () => [`${plural(r.nuevas, 'pago nuevo', 'pagos nuevos')}.`, r.repetidas && `${plural(r.repetidas, 'ya estaba', 'ya estaban')}.`, r.cerradas && `${plural(r.cerradas, 'factura que faltaba revisar quedó pagada', 'facturas que faltaba revisar quedaron pagadas')}.`, r.descontadas && `${plural(r.descontadas, 'pago se restó', 'pagos se restaron')} de lo que te deben.`],
}[tipo]().filter(Boolean));
