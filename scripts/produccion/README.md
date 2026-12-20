# Producción

El mismo montaje sirve en tu máquina y en un servidor. Solo cambia `.env.production`.

```
navegador ──► [Caddy: HTTPS, solo en servidor] ──► nginx ──► /      app compilada
                                                        └──► /api/  backend ──► PostgreSQL
```

| En `.env.production` | Tu máquina | Servidor |
|---|---|---|
| `FRONTEND_URL` | `http://localhost:8080` | `https://tu-dominio.com` |
| `COMPOSE_PROFILES` | vacío | `https` |

## 1. Crear `.env.production`

```bash
./scripts/produccion/levantar.sh
```

La primera vez no levanta nada: crea `.env.production` en la carpeta `desarrollo/`, con secretos nuevos. El archivo
empieza por punto, así que Finder lo oculta (`Cmd + Shift + .` para verlo). Completa:

- `SMTP_*` y `MAIL_FROM`: un servicio de correo real. Los usuarios reciben ahí sus códigos e invitaciones.
- `GOOGLE_MAPS_API_KEY`: clave del servidor. Vacía, el sistema usa distancias en línea recta.
- `GOOGLE_MAPS_BROWSER_KEY`: clave del navegador, con `FRONTEND_URL/*` en sus referrers permitidos.

Cada instalación tiene el suyo: no lo copies de tu máquina al servidor ni uses el `.env` de desarrollo. Git lo ignora;
guarda una copia en un gestor de contraseñas. Cambiar `POSTGRES_PASSWORD` después no cambia la clave de la BD ya creada.

## 2. Solo en un servidor

1. Un servidor con Docker, el plugin Compose, git y openssl, y un dominio con un registro DNS A hacia su IP.
2. Los puertos 80 y 443 abiertos. Ningún otro servicio puede estar usándolos.
3. En `.env.production`, `FRONTEND_URL=https://tu-dominio.com` y `COMPOSE_PROFILES=https`.

Caddy saca el certificado la primera vez y lo renueva solo.

## 3. Levantar

```bash
./scripts/produccion/levantar.sh          # levanta, o actualiza después de un git pull
./scripts/produccion/levantar.sh stop     # detiene sin borrar datos
docker compose -p carga-prod logs -f      # logs
```

Comprobación: `FRONTEND_URL/api/health` responde `{"status":"ok","database":"connected"}`.

La BD arranca solo con el esquema y los catálogos, sin datos de demo. El primer admin se crea con una copia de
`db/crear-usuario.sql` con tus valores:

```bash
docker compose -p carga-prod -f docker-compose.prod.yml --env-file .env.production exec -T db \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < mi-admin.sql
```

## Logs y panel

`levantar.sh` lo arranca junto con producción; `levantar.sh stop` no lo detiene, porque también muestra desarrollo. A mano:

```bash
docker compose -f docker-compose.observabilidad.yml up -d     # http://localhost:3001
docker compose -f docker-compose.observabilidad.yml down      # con -v borra también los logs guardados
```

Grafana muestra los pedidos y entregas, si los jobs siguen corriendo, las acciones del administrador de la plataforma, las
peticiones por minuto, el tiempo de respuesta (mediana y p95), las rutas más lentas, los errores (backend y navegador aparte) y
los eventos de seguridad con las IP y cuentas que más acumulan, y tiene un buscador. Arriba, en «Copia», se elige la instalación: `carga-prod`, `carga-pruebas`… o `desarrollo`, la de `docker-compose.yml`.
Es independiente: producción funciona igual si está apagado. Usa unos 700 MB de memoria.

- Cada petición tiene un identificador, que va en la cabecera `X-Request-Id` de la respuesta. Pegado en «Buscar», muestra todo lo que pasó en ella.
- Los logs guardan la IP y el número de cuenta (`cliente:12`), no claves, códigos ni tokens. Un error del servidor de correo puede
  incluir la dirección que rechazó. Loki los borra a los 14 días y Docker guarda como mucho 50 MB por servicio.
- El puerto solo se abre en la propia máquina, sin contraseña. En un servidor no lo publiques: `ssh -L 3001:localhost:3001 usuario@servidor`.

## Respaldo

```bash
docker compose -p carga-prod -f docker-compose.prod.yml --env-file .env.production exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > respaldo-$(date +%F).sql
```

Tiene datos personales: guárdalo fuera del repositorio. Las fotos de entrega están aparte, en el volumen `carga-prod_uploads`.
