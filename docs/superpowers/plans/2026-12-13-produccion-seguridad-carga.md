# Plan: producción local, OWASP ZAP y prueba de carga

**Objetivo:** dejar lista la producción en local y usar una copia desechable de ella para el escaneo de seguridad
(sección 7.1 del [plan de pruebas](../../plan-de-pruebas.md)) y una prueba de carga básica con JMeter.

**Por qué no en desarrollo:** `localhost:5173` usa el servidor de Vite y no pasa por nginx. Daría alertas que no existen en
producción y tiempos que no la representan.

| Entorno | Proyecto de Docker | Dirección | Datos |
|---|---|---|---|
| Producción local | `carga-prod` | http://localhost:8080 | Reales. **Aquí no se corre ZAP ni JMeter** |
| Pruebas | `carga-pruebas` | http://localhost:8180 | De demo, se borran al terminar |

## Paso 1. Terminar la producción local

Guía completa: [`scripts/produccion/README.md`](../../../scripts/produccion/README.md).

- [ ] Fusionar el PR #137 (secretos de 32 caracteres o más, sin «Simular fallo» en producción). Su CI falla porque
      `verificar.sh` levanta producción con los secretos cortos de `.env.example`: hay que alargarlos.
- [ ] Correr `./scripts/produccion/levantar.sh`. La primera vez solo crea `.env.production`, con secretos nuevos.
- [ ] Completar en `.env.production` el correo real (`SMTP_*`, `MAIL_FROM`) y las dos claves de Google Maps. La del navegador
      debe permitir `http://localhost:8080/*`.
- [ ] Correr `./scripts/produccion/levantar.sh` otra vez y abrir http://localhost:8080/api/health:
      `{"status":"ok","database":"connected"}`.
- [ ] Crear el primer admin con una copia de `db/crear-usuario.sql`, fuera de git.
- [ ] Recorrido a mano: registrar una empresa y un transportista, aprobarlo, crear un pedido y comprobar que llega un correo.
- [ ] Hacer un respaldo de la BD y **restaurarlo en una BD vacía**. Documentar también el de las fotos (volumen
      `carga-prod_uploads`), que hoy no tiene comando.

**Listo cuando:** el recorrido funciona y el respaldo se pudo restaurar.

## Paso 2. Entorno de pruebas desechable

Comandos probados el 2026-12-13.

- [ ] Crear `.env.pruebas` (git lo ignora) a partir de `produccion.env.example`, con:
  - `POSTGRES_PASSWORD`, `JWT_SECRET` y `CODIGO_ENTREGA_SECRET`: uno distinto para cada uno, con `openssl rand -hex 32`;
  - `FRONTEND_URL=http://localhost:8180` y `PUERTO_FRONTEND=127.0.0.1:8180`;
  - `SMTP_HOST=host.docker.internal`, `SMTP_PORT=1025` y `MAIL_FROM=pruebas@carga.local` (Mailpit: no sale ningún correo);
  - las claves de Google **vacías**: distancias en línea recta, sin gastar cuota.
- [ ] Levantarlo y cargar los datos de demo:

```bash
docker compose --profile e2e up -d mailpit
export ENV_FILE=.env.pruebas
p=(docker compose -p carga-pruebas -f docker-compose.prod.yml --env-file .env.pruebas)
"${p[@]}" up -d --build
./scripts/aplicar-cambios-bd.sh "${p[@]}"
# Los catálogos ya vienen cargados y chocarían con los de la semilla: se vacían antes.
{ echo 'TRUNCATE tipo_usuario, tipo_incidencia CASCADE;'; cat db/init/02_plataforma_logistica_seed.sql; } |
  "${p[@]}" exec -T db sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

- [ ] Entrar en http://localhost:8180 con una cuenta de demo (clave `demo1234`).
- [ ] Al terminar cada prueba, borrar todo: `"${p[@]}" down -v`.

## Paso 3. Seguridad con OWASP ZAP

- [ ] **Escaneo pasivo:**

```bash
mkdir -p reportes-zap
docker run --rm -v "$PWD/reportes-zap:/zap/wrk" zaproxy/zap-stable \
  zap-baseline.py -t http://host.docker.internal:8180 -j -r zap-baseline.html
```

- [ ] **Escaneo activo con sesión:** importar en ZAP la colección de `e2e/postman/`, agregar la cabecera
      `Authorization: Bearer <token>` y correr el *Active Scan* con un usuario de cada rol. El token dura 8 h.
- [ ] **Casos SEC-01 a SEC-11** del plan de pruebas, con Burp Suite o la colección de Postman.
- [ ] Corregir cada alerta, o justificarla por escrito.
- [ ] Actualizar el plan de pruebas: el comando apunta a `5173` y debe apuntar a `8180`; anotar los resultados en la sección 11.

**Se espera** una alerta Media por la CSP, que hoy solo trae `frame-ancestors 'none'`. Al ampliarla hay que permitir Google Maps.

**Listo cuando:** 0 alertas Altas, las demás corregidas o justificadas, y 11 de 11 casos SEC pasan.

## Paso 4. Carga con JMeter

Recrear antes el entorno del paso 2, para no medir con lo que dejó ZAP.

- [ ] Guardar el plan en `e2e/carga/pedidos.jmx`: login, crear pedido, listar pedidos y ver detalle.
- [ ] Correrlo sin interfaz con 10, 25 y 50 usuarios simultáneos, 5 minutos cada uno:
      `jmeter -n -t e2e/carga/pedidos.jmx -l resultados.jtl -e -o reporte-carga`
- [ ] Anotar el tiempo del 95 % de las peticiones (p95), peticiones por segundo, % de errores y el equipo usado.
- [ ] Comprobar que ningún camión quedó sobrecargado (debe dar 0 filas):

```sql
SELECT r.id_ruta FROM ruta r JOIN vehiculo v ON v.placa_vehiculo = r.placa_vehiculo_ruta
WHERE r.peso_ocupado_kg_ruta > v.capacidad_peso_kg_vehiculo OR r.volumen_ocupado_m3_ruta > v.capacidad_volumen_m3_vehiculo;
```

**A tener en cuenta:**

- **Login:** 100 cada 15 min por IP. Cada usuario entra una vez y reutiliza su token.
- **Cotizaciones:** 30 cada 15 min por empresa. El guion crea pedidos directamente.
- **Flota:** la semilla trae 6 camiones aprobados. Hay que repartir los pedidos en muchas fechas y contar aparte las respuestas
  409 «No hay un camión disponible», que son una regla del negocio y no un fallo.
- **Cuello de botella probable:** los pedidos se consolidan de uno en uno (`serializar`), así que crear pedidos debería ser lo
  primero en volverse lento.

**Metas:** 0 errores 5xx, 0 camiones sobrecargados y, con 10 usuarios, p95 de crear pedido por debajo de 3 s (RNF-02). Con 25 y
50 solo se mide y se explica.

**Límite de la prueba:** el mismo equipo hace de servidor y de generador de carga, y no se usa Google Maps. Sirve para encontrar
cuellos de botella y comparar cambios, no para afirmar cuántos usuarios soporta producción.

## Fuera de este plan

Carga contra un servidor real, HTTPS y dominio. La prueba de usabilidad con personas está en pausa.
