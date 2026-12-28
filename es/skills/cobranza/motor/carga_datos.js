// Mete un archivo ya leído en los datos. Es lo que usan la app y las órdenes; no guarda nada.
import { A_LA_VISTA } from './base.js';
import { comoEmpezo } from './bitacora.js';
import { concilia, prepara, queCambio } from './logica.js';
import { aDia, cuando } from './textos.js';
import { laHoja, leeArchivo, meteClientes, metePagadas } from './carga.js';

/** Lo que no viene en un archivo: { nombre, firma, por_dia }. Solo cambia lo que recibe. */
export function ajusta(datos, { nombre, firma, por_dia }) {
  const sal = { ...datos, empresa: { ...datos.empresa } }, mal = (falta, texto) => ({ ok: false, falta, texto });
  if (nombre !== undefined) { if (!String(nombre).trim()) return mal('nombre', '¿Cómo se llama la empresa?'); sal.empresa.nombre = String(nombre).trim(); }
  if (firma !== undefined) sal.empresa.firma = String(firma).trim();
  if (por_dia !== undefined) { if (!(Number.isInteger(por_dia) && por_dia > 0)) return mal('por_dia', '¿Cuántas gestiones alcanzan a hacer en un día?'); sal.ajustes = { ...datos.ajustes, por_dia }; }
  return { ok: true, datos: sal };
}

/**
 * Entiende un archivo sin guardar nada. Lo que la persona corrigió la vez pasada (qué columna es cuál y qué hoja) se usa otra vez; si este archivo viene distinto, se lee desde cero y se dice.
 * Devuelve lo mismo que leeArchivo(), de carga.js, y `como`: { mapa, hoja }, lo que quedó dicho.
 */
export function entiende(datos, { tipo, contenido, hoy, archivo = null, mapa = {}, cambio = {}, hoja = null, ver = A_LA_VISTA }) {
  if (hoja) hoja = laHoja(contenido?.hojas ?? [], hoja)?.nombre || hoja;                      // se recuerda por su nombre, aunque se pida por su número
  const antes = datos.como_se_leen?.[tipo] ?? {}, como = { mapa: { ...antes.mapa, ...mapa }, hoja: hoja || antes.hoja || null }, usa = Object.keys(antes.mapa ?? {}).length > 0 || (!hoja && antes.hoja); let r = leeArchivo(tipo, contenido, { hoy, archivo, cambio, ver, ...como });
  if (!r.ok && usa) { const nuevo = { mapa, hoja: hoja || null }, otra = leeArchivo(tipo, contenido, { hoy, archivo, cambio, ver, ...nuevo }); if (otra.ok || otra.falta) return { ...otra, como: { ...nuevo, mapa: otra.dicho ?? mapa }, avisos: [...(otra.avisos ?? []), 'Este archivo trae columnas distintas a las de la vez pasada. Revisa cuál es cuál.'] }; }
  return { ...r, como: { ...como, mapa: r.dicho ?? como.mapa } };
}

/**
 * tipo: 'saldos' (con `corte`, la fecha a la que están cortados; si no la das, usa la que diga el archivo) | 'clientes' | 'pagadas'.
 * `contenido` es lo que da abreTabla(), de tabla.js, o el texto de un CSV.
 * Devuelve { ok, datos, leido, … } o { ok: false, texto }. Con 'saldos' trae además lo que devuelve concilia(): `control`, `cambios` y `por_revisar`.
 */
export function cargaArchivo(datos, { tipo, contenido, hoy, archivo = null, corte = null, mapa = {}, cambio = {}, hoja = null, ver = A_LA_VISTA }) {
  const leido = entiende(datos, { tipo, contenido, hoy, archivo, mapa, cambio, hoja, ver }); if (!leido.ok) return leido; ver.conoce(leido.renglones);
  const { renglones, como, ...resto } = leido, r = tipo === 'saldos' ? concilia(datos, renglones, { corte: corte ?? leido.corte, hoy, ver, control: leido.control }) : { ok: true, ...{ clientes: meteClientes, pagadas: metePagadas }[tipo](datos, renglones, ver) }; if (!r.ok) return r;
  if (r.cambios) r.cambios = queCambio(prepara(comoEmpezo(datos), datos.cargado ?? datos.corte), prepara(r.datos, hoy));      // contra la lista de ese día, no contra lo que se fue anotando después
  const fechas = tipo === 'pagadas' ? renglones.map((x) => x.pagada).sort() : [], cargas = { ...datos.cargas, [tipo]: { fecha: hoy, renglones: renglones.length, ...(leido.suma === null ? {} : { suma: leido.suma }), ...(tipo === 'saldos' ? { corte: r.datos.corte } : {}), ...(fechas.length ? { desde: fechas[0], hasta: fechas.at(-1) } : {}), ...(Object.keys(cambio).length ? { cambio } : {}) } };
  const dicho = Object.keys(como.mapa).length || como.hoja, d = { ...r.datos, cargas, ...(dicho ? { como_se_leen: { ...datos.como_se_leen, [tipo]: como } } : {}) };
  return { ...r, datos: d, leido: { ...resto, renglones: renglones.length }, avisos: [...(tipo === 'saldos' && corte && leido.corte && aDia(corte) !== aDia(leido.corte) ? [`Tu archivo dice que está cortado ${cuando(leido.corte, hoy).replace(/^el /, 'al ')} y lo cargaste con otra fecha, ${cuando(corte, hoy)}. Revísala.`] : []), ...resto.avisos, ...(r.avisos ?? [])] };
}
