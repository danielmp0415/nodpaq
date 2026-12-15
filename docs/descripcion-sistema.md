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
infraestructura productiva o el rastreo continuo de los camiones (del camión
se muestra solo su última ubicación conocida; ver abajo). El detalle de qué se
implementa y qué queda fuera de alcance se documenta en el spec de diseño del
proyecto.

## Seguimiento del camión (RF-07.5)

**Lo implementado: la última ubicación conocida.** El conductor abre la ruta
del día y toca «Iniciar ruta»: la ruta pasa a en curso y la app lo deja en la
tarjeta de la primera recogida (si lo salta o no tiene señal, confirmar la
primera recogida inicia la ruta igual). Mientras la ruta está en curso y el
conductor tiene la app abierta, su
teléfono envía la ubicación cada 10 s y la pantalla le avisa que la está
compartiendo; con Screen Wake Lock la pantalla no se apaga. El backend guarda
solo la última posición de cada ruta (tabla `posicion_ruta`, sin historial) y
la borra al completar o cancelar la ruta, o al pasar la carga a otro camión.
El cliente la ve en el plan de ruta de su pedido hasta que se le entrega, sin
datos de los demás clientes; el transportista dueño y la plataforma, en el
detalle de la ruta. Las pantallas consultan cada 10 s (sin WebSockets ni SSE),
dejan de hacerlo con la pestaña oculta y siempre dicen cuándo se actualizó
(«hace 8 s»); pasados 2 minutos avisan que puede haber cambiado.

Solo el conductor asignado puede enviar la posición, con a lo sumo 8 envíos
por minuto, y fuera de una ruta en curso no se guarda nada. Las coordenadas no
se escriben en los logs. Si el conductor niega el permiso o se queda sin
señal, solo cambia el aviso: la entrega nunca se bloquea y las posiciones no
se encolan, porque solo importa la última.

**Límites conocidos.** Es una aplicación web: con la pantalla bloqueada o con
otra app delante (p. ej. Waze), el navegador deja de enviar la ubicación y el
cliente ve la última conocida con su hora. El navegador solo entrega la
ubicación en https o en `localhost`, así que una prueba con un teléfono real
necesita https. Si el conductor no toca «Iniciar ruta», la ruta pasa a «en
curso» con la primera recogida y ese cliente no ve el camión acercarse.

**Trabajo futuro: el rastreo completo.** Supone una app nativa con ubicación
en segundo plano (que siga enviando con la pantalla bloqueada o en otra app),
el envío al instante con WebSockets o SSE y Redis para repartir las
posiciones entre instancias, el historial del recorrido, el ajuste del GPS a
la calle, la llegada estimada en vivo y los avisos por cercanía. Se descartó
para el prototipo porque es un proyecto de varias semanas: otra plataforma
(Android e iOS) que publicar y mantener, infraestructura nueva y más datos
personales del conductor que proteger y conservar. La versión implementada
cubre la pregunta principal del cliente («¿por dónde va mi carga?») con el
backend y la app web que ya existen, sin dependencias nuevas.
