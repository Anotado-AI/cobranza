// La hoja «Qué cambió» al pasar una semana, y qué pasó con lo que anotó la persona.
import { DE_TESORERIA, aDia, aFecha, cuando, cuandoCorto, mayuscula, millones, pesos, queCambio } from '../../motor/logica.js';
import { corto, enCuenta } from './comunes.js';

export function cambio({ antes, ahora, capturas, hechos = [], propia = false }) {
  const q = queCambio(antes.v, ahora.v), d = q.de_la_lista, l = d?.lista ?? [], suyos = new Set(capturas.map((x) => x.datos.cliente)), entro = d?.entro;
  const PASO = { pago: 'bien', resuelta: 'bien', pago_parte: 'cuidado', en_aclaracion: 'cuidado', por_revisar: 'gris' };
  // Lo que ya no viene en el archivo casi siempre es un pago: mientras la persona no lo diga, no se cuenta y se avisa
  const falta = q.por_revisar.facturas, sinSaber = falta > 0 && `${falta === 1 ? 'Una factura ya no vino' : `${falta} facturas ya no vinieron`} en tu archivo y ${falta === 1 ? 'es de' : 'suman'} ${pesos(q.por_revisar.valor)}. Si se ${falta === 1 ? 'pagó, anótalo' : 'pagaron, anótalo'} en «Mis archivos» y se ${falta === 1 ? 'cuenta' : 'cuentan'} aquí.`;
  return {
    texto: sinSaber || null,
    frase: sinSaber && !q.cobrado.valor ? `Falta saber si ${falta === 1 ? 'se pagó una factura' : `se pagaron ${falta} facturas`}` : entro?.valor ? `Se cobraron ${millones(q.cobrado.valor)}, y ${pesos(entro.valor)} eran de tu lista` : q.frases[0].replace(/\.$/, ''), tono: null,
    cuenta: entro?.valor ? { titulo: 'Lo que entró de tu lista', renglones: enCuenta(entro), total: { nombre: 'Entró de la lista', valor: entro.valor }, nota: d.falto ? `De esos clientes faltaron ${pesos(d.falto)}.` : 'Todos pagaron lo que se les iba a cobrar.' } : null,
    tuyo: capturas.map((x, i) => loTuyo(x.datos, x.dice, l.find((y) => y.cliente === x.datos.cliente), antes.v.H, ahora.v, capturas.slice(i + 1).some((y) => (y.datos.nuevos?.reemplazadas ?? []).some((q) => x.datos.nuevos?.promesas?.some((p) => p.id === q.id))), propia)),
    renglones: [
      ...l.filter((x) => !suyos.has(x.cliente)).sort((x, y) => (x.paso === 'pago') - (y.paso === 'pago')).map((x) => ({ nombre: corto(x.nombre), texto: x.texto, tono: PASO[x.paso] ?? 'mal', monto: pesos(x.paso === 'pago_parte' ? x.falta : x.pagado || x.monto) })),
      { nombre: 'Lo que pagaron todos los clientes', icono: 'dinero', texto: q.cobrado.facturas === 1 ? 'Una factura' : `${q.cobrado.facturas} facturas`, monto: millones(q.cobrado.valor), tono: 'bien' },
      { nombre: 'Lo vencido de toda la cartera', icono: 'reloj', antes: millones(q.vencido_antes), ahora: millones(q.vencido_hoy), tono: q.vencido_hoy > q.vencido_antes ? 'mal' : 'bien' },
    ],
    hechos: hechos.filter((x) => x.app === 'cobranza' && !DE_TESORERIA.test(x.texto) && !(/pag(ó|aron) /i.test(x.texto) && l.some((y) => x.texto.includes(corto(y.nombre))))),   // quién pagó ya está en los renglones
  };
}

/** Una semana después: se cumplió, no se cumplió o los datos de ejemplo decían otra cosa. Se compara contra los pagos de la semana, también los de quien no estaba en la lista. */
function loTuyo({ cliente, resultado, nuevos, monto }, dice, enLista, antes, v_, despuesAnoto, propia) {
  // «Para el viernes» se escribió otra semana: visto hoy sería el viernes que viene.
  const dicho = (nuevos?.promesas ?? []).reduce((s, p) => s.replace(new RegExp(`para (?:${[cuando, cuandoCorto].map((x) => x(p.para, p.hecha)).join('|')})(?! \\d)`), `para ${cuando(p.para, v_.hoy)}`), dice);
  const deja = (texto, tono) => ({ nombre: dicho, texto, tono }), suyas = new Set((v_.deCliente.get(cliente) ?? []).map((f) => f.id));
  const pago = v_.abonos.filter((a) => suyas.has(a.factura) && aDia(a.fecha) >= antes && aDia(a.fecha) < v_.H).reduce((s, a) => s + Math.round(a.monto * 100) - Math.round((a.no_reflejado ?? 0) * 100), 0) / 100;
  const hoy = enLista ?? (pago ? { paso: 'pago', texto: `Pagó ${pesos(pago)}` } : null), despues = hoy ? `${hoy.texto}.` : 'En la semana no hubo más movimiento.', tono = { pago: 'bien', resuelta: 'bien', pago_parte: 'cuidado', en_aclaracion: 'cuidado' }[hoy?.paso] ?? (hoy ? 'mal' : 'gris');
  if (resultado === 'detuvo') {
    const vendido = (v_.deCliente.get(cliente) ?? []).filter((f) => f.fechaD >= v_.H - 7).reduce((s, f) => s + f.importeC, 0) / 100;
    return vendido ? deja(propia ? `Se le facturaron ${pesos(vendido)} de todos modos. Revisa que el aviso le haya llegado a quien surte.` : `Aun con tu aviso, le surtieron ${pesos(vendido)}.`, 'cuidado') : deja('En la semana no se le surtió nada.', 'bien');
  }
  if (resultado === 'surte') return deja('Quedó anotado que se le vuelve a surtir.', 'bien');
  if (resultado === 'confirmo') return hoy?.paso === 'pago' ? deja('Cumplió: el pago llegó completo.', 'bien') : deja(`Confirmó, pero no cumplió. ${despues}`, 'mal');
  if (resultado === 'prometio') {
    const [p, segunda] = nuevos.promesas.map((n) => v_.promesas.find((y) => y.id === n.id)), prometido = nuevos.promesas.reduce((s, y) => s + y.monto, 0), parte = pago > 0 && pago < prometido - 0.01;
    if (despuesAnoto) return deja('Después anotaste otra fecha.', 'gris');
    if (p?.estado === 'cumplida') return deja(segunda?.estado === 'vigente' ? `Cumplió el primer pago. El segundo es para ${cuando(aFecha(segunda.paraD), v_.hoy)}.` : 'Cumplió: el pago llegó completo.', 'bien');
    if (p?.estado === 'en_parte') return deja(`Cumplió en parte: pagó ${pesos(p.pagadoC / 100)} y faltan ${pesos(p.faltaC / 100)}.`, 'cuidado');
    // Los datos de ejemplo traían otra promesa por la misma factura, y esa es la que vale.
    const otra = p?.estado === 'reemplazada' ? v_.promesas.filter((q) => q.cliente === cliente && q.id !== p.id && q.estado !== 'reemplazada' && q.hechaD >= p.hechaD && q.facturas.some((x) => p.facturas.includes(x))).sort((a, b) => b.hechaD - a.hechaD)[0] : null;
    if (pago && !parte) return deja('Cumplió: el pago llegó completo.', 'bien');
    if (otra?.estado === 'vigente') return deja(`${parte ? `Pagó ${pesos(pago)}. ` : ''}Cambió la fecha: ahora promete ${pesos(otra.pendienteC / 100)} para ${cuando(aFecha(otra.paraD), v_.hoy)}.`, 'cuidado');
    if (parte) return deja(`Cumplió en parte: pagó ${pesos(pago)} de ${pesos(prometido)}.`, 'cuidado');
    if (p?.estado === 'vigente') return p.detenidoC && !p.pendienteC ? deja('Su factura está en aclaración, así que este pago no se cuenta todavía.', 'cuidado') : deja(`Todavía está a tiempo: la fecha es ${cuando(aFecha(p.paraD), v_.hoy)}.`, 'azul');
    const ahora = enLista?.texto.match(/Ahora .*$/)?.[0];
    return deja(`${propia ? 'No cumplió. Tu archivo no trae ese pago.' : 'No cumplió: el pago no llegó.'} ${ahora ? `${ahora}.` : ''}`.trim(), 'mal');
  }
  if (resultado === 'pago') return pago >= monto - 0.01 ? deja('El pago sí llegó, como lo anotaste.', 'bien') : pago ? deja(propia ? `En tu archivo aparece un pago de ${pesos(pago)}, no de ${pesos(monto)}. Manda lo que dice tu archivo.` : `Pagó ${pesos(pago)}, no los ${pesos(monto)} que anotaste. Solo contamos lo que entró al banco.`, 'cuidado') : deja(`${propia ? 'Tu archivo no trae ese pago, así que ya no se cuenta.' : 'Ese pago no llegó al banco, así que ya no lo contamos.'} ${despues}`, 'cuidado');
  if (resultado === 'dice_que_pago') return pago ? deja(`Era cierto: llegaron ${pesos(pago)}.`, 'bien') : deja(`El pago no apareció. ${despues}`, 'mal');
  const cerrada = (n) => { const a = v_.aclaraciones.find((y) => y.id === n.id); return !!a && !a.viva; };
  if (resultado === 'pidio_aclaracion' && !['pago', 'resuelta'].includes(hoy?.paso) && nuevos?.aclaraciones?.length && nuevos.aclaraciones.every(cerrada)) return deja(`Ya se resolvió. ${nuevos.aclaraciones.some((n) => v_.porId.get(n.factura)?.abierta) ? 'Falta que pague' : 'Ya no debe esa factura'}.`, 'bien');
  if (resultado === 'pidio_aclaracion') return hoy?.paso === 'resuelta' ? deja(`${despues}`, 'bien') : hoy?.paso === 'pago' ? deja(`${propia ? 'Ya' : 'Sí'} pagó, así que la aclaración ya no hizo falta.`, 'bien') : deja('La aclaración sigue abierta.', 'cuidado');
  return deja(`Después de eso: ${despues.replace(/^./, (t) => t.toLowerCase())}`, tono);
}
