// Guarda la cobranza en la carpeta de la persona, con una copia por cada cambio. No usa la red.
//
//   datos/cobranza.json        todo lo que sabe la app, con su `version`
//   datos/cobranza_permisos.json   si la IA puede ver los nombres. Va aparte: deshacer un cambio no lo toca
//   datos/quien_es_quien.csv   qué cliente es cada clave de las órdenes, para la persona. Si ella lo cambió, el suyo queda en quien_es_quien_antes.csv
//   datos/semanas/             cómo estaba antes de cargar cada archivo de saldos, para decir qué cambió
//   respaldos/cobranza/        cómo estaba antes de cada cambio, y copias.json, la lista de las copias que hizo la app
//
// `cambia` lee, aplica una función del motor y guarda. Si alguien guardó antes, no encima nada: contesta que hay otra versión.
// De las copias, solo regresa y borra las que están en su lista y siguen igual que como las guardó. Un archivo que la persona haya puesto ahí no se usa, no se borra y no se encima.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VACIO, prepara } from '../motor/base.js';
import { anotadoAntes, comoEmpezo, haceUnaSemana } from '../motor/bitacora.js';
import { alias } from '../motor/reserva.js';
import { aDia, aFecha } from '../motor/textos.js';

export class NoSeGuardo extends Error { constructor(clave, mensaje, falta = null) { super(mensaje); this.clave = clave; this.falta = falta; } }
export const PAQUETE = fileURLToPath(new URL('..', import.meta.url)), APP = 'cobranza';
/** La carpeta de la persona es la que tiene adentro la del paquete. */
export const SUYA = dirname(resolve(PAQUETE));
const TOPES = { copia: 300, deshecho: 50, semana: 12 };                                           // las que se conservan
const huella = (x) => createHash('sha256').update(x).digest('hex'), numero = (n) => String(n).padStart(8, '0');

export function abreCarpeta(carpeta = SUYA) {
  const base = resolve(carpeta), de = (...x) => join(base, ...x), archivo = de('datos', 'cobranza.json'), permiso = de('datos', 'cobranza_permisos.json'), quien = de('datos', 'quien_es_quien.csv'), indices = Array.from({ length: 9 }, (_, i) => de('respaldos', APP, `copias${i ? `_${i + 1}` : ''}.json`)), existe = () => existsSync(archivo);
  const abre = (f, bytes = readFileSync(f)) => { let d; try { d = JSON.parse(bytes.toString('utf8')); } catch (e) { throw e instanceof SyntaxError ? new NoSeGuardo('danado', `El archivo ${relative(base, f)} está dañado. En respaldos/${APP}/ hay copias de antes.`) : e; } if (d?.app !== undefined && d.app !== APP) throw new NoSeGuardo('de_otra', `${relative(base, f)} es de otra app y no se tocó.`); return d; };
  const lee = () => { if (!existe()) throw new NoSeGuardo('sin_datos', 'Todavía no hay datos. Empieza con «empieza».'); return abre(archivo); };
  /** Escribe un archivo aparte y luego le pone su nombre. Así, si algo falla a la mitad, el de antes sigue completo. */
  const pon = (f, texto) => {
    mkdirSync(dirname(f), { recursive: true });
    for (let n = 1; ; n += 1) { const nuevo = `${f}.nuevo${n > 1 ? n : ''}`; try { writeFileSync(nuevo, texto, { flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') continue; throw e; } try { renameSync(nuevo, f); } catch (e) { rmSync(nuevo, { force: true }); throw e; } return; }
  };

  // ---- las copias que hizo la app: { que: 'copia' | 'deshecho' | 'semana', archivo, version, huella, cargado? }, de la más vieja a la más nueva
  // Si copias.json está dañado o no es de la app, no se toca: la lista sigue en copias_2.json.
  const cual = (f) => { if (!existsSync(f)) return 'libre'; try { const d = JSON.parse(readFileSync(f, 'utf8')); return d?.app !== APP ? (d && typeof d === 'object' ? 'ajena' : 'danada') : Array.isArray(d.copias) && d.copias.every((c) => typeof c?.archivo === 'string' && typeof c.huella === 'string') ? d.copias : 'danada'; } catch { return 'danada'; } };
  const listas = () => indices.map(cual), lista = () => listas().filter(Array.isArray).at(-1) ?? [];
  const apunta = (l) => { const son = listas(), mia = son.findLastIndex(Array.isArray), i = mia >= 0 ? mia : son.indexOf('libre'); if (i < 0) throw new NoSeGuardo('sin_lista', `No pude guardar la lista de respaldos en respaldos/${APP}/. No cambié nada.`); pon(indices[i], `${JSON.stringify({ app: APP, copias: l }, null, 1)}\n`); };
  /** Lo que trae una copia, o null si ya no está o si alguien la cambió. */
  const bytesDe = (c) => { const f = de(c.archivo); if (!existsSync(f)) return null; const b = readFileSync(f); return huella(b) === c.huella ? b : null; };
  /** Guarda los datos de ahora en una copia nueva. Si ya hay un archivo con ese nombre, no lo toca y usa otro. */
  const copia = (que, carpeta_, nombre, mas) => {
    const b = readFileSync(archivo); mkdirSync(de(carpeta_), { recursive: true });
    for (let n = 1; ; n += 1) { const a = `${carpeta_}/${nombre}${n > 1 ? `_${n}` : ''}.json`; try { writeFileSync(de(a), b, { flag: 'wx' }); return { que, archivo: a, ...mas, huella: huella(b) }; } catch (e) { if (e.code !== 'EEXIST') throw noSePudo(e); } }
  };
  const noSePudo = (e) => (e.clave || !e.code ? e : new NoSeGuardo('no_se_pudo', 'No pude guardar, así que todo quedó como estaba. Revisa que la carpeta no esté protegida, que haya espacio en el disco y que ningún otro programa tenga abiertos los archivos de esa carpeta.'));
  const recorta = (l) => Object.entries(TOPES).reduce((queda, [que, tope]) => { const van = queda.filter((c) => c.que === que).slice(0, -tope); return queda.filter((c) => !van.includes(c)); }, l);
  const copias = (tope) => lista().filter((c) => c.que === 'copia' && c.version < tope);
  /** Apunta la lista nueva y guarda los datos. Si no se pudo, todo queda como estaba. Al final borra las copias que salieron de la lista, y solo si siguen como las guardó la app. */
  const guarda = (antes, nuevas, l, datos, eran = null) => {
    const borra = (son) => { for (const c of son) try { if (bytesDe(c)) rmSync(de(c.archivo)); } catch { /* se queda una copia de más */ } }, van = recorta(l);
    try { apunta(van); try { escribe(datos, eran); } catch (e) { if (antes.length || nuevas.length) apunta(antes); throw e; } } catch (e) { borra(nuevas); throw noSePudo(e); }
    borra([...antes, ...nuevas].filter((c) => !van.some((x) => x.archivo === c.archivo))); return datos;
  };

  /** Quién es «Cliente 14» en lo que imprimen las órdenes. Es para la persona, no para la IA. Contesta false si no se pudo, por ejemplo porque lo tiene abierto en Excel. */
  const celda = (x) => (/[",\n]/.test(String(x ?? '')) ? `"${String(x).replace(/"/g, '""')}"` : x ?? '');
  const claves = (datos) => `\uFEFFClave,Cliente,Contacto\n${datos.clientes.map((c, i) => `${alias(i)},${celda(c.nombre)},${celda(c.contacto)}\n`).join('')}`, mismo = (a, b) => a === b || limpio(a) === limpio(b), limpio = (t) => t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd();
  /** Si el que está no es como lo dejó la app con los datos de `antes`, lo cambió la persona: el suyo se queda junto, con otro nombre. */
  const quienes = (datos, antes = null) => {
    const t = claves(datos);
    try {
      if (!existsSync(quien)) { if (datos.clientes.length) writeFileSync(quien, t, { flag: 'wx' }); return true; }
      const hay = readFileSync(quien, 'utf8'); if (mismo(hay, t)) return true;
      if (!antes || !mismo(hay, claves(antes))) { let n = 1, otro; do { otro = quien.replace(/\.csv$/, `_antes${n > 1 ? `_${n}` : ''}.csv`); n += 1; } while (existsSync(otro)); renameSync(quien, otro); }
      writeFileSync(quien, t); return true;
    } catch { return false; }
  };
  const escribe = (datos, antes = null) => { pon(archivo, `${JSON.stringify(datos)}\n`); quienes(datos, antes); return datos; };
  const misma = (version, ahora) => { if (version != null && version !== ahora.version) throw new NoSeGuardo('otra_version', 'Los datos cambiaron mientras tanto. Ya se leyeron otra vez: repite lo que ibas a anotar.'); };
  const permisos = () => { try { const d = abre(permiso); return { nombres: d.app === APP && d.nombres === true }; } catch { return { nombres: false }; } };
  const ponPermiso = (nombres) => { if (cual(permiso) === 'ajena') throw new NoSeGuardo('de_otra', `La app no hizo ${relative(base, permiso)}, así que no lo tocó. Cámbiale el nombre y vuelve a intentarlo.`); pon(permiso, `${JSON.stringify({ app: APP, nombres })}\n`); };
  /** Las copias que siguen sirviendo para deshacer. Si la persona empezó otra vez o regresó a mano una versión vieja, las que son de después quedan aparte: no se usan y no se borran. */
  const deAhora = (l, version) => l.map((c) => (['copia', 'semana'].includes(c.que) && c.version >= version ? { ...c, que: 'aparte' } : c));
  return {
    base, archivo, existe, lee, cuantosRespaldos: () => copias(existe() ? lee().version : 0).filter((c) => existsSync(de(c.archivo))).length, listaDanada: () => { const i = listas().lastIndexOf('danada'); return i < 0 ? null : relative(base, indices[i]); }, quienesAlDia: () => quienes(lee()),
    /** Lo que la persona permite. Si el archivo falta o no se entiende, no hay permiso. */
    permisos, permite({ nombres }) { lee(); ponPermiso(nombres === true); return permisos(); },
    empieza({ nombre, firma = '' }) {
      if (existe()) throw new NoSeGuardo('ya_hay', 'Aquí ya hay datos. No se tocaron.'); if (!String(nombre ?? '').trim()) throw new NoSeGuardo('falta', '¿Cómo se llama la empresa?', 'nombre');
      // Si aquí hubo otros datos, sus copias no se mezclan con los nuevos y el permiso se vuelve a pedir
      const era = lista(), datos = { app: APP, version: 1, ...VACIO, bitacora: [], empresa: { nombre: String(nombre).trim(), firma: String(firma ?? '').trim() } }; try { if (permisos().nombres) ponPermiso(false); if (!era.length) return escribe(datos); } catch (e) { throw noSePudo(e); } return guarda(era, [], deAhora(era, 0), datos);
    },
    /** `haz(datos)` devuelve los datos nuevos, o { ok, datos, … } como las funciones del motor. Si dice ok: false, no se guarda. */
    cambia(haz, { version = null } = {}) {
      const antes = lee(); misma(version, antes); const r = haz(antes); if (r?.ok === false) throw new NoSeGuardo('falta', r.texto, r.falta ?? null);
      const datos = { ...(r.datos ?? r), app: APP, version: antes.version + 1, guardado: new Date().toISOString() }, mal = revisa(antes, datos, r.quitados); if (mal.length) throw new NoSeGuardo('no_pasa', `No se guardó: ${mal[0]}`);
      const era = lista(), nuevas = [copia('copia', `respaldos/${APP}`, numero(antes.version), { version: antes.version })]; let queda = deAhora(era, antes.version);
      if (antes.cargado && datos.cargado !== antes.cargado) { queda = queda.filter((c) => !(c.que === 'semana' && c.cargado === antes.cargado)); nuevas.push(copia('semana', 'datos/semanas', antes.cargado, { version: antes.version, cargado: antes.cargado })); }
      guarda(era, nuevas, [...queda, ...nuevas], datos, antes); return { ...r, datos };
    },
    /** Regresa la copia anterior, completa, y guarda lo que quita en deshecho_00000012.json. Se puede repetir para regresar más atrás. El permiso de ver nombres no cambia: no va en las copias. */
    deshaz({ version = null } = {}) {
      const ahora = lee(); misma(version, ahora); const ultima = copias(ahora.version).pop(); if (!ultima) throw new NoSeGuardo('sin_respaldo', 'No hay nada que deshacer.');
      const b = bytesDe(ultima); if (!b) throw new NoSeGuardo('copia_distinta', existsSync(de(ultima.archivo)) ? `La copia ${ultima.archivo} ya no está como la guardó la app. No la usé y no cambié nada.` : `No pude deshacer el último cambio porque falta su respaldo (${ultima.archivo}). Todo quedó como estaba.`);
      const era = lista(), quito = copia('deshecho', `respaldos/${APP}`, `deshecho_${numero(ahora.version)}`, { version: ahora.version }), datos = { ...abre(de(ultima.archivo), b), version: ahora.version + 1 };
      const queda = deAhora(era, ahora.version).filter((c) => c.archivo !== ultima.archivo && !(c.que === 'semana' && c.version >= ultima.version));            // una carga deshecha ya no sirve para decir qué cambió
      guarda(era, [quito], [...queda, quito], datos, ahora); return { datos, quitado: ahora, copia: de(quito.archivo) };
    },
    /** Lo que las pantallas comparan: `antes`, cómo estaba al cargar los saldos anteriores, con lo que se anotó desde entonces, y `semana`, cómo estaba hace siete días. */
    compara(hoy) {
      const datos = lee(), l = lista().filter((c) => c.que === 'semana' && datos.cargado && c.cargado < datos.cargado).sort((a, b) => (a.cargado < b.cargado ? -1 : 1)).map((c) => ({ ...c, b: bytesDe(c) })).filter((c) => c.b), dame = (c) => abre(de(c.archivo), c.b), dia = aFecha(aDia(hoy) - 7);
      const antes = l.length ? dame(l.at(-1)) : null, cual = haceUnaSemana(datos, l, dia), semana = !cual ? null : cual === datos ? { hoy: dia, datos: 'los de ahora' } : { hoy: dia, datos: antes && cual.cargado === antes.cargado ? 'los de antes' : dame(cual) };
      return { antes: antes && { hoy: antes.cargado, datos: comoEmpezo(antes), anotado: anotadoAntes(datos, antes) }, semana };
    },
  };
}

/** Lo que impide guardar, en frases. Una factura, una promesa, una gestión o un pago no se pierden: se cierran. Solo salen los que la persona quitó, que vienen en `quitados`. */
export function revisa(antes, datos, quitados = {}) {
  const mal = []; if (!datos || typeof datos !== 'object') return ['los datos no son un objeto.'];
  for (const [k, que] of [['clientes', 'un cliente'], ['facturas', 'una factura'], ['abonos', 'un pago'], ['promesas', 'una promesa'], ['gestiones', 'una gestión'], ['aclaraciones', 'una aclaración']]) {
    if (!Array.isArray(datos[k])) { mal.push(`falta la lista «${k}».`); continue; } const son = new Set(datos[k].map((x) => x.id)), fuera = new Set(quitados[k] ?? []); if (son.size < datos[k].length) mal.push(`hay ids repetidos en «${k}».`);
    const falta = (antes?.[k] ?? []).find((x) => !son.has(x.id) && !fuera.has(x.id)); if (falta) mal.push(`se perdió ${que}: ${falta.nombre ?? falta.folio ?? falta.id}.`);
  }
  if (!mal.length) try { prepara(datos, datos.cargado ?? datos.corte ?? '2000-01-01'); } catch (e) { mal.push(e.message); }
  return mal;
}
