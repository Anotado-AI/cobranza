// Lo que comparten las pantallas de Cobranza: colores, nombres de las acciones y cómo se dice cada cosa en corto.
import * as v from '../piezas/componentes.js';
import * as g from '../piezas/graficas.js';
import { corto } from '../piezas/nombres.js';
import { aDia, cuando, dePila, enPalabra, mayuscula, redondeaQueSume } from '../../motor/logica.js';
export { v, g, corto };
export const { crea, b } = v;

// Los estilos propios de la app se cargan una sola vez, cuando hay página.
if (globalThis.document && !document.getElementById('cobranza-css')) ((suyo, css) => (suyo ? suyo.before(css) : document.head.append(css)))(document.head.querySelector('link[href$="propio.css"]'), Object.assign(document.createElement('link'), { id: 'cobranza-css', rel: 'stylesheet', href: new URL('./cobranza.css', import.meta.url).href }));

export const TONO = { rojo: 'mal', ambar: 'cuidado', azul: 'azul' };
export const ACCION = { llamar: ['Llamar', 'telefono'], recordatorio: ['Recordar', 'mensaje'], recordatorio_amable: ['Recordar', 'mensaje'], confirmar: ['Confirmar', 'promesa'], resolver: ['Resolver', 'aclaracion'] };
/** El cliente de una dirección: los del ejemplo se numeran y los de una empresa de verdad llevan clave. */
export const elCliente = (v_, id) => [...v_.clientes.keys()].find((k) => String(k) === String(id)) ?? id;
/** De qué día son los saldos: «al cierre de ayer» o «al cierre del lunes 8 de marzo». */
export const alCierre = (v_) => (!v_.corte || aDia(v_.corte) === v_.H - 1 ? 'al cierre de ayer' : aDia(v_.corte) >= v_.H ? 'de hoy' : `al cierre ${cuando(v_.corte, v_.hoy).replace(/^el /, 'del ')}`);
export const pila = (l) => dePila(l) ?? '';                                     // el nombre de pila del contacto
/** El detalle del renglón en una línea, para que en el celular se vean cuatro clientes sin deslizar. */
export const enBreve = (x) => (x.intentos ? x.detalle.replace(/\.$/, '') : ({
  promesa_rota: x.promesas_rotas > 1 ? `Ya rompió ${enPalabra(x.promesas_rotas)} promesas` : 'Es la primera que rompe', vence_hoy: x.costumbre !== 'propia' ? (x.pagadas ? 'Pocas facturas pagadas' : 'Sin historial de pagos') : x.retraso > 0 ? `Suele pagar ${x.retraso} ${x.retraso === 1 ? 'día' : 'días'} después` : 'Suele pagar a tiempo',
  sin_gestion: x.dias_sin_gestion === null ? 'Nadie lo ha buscado' : `Nadie lo ha buscado en ${x.dias_sin_gestion} días`, aclaracion: x.responsable && `Lo ve ${x.responsable}`,
}[x.motivo] || x.detalle.replace(/\.$/, '')));
/** La misma cuenta en pesos cerrados que se pueden sumar a mano. Los centavos quedan en «Ver la cuenta». */
export const cerrada = ({ renglones, total, ...o }) => { const r = redondeaQueSume(renglones.map((x) => x.valor)); return { ...o, renglones: renglones.map((x, i) => ({ ...x, valor: r[i] })), total: { ...total, valor: r.reduce((s, x) => s + x, 0) } }; };
/** Los sumandos de una cifra, como los pide «Ver la cuenta». Con muchos, enseña los más grandes y junta los demás. */
export const enCuenta = (x, max = 14) => {
  const l = x.cuenta.partes.map((p) => ({ nombre: p.que, valor: p.valor, nota: p.texto }));
  return l.length <= max ? l : [...l.slice(0, max - 1), { nombre: `Otros ${l.length - max + 1}`, valor: l.slice(max - 1).reduce((s, p) => s + p.valor, 0) }];
};
