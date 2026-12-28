# Cobranza: las reglas

Cobranza contesta tres preguntas cada mañana: a quién le cobro hoy, qué me prometió y cuánto entra y cuándo. No sabe cuánto paga la empresa ni dice si el dinero alcanza: eso lo decide quien lleva la tesorería, y la app le manda el pronóstico. Este documento fija las cuentas y el orden. Todo lo que aquí se calcula es código con pruebas y no lo hace una IA. En la demostración de Anotado hay mensajes y una llamada de práctica escritos con IA; la app que armas con el paquete no trae IA y usa plantillas.

Los saldos son los del día que dice el archivo, casi siempre el cierre de ayer. Los días de vencido son la fecha de hoy menos la del vencimiento: lo que vence hoy lleva cero días y todavía no cuenta como vencido.

## Qué guarda

| Registro | Datos |
|---|---|
| **Cliente** | Nombre, plazo en días, límite de crédito, contacto de pagos, vendedor, sucursal y si ya lo lleva un abogado |
| **Factura** | Folio, cliente, fecha, vencimiento, importe, saldo y estado: abierta, pagada, por revisar o cancelada. En aclaración es aparte: la factura sigue abierta |
| **Abono** | Factura, fecha, monto y origen: capturado por la persona o deducido de un archivo |
| **Promesa** | Cliente, facturas que cubre, fecha prometida, monto, día en que se hizo y, si el cliente la cambió, el día en que la cambió |
| **Gestión** | Cliente, fecha, medio (llamada, WhatsApp o correo), resultado, nota y el día en que hay que volver a buscarlo |
| **Aclaración** | Factura, motivo, quién la resuelve adentro, fecha en que se abrió y en que se cerró |
| **Surtido** | Cliente, fecha y si ese día se detuvo o se volvió a surtir |
| **Nota de crédito** | Factura, fecha y monto. Baja lo que debe el cliente, pero no es dinero que entró |

## La costumbre de cada cliente

- **A cuántos días paga de verdad:** el promedio, pesado por monto, de los días entre la fecha de la factura y su pago, en las facturas pagadas de los últimos 365 días. Se redondea al día. Con menos de tres facturas pagadas se usa su plazo más el retraso promedio de toda la cartera, y las pantallas no dicen cuánto «suele» tardar: dicen que faltan pagos suyos.
- **Retraso típico:** esos días menos su plazo, medido igual, con el mismo peso.
- **Qué tanto cumple:** promesas cumplidas entre promesas cuya fecha ya pasó. Se escribe con las cuentas a la vista, «cumplió 1 de 3», no como porcentaje.
- **Dejó de pagar:** quien tiene costumbre propia, 90 días o más sin pagar nada y algo vencido por más días de los que suele tardar. Su promedio de antes ya no sirve: la ficha lo dice con la fecha de su último pago, y en el pronóstico lo que no ha prometido queda sin fecha.

## Promesas

Una promesa se revisa contra los abonos de las facturas que cubre, desde el día en que se hizo hasta un día después de la fecha prometida, porque un depósito de la tarde se ve al día siguiente. Aun así, la app avisa desde el día siguiente a la fecha: si el pago aparece ese día, la promesa queda como cumplida.

- Pagó el monto prometido o más: **cumplida**.
- Pagó menos: **cumplida en parte**, y lo que falta vuelve a la lista de hoy por ese resto.
- No pagó: **rota**. En pantalla se dice «no cumplió».
- La fecha es hoy o después: **vigente**.

Una nota de crédito baja la deuda y no cumple una promesa. Si con ella ya se debe menos de lo prometido, la promesa baja a lo que se debe.

Un pago cuenta para una sola promesa: primero para la que vence antes y, si dos vencen el mismo día, para la que se hizo después. Si dos promesas cubren la misma factura, en «Hoy» manda la última que se hizo.

**Cuánto vale una promesa vigente.** Lo que falta de lo prometido o el saldo de sus facturas, lo que sea menor. Si el cliente ya había abonado antes de prometer, ese abono baja su saldo y no cuenta como parte de la promesa. Tampoco cuenta el que llega después de prometer y antes de la fecha, si lo que queda a deber es lo mismo que prometió, peso más o menos: es el caso de «te deposito $47,000 ahorita y el resto el viernes».

**La factura entró en aclaración.** Lo prometido de esa factura deja de contar en «Hoy», en «Promesas» y en «Pronóstico» hasta que se resuelva. La promesa se guarda.

**Confirmó.** Si el cliente dice que sigue en pie, la promesa queda igual, no se anota otra, y deja de salir en la lista hasta el día en que vence.

**Dos pagos.** Un cliente puede prometer una parte para una fecha y el resto para otra. Son dos promesas y cada una se revisa sola: si el primer pago no llega, se reclama aunque el segundo siga vigente.

**Se anotó dos veces.** Si el mismo día se anota otra promesa del mismo cliente por las mismas facturas, la segunda reemplaza a la primera. Es una corrección, no un cambio de fecha.

**Cambió de fecha.** Si el cliente mueve la promesa antes de que se venza, la vieja no se cuenta como rota ni como cumplida, pero se guarda: la pantalla «Promesas» enseña la fecha de antes, la de ahora y cuántas veces la ha movido.

**Los últimos 30 días.** «Se cumplieron 12 de 14 promesas» cuenta las promesas cuya fecha pasó en esos días. El dinero se cuenta una sola vez: si dos promesas cubren la misma factura, de la de antes solo cuenta lo que la nueva no cubre. Lo que llegó a tiempo, lo que llegó tarde y lo que todavía se debe suman lo prometido. Si parte de lo que se debe ya tiene otra fecha o está en aclaración, la frase lo dice, porque el título solo suma lo que se sigue reclamando. A cada promesa que no se cumplió se le dice qué pasó después: «Después pagó», «Después pagó una parte», «Dio otra fecha» o «Ahora está en aclaración».

**Los centavos no se cobran.** Si después de un pago a una factura le queda menos de un peso, la factura queda pagada.

## Hoy: a quién buscar y en qué orden

Cada cliente sale una sola vez, con el monto que se le cobra hoy y el motivo. Le toca el primer escalón en el que caiga:

1. **No cumplió una promesa.** La fecha ya pasó sin el pago completo y no hay una promesa posterior por esa factura. Se cobra lo que falta de la promesa. Acción: llamar.
2. **Vence hoy,** o prometió para hoy. Acción: recordatorio.
3. **Se quedó de buscarlo.** Llegó el día anotado y no cae en ningún otro escalón. Aquí sale también quien dijo que ya pagó y su pago no aparece: se le pide el comprobante. Acción: llamar.
4. **Ya se resolvió su aclaración.** La factura ya venció, lo último que se habló con él fue eso y nadie le ha pedido todavía el pago. Acción: llamar.
5. **Vencido y olvidado.** Tiene facturas con más de 30 días de vencido y nadie ha hablado con él en 14 días o más. Acción: llamar.
6. **Prometió para esta semana,** que termina el domingo, y no lo ha confirmado. Acción: confirmar. Si prometió solo una parte de una factura vencida, el renglón dice cuánto falta sin fecha y se aprovecha la llamada para pedirla.
7. **En aclaración.** No se cobra llamando: la acción es resolverla adentro, y dice quién la tiene y cuántos días lleva abierta.
8. **Atraso mayor al de costumbre.** Tiene facturas de 1 a 30 días de vencido que ya llevan 10 días o más sobre lo que ese cliente suele tardar (si suele pagar antes, sobre cero), y nadie ha hablado con él desde que vencieron. Acción: recordatorio amable. Quien siempre paga unos días tarde y va en su ritmo no entra, porque en una cartera de 300 clientes serían decenas de recordatorios inútiles.

**Cuánto se le cobra.** La suma de las facturas que cumplen la condición de su escalón, no todo lo que debe. Si tiene más facturas vencidas, la app lo dice aparte: «También debe $286,000». En los casos de promesa se cobra lo que falta de la promesa.

Dentro del primer escalón va primero quien ha roto más promesas. En los demás, y para desempatar, de mayor a menor monto. Quien ya lleva un abogado no sale.

**Hablar con él y buscarlo no son lo mismo.** Marcar sin que conteste o mandar un mensaje no cuenta como contacto. Una gestión de un archivo viejo que no trae resultado sí cuenta. El cliente sale de la lista y regresa el día en que se quedó de buscarlo: al siguiente día hábil si no contestó o si dijo que ya pagó, a los dos si se le escribió, o el día que la persona escoja. Si se escoge «hoy más tarde», se queda en la lista. A la tercera llamada sin respuesta, la app sugiere pedirle ayuda a su vendedor.

La lista trae lo que una persona alcanza a hacer en un día: doce gestiones. Lo demás queda en «Para mañana». La lista se fija en la mañana, y cada gestión anotada la va palomeando.

### Lo que dice arriba

La frase dice a cuántos clientes hay que buscar y cuánto deben: es la suma de los renglones de la lista, con las aclaraciones incluidas. Abajo se parte en lo que ya se venció, lo que vence hoy y lo que vence después. Conforme se anotan las gestiones, la frase cuenta a los que faltan.

**El pago más dudoso.** Se nombra a uno de la lista: quien ya rompió dos promesas o más y ha cumplido menos de tres de cada cuatro. Si hay varios, el que menos cumple. Si no hay nadie así, el que vence hoy, no ha dado fecha y por su costumbre pagaría hasta la otra semana.

### Lo que entra esta semana

Es una sola barra, de lunes a domingo, que va de lo más seguro a lo menos seguro:

| Parte | Qué es | Cuenta como |
|---|---|---|
| **Ya entró** | Los pagos de lunes a hoy | Probable |
| **Prometido** | Las promesas vigentes para esta semana | Probable |
| **Como suelen pagar** | Las facturas de los clientes que por costumbre pagan esta semana | Probable |
| **Depende de hoy** | Lo de la lista de hoy que no está en las otras tres y no está en aclaración | En duda |

Abajo van los dos totales: lo probable y lo que está en duda. Las cifras son las mismas en «Hoy», en «Pronóstico» y en el resumen para mandar. Al anotar una gestión el dinero cambia de lugar y no se cuenta dos veces: si el cliente promete para esta semana pasa a «Prometido», si paga pasa a «Ya entró», y si promete para la otra semana sale de esta. Si no contesta, sigue en duda.

Lo que está en duda tiene dos partes: lo que falta por buscar hoy, y lo de quien ya se buscó y no ha confirmado su pago. Mientras no se busca a nadie se dice una sola cifra. En cuanto se busca al primero, Hoy, Pronóstico y el texto para la tesorería dicen las dos.

La cuenta de lo que está en duda va de la lista a la barra: lo que suman los clientes de hoy, menos lo que ya está prometido o llega por costumbre, menos lo que está en aclaración.

### Cuánto pedir

Se pide todo, salvo en dos casos: si el cliente no cumplió su última promesa, o si lo que se le cobra pasa por más de 10% de lo más que ha pagado en una semana en los últimos 12 meses. Entonces se le proponen dos pagos, y el primero es la mitad. La app dice por qué. Si todavía no tiene pagos anotados, se pide todo y se le ofrecen dos pagos si no puede.

El primer pago es para el próximo viernes y el segundo, para el que sigue. Si hoy ya es viernes o fin de semana, el primero es el viernes de la semana siguiente. La mitad se redondea hacia arriba para que sea fácil de decir: a miles desde $200,000, a cientos desde $20,000 y a pesos cerrados abajo de eso. Un deslizador cambia cuánto va en el primero. Si el primer pago pasa de lo más que ese cliente ha pagado en una semana, la app lo dice y sugiere preguntarle cuánto puede. El mensaje lleva los montos que se escogieron con el deslizador. A quien dijo que ya pagó no se le pide otra cosa que el comprobante, hasta revisar el banco.

### Qué se anota al terminar

| Resultado | Qué pide | Qué hace |
|---|---|---|
| **Dio fecha de pago** | Monto y fecha, o dos montos con dos fechas | Nace una promesa por cada pago |
| **Dice que ya pagó** | Nada | El saldo no cambia. Mañana vuelve a salir para pedirle el comprobante |
| **Ya vi su pago en el banco** | Monto | Baja el saldo |
| **Confirmó su promesa** | Nada | La promesa queda igual y ya no sale en la lista hasta su fecha |
| **Pidió una aclaración** | Motivo y quién la ve | La factura se detiene y deja de contar |
| **Se resolvió la aclaración** | Nada | La factura vuelve a contar y el cliente regresa a la lista para pedirle el pago |
| **No contestó,** o pidió que lo busquen otro día | Cuándo buscarlo otra vez | Regresa ese día. Si es para otra semana, su pago no cuenta en esta |
| **Le mandé mensaje** | Nada | Si no contesta, regresa a los dos días hábiles |

**«Pega lo que te contestó»** lee un mensaje con reglas fijas, sin IA. Lo parte en frases y busca en cada una qué dice, cuánto y para cuándo. Entiende cifras y letra («200 mil», «doscientos mil», «80k», «la mitad», «50%», «el resto») y fechas como las escribe la gente («el vie», «el 22», «fin de mes», «entre el 20 y el 25», «la otra semana»). Contesta una de estas cosas:

- **Promete pagar:** los montos y las fechas que encontró. Lo que no está claro queda en blanco para que la persona lo llene. «Te transfiero 150 el jueves» no trae monto, porque no se sabe si son miles.
- **Confirma,** solo si había una promesa viva: «sí, sigue en pie».
- **Dice que ya pagó,** con el monto si lo trae.
- **Reclama algo de la factura.** Si además promete, manda la promesa y se avisa del reclamo.
- **Pide que lo busquen otro día:** «márcame el jueves», «el viernes le digo si sale».
- **No se entiende,** y dice qué falta. «No puedo pagar el viernes» no se anota como promesa.

Si puso una condición, como «si me surten el pedido», lo avisa. Solo propone: la persona confirma antes de que se anote.

## Clientes y su crédito

El directorio busca por nombre y filtra por vencidos, con promesa, en aclaración, sobre su límite, al corriente y sin deuda. Arriba dice cuántos tienen algo vencido y, si son más de diez, qué parte de lo vencido deben los diez más grandes.

**¿Se le sigue surtiendo?** La ficha hace la pregunta cuando se cumple una de estas dos cosas:

- ya lleva dos promesas rotas o más y todavía debe una factura de una promesa que no cumplió. Si ya dio otra fecha por ella, la pregunta sale solo si además se pasó de su límite;
- tiene una factura con más de 30 días de vencido que lleva 10 días o más sobre su costumbre, sin promesa vigente ni aclaración.

También la hace si se pasó de su límite de crédito y, además, tiene una promesa rota sin pagar o una factura con 10 días o más sobre su costumbre. Pasarse del límite, solo, no basta. La razón dice todas las causas que se cumplan, lo que promete ahora, si promete algo, y lo que se le facturó en los últimos 30 días.

Se contesta de dos formas. **Detener** apaga la pregunta hasta que se le vuelva a surtir. **Seguir surtiendo** también la apaga, y regresa si el cliente rompe otra promesa o cuando pasan 30 días. La ficha dice quién lo autorizó y cuándo.

La app no detiene nada: guarda la decisión y escribe el aviso para el vendedor. Quien surte lo cumple.

## Pronóstico: las próximas ocho semanas

Las semanas van de lunes a domingo y la primera es la semana en curso. Cada peso de lo que te deben cae en un solo lugar. Si una promesa cubre solo una parte de la factura, lo demás sigue la costumbre del cliente:

| Lugar | Qué entra | En qué semana |
|---|---|---|
| **Prometido** | Lo que cubre una promesa vigente | La de la fecha prometida |
| **Como suelen pagar** | Lo demás | La del vencimiento más el retraso típico del cliente |
| **Sin fecha** | Lo que no tiene promesa y cuya fecha por costumbre ya pasó, y lo de quien dejó de pagar | En ninguna: se suma aparte, porque no hay con qué esperarlo |
| **En aclaración** | Las facturas detenidas | En ninguna, hasta que se resuelva |
| **Después** | Lo que cae después de la octava semana | En ninguna |

La suma de todo es igual a la cartera, y la pantalla enseña esa cuenta.

La primera semana trae además **lo que ya entró** desde el lunes. No es parte de la cartera, porque ya se cobró. También dice cuánto está en duda, con la misma cuenta que «Hoy». Ese dinero no va en las barras, porque solo entra si se busca.

De la quinta semana en adelante las barras salen bajas porque faltan las ventas que todavía no se hacen, y la pantalla lo dice.

**«¿Y si se atrasan?»** supone que cada cliente paga una semana después de su costumbre. Las promesas conservan su fecha, menos las de quien ha cumplido menos de la mitad con tres o más en su historia: esas pasan a «Sin fecha». Lo que ya no tenía fecha sigue sin fecha.

**«¿Y si no me paga…?»** quita a uno o varios de los cinco clientes de los que más se espera. Todo lo que deben, menos lo que está en aclaración, sale de las semanas y se suma aparte, en «No paga».

**El pronóstico para la tesorería.** Es un texto con lo que entra esta semana, cuánto está en duda, las siete semanas que siguen y lo que no tiene fecha. No nombra a ningún cliente. Si hay un supuesto prendido, lo dice y usa esas cifras. La app no lo manda: abre WhatsApp o el correo con el texto puesto, o lo copia.

**Lo que se esperaba y lo que entró.** Cada semana la app compara lo que decía el pronóstico hace siete días, de ese día al domingo, contra lo que de verdad entró en esos días, y nombra a los tres clientes que más explican la diferencia.

## Resumen para quien dirige

- **Lo que te toca a ti:** a lo mucho tres cosas, de tres clientes distintos, y solo de quien debe por lo menos el 1% de todo lo vencido:
  - decidir si se le sigue surtiendo a uno: el que más se pasó de su límite y, si empatan, el que más debe;
  - destrabar la aclaración más grande que lleve más de 14 días abierta;
  - hablarle a quien no contesta tres llamadas, a quien rompió su promesa con el surtido ya detenido, y a quien nadie ha buscado, si se salió de su costumbre o ya rompió dos promesas. A los demás les habla quien cobra.
- **Lo que deben, por días de vencido:** por vencer, 1 a 30, 31 a 60, 61 a 90 y más de 90.
- **De qué está hecho lo vencido.** Cada factura vencida cae en el primero de estos renglones: está en aclaración; la lleva el abogado; se salió de su costumbre (10 días o más, o no cumplió una promesa); todavía no se sabe cuánto tarda, porque tiene menos de tres pagos; o paga tarde, como siempre.
- **Los clientes que más preocupan,** hasta cinco. Entra quien tiene una factura que se salió de su costumbre por 10 días o más, una promesa que no cumplió o una aclaración de más de 30 días, y debe por lo menos el 1% de todo lo vencido. Van de mayor a menor por todo lo que tienen vencido, que es la misma cifra de su ficha. Los que lleva el abogado no salen, porque ya tienen quien los vea.
- **Se les sigue vendiendo aunque no pagan:** los clientes con la pregunta «¿se le sigue surtiendo?» a los que se les facturó algo en los últimos 30 días.
- **Qué cambió contra la semana pasada.** En pantalla, lo vencido: lo de hace una semana, más lo que se venció y no se ha pagado, menos lo que se cobró de lo vencido, más otros cambios, como las notas de crédito, da lo vencido de hoy. Si hay facturas que ya no vienen en el archivo, el resumen dice cuántas son y cuánto suman, porque todavía no se sabe si se pagaron. En el texto que se manda van la cartera, lo cobrado y las promesas.
- **Por sucursal y por vendedor:** lo que deben, lo vencido y lo que se salió de su costumbre.

Se manda como texto o como una hoja. Lleva las cifras del resumen, no la lista de facturas.

## El segundo lunes: cargar el archivo otra vez

Es la regla que más importa, porque de ella depende que se pueda confiar en el historial.

1. **El archivo manda en el saldo.** Al cargar se pregunta la fecha de corte del archivo. Los abonos capturados hasta esa fecha se dan por incluidos en el archivo y no se restan otra vez. Los capturados después del corte sí se siguen restando. Un renglón con saldo negativo es un saldo a favor del cliente: no es cobro y no se resta de lo que deben los demás ni de sus otras facturas. Se guarda aparte y se avisa cuántos son y cuánto suman, para que Finanzas diga a qué factura se aplica.
   *Ejemplo: un cliente debe $100,000 y promete $30,000 para el viernes. El viernes paga y se captura el abono. El lunes, el archivo de Finanzas trae $70,000. La app debe decir $70,000. Si restara el abono otra vez diría $40,000 y se cobraría de menos.*
2. **Si el saldo bajó y nadie capturó el abono,** la diferencia se anota como abono deducido del archivo, con la fecha de corte.
3. **Si una factura ya no viene en el archivo,** pasa a «por revisar» y deja de contar en la cartera. Lo más probable es que se pagó, pero pudo cancelarse o cubrirse con una nota de crédito. La persona la cierra con un toque: pagada, cancelada o sigue abierta.
4. **Las promesas se conservan** y se revisan contra lo que bajó el saldo.
5. **Las facturas nuevas se agregan.**
6. Al terminar sale la hoja «Qué cambió»: qué pagó cada cliente de la lista anterior, cuánto se cobró desde la carga anterior y en cuántas facturas, cómo quedó lo vencido, cuántas facturas quedaron por revisar y en qué acabó cada cosa que se anotó.
7. **La cuenta de control:** la cartera de la app es igual a la suma de saldos del archivo menos los abonos capturados después del corte. La pantalla lo dice: «Cuadra con tu archivo: $38,440,851.69». Con saldos a favor, agrega cuánto suman y que no se cuentan. Si no cuadra, enseña la diferencia y de qué facturas sale. Si una factura trae fecha después de hoy, avisa cuál es y no la cuenta hasta ese día. Cuando la persona corrige la fecha en su sistema y vuelve a cargar el archivo, la app toma la nueva. Solo conserva la que tenía si la nueva es posterior a hoy y la de antes no, y también lo avisa.

Las facturas se reconocen por folio, sin espacios y sin distinguir mayúsculas. Si el archivo no trae folio, por cliente, fecha e importe.

**De qué cliente es cada renglón.** Si el archivo trae número de cliente, manda el número. Muchos sistemas cortan el nombre, y dos sucursales quedan escritas igual: con números distintos son dos clientes. Sin número se reconoce por el nombre, aunque cambien los acentos, los puntos o «SA de CV». Cuando el nombre viene distinto y aun así se reconoció, se avisa.

**Lo que bajó y no fue un pago.** La app cuenta como cobro todo lo que bajó en el archivo. Si a una factura se le hizo una nota de crédito, la persona lo dice y ese monto deja de contar como cobro y como promesa cumplida.

**Otra moneda.** Las facturas en dólares se pasan a pesos con el tipo de cambio que trae el archivo o con el que escriba la persona. Si el siguiente lunes cambió, el saldo de antes se pone al nuevo: esa diferencia no es un pago, y «Qué cambió» la enseña aparte. El mensaje y el estado de cuenta le hablan al cliente en su moneda.

**Un archivo incompleto.** Se ve igual que muchos pagos juntos. Si deja de venir más de la tercera parte de lo que se debía, o ninguna factura de una sucursal que traía dos o más, o de un vendedor que traía cinco o más, la app lo avisa antes de darlos por buenos.

## Mensajes y llamadas

- **«Escribe el mensaje»** llena una plantilla según el caso, con el monto, el folio y las fechas de ese cliente. No usa IA. En la demostración, unos clientes traen un mensaje escrito con IA; si trajera una cifra que no está en sus datos, se usa la plantilla.
- **Las aclaraciones no prometen dejar de cobrar.** El mensaje reconoce el reclamo, dice quién lo ve y pide que pague la parte en la que sí están de acuerdo.
- **La app no manda nada.** Abre WhatsApp o el correo con el texto puesto, o lo copia. La gestión se anota cuando la persona confirma que lo mandó.
- **Ningún mensaje amenaza,** ni habla de buró, demandas o intereses.

## Lo que no hace

No manda mensajes sola, no detiene pedidos, no concilia el banco, no dice si el dinero alcanza para pagar, no calcula intereses ni recargos, no califica a los clientes con puntos ni colores, no reporta a burós y no demanda.

## Pruebas mínimas

1. La lista de hoy sale en el orden de los escalones, cada cliente una sola vez, y las aclaraciones no entran en la suma.
2. El caso de los $100,000, $30,000 y $70,000 da $70,000.
3. Abono capturado después del corte: se resta.
4. Factura que desaparece: pasa a «por revisar» y la cartera baja por su saldo.
5. Promesa cumplida, cumplida en parte y rota, con el día de tolerancia.
6. Factura que vence en domingo y en lunes: cae en la semana correcta.
7. Cliente con menos de tres facturas pagadas: usa el retraso promedio de la cartera.
8. Los lugares del pronóstico suman la cartera, con y sin los interruptores.
9. Sin clientes, sin promesas y sin vencido: cada pantalla dice qué falta y qué hacer, sin quedar en blanco.
10. Más de doce gestiones: las demás pasan a «Después» y la frase de arriba suma solo las de hoy.
11. Quien no contestó sale de la lista y regresa el día anotado. Quien dijo que ya pagó sigue debiendo lo mismo.
12. Una promesa en dos pagos: si llega el primero y no el segundo, solo el segundo queda como no cumplido, y si falta el primero, se cobra ese monto aunque el segundo siga vigente.
13. Hoy, Pronóstico y el resumen dicen las mismas cifras de esta semana, y lo que está en duda sale de restarle a la lista de hoy lo que ya se cuenta y lo que está en aclaración.
14. Confirmar una promesa no la duplica, y anotar dos veces la misma el mismo día deja una sola.
15. Una promesa sobre una factura en aclaración no cuenta en Hoy, en Promesas ni en Pronóstico.
16. El pronóstico para Tesorería dice lo mismo que la pantalla y no nombra a ningún cliente.
17. Los renglones de «De qué está hecho lo vencido» suman lo vencido, y las sucursales y los vendedores suman la cartera.
