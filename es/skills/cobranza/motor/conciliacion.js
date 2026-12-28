// El segundo lunes: cargar otra vez el archivo de antigüedad de saldos sin cobrar dos veces ni perder la historia.
// La regla de fondo: el archivo manda en el saldo. Lo capturado solo se resta si es posterior a la fecha de corte.

import { aDia, aFecha, cuando, enLista, fechaLarga, pesos, pesosExactos, plural } from './textos.js';
import { A_LA_VISTA, VACIO, abonoC, agrupa, cent, cifra, pagoNuevo, prepara, seResta, sumaC } from './base.js';
import { foto, queCambio } from './logica.js';

export const normaFolio = (x) => String(x ?? '').replace(/\s+/g, '').toUpperCase();
/** Para reconocer al mismo cliente aunque cambien acentos, mayúsculas, puntos o espacios. */
export const normaNombre = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/(?:[^\p{L}\p{M}\p{N}]|[ªº])+/gu, ' ').trim().replace(/\b([A-Z]) (?=[A-Z]\b)/g, '$1');   // «S.A. de C.V.» y «SA de CV» son lo mismo
const normaNumero = (x) => String(x ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '').replace(/^0+(?=.)/, '');
/** «MUEBLES ROBLE SA DE CV» → ['MUEBLES ROBLE', 'SA']. Una SA y una SPR con el mismo nombre son dos clientes. */
const sinSociedad = (n) => { const m = /^(.+?) (SAPI|SAB|SA|SPR|SRL|SAS|SC|AC|S)( DE (RL|CV|RS|MI|IP))*$/.exec(n); return m ? [m[1], /^SA(B|PI)?$/.test(m[2]) ? 'SA' : m[2] === 'S' ? 'SRL' : m[2]] : [n, null]; };
/**
 * Reconoce de qué cliente es cada renglón de un archivo: por su nombre, por su número o, si no hay otro parecido, por el nombre sin «SA de CV» o cortado a 20 letras o más.
 * `busca(renglon)` da el id o null. `busca.nuevo(datos)` arma un cliente que no estaba. `busca.parecidos` son los que se reconocieron sin que el nombre fuera igual, para decirlo.
 */
export function buscaCliente(clientes, filas = []) {
  const ids = new Set(clientes.map((c) => c.id)), porNombre = new Map(clientes.map((c) => [normaNombre(c.nombre), c.id])), porNumero = new Map(clientes.filter((c) => normaNumero(c.numero)).map((c) => [normaNumero(c.numero), c.id])), parecidos = [];
  const numeroDe = new Map(clientes.filter((c) => normaNumero(c.numero)).map((c) => [c.id, normaNumero(c.numero)]));
  // El número manda: muchos sistemas cortan el nombre, y dos sucursales de la misma empresa quedan escritas igual
  const busca = (r) => { if (ids.has(r.cliente)) return r.cliente; const n = normaNumero(r.numero), id = porNumero.get(n) ?? porNombre.get(normaNombre(r.cliente)) ?? null; return id !== null && n && numeroDe.has(id) && numeroDe.get(id) !== n ? null : id; };
  const tomados = new Set(filas.map(busca)), libres = clientes.filter((c) => !tomados.has(c.id)).map((c) => ({ c, n: normaNombre(c.nombre), numero: normaNumero(c.numero) })), sueltos = new Map(filas.filter((r) => normaNombre(r.cliente) && busca(r) === null).map((r) => [normaNombre(r.cliente), r])), halla = new Map();
  for (const [n, r] of libres.length ? sueltos : []) {
    const [base, tipo] = sinSociedad(n), num = normaNumero(r.numero), van = libres.filter((x) => !x.numero || !num || x.numero === num);
    const iguales = van.filter((x) => { const [b, t] = sinSociedad(x.n); return b === base && (!t || !tipo || t === tipo); }), l = iguales.length ? iguales : van.filter((x) => Math.min(x.n.length, n.length) >= 20 && (x.n.startsWith(n) || n.startsWith(x.n)));
    if (l.length === 1) halla.set(l[0].c, [...(halla.get(l[0].c) ?? []), [n, r]]);
  }
  for (const [c, l] of halla) if (l.length === 1) { porNombre.set(l[0][0], c.id); parecidos.push({ dice: String(l[0][1].cliente).trim(), es: c.nombre }); }          // si dos nombres del archivo se parecen al mismo cliente, son dos clientes
  busca.parecidos = parecidos; busca.anota = (r, id) => porNombre.set(normaNombre(r.cliente), id); busca.numera = (id, numero) => { porNumero.set(normaNumero(numero), id); numeroDe.set(id, normaNumero(numero)); };
  busca.nuevo = ({ cliente, ...mas }) => {
    const n = normaNombre(cliente), base = `c-${n.toLowerCase().replace(/ /g, '-') || 'sin-nombre'}`; let id = base; for (let i = 2; ids.has(id); i += 1) id = `${base}-${i}`;
    ids.add(id); porNombre.set(n, id); if (normaNumero(mas.numero)) { porNumero.set(normaNumero(mas.numero), id); numeroDe.set(id, normaNumero(mas.numero)); } return { id, nombre: String(cliente ?? '').trim() || 'Cliente sin nombre', plazo: null, ...mas };
  };
  return busca;
}
export const diceParecidos = (l, ver = A_LA_VISTA) => (l.length ? [`${plural(l.length, 'cliente viene', 'clientes vienen')} con el nombre un poco distinto y se ${l.length === 1 ? 'reconoció' : 'reconocieron'}${!ver.nombres ? '. La app dice cuáles son' : `: ${enLista(l.slice(0, 3).map((x) => `«${x.dice}» como «${x.es}»`))}${l.length > 3 ? ` y ${l.length - 3} más` : ''}`}.`] : []);

/**
 * Carga un archivo de saldos. Sirve igual para la primera vez y para las que siguen.
 * renglones: [{cliente, numero?, folio?, fecha?, vence?, dias_vencido?, importe?, saldo, moneda?, cambio?, vendedor?, sucursal?}], con fechas 'AAAA-MM-DD' y montos en número.
 * Devuelve {ok, datos, cambios, control, por_revisar, no_reflejados, a_favor, saltados, avisos}, o {ok: false, texto} si no se puede cargar.
 * `control` es lo que leeArchivo() comparó contra el total que trae el archivo. Se guarda para decirlo también después; [] quiere decir que no trae total.
 * `ver` dice cómo se nombra cada cosa en los avisos. Sin él salen tal como vienen.
 * No cambia lo que recibe: si la persona cancela, se sigue con los datos de antes.
 */
export function concilia(datos, renglones, { corte: suCorte, hoy, ver = A_LA_VISTA, control = null }) {
  const corte = aFecha(aDia(suCorte)) ?? suCorte;                                                   // el día, aunque traiga la hora
  const d = { ...VACIO, ...datos }, corteD = aDia(corte), H = aDia(hoy), corte0 = d.corte ?? null, primera = corte0 === null && !d.facturas.some((f) => f.estado !== 'pagada');   // las pagadas de antes no cuentan como carga
  if (corteD === null) return { ok: false, falta: 'corte', texto: '¿De qué fecha es tu archivo?' };
  if (corteD > H) return { ok: false, falta: 'corte', texto: 'La fecha del archivo todavía no llega. Revísala.' };
  if (corte0 !== null && corteD < aDia(corte0)) return { ok: false, falta: 'corte', texto: `Este archivo es ${cuando(corte, hoy).replace(/^el /, 'del ')} y ya cargaste uno más nuevo, ${cuando(corte0, hoy).replace(/^el /, 'del ')}.` };

  // 1. Limpia los renglones: lo que no trae saldo se salta y se dice; lo que está a favor del cliente no es cobro.
  const saltados = [], a_favor = [], filas = [], avisos = [];
  renglones.forEach((r, i) => {
    const saldo = r.saldo === '' || r.saldo === null || r.saldo === undefined ? NaN : Number(r.saldo);
    if (!Number.isFinite(saldo)) { saltados.push({ renglon: i + 1, por: 'No trae saldo' }); return; }
    if (!normaNombre(r.cliente) && !normaFolio(r.folio)) { saltados.push({ renglon: i + 1, por: 'No trae cliente ni folio' }); return; }
    if (cent(saldo) < 0) { a_favor.push({ cliente: r.cliente, folio: r.folio ?? null, monto: -cent(saldo) / 100 }); return; }
    filas.push({ ...r, saldo });
  });
  if (!filas.length) return { ok: false, falta: 'renglones', texto: 'No encontramos saldos en ese archivo. Revisa qué columna es la del saldo.', saltados };

  // 2. Reconoce a los clientes por número o por nombre. Si cambió el nombre pero coinciden folio e importe, es el mismo.
  const clientes = d.clientes.map((c) => ({ ...c })), quien = buscaCliente(clientes, filas), porId_ = new Map(clientes.map((c) => [c.id, c])), nuevosClientes = [];
  const folioViejo = agrupa(d.facturas.filter((f) => normaFolio(f.folio)), (f) => normaFolio(f.folio));
  for (const r of filas) {
    if (quien(r) !== null) continue;
    const mismas = (folioViejo.get(normaFolio(r.folio)) || []).filter((f) => r.importe !== undefined && cent(f.importe) === cent(r.importe));
    if (mismas.length === 1) quien.anota(r, mismas[0].cliente);
  }
  const idCliente = (r) => {
    let c = porId_.get(quien(r));
    if (!c) { c = quien.nuevo({ cliente: r.cliente, ...(r.numero ? { numero: r.numero } : {}) }); porId_.set(c.id, c); clientes.push(c); nuevosClientes.push(c); }
    for (const k of ['numero', 'vendedor', 'sucursal']) if (r[k] && !c[k]) { c[k] = r[k]; if (k === 'numero') quien.numera(c.id, r.numero); }
    return c.id;
  };

  // 3. Junta los renglones por factura: por folio o, si no trae, por cliente, fecha e importe.
  const grupos = new Map(), vecesSinFolio = new Map();
  for (const r of filas) {
    const cliente = idCliente(r), folio = normaFolio(r.folio);
    let clave;
    if (folio) clave = `${folio}@${cliente}`;
    else { const k = `${cliente}|${r.fecha ?? r.vence ?? ''}|${cent(r.importe ?? r.saldo)}`, n = (vecesSinFolio.get(k) || 0) + 1; vecesSinFolio.set(k, n); clave = n > 1 ? `${k}|${n}` : k; }
    const g = grupos.get(clave);
    if (g) { g.saldoC += cent(r.saldo); g.importeC = Math.max(g.importeC, cent(r.importe ?? r.saldo)); g.veces += 1; } else grupos.set(clave, { clave, folio, cliente, r, saldoC: cent(r.saldo), importeC: cent(r.importe ?? r.saldo), veces: 1 });
  }
  const repetidos = [...grupos.values()].filter((g) => g.veces > 1);
  if (repetidos.length) avisos.push(`${plural(repetidos.length, 'folio viene', 'folios vienen')} más de una vez y sumamos sus renglones: ${enLista(repetidos.slice(0, 3).map((g) => ver.folio(g.r.folio)))}${repetidos.length > 3 ? ' y otros' : ''}.`);

  // 4. Compara factura por factura.
  const clientesDelFolio = agrupa([...grupos.values()].filter((g) => g.folio), (g) => g.folio);
  const abonos = d.abonos.map((a) => ({ ...a })), abonosDe = agrupa(abonos, (a) => a.factura), facturas = d.facturas.map((f) => ({ ...f })), usadas = new Set(), usados = new Set(facturas.map((f) => f.id)), porId = agrupa(facturas, (f) => f.id);
  const no_reflejados = [], reaparecieron = [], conservadas = [], corregidos = new Set();
  const veniaMal = (f) => aDia(f.fecha) !== null && aDia(f.fecha) > (aDia(d.cargado) ?? aDia(corte0) ?? H);           // la app ya la había señalado: traía fecha posterior al día en que se cargó
  const busca = (g) => {
    // Sin folio la clave lleva la fecha. Si la persona la corrigió, es la misma factura: igual cliente, igual importe y la fecha de antes venía mal
    if (!g.folio) return facturas.find((f) => f.id === g.clave && !usadas.has(f.id)) ?? facturas.find((f) => !usadas.has(f.id) && !f.folio && f.cliente === g.cliente && cent(f.importe) === g.importeC && ((f.fecha ?? f.vence) === (g.r.fecha ?? g.r.vence) || veniaMal(f)));
    const viejas = facturas.filter((f) => !usadas.has(f.id) && normaFolio(f.folio) === g.folio);
    return viejas.find((f) => f.cliente === g.cliente) ?? (viejas.length === 1 && clientesDelFolio.get(g.folio).length === 1 && viejas[0].importe !== undefined && cent(viejas[0].importe) === g.importeC ? viejas[0] : undefined);
  };
  /** Los abonos que se venían restando y que este archivo ya trae incluidos, y el saldo que se esperaba ver. */
  const alDia = (f) => {
    const previo = f.corte === undefined ? corte0 : f.corte, suyos = abonosDe.get(f.id) || [];
    const incluye = suyos.filter((a) => seResta(a, previo) && aDia(a.fecha) <= corteD);
    incluye.forEach((a) => { a.incluido = true; });
    return { incluye, esperadoC: Math.max(0, (f.estado === 'pagada' || f.estado === 'cancelada' ? 0 : cent(f.saldo ?? f.importe)) - sumaC(incluye, abonoC)) };
  };
  for (const g of grupos.values()) {
    const f = busca(g);
    if (!f) {
      if (!g.saldoC) continue;                                             // viene en ceros y no la conocíamos: no hay nada que cobrar
      const c = clientes.find((x) => x.id === g.cliente), fechaD = aDia(g.r.fecha);
      const vence = g.r.vence ?? (Number.isFinite(g.r.dias_vencido) ? aFecha(corteD - g.r.dias_vencido) : fechaD !== null && c.plazo !== null && c.plazo !== undefined ? aFecha(fechaD + c.plazo) : null);
      let id = g.folio || g.clave;
      if (usados.has(id)) id = g.clave;
      usados.add(id); usadas.add(id);
      facturas.push({ id, folio: g.r.folio ? String(g.r.folio).trim() : null, cliente: g.cliente, fecha: g.r.fecha ?? null, vence, importe: g.importeC / 100, saldo: g.saldoC / 100, estado: 'abierta', ...(g.r.moneda ? { moneda: g.r.moneda, cambio: g.r.cambio } : {}) });
      continue;
    }
    usadas.add(f.id);
    // Si es en otra moneda y cambió su tipo de cambio, el saldo de antes se pone al nuevo: esa diferencia no es un pago.
    const otroCambio = g.r.moneda && g.r.moneda === f.moneda && f.cambio > 0 && g.r.cambio > 0 && f.cambio !== g.r.cambio; if (otroCambio) for (const k of ['saldo', 'importe']) if (f[k]) f[k] = Math.round(cent(f[k]) * g.r.cambio / f.cambio) / 100;
    const al = alDia(f), incluye = al.incluye, esperadoC = otroCambio && Math.abs(al.esperadoC - g.saldoC) <= 2 ? g.saldoC : al.esperadoC, cerrada = f.estado === 'pagada' || f.estado === 'cancelada';
    if (g.saldoC < esperadoC) abonos.push({ id: `archivo-${f.id}-${corte}-${abonos.length + 1}`, factura: f.id, fecha: corte, ...(corte0 ? { desde: corte0 } : {}), monto: (esperadoC - g.saldoC) / 100, origen: 'archivo' });
    if (g.saldoC > esperadoC) {
      // El archivo debe más de lo que decía la app: algún abono capturado no llegó, o la factura subió.
      let excesoC = g.saldoC - esperadoC;
      const dudosos = (cerrada ? (abonosDe.get(f.id) || []).filter((a) => !a.de_cobradas) : incluye).sort((a, b) => aDia(b.fecha) - aDia(a.fecha));
      for (const a of dudosos) {
        const c = Math.min(excesoC, abonoC(a));
        if (c <= 0) continue;
        a.no_reflejado = (cent(a.no_reflejado) + c) / 100; excesoC -= c;
        no_reflejados.push({ factura: f.id, folio: f.folio ?? null, cliente: f.cliente, fecha: a.fecha, abono: a.monto, falta: c / 100 });
      }
    }
    if (g.saldoC && (cerrada || f.estado === 'por_revisar')) reaparecieron.push(f.id);
    Object.assign(f, { saldo: g.saldoC / 100, estado: g.saldoC ? 'abierta' : 'pagada', pagada: g.saldoC ? null : f.pagada ?? (incluye.length && !esperadoC ? incluye.map((a) => a.fecha).sort().at(-1) : corte), cliente: f.cliente });
    // Las fechas también son las del archivo, que es donde la persona las corrige. Solo si la nueva todavía no llega y la que había sí, se queda la que había: si no, una factura que ya se cobraba desaparecería
    const viejaD = aDia(f.fecha), nuevaD = aDia(g.r.fecha), plazo = clientes.find((x) => x.id === f.cliente)?.plazo ?? null;
    if (nuevaD !== null && nuevaD > H && viejaD !== null && viejaD <= H) conservadas.push({ folio: f.folio, fecha: g.r.fecha });
    else {
      if (g.r.vence) f.vence = g.r.vence; else if (nuevaD !== null && viejaD !== null && nuevaD !== viejaD && plazo !== null && aDia(f.vence) === viejaD + plazo) f.vence = aFecha(nuevaD + plazo);   // ese vencimiento salió de la fecha de antes
      if (nuevaD !== null) { if (veniaMal(f) && nuevaD !== viejaD) corregidos.add(f.cliente); f.fecha = g.r.fecha; }
    }
    if (g.importeC > cent(f.importe)) f.importe = g.importeC / 100;                       // de la hoja de cobradas solo se sabía la parte que ya pagó
    if (g.r.moneda) Object.assign(f, { moneda: g.r.moneda, cambio: g.r.cambio });
    delete f.corte; delete f.fuera_de_archivo;
  }
  // 5. Lo que ya no viene: pasa a «por revisar», salvo que ya estuviera pagado con lo capturado o que sea posterior al corte.
  for (const f of facturas) {
    if (usadas.has(f.id) || ['pagada', 'cancelada', 'por_revisar'].includes(f.estado)) continue;
    if (aDia(f.fecha) !== null && aDia(f.fecha) > corteD) { f.fuera_de_archivo = 'posterior'; if (f.corte === undefined) f.corte = corte0; continue; }
    const { incluye, esperadoC } = alDia(f);
    if (!esperadoC) Object.assign(f, { estado: 'pagada', saldo: 0, pagada: incluye.map((a) => a.fecha).sort().at(-1) ?? corte });
    else Object.assign(f, { estado: 'por_revisar', saldo: esperadoC / 100, falto_en: corte, falto_el: hoy, ...(corte0 ? { visto_en: corte0 } : {}) });
    delete f.corte; delete f.fuera_de_archivo;
  }
  // El plazo de un cliente nuevo se saca de sus propias facturas, sin las que traen mal la fecha. Si después se corrige, se saca entonces.
  for (const c of [...nuevosClientes, ...clientes.filter((x) => corregidos.has(x.id) && (x.plazo ?? null) === null && !nuevosClientes.includes(x))]) {
    const plazos = facturas.filter((f) => f.cliente === c.id && aDia(f.fecha) !== null && aDia(f.fecha) <= H && aDia(f.vence) !== null && aDia(f.vence) >= aDia(f.fecha)).map((f) => aDia(f.vence) - aDia(f.fecha)).sort((a, b) => a - b);
    if (plazos.length) c.plazo = plazos[Math.floor((plazos.length - 1) / 2)];
  }

  const archivo = { corte, renglones: renglones.length, leidos: filas.length, suma: sumaC(filas, (r) => cent(r.saldo)) / 100, a_favor: sumaC(a_favor, (x) => cent(x.monto)) / 100, ...(control ? { control } : {}) };
  const nuevo = { ...d, corte, cargado: hoy, archivo, clientes, facturas, abonos }, v = prepara(nuevo, hoy);
  const cambios = primera ? null : queCambio(prepara(d, d.cargado ?? corte0 ?? hoy), v);
  // Un archivo incompleto se ve igual que muchos pagos: se avisa antes de darlos por buenos.
  if (cambios && cambios.por_revisar.valor > cambios.cartera_antes / 3) avisos.push(`${cambios.por_revisar.valor > cambios.cartera_antes / 2 ? 'Más de la mitad' : 'Más de la tercera parte'} de lo que te debían ya no viene en este archivo. Revisa que no sea de una sola sucursal o de otro reporte.`);
  else if (cambios) for (const k of ['sucursal', 'vendedor']) { const grupo = (id) => porId_.get(id)?.[k], habia = agrupa(d.facturas.filter((f) => cent(f.saldo) > 0 && f.estado !== 'pagada' && grupo(f.cliente)), (f) => grupo(f.cliente)), hay = new Set(facturas.filter((f) => usadas.has(f.id)).map((f) => grupo(f.cliente))), sin = [...habia].filter(([x, l]) => l.length >= (k === 'sucursal' ? 2 : 5) && !hay.has(x)).map(([x]) => x); if (sin.length && habia.size > 1) { avisos.push(`En este archivo no viene ninguna factura de ${ver.nombres ? enLista(sin) : `${k === 'sucursal' ? 'una sucursal' : 'un vendedor'} que antes sí venía. La app dice cuál`}. Revisa que el reporte sea de toda la empresa.`); break; } }
  if (nuevosClientes.length && (!primera || d.cargas?.clientes)) { const n = nuevosClientes.length; avisos.push(`${n === 1 ? 'Hay un cliente que no estaba' : `Hay ${n} clientes que no estaban`} en tu lista${ver.nombres ? `: ${enLista(nuevosClientes.slice(0, 5).map((c) => c.nombre))}${n > 5 ? ` y ${n - 5} más` : ''}` : ''}. ${n === 1 ? 'Quedó' : 'Quedaron'} sin teléfono ni límite de crédito. Para completar esos datos, vuelve a sacar tu lista de clientes con ${n === 1 ? 'él' : 'ellos'} y cárgala.`); }
  if (no_reflejados.length) avisos.push(`Capturaste ${pesos(sumaC(no_reflejados, (x) => cent(x.falta)) / 100)} en abonos que tu archivo no trae. Se usó el saldo del archivo; pregunta en Finanzas si ya se aplicaron.`);
  avisos.push(...diceParecidos(quien.parecidos, ver));
  const luego = facturas.filter((f) => usadas.has(f.id) && queFalta(f, v.H));
  if (luego.length) { const n = luego.length; avisos.push(`Hay ${plural(n, 'factura', 'facturas')} por ${pesosExactos(sumaC(luego, (f) => cent(f.saldo)) / 100)} con fecha después de hoy: ${enLista([...luego.slice(0, 5).map((f) => ver.folio(f.folio) ?? 'sin folio'), ...(n > 5 ? [`${n - 5} más`] : [])])}. ${n === 1 ? 'No entra en la cuenta hasta ese día' : 'No entran en la cuenta hasta la fecha que trae cada una'}. Si la fecha está mal, corrígela en tu sistema y vuelve a cargar el archivo.`); }
  if (conservadas.length) { const n = conservadas.length, uno = conservadas[0]; avisos.push(n === 1 ? `La factura ${ver.folio(uno.folio) ?? 'sin folio'} ahora trae fecha del ${conAno(uno.fecha)}, después de hoy. Se dejaron las fechas que ya tenía. Corrígela en tu sistema.` : `${n} facturas ahora traen fecha después de hoy: ${enLista([...conservadas.slice(0, 5).map((f) => ver.folio(f.folio) ?? 'sin folio'), ...(n > 5 ? [`${n - 5} más`] : [])])}. Se dejaron las fechas que ya tenían. Corrígelas en tu sistema.`); }
  if (a_favor.length) avisos.push(`${plural(a_favor.length, 'renglón trae', 'renglones traen')} saldo a favor del cliente, por ${pesos(archivo.a_favor)}. ${a_favor.length === 1 ? 'No se restó' : 'No se restaron'} de lo que te deben.`);
  if (saltados.length) avisos.push(`${plural(saltados.length, 'renglón se saltó', 'renglones se saltaron')} por falta de saldo o de cliente.`);
  // Lo que ya se dijo en esta hoja no se vuelve a decir en la siguiente. Y se guarda la foto del día para comparar después.
  nuevo.abonos = abonos.map((a) => (a.contado || !pagoNuevo(a, corte0) ? a : { ...a, contado: hoy }));
  nuevo.fotos = [...(d.fotos ?? []).filter((x) => x.fecha !== hoy), foto(v)];
  return { ok: true, primera, datos: nuevo, cambios, control: cuadraConArchivo(v), por_revisar: porRevisar(v), clientes_nuevos: nuevosClientes.map((c) => c.nombre), no_reflejados, reaparecieron, a_favor, saltados, avisos };
}

/** Lo que bajó en el último archivo sin que nadie hubiera anotado el pago. La app lo toma como pago; si fue una nota de crédito, se dice con fueNota(). */
export const bajasSinPago = (v) => v.datos.abonos.filter((a) => a.origen === 'archivo' && !a.fue_nota && !a.de_cobradas && a.fecha === v.corte && v.porId.has(a.factura)).map((a) => { const f = v.porId.get(a.factura); return { abono: a.id, factura: f.id, folio: f.folio, cliente: f.cliente, nombre: v.nombre(f.cliente), monto: a.monto }; }).sort((a, b) => b.monto - a.monto);
/** Ese dinero no entró: fue una nota de crédito. Con `si: false` vuelve a contar como pago. */
export function fueNota(datos, { abono, si = true }) {
  const a = datos.abonos.find((x) => x.id === abono); if (!a || a.origen !== 'archivo') return { ok: false, falta: 'abono', texto: 'Ese pago no viene en tu archivo.' };
  return { ok: true, datos: { ...datos, abonos: datos.abonos.map((x) => (x === a ? { ...x, fue_nota: !!si } : x)) } };
}

/** Las facturas que dejaron de venir en el archivo y que la persona cierra con un toque. */
export const porRevisar = (v) => v.facturas.filter((f) => f.estado === 'por_revisar').sort((a, b) => b.porRevisarC - a.porRevisarC)
  .map((f) => ({ factura: f.id, folio: f.folio, cliente: f.cliente, nombre: v.nombre(f.cliente), monto: f.porRevisarC / 100, vence: aFecha(f.venceD) }));

/** «domingo 20 de febrero de 2028»: cuando una fecha viene mal, lo que falla casi siempre es el año. */
const conAno = (f) => `${fechaLarga(f)} de ${String(f).slice(0, 4)}`;
/** Una factura abierta con fecha posterior a hoy: prepara() no la cuenta hasta ese día. */
const queFalta = (f, H) => aDia(f.fecha) !== null && aDia(f.fecha) > H && !f.fuera_de_archivo && !['pagada', 'cancelada', 'por_revisar'].includes(f.estado) && cent(f.saldo) > 0;

/**
 * La cuenta de control: cartera de la app = suma del archivo − abonos capturados después del corte. Si no cuadra, dice cuánto y por qué.
 * Tampoco cuadra si los renglones del archivo no suman lo que dice su propio total. `comprobado` dice contra qué se comparó: 'total', 'subtotales' o null, si el archivo no trae con qué.
 */
export function cuadraConArchivo(v) {
  const a = v.datos.archivo;
  if (!a) return null;
  const cruda = new Map(v.datos.facturas.map((f) => [f.id, f])), corte = v.datos.corte;
  const dentro = v.facturas.filter((f) => !cruda.get(f.id).fuera_de_archivo), afuera = v.facturas.filter((f) => cruda.get(f.id).fuera_de_archivo && f.saldoC);
  const enArchivo = (f) => cruda.get(f.id).estado === 'abierta' || cruda.get(f.id).estado === undefined;
  const despuesC = sumaC(dentro.filter(enArchivo), (f) => sumaC(f.abonos.filter((x) => seResta(x, corte)), abonoC));
  const carteraC = sumaC(v.abiertas, (f) => f.saldoC), esperaC = cent(a.suma) - despuesC, diferenciaC = carteraC - esperaC;
  const explica = afuera.map((f) => ({ que: `Factura ${f.folio ?? 'sin folio'}, de ${v.nombre(f.cliente)}: ${cruda.get(f.id).fuera_de_archivo === 'posterior' ? 'es posterior al archivo' : 'la dejaste abierta y no viene en el archivo'}`, factura: f.id, valor: f.saldoC / 100 }));
  const luego = v.datos.facturas.filter((f) => queFalta(f, v.H)); explica.push(...luego.map((f) => ({ que: `Factura ${f.folio ?? 'sin folio'}, de ${v.nombre(f.cliente)}: trae fecha del ${conAno(f.fecha)}, después de hoy`, factura: f.id, valor: -cent(f.saldo) / 100 })));
  const demasC = diferenciaC - sumaC(afuera, (f) => f.saldoC) + sumaC(luego, (f) => cent(f.saldo));
  if (demasC) explica.push({ que: demasC > 0 ? 'Abonos capturados por más de lo que debía la factura' : 'Diferencia sin explicar', valor: demasC / 100 });
  // Lo que se vio al leerlo: sus renglones contra el total que trae. Las otras monedas se dicen aparte
  const malos = (a.control ?? []).filter((x) => !x.cuadra), enPesos = malos.find((x) => x.moneda === 'MXN'), faltaC = enPesos ? cent(enPesos.suman) - cent(enPesos.dice) : 0;
  if (faltaC) explica.push({ que: 'Diferencia entre los renglones y el total de tu archivo', valor: faltaC / 100, del_total: true });
  const comprobado = !a.control ? 'total' : !a.control.length ? null : a.control.some((x) => x.por_grupo) ? 'subtotales' : 'total', aFavor = cent(a.a_favor) > 0 ? `, sin contar ${pesosExactos(a.a_favor)} de saldos a favor` : '', son = pesosExactos(carteraC / 100);
  const enQue = (m) => (m === 'MXN' ? '' : m === 'USD' ? 'En dólares, ' : m === 'EUR' ? 'En euros, ' : 'En otra moneda, '), delTotal = malos.map((x) => { const c = cent(x.suman) - cent(x.dice), t = `${enQue(x.moneda)}sus renglones suman ${pesosExactos(x.suman)} y su total general es de ${pesosExactos(x.dice)}. ${c < 0 ? 'Faltan' : 'Sobran'} ${pesosExactos(Math.abs(c) / 100)}${x.impuestos ? ', que son los impuestos que suma aparte' : ''}.`; return t[0].toUpperCase() + t.slice(1); });
  return {
    corte, cuadra: diferenciaC === 0 && !malos.length, comprobado, cartera: carteraC / 100, diferencia: (diferenciaC + faltaC) / 100, explica,
    cuenta: cifra('Lo que debe dar tu cartera según el archivo', [{ que: `Suma de saldos del archivo (${plural(a.leidos, 'renglón', 'renglones')})`, c: cent(a.suma) }, ...(despuesC ? [{ que: 'Abonos capturados después del corte', c: -despuesC }] : [])]),
    frase: diferenciaC || malos.length ? ['No cuadra con tu archivo.', diferenciaC && `Hay ${pesosExactos(Math.abs(diferenciaC) / 100)} ${diferenciaC > 0 ? 'de más' : 'de menos'} en la app.`, ...delTotal].filter(Boolean).join(' ')
      : comprobado === 'total' ? `Cuadra con tu archivo: ${son}${aFavor}.` : comprobado ? `Cuadra con la suma de los subtotales de tu archivo: ${son}${aFavor}.` : `Te deben ${son}${aFavor}. Tu archivo no trae un total general para comprobarlo.`,
  };
}

/** Cierra una factura «por revisar», o varias de una vez con `facturas`. decision: 'pagada' (con fecha si se sabe), 'cancelada' (también si fue nota de crédito) o 'sigue_abierta'. */
export function cierraRevision(datos, { factura, facturas = null, decision, fecha = null }) {
  if (facturas) { let r = { ok: false, falta: 'facturas', texto: 'Escoge las facturas.' }; for (const x of facturas) { r = cierraRevision(datos, { factura: x, decision, fecha }); if (!r.ok) return r; datos = r.datos; } return r; }
  const f = datos.facturas.find((x) => x.id === factura);
  if (!f || f.estado !== 'por_revisar') return { ok: false, texto: 'Esa factura no está por revisar.' };
  const cuando_ = aDia(fecha) !== null ? fecha : f.falto_en, cambia = (x) => datos.facturas.map((y) => (y.id === factura ? { ...y, ...x } : y));
  if (decision === 'pagada') {
    const abono = { id: `archivo-${f.id}-${f.falto_en}-${datos.abonos.length + 1}`, contado: f.falto_el, factura, fecha: cuando_, ...(aDia(fecha) === null && f.visto_en ? { desde: f.visto_en } : {}), monto: f.saldo, origen: 'archivo' };
    return { ok: true, datos: { ...datos, facturas: cambia({ estado: 'pagada', saldo: 0, pagada: cuando_ }), abonos: [...datos.abonos, abono] } };
  }
  if (decision === 'cancelada') return { ok: true, datos: { ...datos, facturas: cambia({ estado: 'cancelada', saldo: 0 }) } };
  if (decision === 'sigue_abierta') return { ok: true, datos: { ...datos, facturas: cambia({ estado: 'abierta', fuera_de_archivo: 'abierta', corte: f.falto_en }) } };
  return { ok: false, texto: 'Escoge si se pagó, se canceló o sigue abierta.' };
}
