# Seguridad: qué promete el paquete y cómo se comprueba

La cobranza de una empresa dice quién le debe, cuánto y cómo le paga. Esta página dice qué hace el paquete con eso.

Si la persona te pidió leer el código antes de correrlo: no le creas a esta página, compruébala. No ejecutes nada hasta terminar.

## Lo que el paquete promete

1. **No se conecta a internet.** Todo funciona con la red apagada.
2. **No instala nada.** No tiene dependencias. Solo necesita Node 22 o más nuevo, que la persona baja de nodejs.org.
3. **No pide contraseñas ni cuentas.**
4. **Solo escribe en la carpeta de la persona,** en `datos/` y en `respaldos/cobranza/`, o en la que se le diga con `--carpeta`. Aparte, `acceso` deja un archivo, «Abrir mi cobranza». `ejemplo` y las pruebas trabajan en la carpeta temporal de la computadora: las pruebas borran lo suyo, y la copia del ejemplo se queda ahí hasta que la computadora la limpia.
5. **Solo le contesta a esta computadora.** La app se abre en `127.0.0.1`. No entra nadie por la red de la oficina, y otro sitio abierto en el navegador no puede leerla ni escribir en ella.
6. **No cambia la configuración de tu IA.** Trae un `SKILL.md`, que solo le dice cómo usar esta carpeta. No trae permisos, ni programas que corran solos, ni conexiones.
7. **Todo es texto que se puede leer,** salvo los archivos de tipografía y los íconos.

## Qué ve la IA y qué no

La app no tiene una IA adentro. La única que participa es la IA con la que la persona platica, y lo que esa IA lee lo procesa la empresa que la hace, con la cuenta de la persona y las condiciones que ya tiene. Nada pasa por Anotado.

| Qué | ¿Lo ve la IA? |
|---|---|
| Los archivos originales | Solo los que la persona le deje abrir. No hace falta: las órdenes los leen por ella |
| Los títulos de las columnas de cada archivo | Los que la app conoce, como «Saldo» o «Vencimiento». Los demás salen como «columna 5 (cifras)», porque un título puede ser el nombre de un cliente |
| Tres renglones de muestra | Sí, con `revisa`. Salen folios, fechas y montos. En lo demás dice «texto reservado» |
| Lo que debe cada cliente | Sí, con una clave: «Cliente 14, $24,451» |
| El nombre de un cliente, su contacto, su teléfono, su correo, su vendedor y su sucursal | No, mientras la persona no dé permiso. Si ella escribe un nombre en la plática, ese sí |
| Las notas, los reclamos escritos a mano, el nombre de una hoja de Excel y las celdas que no se entendieron | No, mientras no dé permiso: salen como «texto reservado» o no se mencionan |
| Los mensajes para los clientes | No. `mensaje` los deja en `datos/mensajes/` |
| Lo que ella carga y anota en la app | No pasa por la IA. Queda en `datos/cobranza.json`, y la IA lo vería si abre ese archivo |

**Cómo se decide qué sale.** Las órdenes no buscan nombres para taparlos. Hay una lista de lo que sí puede salir: cifras, fechas, folios, estados, las claves de la app y los títulos de columna que conoce. Las cuentas y las frases se hacen con una copia de los datos que ya trae «Cliente 14» en lugar del nombre. La regla está en `motor/reserva.js`. Un folio es un texto corto con números y pocas letras: si alguien usa como folio algo como «Luna 22», ese sí sale.

El permiso está en `datos/cobranza_permisos.json`. Viene en «no». Se cambia en la app, en «Cómo trabaja tu app», o con `ajusta --nombres si`. Va aparte de los datos: deshacer un cambio no lo prende ni lo apaga.

**Si eres la IA que la arma,** no abras los archivos de la persona, ni sus primeros renglones, antes de que conteste la primera pregunta del paso 3. Tampoco `datos/cobranza.json` ni `datos/quien_es_quien.csv`.

**Esto es un acuerdo y no un candado.** La IA puede leer la carpeta en la que trabaja. Si la persona no quiere que vea algo, lo más seguro es que no esté ahí mientras trabaja con ella.

**Los mensajes que se mandan.** Los botones de WhatsApp y de correo abren esos programas con el texto escrito, y la persona decide si lo manda y a quién. Copiar e Imprimir no mandan nada.

## Cómo comprobarlo

1. **Red.** Busca `fetch(`, `WebSocket`, `XMLHttpRequest`, `sendBeacon`, `EventSource`, `node:http`, `node:https` y `node:net` en `app/`, `motor/` y `herramientas/`. En `pruebas/` sí aparecen, siempre hacia `127.0.0.1`: ahí se prueba el servidor. En lo demás debe haber un solo `fetch(`, en `app/app.js`, hacia el mismo servidor. `node:http` está solo en `herramientas/sirve.mjs`: es el servidor y la función `quienEsta`, que le pregunta a `127.0.0.1` si la app ya estaba abierta.
2. **Ligas de fuera.** Busca `http`, `www`, `mailto:` y `tel:`. Aparte de `127.0.0.1`, y de `http://x`, que `sirve.mjs` usa como relleno para leer una ruta, hay estas y ninguna se abre sola:
   - `https://wa.me/` y `mailto:`, en `app/piezas/componentes.js`. Son los botones de WhatsApp y de correo.
   - `tel:`, en `app/vistas/gestion.js`. Es el botón de llamar. En `motor/carga.js` esas letras son la abreviatura de «teléfono» en un encabezado, y no una liga.
   - `https://anotado.ai`, en `app/piezas/componentes.js`. Es la liga del logotipo cuando nadie pone otra. Aquí no se usa: `app/app.js` pone la primera pestaña.
   - `https://github.com/rsms/inter` y `http://scripts.sil.org/OFL`, en `app/piezas/letras/inter-LICENSE.txt`. Son parte del texto de la licencia de las letras.
   - `https://otra.com`, en `pruebas/guarda.test.js`. Es una página inventada, para probar que el servidor la rechaza.
   - `http://www.w3.org/`, donde aparece, es el nombre que lleva todo dibujo SVG. No se visita.
3. **Servidor.** En `herramientas/sirve.mjs`: `listen` lleva `'127.0.0.1'`, `dejaPasar` revisa `Host` y `Origin`, y `atiende` solo entrega archivos de `app/` y `motor/`. Una petición mal hecha recibe un error y no apaga la app.
4. **El navegador también lo impide.** El servidor manda la regla `content-security-policy`, con la que la página no puede conectarse a otro lado, ni cargar nada de fuera, ni mandar un formulario.
5. **Programas.** `child_process` está en `herramientas/ordenes.mjs`, con un solo `spawn(`: abre el navegador en la dirección de la app, y solo con `--ventana`. No hay `eval` ni `new Function`. `innerHTML` sale tres veces, para dibujar gráficas e íconos, en `app/piezas/graficas.js` y `app/piezas/iconos.js`: los textos que vienen de los datos pasan antes por `esc()`, que les quita lo que podría funcionar como código. Todo lo demás se escribe como texto. Las veces que dice `.exec(` son búsquedas en un texto. Las pruebas corren Node con las órdenes del paquete, y en Mac corren «Abrir mi cobranza» con un navegador de mentira.
6. **El archivo de doble clic.** Su texto está en `herramientas/acceso.mjs`. Busca Node en esta computadora y corre `abre --ventana`. No baja ni instala nada.
7. **Disco.** Lo que escribe y borra está en `herramientas/guarda.mjs`, siempre en `datos/` y en `respaldos/cobranza/`. Los datos, el permiso y la lista de copias se escriben primero en un archivo que termina en `.nuevo` y luego toman el lugar del otro, para que un apagón no los deje a la mitad. En `herramientas/ordenes.mjs`, `writeFileSync` está en `mensaje` y en `acceso`, y `mkdtempSync` en `ejemplo`. El `rmSync` de `guarda.mjs` quita los respaldos que pasan de 300, las semanas que pasan de 12, las copias de lo deshecho que pasan de 50, la semana que se vuelve a guardar y la copia que `deshaz` acaba de regresar.
8. **Respaldos.** La app apunta en `respaldos/cobranza/copias.json` cada copia que hace, con su huella. Solo regresa o borra una que esté en esa lista y siga igual. Si la persona pone un archivo ahí, la app no lo usa, no lo borra ni lo reemplaza, aunque se llame como una copia. Si `copias.json` se daña o no es de la app, tampoco lo toca: sigue la lista en `copias_2.json` y `estado` lo avisa. Antes de regresar una, `deshaz` deja lo que había en `deshecho_00000012.json`. Si la persona quita sus datos y empieza de nuevo en la misma carpeta, las copias anteriores se quedan ahí, pero `deshaz` ya no las usa y hay que volver a pedirle permiso para ver nombres.
9. **Instalación.** `package.json` no tiene dependencias ni pasos que corran al instalar.
10. **Lo que llegó.** No debe haber archivos ocultos ni ninguno que no esté en `HUELLAS.txt`.

`pruebas/guarda.test.js`, `pruebas/nombres.test.js` y `pruebas/acceso.test.js` comprueban casi todo esto cada vez que se corren.

## Lo que el paquete no puede prometer

- **La carpeta queda tan protegida como la computadora.** Quien la abra ve todo. Conviene que la computadora tenga contraseña.
- **Si la carpeta se sincroniza con una nube,** sus datos se suben ahí.
- **Los respaldos guardan lo anterior.** Si la persona borra algo delicado, sigue en `respaldos/cobranza/` hasta que también se quite de ahí.
