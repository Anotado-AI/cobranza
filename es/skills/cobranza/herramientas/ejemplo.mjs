// La empresa inventada, ya con una semana de trabajo: carga los archivos de ejemplo/, anota lo que dice ejemplo/semana.json y carga los saldos del lunes que sigue.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { captura } from '../motor/bitacora.js';
import { ajusta, cargaArchivo } from '../motor/carga_datos.js';
import { abreTabla } from '../motor/tabla.js';
import { PAQUETE, abreCarpeta } from './guarda.mjs';

const E = join(PAQUETE, 'ejemplo'), lee = () => JSON.parse(readFileSync(join(E, 'semana.json'), 'utf8'));
export const hoyDelEjemplo = () => lee().hoy;
/** Arma la empresa inventada en esa carpeta, que debe estar vacía. Devuelve la carpeta, como abreCarpeta(). */
export async function armaEjemplo(casa) {
  const { empresa, pasos } = lee(), c = abreCarpeta(casa); c.empieza(empresa);
  for (const { hoy, ...p } of pasos) {
    if (p.carga) { const contenido = await abreTabla(readFileSync(join(E, p.archivo))); c.cambia((d) => cargaArchivo(d, { tipo: p.carga, contenido, hoy, corte: p.corte ?? null })); }
    else if (p.ajusta) c.cambia((d) => ajusta(d, p.ajusta)); else { const { cliente, ...lo } = p; c.cambia((d) => captura(d, hoy, { ...lo, cliente: d.clientes.find((y) => y.nombre === cliente).id })); }
  }
  return c;
}
