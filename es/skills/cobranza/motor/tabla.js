// Abre un archivo como sale de un sistema y lo deja en renglones y celdas de texto: CSV, Excel (.xlsx), texto separado por tabuladores, reportes de texto acomodados con espacios y las tablas web que algunos sistemas guardan como «.xls».
// No usa la red ni guarda nada. Sirve igual en Node y en el navegador:
//
//   const t = await abreTabla(bytes);        // readFileSync(…) en Node, new Uint8Array(await archivo.arrayBuffer()) en la página
//   if (t.ok) leeArchivo('saldos', t, { hoy });      // de carga.js. t es { ok, hojas: [{ nombre, filas }] }
//
// Si no se puede leer, contesta { ok: false, texto } con lo que hay que pedir.

/** Texto de un archivo, aunque venga con los acentos de Excel para Windows o en Unicode. */
export function aTexto(contenido) {
  if (typeof contenido === 'string') return contenido.replace(/^\uFEFF/, '');
  if (contenido[0] === 0xff && contenido[1] === 0xfe) return new TextDecoder('utf-16le').decode(contenido).replace(/^\uFEFF/, '');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(contenido).replace(/^\uFEFF/, ''); } catch { return new TextDecoder('windows-1252').decode(contenido); }
}

/** Parte un CSV en renglones y celdas. Reconoce coma, punto y coma, tabulador y barra, y respeta las comillas. */
export function parteCSV(contenido) {
  const t = aTexto(contenido).replace(/\r\n?/g, '\n'), filas = []; let fila = [], celda = '', dentro = false;
  // El separador es el que se repite igual en más renglones; así un título largo con comas no engaña.
  const lineas = t.split('\n').filter((x) => x.trim()).slice(0, 200), veces = (s) => { const c = new Map(); for (const l of lineas) { let n = 0, d = false; for (const x of l) { if (x === '"') d = !d; else if (x === s && !d) n += 1; } if (n) c.set(n, (c.get(n) ?? 0) + 1); } const [n = 0, r = 0] = [...c].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? []; return r * 1000 + n; };
  const sep = ['\t', ';', '|', ','].map((s) => [s, veces(s)]).sort((a, b) => b[1] - a[1])[0][0];
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i];
    if (dentro) { if (c === '"' && t[i + 1] === '"') { celda += '"'; i += 1; } else if (c === '"') dentro = false; else celda += c; }
    else if (c === '"' && celda.trim() === '') { dentro = true; celda = ''; } else if (c === sep) { fila.push(celda.trim()); celda = ''; }
    else if (c === '\n') { fila.push(celda.trim()); filas.push(fila); fila = []; celda = ''; } else celda += c;
  }
  if (celda !== '' || fila.length) { fila.push(celda.trim()); filas.push(fila); }
  return filas;
}

// ---------------------------------------------------------------- reportes de texto, acomodados con espacios

const ES_FECHA = /\b\d{1,4}[-/.](\d{1,2}|[A-Za-zÁÉÍÓÚáéíóú]{3,10})[-/.]\d{2,4}\b/, ES_MONTO = /\d\.\d{2}(?!\d)/, RAYA = /^[\s\-=_+*|.]*$/;
const palabras = (l) => [...l.matchAll(/\S+/g)].map((m) => ({ a: m.index, b: m.index + m[0].length, t: m[0] })), trozos = (l) => [...l.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ a: m.index, b: m.index + m[0].length, t: m[0] }));
/**
 * Un reporte para imprimir: cada dato empieza siempre en el mismo lugar y no hay comas ni tabuladores que lo separen. Las columnas salen de los huecos que se repiten en los renglones de detalle.
 * Nulo si el archivo no viene así.
 */
export function deColumnasFijas(contenido) {
  const lineas = aTexto(contenido).replace(/\r\n?/g, '\n').split(/\n|\f/).map((l) => l.replace(/\t/g, '    ').replace(/\s+$/, '')), sinMiles = (l) => l.replace(/(\d),(?=\d{3})/g, '$1'), util = lineas.filter((l) => !RAYA.test(l));
  const esDetalle = (l) => !RAYA.test(l) && !/^\W*(sub ?|gran )?total/i.test(l) && trozos(l).length >= 3 && ES_FECHA.test(l) && ES_MONTO.test(l); let detalle = util.filter(esDetalle), es = esDetalle;
  if (detalle.length < 3) { es = (l) => !RAYA.test(l) && !/^\W*(sub ?|gran )?total/i.test(l) && trozos(l).length >= 4 && /\d/.test(l); detalle = util.filter(es); } if (detalle.length < 3) return null;
  if (detalle.filter((l) => /[;|]|"/.test(l) || (sinMiles(l).match(/,/g) ?? []).length >= 3).length > detalle.length / 2) return null;                  // sí trae separador
  // Dónde hay letras o números en los renglones de detalle. Un hueco es un lugar vacío en casi todos.
  const largo = Math.max(...lineas.map((l) => l.length)), tinta = new Array(largo + 1).fill(0); for (const l of detalle) for (let i = 0; i < l.length; i += 1) if (l[i] !== ' ') tinta[i] += 1;
  const pide = Math.max(1, Math.ceil(detalle.length * 0.02)); let cols = []; for (let i = 0, a = -1; i <= largo; i += 1) { const hay = tinta[i] >= pide; if (hay && a < 0) a = i; if (!hay && a >= 0) { cols.push([a, i]); a = -1; } } if (cols.length < 3) return null;
  // Los encabezados: los renglones de títulos que están justo arriba del primer detalle y los que se repiten igual en cada página
  const primero = lineas.findIndex(es), limpios = lineas.map((l) => l.replace(/-{3,}(?: ?\S)*? ?-{3,}|={3,}[^=]*={3,}|[-=]{3,}/g, (x) => ' '.repeat(x.length)).replace(/\s+$/, '')), sinDatos = (l) => l.trim() && !ES_MONTO.test(l) && !/:/.test(l), titulos = new Set();
  let fuerte = -1; for (let i = primero - 1; i >= 0 && i > primero - 14; i -= 1) if (sinDatos(limpios[i]) && !ES_FECHA.test(limpios[i]) && trozos(limpios[i]).length >= 4) { fuerte = i; break; } if (fuerte < 0) return null;
  titulos.add(lineas[fuerte]); for (const i of [fuerte - 1, fuerte + 1]) if (i >= 0 && i < primero && sinDatos(limpios[i]) && !ES_FECHA.test(limpios[i]) && (i > fuerte || trozos(limpios[i]).length >= 2)) titulos.add(lineas[i]);
  // Una columna que casi siempre viene vacía solo se ve en su encabezado
  const toca = (p, [a, b]) => Math.min(p.b, b) - Math.max(p.a, a), nuevas = trozos(limpios[fuerte]).filter((p) => !cols.some((c) => toca(p, c) > 0)).map((p) => [p.a, p.b]); cols = [...cols, ...nuevas].sort((x, y) => x[0] - y[0]);
  const donde = (p) => { let mejor = 0, va = -Infinity; cols.forEach((c, j) => { const x = toca(p, c); if (x > va) { va = x; mejor = j; } }); return mejor; };
  const filas = lineas.map((l, i) => {
    if (RAYA.test(l)) return ['']; const f = new Array(cols.length).fill(''), junta = (j, t) => { f[j] = f[j] ? `${f[j]} ${t}` : t; };
    if (es(l) || titulos.has(l)) { for (const p of palabras(titulos.has(l) ? limpios[i] : l)) junta(donde(p), p.t); return f; }
    let ultima = -1; for (const p of trozos(l)) { let j = donde(p); if (j <= ultima) j = ultima + 1; while (f.length <= j) f.push(''); f[j] = p.t; ultima = j; } return f;                  // el nombre de un cliente o un total: cada trozo entero
  });
  return filas;
}

const NOMBRES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', deg: '°', ordm: 'º' };
const limpia = (x) => x.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (todo, d, h, n) => (d ? String.fromCodePoint(Number(d)) : h ? String.fromCodePoint(parseInt(h, 16)) : NOMBRES[n] ?? todo));
const atributo = (t, n) => new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(t)?.[1];

/** Una tabla web, renglón por renglón. Muchos sistemas la guardan con terminación .xls. */
const deWeb = (t) => [...t.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/tr>|<\/table>|$)/gi)].map((r) => [...r[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/t[dh]>|$)/gi)]
  .flatMap((c) => [limpia(c[2].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim(), ...Array(Math.max(0, Number(/colspan="?(\d+)/i.exec(c[1])?.[1] ?? 1) - 1)).fill('')]));

// ---------------------------------------------------------------- Excel: un .xlsx es un zip con hojas en XML

async function infla(bytes) {
  const lee = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), trozos = []; let n = 0;
  for (;;) { const { done, value } = await lee.read(); if (done) break; trozos.push(value); n += value.length; }
  const todo = new Uint8Array(n); let en = 0; for (const x of trozos) { todo.set(x, en); en += x.length; } return todo;
}
/** Los archivos que trae el zip, sin abrirlos todavía: nombre → función que da su texto. */
function abreZip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), son = new Map(); let fin = b.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin -= 1; if (fin < 0) throw new Error('zip');
  let p = v.getUint32(fin + 16, true);
  for (let i = v.getUint16(fin + 10, true); i > 0; i -= 1) {
    const metodo = v.getUint16(p + 10, true), largo = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), en = v.getUint32(p + 42, true), nombre = new TextDecoder().decode(b.subarray(p + 46, p + 46 + n));
    son.set(nombre.replace(/^\//, ''), async () => { const a = en + 30 + v.getUint16(en + 26, true) + v.getUint16(en + 28, true), x = b.subarray(a, a + largo); return new TextDecoder().decode(metodo === 8 ? await infla(x) : x).replace(/<(\/?)[a-z]\w*:/gi, '<$1'); });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return son;
}
const DE_FECHA = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 57, 58]);
const esDeFecha = (f) => /[dy]/i.test(f.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')) && !/general/i.test(f);
const columna = (r) => [...r.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Las hojas visibles de un .xlsx. Las fechas salen como AAAA-MM-DD, aunque Excel las guarde como número, y los montos con punto y sin comas. */
async function deExcel(b) {
  const zip = abreZip(b), dame = async (n) => (zip.has(n) ? zip.get(n)() : ''), libro = await dame('xl/workbook.xml'), ligas = new Map([...(await dame('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)>/g)].map((m) => [atributo(m[1], 'Id'), atributo(m[1], 'Target')]));
  const textos = [...(await dame('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => limpia([...(m[1] ?? '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')));
  const estilos = await dame('xl/styles.xml'), propios = new Map([...estilos.matchAll(/<numFmt\b([^>]*)>/g)].map((m) => [Number(atributo(m[1], 'numFmtId')), limpia(atributo(m[1], 'formatCode') ?? '')]));
  const deFecha = [...(/<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(estilos)?.[0] ?? '').matchAll(/<xf\b([^>]*)>/g)].map((m) => { const n = Number(atributo(m[1], 'numFmtId') ?? 0); return propios.has(n) ? esDeFecha(propios.get(n)) : DE_FECHA.has(n); }), base = Date.UTC(1899, 11, 30) + (/date1904="(1|true)"/.test(libro) ? 1462 * 864e5 : 0);
  const hojas = [];
  for (const m of libro.matchAll(/<sheet\b([^>]*)>/g)) {
    if (/hidden/i.test(atributo(m[1], 'state') ?? '')) continue; const a = ligas.get(atributo(m[1], 'r:id') ?? atributo(m[1], 'id')) ?? '', xml = await dame(a.startsWith('/') ? a.slice(1) : `xl/${a}`), filas = [];
    for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const n = Number(atributo(r[1], 'r') ?? filas.length + 1); while (filas.length < n - 1 && filas.length < 2e5) filas.push([]); const fila = [];
      for (const c of (r[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const t = atributo(c[1], 't') ?? 'n', v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1], en = atributo(c[1], 'r') ? columna(atributo(c[1], 'r')) : fila.length; let x = '';
        if (t === 's') x = textos[Number(v)] ?? ''; else if (t === 'inlineStr') x = limpia([...(c[2] ?? '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((y) => y[1]).join('')); else if (t === 'd') x = String(v ?? '').slice(0, 10); else if (t === 'b') x = v === '1' ? 'Sí' : 'No';
        else if (t === 'n' && v !== undefined && Number.isFinite(Number(v))) { const k = Number(v); x = deFecha[Number(atributo(c[1], 's') ?? 0)] && k >= 1 ? new Date(base + Math.floor(k) * 864e5).toISOString().slice(0, 10) : Number.isInteger(k) ? String(k) : k.toFixed(2); } else x = limpia(v ?? '');
        while (fila.length < en) fila.push(''); fila[en] = x.replace(/\s+/g, ' ').trim();
      }
      filas.push(fila);
    }
    hojas.push({ nombre: limpia(atributo(m[1], 'name') ?? ''), filas });
  }
  return hojas;
}

/** Abre un archivo: bytes, o el texto si ya lo tienes. Devuelve { ok, hojas: [{ nombre, filas }] } o { ok: false, texto }. */
export async function abreTabla(contenido) {
  const no = (texto) => ({ ok: false, falta: 'archivo', texto });
  if (typeof contenido !== 'string') {
    const b = contenido instanceof Uint8Array ? contenido : new Uint8Array(contenido), empieza = String.fromCharCode(...b.subarray(0, 4));
    if (empieza.startsWith('PK')) { try { const hojas = await deExcel(b); return hojas.some((h) => h.filas.length) ? { ok: true, hojas } : no('Ese Excel no trae hojas con datos.'); } catch { return no('No se pudo abrir ese Excel. Ábrelo, guárdalo otra vez como .xlsx sin contraseña o como CSV, y vuelve a escogerlo.'); } }
    if (b[0] === 0xd0 && b[1] === 0xcf) return no('Es un Excel de los viejos (.xls) o trae contraseña. Ábrelo, guárdalo como .xlsx y vuelve a escogerlo.');
    if (empieza === '%PDF') return no('Es un PDF. Pide el mismo reporte en Excel o en CSV: de un PDF no se leen bien las columnas.');
    contenido = aTexto(b);
  }
  const t = aTexto(contenido); if (!t.trim()) return no('El archivo está vacío.');
  if (/^\s*</.test(t) && /<t[dr]\b/i.test(t)) return { ok: true, hojas: [{ nombre: '', filas: deWeb(t) }] };
  return { ok: true, hojas: [{ nombre: '', filas: (/\t/.test(t) ? null : deColumnasFijas(t)) ?? parteCSV(t) }] };
}
