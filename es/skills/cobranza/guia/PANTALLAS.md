# Las pantallas

Cinco pestañas: **Hoy, Clientes, Promesas, Pronóstico y Resumen**. Al pie están «Resumen para mandar», «Mis archivos» y «Qué cambió». En la computadora, la lista va junto al cliente que se está viendo; en una ventana angosta, el cliente es otra pantalla.

**Hoy.** A quién cobrarle, en qué orden y por qué. La frase de arriba dice a cuántos clientes hay que buscar y cuánto deben. Una barra enseña lo que entra esta semana, de lo más seguro a lo menos seguro, con dos totales: lo probable y lo que está en duda. Al tocar a un cliente se abre lo que hace falta para llamarle: a quién buscar y su teléfono, qué debe, cómo ha pagado y cuánto pedirle. Lo que ya se hizo baja al final de la lista, palomeado, y los números cambian en ese momento. Lo que no cabe en el día queda en «Después».

**¿En qué quedaron?** Lo que contestó el cliente se anota en dos o tres clics:

- **Dio fecha de pago,** con un monto o con dos. «Pega lo que te contestó» lee el monto y la fecha de su mensaje, y ella los confirma.
- **Dice que ya pagó.** Lo sigue debiendo hasta que se vea en el banco.
- **Ya vi su pago en el banco.** Baja lo que debe.
- **Pidió una aclaración.** Se anota qué reclama y quién lo ve. Mientras tanto no se le cobra esa factura.
- **No contestó.** Regresa a la lista el día que ella diga.

Todo se puede deshacer.

**Clientes.** La lista completa, con búsqueda y filtros: vencidos, con promesa, en aclaración, sobre su límite, al corriente y sin deuda. La ficha trae qué debe por factura, a cuántos días paga, si cumple lo que promete, su crédito y toda su historia. Si el cliente rompió promesas o se pasó de su límite, la ficha pregunta si se le sigue surtiendo y escribe el aviso para el vendedor. Desde ahí se copia su estado de cuenta.

**Promesas.** Lo prometido para esta semana y para después, lo que no llegó, lo que sí y lo que cambió de fecha. Una gráfica compara por semana lo prometido con lo que llegó.

**Pronóstico.** Ocho semanas: lo que ya entró, lo prometido y lo que llega por costumbre.

- Al dar clic en una semana se ve de quién es ese dinero.
- «¿Y si se atrasan?» y «¿Y si no me paga…?» mueven la cuenta.
- Con supuestos activos, «Mandar este escenario» identifica el escenario y omite los nombres de los clientes.
- «Mandar el pronóstico» escribe el texto para quien lleva la tesorería, sin nombres de clientes. Se puede corregir antes de mandarlo por WhatsApp o por correo.
- Lo que no tiene fecha y lo que está en aclaración va aparte, y todo suma lo que le deben.
- No dice si el dinero alcanza para pagar. Cobranza no conoce los pagos de la empresa.

**Resumen.** Para quien dirige: lo que le toca decidir, cuánto deben y qué tan vieja es la deuda, de qué está hecho lo vencido, qué clientes preocupan y qué cambió. Se manda como una hoja o como texto, sin la lista de facturas.

**Mis archivos.** Aquí se cargan los archivos. Enseña qué columna tomó para cada dato y si la suma cuadra, pregunta el día de corte y guarda solo al tocar «Cargarlo». Al terminar dice si la cartera cuadra con el archivo y, si no, qué facturas hacen la diferencia. También pregunta por las facturas que ya no vinieron y por los saldos que bajaron sin que se anotara un pago. En «Cómo trabaja tu app» están los ajustes y «Deshacer el último cambio».

**Qué cambió.** Sale al cargar los saldos del lunes: qué pagó cada cliente de la lista anterior, cuánto pagaron todos, cómo quedó lo vencido, cuántas facturas faltan por revisar y en qué acabó cada cosa que ella anotó. Cuánto suman las facturas nuevas lo dice la orden `carga saldos`.

## Lo que vale en todas

- Cada pantalla abre con una frase que dice lo importante, y tiene un solo botón fuerte.
- «Ver la cuenta» abre los renglones que forman la cifra, y suman lo mismo.
- Rojo es que no cumplió, naranja es que vence o hay que decidir, azul es prometido y verde es pagado. El color siempre va con su palabra.
- Si falta un archivo, la pantalla dice qué falta y qué hacer.

## Si haces una pantalla nueva

- Que abra con la `frase` que da el motor y que ninguna cifra se sume en la pantalla.
- Los montos llevan signo de pesos, y las fechas van cortas y sin año: «mar 9 mar».
- Los botones miden al menos 44 de alto, y se puede usar con el teclado.
- Escribe como se habla en la oficina: «no cumplió», «se quedó de buscarlo», «dice que ya pagó». Nada de «moroso» ni «incobrable».
- Mírala sin datos, sin vencidos y sin promesas. En 390 y en 1280 de ancho, que nada se corte ni se salga.
