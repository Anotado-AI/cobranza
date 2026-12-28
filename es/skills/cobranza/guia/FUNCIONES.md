# Las órdenes y las funciones

## Las órdenes

Desde la carpeta de la persona, con `node cobranza/herramientas/ordenes.mjs`:

```
empieza "Mi Empresa" "Quien firma"
revisa saldos entrada/saldos.xlsx                       dice qué entendió, sin guardar
carga saldos entrada/saldos.xlsx --corte 2027-03-08
carga clientes entrada/clientes.csv                     también pagadas
ajusta --por_dia 10
estado                                                  qué hay, qué falta y si cuadra
hoy   promesas   pronostico   resumen                   lo que dice cada pantalla
tesoreria                                               lo que va a entrar, en un texto para la tesorería. Sin nombres de clientes
anota "Muebles Roble" '{"resultado":"prometio","monto":15000,"para":"2027-03-12"}'
abogado 163                                             lo lleva un abogado y deja de salir en la lista. «abogado 163 no» lo regresa
quita 4                                                 quita lo que se anotó con ese número, que lo da «anota»
mensaje "Cliente 14"                                    deja el texto en datos/mensajes/. A quien lo lleva un abogado no le escribe
revision MC-4355 pagada --fecha 2027-03-12              cierra una factura que ya no vino. También «cancelada» o «sigue_abierta». «todas» las cierra juntas
nota MC-4355                                            todo lo que bajó en los saldos fue una nota de crédito y no un pago
deshaz                                                  regresa el último cambio, dice cuál era y guarda una copia
abre --ventana   acceso   ejemplo --ventana
```

A `carga` y a `revisa` se les puede decir `--mapa "saldo=Saldo MN,cliente=Razón social"`, `--cambio "USD=17.50"` y `--hoja 2`, con el número de la hoja o su nombre. Una columna también se puede señalar por su lugar: `--mapa "saldo=columna 5"`. Todas aceptan `--hoy AAAA-MM-DD`, para ver otra fecha.

A un cliente se le puede llamar por su nombre, por una parte de su nombre, por su número en el sistema, como `163`, o por la clave que le pone la app, como «Cliente 14». El número y la clave no son lo mismo.

## Lo que se anota

`anota` lleva `resultado` y, según cuál sea, lo demás. Siempre acepta `medio`, `nota`, `quien` y `fecha`, que es el día en que se habló con el cliente, si no fue hoy.

| `resultado` | Qué más lleva |
|---|---|
| `prometio` | `monto` y `para`, o `pagos: [{ monto, para }, { monto, para }]` |
| `pago` | `monto`. Solo si ya se vio en el banco |
| `dice_que_pago` | `volver`, opcional |
| `pidio_aclaracion` | `motivo` y `responsable`. `RECLAMOS`, en `motor/logica.js`, trae los más comunes y quién los ve |
| `resuelta` | `facturas`, opcional. Cierra la aclaración, y esa factura vuelve a la lista ese mismo día. Si todavía no vence, vuelve cuando venza |
| `confirmo` | Nada. La promesa queda igual y deja de salir en la lista hasta su fecha |
| `no_contesto` | `volver`, opcional |
| `mensaje` | `medio`, y `volver`, opcional |
| `otro` | `nota`, y `volver`, opcional |

Con `facturas` se dice de cuáles se trata, por su folio: `"facturas":["MC-4355"]`. Si una no es de ese cliente, no se anota nada y lo dice. Sin eso, se toman las que se le cobran hoy y luego las más viejas. La aclaración detiene la factura completa: la app no parte una factura en lo que reclama y lo que no.

Con `{ "detenido": true }` en lugar de `resultado` se guarda la decisión de dejar de surtirle. Con `{ "detenido": false }`, la de seguir surtiéndole: la app no lo vuelve a preguntar en 30 días, a menos que falte a otra promesa.

## Qué función alimenta cada pantalla

Las pantallas importan todo de `motor/logica.js` y no suman, restan ni ordenan nada. Cada cifra y cada frase ya viene hecha.

```js
import { prepara, pantallaHoy } from '../motor/logica.js';

const v = prepara(datos, hoy);        // una vez por fecha y por cambio
const p = pantallaHoy(v);             // y se le pasa a todas
```

| Pantalla | Función | Vista |
|---|---|---|
| Hoy | `pantallaHoy(v)` | `app/vistas/hoy.js` |
| Clientes | `pantallaClientes(v, { busca, filtro })` | `app/vistas/clientes.js` |
| Ficha | `fichaCliente(v, id)`, `estadoDeCuenta(v, id)`, `creditoDe(v, id)` | `app/vistas/ficha.js` |
| Promesas | `pantallaPromesas(v)` | `app/vistas/promesas.js` |
| Pronóstico | `pantallaPronostico(v, { se_atrasan, sin })`, `paraTesoreria(v, { se_atrasan, sin })`, `comparaPronostico(antes, v)` | `app/vistas/pronostico.js` |
| Resumen | `resumenDirector(v, { anterior })` | `app/vistas/resumen.js` |
| La llamada y anotar | `quePedir(v, id)`, `leeRespuesta(texto, { hoy, debe, promesa })`, `anota(datos, hoy, { … })` | `app/vistas/gestion.js` |
| El mensaje | `mensaje(v, id, { caso, canal, plantillas })`, `aviso(v, id, cual, plantillas)` | `app/vistas/gestion.js` |
| Qué cambió | `queCambio(antes, v)` | `app/vistas/cambio.js` |
| Mis archivos | `porRevisar(v)`, `bajasSinPago(v)`, `cuadraConArchivo(v)` | `app/archivos.js` |

**Una cifra** es `{ valor, unidad, cuenta: { como, texto, partes: [{ que, valor }] } }`. Con `como: 'suma'`, las partes suman `valor`; con `'division'`, es la primera entre la segunda; con `'promedio'`, cada parte trae sus días y su monto, que es el peso. Eso es lo que se abre al tocarla.

Si no hay qué enseñar, la salida trae `vacio: { titulo, que_hacer }`.

Para escribir, `motor/textos.js` trae `pesos`, `pesosExactos`, `cuando(fecha, hoy)`, que da «ayer» o «el viernes», `fechaCorta` y `fechaLarga`.

Una pantalla recibe `(e, c)`. En `e` vienen `v` y `hoy`, ya calculados. En `c`, lo que necesita para moverse: `c.liga(pantalla, id)` da una dirección, `c.ve(pantalla, id)` va a ella, `c.anota(…)` guarda y `c.pinta()` vuelve a pintar. `app/vistas/promesas.js` es la más corta, y sirve de modelo.

## El servidor

Lo usa la página, y solo contesta a esta computadora. Las rutas y lo que recibe cada una están al principio de `herramientas/sirve.mjs`. Tres cosas que conviene saber:

- Lo que cambia algo lleva la `version` que se leyó. Si otra ventana guardó antes, contesta 409 y no encima nada.
- Si algo falta o no se puede, contesta 422 con `error`, ya escrito para la persona, y `falta`, el campo al que le toca.
- `hoy` es la fecha de la computadora, en hora local. `ejemplo` usa siempre el 16 de marzo de 2027, y al abrir dice en qué carpeta dejó su copia, para que la consultes con `--carpeta`.

## Las pruebas

`(cd cobranza && node --test)`

| Archivo de `pruebas/` | Qué revisa |
|---|---|
| `reglas` | Cada regla con casos a mano |
| `segunda_carga` | El lunes que sigue: lo que se restó, lo que ya no vino, las promesas |
| `carga` | El lector, con archivos como los que sacan los sistemas |
| `respuesta` | «Pega lo que te contestó» |
| `ejemplo` | La empresa inventada, de principio a fin |
| `guarda` | Que no se pierda nada al guardar, y el servidor |
| `nombres` | Que sin permiso las órdenes solo enseñen cifras, fechas, folios, estados y claves |
| `acceso` | El archivo de doble clic y los puertos |
