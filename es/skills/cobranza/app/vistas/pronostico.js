// Pantalla «Pronóstico»: cuánto va a entrar en las próximas ocho semanas, qué tan seguro es y cómo mandárselo a Tesorería.
import { comparaPronostico, fechaCorta, pantallaPronostico, plural, paraTesoreria, pesos, redondeaQueSume } from '../../motor/logica.js';
import { cerrada, crea, g, v } from './comunes.js';

/** Con pagos cargados, cada quien llega como suele pagar. Con puros saldos no se conoce la costumbre de nadie: llega el día en que vence. */
const comoLlega = (k) => (k.con_costumbre ? { todos: 'Como suelen pagar', uno: 'Como suele pagar', paso: 'Ya pasó el día en que suelen pagar' } : { todos: 'Cuando vence', uno: 'Cuando vence', paso: 'Ya se venció' });
const SERIES = (k) => [{ id: 'ya', nombre: 'Ya entró', color: 'verde' }, { id: 'prom', nombre: 'Prometido', color: 'azul' }, { id: 'cost', nombre: comoLlega(k).todos, color: 'claro' }];

export function pantallaDePronostico(e, c) {
  const m = c.mem, base = pantallaPronostico(e.v);
  const op = { se_atrasan: !!m.atrasan && !!base.grandes.length, sin: (m.sin ?? []).filter((id) => base.grandes.some((x) => x.cliente === id)) };
  const simula = op.se_atrasan || op.sin.length > 0, k = simula ? pantallaPronostico(e.v, op) : base;
  if (k.vacio) return v.panel({}, v.vacio({ icono: 'caja', titulo: k.vacio.titulo, texto: k.vacio.que_hacer }));
  const hayBarras = base.grandes.length > 0 || k.esta.ya_entro.valor > 0;
  const elegida = k.semanas.find((s) => s.semana === (m.semana ?? 1)) ?? k.semanas[0], s0 = k.semanas[0];
  const cambia = (que) => { Object.assign(m, que); c.pinta(); };
  // En una empresa chica las barras en millones dirían todas $0.1
  const miles = Math.max(...k.semanas.map((s) => s.en_total)) < 999500, enMiles = (x) => `${x < 0 ? '−' : ''}$${Math.round(Math.abs(x) / 1000).toLocaleString('en-US')}`;
  // Quien usa el teclado se queda donde estaba: en el mismo interruptor o en la misma barra.
  const llave = (clave, op) => { const x = v.interruptor(op); x.querySelector('input').dataset.foco = `pronostico-${clave}`; return x; };
  const barra = (id) => {
    const tecla = document.activeElement?.closest?.('[data-toca]') && document.activeElement.matches(':focus-visible'); cambia({ semana: id });
    // La gráfica se dibuja otra vez cuando mide su ancho y suelta el foco: se le regresa durante medio segundo, salvo que la persona ya esté en otro lado.
    let cuadros = 0; const regresa = () => { if (document.activeElement === document.body || !document.activeElement) document.querySelectorAll('.v-columnas [data-toca]')[k.semanas.findIndex((s) => s.semana === id)]?.focus({ preventScroll: true }); if ((cuadros += 1) < 30) requestAnimationFrame(regresa); };
    if (tecla) requestAnimationFrame(regresa);
  };
  const antes = c.luego('semana pasada', () => { const a = e.semanaPasada(); return a ? comparaPronostico(a, e.v) : null; });
  return [
    v.frase({ titulo: k.frase, texto: k.frase_detalle, cuenta: s0.en_total ? cuentaDe(s0, k) : null, acciones: v.boton({ texto: simula ? 'Mandar este escenario' : 'Mandar el pronóstico', icono: 'mensaje', tipo: 'claro', alTocar: () => mandaPronostico(e, op) }) }),
    hayBarras && v.rejilla('ancha-angosta',
      v.panel({}, g.barrasPorSemana({
        titulo: `Lo que entra por semana, en ${miles ? 'miles de pesos' : 'millones de pesos'}`, ...(miles && { formato: enMiles }), sub: 'Solo lo que ya se facturó', series: SERIES(k).filter((x) => x.id !== 'ya' || s0.ya_entro.valor), elegida: elegida.semana, alto: c.compu ? 270 : 224,
        semanas: k.semanas.map((s) => { const [, d, mes] = fechaCorta(s.desde).split(' '); return { id: s.semana, etiqueta: [d, mes], valores: { ya: s.ya_entro.valor, prom: s.prometido.valor, cost: s.por_costumbre.valor } }; }), alTocar: (s) => barra(s.id),
      }), crea('p.v-nota', null, 'De la quinta semana en adelante falta lo que vendas de aquí a esa fecha.')),
      base.grandes.length > 0 && v.panel({ titulo: 'Prueba qué pasaría' },
        llave('atrasan', { texto: '¿Y si se atrasan?', nota: 'Todos pagan una semana después, salvo quienes ya prometieron fecha. Si un cliente casi nunca cumple, su promesa pasa a «Sin fecha».', prendido: op.se_atrasan, alCambiar: (si) => cambia({ atrasan: si }) }),
        crea('h3.cob-sub', null, '¿Y si no me paga…?'),
        base.grandes.map((x) => llave(x.cliente, { texto: x.nombre, nota: `En ocho semanas se espera que pague ${pesos(x.monto)}${x.sin_fecha ? `, y otros ${pesos(x.sin_fecha)} no tienen fecha de pago` : ''}`, prendido: op.sin.includes(x.cliente), alCambiar: (si) => cambia({ sin: si ? [...op.sin, x.cliente] : op.sin.filter((y) => y !== x.cliente) }) })),
        simula && !c.compu && crea('p.cob-efecto', { 'aria-live': 'polite' }, k.frase),
        simula && v.boton({ texto: 'Volver al pronóstico normal', icono: 'reinicia', chico: true, alTocar: () => cambia({ atrasan: false, sin: [] }) }))),
    v.rejilla('mitades',
      hayBarras && quienPaga(elegida, k, c),
      crea('div.v-pila', null,
        v.panel({ titulo: 'Lo que no está en las barras' }, v.cuenta(cerrada({ renglones: [{ nombre: 'Sin fecha', valor: k.sin_fecha.valor, nota: `${comoLlega(k).paso} y no han dicho cuándo pagan.` }, { nombre: 'En aclaración', valor: k.en_aclaracion.valor, nota: 'No cuentes con este dinero hasta que se resuelva.' }, { nombre: 'Después de estas ocho semanas', valor: k.despues.valor }, ...(k.no_paga.valor ? [{ nombre: 'Lo que supusiste que no te pagan', valor: k.no_paga.valor }] : [])].filter((x) => x.valor), total: { nombre: 'Fuera de las barras', valor: [k.sin_fecha, k.en_aclaracion, k.despues, k.no_paga].reduce((s, x) => s + Math.round(x.valor * 100), 0) / 100 } })),
          crea('div.cob-ligas', null, k.sin_fecha.valor > 0 && v.enlace({ texto: 'Quién no ha dicho cuándo', icono: 'clientes', alTocar: () => clientes('Sin fecha', k.sin_fecha, c) }), k.en_aclaracion.valor > 0 && v.enlace({ texto: 'Quién está en aclaración', icono: 'aclaracion', alTocar: () => clientes('En aclaración', k.en_aclaracion, c) }), v.verCuenta({ texto: 'Ver cómo cuadra con lo que te deben', titulo: 'Todo lo que te deben, según cuándo llega', renglones: k.cuadre.suma.cuenta.partes.map((p) => ({ nombre: p.que, valor: p.valor })), total: { nombre: 'Lo que te deben en total', valor: k.cuadre.cartera } }))),
        antes && loQueSeEsperaba(antes, c))),
  ];
}

const cuentaDe = (s, k) => ({
  titulo: s.semana === 1 ? 'La cuenta de esta semana' : `La cuenta de la semana ${s.texto.replace(/^Del/, 'del')}`, renglones: [s.ya_entro.valor && { nombre: 'Ya entró', valor: s.ya_entro.valor }, { nombre: 'Prometido', valor: s.prometido.valor }, { nombre: comoLlega(k).todos, valor: s.por_costumbre.valor }].filter(Boolean), total: { nombre: 'Total de la semana', valor: s.en_total },
  nota: s.semana === 1 && k.esta.depende.valor > 0 ? `La lista de hoy trae otros ${pesos(k.esta.depende.valor)} en duda. Aquí quedan fuera porque están en otra semana o sin fecha.${k.lista_dentro ? ` Los otros ${pesos(k.lista_dentro)} de la lista ya están en esta cuenta.` : ''}` : null,
});

/** El pronóstico para quien lleva la tesorería: se puede corregir antes de mandarlo y no lleva nombres de clientes. */
function mandaPronostico(e, op) {
  const p = paraTesoreria(e.v, op); if (!p) return;
  const h = v.abreHoja({ titulo: 'Mándaselo a quien lleva la tesorería', sub: 'Dice cuánto entra cada semana y qué está en duda, sin nombres de clientes.', imagen: 'whatsapp', cuerpo: v.mensaje({ texto: p.texto, medio: 'correo', asunto: p.asunto, medios: ['whatsapp', 'correo', 'copiar'], alMandar: (m) => { if (m !== 'copiar') h.cierra(); } }) });
}

/** Quién paga en la semana que se tocó, y con qué certeza. */
function quienPaga(s, k, c) {
  const l = [['ya_entro', 'Ya pagó', 'bien'], ['prometido', 'Prometió', 'azul'], ['por_costumbre', comoLlega(k).uno, 'gris']].flatMap(([campo, texto, tono]) => s[campo].cuenta.partes.map((x) => ({ nombre: x.que, monto: pesos(x.valor), valor: x.valor, motivo: { texto, tono, icono: tono === 'gris' ? 'calendario' : null }, contexto: x.facturas.length > 1 ? `${x.facturas.length} facturas` : null, alTocar: () => c.ve('cliente', x.cliente, { de: 'pronostico' }), punta: true }))).sort((a, b) => b.valor - a.valor);
  return v.panel({ titulo: s.semana === 1 ? 'Cobros de esta semana' : `Quién paga ${s.texto.replace(/^Del/, 'del')}`, lado: v.verCuenta(cuentaDe(s, k)) },
    s.semana !== 1 && s.en_total > 0 && crea('p.v-nota', null, `Se esperan ${pesos(s.en_total)}.`),
    v.lista({ suelta: true, compacta: true, limite: c.compu ? 8 : 5, filas: l, vacio: { icono: 'caja', titulo: 'No se esperan pagos en esa semana', texto: 'Toca otra semana en la gráfica.' } }));
}
function clientes(titulo, cifra, c) {
  v.abreHoja({ titulo, sub: `${pesos(cifra.valor)} de ${plural(cifra.cuenta.partes.length, 'cliente', 'clientes')}`, imagen: 'personas', cuerpo: v.lista({ filas: cifra.cuenta.partes.map((x) => ({ nombre: x.que, monto: pesos(x.valor), contexto: `${x.facturas.length} ${x.facturas.length === 1 ? 'factura' : 'facturas'}`, alTocar: () => { v.cierraHoja(); c.ve('cliente', x.cliente, { de: 'pronostico' }); }, punta: true })), limite: 20 }) });
}
const rangoCorto = (x) => `Del ${fechaCorta(x.desde).split(' ').slice(1).join(' ')} al ${fechaCorta(x.hasta).split(' ').slice(1).join(' ')}`;
/** Lo que se esperaba contra lo que entró, con los clientes que explican la diferencia. */
function loQueSeEsperaba(r, c) {
  const mas = r.diferencia >= 0, dif = Math.round(r.entro.valor) - Math.round(r.esperado.valor), signo = (n) => `${n > 0 ? '+' : '−'}${pesos(Math.abs(n))}`, suman = redondeaQueSume([...r.quien.map((x) => x.diferencia), r.los_demas?.diferencia ?? 0]);
  return v.panel({ titulo: 'Lo que se esperaba y lo que entró', sub: rangoCorto(r) },
    g.barrasOrdenadas({ titulo: 'Esperado contra lo que entró', sinCabeza: true, ordena: false, formato: pesos, filas: [{ nombre: 'Se esperaban', valor: r.esperado.valor, tono: 'claro' }, { nombre: 'Entraron', valor: r.entro.valor, tono: 'verde' }] }),
    r.quien.length > 0 && crea('p.v-nota', null, `Entraron ${pesos(Math.abs(dif))} ${mas ? 'más' : 'menos'} de lo esperado. Estas son las diferencias más grandes:`),
    v.cambios([...r.quien.map((x, i) => ({ nombre: x.nombre, texto: x.causa, tono: x.diferencia > 0 ? 'bien' : 'mal', monto: signo(suman[i]), href: c.liga('cliente', x.cliente, { de: 'pronostico' }) })), r.los_demas && { nombre: `Otros ${r.los_demas.clientes} clientes`, texto: 'Todos juntos', tono: 'gris', icono: 'clientes', monto: signo(suman.at(-1)) }].filter(Boolean)));
}
