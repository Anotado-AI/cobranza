// Pantalla «Hoy»: a quién buscar, en qué orden, y cuánto entra esta semana.
import { bloques } from '../piezas/dibujos.js';
import { conCostumbre, dudaEnPesos, enPalabra, mayuscula, pesos, semanaEnPesos } from '../../motor/logica.js';
import { ACCION, TONO, alCierre, corto, crea, enBreve, enCuenta, g, v } from './comunes.js';
import { laFicha } from './ficha.js';
import { confirma, gestiona } from './gestion.js';

/** Lo de la semana en dos oraciones, para el resumen que se manda: quien lo lee no tiene la lista enfrente. */
export function loQueEntra({ entra: s }) {
  const d = dudaEnPesos(s), quienes = !d.buscado ? ', de clientes que hay que buscar' : d.falta ? `: ${pesos(d.falta)} de clientes que nos falta buscar y ${pesos(d.buscado)} de clientes que ya buscamos y no han confirmado su pago` : ', de clientes que ya buscamos y no han confirmado su pago';
  if (s.ya_entro.valor && s.ya_entro.valor === s.probable.valor) return `Ya entraron ${pesos(s.ya_entro.valor)}.${s.depende.valor ? ` Siguen en duda otros ${pesos(s.depende.valor)}.` : ''}`;
  return `${s.probable.valor ? `Es probable que entren ${pesos(s.probable.valor)}${s.ya_entro.valor ? `, y de eso ya entraron ${pesos(s.ya_entro.valor)}` : ''}.` : 'No se espera ningún pago.'}${s.depende.valor ? ` Están en duda ${s.probable.valor ? 'otros ' : ''}${pesos(s.depende.valor)}${quienes}.` : ''}`;
}
/** Lo de hoy, en su orden: lo que falta y lo que ya se hizo. */
const deHoy = (h) => [...(h.lista ?? []), ...(h.hechas ?? []).filter((x) => x.lugar).map((x) => ({ ...x, hecha: true }))].sort((x, y) => x.lugar - y.lugar);
/** La tarjeta del inicio de Anotado: la misma frase que abre la pantalla y un bloque por cliente, que juntos suman lo que dice la frase. */
export function inicio({ hoy: h }) {
  if (h.vacio && !h.hechas?.length) return { frase: h.vacio.titulo, tono: h.entra ? 'bien' : 'gris' };
  const estado = (x) => (x.hecha ? (x.resultado === 'pago' ? 'hecho' : 'fuera') : x.se_cobra_llamando ? 'pendiente' : 'detenido');
  return { frase: h.frase.replace(/\.$/, ''), tono: h.lista.length ? 'azul' : 'bien', dibujo: () => bloques({ titulo: 'Lo que deben los clientes de hoy', dice: h.frase, bloques: deHoy(h).map((x) => ({ monto: x.hecha ? x.monto : x.monto.valor, nombre: corto(x.nombre), estado: estado(x) })) }) };
}

export function pantallaDeHoy(e, c) {
  const h = e.hoy;
  if (h.vacio && !h.hechas?.length) {
    const aviso = v.panel({}, v.vacio({ icono: h.entra ? 'si' : 'documento', titulo: h.vacio.titulo, texto: h.vacio.que_hacer }));
    return h.entra && (h.cartera.valor || h.entra.ya_entro.valor) ? [aviso, loDeLaSemana(h, e, c)] : aviso;
  }
  const todos = deHoy(h), elegido = todos.find((x) => x.cliente === c.mem.elegido) ?? h.lista[0] ?? todos[0], abre = (id) => { if (!c.compu) return c.ve('cliente', id); c.mem.elegido = id; c.pinta(); };

  const filas = [...h.lista.map((x) => renglonDeHoy(x, e, c, { elegido: c.compu && x.cliente === elegido?.cliente, abre, fuerte: x.lugar === h.lista[0].lugar && !c.compu })), ...h.hechas.filter((x) => x.lugar).map((x) => ({
    id: x.cliente, numero: x.lugar, nombre: x.nombre, monto: pesos(x.monto), estado: 'hecho', elegido: c.compu && x.cliente === elegido?.cliente, alTocar: () => abre(x.cliente),
    motivo: { texto: x.texto, tono: x.vuelve ? 'gris' : x.resultado === 'pidio_aclaracion' ? 'cuidado' : 'bien', icono: x.vuelve ? 'reloj' : x.resultado === 'pidio_aclaracion' ? 'aclaracion' : 'si' },
    boton: x.resultado === 'prometio' ? { texto: 'Confirmar', icono: 'mensaje', alTocar: () => confirma(x.cliente, e, c) } : null,
  }))];

  return [
    v.frase({
      cuando: h.fecha_texto, titulo: h.frase, lado: c.compu && laSemana(h),
      texto: c.compu ? [h.frase_vencido, h.frase_dudoso].filter(Boolean).join(' ') : h.en_aclaracion.valor ? `De ese monto, ${pesos(h.en_aclaracion.valor)} están en aclaración.` : h.frase_vencido,
      cuenta: h.lista.length > 1 ? { titulo: 'Lo que hoy se le cobra a cada cliente', renglones: enCuenta(h.por_buscar), total: { nombre: 'Por cobrar hoy', valor: h.por_buscar.valor }, nota: [!c.compu && h.frase_vencido, !c.compu && h.frase_dudoso, 'Estos clientes pueden deberte más en otras facturas que todavía no toca cobrar.'].filter(Boolean).join(' ') } : null,
    }),
    v.rejilla('lista-ficha',
      v.completo(loDeLaSemana(h, e, c)),
      crea('div.v-pila', null,
        v.lista({ titulo: 'A quién buscar hoy', lado: v.avance(h.avance.hechas, h.avance.de), filas, columnas: { nombre: 'Cliente', micro: 'Últimos 8 pagos', monto: 'Monto' }, vacio: { icono: 'si', titulo: 'Ya terminaste por hoy', texto: 'No quedan clientes por buscar hoy.' } }),
        h.despues.length > 0 && v.lista({ titulo: 'Para mañana', sub: `Hoy alcanzas a buscar a ${enPalabra(h.avance.de)}. Estos pueden esperar a mañana.`, compacta: true, filas: h.despues.map((x) => ({ ...renglonDeHoy(x, e, c, { abre }), numero: null })) }),
        crea('div.cob-pie', null, crea('p.v-nota', null, `Los saldos son ${alCierre(e.v)}.`), v.enlace({ texto: '¿Por qué solo estos?', icono: 'cuenta', alTocar: () => porQueEstos(e, c) }))),
      elegido && v.soloCompu(laFicha(elegido.cliente, e, c, 'lado')),
      v.soloCelular(v.panel({ titulo: 'La semana, día por día' }, laSemana(h)))),
  ];
}

/** Lo que entra de lunes a domingo, de lo más seguro a lo menos seguro, con sus dos totales: lo probable y lo que está en duda. */
function loDeLaSemana(h, e, c) {
  const s = h.entra, titulo = 'Lo que entra esta semana', partes = [['Ya entró', s.ya_entro, 'verde'], ['Prometido', s.prometido, 'azul'], [conCostumbre(e.v) ? 'Como suelen pagar' : 'Cuando vence', s.por_costumbre, 'claro'], ['Depende de hoy', s.depende, 'naranja']].map(([nombre, x, tono]) => ({ nombre, valor: x.valor, tono }));
  const lado = c.compu && v.enlace({ texto: 'Ver pronóstico de ocho semanas', icono: 'caja', alTocar: () => c.ve('pronostico') });
  if (!partes.some((x) => x.valor)) return v.panel({ titulo, lado }, crea('p.v-nota', null, h.en_aclaracion.valor ? 'Primero resuelve las aclaraciones. Esos saldos quedan fuera del pronóstico.' : 'Esta semana no se espera ningún pago.'));
  const { ya, falta, prom, cost } = semanaEnPesos(s), d = dudaEnPesos(s), suman = [ya, prom, cost, s.depende.valor], linea = (x) => crea('li', { datos: { tono: x.tono } }, crea('i', { 'aria-hidden': 'true' }), crea('span', null, x.nombre), crea('b', null, pesos(suman[partes.indexOf(x)])));
  const grupo = (nombre, valor, cuerpo) => crea('section', null, crea('h3', null, crea('span', null, nombre), crea('b', null, pesos(valor))), cuerpo);
  const detalle = () => v.abreHoja({ titulo, cuerpo: [
    v.panel({ titulo: 'Probable' }, v.cuenta({ renglones: enCuenta(s.probable), total: { nombre: 'Total de la semana', valor: s.probable.valor } })),
    s.depende.valor > 0 && v.panel({ titulo: 'Quién sigue en duda' }, v.cuenta({ renglones: enCuenta(s.depende), total: { nombre: 'En duda', valor: s.depende.valor } })),
    h.en_duda.cuenta.partes.length > 1 && v.panel({ titulo: 'Cómo se calcula lo que está en duda' }, v.cuenta({ renglones: enCuenta(h.en_duda), total: { nombre: 'En duda', valor: s.depende.valor }, nota: h.frase_no_cuenta })),
  ].filter(Boolean) });
  const cuenta = v.enlace({ texto: 'Ver la cuenta', icono: 'cuenta', alTocar: detalle });
  const totales = crea('div.cob-entra-dos', null, grupo('Probable', s.probable.valor, c.compu && crea('ul', null, partes.slice(0, 3).filter((x) => x.valor).map(linea))),
    grupo([crea('i', { 'aria-hidden': 'true' }), 'En duda'], s.depende.valor, c.compu && crea('p.v-nota', null, s.depende.valor ? `${!d.buscado ? 'Para que entre este dinero, hoy hay que buscar a los clientes de la lista.' : d.falta ? `Te falta buscar a clientes que deben ${pesos(d.falta)}. A los demás ya los buscaste y no han confirmado su pago.` : 'Ya buscaste a esos clientes y no han confirmado su pago.'} ` : h.avance.de ? 'Todos los clientes de hoy ya pagaron, dieron fecha o están en aclaración. ' : 'Hoy no hay clientes por buscar. ', cuenta)));
  return v.panel({ titulo, clase: 'cob-entra', lado },
    g.partes({ titulo, sinCabeza: true, formato: pesos, partes }),
    !c.compu && crea('ul.cob-leyenda', { 'aria-hidden': 'true' }, partes.slice(0, 3).filter((x) => x.valor).map((x) => crea('li', { datos: { tono: x.tono } }, crea('i'), x.nombre))), totales,
    !c.compu && crea('div.cob-desglose', null, crea('span', null, ya ? `Ya entraron ${pesos(ya)}` : 'Todavía no entra nada', falta > 0 ? ` y se esperan ${pesos(falta)}.` : '.'), cuenta));
}
function renglonDeHoy(x, e, c, { elegido, abre, fuerte }) {
  return {
    id: x.cliente, numero: x.lugar, nombre: x.nombre, monto: pesos(x.monto.valor), estado: x.se_cobra_llamando ? null : 'detenido', elegido, alTocar: () => abre(x.cliente),
    motivo: { texto: x.titulo, tono: TONO[x.tono], icono: x.accion === 'resolver' ? 'pausa' : x.motivo === 'sin_gestion' ? 'reloj' : null }, contexto: c.compu ? [x.detalle, x.motivo === 'sin_gestion' && x.tambien?.vencido && `También debe ${pesos(x.tambien.vencido.valor)} con menos días de vencido.`].filter(Boolean).join(' ') : enBreve(x), micro: x.pagos.length && (x.plazo > 0 || x.pagos.some((p) => p.dias > 0)) ? g.microPagos(x.pagos.map((p) => p.dias), x.plazo) : null,
    boton: { texto: ACCION[x.accion][0], icono: ACCION[x.accion][1], fuerte, alTocar: () => gestiona(x, e, c) },
  };
}

/** Por qué la lista trae a unos cuantos y no a todos los que ya se pasaron de su fecha. */
function porQueEstos(e, c) {
  const d = e.hoy.del_vencido, n = d.clientes, l = e.hoy.lista, suyo = n === 1 && l.length === 1 && e.v.deCliente.get(l[0].cliente).some((f) => f.abierta && f.dias > 0);
  v.abreHoja({ titulo: 'Por qué solo estos', sub: !n ? 'No hay facturas vencidas. También se revisan los vencimientos de hoy, las promesas y las aclaraciones.' : `${n === 1 ? 'Un cliente tiene' : `${n} clientes tienen`} algo vencido y hoy ${suyo ? 'te toca buscarlo' : l.length ? `te toca buscar a ${l.length === 1 ? 'uno' : l.length}` : 'ya no tienes que buscar a nadie'}.${n > 2 && d.pagan_tarde > n / 2 ? ' La mayoría paga unos días tarde por costumbre, sin necesidad de llamarles.' : ''}`, imagen: 'lista', cuerpo: [
    n > 0 && v.panel({ titulo: 'Dónde está lo vencido' }, v.cuenta({ renglones: d.cuenta.partes.map((p) => ({ nombre: p.que, valor: p.valor, nota: `${p.facturas} ${p.facturas === 1 ? 'factura' : 'facturas'}` })), total: { nombre: 'Todo lo vencido', valor: d.valor } })),
    v.panel({ titulo: 'Quién entra a la lista, en este orden' }, crea('ol.v-puntos', null, ['Quien prometió pagar y no pagó.', 'A quien se le vence una factura hoy.', 'A quien quedaste de volver a buscar.', 'A quien ya se le resolvió una aclaración y falta que pague.', 'Quien lleva más de 30 días de vencido y al menos 14 días sin que nadie hable con él.', 'Quien prometió pagar esta semana, para confirmar.', 'Quien tiene una aclaración sin resolver.', 'Quien lleva diez días o más sobre lo que acostumbra tardar, si nadie lo ha buscado desde que venció su factura.'].map((t) => crea('li', null, t))))],
  botones: [v.boton({ texto: 'Ver a todos los clientes', icono: 'clientes', alTocar: () => { v.cierraHoja(); c.ve('clientes'); } })] });
}

/** Lunes a viernes, con lo que más importa de cada día. El fin de semana se muestra el día de hoy aunque no haya promesas. */
function laSemana(h) {
  const DICE = { rota: ['mal', 'No pagó', 'No pagaron'], en_parte: ['cuidado', 'Pagó una parte', 'Pagaron una parte'], vigente: ['azul', 'Paga', 'Pagan'], cumplida: ['bien', 'Pagó', 'Pagaron'] }, peso = (x) => (x.estado === 'rota' ? 2 : x.tipo === 'promesa' ? 1 : 0);
  return g.lineaDeSemana({ titulo: 'La semana', sinCabeza: true, dias: h.semana.filter((d, i) => i < 5 || d.es_hoy || d.hechos.length).map((d) => {
    const l = [...d.hechos].sort((x, y) => peso(y) - peso(x) || y.monto - x.monto), x = l[0], nombre = mayuscula(d.texto.split(' ').slice(0, 2).join(' '));
    if (!x) return { nombre, hoy: d.es_hoy };
    const dice = (x) => {
      const son = l.filter((y) => y.tipo === x.tipo && y.estado === x.estado).length, [tono, uno, varios] = DICE[x.estado] ?? [];
      if (x.tipo === 'vence') return { tono: 'cuidado', texto: son > 1 ? `Vencen ${son} facturas` : `Le vence a ${corto(x.que)}` };
      return { tono, texto: son > 1 ? `${varios} ${son}` : `${uno} ${corto(x.que)}` };
    };
    return { nombre, hoy: d.es_hoy, ...dice(x) };
  }) });
}
