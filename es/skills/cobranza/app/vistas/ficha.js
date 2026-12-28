// La ficha de un cliente: qué conviene hacer, qué debe, cómo paga y si se le sigue surtiendo.
import { casosPosibles, cuando, estadoDeCuenta, fechaCorta, fichaCliente, mayuscula, pesos, redondeaQueSume } from '../../motor/logica.js';
import { ACCION, TONO, corto, crea, b, elCliente, g, v } from './comunes.js';
import { confirma, gestiona, mandaTexto, sigueSurtiendo, surtido, yaPagoAntes } from './gestion.js';

const DE = { hoy: 'Hoy', clientes: 'Clientes', promesas: 'Promesas', pronostico: 'Pronóstico', resumen: 'Resumen' };

export function pantallaDeCliente(e, c) {
  const f = fichaCliente(e.v, elCliente(e.v, c.ruta.id));
  return f.vacio && !f.nombre ? null : laFicha(f.cliente, e, c, 'completa', f);
}

/** Lo que pide de descuento en la app de Precios, si tiene una solicitud sin contestar. */
const pideDescuento = (c, id) => (c.E.solicitudes ?? []).find((s) => s.cliente === id && s.dia < c.dia + 1 && (!s.decision || s.decision.dia >= c.dia));

export function laFicha(id, e, c, modo, f = fichaCliente(e.v, id)) {
  const x = e.hoy.lista?.find((y) => y.cliente === id) ?? e.hoy.despues?.find((y) => y.cliente === id), mia = c.capturas.filter((y) => y.dia === c.dia && y.datos.cliente === id), lado = modo === 'lado', ruta = c.ruta.consulta?.de in DE ? c.ruta.consulta.de : 'hoy';
  const pagos = f.costumbre.pagos.slice(-8), cumple = f.cumplimiento, cuantos = lado ? 3 : c.compu ? 8 : 4, k = f.credito, debe = f.saldo.valor > 0, suelto = renglonSuelto(f, e), pide = pideDescuento(c, id);
  const principal = x ? v.boton({ texto: lado || c.compu ? x.boton : ACCION[x.accion][0], icono: ACCION[x.accion][1], tipo: 'fuerte', foco: `ficha-${id}`, alTocar: () => gestiona(x, e, c) }) : debe && !f.con_abogado && v.boton({ texto: 'Anotar', icono: 'edita', tipo: 'fuerte', foco: `ficha-${id}`, alTocar: () => gestiona(suelto, e, c, 'anota') });
  const acciones = [
    x && ACCION[x.accion][1] === 'telefono' && casosPosibles(e.v, id).length > 0 && v.boton({ texto: 'Escribir', icono: 'mensaje', alTocar: () => gestiona(x, e, c, 'mensaje') }),
    principal].filter(Boolean);
  const dias = pagos.length > 0 && (f.costumbre.plazo > 0 || pagos.some((p) => p.dias > 0)) && g.diasDePago({ titulo: 'Días que tardó en cada pago', valores: pagos.map((p) => p.dias), plazo: f.costumbre.plazo, alto: lado ? 124 : 150 });
  const linea = (y) => ({ cuando: y.medio ? `${mayuscula(fechaCorta(y.fecha))}, ${y.medio.toLowerCase() === 'whatsapp' ? 'WhatsApp' : y.medio.toLowerCase()}` : mayuscula(fechaCorta(y.fecha)), texto: y.texto, quien: y.quien, tono: { mal: 'mal', bien: 'bien', detenido: 'cuidado' }[y.tono] });
  const historia = v.historial(f.historia.slice(0, cuantos).map(linea)), quien = [f.contacto, f.puesto?.toLowerCase()].filter(Boolean).join(', ');
  const anotado = mia.length > 0 && v.panel({ titulo: 'Lo que anotaste hoy' }, v.cambios(mia.map((y) => ({ texto: y.dice, tono: 'bien' }))), crea('div.v-dos', null, v.boton({ texto: 'Deshacer', icono: 'reinicia', chico: true, alTocar: () => c.quita(mia.at(-1).id) }), mia.at(-1).datos.resultado === 'prometio' && v.boton({ texto: 'Mandar confirmación', icono: 'mensaje', chico: true, alTocar: () => confirma(id, e, c) })));
  const elCredito = v.panel({ titulo: 'Su crédito', id: 'credito' },
    k.limite !== null && usoDelLimite(k), k.decide && v.consejo({ dentro: true, tono: 'cuidado', titulo: '¿Se le sigue surtiendo?', texto: k.decide }),
    k.detenido && crea('p', null, `Su surtido está detenido desde ${cuando(k.desde, c.hoy)}.`), k.autorizado && crea('p', null, k.autorizado.quien ? `${k.autorizado.quien} autorizó surtirle ${cuando(k.autorizado.fecha, c.hoy)}.` : `Quedó autorizado surtirle ${cuando(k.autorizado.fecha, c.hoy)}.`), !k.decide && !k.detenido && k.vendido_30 > 0 && crea('p.v-nota', null, `En los últimos 30 días compró ${pesos(k.vendido_30)} con IVA.`),
    k.decide ? crea('div.v-dos', null, v.boton({ texto: 'Sí, seguir', icono: 'si', alTocar: () => sigueSurtiendo(id, e, c) }), v.boton({ texto: 'No, detener', icono: 'detenido', alTocar: () => surtido(id, true, e, c) }))
      : (k.detenido || k.autorizado) && v.boton({ texto: k.detenido ? 'Volver a surtirle' : 'Detener su surtido', icono: k.detenido ? 'si' : 'detenido', alTocar: () => surtido(id, !k.detenido, e, c) })), urge = !c.compu && (k.decide || k.detenido);
  const consejo = f.dejo_de_pagar && !f.con_abogado ? { titulo: f.dejo_de_pagar.texto, texto: f.consejo ?? f.frase, tono: 'mal' } : f.consejo ? { titulo: f.consejo, texto: x && !lado ? `${x.titulo}. ${x.detalle}` : f.frase, tono: x ? TONO[x.tono] : 'azul' }
    : f.vuelve ? { titulo: `Quedaste de buscarlo ${cuando(f.vuelve, c.hoy)}`, texto: f.frase, tono: 'azul' } : { titulo: f.frase, texto: f.vencido.valor && f.costumbre.origen === 'propia' ? [f.costumbre.texto, f.ritmo?.texto].filter(Boolean).join(' ') : null, tono: f.vencido.valor ? 'azul' : 'bien' };
  const sucumple = cumple.de > 0 && (cumple.de <= 8 ? v.cumplidas(cumple.como.map((y) => y === 'cumplida')) : mayuscula(cumple.texto));
  const suman = redondeaQueSume(f.facturas.map((y) => y.saldo)), estado = () => v.enlace({ texto: 'Mandar estado de cuenta', icono: 'comparte', alTocar: () => mandaTexto({ titulo: 'Su estado de cuenta', sub: `Para ${f.contacto ?? f.nombre}`, texto: estadoDeCuenta(e.v, id).texto }) });
  return crea('div.cob-ficha', null, v.ficha({
    modo, titulo: f.nombre, texto: lado ? [b(pesos(f.saldo.valor)), ` en total${f.contacto ? `. Contacto: ${quien}.` : ''}`] : [quien && `${quien}.`, f.ciudad].filter(Boolean).join(' '),
    regresar: { texto: DE[ruta], href: c.liga(ruta) }, ligaFicha: { href: c.liga('cliente', id, { de: c.ruta.pantalla }) }, acciones, consejo,
    secciones: lado ? [anotado, dias, v.datos([sucumple && { nombre: 'Promesas', valor: sucumple, nota: cumple.de <= 8 ? cumple.frase.replace(/\.$/, '') : null }, { nombre: 'Ya venció', valor: pesos(f.vencido.valor), nota: `De ${pesos(f.saldo.valor)}` }].filter(Boolean)), f.historia.length > 0 && historia] : [
      v.rejilla('ancha-angosta',
        crea('div.v-pila', null,
          anotado, urge && elCredito,
          pide && v.panel({}, v.cambios([{ nombre: `También pide ${pide.descuento_pedido - pide.descuento_actual > 0 ? 'más descuento' : 'otras condiciones'}`, texto: 'Todavía no se le contesta. Revísalo en Precios.', imagen: 'descuento', href: c.ligaApp('precios', 'cuenta', pide.id) }])),
          f.facturas.length > 0 && v.panel({ titulo: 'Lo que debe', sub: f.frase, lado: c.compu && estado() }, v.tabla({
            columnas: [{ nombre: 'Factura' }, { nombre: 'Vencimiento', celular: 'nota', corto: '' }, { nombre: 'Cómo va', corto: '' }, { nombre: 'Saldo', num: true }], total: ['Total', '', '', pesos(f.saldo.valor)],
            filas: f.facturas.map((y, i) => [y.folio ?? 'Sin folio', mayuscula(fechaCorta(y.vence)), y.aclaracion ? { valor: `En aclaración: ${y.aclaracion.motivo.toLowerCase()}`, tono: 'cuidado' } : y.promesa ? `Promete ${y.promesa.partes.map((q) => `${pesos(q.monto)} para ${cuando(q.para, c.hoy)}`).join(' y ')}` : { valor: y.texto, tono: y.dias > 0 ? 'mal' : null }, pesos(suman[i])]),
          }), !c.compu && crea('div.cob-ligas', null, estado())),
          f.historia.length > 0 && v.panel({ titulo: 'Lo que ha pasado', lado: f.historia.length > cuantos && v.enlace({ texto: `Ver todo (${f.historia.length})`, alTocar: () => v.abreHoja({ titulo: 'Lo que ha pasado', sub: f.nombre, imagen: 'documento', cuerpo: v.panel({}, v.historial(f.historia.map(linea))) }) }) }, historia)),
        crea('div.v-pila', null,
          !urge && elCredito,
          dias && v.panel({}, dias, crea('p.v-nota', null, f.costumbre.texto), f.costumbre.origen === 'propia' && crea('div.cob-ligas', null, v.enlace({ texto: 'Ver los pagos', icono: 'cuenta', alTocar: () => yaPagoAntes(f) }))),
          cumple.de > 0 && v.panel({ titulo: 'Sus promesas' }, cumple.de <= 12 && v.cumplidas(cumple.como.map((y) => y === 'cumplida')), crea('p.v-nota', null, cumple.frase)),
          (f.vendedor || f.sucursal) && v.panel({ titulo: 'Quién lo atiende' }, v.datos([f.vendedor && { nombre: 'Vendedor', valor: f.vendedor }, f.sucursal && { nombre: 'Sucursal', valor: f.sucursal }].filter(Boolean))))),
    ],
  }));
}

/** La barra del límite: lo que debe contra lo que se le autorizó. */
function usoDelLimite(k) {
  const tope = Math.max(k.limite, k.usado), pc = (n) => `${Math.min(100, (n / tope) * 100).toFixed(1)}%`;
  return crea('div.cob-limite', null,
    crea('div.cob-limite-barra', { role: 'img', 'aria-label': `Debe ${pesos(k.usado)} de un límite de ${pesos(k.limite)}` }, crea('i', { estilo: { width: pc(Math.min(k.usado, k.limite)) } }), k.pasado > 0 && crea('i', { datos: { tono: 'mal' }, estilo: { width: pc(k.pasado) } })),
    crea('p', null, k.pasado ? ['Debe ', b(pesos(k.usado)), ` y su límite es de ${pesos(k.limite)}. Se pasó `, b(pesos(k.pasado), 'mal'), '.'] : ['Debe ', b(pesos(k.usado)), ` de un límite de ${pesos(k.limite)}. Le quedan ${pesos(k.libre)} disponibles.`]));
}

/** Un cliente que hoy no está en la lista también se puede anotar: contestó una llamada, prometió o ya pagó. */
export function renglonSuelto(f, e) {
  return { cliente: f.cliente, nombre: f.nombre, contacto: f.contacto, puesto: f.puesto, accion: 'llamar', suelto: true, titulo: f.frase, detalle: '', monto: { valor: f.vencido.valor || f.saldo.valor }, folios: [], caso: casosPosibles(e.v, f.cliente)[0]?.caso ?? null };
}
