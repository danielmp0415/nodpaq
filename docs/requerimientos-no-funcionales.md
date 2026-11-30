# Requerimientos No Funcionales

Tabla en formato Markdown delimitada por `|` — se puede pegar directamente en
Excel/Google Sheets usando "Dividir texto en columnas" con el delimitador `|`.

Un requerimiento no funcional por cada proceso de software definido en
`docs/procesos-objetivos-usuario.md`.

| Código | Categoría | Descripción | Prioridad | Proceso (ID) |
|---|---|---|---|---|
| RNF-01 | Seguridad | Las contraseñas y los códigos de verificación deben almacenarse con un mecanismo de hash seguro, el código de dos pasos debe vencer en 10 minutos e invalidarse tras 5 intentos fallidos, el inicio de sesión debe bloquearse 15 minutos tras 5 contraseñas erróneas y responder en menos de 2 segundos, y todas las respuestas deben llevar cabeceras de seguridad HTTP. | Alta | ID:01 Perfiles y Acceso |
| RNF-02 | Usabilidad | La creación de un pedido debe completarse mediante un formulario claro de una sola pantalla, con confirmación visible en menos de 3 segundos tras el envío. | Alta | ID:02 Gestión de Pedidos |
| RNF-03 | Rendimiento | El cálculo de inserción más barata para un pedido nuevo, incluyendo las llamadas a la API de Google Maps, debe completarse en segundos (no minutos), de forma adecuada para una demostración en vivo. | Alta | ID:03 Consolidación y Ruteo |
| RNF-04 | Seguridad y confiabilidad de pagos | El sistema nunca debe almacenar el número ni el CVV de una tarjeta (solo marca, últimos 4 dígitos y token), el cobro y la transferencia deben pasar por una interfaz de pasarela reemplazable por una real, una liquidación solo debe pagarse una vez aunque el pago se lance en paralelo, y el precio de un pedido nunca debe superar el del envío individual. | Alta | ID:04 Pricing, Facturación y Pagos |
| RNF-05 | Mantenibilidad | El cierre de rutas y la asignación de camiones debe implementarse dentro del módulo de Ruteo y Pricing, sin acceso directo a las tablas del módulo Core/Negocio, preservando la separación de responsabilidades del monolito modular. | Media | ID:05 Gestión de Rutas |
| RNF-06 | Disponibilidad de dependencias externas | El envío de correos de notificación depende de un proveedor SMTP externo; si el envío falla, el sistema debe registrarlo en un log sin bloquear el cierre de la ruta ni deshacer un pago ya realizado. | Media | ID:06 Notificaciones |
| RNF-07 | Usabilidad móvil e integridad | Las pantallas del conductor deben poder usarse desde un teléfono, la foto de entrega debe reducirse en el navegador antes de enviarse (máximo 10 MB) y una entrega solo debe registrarse una vez, aunque se confirme dos veces. | Alta | ID:07 Operación de Entrega |
| RNF-08 | Seguridad (control de acceso) | Toda consulta debe filtrarse según el rol y la organización del usuario; un recurso fuera de su alcance debe responder como inexistente (404) para no revelar datos de otras empresas, y el conductor nunca debe recibir costos ni precios. | Alta | ID:08 Administración de la Plataforma |

---

¿Ajustamos alguna categoría, prioridad o redacción antes de seguir?
