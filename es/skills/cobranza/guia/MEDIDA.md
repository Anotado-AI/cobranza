# A la medida de la empresa

## Lo que se cambia sin tocar código

En la app, en «Mis archivos», «Cómo trabaja tu app». También con la orden `ajusta`.

| Qué | Con la orden |
|---|---|
| El nombre de la empresa y quién firma los mensajes | `ajusta --nombre "Mi Empresa" --firma "Quien firma"` |
| A cuántos clientes alcanza a buscar en un día. Trae 12 | `ajusta --por_dia 10` |
| Si la IA puede ver los nombres de sus clientes. Trae que no | `ajusta --nombres si` |

## Lo que se cambia en `app/`, en su carpeta

La app busca cada archivo primero en `app/`, en la carpeta de la persona, y si no está ahí usa el del paquete. Para cambiar uno, cópialo de `cobranza/app/` a `app/`, con el mismo nombre y en la misma subcarpeta, y cambia la copia. No toques el del paquete: así una actualización no le borra nada.

- **El color:** `app/propio.css`. Basta con uno, en `--azul`: el fondo, los botones y las gráficas lo siguen. Que sea oscuro, para que la letra blanca se lea encima. El rojo y el verde quieren decir «no cumplió» y «pagado»: si el color de la empresa es uno de esos dos, pregúntale si tiene otro. Si no tiene, usa un tono oscuro del suyo, como verde botella o vino. Se entiende, porque cada color va siempre con su palabra.
- **Los mensajes:** `app/plantillas.json`. No copies el archivo completo: pon solo lo que cambia, con la misma forma que `motor/plantillas.json`, y lo demás sigue saliendo de ahí. Las palabras entre llaves, como `{falta}` y `{pide_fecha}`, las llena la app con las cuentas del cliente. No escribas un monto ni una fecha a mano. Por ejemplo, para que el recordatorio del día suene como ella:

```json
{ "casos": { "vence_hoy": { "whatsapp": "{saludo}. {soy} Hoy vence {la_factura}. ¿Me confirmas el pago? Gracias." } } }
```

- **Una pantalla:** están en `app/vistas/`, una por archivo. Las pestañas y su orden, en `app/pantallas.js`. Una pantalla nueva es un archivo en `app/vistas/` y un renglón en `app/pantallas.js`. Toma sus cifras de las funciones que dice `FUNCIONES.md` y usa las piezas de `app/piezas/componentes.js`.

**Si les habla de usted a sus clientes, o quiere otra despedida en todos los mensajes,** hay que escribir los once en `app/plantillas.json`, cada uno en WhatsApp y en correo, y los tres avisos. No hay un solo lugar para cambiarlos juntos. También hablan de tú unas frases que llena la app, como «llegó menos de lo que pediste»: están en `RECLAMOS`, en `motor/logica.js`. Léele uno de cada caso antes de darlo por bueno.

Después de cambiar algo, recarga la página. Si copiaste una pantalla, apúntala en el `AGENTS.md` de la persona: cuando actualice el paquete hay que revisar que la copia siga funcionando con lo nuevo.

## Lo que no conviene cambiar

No está prohibido: la computadora es suya. Pero cada uno sostiene algo más.

| Qué | Por qué está así |
|---|---|
| **Diez días sobre su costumbre** para decir que un atraso ya no es el de siempre | Con menos, la lista se llena de clientes que siempre pagan unos días tarde. Está en `motor/director.js`, en `DE_MAS` |
| **Un día de gracia en las promesas** | Un depósito de la tarde se ve al día siguiente |
| **Tres facturas pagadas para conocer la costumbre** | Con una o dos, «a cuántos días paga» es una casualidad |
| **La factura que ya no viene no cuenta como cobrada** | Un archivo incompleto parecería un cobro enorme |
| **«Dice que ya pagó» no baja el saldo** | Si después no aparece el pago, ya nadie se lo cobraría |
| **Los mensajes no amenazan** | Hablar de buró o de demandas en un mensaje tiene consecuencias legales. Eso lo decide ella con su abogado |

Si ella quiere mover un plazo de estos, explícale qué se mueve con él. Los plazos viven en `motor/`, dentro del paquete: apunta el cambio en su `AGENTS.md`, corre las pruebas y dile cuáles fallan por eso. Al actualizar hay que volver a hacerlo.

**Si le hace falta una cuenta que no está,** hazla en un archivo tuyo dentro de `app/`, con su prueba. Si crees que una cuenta está mal, escribe primero la prueba que lo demuestra con datos chicos y enséñasela.
