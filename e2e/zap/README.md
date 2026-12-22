# Escaneo de seguridad con OWASP ZAP

Revisa la app como la vería un atacante: un recorrido pasivo de las páginas públicas y un ataque activo a toda la API,
sin sesión y con un usuario de cada rol (6 perfiles). ZAP corre en Docker: no hay que instalarlo.

Usa una copia nueva de producción (`carga-pruebas`, puerto 8180) con los datos de demo, que se borra al terminar.
**Nunca se corre contra `carga-prod` ni contra un sistema ajeno**: el ataque crea y cambia datos.

## Correrlo

Con Docker Desktop abierto, Node instalado y el puerto 8180 libre (no a la vez que `verificar.sh` ni la prueba de carga):

```bash
./e2e/zap/correr.sh
```

Para una prueba corta, con un solo perfil y un minuto como mucho por regla:

```bash
PERFILES=conductor MINUTOS_POR_REGLA=1 ./e2e/zap/correr.sh
```

## Qué deja

La carpeta `e2e/zap/reporte/` (no se sube a git):

- `reporte-zap.html` y `reporte-zap-resumen.html`: los reportes oficiales. Cada perfil sale como un sitio distinto
  (`http://conductor:8080`), aunque todos son la misma app.
- `resumen.txt`: alertas por riesgo, respuestas del backend por código y errores 5xx.
- `terminal.txt` y `backend.log`: la salida de ZAP y el registro del servidor.

## Cómo leerlo

- **Criterio:** 0 alertas de riesgo Alto. Cada Media o Baja se corrige o se justifica en la sección 7.1 del
  [plan de pruebas](../../docs/plan-de-pruebas.md).
- Una alerta Alta puede ser un falso positivo: hay que repetir el ataque a mano antes de descartarla o corregirla.
- Un error 5xx es un defecto aunque ZAP no lo marque.

## Qué cambia en la copia

`sin-limites.sql` quita los límites de intentos y evita que el escaneo cierre sus propias sesiones, cambie las claves o
suspenda las cuentas. Sin eso, buena parte de los ataques recibiría 429 o 401 y no probaría nada. Los límites y la
revocación de sesiones tienen sus propias pruebas en el backend.
