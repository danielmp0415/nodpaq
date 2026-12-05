# Carga compartida

Plataforma web B2B que conecta empresas que necesitan mover carga con transportistas
independientes, y consolida pedidos de distintas empresas en un mismo camión cuando
sus rutas lo permiten, repartiendo el costo del viaje entre ellos.
Prototipo funcional de proyecto de grado. Más contexto en
[`docs/descripcion-sistema.md`](docs/descripcion-sistema.md).

## Stack

| Parte | Tecnología |
|-------|------------|
| Backend | Node.js, Express 5, Prisma, TypeScript (`backend/`) |
| Frontend | React 19, Vite, React Router, TypeScript (`frontend/`) |
| Base de datos | PostgreSQL 16 (`db/`) |
| Mapas y rutas | Google Maps (Distance Matrix, Directions, Maps JS) |
| Pruebas | Vitest (unitarias), Playwright (E2E, `e2e/`) |

## Requisitos

- Docker Desktop (abierto)
- Node.js 22 y npm, solo para correr lint/tests fuera de Docker
- Claves de Google Maps (servidor y navegador) y un SMTP de pruebas (p. ej. Mailtrap)

## Levantar en desarrollo

```bash
cp .env.example .env          # completar claves y secretos
./scripts/desarrollo/levantar.sh
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3000/health
- Logs: `docker compose logs -f` · Detener sin borrar datos: `docker compose stop`

La BD se crea la primera vez desde `db/init/` con datos de demo. Todas las cuentas de
demo usan la clave `demo1234` (ver `db/init/02_plataforma_logistica_seed.sql`).

Ver la BD con Prisma Studio: `./scripts/desarrollo/db-ui.sh` (http://localhost:5555).
Exportar, compartir y reiniciar datos: [`db/README.md`](db/README.md).

## Pruebas y calidad

```bash
cd backend  && npm run lint && npm test   # igual en frontend/
cd e2e      && npm test                   # E2E: usa puertos 3100/5174 y una BD <db>_e2e aparte
./scripts/verificar.sh                    # lo que corre la CI: compila, levanta Docker y revisa /health
```

ESLint exige cero warnings (funciones ≤ 30 líneas, complejidad ≤ 10, sin `any`, …) y la
cobertura mínima es 80 %.

## Producción local

Corre junto a desarrollo sin chocar (frontend :8080, backend :3001), con su propia BD sin datos de demo:

```bash
cp produccion.env.example .env.production
./scripts/produccion/levantar.sh          # ... stop para detener
```

Crear el primer admin: ver [`db/README.md`](db/README.md#producción-convive-con-desarrollo).

## Estructura

```
backend/    API (src/core por dominio, ruteo, pagos, notificaciones) y tests
frontend/   SPA en React (src/paginas por rol)
db/         esquema SQL, datos semilla y plantillas
e2e/        pruebas Playwright de punta a punta
docs/       requerimientos, planes y plan de pruebas
scripts/    levantar, verificar y utilidades de BD
```

## Contribuir

Ramas `feat/…`, `fix/…`, `docs/…` desde `main`; todo entra por PR con la CI en verde.
Commits: `tipo(alcance): descripción en minúscula`. Detalle en [`CLAUDE.md`](CLAUDE.md).
