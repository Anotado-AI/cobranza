// El servidor de la app. Solo contesta a esta computadora: enseña las pantallas y guarda lo que se anota.
//   GET  /datos      todo lo guardado, con su versión, y qué día es hoy. Sin datos todavía, `datos` es null
//   GET  /quien      qué app es y de qué carpeta, para no abrirla dos veces
//   POST /empieza    { nombre, firma? }                       la primera vez
//   POST /anota      { version, dice?, cliente, resultado, … } los campos de `anota`, en motor/logica.js. Con { cliente, detenido } decide el surtido
//   POST /quita      { version, id }                           quita algo que se anotó
//   POST /revision   { version, facturas, decision, fecha? }   cierra las facturas que ya no vinieron en los saldos
//   POST /nota       { version, abono, si }                    lo que bajó no fue un pago: fue una nota de crédito
//   POST /lee        { tipo, contenido, mapa?, cambio?, hoja? }          dice qué entendió de un archivo, sin guardar
//   POST /carga      { version, tipo, contenido, corte?, mapa?, cambio?, hoja? }
//                    `contenido` es lo que da abreTabla(), de motor/tabla.js: abre CSV y Excel en la página
//   POST /ajusta     { version, nombre?, firma?, por_dia? }          POST /deshaz { version }
//   POST /permiso    { nombres }                               si la IA puede ver los nombres. No es un cambio en los datos y no se deshace
//   /app/…           las pantallas. Primero se busca en app/ de la persona y, si no está, en la del paquete
//   /motor/…         las cuentas
// Lo que cambia algo contesta { hizo, … } con los datos ya cambiados. Si otro guardó antes contesta 409, y si algo no se puede, 422 con { falta, error }.
import { createServer, get } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { bajasSinPago, cierraRevision, fueNota, porRevisar, prepara } from '../motor/logica.js';
import { captura, quita } from '../motor/bitacora.js';
import { ajusta, cargaArchivo, entiende } from '../motor/carga_datos.js';
import { APP, PAQUETE } from './guarda.mjs';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' }, MAS_GRANDE = 6e7;
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'";
const dato = (codigo, cuerpo) => ({ codigo, tipo: 'application/json', cuerpo: JSON.stringify(cuerpo) });
export const fechaDeHoy = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Las plantillas de los mensajes: las del paquete y encima las que la persona haya cambiado en su app/plantillas.json. */
export function plantillasDe(base) {
  const suyas = join(base, 'app', 'plantillas.json'), del = JSON.parse(readFileSync(join(PAQUETE, 'motor', 'plantillas.json'), 'utf8')); if (!existsSync(suyas)) return del;
  const junta = (a, b) => (b && typeof b === 'object' && !Array.isArray(b) && a && typeof a === 'object' ? { ...a, ...Object.fromEntries(Object.entries(b).map(([k, x]) => [k, junta(a[k], x)])) } : b); return junta(del, JSON.parse(readFileSync(suyas, 'utf8')));
}

/** Contesta una petición. No sabe de la red, para poder probarlo sin abrir un puerto. `hoy` solo se da para ver la app en otra fecha. */
export function atiende(carpeta, { metodo = 'GET', ruta, cuerpo = null, hoy: fijo = null }) {
  const hoy = fijo ?? fechaDeHoy(), todo = () => { if (!carpeta.existe()) return { hoy, fijo: !!fijo, datos: null }; const datos = carpeta.lee(), v = prepara(datos, hoy); return { hoy, fijo: !!fijo, datos, permisos: carpeta.permisos(), ...carpeta.compara(hoy), por_revisar: porRevisar(v), bajas: bajasSinPago(v), respaldos: carpeta.cuantosRespaldos(), plantillas: plantillasDe(carpeta.base) }; };
  try {
    if (metodo === 'GET' && ruta === '/datos') return dato(200, todo());
    if (metodo === 'POST') {
      const { version, ...x } = cuerpo ?? {}, cambia = (f) => carpeta.cambia(f, { version });
      const hace = {
        '/empieza': () => void carpeta.empieza(x), '/anota': () => cambia((d) => captura(d, hoy, x)).anotado, '/quita': () => cambia((d) => quita(d, x.id)).quitado, '/revision': () => void cambia((d) => cierraRevision(d, x)), '/nota': () => void cambia((d) => fueNota(d, x)),
        '/ajusta': () => void cambia((d) => ajusta(d, x)), '/permiso': () => carpeta.permite(x), '/deshaz': () => void carpeta.deshaz({ version }),
        '/carga': () => { const { datos, ...r } = cambia((d) => cargaArchivo(d, { ...x, hoy })); return r; },
      }[ruta];
      if (ruta === '/lee') { const { renglones, ...r } = entiende(carpeta.lee(), { ...x, hoy }); return dato(200, { ...r, renglones: renglones?.length ?? 0, muestra: renglones?.slice(0, 3) ?? [] }); }
      if (!hace) return dato(404, { error: 'No existe.' }); const hizo = hace(); return dato(200, { hizo: hizo ?? null, ...todo() });
    }
    if (metodo !== 'GET') return dato(405, { error: 'Eso no se puede.' });
    if (ruta === '/') return { codigo: 302, tipo: 'text/plain', cuerpo: '', va: '/app/index.html' };
    const pide = normalize(decodeURIComponent(ruta).slice(1)), partes = pide.split(sep);
    if (!['app', 'motor'].includes(partes[0]) || partes.some((y) => y.startsWith('.')) || !TIPOS[extname(pide)]) return dato(404, { error: 'No existe.' });
    const suyo = join(carpeta.base, pide), es = partes[0] === 'app' && existsSync(suyo) ? suyo : join(PAQUETE, pide); return { codigo: 200, tipo: TIPOS[extname(pide)], cuerpo: readFileSync(es) };
  } catch (e) { return dato(e.clave === 'otra_version' ? 409 : e.clave ? 422 : ['ENOENT', 'EISDIR'].includes(e.code) || e instanceof URIError ? 404 : 500, { clave: e.clave ?? null, falta: e.falta ?? null, error: e.clave ? e.message : 'No se pudo.' }); }
}

/** Solo entra esta computadora, y otra página abierta en el navegador no puede hacerse pasar por la app. */
export function dejaPasar({ host = '', origin }) {
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return false;
  if (!origin) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}
/** La ruta de lo que se pide. Nula si la dirección no se entiende, como «//». */
const rutaDe = (url) => { try { return /^\/(?![/\\])/.test(url) ? new URL(url, 'http://x').pathname : null; } catch { return null; } };

/** La seña de una carpeta de datos: la misma carpeta da siempre la misma, y no dice cuál es. */
export const senaDe = (casa) => { let r = resolve(casa); try { r = realpathSync(r); } catch { /* todavía no existe */ } return createHash('sha256').update(r).digest('hex').slice(0, 16); };
// Con la computadora muy ocupada, la app abierta puede tardar varios segundos en contestar. Si no se le espera, parece otro programa y se prende una segunda.
const ESPERA = 8000;
/** Quién contesta en un puerto de esta computadora: nulo si nadie, su seña si es esta app, y «otro» si es otro programa. */
export const quienEsta = (puerto) => new Promise((dice) => {
  const p = get({ host: '127.0.0.1', port: puerto, path: '/quien', agent: false, timeout: ESPERA }, (r) => { let t = ''; r.setEncoding('utf8').on('data', (x) => { t += x; if (t.length > 1000) p.destroy(); }).on('close', () => { try { const x = JSON.parse(t); dice(x?.app === APP ? String(x.sena) : 'otro'); } catch { dice('otro'); } }); });
  p.on('timeout', () => p.destroy(new Error('Tardó demasiado.'))).on('error', (e) => dice(e.code === 'ECONNREFUSED' ? null : e.code === 'EPERM' || e.code === 'EACCES' ? 'bloqueado' : 'otro'));
});

export async function sirve(carpeta, { puerto = 8378, hoy = null, sena = senaDe(carpeta.base) } = {}) {
  const responde = async (pide, contesta) => {
    if (!dejaPasar({ host: pide.headers.host, origin: pide.headers.origin })) return contesta(dato(403, { error: 'No.' }));
    const ruta = rutaDe(pide.url); if (ruta === null) return contesta(dato(400, { error: 'No se entiende.' }));
    if (pide.method === 'GET' && ruta === '/quien') return contesta(dato(200, { app: APP, sena }));
    let cuerpo = null;
    if (pide.method === 'POST') {
      if (!/^application\/json/.test(pide.headers['content-type'] ?? '')) return contesta(dato(415, { error: 'No se entiende.' }));
      const v = []; let n = 0; for await (const x of pide) { n += x.length; if (n <= MAS_GRANDE) v.push(x); }
      if (n > MAS_GRANDE) return contesta(dato(413, { error: 'El archivo es demasiado grande. Exporta menos meses o menos columnas.' }));
      try { cuerpo = JSON.parse(Buffer.concat(v).toString('utf8') || '{}'); } catch { return contesta(dato(400, { error: 'No se entiende.' })); }
    }
    return contesta(atiende(carpeta, { metodo: pide.method, ruta, cuerpo, hoy }));
  };
  const s = createServer((pide, da) => {
    const contesta = ({ codigo, tipo, cuerpo, va }) => { da.writeHead(codigo, { 'content-type': /^(text|application\/json)/.test(tipo) ? `${tipo}; charset=utf-8` : tipo, ...(va ? { location: va } : {}), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': CSP }); da.end(cuerpo); };
    // Una petición mal hecha o cortada a la mitad se queda en esa petición: la app sigue abierta
    responde(pide, contesta).catch(() => { if (da.headersSent || da.destroyed) da.destroy(); else contesta(dato(500, { error: 'No se pudo.' })); });
  });
  await new Promise((bien, mal) => { s.once('error', mal); s.listen(puerto, '127.0.0.1', bien); });
  const p = s.address().port; return { puerto: p, url: `http://127.0.0.1:${p}/`, cierra: () => new Promise((r) => { s.close(r); s.closeAllConnections?.(); }) };
}
