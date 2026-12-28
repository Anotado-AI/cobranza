// Qué pantallas hay y de dónde sale lo que enseñan. Cada pantalla está en vistas/, y las que solo existen con tus datos, en archivos.js.
// Las pantallas no suman nada: las cifras salen de logica.js, y aquí solo se decide dónde van y cómo se dicen.
import { corto as abreviado } from './piezas/base.js';
import { cartera, fichaCliente, pantallaHoy, prepara, vencido } from '../motor/logica.js';
import { crea, elCliente, g } from './vistas/comunes.js';
import { cambio } from './vistas/cambio.js';
import { pantallaDeClientes } from './vistas/clientes.js';
import { pantallaDePronostico } from './vistas/pronostico.js';
import { pantallaDeCliente } from './vistas/ficha.js';
import { inicio, pantallaDeHoy } from './vistas/hoy.js';
import { pantallaDePromesas } from './vistas/promesas.js';
import { pantallaDeResumen, resumen } from './vistas/resumen.js';

export default {
  clave: 'cobranza',
  calcula({ datos, hoy, semana }) {
    const v = prepara(datos, hoy);
    return { v, hoy: pantallaHoy(v), semanaPasada: () => (semana ? prepara(semana.datos, semana.hoy) : null) };
  },
  pestanas: ({ hoy }, { reloj, dia }) => [
    { id: 'hoy', nombre: 'Hoy', icono: `dia:${reloj.corta(dia).split(' ')[1]}`, aviso: hoy.lista?.length || null },
    { id: 'clientes', nombre: 'Clientes', icono: 'clientes' }, { id: 'promesas', nombre: 'Promesas', icono: 'promesa' }, { id: 'pronostico', nombre: 'Pronóstico', icono: 'caja' }, { id: 'resumen', nombre: 'Resumen', icono: 'resumen' },
  ],
  encabezado(e, c) {
    const fotos = (e.v.datos.fotos ?? []).slice(-8);                                // cómo estaba cada vez que cargaste tus saldos
    const junto = (t) => t.replace(/ /g, '\u00a0');                                                        // en una ventana angosta no se parte en dos renglones
    return [
      { nombre: junto('Te deben'), valor: junto(abreviado(cartera(e.v).valor)) }, { nombre: junto('Ya venció'), valor: junto(abreviado(vencido(e.v).valor)), extra: fotos.length > 2 && crea('span.cob-largo', null, g.chispa(fotos.map((f) => f.vencido), { tono: 'naranja' })) },
    ].filter(Boolean);
  },
  inicio, cambio, resumen,
  pantallas: {
    hoy: pantallaDeHoy, clientes: pantallaDeClientes, promesas: pantallaDePromesas, pronostico: pantallaDePronostico, resumen: pantallaDeResumen,
    caja: { de: 'pronostico', titulo: 'Pronóstico', pinta: pantallaDePronostico }, // Las ligas guardadas antes del cambio.
    // La ficha marca la pestaña de la que se viene, que ya va en la dirección (?de=clientes).
    cliente: { get de() { const x = /[?&]de=(\w+)/.exec(globalThis.location?.hash ?? '')?.[1]; return ['clientes', 'promesas', 'pronostico', 'resumen'].includes(x) ? x : 'hoy'; }, titulo: (e, c) => fichaCliente(e.v, elCliente(e.v, c.ruta.id)).nombre, pinta: pantallaDeCliente },
  },
};
