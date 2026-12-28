// Pantalla «Clientes»: la cartera completa, con búsqueda y filtros. En la computadora, la ficha va al lado.
import { cuandoCorto, pantallaClientes, pesos } from '../../motor/logica.js';
import { enCuenta, g, v } from './comunes.js';
import { laFicha } from './ficha.js';

const FILTROS = [['vencido', 'Vencidos'], ['todos', 'Todos'], ['promesa', 'Con promesa'], ['aclaracion', 'En aclaración'], ['limite', 'Sobre su límite'], ['por_vencer', 'Al corriente'], ['sin_saldo', 'Sin deuda']];
const grupos = (x) => [x.vencido > 0 && 'vencido', x.saldo > 0 && !x.vencido && 'por_vencer', x.promesa_para && 'promesa', x.en_aclaracion && 'aclaracion', x.sobre_limite > 0 && 'limite', !x.saldo && 'sin_saldo'].filter(Boolean).join(' ');
function comoVa(x, hoy) {
  if (!x.saldo) return { texto: 'No debe nada', tono: 'gris', icono: 'si' };
  if (x.con_abogado) return { texto: 'Lo lleva el abogado', tono: 'gris', icono: 'pausa' };
  if (x.en_aclaracion) return { texto: 'En aclaración', tono: 'cuidado', icono: 'pausa' };
  if (x.promesa_para) return { texto: `Prometió ${pesos(x.promesa_monto)} para ${cuandoCorto(x.promesa_para, hoy)}`, tono: 'azul' };
  if (x.no_cumplio) return { texto: 'No cumplió su promesa', tono: 'mal' };
  if (!x.vencido) return { texto: 'Al corriente', tono: 'bien' };
  return { texto: `${x.dias_vencido} ${x.dias_vencido === 1 ? 'día' : 'días'} de vencido`, tono: x.se_salio ? 'mal' : 'gris', icono: 'reloj' };
}

/** Lo que sigue en importancia: que se pasó de su límite, cuánto debe en total y cómo acostumbra pagar. */
function contexto(x, compu) {
  if (x.sobre_limite) return `Se pasó ${pesos(x.sobre_limite)} de su límite`;
  const tarde = x.paga_a - x.plazo, enRitmo = x.vencido && !x.con_abogado && !x.en_aclaracion && !x.promesa_para && !x.no_cumplio;
  if (!compu && !enRitmo && x.vencido && x.vencido < x.saldo) return `Debe ${pesos(x.saldo)} en total`;
  if (x.costumbre !== 'propia') return x.pagadas ? 'Pocas facturas pagadas' : 'Sin historial de pagos';
  return tarde > 0 ? `Suele pagar ${tarde} ${tarde === 1 ? 'día' : 'días'} tarde` : 'Suele pagar a tiempo';
}

export function pantallaDeClientes(e, c) {
  const p = pantallaClientes(e.v), m = c.mem, filtro = m.filtro ?? c.ruta.consulta?.filtro ?? (p.cuantos.vencido ? 'vencido' : 'todos'), abre = (id) => { if (!c.compu) return c.ve('cliente', id, { de: 'clientes' }); m.cliente = id; c.pinta(); };
  const en = (id) => p.lista.filter((x) => id === 'todos' || grupos(x).split(' ').includes(id)), elegido = m.cliente ?? en(filtro)[0]?.cliente;
  // La búsqueda y la lista completa se quedan como estaban al escoger a un cliente o al regresar de su ficha.
  const recuerda = (lista) => {
    const busca = lista.querySelector('input[type=search]'), mas = lista.querySelector('.v-ver-mas button');
    busca?.addEventListener('input', () => { m.busca = busca.value; }); mas?.addEventListener('click', () => { m.completa = true; });
    if (m.busca && busca) { busca.value = m.busca; busca.dispatchEvent(new Event('input')); }
    if (m.completa) mas?.click();
    return lista;
  };
  return [
    v.frase({ titulo: p.frase, cuenta: p.concentrado && { titulo: 'Los diez clientes con más saldo vencido', renglones: enCuenta(p.concentrado), total: { nombre: 'Suma de los diez', valor: p.concentrado.valor }, despues: [{ nombre: p.los_demas.clientes === 1 ? 'El otro cliente' : `Los otros ${p.los_demas.clientes} clientes`, valor: p.los_demas.valor }, { nombre: 'Todo lo vencido', valor: p.vencido }, { nombre: 'Porcentaje que concentran', valor: `${Math.round((p.concentrado.valor / p.vencido) * 100)}%` }], nota: 'Solo incluye facturas que ya vencieron.' } }),
    v.rejilla('lista-ficha',
      recuerda(v.lista({
        titulo: 'Tus clientes', clase: 'cob-directorio', buscar: 'Cliente, vendedor o sucursal', limite: c.compu ? 14 : 10, filtro, alFiltrar: (id) => { m.filtro = id; if (c.compu && !en(id).some((x) => x.cliente === elegido)) { m.cliente = en(id)[0]?.cliente; c.pinta(); } },
        filtros: FILTROS.filter(([id]) => id === 'todos' || p.cuantos[id]).map(([id, nombre]) => ({ id, nombre })), columnas: { nombre: 'Cliente', monto: 'Vencido' }, vacio: { icono: 'clientes', titulo: 'Ningún cliente coincide', texto: 'Quita el filtro para ver a todos.' },
        filas: p.lista.map((x) => ({
          id: x.cliente, nombre: x.nombre, monto: pesos(x.vencido || x.saldo), montoNota: !c.compu ? null : x.vencido > 0 && x.vencido < x.saldo ? `vencidos, de ${pesos(x.saldo)}` : x.vencido ? 'todo vencido' : x.saldo ? 'nada vencido' : null, grupos: grupos(x), motivo: comoVa(x, c.hoy), contexto: contexto(x, c.compu),
          busca: `${x.nombre} ${x.sucursal ?? ''} ${x.vendedor ?? ''}`, elegido: c.compu && x.cliente === elegido, alTocar: () => abre(x.cliente), punta: true,
        })),
      })),
      elegido != null && v.soloCompu(laFicha(elegido, e, c, 'lado'))),
  ];
}
