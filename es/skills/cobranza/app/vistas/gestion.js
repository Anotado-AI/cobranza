// La hoja de una gestión: qué pedir, el mensaje y en qué quedaron. Nada se anota hasta que la persona lo dice.
import { RECLAMOS, aDia, aviso, anota, casosPosibles, cuando, cuandoCorto, datosDelMensaje, decideSurtido, fechaCorta, fichaCliente, habil, leeRespuesta, mayuscula, mensaje, pesos, pesosExactos, quePedir } from '../../motor/logica.js';
import { alCierre, b, corto, crea, pila, v } from './comunes.js';

/** El campo de pesos del armazón, que además entiende «200 mil», «1.5 millones», «200k» y «242.000». */
export function enPesos(op) {
  const campo = v.campo({ ...op, tipo: 'pesos' }), x = campo.querySelector('input'); let base = null, letras = '';
  campo.addEventListener('input', () => {
    const l = x.value.toLowerCase().replace(/[^a-zñ]/g, ''), n = () => parseFloat(x.value.replace(/[^\d.]/g, ''));
    if (!l) { base = null; letras = ''; if (/^\$?\d{1,3}(?:[.]\d{3})+$/.test(x.value.trim())) x.value = x.value.replace(/[.]/g, ''); return; }
    base ??= n(); letras += l;
    if (Number.isFinite(base)) x.value = String(Math.round(base * (/^(?:mill|mdp)/.test(letras) ? 1e6 : /^(?:mil|k)/.test(letras) ? 1e3 : 1) * 100) / 100);
  }, true);
  return campo;
}

/** Un texto ya escrito para mandar o copiar. */
export function mandaTexto({ titulo, sub, texto, imagen = 'whatsapp', botones }) {
  return v.abreHoja({ titulo, sub, imagen, cuerpo: v.mensaje({ texto, medios: ['whatsapp', 'copiar'] }), botones });
}
/** Lo que se acaba de prometer, por escrito. */
export function confirma(id, e, c) {
  const a = aviso(e.v, id, 'confirma', c.textos.plantillas);
  if (a) mandaTexto({ titulo: 'Confírmalo por escrito', sub: `Para ${a.para ?? corto(e.v.nombre(id))}. Pídele que te conteste con un sí.`, texto: a.texto });
}
/** Detener el surtido o volver a surtir: se anota la decisión y queda escrito el aviso para el vendedor. */
export function surtido(id, detenido, e, c) {
  const nombre = corto(e.v.nombre(id)), a = aviso(e.v, id, detenido ? 'detiene' : 'surte', c.textos.plantillas);
  const guarda = () => { const r = decideSurtido(e.v.datos, c.hoy, { cliente: id, detenido }); if (!r.ok) return; v.cierraHoja(); c.anota({ clase: 'surtido', dice: detenido ? `Detuviste el surtido de ${nombre}` : `A ${nombre} se le vuelve a surtir`, datos: { cliente: id, resultado: detenido ? 'detuvo' : 'surte', nuevos: r.nuevos, pide: { cliente: id, detenido } } }); };
  v.abreHoja({ titulo: detenido ? `Detener el surtido de ${nombre}` : `Volver a surtirle a ${nombre}`, sub: a.para ? `Este es el aviso para su vendedor, ${a.para}` : 'Este es el aviso para su vendedor', imagen: 'camion',
    cuerpo: [v.mensaje({ texto: a.texto, medios: ['whatsapp', 'copiar'] }), crea('p.v-nota', null, 'La app guarda la decisión y escribe el aviso. El pedido lo detiene quien lo surte.')], botones: [v.boton({ texto: detenido ? 'Anotar que se detuvo' : 'Anotar que se vuelve a surtir', icono: 'si', tipo: 'verde', alTocar: guarda })] });
}
/** Se le sigue surtiendo aunque hay razones para pensarlo: queda anotado y la app ya no lo pregunta hasta que rompa otra promesa o pasen 30 días. */
export function sigueSurtiendo(id, e, c) {
  const r = decideSurtido(e.v.datos, c.hoy, { cliente: id, detenido: false });
  if (r.ok) c.anota({ clase: 'surtido', dice: `A ${corto(e.v.nombre(id))} se le sigue surtiendo`, datos: { cliente: id, resultado: 'surte', nuevos: r.nuevos, pide: { cliente: id, detenido: false } } });
}
/** De dónde sale «paga a los 71 días». */
export function yaPagoAntes(f) {
  const l = f.costumbre.paga_a.cuenta.partes;
  if (f.costumbre.origen !== 'propia') return;
  v.abreHoja({ titulo: `Paga a los ${f.costumbre.paga_a.valor} días`, sub: 'Es el promedio de lo que pagó en 12 meses. Las facturas grandes pesan más.', imagen: 'calendario', cuerpo: v.panel({}, v.tabla({ columnas: [{ nombre: 'Factura' }, { nombre: 'Tardó', num: true, celular: 'nota', corto: 'Tardó' }, { nombre: 'Monto', num: true }], filas: [...l].reverse().map((p) => [p.que, `${p.dias} días`, pesos(p.monto)]) })) });
}

export function gestiona(x, e, c, paso) {
  const quien = corto(x.nombre), persona = x.contacto ? pila(x.contacto) : quien, falta = x.accion === 'resolver', llama = x.accion === 'llamar', ficha = fichaCliente(e.v, x.cliente), alQue = x.contacto ?? x.nombre;
  const pide = x.suelto ? null : quePedir(e.v, x.cliente), abiertas = ficha.facturas.filter((f) => !f.aclaracion), topeC = abiertas.reduce((s, f) => s + Math.round(f.saldo * 100), 0) / 100;
  const montoGestion = x.caso === 'comprobante' ? `Dijo que ya pagó ${pesos(x.monto.valor)}` : `Hoy se le cobran ${pesos(x.monto.valor)}`;
  const cabeza = { titulo: falta ? `La aclaración de ${quien}` : x.suelto ? `¿Qué pasó con ${quien}?` : llama ? `Llámale a ${alQue}` : `Escríbele a ${alQue}`, sub: [x.puesto && (falta ? x.contacto && `${x.contacto}, ${x.puesto.toLowerCase()}. ` : `${mayuscula(x.puesto.toLowerCase())} de ${quien}. `), falta ? `Están detenidos ${pesos(x.monto.valor)}` : x.suelto ? `Debe ${pesos(ficha.saldo.valor)} en total` : montoGestion].filter(Boolean).join('') };
  const hoja = v.abreHoja({ ...cabeza, imagen: falta ? 'documento' : llama ? 'telefono' : 'whatsapp', cuerpo: v.espera(3) });
  let primero = pide?.primero ?? null, escogio = false;                      // lo que la persona decidió pedir, si vio el control
  const suPromesa = x.por_confirmar, porConfirmar = x.accion === 'confirmar' || (x.motivo === 'vence_hoy' && suPromesa);

  const guarda = (resultado, dice, mas = {}) => {
    const r = anota(e.v.datos, c.hoy, { cliente: x.cliente, resultado, ...mas });
    if (!r.ok) return r;
    hoja.cierra();
    c.anota({ clase: 'gestion', dice, datos: { cliente: x.cliente, resultado, nuevos: r.nuevos, monto: mas.monto ?? null, para: mas.para ?? null, pide: { ...mas, cliente: x.cliente, resultado } } });
    return r;
  };
  const confirmo = () => guarda('confirmo', `${quien} confirmó ${suPromesa}`);
  const enQueQuedaron = (titulo = '¿En qué quedaron?') => v.panel({ titulo }, v.opciones([
    porConfirmar && { texto: 'Sí, lo confirmó', nota: `Queda igual: ${suPromesa}`, icono: 'si', alTocar: confirmo },
    { texto: porConfirmar ? 'Cambió la fecha o el monto' : 'Dio fecha de pago', nota: 'Anota cuánto y para cuándo', icono: 'promesa', alTocar: () => promesa() },
    { texto: 'Pegar lo que te contestó', nota: 'La app extrae el monto y la fecha de su mensaje', icono: 'pegar', alTocar: () => pega() },
    { texto: 'Dice que ya pagó', nota: 'Seguirá como pendiente hasta que veas el pago en el banco', icono: 'mensaje', alTocar: () => pago('dice') },
    { texto: 'Ya vi su pago en el banco', nota: 'Se descuenta de su saldo', icono: 'dinero', alTocar: () => pago('banco') },
    { texto: 'Pidió una aclaración', nota: 'Reportó un problema con la factura o el pedido', icono: 'aclaracion', alTocar: () => reclamo() },
    { texto: 'No contestó', nota: 'Escoge cuándo buscarlo otra vez', icono: 'telefono', alTocar: () => nadie() },
  ].filter(Boolean)));
  // Lo que conviene tener enfrente al marcar: lo demás que debe y su teléfono.
  const otras = x.tambien?.vencido?.cuenta.partes ?? [], tambienDebe = otras.length > 0 && `Pregúntale también cuándo paga los ${pesos(x.tambien.vencido.valor)} ${otras.length === 1 ? `de la ${otras[0].que.replace(/^F/, 'f')}, que venció hace ${otras[0].dias} ${otras[0].dias === 1 ? 'día' : 'días'}` : `de otras ${otras.length} facturas vencidas`}.`;
  const suTelefono = x.telefono ? v.boton({ texto: `Marcar al ${x.telefono}`, icono: 'telefono', href: `tel:${x.telefono.replace(/[^\d+]/g, '')}` }) : crea('p.v-nota', null, c.propia ? 'No está su teléfono. Agrégalo a tu lista de clientes y cárgala otra vez.' : 'Con tus datos, aquí sale su teléfono para marcarle.');

  // ---------- la llamada: cuánto pedir, todo o en dos pagos, según lo que debe y lo que puede
  function llamada() {
    const pideTexto = crea('div', { 'aria-live': 'polite' }), motivo = crea('p.v-nota');
    const dilo = (n) => {
      const p = quePedir(e.v, x.cliente, { primero: n }), [uno, dos] = p.en_dos.cuenta.partes; primero = p.primero;
      motivo.textContent = primero === pide.primero ? p.por_que : 'Confirma el monto y la fecha antes de anotar el acuerdo.';
      v.pinta(pideTexto, crea('p', null, ['Pide ', b(pesosExactos(uno.valor)), ` para ${cuando(uno.fecha, c.hoy).replace(/^el (viernes)$/, 'este $1')}`, dos ? [' y ', b(pesosExactos(dos.valor)), ` para ${cuando(dos.fecha, c.hoy)}.`] : '.']));
    };
    const cuanto = pide && pide.total > pide.paso * 2 && v.panel({ titulo: '¿Cuánto le pides primero?' }, v.deslizador({ nombre: `De ${pesos(pide.total)}`, valor: primero, min: pide.paso, max: pide.total, paso: pide.paso, formato: pesos, alMover: dilo }), pideTexto, motivo);
    if (cuanto) { dilo(primero); escogio = true; }
    const deAyer = x.motivo === 'promesa_rota' && x.promesa_para === c.reloj.iso(c.dia - 1) && `Los saldos son ${alCierre(e.v)}. Antes de marcarle, revisa en el banco si ya depositó.`;
    const antes = [`${x.titulo}. ${x.detalle}`, ficha.consejo, ficha.costumbre.texto, deAyer, tambienDebe].filter(Boolean);
    const quedaron = enQueQuedaron();
    hoja.pon({
      ...cabeza,
      cuerpo: [x.suelto ? null : v.panel({ titulo: 'Antes de marcar' }, crea('ul.v-puntos', null, antes.map((t) => crea('li', null, t))), suTelefono), cuanto || null, quedaron].filter(Boolean),
      botones: x.suelto ? [] : [v.boton({ texto: 'Escribir', icono: 'mensaje', alTocar: () => escribe(llamada) }), v.boton({ texto: 'Anotar', icono: 'edita', tipo: 'fuerte', alTocar: () => quedaron.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) })].filter(Boolean),
    });
  }
  function aclaracion() {
    const a = ficha.facturas.find((y) => y.aclaracion)?.aclaracion;
    hoja.pon({ ...cabeza, cuerpo: [
      v.consejo({ titulo: a.motivo, texto: `${a.responsable ? `Lo ve ${a.responsable}. ` : 'Nadie la está viendo. '}Se abrió ${cuando(a.abierta, c.hoy)}. Mientras no se conteste, no cuentes con este pago.`, tono: 'cuidado' }),
      v.panel({ titulo: '¿Cómo va?' }, v.opciones([
        { texto: 'Ya quedó resuelta', nota: 'La factura se vuelve a cobrar', icono: 'si', alTocar: () => guarda('resuelta', `Se resolvió la aclaración de ${quien}`) },
        { texto: `Avísale a ${persona} cómo va`, nota: 'Y pídele que pague la parte en la que sí están de acuerdo', icono: 'mensaje', alTocar: () => escribe(aclaracion) },
        { texto: 'Sigue igual', nota: 'Vuelve a salir en dos días hábiles', icono: 'reloj', alTocar: () => guarda('otro', `La aclaración de ${quien} sigue igual`, { nota: 'La aclaración sigue igual.' }) }]))] });
  }

  // ---------- el mensaje: el texto ya escrito o, si no pasa la revisión de cifras del armazón, la plantilla
  async function escribe(regresar, canal = 'whatsapp') {
    hoja.pon({ titulo: `Escríbele a ${alQue}`, cuerpo: v.espera(3, 'Escribiendo'), regresar });
    const { plantillas, mensajes } = c.textos, op = { caso: x.caso, canal, plantillas, primero: escogio ? primero : null };
    const suyo = mensaje(e.v, x.cliente, { ...op, escritos: mensajes }), fijo = mensaje(e.v, x.cliente, op), d = datosDelMensaje(e.v, x.cliente, x.caso, op);
    const { texto } = await c.ia.redacta({ clave: `mensaje/${x.cliente}`, escrito: suyo.texto, plantilla: fijo.texto, cifras: d.cifras });
    const pregunta = crea('div');
    hoja.pon({ regresar, cuerpo: [
      v.segmentos({ nombre: 'Por dónde', opciones: [{ id: 'whatsapp', nombre: 'WhatsApp' }, { id: 'correo', nombre: 'Correo' }], elegida: canal, alCambiar: (id) => escribe(regresar, id) }),
      v.mensaje({ texto, medio: canal, asunto: suyo.asunto, medios: [canal, 'copiar'], alMandar: (medio) => v.pinta(pregunta, v.panel({ titulo: '¿Ya lo mandaste?' }, crea('p.v-nota', null, falta ? 'Si lo anotas, queda en su historial.' : 'Si no te contesta en dos días hábiles, vuelve a salir en tu lista.'), crea('div.v-dos', null, v.boton({ texto: 'Todavía no', alTocar: () => pregunta.replaceChildren() }), v.boton({ texto: 'Sí, anótalo', icono: 'si', tipo: 'verde', alTocar: () => guarda('mensaje', `Le mandaste mensaje a ${quien}`, { medio: medio === 'correo' ? 'Correo' : 'WhatsApp' }) })))) }),
      pregunta, !falta && enQueQuedaron('¿Ya te contestó?')].filter(Boolean) });
  }

  // ---------- en qué quedaron
  const volver = () => (falta ? aclaracion() : llama ? llamada() : escribe());
  function formulario({ titulo, campos, boton: texto, manda, regresar = volver }) {
    const pinta_ = (error = {}) => hoja.pon({ titulo, sub: `${quien}. ${x.suelto ? `Debe ${pesos(ficha.saldo.valor)} en total` : montoGestion}`, regresar, cuerpo: v.panel({}, crea('div.v-pila', null, campos(error))), botones: [v.boton({ texto, icono: 'si', tipo: 'verde', alTocar: () => { const r = manda(); if (r && !r.ok) pinta_({ [r.falta]: r.texto }); } })] });
    pinta_(); return pinta_;
  }
  const viernes = () => { let d = c.reloj.lunesDe(c.dia) + 4; if (d <= c.dia) d += 7; return d; };
  const aDia_ = (iso) => { for (let d = c.dia; d < c.dia + 400; d += 1) if (c.reloj.iso(d) === iso) return d; return null; };
  function promesa(leido, ojo) {
    const p = leido?.length ? leido.map((y) => ({ monto: y.monto, dia: y.para ? aDia_(y.para) : null })) : [{ monto: Math.min(x.monto.valor, topeC || x.monto.valor), dia: (x.promesa_para && aDia_(x.promesa_para)) ?? viernes() }];
    let abierto = 0, lejos = p.some((y) => y.dia !== null && y.dia - c.dia > 13);            // con dos pagos se abre un calendario a la vez
    const suma = () => p.reduce((s, y) => s + (y.monto || 0), 0), frase = () => p.map((y) => `${pesos(y.monto)} para ${cuando(c.reloj.iso(y.dia), c.hoy)}`).join(' y ');
    const otraVez = formulario({
      titulo: `¿Qué prometió ${persona}?`, boton: 'Anotar la promesa', regresar: leido ? pega : volver,
      campos: (mal) => [
        ojo && v.consejo({ titulo: ojo, tono: 'cuidado' }),
        ...p.flatMap((y, i) => [
          p.length > 1 && crea('h3.cob-pago', null, i ? 'Segundo pago' : 'Primer pago', i > 0 && v.enlace({ texto: 'Quitar', alTocar: () => { p.splice(i, 1); abierto = 0; otraVez(); } })),
          enPesos({ nombre: 'Cuánto', valor: y.monto, error: i === p.length - 1 ? mal.monto : null, ayuda: i || p.length > 1 ? null : escogio && primero < x.monto.valor ? `Ibas a pedirle primero ${pesos(primero)}. En total son ${pesos(x.monto.valor)}.` : null, alCambiar: (n) => { y.monto = n; } }),
          p.length > 1 && i !== abierto ? crea('p.cob-dia', null, crea('span', null, y.dia === null ? 'Sin día' : mayuscula(cuando(c.reloj.iso(y.dia), c.hoy).replace(/^el /, ''))), v.enlace({ texto: 'Cambiar el día', icono: 'calendario', alTocar: () => { abierto = i; otraVez(mal); } }))
            : v.calendario({ nombre: 'Para qué día', reloj: c.reloj, elegido: y.dia, semanas: lejos ? 9 : 3, error: mal.para, alCambiar: (d) => { y.dia = d; } }),
          (p.length < 2 || i === abierto) && !lejos && v.enlace({ texto: 'Es para más adelante', icono: 'calendario', alTocar: () => { lejos = true; otraVez(mal); } })]),
        p.length < 2 && v.boton({ texto: 'Lo va a pagar en dos partes', icono: 'mas', chico: true, alTocar: () => { const todo = x.monto.valor; if (pide && (p[0].monto === todo || !p[0].monto) && primero < todo) p[0].monto = primero; p.push({ monto: Math.max(0, Math.round((todo - (p[0].monto || 0)) * 100) / 100) || null, dia: (p[0].dia ?? viernes()) + 7 }); abierto = 1; otraVez(); } })],
      manda: () => p.some((y) => y.dia === null) ? { ok: false, falta: 'para', texto: 'Escoge el día.' } : guarda('prometio', `${quien} prometió ${p.every((y) => y.monto) ? frase() : ''}`, { monto: suma(), para: c.reloj.iso(p[0].dia), pagos: p.map((y) => ({ monto: y.monto, para: c.reloj.iso(y.dia) })) }),
    });
  }
  function pega() {
    let texto = '';
    const lee = (mal) => hoja.pon({ titulo: 'Pega lo que te contestó', sub: `${quien}. La app propone los datos y tú confirmas antes de anotar`, regresar: volver, cuerpo: v.panel({}, v.campo({ nombre: 'Su mensaje', tipo: 'textarea', renglones: 4, valor: texto, error: mal, ejemplo: 'Te deposito 200 mil el viernes y el resto el otro viernes.', alCambiar: (t) => { texto = t; } })), botones: [v.boton({ texto: 'Leer mensaje', icono: 'pegar', tipo: 'fuerte', alTocar: () => {
      const r = leeRespuesta(texto, { hoy: c.hoy, debe: x.monto.valor, promesa: porConfirmar ? x.promesa_para : null });
      if (r.tipo === 'confirmo') hoja.pon({ titulo: `${persona} confirmó`, sub: quien, regresar: pega, cuerpo: v.consejo({ titulo: `Su promesa queda igual: ${suPromesa}`, texto: 'Si el pago no llega ese día, vuelve a salir en tu lista.', tono: 'bien' }), botones: [v.boton({ texto: 'Anotarlo', icono: 'si', tipo: 'verde', alTocar: confirmo })] });
      else if (r.tipo === 'buscar') despues(aDia_(r.volver)); else if (r.tipo === 'prometio') promesa(r.pagos, r.aviso); else if (r.tipo === 'dice_que_pago') pago('dice', r); else if (r.tipo === 'pidio_aclaracion') reclamo(r.motivo);
      else lee(r.falta === 'texto' ? 'Pega aquí su mensaje.' : r.falta === 'niega' ? 'Dice que no puede pagar y no da otra fecha. Pregúntale cuándo sí.' : r.falta === 'fecha' ? 'Dice que sí, pero no dice cuánto ni cuándo. Escoge tú en qué quedaron.' : 'No encontré un monto ni una fecha. Escoge tú en qué quedaron.');
    } })] });
    lee();
  }
  /** Contestó, pero no prometió nada: pidió que lo busquen otro día. */
  function despues(dia) {
    let D = dia;
    hoja.pon({ titulo: `¿Cuándo buscas a ${persona}?`, sub: `${quien}. No prometió un pago`, regresar: pega, cuerpo: v.panel({}, v.calendario({ nombre: 'Búscalo', reloj: c.reloj, elegido: D, semanas: 3, alCambiar: (d) => { D = d; } })),
      botones: [v.boton({ texto: 'Anotarlo', icono: 'si', tipo: 'verde', alTocar: () => guarda('otro', `${quien} pidió que lo busques ${cuando(c.reloj.iso(D), c.hoy)}`, { volver: c.reloj.iso(D), nota: 'Pidió que lo busquen otro día.' }) })] });
  }
  /** De qué factura es, si debe más de una. Sin escoger, la app usa las que hoy se le cobran y luego la más vieja. */
  const siguiente = c.dia + habil(aDia(c.hoy), 1) - aDia(c.hoy), deHoy = x.suelto ? [] : abiertas.filter((f) => x.facturas?.includes(f.factura));
  const deCual = (elige, nota = 'Y si sobra, de la más vieja') => abiertas.length > 1 && v.panel({ titulo: '¿De qué factura?' }, v.opciones([(nota || deHoy.length > 1) && { texto: 'De las que se le cobran hoy', nota: nota ?? `Son ${deHoy.length}`, icono: 'lista', alTocar: () => elige(null) }, ...abiertas.map((f) => ({ texto: `Factura ${f.folio ?? 'sin folio'}`, nota: mayuscula(f.texto.toLowerCase()), valor: pesos(f.saldo), icono: 'facturas', alTocar: () => elige(f) }))].filter(Boolean)));
  function pago(como = 'banco', leido = null) {
    let monto = leido?.pagos[0]?.monto ?? Math.min(x.monto.valor, topeC || x.monto.valor), suya = null;
    const luego = leido?.despues && `También dice que ${leido.despues.monto ? `paga ${pesos(leido.despues.monto)}` : 'paga lo demás'} ${cuando(leido.despues.para, c.hoy)}. Cuando termines aquí, anótalo como promesa.`;
    const pinta_ = (mal = {}) => {
      const dice = como === 'dice';
      hoja.pon({ titulo: dice ? `${persona} dice que ya pagó` : `¿Cuánto pagó ${persona}?`, sub: `${quien}. ${x.suelto ? 'Debe' : 'Hoy se le cobran'} ${pesos(x.suelto ? ficha.saldo.valor : x.monto.valor)}`, regresar: leido ? pega : volver, cuerpo: v.panel({}, crea('div.v-pila', null, luego && v.consejo({ titulo: luego, tono: 'azul' }),
        dice ? crea('p', null, `Pídele el comprobante. Ese monto sigue contando en lo que te debe hasta que veas el pago en el banco, y el cliente vuelve a salir en tu lista ${cuando(c.reloj.iso(siguiente), c.hoy)}.`)
          : [enPesos({ nombre: 'Cuánto', valor: monto, error: mal.monto, ayuda: 'Si pagó una parte, cambia el monto.', alCambiar: (n) => { monto = n; } }),
            abiertas.length > 1 && crea('p.cob-dia', null, crea('span', null, suya ? `De la factura ${suya.folio ?? 'sin folio'}` : 'De lo que se le cobra hoy'), v.enlace({ texto: 'Es de otra factura', icono: 'facturas', alTocar: () => hoja.pon({ titulo: '¿De qué factura es el pago?', sub: quien, regresar: () => pinta_(), cuerpo: deCual((f) => { suya = f; if (f) monto = f.saldo; pinta_(); }) }) })),
            crea('p.v-nota', null, 'Si facturaste a crédito (PPD), emite el complemento de pago a más tardar el día 5 del mes que sigue.')])),
      botones: dice ? [v.boton({ texto: 'Ya lo vi en el banco', alTocar: () => { como = 'banco'; pinta_(); } }), v.boton({ texto: `Revisar ${cuandoCorto(c.reloj.iso(siguiente), c.hoy)}`, icono: 'reloj', tipo: 'verde', alTocar: () => guarda('dice_que_pago', `${quien} dice que ya pagó`) })]
        : [v.boton({ texto: 'Anotar el pago', icono: 'si', tipo: 'verde', alTocar: () => { const r = guarda('pago', `${quien} pagó ${pesos(monto ?? 0)}`, { monto, facturas: suya ? [suya.factura] : null }); if (!r.ok) pinta_({ [r.falta]: r.texto }); } })] });
    };
    pinta_();
  }
  function reclamo(leido) {
    let suya = deHoy.length > 1 ? null : deHoy[0] ?? abiertas[0] ?? null, motivo = leido ?? '', responsable = '';
    const escoge = () => hoja.pon({ titulo: `¿Qué reclama ${persona}?`, sub: `${quien}. Mientras se aclara, no cuentes con este pago`, regresar: volver, cuerpo: v.panel({}, v.opciones([...RECLAMOS.map((r) => ({ texto: r.texto, nota: `Lo ve ${r.area}`, icono: r.area === 'Almacén' ? 'baja' : r.area === 'Ventas' ? 'etiqueta' : 'facturas', alTocar: () => { motivo = r.texto; responsable = r.area; detalla(); } })), { texto: 'Otra cosa', icono: 'edita', alTocar: () => { motivo = ''; responsable = ''; detalla(); } }])) });
    const detalla = () => formulario({ titulo: `¿Qué reclama ${persona}?`, boton: 'Anotar la aclaración', regresar: leido ? pega : escoge, campos: (mal) => [
      v.campo({ nombre: 'Qué reclama', valor: motivo, ejemplo: 'Llegaron dos cajas de menos', error: mal.motivo, alCambiar: (t) => { motivo = t; } }),
      v.campo({ nombre: 'Quién lo va a ver', valor: responsable, ejemplo: 'Una persona o un área', ayuda: 'Con el nombre de una persona se resuelve más rápido que con un área.', alCambiar: (t) => { responsable = t; } }),
      abiertas.length > 1 && crea('p.cob-dia', null, crea('span', null, suya ? `De la factura ${suya.folio ?? 'sin folio'}` : `De las ${deHoy.length} facturas que se le cobran hoy`), v.enlace({ texto: 'Es de otra factura', icono: 'facturas', alTocar: () => hoja.pon({ titulo: '¿Qué factura reclama?', sub: quien, regresar: detalla, cuerpo: deCual((f) => { suya = f; detalla(); }, null) }) }))],
    manda: () => guarda('pidio_aclaracion', `${quien} pidió una aclaración`, { motivo, responsable: responsable.trim() || null, facturas: suya ? [suya.factura] : null }) });
    if (leido) detalla(); else escoge();
  }
  function nadie() {
    const van = ficha.hoy?.intentos ?? 0, anota_ = (d) => guarda('no_contesto', `${quien} no contestó. Búscalo ${d === c.dia ? 'más tarde' : cuando(c.reloj.iso(d), c.hoy)}`, { volver: c.reloj.iso(d) });
    hoja.pon({ titulo: `${persona} no contestó`, sub: van ? `Con esta van ${van + 1} llamadas sin respuesta` : '¿Cuándo lo buscas otra vez?', regresar: volver, cuerpo: [
      van >= 2 && ficha.vendedor && v.consejo({ titulo: `Pídele ayuda a ${ficha.vendedor}`, texto: 'Es quien le vende a este cliente y puede que sí le contesten.', tono: 'cuidado' }),
      v.panel({}, v.opciones([{ texto: 'Hoy más tarde', nota: 'Se queda en la lista', icono: 'reloj', alTocar: () => anota_(c.dia) }, { texto: mayuscula(cuando(c.reloj.iso(siguiente), c.hoy)), nota: 'Vuelve a salir ese día', icono: 'calendario', alTocar: () => anota_(siguiente) }])),
      v.panel({ titulo: 'Otro día' }, v.calendario({ nombre: 'Búscalo', reloj: c.reloj, elegido: null, desde: c.dia, semanas: 2, alCambiar: anota_ }))].filter(Boolean) });
  }
  if (falta) aclaracion(); else if (llama && paso !== 'mensaje') llamada(); else escribe(paso === 'mensaje' && llama ? llamada : undefined);
}
