// Qué se puede enseñar cuando la persona no ha dado permiso de ver nombres.
// No busca nombres para taparlos: decide qué sí sale. Salen cifras, fechas, folios, estados, las claves de esta app («Cliente 14») y los títulos de columna que ella conoce. Lo demás sale como «texto reservado».
import { sinAcentos } from './comun.js';
import { A_LA_VISTA, compara } from './base.js';
import { normaNombre } from './conciliacion.js';
import { RECLAMOS } from './logica.js';

export const RESERVADO = 'texto reservado';
const MES = '(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sept?(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)\\.?';
const FECHA = new RegExp(`^(?:\\d{1,4}[-/. ]\\d{1,2}[-/. ]\\d{1,4}|\\d{1,2}[-/. ](?:de )?${MES}[-/. ](?:del? )?\\d{2,4})(?:[ T]\\d{1,2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?Z?)?$`, 'i'), CIFRA = /^[($\s-]*(?:\d{1,3}(?:,\d{3}){1,3}|\d{1,9})(?:[.,]\d{1,6})?[)%\s-]*$/;
const MONEDAS = new Set(['MXN', 'USD', 'EUR', 'CAD', 'GBP', 'JPY', 'CHF', 'CNY', 'BRL', 'COP', 'CLP', 'PEN', 'ARS', 'GTQ']);
const llano = (x) => sinAcentos(String(x ?? '')).replace(/[^a-z0-9]+/g, ' ').trim();
/** Una celda que es una cifra o una fecha. Un teléfono no lo es: trae diez dígitos. */
export const esDato = (x) => { const t = String(x ?? '').trim(); return (FECHA.test(t) || CIFRA.test(t)) && !/^\D*(?:\d\D?){10,}$/.test(t.replace(/[ T]\d{1,2}:.*$/, '').replace(/[.,]\d{1,6}\D*$/, '')); };
/** Un folio lleva números y cuatro letras a lo mucho, o es un folio fiscal. «Factura 103» también. */
const esFolio = (x) => { const t = String(x ?? '').trim(); return t.length <= 40 && /\d/.test(t) && !/[^\w\s./#-]/.test(t) && (/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(t) || (t.replace(/^(?:facturas?|fact?|folio|serie|nota|remision|documento|docto?|cfdi)\b/i, '').match(/[a-z]/gi) ?? []).length <= 4); };

/** Cómo se dice cada cosa sin permiso. `datos` son los de la persona: un folio que sea igual a uno de sus nombres o teléfonos tampoco sale. Con permiso se usa A_LA_VISTA, de base.js. */
export function reserva(...datos) {
  const nunca = new Set(), conoce = (l) => { for (const c of l ?? []) for (const x of [c.nombre, c.cliente, c.contacto, c.telefono, c.correo, c.vendedor, c.sucursal]) if (llano(x)) nunca.add(llano(x)); }; for (const d of datos) conoce(d?.clientes);
  return {
    nombres: false, conoce, celda: (x) => (esDato(x) ? String(x).trim() : RESERVADO), folio: (x) => (x == null ? null : esFolio(x) && !nunca.has(llano(x)) ? String(x).trim() : RESERVADO), moneda: (m) => (MONEDAS.has(m) ? m : 'otra moneda'),
    columna: (titulo, j, conocida) => (conocida && /^[\w\sáéíóúüñÁÉÍÓÚÜÑ.,:;#$%()/°º'"-]*$/.test(titulo) ? titulo : `columna ${j + 1}`),
  };
}

// ---------------------------------------------------------------- los datos, con las claves en lugar de los nombres

const CODIGOS = {
  estado: ['abierta', 'pagada', 'por_revisar', 'cancelada'], origen: ['archivo', 'capturado'], clase: ['gestion', 'surtido'], medio: ['Llamada', 'WhatsApp', 'Correo', 'Mensaje', 'Visita', 'llamada', 'whatsapp', 'correo'],
  resultado: ['prometio', 'pago', 'dice_que_pago', 'confirmo', 'no_contesto', 'mensaje', 'pidio_aclaracion', 'resuelta', 'otro', 'detuvo', 'surte'], motivo: RECLAMOS.map((r) => r.texto), app: ['cobranza'], fuera_de_archivo: ['posterior', 'abierta'],
};
const AREAS = new Set(RECLAMOS.map((r) => r.area)), SON_CLAVE = new Set(['id', 'cliente', 'factura', 'facturas']), DIA = /^\d{4}-\d{2}-\d{2}(?![\d-])/, LISTAS = ['clientes', 'facturas', 'abonos', 'promesas', 'gestiones', 'aclaraciones'];
export const alias = (i) => `Cliente ${i + 1}`;
/**
 * Una copia de los datos en la que cada nombre ya es su clave. Con ella se hacen las cuentas y las frases, así que ninguna frase llega a traer un nombre.
 * Recibe varios, como los de antes y los de ahora, para que la misma factura quede con la misma clave en todos. No cambia lo que recibe.
 */
export function conClaves(...todos) {
  const ver = reserva(...todos), ids = new Map([...new Set(todos.flatMap((d) => LISTAS.flatMap((k) => (d?.[k] ?? []).map((x) => String(x.id)))))].sort(compara).map((id, i) => [id, `r${String(i + 1).padStart(8, '0')}`]));      // en su mismo orden: así los empates se resuelven igual
  const grupos = { vendedor: ['Vendedor', new Map()], sucursal: ['Sucursal', new Map()] }, grupo = (k, x) => { const [que, son] = grupos[k], y = normaNombre(x) || x; if (!son.has(y)) son.set(y, `${que} ${son.size + 1}`); return son.get(y); };         // «Torreon» y «Torreón» son la misma
  const texto = (k, x) => (k === 'folio' ? ver.folio(x) : k in grupos ? grupo(k, x) : k === 'moneda' ? ver.moneda(x) : k === 'responsable' ? (AREAS.has(x) ? x : 'la persona encargada') : CODIGOS[k] ? (CODIGOS[k].includes(x) ? x : RESERVADO) : SON_CLAVE.has(k) ? ids.get(x) ?? RESERVADO : /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(x) ? x : DIA.test(x) ? x.slice(0, 10) : ids.get(x) ?? RESERVADO);   // una fecha es una fecha, aunque haya una factura con ese folio
  const copia = (x, k = null) => (typeof x === 'string' ? (x.trim() ? texto(k, x) : '') : Array.isArray(x) ? x.map((y) => copia(y, k)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([c, y]) => [c, copia(y, c)])) : x);
  return todos.map((d) => d && { ...copia({ ...d, clientes: [], empresa: {} }), clientes: (d.clientes ?? []).map((c, i) => ({ ...copia(c), nombre: alias(i) })), empresa: {} });
}
