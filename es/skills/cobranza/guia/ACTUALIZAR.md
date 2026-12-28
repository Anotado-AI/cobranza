# Cambiar por un paquete nuevo sin perder sus datos

Los datos de la persona viven afuera del paquete, en `datos/` y `respaldos/`, y lo que cambiaron de las pantallas, en `app/`. Nada de eso se toca. Lo que se cambia es la carpeta `cobranza/`. Aun así, el nuevo se arma aparte, se comparan las cifras y hasta el final se cambia uno por otro.

Los paquetes no llevan número de versión. Para saber si el que bajó es distinto del que tiene, compara los dos `HUELLAS.txt`: si son iguales, no hay nada que cambiar.

Hazlo solo si ella dice que sí. Las órdenes de Mac van abajo y se corren desde su carpeta, `Mi cobranza`. En Windows son los mismos pasos, con `Move-Item`. Para comparar, guarda cada salida en una variable y usa `Compare-Object $vieja $nueva`.

1. **Cierren la app.** Que ella cierre la ventana con texto, o detén tú la tarea si la abriste.

2. **Pídele que duplique la carpeta `Mi cobranza` completa** y guarde la copia en otro lugar de su computadora. Lo hace ella, porque tú no sales de esta carpeta. Espera a que te diga que ya quedó.

3. **Abre el paquete nuevo aparte.** Haz `nuevo/` y pídele que ponga ahí el `cobranza.zip` que acaba de bajar. Si `nuevo/` ya existe por una actualización de antes, ahí sigue el `.zip` de aquella vez: pídele que lo quite ella, para no abrir el viejo por error. **Que no lo suelte junto a `cobranza/`:** si su navegador ya lo abrió y ella acepta reemplazar la carpeta, pierde los cambios que hayan hecho adentro.

   ```sh
   mkdir nuevo
   ```

   Si su navegador ya lo abrió, que ponga en `nuevo/` la carpeta que salió. Ya que esté, ábrelo ahí con las órdenes del paso 1 de `CONSTRUYELA.md`. Comprueba sus huellas y vuelve a leer el código: que el anterior estuviera bien no dice nada de este.

   ```sh
   cd nuevo
   # aquí van las órdenes del paso 1
   cd ..
   ```

   De ahí en adelante sigue las instrucciones del paquete nuevo, por si cambiaron. Después corre sus pruebas:

   ```sh
   (cd nuevo/cobranza && node --test)
   ```

4. **Pásale lo de ella.** Sus datos y las pantallas que cambiaron están afuera del paquete y ahí se quedan. Quedan dos cosas por revisar, y las dos están en el `AGENTS.md` de su carpeta:

   - **Las pantallas copiadas a `app/`.** Compara la del paquete viejo con la del nuevo. Si cambió, pásale a la copia de ella lo que trae de nuevo, sin quitar lo que pidió. No pongas el archivo nuevo completo encima.
   - **Los plazos que movieron en `motor/`,** si movieron alguno. Hazlos otra vez en el nuevo, uno por uno, y vuelve a correr sus pruebas. Revisa también si hay un cambio que nadie apuntó. En la carpeta vieja, compara los archivos con su propio `HUELLAS.txt` y busca los que no estén en esa lista. Si algo no está en `AGENTS.md`, enséñaselo a ella y pregúntale si lo quiere conservar. Si dice que sí, haz ese cambio en el nuevo, sin copiar el archivo viejo encima.

   Los mensajes que cambió están en `app/plantillas.json` y se quedan: ese archivo trae solo lo de ella, y lo demás sale del paquete nuevo. Los que ella reescribió no reciben las mejoras del paquete nuevo: si alguno viene distinto en el nuevo, enséñale las dos versiones.

   ```sh
   for f in $(cd app 2>/dev/null && find . -name '*.js' -o -name '*.css'); do cmp -s "cobranza/app/$f" "nuevo/cobranza/app/$f" || echo "Cambió: $f"; done
   ```

   **Si ya había cargado lo que vende a crédito,** ese dato sigue en `datos/cobranza.json`. La app ya no lo usa ni lo pide, y Resumen ya no muestra cuántos días tarda en cobrar. Avísale antes de actualizar, y no borres ese dato.

   **Si su app tiene la pestaña «Caja»,** ahora se llama «Pronóstico» y ya no compara contra lo que paga la empresa: si el dinero alcanza lo decide la tesorería. Díselo antes de cambiar. Cuatro cosas:

   - Los pagos de la empresa y la venta de mostrador que había cargado se quedan en `datos/cobranza.json`. La app ya no los usa ni los pide, y tú no los borres. Tampoco borres lo que quedó guardado de esas cargas.
   - La vista `caja.js` ahora es `pronostico.js`, y `pantallaCaja` ahora es `pantallaPronostico`. Si ella tiene su copia de esa vista en `app/`, pasa sus cambios a una copia de la nueva y guarda la vieja en `respaldos/cobranza/`. Si tiene su copia de `pantallas.js`, cambia ahí la pestaña y la ruta.
   - Si también tiene su copia de Hoy, de Resumen o de Mis archivos, quítale lo que llame a funciones que ya no existen y la carga de los pagos de la empresa. La orden `caja` y la dirección `#/cobranza/caja` abren Pronóstico. Las facturas que ya le pagaron se siguen cargando con `pagadas`.
   - Si quiere conservar la comparación contra sus pagos, puede quedarse con el paquete que ya tiene, o tú le armas esa pantalla aparte con los datos que siguen guardados.

   **Si su carpeta no tiene `datos/cobranza_permisos.json`,** cambian dos cosas. Díselas:

   - El permiso de ver los nombres vuelve a «no», aunque antes lo haya dado. Si lo quiere dejar, lo prende otra vez.
   - «Deshacer» solo regresa los cambios que haga desde ahora. Las copias de antes se quedan en `respaldos/cobranza/`, y la app no las usa ni las borra.

5. **Compara las cifras de la vieja y de la nueva.** Las dos leen los mismos datos, y estas órdenes no cambian nada. Lo que le deben, lo vencido y los clientes de la lista deben ser los mismos. Si solo cambió cómo lo dice, está bien:

   ```sh
   diff <(node cobranza/herramientas/ordenes.mjs estado --carpeta .) <(node nuevo/cobranza/herramientas/ordenes.mjs estado --carpeta .)
   diff <(node cobranza/herramientas/ordenes.mjs hoy --carpeta .) <(node nuevo/cobranza/herramientas/ordenes.mjs hoy --carpeta .)
   ```

   Comprueba que ambas órdenes hayan terminado sin errores. Si cambia una cifra o un cliente, busca la razón en `guia/REGLAS.md` del nuevo y enséñasela a ella con las dos cifras. Ella decide si actualiza.

   Apunta también la huella de sus datos. La vuelves a sacar en el paso 7, antes de que ella anote algo, y debe salir igual. En Windows es `Get-FileHash datos/cobranza.json`.

   ```sh
   shasum -a 256 datos/cobranza.json
   ```

6. **Cambia una por otra.** La vieja no se borra: pasa a `respaldos/cobranza/`, con la fecha en el nombre. Explícale antes esta orden y córrela sola:

   ```sh
   anterior="respaldos/cobranza/paquete_anterior_$(date +%Y-%m-%d_%H%M%S)"
   mkdir -p respaldos/cobranza && test ! -e "$anterior" && mv cobranza "$anterior" && mv nuevo/cobranza cobranza
   ```

7. **Ábranla juntos.** Corre otra vez `acceso`, pídele que la abra con el doble clic y revisen que esté lo que ella había anotado, y que las pantallas que cambiaron se vean bien.

   ```sh
   node cobranza/herramientas/ordenes.mjs acceso
   ```

   Revisen también que abra Pronóstico. Si la app no abre, cambió la huella o falta algo, cierren la app sin anotar nada y vuelvan a la copia completa del paso 2. Guarda el paquete nuevo aparte para revisar qué pasó.

   Escribe en el `AGENTS.md` qué día se actualizó. La carpeta `Mi cobranza` no cambia de nombre ni de lugar, y en `nuevo/` queda nada más el `.zip`. El de la primera vez también sigue en `Mi cobranza`: dile que ya puede quitarlo.

Quedan la copia que ella guardó, con todos sus datos, y el paquete viejo en `respaldos/cobranza/`. Cuando ya confíe en el nuevo, dile dónde están y que ella decida si los borra. Tú no los borres.
