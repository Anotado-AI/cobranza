// La dirección de cada pantalla: #/cobranza/hoy · #/cobranza/cliente/<id> · #/cobranza/hoy?filtro=vencidos.

export const APPS = Object.freeze(['cobranza']);

const descifra = (t) => { try { return decodeURIComponent(t); } catch { return t; } };

// Una dirección que no existe, por una liga vieja o mal copiada, se dice en `desconocida`
export function leeRuta(hash = '') {
  const [camino, consulta = ''] = String(hash).replace(/^#/, '').split('?');
  const [app, pantalla, id] = camino.split('/').filter(Boolean).map(descifra);
  const ruta = { app: null, pantalla: null, id: null, consulta: Object.fromEntries(new URLSearchParams(consulta)) };
  if (!app) return ruta;
  return APPS.includes(app) ? { ...ruta, app, pantalla: pantalla ?? null, id: id ?? null } : { ...ruta, desconocida: app };
}

export function armaRuta({ app, pantalla, id, consulta } = {}) {
  if (!app) return '#/';
  if (id != null && !pantalla) throw new Error('Rutas: para llevar un id hace falta la pantalla');
  const partes = [app, pantalla, id].filter((x) => x != null).map((x) => encodeURIComponent(String(x)));
  const q = new URLSearchParams(Object.entries(consulta ?? {}).filter(([, v]) => v != null)).toString();
  return `#/${partes.join('/')}${q ? `?${q}` : ''}`;
}

// Escucha el «#» de la página y llama a `alCambiar(ruta)` al empezar y en cada cambio.
// `ve` cambia de ruta y deja la anterior en el historial; con { reemplaza: true } no la deja.
export function creaRutas(alCambiar, ventana = globalThis.window) {
  const avisa = () => alCambiar(leeRuta(ventana.location.hash));
  ventana.addEventListener('hashchange', avisa);
  avisa();
  return {
    get actual() { return leeRuta(ventana.location.hash); },
    ve(ruta, { reemplaza = false } = {}) {
      const hash = armaRuta(ruta);
      if (hash === (ventana.location.hash || '#/')) return;
      if (reemplaza) { ventana.history.replaceState(null, '', hash); avisa(); } else ventana.location.hash = hash;
    },
    atras: () => ventana.history.back(),
    cierra: () => ventana.removeEventListener('hashchange', avisa),
  };
}
