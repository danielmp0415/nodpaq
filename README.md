# Carga compartida

[English](#english) · [Español](#español)

## English

Web B2B platform that connects companies that need to move freight with independent
carriers, and consolidates orders from different companies into the same truck when
their routes allow it, splitting the trip's cost among them.
Working prototype for a degree project. More context (in Spanish) in
[`docs/descripcion-sistema.md`](docs/descripcion-sistema.md).

### Stack

| Part | Technology |
|------|------------|
| Backend | Node.js, Express 5, Prisma, TypeScript (`backend/`) |
| Frontend | React 19, Vite, React Router, TypeScript (`frontend/`) |
| Database | PostgreSQL 16 (`db/`) |
| Maps and routing | Google Maps (Distance Matrix, Directions, Maps JS) |
| Testing | Vitest (unit), Playwright (E2E, `e2e/`), axe-core (accessibility) |

### Requirements

- Docker Desktop (running)
- Node.js 22 and npm, only to run lint/tests outside Docker
- Google Maps keys (server and browser) and a test SMTP server (e.g. Mailtrap)

### Run in development

```bash
cp .env.example .env          # fill in keys and secrets
./scripts/desarrollo/levantar.sh
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3000/health
- Grafana (logs): http://localhost:3001 · Stop it: `docker compose -f docker-compose.observabilidad.yml stop`
- Logs: `docker compose logs -f` · Stop without deleting data: `docker compose stop`

The database is created on first start from `db/init/` with demo data. Every demo
account uses the password `demo1234` (see `db/init/02_plataforma_logistica_seed.sql`).
Sign in with the email or the username (e.g. `mrodriguez`). To get every email in your own inbox, see `db/correos-demo.sql`.

Browse the database with Prisma Studio at http://localhost:5555 (`levantar.sh` starts it; `./scripts/desarrollo/db-ui.sh` restarts it if closed).
Export, share and reset data: [`db/README.md`](db/README.md).

### Testing and quality

```bash
cd backend  && npm run lint && npm test   # same in frontend/
cd e2e      && npm test                   # E2E: uses ports 3100/5174 and a separate <db>_e2e database
cd e2e      && npm run postman            # API tests (Postman collection with Newman); HTML report in e2e/postman/reporte/
cd e2e      && npm run mediciones         # response times and Lighthouse; report in e2e/mediciones/reporte/
./scripts/verificar.sh                    # what CI runs: builds, starts Docker and checks /health
cd backend  && npm run mutacion           # mutation testing (Stryker) of payments and cancellation; slow, not in CI
```

ESLint requires zero warnings (functions ≤ 30 lines, complexity ≤ 10, no `any`, …) and
minimum coverage is 80 %.

### Production (local or server)

Same setup on your machine (http://localhost:8080, alongside development) or on a server with a domain and automatic HTTPS. Own database, no demo data:

```bash
./scripts/produccion/levantar.sh          # first run creates .env.production; fill it in and run again
```

Server setup, first admin and backups: [`scripts/produccion/README.md`](scripts/produccion/README.md).

### Structure

```
backend/    API (src/core by domain, routing, payments, notifications) and tests
frontend/   React SPA (src/paginas by role)
db/         SQL schema, seed data and templates
e2e/        end-to-end Playwright tests
docs/       requirements, plans and test plan (in Spanish)
scripts/    start, verify and database utilities
```

### Architecture

Modular monolith: one backend with two separate modules, **Core** and **Routing**, behind nginx with PostgreSQL, all in
Docker. Diagrams in [`docs/arquitectura.md`](docs/arquitectura.md) (Spanish). The microservices-on-AWS design is now
future work (decision of 2026-12-14): seven separate services that keep working when one fails is a project of its own.
See the Spanish section for details.

### Contributing

Branches `feat/…`, `fix/…`, `docs/…` from `main`; everything goes in through a PR with green CI.
Commits: `type(scope): lowercase description` (descriptions in Spanish). Details in [`CLAUDE.md`](CLAUDE.md).

## Español

Plataforma web B2B que conecta empresas que necesitan mover carga con transportistas
independientes, y consolida pedidos de distintas empresas en un mismo camión cuando
sus rutas lo permiten, repartiendo el costo del viaje entre ellos.
Prototipo funcional de proyecto de grado. Más contexto en
[`docs/descripcion-sistema.md`](docs/descripcion-sistema.md).

### Stack

| Parte | Tecnología |
|-------|------------|
| Backend | Node.js, Express 5, Prisma, TypeScript (`backend/`) |
| Frontend | React 19, Vite, React Router, TypeScript (`frontend/`) |
| Base de datos | PostgreSQL 16 (`db/`) |
| Mapas y rutas | Google Maps (Distance Matrix, Directions, Maps JS) |
| Pruebas | Vitest (unitarias), Playwright (E2E, `e2e/`), axe-core (accesibilidad) |

### Requisitos

- Docker Desktop (abierto)
- Node.js 22 y npm, solo para correr lint/tests fuera de Docker
- Claves de Google Maps (servidor y navegador) y un SMTP de pruebas (p. ej. Mailtrap)

### Levantar en desarrollo

```bash
cp .env.example .env          # completar claves y secretos
./scripts/desarrollo/levantar.sh
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3000/health
- Grafana (logs): http://localhost:3001 · Detenerlo: `docker compose -f docker-compose.observabilidad.yml stop`
- Logs: `docker compose logs -f` · Detener sin borrar datos: `docker compose stop`

La BD se crea la primera vez desde `db/init/` con datos de demo. Todas las cuentas de
demo usan la clave `demo1234` (ver `db/init/02_plataforma_logistica_seed.sql`).
Se entra con el correo o el usuario (p. ej. `mrodriguez`). Para recibir todos los correos en tu buzón, ver `db/correos-demo.sql`.

Ver la BD con Prisma Studio en http://localhost:5555 (lo levanta `levantar.sh`; `./scripts/desarrollo/db-ui.sh` lo vuelve a levantar si se cerró).
Exportar, compartir y reiniciar datos: [`db/README.md`](db/README.md).

### Pruebas y calidad

```bash
cd backend  && npm run lint && npm test   # igual en frontend/
cd e2e      && npm test                   # E2E: usa puertos 3100/5174 y una BD <db>_e2e aparte
cd e2e      && npm run postman            # pruebas de API (colección de Postman con Newman); reporte HTML en e2e/postman/reporte/
cd e2e      && npm run mediciones         # tiempos de respuesta y Lighthouse; reporte en e2e/mediciones/reporte/
./scripts/verificar.sh                    # lo que corre la CI: compila, levanta Docker y revisa /health
cd backend  && npm run mutacion           # mutation testing (Stryker) de pagos y cancelación; lento, no va en la CI
```

ESLint exige cero warnings (funciones ≤ 30 líneas, complejidad ≤ 10, sin `any`, …) y la
cobertura mínima es 80 %.

### Producción (local o servidor)

El mismo montaje sirve en tu máquina (http://localhost:8080, junto a desarrollo) o en un servidor con dominio y HTTPS automático. BD propia, sin datos de demo:

```bash
./scripts/produccion/levantar.sh          # la primera vez crea .env.production; complétalo y repite
```

Servidor, primer admin y respaldos: [`scripts/produccion/README.md`](scripts/produccion/README.md).

### Estructura

```
backend/    API (src/core por dominio, ruteo, pagos, notificaciones) y tests
frontend/   SPA en React (src/paginas por rol)
db/         esquema SQL, datos semilla y plantillas
e2e/        pruebas Playwright de punta a punta
docs/       requerimientos, planes y plan de pruebas
scripts/    levantar, verificar y utilidades de BD
```

### Arquitectura

Monolito modular: un solo backend con dos módulos separados, **Core** (empresas, usuarios, pedidos, pagos) y **Ruteo**
(consolidación, distancias, precios), detrás de nginx y con PostgreSQL, todo en Docker. Diagramas, UML y modelo de
seguridad en [`docs/arquitectura.md`](docs/arquitectura.md); el modelo de datos, en
[`docs/diccionario-de-datos.md`](docs/diccionario-de-datos.md).

> **Cambio de alcance (14/12/2026): microservicios y AWS pasan a trabajo futuro.** El Word planteaba diseñar la plataforma
> completa como siete microservicios desplegados en AWS. Se decidió no construirla en este proyecto: serían siete
> aplicaciones separadas, y lograr que cada parte siga funcionando aunque otra se caiga (colas, reintentos, datos repartidos
> entre servicios) es un proyecto en sí mismo. La plataforma se queda como monolito modular en un servidor con Docker. Los
> diagramas de microservicios y de AWS no se borraron: quedan en `docs/arquitectura.md` (secciones 2 y 5) como hoja de ruta,
> y el monolito ya tiene las fronteras para separarlos sin reescribirlo. Pendiente: aprobarlo con el asesor y registrarlo
> como solicitud de cambio en el Word (4.5.1, 4.5.4, 6.2.2, el objetivo específico de la arquitectura y el Anexo 10.10). Plan
> en [`docs/superpowers/plans/2026-12-14-cierre-cronograma.md`](docs/superpowers/plans/2026-12-14-cierre-cronograma.md).

### Contribuir

Ramas `feat/…`, `fix/…`, `docs/…` desde `main`; todo entra por PR con la CI en verde.
Commits: `tipo(alcance): descripción en minúscula`. Detalle en [`CLAUDE.md`](CLAUDE.md).
