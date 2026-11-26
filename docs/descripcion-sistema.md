# Descripción del Sistema

**[Nombre del proyecto]** es una plataforma web de tipo *marketplace* orientada
al sector B2B (empresa a empresa), cuyo propósito es conectar empresas que
necesitan transportar carga con transportistas independientes que cuentan con
camiones disponibles, permitiendo que varios pedidos de distintas empresas
compartan un mismo camión cuando sus rutas lo hacen viable.

El problema que atiende el sistema es la subutilización de la capacidad de
carga en el transporte terrestre: cuando una empresa envía mercancía sin
ocupar la totalidad de un camión, asume igualmente el costo de un viaje
completo. El sistema resuelve esto consolidando, de forma automática,
pedidos de distintas empresas en una misma ruta siempre que sea
geográficamente y logísticamente conveniente, repartiendo el costo real del
viaje entre los pedidos que efectivamente lo comparten.

El sistema está compuesto por tres tipos de usuarios:
- **Empresas clientes**, que registran pedidos de envío especificando origen,
  destino, volumen, peso y fecha deseada de recogida.
- **Transportistas**, que registran sus camiones y la capacidad que ofrecen a
  la plataforma.
- **La plataforma**, que actúa como intermediaria: evalúa cada pedido nuevo
  contra las rutas en curso, decide si conviene insertarlo en una ruta
  existente o crear una ruta nueva, calcula el precio justo que le
  corresponde a cada pedido según cuánto realmente comparte de esa ruta, y
  coordina la ejecución del viaje junto con el transportista asignado.

Funcionalmente, el sistema cubre todo el ciclo del pedido: desde su creación,
pasando por la evaluación y consolidación automática en rutas mediante un
algoritmo de optimización de inserción, el cálculo de precio y la generación
de la factura correspondiente, hasta el cierre de la ruta, la estimación del
horario de recogida y la notificación al cliente. Adicionalmente, el cliente
puede visualizar el plan de ruta de su pedido y consultar el historial de sus
envíos.

El sistema se desarrolla como un **prototipo funcional** dentro de un proyecto
de grado, por lo que su implementación se limita a una aplicación web de
escritorio con datos de prueba donde sea necesario, dejando como trabajo
futuro aspectos como el procesamiento de pagos reales, el despliegue en
infraestructura productiva o el tracking en tiempo real de los camiones. El
detalle de qué se implementa y qué queda fuera de alcance se documenta en el
spec de diseño del proyecto.
