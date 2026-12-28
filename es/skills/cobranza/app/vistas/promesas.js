// Pantalla «Promesas»: qué viene, qué no se cumplió, qué se cumplió y qué cambió de fecha.
import { cuandoCorto, enPalabra, fechaCorta, mayuscula, pantallaPromesas, pesos } from '../../motor/logica.js';
import { crea, g, v } from './comunes.js';
import { laFicha } from './ficha.js';
import { gestiona } from './gestion.js';

export function pantallaDePromesas(e, c) {
  const p = pantallaPromesas(e.v), vienen = [...p.esta_semana, ...p.mas_adelante], enLista = new Map((e.hoy.lista ?? []).map((x) => [x.cliente, x]));
  if (p.vacio) return v.panel({}, v.vacio({ icono: 'promesa', titulo: p.vacio.titulo, texto: p.vacio.que_hacer }));
  const GRUPOS = [
    { id: 'vienen', nombre: 'Por cumplirse', son: [...vienen, ...p.detenidas], vacio: ['Nadie ha prometido un pago', 'Cuando alguien te dé una fecha, anótala desde su ficha.'] }, { id: 'rotas', nombre: 'No cumplieron', son: [...p.vencidas, ...p.ya_cubiertas], vacio: ['Nadie ha faltado a su promesa', `Aquí salen las de los últimos ${p.dias} días.`] },
    { id: 'cumplidas', nombre: 'Cumplieron', son: p.cumplidas, vacio: ['Todavía no se cumple ninguna', `Aquí salen las de los últimos ${p.dias} días.`] }, ...(p.cambiaron.length ? [{ id: 'cambiaron', nombre: 'Cambiaron la fecha', son: p.cambiaron, vacio: ['', ''] }] : []),
  ];
  const grupo = GRUPOS.find((x) => x.id === c.mem.grupo) ?? GRUPOS.find((x) => x.son.length) ?? GRUPOS[0], k = p.cumplimiento, m = (x) => x.valor, abre = (id) => { if (!c.compu) return c.ve('cliente', id, { de: 'promesas' }); c.mem.cliente = id; c.pinta(); };
  const elegido = grupo.son.some((x) => x.cliente === c.mem.cliente) ? c.mem.cliente : grupo.son[0]?.cliente;
  const fila = (x) => {
    const suyo = enLista.get(x.cliente), base = { id: x.id, nombre: x.nombre, monto: pesos(x.monto), alTocar: () => abre(x.cliente), elegido: c.compu && x.cliente === elegido, punta: true };
    if (grupo.id === 'vienen' && x.detenido) return { ...base, motivo: { texto: 'En aclaración', tono: 'cuidado' }, contexto: x.pendiente ? `Se cuentan ${pesos(x.pendiente)} para ${x.cuando}` : `Era para ${x.cuando}. No se cuenta hasta que se resuelva` };
    if (grupo.id === 'vienen') return { ...base, motivo: { texto: `Para ${x.cuando}`, tono: 'azul' }, contexto: mayuscula(x.cumplio), ...(suyo ? { boton: { texto: 'Confirmar', icono: 'promesa', alTocar: () => gestiona(suyo, e, c) } } : {}) };
    if (grupo.id === 'rotas') return { ...base, motivo: { texto: x.estado === 'en_parte' ? `Pagó ${pesos(x.pagado)}` : `Era para ${x.cuando}`, tono: x.estado === 'en_parte' ? 'cuidado' : 'mal' }, contexto: x.despues ? x.despues : mayuscula(x.cumplio), ...(suyo && !x.despues ? { boton: { texto: 'Llamar', icono: 'telefono', alTocar: () => gestiona(suyo, e, c) } } : {}) };
    if (grupo.id === 'cumplidas') return { ...base, monto: pesos(x.pagado), motivo: { texto: `Pagó ${cuandoCorto(x.pago_el, c.hoy)}`, tono: 'bien' }, contexto: mayuscula(x.cumplio) };
    return { ...base, motivo: { texto: `Era para ${x.cuando}`, tono: 'cuidado' }, contexto: x.ahora ? `Ahora son ${pesos(x.ahora.monto)} para ${x.ahora.cuando}` : 'Ya no dio otra fecha' };
  };
  const series = [{ id: 'llego', nombre: 'Llegó a tiempo', color: 'verde' }, { id: 'no', nombre: 'No llegó a tiempo', color: 'rojo' }, { id: 'viene', nombre: 'Por cumplirse', color: 'azul' }];
  return [
    v.frase({
      titulo: p.frase, texto: [k.texto, k.detalle, k.aparte].filter(Boolean).join(' '),
      cuenta: k.de > 0 && { titulo: `Lo prometido en los últimos ${p.dias} días`, renglones: k.dinero.cuenta.partes.filter((x) => x.valor).map((x) => ({ nombre: x.que, valor: x.valor })), total: { nombre: `Prometido en ${k.de} ${k.de === 1 ? 'promesa' : 'promesas'}`, valor: k.dinero.valor }, nota: 'Llegó a tiempo lo que entró a más tardar un día después de la fecha. Si alguien prometió dos veces la misma factura, se cuenta una vez.' },
    }),
    v.rejilla('lista-ficha',
      v.completo(v.panel({}, g.barrasPorSemana({ titulo: 'Lo prometido por semana (en miles de pesos)', formato: (n) => `$${Math.round(n / 1000).toLocaleString('es-MX')}`, series, semanas: p.por_semana.map((s) => { const [, d, mes] = fechaCorta(s.desde).split(' '); return { id: s.desde, etiqueta: [d, mes], valores: { llego: m(s.llego), no: m(s.no_llego), viene: m(s.por_cumplirse) } }; }), elegida: p.por_semana.find((s) => s.es_esta)?.desde, alto: c.compu ? 190 : 176, alTocar: (s) => verSemana(p.por_semana.find((x) => x.desde === s.id), c) }), dosVeces(p.por_semana) && crea('p.v-nota', null, 'Si un cliente incumplió dos veces la misma factura, aparece en ambas semanas.'))),
      v.panel({ titulo: 'Las promesas', clase: 'cob-promesas' },
        v.segmentos({ nombre: 'Cuáles', opciones: GRUPOS.map((x) => ({ id: x.id, nombre: [crea('b', null, String(x.son.length)), crea('span', null, x.nombre, x.mas && crea('span.cob-largo', null, x.mas))] })), elegida: grupo.id, alCambiar: (id) => { c.mem.grupo = id; c.pinta(); } }),
        v.lista({ suelta: true, filas: grupo.son.map(fila), limite: 12, columnas: { nombre: 'Cliente', monto: grupo.id === 'cumplidas' ? 'Pagó' : 'Prometió' }, vacio: { icono: 'promesa', titulo: grupo.vacio[0], texto: grupo.vacio[1] } })),
      elegido != null && v.soloCompu(laFicha(elegido, e, c, 'lado'))),
  ];
}
/** La misma factura prometida dos veces y sin cumplir se ve en dos barras, y parece el doble. */
const dosVeces = (semanas) => { const l = semanas.flatMap((s) => s.no_llego.cuenta.partes.map((x) => `${x.que}|${x.valor}`)); return new Set(l).size < l.length; };
function verSemana(s, c) {
  if (!s) return;
  const filas = [['llego', 'Llegó a tiempo', 'bien'], ['no_llego', 'No llegó a tiempo', 'mal'], ['por_cumplirse', 'Por cumplirse', 'azul']].flatMap(([k, texto, tono]) => s[k].cuenta.partes.map((x) => ({ nombre: x.que, monto: pesos(x.valor), motivo: { texto, tono }, contexto: mayuscula(cuandoCorto(x.para, c.hoy)), alTocar: () => { v.cierraHoja(); c.ve('cliente', x.cliente, { de: 'promesas' }); }, punta: true })));
  v.abreHoja({ titulo: `Semana del ${fechaCorta(s.desde).split(' ').slice(1).join(' ')}`, sub: s.promesas ? `${mayuscula(enPalabra(s.promesas))} ${s.promesas === 1 ? 'promesa' : 'promesas'} por ${pesos(s.prometido)}` : 'Nadie prometió pagar esa semana', imagen: 'calendario', cuerpo: v.lista({ filas, vacio: { icono: 'promesa', titulo: 'No hubo promesas', texto: 'Escoge otra semana en la gráfica.' } }) });
}
