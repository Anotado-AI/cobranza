# Antes de creerle a la app

Recorre esta lista con los datos de la persona, en este orden. Si un paso falla, los que siguen no valen.

## 1. Que el total cuadre

1. Corre `estado`. Debe decir «Cuadra con tu archivo», con el total. La app lo dice también al terminar de cargar. Eso quiere decir que la app no perdió nada de lo que leyó. Falta ver que haya leído todo.
2. Pídele que saque de su sistema dos cifras del mismo día: **el total de lo que le deben y el total de lo vencido.** Compáralas con las dos que dice `estado`, al centavo. Hazlo antes de anotar pagos: los que son posteriores al corte ya se restan en la app y todavía no en su sistema.
3. Pregúntale cuántos clientes le deben y compáralo con los que dijo `carga saldos`.

| Lo que se ve | Lo más probable |
|---|---|
| La app trae menos | Renglones saltados, una hoja que no se leyó o facturas en dólares sin tipo de cambio. `revisa` lo dice |
| La app trae menos, y `estado` nombra las facturas | Traen fecha después de hoy: están posfechadas o tienen mal el año. No se cuentan hasta ese día. Si la fecha está mal, que la corrija en su sistema y cargue otra vez el archivo |
| La app trae más | Saldos a favor de clientes, que su sistema resta y la app no. `revisa` avisa cuántos son y cuánto suman |
| El total cuadra y lo vencido no | Su sistema cuenta como vencido lo que vence hoy, o cuenta los días desde la fecha de la factura. La app cuenta desde el vencimiento, y lo que vence hoy todavía no está vencido |
| Difiere en lo de dólares | Su sistema usa otro tipo de cambio. Dile cuál se usó |
| Salen más clientes de los que tiene | El mismo cliente con dos nombres. Con el número de cliente en el archivo se arregla |

Si la diferencia no se explica, dísela con su monto y que ella decida si sigue. No ajustes un número para que cuadre.

## 2. Que cada cliente sea quien es

1. Pídele que escoja a tres clientes que conozca bien: uno que paga puntual, uno que siempre paga tarde y uno con problemas.
2. Que abra la ficha de cada uno. Lo que debe, factura por factura, y a cuántos días paga deben sonarle.
3. Si «paga a» no le suena, faltan facturas pagadas o su fecha de pago es la de la captura y no la del depósito.

## 3. Que la lista de Hoy tenga sentido

Recorran los primeros y pregúntale si a ese cliente le marcaría.

| Lo que contesta | Qué hacer |
|---|---|
| «Es cierto, se me había pasado» | Para eso es la app |
| «Ese ya pagó» | El pago no está en el archivo. Que lo busque en el banco y anote «Ya vi su pago en el banco» |
| «Ese quedó de pagar el viernes» | Anota la promesa |
| «Ese está reclamando algo» | Anota la aclaración |
| «Ese lo lleva el abogado» | Márcalo, como dice `DATOS.md` |
| «Ese siempre paga así» | Faltan sus facturas pagadas. Con tres o más, la app aprende su costumbre |

Al revés también cuenta: pregúntale a quién le iba a marcar hoy. Si no está, abran su ficha y vean por qué.

## 4. Que el pronóstico no prometa de más

1. Que toque esta semana y vea de quién es ese dinero. Si dice «ese no me va a pagar», falta anotar algo: una promesa que cambió, un reclamo o un abogado.
2. Lo que está en duda no se suma a lo que es probable que entre esta semana. Explícaselo con sus dos totales.
3. Antes de mandar el primer pronóstico a la tesorería, que lo lea completo y compare las cifras con la pantalla.

## 5. Si cambiaste algo

- `(cd cobranza && node --test)` corre todas las pruebas. Hazlo al abrir el paquete y cada vez que cambies algo del motor.
- `node cobranza/herramientas/ordenes.mjs ejemplo --ventana` abre la empresa inventada con tus pantallas de fábrica, en una copia aparte. Con esa empresa, el 16 de marzo de 2027 debe salir esto:

| Dónde | Qué debe decir |
|---|---|
| Lo que le deben | $1,038,523 en 26 facturas. Ya se vencieron $251,931 |
| Hoy | Tres clientes, que suman $170,301: Remodelaciones Casa Lista, por $10,000 que prometió y no pagó; Constructora Loma Larga, por $138,691 que vencen hoy, y Muebles Hilo Negro, por $21,610 con 48 días de vencido |
| Pronóstico | Esta semana es probable que entren $144,991 y están en duda otros $160,301 |
| Promesas | Una por $17,330 para el viernes, y una de $10,000 que no se cumplió |
| Mis archivos | Nueve facturas ya no vinieron, por $246,182 |

- Toda cifra con «Ver la cuenta» abre sus renglones, y suman la cifra. Si una no cierra con una calculadora, hay un error: dilo y no lo tapes.
