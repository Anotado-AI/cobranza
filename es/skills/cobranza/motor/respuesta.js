// «Pega lo que te contestó»: lee el monto y la fecha de un mensaje del cliente. Son reglas fijas, sin IA.
// Solo propone: lo que no se entiende se deja en blanco, y la persona confirma antes de anotar.

import { aDia, aFecha, diaDeLaSemana, lunesDe } from './textos.js';

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const limpio = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const NUMERO = '(\\d{1,3}(?:[ ,]\\d{3})+|\\d+)(\\.\\d{1,2})?';

const CORTOS = 'ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic', DIAS_CORTOS = 'lun|mie|jue|vie|sab';

/** Los montos del texto, en pesos y en el orden en que vienen: «$242,000», «242 mil», «1.5 millones», «pesos 5,000», «50%». */
function montos(t, debe) {
  const l = [], re = new RegExp(`(\\$ ?)?${NUMERO}( ?(?:mil(?:es)?|k|mdp|millon(?:es)?)\\b)?( ?(?:pesos|mxn)\\b)?`, 'g');
  for (const m of t.matchAll(re)) {
    const veces = !m[4] ? 1 : /mill|mdp/.test(m[4]) ? 1e6 : 1e3, x = Number(m[2].replace(/[ ,]/g, '') + (m[3] ?? '')) * veces;
    if (m[1] || m[4] || m[5] || /,\d{3}/.test(m[2])) l.push({ monto: Math.round(x * 100) / 100, en: m.index, hasta: m.index + m[0].length });
  }
  for (const m of t.matchAll(/\b(\d{1,3}) ?%/g)) if (+m[1] > 0 && +m[1] <= 100) l.push({ monto: Math.round(debe * m[1]) / 100, en: m.index, hasta: m.index + m[0].length });
  return l.sort((x, y) => x.en - y.en);
}

/** Las fechas del texto: hoy, mañana, el viernes, «el viernes de la próxima semana», «el 22», «22 de septiembre», fin de mes y quincena. */
function fechas(t, H) {
  const l = [], pon = (m, D) => { if (D !== null && !l.some((x) => m.index < x.hasta && m.index + m[0].length > x.en)) l.push({ D, en: m.index, hasta: m.index + m[0].length }); };
  const [a, mes] = aFecha(H).split('-').map(Number), iso = (y, m, d) => aDia(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`), finDe = (y, m) => aDia(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`) - 1;
  const sigue = (d, m = null) => { if (m) return iso(a, m, d) !== null && iso(a, m, d) < H - 60 ? iso(a + 1, m, d) : iso(a, m, d); const este = iso(a, mes, d); return este !== null && este >= H ? este : mes === 12 ? iso(a + 1, 1, d) : iso(a, mes + 1, d); };
  // «El 8 de septiembre» que ya pasó se queda en el pasado: habla de un pago o de una entrega que ya fue.
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?: de)? (${MESES.join('|')}|${CORTOS})\\b`, 'g'))) pon(m, sigue(+m[1], [...MESES].findIndex((x) => x.startsWith(m[2].slice(0, 3))) + 1));
  for (const m of t.matchAll(/\b(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?\b/g)) if (+m[2] <= 12) pon(m, sigue(+m[1], +m[2]));
  // «el viernes 22» manda el número; «el viernes de la próxima semana», «el próximo viernes» y «el otro viernes» son de la semana que entra.
  for (const m of t.matchAll(new RegExp(`\\b(proximo |prox |otro |siguiente |sig )?(${DIAS.join('|')}|${DIAS_CORTOS})(?: (\\d{1,2})\\b(?! ?(?:mil|k|pesos|%))| (?:de la )?(?:proxima semana|otra semana|semana que (?:entra|viene))| que (?:entra|viene)| proximo| siguiente)?`, 'g'))) {
    const n = DIAS.findIndex((x) => x.startsWith(m[2].slice(0, 3))), otra = m[1] || /semana|que|proximo|siguiente/.test(m[0].slice((m[1] ?? '').length + m[2].length));
    if (m[3]) { const D = sigue(+m[3]); pon(m, D !== null && diaDeLaSemana(D) === n ? D : null); continue; }
    let D = lunesDe(H) + n; if (D <= H || otra) D += 7; while (otra && l.some((x) => x.D === D)) D += 7; pon(m, D);
  }
  // «En ocho días» es una semana y «en quince días» son dos, como se dice en México.
  for (const m of t.matchAll(/\b(?:en|dentro de|a los) (ocho|quince|\d{1,2}|dos|tres|cuatro|cinco|diez|una) (dias|semanas?)\b/g)) {
    const n = { ocho: 7, 8: 7, quince: 14, 15: 14, dos: 2, tres: 3, cuatro: 4, cinco: 5, diez: 10, una: 1 }[m[1]] ?? +m[1]; pon(m, H + (m[2] === 'dias' ? n : 7 * (+m[1] || n)));
  }
  for (const m of t.matchAll(/\bpasado manana\b/g)) pon(m, H + 2);
  for (const m of t.matchAll(/(?<!(?:en|por|de) la )\bmanana\b/g)) pon(m, H + 1);
  for (const m of t.matchAll(/\b(?:hoy|ahorita|ahora mismo)\b/g)) pon(m, H);
  for (const m of t.matchAll(/\b(?:fin de mes|ultimo de mes)\b/g)) pon(m, finDe(a, mes));
  for (const m of t.matchAll(/\bquincena\b/g)) pon(m, +aFecha(H).slice(8) <= 15 ? iso(a, mes, 15) : finDe(a, mes));
  for (const m of t.matchAll(/\b(?:el|dia|para el|al) (\d{1,2})\b(?! ?(?:%|mil|k|pesos|dias|de [a-z]))(?![.,]\d)/g)) pon(m, sigue(+m[1]));
  return l.sort((x, y) => x.en - y.en);
}

// ---------- qué dice cada frase
const PAGA = /\b(?:pag(?:o|os|a|amos|are|aremos|ar|arte|arle|an)|deposit(?:o|a|amos|ar|are|aremos|arte|arle|an)|transf(?:iero|iere|iera|erimos|erir|erire|erencia)|liquid(?:o|a|amos|ar|are|ado)|abon(?:o|a|amos|ar|arte|arle|are)|(?:te|le|se|les)(?: l[oa])? (?:paso|pasamos|mando|mandamos|cae|caen|doy|damos|cubro|cubrimos)|sale|queda|entra|cae|programad[oa]|dar(?:te|le)|dame chance|me (?:das|da|esperas?)|le toca|sin falta)\b/;
const BUSCA = /\b(?:busca(?:me|nos)|busque(?:me|nos)|marca(?:me|nos)|marque(?:me|nos)|llama(?:me|nos)|llame(?:me|nos)|(?:te|le) (?:marco|llamo|busco|aviso|digo|confirmo(?! que))|lo (?:vemos|platicamos|revisamos)|nos vemos|hablamos|platicamos|regreso|vacaciones|a ver si)\b/, CUANDO = /\b(?:aviso|digo|confirmo|marco|llamo)\b.*\b(?:cuando|cuanto|si)\b/;
const NIEGA = /\b(?:no|ni|tampoco|imposible|nunca)\b/, MULETILLA = /\bno (?:se |te )(?:preocup\w*|apur\w*)|\bno hay (?:problema|bronca|falla)|\bno mas\b|\bsi no\b|\bno ?\?/g;
const RECLAMA = /(?<!\bsin )\bfalt(?:o|aron|a|an)\b|\bllego mal\b|\bllegaron?\b.*\bmal\b|\b(?:trae|viene|vino|vienen) mal\b|\bdanad|\brot[oa]s?\b|\bequivocad|\bno (?:me |nos )?(?:ha |han )?(?:lleg|coincide|cuadra)|\bel precio\b|\bnota de credito\b|\breclam|\baclar|\borden de compra\b/, HASTA_QUE = /\bhasta que (?:me|nos|lo|la|se)\b/;
const YA_1 = /(?<!\b(?:que|cuando|para) (?:te |le |se |lo |les )?)\b(?:pague|deposite|transferi|abone|liquide|hice el|hicimos el|se hizo|se realizo|quedo (?:el )?(?:pago|pagad\w|deposit\w+)|quedo hecho)\b/, YA_2 = /\b(?:pagamos|pago|pagad[oa]s?|depositamos|deposito|depositad[oa]|transferimos|transferid[oa]|liquidamos|liquidad[oa]|abonamos|quedo|salio|en transferencia)\b/, AYER = /\b(?:ya|ayer|antier|anoche|hoy|la semana pasada|el mes pasado)\b/, COMPROBANTE = /\b(?:adjunto|mando|envio|anexo|paso)\b.*\b(?:comprobante|spei|recibo)\b/;
const CENTENAS = { cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 }, DECENAS = { diez: 10, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
/** «Doscientos mil» y «ciento cincuenta mil», con número. */
const enCifras = (t) => t.replace(new RegExp(`\\b(?:(${Object.keys(CENTENAS).join('|')})(?: (${Object.keys(DECENAS).join('|')}))?|(${Object.keys(DECENAS).join('|')})) mil\\b`, 'g'), (_, a, b, c) => `${(CENTENAS[a] ?? 0) + (DECENAS[b ?? c] ?? 0)} mil`).replace(/\bun millon\b/g, '1 millon');
const RESTO = /\b(?:el resto|lo demas|la otra mitad|lo que (?:falta|queda))\b/, TODO = /\b(?:todo|completo|el total|la totalidad|liquido|liquidad[oa])\b/, CONDICION = /\bsi (?:me|nos) (?:surt|mand|entreg|envi|da|dan|resuelv|arregl|factur)/;

/** Parte el mensaje en frases y dice de qué habla cada una: un pago que viene, uno que ya se hizo, algo que no se puede, un reclamo o «luego te aviso». */
function frases(t, f, H) {
  const l = [], corta = /[.;!?]|,(?!\d{3})|\b(?:pero|mejor|y)\b/g; let en = 0;
  let tras = ''; const pon = (hasta) => { if (hasta > en) l.push({ en, hasta, tras }); };
  for (const m of t.matchAll(corta)) { if (/\d/.test(t[m.index - 1] ?? '') && m[0] === '.' && /\d/.test(t[m.index + 1] ?? '')) continue; if (f.some((x) => m.index >= x.en && m.index < x.hasta)) continue; pon(m.index); en = m.index + m[0].length; tras = m[0]; }
  pon(t.length);
  for (const x of l) {
    const s = t.slice(x.en, x.hasta), suyas = f.filter((y) => y.en >= x.en && y.en < x.hasta), luego = suyas.some((y) => y.D > H);
    x.de = HASTA_QUE.test(s) || RECLAMA.test(s) ? 'reclama' : NIEGA.test(s) ? 'niega' : YA_1.test(s) || (!luego && ((AYER.test(s) && YA_2.test(s)) || COMPROBANTE.test(s) || (YA_2.test(s) && suyas.some((y) => y.D < H)))) ? 'ya_pago' : BUSCA.test(s) && (CUANDO.test(s) || !PAGA.test(s)) ? 'busca' : PAGA.test(s) || (x.tras === 'mejor' && suyas.length) ? 'paga' : null;   // «el viernes no puedo, mejor el lunes» propone otra fecha
  }
  return l;
}

/**
 * Lee la respuesta de un cliente. `debe` son los pesos que se le cobran y `promesa`, si tiene una por confirmar, el día para el que prometió.
 * Devuelve {tipo: 'prometio' | 'confirmo' | 'dice_que_pago' | 'pidio_aclaracion' | 'buscar' | null, pagos: [{monto, para}], falta, aviso}: `falta` dice qué dato no venía y `aviso`, qué más dice el mensaje que no se anota solo.
 * En 'buscar', `volver` es el día en que hay que buscarlo. Un «no puedo el viernes», un pago ya hecho o un reclamo nunca se proponen como promesa.
 */
export function leeRespuesta(texto, { hoy, debe, promesa = null }) {
  const t = enCifras(limpio(String(texto ?? '').replace(/\s*\n+\s*/g, '. '))).replace(MULETILLA, (x) => '~'.repeat(x.length)).replace(/\bentre el (\d{1,2}) y el (?=\d)/g, (x) => `${'~'.repeat(x.length - 3)}el `), H = aDia(hoy), nada = (falta) => ({ tipo: null, pagos: [], falta });
  if (!t) return nada('texto');
  const f = fechas(t, H), dentro = (x) => f.some((y) => x.en < y.hasta && x.hasta > y.en), m = montos(t, debe).filter((x) => !dentro(x) && x.monto >= 100 && x.monto <= debe * 1.5);
  const l = frases(t, f, H), en = (x) => l.find((y) => x.en >= y.en && x.en < y.hasta) ?? {}, dice = (y) => t.slice(y.en, y.hasta), de = (...cuales) => l.filter((y) => cuales.includes(y.de));
  const suelto = (y) => /\b\d{2,4}\b(?! ?(?:de|dias?|cajas?|tarimas?|piezas?)\b)/.test(dice(y).replace(/\bfactura \d+/g, '').replace(/\d+/g, (n, i) => (dentro({ en: y.en + i, hasta: y.en + i + n.length }) ? '' : n)));
  const conMonto = (y) => m.some((x) => en(x) === y) || RESTO.test(dice(y)) || TODO.test(dice(y)) || /\bla mitad\b/.test(dice(y)) || (f.some((x) => en(x) === y) && suelto(y));
  for (const y of l) if (!y.de && conMonto(y)) y.de = 'monto';
  const paga = de('paga', 'monto'), firme = de('paga').some((y) => f.some((x) => en(x) === y) || conMonto(y)), ya = de('ya_pago'), reclama = de('reclama');

  if (reclama.length && (HASTA_QUE.test(t) || !firme) && !ya.length) return { tipo: 'pidio_aclaracion', pagos: [], falta: null, motivo: String(texto).trim().slice(0, 120) };
  // Lo que viene: los montos y las fechas de las frases que hablan de pagar. Una fecha suelta cuenta si el mensaje habla de pagar o si es toda la respuesta.
  const viene = () => {
    const suyos = m.filter((x) => paga.includes(en(x))), sueltas = f.filter((x) => en(x).de === null || en(x).de === undefined), fs = f.filter((x) => paga.includes(en(x))), fechas_ = [...fs, ...(paga.length && fs.length < Math.max(1, suyos.length) ? sueltas : [])].sort((a, b) => a.en - b.en).filter((x) => x.D >= H);
    const donde = (re) => paga.map((y) => { const i = dice(y).search(re); return i < 0 ? null : y.en + i; }).find((i) => i !== null) ?? -1, red = (x) => Math.round(x * 100) / 100;
    const mitad = donde(/(?<!\botra )\bmitad\b/), resto = donde(RESTO), todo = donde(TODO), yaC = ya.length ? m.find((x) => ya.includes(en(x)))?.monto ?? 0 : 0, pagos = suyos.map((x) => ({ monto: x.monto, en: x.en }));
    if (pagos.length) for (const y of paga) if (suelto(y) && f.some((x) => en(x) === y) && !m.some((x) => en(x) === y) && !RESTO.test(dice(y))) pagos.push({ monto: null, en: y.en });   // «los otros 170 el 22»: no se sabe si son miles
    if (mitad >= 0 && !pagos.length) pagos.push({ monto: red(debe / 2), en: mitad });
    if (resto >= 0 && (yaC || pagos.length === 1) && (yaC || pagos[0].monto || debe) < debe) pagos.push({ monto: red(debe - (yaC || pagos[0].monto)), en: resto });
    if (!pagos.length && todo >= 0) pagos.push({ monto: debe, en: todo });
    pagos.sort((a, b) => a.en - b.en);
    const l2 = (pagos.length ? pagos : fechas_.slice(0, 2).map(() => ({ monto: null }))).slice(0, 2);
    return l2.map((p, i) => ({ monto: p.monto, para: fechas_[i] ? aFecha(fechas_[i].D) : null }));
  };
  if (ya.length) {
    const p = paga.length ? viene().find((x) => x.para) : null;
    return { tipo: 'dice_que_pago', pagos: [{ monto: (m.find((x) => ya.includes(en(x))) ?? (paga.length ? null : m[0]))?.monto ?? null, para: null }], falta: null, ...(p ? { despues: p } : {}) };
  }
  // «Sí, sigue en pie»: solo confirma si hay una promesa y no cambia ni el monto ni la fecha.
  const si = !de('niega').length && !/\b(?:aunque|cambi|muev)|\b(?:pero|mejor)\b/.test(t) && /^(?:si|claro|ok|va|confirmad[oa]|confirmo|asi es|correcto|de acuerdo|por supuesto|sale)\b(?! (?:me|nos|no|se|hay|puedo)\b)|\bsigue en pie\b|\bya esta programad[oa]\b/.test(t);
  if (si && !m.length && !de('busca').length && !paga.some((y) => RESTO.test(dice(y)) || /\bmitad\b/.test(dice(y))) && (!f.length || (promesa && f.every((x) => x.D === aDia(promesa))))) return promesa ? { tipo: 'confirmo', pagos: [], falta: null } : nada('fecha');
  const breve = t.replace(/[^a-z0-9 ]/g, ' ').trim().split(/ +/).length <= 5, libres = f.filter((x) => !['niega', 'reclama'].includes(en(x).de) && x.D >= H);
  if (!paga.length && libres.length && !(breve && libres.some((x) => en(x).de !== 'busca'))) return { tipo: 'buscar', pagos: [], falta: null, volver: aFecha(libres[0].D) };
  const pagos = paga.length ? viene() : libres.slice(0, 1).map((x) => ({ monto: null, para: aFecha(x.D) }));
  if (!pagos.length) { const luego = libres.find((x) => en(x).de === 'busca'); return luego ? { tipo: 'buscar', pagos: [], falta: null, volver: aFecha(luego.D) } : nada(de('niega').length && (f.length || m.length) ? 'niega' : 'todo'); }
  const aviso = CONDICION.test(t) ? 'Puso una condición para pagar. Revísala antes de anotar.' : reclama.length ? 'También reclama algo. Anótalo después como aclaración.' : null;
  return { tipo: 'prometio', pagos, falta: pagos.some((p) => p.monto === null) ? 'monto' : pagos.some((p) => !p.para) ? 'para' : null, ...(aviso ? { aviso } : {}) };
}
