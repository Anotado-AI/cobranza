/* Los dibujos chicos del inicio: una mirada a los datos de cada app, sin ejes ni números de más. Se acomodan solos al ancho de su ficha.
   No hacen cuentas: reciben los montos y solo los ponen a escala. `titulo` va arriba, en chico, y dice qué se dibuja; `dice` es lo que oye
   quien no ve la pantalla. */
import { crea } from './base.js';

const pct = (x) => `${Math.max(0, Math.min(100, x * 100)).toFixed(2)}%`;
const dibujo = (clase, { dice, titulo }, ...hijos) => crea('div.c-con-titulo', null, titulo && crea('p.c-titulo', null, titulo), crea(`div.c-dibujo.${clase}`, { role: 'img', 'aria-label': dice }, hijos));

/* El nombre de un bloque sale completo o no sale: primero se hace más chico y, si ni así cabe, se esconde. Se revisa cuando cambia el ancho. */
const cabe = (x) => x.scrollWidth <= x.clientWidth;
const caben = globalThis.ResizeObserver && new ResizeObserver((l) => l.forEach(({ target }) => target.querySelectorAll('em').forEach((x) => {
  x.hidden = false; delete x.dataset.chico;
  if (!cabe(x)) { x.dataset.chico = ''; x.hidden = !cabe(x); }
})));

/** Bloques contra una meta, como la nómina o el límite de inversión. bloques: [{ monto, nombre, estado }], estado: 'pendiente', 'hecho', 'detenido' o
    'fuera'. El nombre es corto y sale si cabe en su bloque. meta: { monto, texto }. */
export function bloques({ bloques: l, meta, dice, titulo }) {
  const suma = l.reduce((s, b) => s + b.monto, 0), tope = Math.max(suma, meta?.monto ?? 0) * 1.01 || 1;
  let van = 0; const cruza = (b) => { const de = van; van += b.monto; return !!meta && meta.monto > de && meta.monto < van; };       // sobre el bloque que cruza la raya no se escribe
  const riel = crea('div.c-riel', null, l.map((b) => crea('i', { estilo: { width: pct(b.monto / tope) }, datos: { estado: b.estado || 'pendiente' } }, !cruza(b) && b.nombre && crea('em', null, b.nombre))));
  caben?.observe(riel);
  return dibujo('c-bloques', { dice, titulo }, meta && crea('span.c-meta', { estilo: { '--x': pct(meta.monto / tope) }, datos: { lado: meta.monto / tope > 0.5 ? 'izq' : 'der' } }, crea('em', null, meta.texto)), riel);
}
/** Barras. barras: [{ valor, meta, tono, nota }], tono: 'azul', 'claro', 'mal' o 'gris'. Con meta, cada una lleva su rayita. */
export function barras({ barras: l, dice, titulo, pie }) {
  const tope = Math.max(...l.flatMap((b) => [b.valor, b.meta ?? 0]), 1);
  return dibujo('c-barras', { dice, titulo }, crea('div.c-columnas', null, l.map((b) => crea('span', null, crea('i', { estilo: { height: pct(Math.max(0, b.valor) / tope) }, datos: { tono: b.tono || 'azul', nada: b.valor <= 0 || null } }), b.meta != null && crea('u', { estilo: { bottom: pct(b.meta / tope) } })))),
    pie && crea('div.c-pie', null, pie.map((t) => crea('span', null, t))));
}
/* Los textos de una recta que se encimarían suben o bajan un renglón. Se revisa cuando cambia el ancho. */
const rectas = globalThis.ResizeObserver && new ResizeObserver((l) => l.forEach(({ target }) => {
  const filas = { arriba: [], abajo: [] };
  for (const m of target.children) {
    const em = m.firstElementChild, c = em.getBoundingClientRect(), lado = filas['abajo' in m.dataset ? 'abajo' : 'arriba']; if (!c.width) continue;
    let n = lado.findIndex((f) => f.every(([a, b]) => c.right + 7 < a || c.left - 7 > b)); if (n < 0) n = lado.push([]) - 1;
    lado[n].push([c.left, c.right]); em.style.setProperty('--fila', n);
  }
  for (const [lado, l] of Object.entries(filas)) target.parentElement.style.setProperty(`--${lado}`, Math.max(0, l.length - 1));
}));
/** Una recta con sus marcas; se leen mejor si son dos o tres. marcas: [{ valor, texto, tono, abajo }]. */
export function recta({ desde, hasta, marcas, dice, titulo }) {
  const x = (v) => pct((v - desde) / (hasta - desde));
  const linea = crea('div.c-linea', null, marcas.map((m) => crea('span', { estilo: { left: x(m.valor) }, datos: { tono: m.tono || 'gris', abajo: m.abajo || null, borde: (m.valor - desde) / (hasta - desde) > 0.66 ? 'der' : (m.valor - desde) / (hasta - desde) < 0.34 ? 'izq' : null } }, crea('em', null, m.texto))));
  rectas?.observe(linea); return dibujo('c-recta', { dice, titulo }, linea);
}
/** Renglones: un nombre, su barra y su monto. renglones: [{ nombre, valor, meta, texto, tono }], tono: 'azul', 'claro', 'mal' o 'gris'. Con meta, cada uno
    lleva su rayita. Sirve cuando los nombres no caben debajo de una barra. */
export function renglones({ renglones: l, dice, titulo }) {
  const tope = Math.max(...l.flatMap((r) => [r.valor, r.meta ?? 0]), 1);
  return dibujo('c-renglones', { dice, titulo }, l.map((r) => crea('div', { datos: { tono: r.tono || 'azul' } }, crea('span', null, r.nombre), crea('span.c-tira', null, crea('i', { estilo: { width: pct(Math.max(0, r.valor) / tope) } }), r.meta != null && crea('u', { estilo: { left: pct(r.meta / tope) } })), crea('b', null, r.texto))));
}
/** Un cuadrito por cosa. cuadros: ['mal', 'mal', 'gris', …]. */
export const cuadros = ({ cuadros: l, dice, titulo }) => dibujo('c-cuadros', { dice, titulo }, l.map((t) => crea('i', { datos: { tono: t } })));
