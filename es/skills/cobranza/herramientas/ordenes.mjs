#!/usr/bin/env node
// Las órdenes de Cobranza:   node cobranza/herramientas/ordenes.mjs <orden>
// Trabajan con la carpeta de la persona, que es la que tiene adentro la del paquete. Con --carpeta usan otra.
// Mientras la persona no dé permiso, solo se imprimen cifras, fechas, folios, estados y las claves de la app, como «Cliente 14». Lo demás sale como «texto reservado». Ella tiene quién es quién en datos/quien_es_quien.csv.
import './nodo.mjs';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { captura, comoEmpezo, loQueDice, quita } from '../motor/bitacora.js';
import { ajusta, cargaArchivo, entiende } from '../motor/carga_datos.js';
import { normaFolio, normaNombre } from '../motor/conciliacion.js';
import { A_LA_VISTA, VACIO } from '../motor/base.js';
import { bajasSinPago, cierraRevision, cuadraConArchivo, fueNota, mensaje, pantallaPronostico, pantallaHoy, pantallaPromesas, paraTesoreria, porRevisar, prepara, queCambio, resumenDirector } from '../motor/logica.js';
import { YA_NO_SE_USA } from '../motor/carga.js';
import { RESERVADO, alias, conClaves, reserva } from '../motor/reserva.js';
import { abreTabla } from '../motor/tabla.js';
import { enLista, fechaLarga, mayuscula, pesos, pesosExactos, plural } from '../motor/textos.js';
import { paraMac, paraWindows } from './acceso.mjs';
import { PAQUETE, SUYA, abreCarpeta } from './guarda.mjs';
import { armaEjemplo, hoyDelEjemplo } from './ejemplo.mjs';
import { fechaDeHoy, plantillasDe, quienEsta, senaDe, sirve } from './sirve.mjs';

const AYUDA = `node cobranza/herramientas/ordenes.mjs <orden>

  empieza "Mi Empresa" ["Quien firma"]     crea datos/cobranza.json
  revisa <tipo> <archivo>                  dice qué entendió de un archivo, sin guardar. tipo: saldos, clientes o pagadas. Lee CSV y Excel (.xlsx)
  carga saldos <archivo> --corte AAAA-MM-DD           los saldos y el día a cuyo cierre están. Sin --corte usa la fecha que diga el archivo
  carga clientes|pagadas <archivo>
      --mapa "saldo=Saldo MN,cliente=Razón social"    si tomó mal una columna. Con «vendedor=», ese dato no viene. Se recuerda para la siguiente vez
      --cambio "USD=17.50"                            si trae otra moneda
      --hoja 2                                        si el Excel trae varias hojas. También acepta su nombre
                                              sin permiso de ver nombres, una columna que la app no conoce sale con su lugar: --mapa "cliente=columna 5"
  ajusta [--nombre …] [--firma …] [--por_dia 10] [--nombres si|no]
      --nombres si, solo cuando la persona te dé permiso de ver los nombres de sus clientes. «deshaz» no lo cambia
  estado                                   qué hay cargado, qué falta y si cuadra con el archivo
  hoy · promesas · pronostico · resumen    lo que dice cada pantalla, en texto
  tesoreria                                lo que va a entrar, en un texto para mandárselo a quien lleva la tesorería. No nombra a ningún cliente
  anota <cliente> '{"resultado":"prometio","monto":15000,"para":"2027-03-12"}'     los campos están en guia/FUNCIONES.md
  abogado <cliente> [no]                   lo lleva un abogado: deja de salir en la lista y en lo que se espera cobrar. Con «no» regresa
  quita <número>                           quita algo que se anotó. El número lo da «anota»
  mensaje <cliente>                        el texto para su caso de hoy
  revision <folio|todas> pagada|cancelada|sigue_abierta [--fecha AAAA-MM-DD]       cierra las facturas que ya no vinieron en los saldos
  nota <folio>                             lo que bajó en los saldos fue una nota de crédito y no un pago
  deshaz                                   regresa el último cambio, dice cuál era y guarda una copia
  abre [--ventana] [--puerto 8378]         abre la app en esta computadora. Con --ventana abre también el navegador
  acceso                                   deja en la carpeta de la persona «Abrir mi cobranza», que abre la app con doble clic
  ejemplo [--ventana]                      abre la app con una empresa inventada, en una copia aparte

Con --hoy AAAA-MM-DD, cualquiera trabaja como si fuera otro día, menos ejemplo, que tiene el suyo.`;

const args = process.argv.slice(2), op = {}, sueltos = []; for (let i = 0; i < args.length; i += 1) if (args[i] === '--ventana') op.ventana = true; else if (args[i].startsWith('--')) { op[args[i].slice(2)] = args[i + 1]; i += 1; } else sueltos.push(args[i]);
const [orden, ...x] = sueltos, hoy = op.hoy ?? fechaDeHoy(), carpeta = abreCarpeta(op.carpeta ? resolve(op.carpeta) : SUYA), mal = (texto, clave = 'falta') => Object.assign(new Error(texto), { clave });

// Sin permiso, las cuentas y las frases se hacen con una copia de los datos que ya trae las claves en lugar de los nombres. Así ninguna frase llega a traer uno, y no hay que buscarlos para taparlos.
const guardado = () => { try { return carpeta.existe() ? carpeta.lee() : null; } catch { return null; } }, sinNombres = () => !carpeta.permisos().nombres, di = (...l) => console.log(l.filter((y) => y !== null && y !== undefined && y !== false && y !== '').join('\n'));
/** Los datos completos, para cambiarlos. `v` es lo que se imprime. */
const completa = () => prepara(carpeta.lee(), hoy), v = () => prepara(sinNombres() ? conClaves(carpeta.lee())[0] : carpeta.lee(), hoy);
let ver = A_LA_VISTA; const verFolio = (x) => ver.folio(x) ?? 'sin folio';

const pares = (t, num) => Object.fromEntries((t ?? '').split(',').filter(Boolean).map((p) => { const [k, ...v] = p.split('='); return [k.trim(), num ? Number(v.join('=').replace(/[$ ]/g, '')) : v.join('=').trim()]; })), como = () => ({ hoy, archivo: x[1]?.split(/[\\/]/).at(-1) ?? null, corte: op.corte ?? null, mapa: Object.fromEntries(Object.entries(pares(op.mapa)).map(([k, c]) => [k, c || null])), cambio: pares(op.cambio, true), hoja: op.hoja ?? null, ver }), archivo = async (f) => { if (!f) throw mal('Falta el archivo.'); return abreTabla(readFileSync(resolve(f))); };
const cuenta = (r) => [`Columnas: ${Object.entries(r.mapa).map(([k, c]) => `${k} = «${c}»`).join(', ')}`, r.agrupado && 'El cliente sale del renglón que va arriba de sus facturas', r.saldo_de && `El saldo sale de sumar: ${r.saldo_de.join(', ')}`, r.sin_usar.length > 0 && `No se usaron: ${r.sin_usar.map((c) => `«${c}»`).join(', ')}. Si alguna hace falta, dilo con --mapa`, r.corte && `El archivo dice que está cortado al ${fechaLarga(r.corte)}`,
  `Renglones: ${Array.isArray(r.renglones) ? r.renglones.length : r.renglones}${r.clientes ? `, de ${plural(r.clientes, 'cliente', 'clientes')}` : ''}${r.suma === null ? '' : `, suman ${pesosExactos(r.suma)}`}`, ...r.control.map((c) => `  ${c.por_grupo ? 'Cuadra con la suma de los subtotales' : c.cuadra ? 'Cuadra con el total del archivo' : 'NO CUADRA con el total del archivo'}${c.moneda === 'MXN' ? '' : ` en ${ver.moneda(c.moneda)}`}: ${pesosExactos(c.dice)}`),
  ...r.saltados.slice(0, 8).map((s) => `  Se saltó el renglón ${s.renglon}: ${s.por}. ${s.dice ?? 'Dile a la persona que lo abra.'}`), r.saltados.length > 8 && `  Y otros ${r.saltados.length - 8}.`];
/** Un renglón de muestra, sin lo que dice de quién es. */
const muestra = (r) => JSON.stringify(ver.nombres ? r : Object.fromEntries(Object.entries(r).map(([k, y]) => [k, typeof y === 'number' ? (Math.abs(y) < 1e9 ? y : RESERVADO) : k === 'folio' ? ver.folio(y) : k === 'moneda' ? ver.moneda(y) : ['fecha', 'vence', 'pagada'].includes(k) ? ver.celda(y) : RESERVADO])));
const noSeEntendio = (r) => mal([r.texto, r.columnas ? `Columnas del archivo: ${r.columnas.join(' | ')}` : r.columnas === null && 'No te enseño su primer renglón, porque puede traer nombres. Pídele a la persona que abra el archivo y te diga cómo se llaman las columnas.'].filter(Boolean).join('\n'));

const busca = (dice) => {
  const l = carpeta.lee().clientes, solo = String(dice ?? '').trim().replace(/^0+(?=\d)/, ''), suyos = /^\d+$/.test(solo) ? l.filter((c) => String(c.numero ?? '').trim().replace(/^0+(?=\d)/, '') === solo) : []; if (suyos.length === 1) return suyos[0].id; if (/^\d+$/.test(solo) && l.some((c) => c.numero)) throw mal(`Ningún cliente tiene el número ${solo} en su sistema. Si es la clave de esta app, dilo como «Cliente ${solo}».`, 'cliente');                  // «163» es su número en el sistema; «Cliente 163», la clave de aquí
  const k = /^(?:cliente )?(\d+)$/i.exec(String(dice ?? '').trim()); if (k && l[k[1] - 1]) return l[k[1] - 1].id; const n = normaNombre(dice), son = l.filter((c) => c.id === dice || normaNombre(c.nombre) === n), cerca = son.length ? son : l.filter((c) => n && normaNombre(c.nombre).includes(n));
  if (cerca.length !== 1) throw mal(cerca.length ? `Hay ${cerca.length} parecidos: ${cerca.slice(0, 6).map((c) => (sinNombres() ? alias(l.indexOf(c)) : c.nombre)).join(', ')}.` : 'No encontré a ese cliente. Búscalo por su nombre, por su número en el sistema o por su clave, como «Cliente 14».', 'cliente'); return cerca[0].id;
};
const suClave = (id) => alias(carpeta.lee().clientes.findIndex((c) => c.id === id));
/** Lo que se anotó. La frase que guarda la app puede traer nombres: sin permiso se arma otra con la clave. */
const dijo = (a) => (sinNombres() ? loQueDice(suClave(a.datos.cliente), a.datos) : a.dice);
/** Lo que un cliente reclama, si alguien lo escribió a mano en la app, está reservado. */
const elDetalle = (r) => (r.aclaracion === RESERVADO ? 'Lo que reclama se ve en la app.' : r.detalle);

const NORMAL = 8378, EL_EJEMPLO = 8379, OTROS = [8371, 8372, 8373, 8374, 8375, 8376];      // OTROS es por si el suyo está ocupado
const BLOQUEADO = 'La computadora no dejó abrir la app. Si lo intentó tu IA, su modo protegido no la deja: que te pida permiso para correr esta orden o, si tu app ya está armada, ábrela tú con «Abrir mi cobranza». Si lo intentaste tú, corre la misma orden con otro número, como --puerto 8410.';
/** Abre el servidor en su puerto. Si la app ya estaba abierta con esos datos, usa esa. Si el puerto lo tiene otro programa, toma uno de los que siguen; si la persona pidió uno, le avisa. */
async function abreEn(hazla, normal, sena, mas = {}) {
  const pedido = op.puerto, puerto = Number(pedido ?? normal); if (!Number.isInteger(puerto) || puerto < 0 || puerto > 65535) throw mal('--puerto lleva un número, como 8372.');
  let cerrado = false;
  for (const p of pedido ? [puerto] : [puerto, ...OTROS]) {
    const hay = p ? await quienEsta(p) : null; if (hay === sena) { console.log(`Ya estaba abierta en http://127.0.0.1:${p}/`); return { url: `http://127.0.0.1:${p}/`, ya: true }; }
    if (hay === 'bloqueado') { cerrado = true; continue; }
    if (hay === null) try { const s = await sirve(await hazla(), { puerto: p, sena, ...mas }); console.log(`Abierta en ${s.url}`); return s; } catch (e) { if (e.code === 'EPERM' || e.code === 'EACCES') cerrado = true; else if (e.code !== 'EADDRINUSE') throw e; }
  }
  if (cerrado) throw mal(BLOQUEADO);
  throw mal(pedido ? `El puerto ${puerto} lo usa otro programa. Corre la misma orden con otro número, como --puerto 8372.` : 'Otros programas usan los puertos de la app. Corre la misma orden con otro número, como --puerto 8410.');
}
/** Abre el navegador de la persona en la app. Es el único programa que se abre, solo con --ventana y siempre en esta computadora. */
function enElNavegador(url) { const [programa, con] = { darwin: ['open', [url]], win32: ['cmd', ['/c', 'start', '', url]] }[process.platform] ?? ['xdg-open', [url]]; spawn(programa, con, { stdio: 'ignore', detached: true }).on('error', () => console.log('No pude abrir el navegador. Copia esa dirección y ábrela ahí.')).unref(); }

/** Los folios, para que la persona sepa cuáles son sin abrir la app. */
const folios = (l, dice = (f) => verFolio(f.folio)) => `${l.slice(0, 40).map(dice).join(', ')}${l.length > 40 ? ` y ${l.length - 40} más` : ''}`;
const losAvisos = (l) => l.map((a) => `Aviso: ${a}`);
const lasBajas = (b) => b.length > 0 && `Bajó el saldo de ${plural(b.length, 'factura', 'facturas')} sin que nadie anotara un pago: ${folios(b, (f) => `${verFolio(f.folio)} por ${pesosExactos(f.monto)}`)}. Se tomó como cobro. Si alguna fue nota de crédito, dilo con «nota».`;

/** Qué cambio se deshizo, sin decir de quién era. `tenia` es como estaban los datos y `quedo`, como están ahora. */
function queSeQuito(tenia, quedo) {
  const cargas = Object.entries(tenia.cargas ?? {}).filter(([k, y]) => JSON.stringify(y) !== JSON.stringify(quedo.cargas?.[k])).map(([k]) => ({ saldos: 'los saldos', clientes: 'la lista de clientes', pagadas: 'las facturas pagadas', ventas: 'las ventas a crédito' })[k]).filter(Boolean); if (cargas.length) return `la carga de ${enLista(cargas)}${tenia.corte && tenia.corte !== quedo.corte ? ` al cierre del ${fechaLarga(tenia.corte)}` : ''}`;
  const mas = (de, que) => [['gestiones', 'gestión', 'gestiones'], ['promesas', 'promesa', 'promesas'], ['abonos', 'pago', 'pagos'], ['aclaraciones', 'aclaración', 'aclaraciones'], ['surtido', 'decisión sobre el surtido', 'decisiones sobre el surtido']].flatMap(([k, uno, varios]) => { const son = new Set((que[k] ?? []).map((y) => JSON.stringify(y.id ?? y))), hay = (de[k] ?? []).filter((y) => !son.has(JSON.stringify(y.id ?? y))).length; return hay ? [plural(hay, uno, varios)] : []; });
  const puso = mas(tenia, quedo), saco = mas(quedo, tenia), otro = (k) => JSON.stringify(tenia[k]) !== JSON.stringify(quedo[k]); if (puso.length) return enLista(puso);
  return saco.length ? `se había quitado ${enLista(saco)}` : otro('ajustes') || otro('empresa') ? 'un cambio en los ajustes' : otro('facturas') ? 'un cambio en las facturas por revisar' : 'un cambio en un cliente';
}


const HACE = {
  empieza() { carpeta.empieza({ nombre: x[0], firma: x[1] }); di('Listo. Ahora carga los archivos: primero clientes y pagadas, al final los saldos.'); },
  async revisa() { const contenido = await archivo(x[1]), r = entiende(guardado() ?? {}, { tipo: x[0], contenido, ...como() }); if (!r.ok) throw noSeEntendio(r); ver.conoce(r.renglones); const seco = ['saldos', 'clientes'].includes(x[0]) ? cargaArchivo(guardado() ?? VACIO, { tipo: x[0], contenido, ...como() }) : null, avisos = [...new Set([...r.avisos, ...(seco?.ok ? seco.avisos : [])])];      // los avisos que saldrían al cargarlo, sin guardar nada
    di(...cuenta(r), ...losAvisos(avisos), 'Los primeros:', ...r.renglones.slice(0, 3).map((f) => `  ${muestra(f)}`)); },
  async carga() {
    const contenido = await archivo(x[1]), lo = { tipo: x[0], contenido, ...como() }, antes = entiende(carpeta.lee(), lo); if (!antes.ok) throw noSeEntendio(antes); const era = carpeta.lee(), r = carpeta.cambia((datos) => cargaArchivo(datos, lo)); if (r.cambios && !ver.nombres) { const [a, b] = conClaves(comoEmpezo(era), r.datos); r.cambios = queCambio(prepara(a, era.cargado ?? era.corte), prepara(b, hoy)); } di(...cuenta(r.leido), ...losAvisos(r.avisos));
    if (x[0] === 'saldos') di(r.control.frase, ...(r.cambios?.frases ?? []), r.por_revisar.length > 0 && `Por revisar: ${plural(r.por_revisar.length, 'factura ya no viene', 'facturas ya no vienen')} en el archivo: ${folios(r.por_revisar)}. La persona dice en la app si se pagaron.`, r.cambios && lasBajas(bajasSinPago(v())));
    else di(...Object.entries(r).filter(([k, n]) => typeof n === 'number' && k !== 'version').map(([k, n]) => `${mayuscula(k.replaceAll('_', ' '))}: ${n}`));
  },
  ajusta() {
    if (op.mostrador !== undefined && [op.nombre, op.firma, op.por_dia, op.nombres].every((x) => x === undefined)) return di(YA_NO_SE_USA);
    if (op.nombres !== undefined && !/^(s[ií]|no)$/i.test(op.nombres)) throw mal('--nombres lleva si o no.');
    if ([op.nombre, op.firma, op.por_dia].some((x) => x !== undefined)) carpeta.cambia((datos) => ajusta(datos, { nombre: op.nombre, firma: op.firma, por_dia: op.por_dia === undefined ? undefined : Number(op.por_dia) }));
    if (op.nombres !== undefined) carpeta.permite({ nombres: !/^no$/i.test(op.nombres) }); di('Listo.', op.nombres !== undefined && `Los nombres de los clientes ${sinNombres() ? 'ya no se imprimen' : 'ya se imprimen, porque la persona dio permiso'}.`, op.mostrador !== undefined && `Lo de --mostrador no se guardó. ${YA_NO_SE_USA}`);
  },
  hoy() { const p = pantallaHoy(v()); if (!p.entra) return di(p.vacio.titulo, p.vacio.que_hacer); di(p.fecha_texto, p.frase, p.frase_vencido, p.frase_dudoso, p.frase_no_cuenta, `Esta semana es probable que entren ${pesos(p.entra.probable.valor)} y están en duda ${pesos(p.entra.depende.valor)}.`, ' ', ...p.lista.map((r) => `${r.lugar}. ${r.nombre}, ${pesos(r.monto.valor)}. ${r.titulo}. ${elDetalle(r)}`), p.despues.length ? `Después: ${p.despues.length} más.` : null, p.vacio?.titulo, p.vacio?.que_hacer, p.aviso_archivo?.texto); },
  pronostico() { const p = pantallaPronostico(v()); if (p.vacio) return di(p.vacio.titulo, p.vacio.que_hacer); di(p.frase, p.frase_detalle, ' ', ...p.semanas.map((s) => `${s.texto}: ${s.semana === 1 ? `ya entró ${pesos(s.ya_entro.valor)}, ` : ''}prometido ${pesos(s.prometido.valor)}, ${p.con_costumbre ? 'por costumbre' : 'por vencimiento'} ${pesos(s.por_costumbre.valor)}`), `Sin fecha ${pesos(p.sin_fecha.valor)}, en aclaración ${pesos(p.en_aclaracion.valor)}, después ${pesos(p.despues.valor)}`, p.cuadre.cuadra ? 'Todo suma lo que deben.' : `NO SUMA: hay ${pesosExactos(p.cuadre.diferencia)} de diferencia.`); },
  caja() { HACE.pronostico(); },                                                             // así se llamaba antes
  tesoreria() { const vista = v(), p = paraTesoreria(vista); di(p?.texto ?? pantallaPronostico(vista).vacio.titulo); },
  promesas() { const p = pantallaPromesas(v()); if (p.vacio) return di(p.vacio.titulo, p.vacio.que_hacer); di(p.frase, p.cumplimiento.texto, ...[...p.esta_semana, ...p.mas_adelante].map((q) => `- ${q.nombre}, ${pesos(q.pendiente)} para ${q.cuando}`), ...p.vencidas.map((q) => `- ${q.estado === 'en_parte' ? `Cumplió en parte: ${q.nombre}, faltan` : `No cumplió: ${q.nombre},`} ${pesos(q.pendiente)}, era para ${q.cuando}`)); },
  resumen() { di(resumenDirector(v()).texto ?? 'Todavía no hay facturas.'); },
  estado() {
    const datos = carpeta.lee(), w = v(), k = cuadraConArchivo(w), r = porRevisar(w), b = bajasSinPago(w), pagadas = datos.facturas.filter((f) => f.estado === 'pagada').length;
    di(`${sinNombres() ? '' : `${datos.empresa.nombre}. `}Hoy es ${fechaLarga(hoy)}.`, datos.corte ? `Saldos al cierre del ${fechaLarga(datos.corte)}. ${k?.frase ?? ''}` : 'Faltan los saldos.', w.abiertas.length > 0 && `De lo que te deben, ya venció ${pesosExactos(resumenDirector(w).vencido.valor)}.`, ...(k && !k.cuadra ? k.explica.filter((e) => !e.del_total).map((e) => `  ${e.que}: ${pesosExactos(e.valor)}`) : []), `${plural(datos.clientes.length, 'cliente', 'clientes')}, ${plural(w.abiertas.length, 'factura abierta', 'facturas abiertas')}, ${plural(pagadas, 'pagada', 'pagadas')}, ${plural(datos.promesas.length, 'promesa', 'promesas')}, ${plural(datos.gestiones.length, 'gestión', 'gestiones')}.`,
      r.length > 0 && `Por revisar: ${plural(r.length, 'factura', 'facturas')} por ${pesos(r.reduce((s, f) => s + Math.round(f.monto * 100), 0) / 100)} que ya no vinieron en los saldos: ${folios(r)}.`, lasBajas(b),
      !pagadas && 'Faltan las facturas pagadas de los últimos 12 meses: sin ellas no se sabe cuánto tarda cada quien.',
      `Respaldos: ${carpeta.cuantosRespaldos()}. Los nombres de los clientes ${sinNombres() ? 'no se imprimen' : 'sí se imprimen, porque la persona dio permiso'}.`, carpeta.listaDanada() && `La lista de respaldos (${carpeta.listaDanada()}) está dañada. Con «deshaz» solo se pueden regresar los cambios guardados después de que se dañó. Los respaldos anteriores siguen en esa carpeta.`, !carpeta.quienesAlDia() && 'No pude poner al día datos/quien_es_quien.csv. Si la persona lo tiene abierto, que lo cierre, y corre «estado» otra vez.');
  },
  anota() { const cliente = busca(x[0]); let lo; try { lo = JSON.parse(x[1]); } catch { throw mal('Los campos van en JSON, entre comillas sencillas. Hay un ejemplo en la ayuda.'); }
    if (Array.isArray(lo.facturas)) lo.facturas = lo.facturas.map((y) => { if (!normaFolio(y)) throw mal('Las facturas se escogen por su folio. Si la que buscas no trae, quita «facturas» y la app toma las que tocan hoy o, si no hay, la más vieja.'); const f = carpeta.lee().facturas.find((z) => z.cliente === cliente && normaFolio(z.folio) === normaFolio(y)); if (!f) throw mal(`${verFolio(y) === RESERVADO ? 'Esa factura' : `La factura ${verFolio(y)}`} no es de este cliente o ya no tiene saldo.`); return f.id; });
    const { anotado } = carpeta.cambia((datos) => captura(datos, hoy, { ...lo, cliente })); const n = anotado.datos.nuevos, folio = (y) => verFolio(carpeta.lee().facturas.find((f) => f.id === y)?.folio), de = (l) => `de ${l.length === 1 ? 'la factura' : 'las facturas'} ${l.map(folio).join(', ')}`;
    di(`Anotado con el número ${anotado.id}: ${dijo(anotado)}.`, ...(n.promesas ?? []).map((p) => `  ${pesosExactos(p.monto)} para el ${fechaLarga(p.para)}, ${de(p.facturas)}`), n.abonos?.length > 0 && `  ${pesosExactos(n.abonos.reduce((s, a) => s + Math.round(a.monto * 100), 0) / 100)}, ${de(n.abonos.map((a) => a.factura))}`, n.aclaraciones?.length > 0 && `  ${mayuscula(de(n.aclaraciones.map((a) => a.factura)).slice(3))}: ${n.aclaraciones.length === 1 ? 'se detiene completa' : 'se detienen completas'} hasta que se resuelva`, pantallaHoy(v()).frase); },
  abogado() { const id = busca(x[0]), si = !/^no$/i.test(x[1] ?? ''); carpeta.cambia((datos) => ({ ok: true, datos: { ...datos, clientes: datos.clientes.map((c) => (c.id === id ? { ...c, con_abogado: si } : c)) } })); di(`Listo: ${sinNombres() ? suClave(id) : carpeta.lee().clientes.find((c) => c.id === id).nombre} ${si ? 'lo lleva un abogado. Ya no sale en la lista de Hoy' : 'ya no lo lleva un abogado'}.`); },
  quita() { const { quitado } = carpeta.cambia((datos) => quita(datos, Number(x[0]))); di(`Se quitó: ${dijo(quitado)}.`); },
  mensaje() {
    const id = busca(x[0]), m = mensaje(completa(), id, { plantillas: plantillasDe(carpeta.base) }); if (!m.texto) return di(`${m.vacio.titulo}. ${m.vacio.que_hacer}`); if (!sinNombres()) return di(m.texto);
    const d = join(carpeta.base, 'datos', 'mensajes'), t = `${m.texto}\n`; mkdirSync(d, { recursive: true });
    // Si ya hay uno de ese día y dice otra cosa, quizá lo corrigió la persona: el nuevo va aparte
    let f; for (let n = 1; ; n += 1) { f = join(d, `${suClave(id).toLowerCase().replace(' ', '_')}_${hoy}${n > 1 ? `_${n}` : ''}.txt`); if (!existsSync(f)) { writeFileSync(f, t, { flag: 'wx' }); break; } if (readFileSync(f, 'utf8') === t) break; }
    di(`El mensaje está en ${relative(carpeta.base, f)}. No lo enseño porque lleva el nombre del cliente: que lo abra la persona.`);
  },
  revision() {
    const n = normaFolio(x[0]), todas = porRevisar(completa()), l = x[0] === 'todas' ? todas : todas.filter((f) => f.factura === x[0] || normaFolio(f.folio) === n); if (!l.length) throw mal(x[0] === 'todas' ? 'No hay facturas por revisar.' : `La factura ${x[0]} no está por revisar.`, 'factura'); if (l.length > 1 && x[0] !== 'todas') throw mal('Hay varias con ese folio. Que la persona la cierre en la app.', 'factura');
    carpeta.cambia((datos) => cierraRevision(datos, { facturas: l.map((f) => f.factura), decision: x[1], fecha: op.fecha ?? null })); di(`Listo: ${plural(l.length, 'factura', 'facturas')} ${{ pagada: l.length === 1 ? 'pagada' : 'pagadas', cancelada: l.length === 1 ? 'cancelada' : 'canceladas' }[x[1]] ?? 'que se siguen debiendo'}, ${folios(l)}.`);
  },
  nota() { const n = normaFolio(x[0]), l = bajasSinPago(completa()).filter((b) => normaFolio(b.folio) === n); if (l.length !== 1) throw mal(l.length ? 'Hay varias con ese folio. Que la persona la escoja en la app.' : `El saldo de la factura ${x[0]} no bajó en el último archivo.`, 'factura'); carpeta.cambia((datos) => fueNota(datos, { abono: l[0].abono })); di(`Listo: ${pesos(l[0].monto)} ya no cuentan como cobro.`); },
  deshaz() {
    const { datos, quitado, copia } = carpeta.deshaz(), n = (l, uno, mas) => plural(l.length, uno, mas);
    di(`Listo, deshice lo último: ${queSeQuito(quitado, datos)}.`, `Guardé lo que había en ${relative(carpeta.base, copia)}, por si necesitas recuperarlo.`, `Ahora hay ${n(datos.facturas.filter((f) => f.estado === 'abierta'), 'factura abierta', 'facturas abiertas')}, ${n(datos.promesas, 'promesa', 'promesas')} y ${n(datos.gestiones, 'gestión', 'gestiones')}${datos.corte ? `, con los saldos al cierre del ${fechaLarga(datos.corte)}` : ''}.`);
  },
  async abre() {
    if (carpeta.existe()) carpeta.lee(); const s = await abreEn(() => carpeta, NORMAL, senaDe(carpeta.base), { hoy: op.hoy ?? null }); if (op.ventana) enElNavegador(s.url);
    console.log(s.ya ? (op.ventana ? 'Esta ventana ya la puedes cerrar.' : 'No hace falta abrirla otra vez.') : op.ventana ? 'Deja esta ventana abierta mientras usas la app: al cerrarla se cierra la app. Lo que anotaste queda guardado.\nSolo se ve en esta computadora.' : 'Se cierra al detener esta orden. Solo se ve en esta computadora.');
  },
  acceso() {
    const win = process.platform === 'win32', f = join(carpeta.base, `Abrir mi cobranza.${win ? 'bat' : 'command'}`); if (resolve(PAQUETE, '..') !== carpeta.base) throw mal('La carpeta del paquete tiene que estar adentro de la carpeta de la persona.');
    if (existsSync(f) && !/Lo escribió la orden «acceso» del paquete/.test(readFileSync(f, 'utf8'))) throw mal(`En tu carpeta ya hay un archivo que se llama «${basename(f)}» y no lo hizo la app. No lo toqué. Cámbiale el nombre y vuelve a usar «acceso».`);
    writeFileSync(f, (win ? paraWindows : paraMac)({ nodo: process.execPath, paquete: basename(resolve(PAQUETE)) })); if (!win) chmodSync(f, 0o755);
    console.log(`Listo: «Abrir mi cobranza» quedó en tu carpeta, junto a la del paquete, y abre la app con doble clic.\nJunto con la app sale una ventana con texto. La app funciona mientras esa ventana siga abierta, y se cierra al cerrarla.`);
  },
  async ejemplo() { let copia = ''; const s = await abreEn(async () => armaEjemplo(copia = mkdtempSync(join(tmpdir(), 'cobranza-ejemplo-'))), EL_EJEMPLO, 'ejemplo', { hoy: hoyDelEjemplo() }); if (op.ventana) enElNavegador(s.url); console.log(`Es una empresa inventada.${s.ya ? '' : ` Se cierra al detener esta orden.\nPara ver sus cifras desde aquí: --carpeta "${copia}" --hoy ${hoyDelEjemplo()}`}`); },
};
// Un error de la app ya viene sin nombres. De uno inesperado se dice dónde pasó, y su mensaje solo si hay permiso, porque puede traer un pedazo de los datos.
const seguro = (e) => (e.clave === 'no_pasa' && sinNombres() ? 'No se guardó: con ese cambio se perdería algo que ya estaba. Los datos quedaron como estaban.' : e.message);
try { if (!HACE[orden]) { console.log(AYUDA); if (orden && orden !== 'ayuda') process.exitCode = 1; } else { if (sinNombres()) ver = reserva(guardado()); await HACE[orden](); } } catch (e) { console.error(e.clave ? seguro(e) : ['ENOENT', 'EISDIR'].includes(e.code) ? `No encontré el archivo ${e.path ? relative(process.cwd(), e.path) : ''}.` : [`Algo falló: ${e.name}${sinNombres() ? '' : `, ${e.message}`}`, ...String(e.stack).split('\n').filter((y) => /^\s+at /.test(y)).slice(0, 6).map((y) => y.replace(/(?:file:\/\/|\/|[A-Z]:\\)[^()]*[\\/](?=[^\\/]+$)/, ''))].join('\n')); process.exitCode = 1; }
