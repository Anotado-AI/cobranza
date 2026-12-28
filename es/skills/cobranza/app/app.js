// Lo que hospeda las pantallas: pide los datos al servidor de esta computadora, lee la dirección y pinta la pantalla que toca.
// Las cuentas están en motor/ y las pantallas en vistas/. Aquí no se suma nada.
import * as v from './piezas/componentes.js';
import app from './pantallas.js';
import { archivos, avisoDeArchivos, empieza } from './archivos.js';
import { armaRuta, leeRuta } from '../motor/rutas.js';
import { relojReal } from '../motor/reloj.js';

const { crea } = v, APP = 'cobranza', CLAVE = v.APPS[APP], raiz = document.getElementById('app'), reloj = relojReal({ ahora: () => new Date(`${S.hoy}T12:00:00`) });
raiz.dataset.app = APP;
/** Una pantalla que solo existe con los datos de la persona: ahí carga sus archivos y dice cómo trabaja. */
app.pantallas.archivos = { de: 'hoy', titulo: 'Mis archivos', pinta: archivos };
let S = null, version = 0, hecho = {}, tardes = new Map(), mem = {}, viva = null, ruta = null, ancho = v.enCompu();
const alturas = new Map(), camino = [];
history.scrollRestoration = 'manual';

/** Habla con el servidor de esta computadora y con nadie más. Al guardar dice sobre qué versión lo hizo: si algo cambió mientras tanto, no se encima. */
async function pide(donde, cuerpo) {
  const r = await fetch(donde, cuerpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: S?.datos?.version, ...cuerpo }) } : {}).catch(() => { throw Object.assign(new Error(`La app se cerró${cuerpo && donde !== '/lee' ? ' y esto no se guardó' : ''}. Ábrela otra vez con «Abrir mi cobranza», el archivo que está en tu carpeta.`), { propio: true }); }), x = await r.json();
  if (r.status === 409) { await pide('/datos'); pinta(); }
  if (!r.ok) throw Object.assign(new Error(x.error), { falta: x.falta, propio: true });
  if (!('hoy' in x)) return x;
  S = x; version += 1; hecho = {}; tardes = new Map(); return x.hizo;
}
const conAviso = async (fn) => { try { return await fn(); } catch (e) { if (!e.propio) console.error(e); v.aviso(e.propio ? e.message : 'Algo falló y la app no pudo hacerlo. Vuelve a intentarlo y, si sigue igual, díselo a tu IA.', { tono: 'mal' }); return null; } };
const nombre = () => S.datos?.empresa?.nombre ?? 'Cobranza';
const calcula = () => (hecho.e ??= app.calcula({ datos: S.datos, hoy: S.hoy, semana: S.semana && { hoy: S.semana.hoy, datos: S.semana.datos === 'los de ahora' ? S.datos : S.semana.datos === 'los de antes' ? S.antes.datos : S.semana.datos } }));
const capturas = () => (S.datos?.bitacora ?? []).map((x) => ({ ...x, dia: reloj.dia(x.fecha) }));

function contexto() {
  return {
    E: {}, S, hoy: S.hoy, dia: reloj.hoy, reloj, capturas: capturas(), ruta, mem, compu: v.enCompu(), propia: true, textos: { plantillas: S.plantillas },
    // Los mensajes salen de motor/plantillas.json, o de tu app/plantillas.json, con las cifras puestas. Ninguna IA los escribe
    ia: { redacta: async ({ escrito, plantilla }) => ({ texto: escrito ?? plantilla, de: 'plantilla' }) },
    liga: (pantalla, id, consulta) => armaRuta({ app: APP, pantalla, id, consulta }),
    // Termina cuando ya cambió la pantalla: al cambiar se cierra la hoja que esté abierta, así que la que siga se abre después
    ve: (pantalla, id, consulta) => new Promise((ok) => { const de = location.hash; location.hash = armaRuta({ app: APP, pantalla, id, consulta }); if (location.hash === de) ok(); else addEventListener('hashchange', () => ok(), { once: true }); }),
    pinta: () => pinta(), pide: async (donde, cuerpo) => { const x = await pide(donde, cuerpo); if (donde !== '/lee') pinta(); return x; }, conAviso, queCambio, hayCambio: () => !!S.antes,
    luego: (clave, fn) => { const k = `${version}:${clave}`, suya = tardes; if (!suya.has(k)) { suya.set(k, null); setTimeout(() => { try { suya.set(k, fn()); if (suya === tardes) pinta(); } catch (x) { console.error(x); } }, 30); } return suya.get(k); },
    anota: ({ datos, dice }) => conAviso(async () => {
      const x = await pide('/anota', { ...datos.pide, dice }); pinta(); v.aviso(dice, { tono: 'bien', deshacer: () => quita(x.id, null) }); return x.id;
    }),
    quita,
  };
}
const quita = (id, aviso = 'Se quitó lo que anotaste') => conAviso(async () => { await pide('/quita', { id }); pinta(); if (aviso) v.aviso(aviso); });

function resumen() {
  const c = contexto(), r = app.resumen(calcula(), c), hoja = v.papel({ titulo: r.titulo, empresa: nombre(), ejemplo: null, fecha: reloj.larga(reloj.hoy), entrada: r.entrada, secciones: typeof r.secciones === 'function' ? r.secciones() : r.secciones, pie: '' });
  v.abreHoja({ titulo: 'Resumen para mandar', sub: 'Se manda esta página, no la lista completa', imagen: 'documento', ancha: true, cuerpo: hoja, botones: v.mandar({ hoja, texto: r.texto }) });
}

/** «Qué cambió»: compara cómo estaba con los saldos anteriores contra hoy, y dice en qué acabó lo que la persona anotó. */
function queCambio() {
  if (!S.antes) return;
  const x = app.cambio({ antes: app.calcula({ datos: S.antes.datos, hoy: S.antes.hoy, semana: null }), ahora: calcula(), capturas: S.antes.anotado, hechos: [], propia: true });
  const h = v.abreHoja({ titulo: 'Qué cambió', sub: `Desde el ${reloj.larga(reloj.dia(S.antes.hoy), { anio: false })}`, imagen: 'calendario', botones: [v.boton({ texto: 'Ver a quién buscar hoy', tipo: 'fuerte', alTocar: () => { h.cierra(); location.hash = armaRuta({ app: APP, pantalla: 'hoy' }); } })], cuerpo: crea('div.c-cambio', null,
    crea('div.c-cambio-frase', { datos: { tono: x.tono } }, crea('h3', null, x.frase), x.texto && crea('p', null, x.texto)),
    x.cuenta && v.panel({ titulo: x.cuenta.titulo }, v.cuenta(x.cuenta)), x.tuyo?.length > 0 && v.panel({ titulo: 'Lo que tú anotaste' }, v.cambios(x.tuyo)), x.renglones?.length > 0 && v.panel({ titulo: 'Lo demás que cambió' }, v.cambios(x.renglones))) });
}

function pinta({ altura = 0 } = {}) {
  if (!S) return; document.documentElement.dataset.listo = '';                      // para las pruebas: ya hay algo que ver
  if (!S.datos) { viva = null; document.title = 'Cobranza'; return raiz.replaceChildren(empieza(contexto())); }
  let e, c, lista, id, contenido, activa, p;
  try {
    e = calcula(); c = contexto(); lista = app.pestanas(e, c).map((x) => ({ ...x, href: armaRuta({ app: APP, pantalla: x.id }) }));
    id = !S.datos.cargado ? 'archivos' : app.pantallas[ruta.pantalla] ? ruta.pantalla : lista[0].id; p = app.pantallas[id]; activa = lista.some((x) => x.id === id) ? id : p.de;
    contenido = (p.pinta ?? p)(e, c) ?? v.panel({}, v.vacio({ icono: 'lupa', titulo: 'No encontré a ese cliente', texto: 'Puede que ya no esté en tu lista.', boton: { texto: 'Ver a todos', href: armaRuta({ app: APP, pantalla: 'clientes' }) } }));
  } catch (x) { console.error(x); contenido = v.panel({}, v.vacio({ icono: 'aviso', titulo: 'No pude armar esta pantalla', texto: 'Las demás siguen funcionando. Enséñale esto a tu IA.' })); if (!lista) { viva = null; return raiz.replaceChildren(crea('main.v-contenido', null, contenido)); } }
  if (!viva) { viva = v.armazon({ app: CLAVE, empresa: nombre(), ejemplo: null, pestanas: lista, inicio: lista[0].href, marca: lista[0].href }); raiz.replaceChildren(viva.raiz); }
  let enc = null; try { enc = S.datos.cargado ? app.encabezado(e, c) : null; } catch (x) { console.error(x); }
  document.title = `${(typeof p.titulo === 'function' ? p.titulo(e, c) : p.titulo) ?? lista.find((x) => x.id === activa)?.nombre} | ${nombre()}`;
  viva.pon({ activa, lista, contenido: id === 'hoy' ? [avisoDeArchivos(e, c), contenido].flat().filter(Boolean) : contenido, altura, datos: enc, vista: [id, ruta.id].filter(Boolean).join('/'), pie: S.datos.cargado ? [v.boton({ texto: 'Resumen para mandar', icono: 'comparte', tipo: 'claro', alTocar: resumen }), id !== 'archivos' && v.boton({ texto: 'Mis archivos', icono: 'pegar', tipo: 'claro', href: armaRuta({ app: APP, pantalla: 'archivos' }) }), S.antes && v.boton({ texto: 'Qué cambió', icono: 'calendario', tipo: 'claro', alTocar: queCambio })] : [] });
}

function navega() {
  const hash = location.hash || '#/', regresa = camino.at(-2) === hash;
  if (regresa) camino.pop(); else if (camino.at(-1) !== hash) camino.push(hash);
  v.cierraHoja(true); ruta = leeRuta(hash); pinta({ altura: regresa ? alturas.get(hash) ?? 0 : 0 });
}
addEventListener('hashchange', navega);
addEventListener('scroll', () => { if (camino.length) alturas.set(camino.at(-1), scrollY); }, { passive: true });
addEventListener('resize', () => { if (ancho !== v.enCompu()) { ancho = v.enCompu(); if (S) pinta(); } });
// Si la app se quedó abierta de un día para otro, o la IA cambió algo desde la carpeta, al volver a ella se pone al día. Con una hoja abierta espera, para no quitar lo que se está escribiendo
document.addEventListener('visibilitychange', async () => { if (document.hidden || !S || document.querySelector('dialog[open]')) return; const seña = () => `${S.hoy} ${S.datos?.version} ${S.permisos?.nombres}`, antes = seña(); try { await pide('/datos'); if (antes !== seña()) pinta({ altura: scrollY }); } catch { /* la app está cerrada: se dice cuando se intente guardar */ } });
conAviso(async () => { await pide('/datos'); navega(); }).then(() => { if (!S) raiz.replaceChildren(crea('main.v-contenido', null, v.panel({}, v.vacio({ icono: 'aviso', titulo: 'No pude leer tus datos', texto: 'No se borró nada. Pídele a tu IA que revise la carpeta datos: en respaldos hay copias de antes.' })))); });
