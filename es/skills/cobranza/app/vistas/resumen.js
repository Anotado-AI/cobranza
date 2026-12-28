// Pantalla «Resumen»: lo que lee quien dirige. Abre con lo que le toca decidir.
import { cuando, deMas, mayuscula, millones, pesos, queCambio, redondeaQueSume, resumenDirector } from '../../motor/logica.js';
import { b, cerrada, corto, crea, g, v } from './comunes.js';
import { loQueEntra } from './hoy.js';

const TRAMO = { por_vencer: 'claro', '1_a_30': 'ambar', '31_a_60': 'naranja', '61_a_90': 'rojo', mas_de_90: 'gris' };

export function pantallaDeResumen(e, c) {
  const antes = c.luego('hace una semana', () => e.semanaPasada()), r = resumenDirector(e.v, antes ? { anterior: antes } : {}), q = antes && queCambio(antes, e.v);
  if (r.vacio) return v.panel({}, v.vacio({ icono: 'resumen', titulo: r.vacio.titulo, texto: r.vacio.que_hacer }));
  const grupo = c.mem.por === 'vendedor' && r.por_vendedor.length ? 'vendedor' : 'sucursal', filas = grupo === 'vendedor' ? r.por_vendedor : r.por_sucursal, va = (id) => c.ve('cliente', id, { de: 'resumen' });
  const suman = Object.fromEntries(['saldo', 'vencido', 'fuera'].map((k) => [k, redondeaQueSume(filas.map((x) => x[k]))]));
  return [
    v.frase({ cuando: r.fecha_texto, titulo: r.frase.replace(/^Nos /, 'Te ').replace('nos debe', 'te debe'), cuenta: { titulo: 'Lo que te deben, por días de vencido', renglones: r.tramos.map((t) => ({ nombre: t.texto, valor: t.monto.valor, nota: t.facturas === 1 ? 'Una factura' : `${t.facturas} facturas` })), total: { nombre: 'Te deben en total', valor: r.cartera.valor }, despues: [{ nombre: 'Ya se venció', valor: r.vencido.valor }, { nombre: 'Porcentaje ya vencido', valor: `${r.parte_vencida.valor}%` }] } }),
    v.rejilla('mitades',
      r.te_toca.length > 0 && v.completo(v.lista({ titulo: 'Lo que te toca a ti', sub: 'Lo demás lo resuelve quien cobra', filas: r.te_toca.map((x, i) => ({ id: x.clave + x.cliente, numero: i + 1, nombre: x.titulo, monto: pesos(x.monto), contexto: x.texto, alTocar: () => va(x.cliente), ...(c.compu ? { boton: { texto: 'Ver', largo: x.boton, alTocar: () => va(x.cliente) } } : { punta: true }) })) })),
      crea('div.v-pila', null,
        v.panel({}, g.partes({ titulo: 'Lo que te deben, por días de vencido', partes: r.tramos.map((t) => ({ nombre: t.texto, valor: t.monto.valor, tono: TRAMO[t.clave] })) })),
        v.panel({ titulo: 'De qué está hecho lo vencido', sub: r.de_que_es.cuenta.partes.reduce((n, p) => n + p.clientes, 0) > new Set(e.v.abiertas.filter((f) => f.dias > 0).map((f) => f.cliente)).size ? 'No todo lo vencido preocupa. Un cliente puede salir en dos renglones.' : 'No todo lo vencido preocupa' }, v.cuenta(cerrada({ renglones: r.de_que_es.cuenta.partes.map((p) => ({ nombre: p.que, valor: p.valor, nota: [p.nota, `${p.clientes} ${p.clientes === 1 ? 'cliente' : 'clientes'}.`].filter(Boolean).join(' ') })), total: { nombre: 'Todo lo vencido', valor: r.de_que_es.valor } })))),
      crea('div.v-pila', null,
        r.riesgos.length > 0 && v.lista({ titulo: 'Los clientes que más preocupan', compacta: true, filas: r.riesgos.map((x) => ({ id: `r${x.cliente}`, nombre: x.nombre, monto: pesos(x.monto.valor), contexto: x.por_que, alTocar: () => va(x.cliente), punta: true })) }),
        q && loVencido(q, e, c), elTrabajo(r.trabajo, e, c),
        r.se_les_vende.cuenta.partes.some((x) => !r.te_toca.some((y) => y.cliente === x.cliente)) && v.panel({ titulo: 'Se les sigue vendiendo aunque no pagan' }, v.cambios(r.se_les_vende.cuenta.partes.map((x) => ({ nombre: x.que, texto: x.nota, tono: 'cuidado', icono: 'aviso', monto: pesos(x.valor), href: c.liga('cliente', x.cliente, { de: 'resumen' }) })))),
        filas.length > 0 && v.panel({ titulo: `Lo vencido por ${grupo}`, lado: r.por_vendedor.length > 0 && r.por_sucursal.length > 0 && v.segmentos({ nombre: 'Por', opciones: [{ id: 'sucursal', nombre: 'Sucursal' }, { id: 'vendedor', nombre: 'Vendedor' }], elegida: grupo, alCambiar: (id) => { c.mem.por = id; c.pinta(); } }) },
          v.tabla({ titulo: `Lo que deben por ${grupo}`, columnas: [{ nombre: mayuscula(grupo) }, { nombre: 'Te deben', num: true, celular: 'nota' }, { nombre: 'Vencido', num: true, celular: 'principal' }, { nombre: deMas(e.v) === 'diez días o más' ? 'Con diez días o más' : 'Más atrasado que de costumbre', num: true, celular: 'nota' }], filas: filas.map((x, i) => [x.nombre, pesos(suman.saldo[i]), pesos(suman.vencido[i]), x.fuera ? { valor: pesos(suman.fuera[i]), tono: 'mal' } : '$0']), total: ['Total', ...['saldo', 'vencido', 'fuera'].map((k) => pesos(filas.reduce((s, x) => s + x[k], 0)))] })))),
  ];
}

/** Lo que hizo quien cobra en siete días y lo que le falta por buscar. */
function elTrabajo(t, e, c) {
  const solos = t.sin_buscar.cuenta.partes;
  return v.panel({ titulo: 'La cobranza de los últimos siete días' }, v.datos([
    { nombre: 'Se buscó a', valor: `${t.buscados} ${t.buscados === 1 ? 'cliente' : 'clientes'}` },
    { nombre: 'Dieron fecha de pago', valor: `${t.dieron_fecha.clientes} ${t.dieron_fecha.clientes === 1 ? 'cliente' : 'clientes'}`, nota: t.dieron_fecha.monto ? `Por ${pesos(t.dieron_fecha.monto)}` : null },
    { nombre: 'Sin contacto reciente', valor: solos.length ? `${solos.length} ${solos.length === 1 ? 'cliente' : 'clientes'}` : 'Ninguno', nota: solos.length ? `Saldo de ${pesos(t.sin_buscar.valor)} con ${deMas(e.v) === 'más que de costumbre' ? 'más atraso que de costumbre' : 'diez días o más de atraso'}, sin contacto en 14 días o más.` : `Ya se habló con todos los que se atrasaron ${deMas(e.v)}.` }]),
  solos.length > 0 && crea('div.cob-ligas', null, v.enlace({ texto: 'Ver a quiénes', icono: 'clientes', alTocar: () => v.abreHoja({ titulo: 'Sin contacto reciente', sub: `Con ${pesos(t.sin_buscar.valor)} atrasados`, imagen: 'personas', cuerpo: v.lista({ filas: solos.map((x) => ({ nombre: x.que, monto: pesos(x.valor), alTocar: () => { v.cierraHoja(); c.ve('cliente', x.cliente, { de: 'resumen' }); }, punta: true })), limite: 20 }) }) })));
}

/** De lo vencido de hace una semana a lo de hoy, y los clientes que lo subieron. */
function loVencido(q, e, c) {
  const partes = q.vencido.cuenta.partes, suman = redondeaQueSume(partes.map((p) => p.valor)), NOMBRE = { antes: 'Hace una semana', vencieron: 'Se vencieron y no han pagado', cobrado: 'Se cobró de lo vencido', otros: 'Otros cambios' }, sube = q.vencieron.cuenta.partes.slice(0, 3);
  return v.panel({}, g.cascada({ titulo: 'Lo vencido, de hace una semana a hoy', bajoEsMejor: true, alto: 196, formato: (n) => pesos(n).replace('-', '−'), renglones: [...partes.map((p, i) => ({ nombre: NOMBRE[p.clave] ?? p.que, valor: suman[i], ...(p.clave === 'antes' ? { tipo: 'total' } : {}) })), { nombre: 'Hoy', tipo: 'total' }] }),
    sube.length > 0 && crea('p.v-nota', null, sube.length === 1 ? 'Quien más sumó a lo vencido: ' : 'Quienes más sumaron a lo vencido: ', sube.map((x, i) => [i ? (i === sube.length - 1 ? ' y ' : ', ') : '', b(corto(x.que)), ` con ${pesos(x.valor)}`]), '.'));
}

/** Lo que se manda: sale en texto y en una hoja. */
export function resumen(e, c) {
  const antes = e.semanaPasada(), r = resumenDirector(e.v, antes ? { anterior: antes } : {}), deTramos = redondeaQueSume((r.tramos ?? []).map((t) => t.monto.valor));
  return {
    titulo: 'Cobranza de la semana', entrada: r.frase, texto: r.texto ?? r.vacio?.titulo ?? '',
    secciones: () => (r.vacio ? [] : [
      e.hoy.entra && { titulo: 'Lo que entra esta semana', cuerpo: loQueEntra(e.hoy) },
      r.te_toca.length > 0 && { titulo: 'Lo que toca decidir a Dirección', cuerpo: v.lista({ suelta: true, compacta: true, filas: r.te_toca.map((x, i) => ({ numero: i + 1, nombre: x.titulo, monto: pesos(x.monto), contexto: x.texto })) }) },
      { titulo: 'Lo que nos deben, por días de vencido', cuerpo: v.tabla({ columnas: [{ nombre: 'Días de vencido' }, { nombre: 'Facturas', num: true }, { nombre: 'Monto', num: true }], filas: r.tramos.map((t, i) => [t.texto, String(t.facturas), pesos(deTramos[i])]), total: ['Total', String(r.tramos.reduce((n, t) => n + t.facturas, 0)), pesos(r.cartera.valor)] }) },
      r.riesgos.length > 0 && { titulo: 'Los clientes que más preocupan', cuerpo: v.lista({ suelta: true, compacta: true, filas: r.riesgos.map((x, i) => ({ numero: i + 1, nombre: x.nombre, monto: pesos(x.monto.valor), contexto: x.por_que })) }) },
    ].filter(Boolean)),
  };
}
