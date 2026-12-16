# Paneles por mes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gráfico de barras de 12 meses con pestañas (Pedidos | Rutas | Ingresos) y dona de pedidos por estado en los paneles de plataforma, cliente y en Ganancias del transportista; clic en una barra filtra las cifras del mes.

**Architecture:** El backend de `/panel/plataforma` y `/panel/empresa` acepta `?mes=AAAA-MM` y devuelve una `serie` de 12 meses más `pedidosPorEstado` del mes. El frontend guarda el mes en la URL (`?mes=`), pide el panel de ese mes y dibuja con Recharts dos componentes compartidos. Ganancias arma su serie en el navegador a partir de `GET /liquidaciones`.

**Tech Stack:** Express + Prisma + zod (backend, vitest + supertest), React 19 + react-router + Recharts 3 (frontend, vitest + Testing Library).

**Spec:** `docs/superpowers/specs/2026-12-16-paneles-por-mes-design.md`

## Global Constraints

- ESLint: funciones ≤ 30 líneas, complejidad ≤ 10, anidación ≤ 3, ≤ 3 parámetros, sin `any`, cero warnings. Cobertura ≥ 80 %.
- Commits: `tipo(alcance): descripción en español, en minúscula`; `git add` por nombre; push de la rama tras cada commit; **no abrir PR hasta el final** (skill `subir-a-github`).
- Mes = `[día 1 00:00 local, día 1 del mes siguiente)`; serie = 12 meses que terminan en el **mes actual**, sin huecos (0).
- `?mes` inválido (no `AAAA-MM`, mes 00/13) o futuro → 400. Sin `?mes` → mes actual.
- Cifras del momento no cambian con `?mes`: `pedidosActivos`, `enRuta`, `asignados`, `enTransito`, `porCobrar`, `porPagarTransportistas`, pendientes, `rutasDeHoy`, `proximaRecogida`, `recientes`, `ocupacion*`.
- Rótulos: cifra del mes nombra el mes ("COMISIÓN DE OCTUBRE"); "Ahorro generado"/"Ahorro acumulado" llevan "(histórico)".
- Colores: vino solo en el nav; en gráficos amarillo de marca a distintas intensidades y neutros (`var(--color-marca-amarillo-*)`, `var(--color-neutral-*)`); probar modo oscuro a ojo.
- Zona: backend hora local del servidor (`inicioDeMes`); frontend `diaLocal` (`America/Santo_Domingo`).

## Review Focus

- Mes de enero: la serie cruza el año (dic del año anterior → ene). Test en Task 1.
- Mes sin datos elegido: rótulos dicen el mes y las cifras 0, la dona muestra "Sin pedidos en X" en vez de un círculo vacío. Test en Task 4.
- Refresco automático cada minuto (`useRecargarCada`) con un mes pasado elegido: sigue en ese mes. Test en Task 5.
- `?mes=` basura en la URL del navegador (`?mes=hola`): el frontend la ignora y usa el mes actual (no manda 400 al backend). Test en Task 4 (`useMes`).
- Ruta programada para el mes siguiente: no suma a la comisión de este mes. Test en Task 2.

---

### Task 1: Utilidades de mes en el backend

**Files:**
- Create: `backend/src/lib/meses.ts`
- Test: `backend/tests/meses.test.ts`

**Interfaces:**
- Produces:
  - `esquemaMes: z.ZodType<string>` — `AAAA-MM`, mes 01–12, no posterior al mes actual (al momento de validar).
  - `claveMes(d: Date): string` — `AAAA-MM` en hora local.
  - `rangoDeMes(mes: string): { gte: Date; lt: Date }`.
  - `ultimos12(ahora: Date): string[]` — 12 claves, la más vieja primero, la última = mes de `ahora`.
  - `porMes<T>(filas: T[], fecha: (f: T) => Date, valor: (f: T) => number, meses: string[]): number[]` — suma por mes, alineado a `meses`, 0 si no hay.

- [ ] **Step 1: Write the failing tests** (`meses.test.ts`)

```ts
expect(ultimos12(new Date(2026, 0, 10))).toEqual(["2025-02", /* … */ "2025-12", "2026-01"]); // cruza el año, length 12
expect(rangoDeMes("2026-12")).toEqual({ gte: new Date(2026, 11, 1), lt: new Date(2027, 0, 1) });
expect(claveMes(new Date(2026, 9, 31, 23, 59))).toBe("2026-10");
expect(porMes([{ f: new Date(2026, 9, 3), v: 5 }, { f: new Date(2026, 9, 20), v: 2 }], (x) => x.f, (x) => x.v, ["2026-09", "2026-10"])).toEqual([0, 7]);
for (const malo of ["2026-13", "2026-00", "26-10", "hola", "2999-01"]) expect(esquemaMes.safeParse(malo).success).toBe(false);
expect(esquemaMes.safeParse(claveMes(new Date())).success).toBe(true);
```

- [ ] **Step 2:** `cd backend && npx vitest run tests/meses.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar en `meses.ts` (fechas con `new Date(y, m - 1, 1)`, igual que `inicioDeMes`).
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(backend): utilidades para agrupar y validar meses`.

### Task 2: Panel de plataforma por mes

**Files:**
- Modify: `backend/src/core/panel/panel.service.ts` (`finanzasDePlataforma`, `pedidosDePlataforma`, `panelPlataforma`)
- Modify: `backend/src/core/panel/panel.routes.ts`
- Test: `backend/tests/panel.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `panelPlataforma(mes?: string, ahora = new Date())` — sigue devolviendo todo lo de hoy y además:
  - `serie: { mes: string; pedidos: number; rutas: number; comision: number; cobrado: number }[]` (12)
  - `pedidosPorEstado: { estado: string; n: number }[]` — pedidos con `creadoEn` en el mes elegido (solo estados con n > 0).
  - `comisionMes`, `cobradoMes`, `cobrosMes` del mes elegido, acotados con `rangoDeMes`.
- Ruta: `consulta = z.object({ mes: esquemaMes.optional() })`; `panelPlataforma(consulta.parse(req.query).mes)` (el `ZodError` ya responde 400 como en las otras rutas).

- [ ] **Step 1: Failing tests** en `describe("GET /panel/plataforma")`:
  - `"?mes= mueve las cifras del mes y no las del momento"`: liquidación con `comision: 10` en ruta de `fechaSalida` del mes pasado y otra con `comision: 7` en ruta del mes siguiente; pago APROBADO de 300 el mes pasado. `GET ?mes=<mes pasado>` → `comisionMes: 10, cobradoMes: 300, cobrosMes: 1`; sin `?mes` → `comisionMes` no incluye el 7; `pedidosActivos` igual en las dos respuestas.
  - `"la serie tiene 12 meses con ceros"`: sin datos → `serie.length === 12`, `serie[11].mes === claveMes(new Date())`, todos los números 0, `pedidosPorEstado: []`.
  - `"serie y dona cuentan pedidos y rutas del mes"`: con el escenario del test grande existente, `serie[11]` trae `pedidos: 3`, `rutas: 2`, y `pedidosPorEstado` suma 3.
  - `"?mes inválido o futuro → 400"`: `?mes=2026-13` y `?mes=2999-01` → 400.
  - Ajustar `"sin datos → ceros y nulos"` (`toEqual`) con `serie` y `pedidosPorEstado: []`.
- [ ] **Step 2:** `npx vitest run tests/panel.test.ts` → FAIL.
- [ ] **Step 3:** Implementar. Series: una consulta `findMany` por fuente en `[inicio del mes más viejo, fin del actual)` seleccionando solo fecha y monto (`pedido.creadoEn`, `ruta.fechaSalida`, `liquidacion` con `ruta.fechaSalida` + `comision`, `pago.fecha` + `monto` con `estado: "APROBADO"`) y `porMes`. Comentario `// shortcut: agrupa en JS las filas de 12 meses; con decenas de miles, agrupar en SQL (date_trunc)`. Dona: `prisma.pedido.groupBy({ by: ["estado"], where: { creadoEn: rangoDeMes(mes) }, _count: true })`. Extraer funciones para respetar ≤ 30 líneas.
- [ ] **Step 4:** PASS + `npm run lint`.
- [ ] **Step 5:** Commit `feat(backend): panel de plataforma por mes con serie de 12 meses`.

### Task 3: Panel de empresa por mes

**Files:**
- Modify: `backend/src/core/panel/panel.service.ts` (`agregados`, `panelEmpresa`, `datosDeEmpresa`), `panel.routes.ts`
- Test: `backend/tests/panel.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `panelEmpresa(u: UsuarioSesion, mes?: string, ahora = new Date())`, que además devuelve:
  - `serie: { mes: string; pedidos: number; gasto: number; ahorro: number }[]` (12, solo pedidos de `filtroPedidos(u)`, sin cancelados en gasto/ahorro; los cancelados sí cuentan en `pedidos`)
  - `pedidosPorEstado: { estado: string; n: number }[]` del mes elegido, dentro de `filtroPedidos(u)`
  - `gastoMes`, `ahorroMes` y `porSucursal[].gastoMes/ahorroMes` del mes elegido (`agregados` recibe `rangoDeMes(mes)` en vez de `desde`).
- Ruta `/panel/empresa` igual que Task 2.

- [ ] **Step 1: Failing tests:** pedido con `creadoEn` movido al mes pasado → `?mes=<pasado>` trae su `gastoMes` y la fila de su sucursal; sin `?mes` no; `CLIENTE` de otra sucursal no lo ve en `serie` ni en `pedidosPorEstado`; `?mes=hola` → 400; actualizar el `toEqual` vacío existente.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (serie con `findMany` + `porMes` como en Task 2). **Step 4:** PASS + lint.
- [ ] **Step 5:** Commit `feat(backend): panel de empresa por mes con serie de 12 meses`.

### Task 4: Componentes de gráfico y mes en la URL

**Files:**
- Modify: `frontend/package.json` (`npm i recharts@^3`)
- Create: `frontend/src/componentes/GraficoMensual.tsx`, `GraficoMensual.module.css`, `GraficoPedidos.tsx`, `frontend/src/lib/useMes.ts`
- Modify: `frontend/src/lib/formato.ts` (`nombreMes` acepta `"AAAA-MM"`; agregar `mesCorto`, moverlo desde `EvolucionCalificaciones.tsx`)
- Test: `frontend/src/componentes/Graficos.test.tsx`, `frontend/src/lib/useMes.test.tsx`

**Interfaces:**
- Produces:
  - `useMes(): { mes: string; esActual: boolean; elegir: (m: string) => void; volver: () => void }` — lee `?mes` con `useSearchParams`; si falta, no es `AAAA-MM` o es futuro, `mes` = mes actual (por `diaLocal`). `volver` borra el parámetro. Conserva los otros parámetros.
  - `type Serie = { clave: string; nombre: string; color: string }`
  - `type Pestana = { id: string; texto: string; series: Serie[]; formato: (n: number) => string }`
  - `GraficoMensual({ datos, pestanas, mes, elegir }: { datos: ({ mes: string } & Record<string, number | string>)[]; pestanas: Pestana[]; mes: string; elegir: (m: string) => void })` — 4 props: agrupar si lint lo pide. Pestañas con `FiltroEstado`-like (`aria-pressed`), ocultas si hay una. Recharts `ResponsiveContainer` + `BarChart`, barra del mes elegido opaca y las demás `fillOpacity 0.4`, `Tooltip` con `formato`. Debajo, botones de mes (`mesCorto`) con `aria-pressed` para teclado. `role="img"` + `aria-label` en el contenedor del gráfico. Expone la pestaña activa con un `children` render-prop o callback `alCambiar?(id)` para que el panel muestre la dona solo en "pedidos".
  - `GraficoPedidos({ porEstado, activos, mes }: { porEstado: { estado: string; n: number }[]; activos: number; mes: string })` — `PieChart` con `innerRadius`, centro "`{activos}` activos", leyenda como lista `<li>{texto del estado} {n}</li>` (textos de estado de `componentes/Insignia` o el mapa de estados que ya usa `Pedidos.tsx`). Vacío → `Sin pedidos en {nombreMes(mes)}`.

- [ ] **Step 1: Failing tests:**
  - `useMes`: con `?mes=2026-10&vista=x` → `mes "2026-10"`, `esActual false`; `?mes=hola` → mes actual; `elegir("2026-09")` deja `vista=x`; `volver()` quita `mes`.
  - `GraficoMensual`: con 2 pestañas muestra botones "Pedidos" y "Ingresos"; con 1 no; clic en botón "oct" llama `elegir("2026-10")`; el botón del mes elegido tiene `aria-pressed="true"`.
  - `GraficoPedidos`: lista "En tránsito 4", centro "12 activos"; vacío → "Sin pedidos en octubre".
  - En jsdom Recharts no mide: en el test, `vi.mock` no; dar tamaño con `ResponsiveContainer` `initialDimension={{ width: 600, height: 240 }}` o stub de `ResizeObserver` en `src/test/` si hace falta.
- [ ] **Step 2:** `cd frontend && npx vitest run src/componentes/Graficos.test.tsx src/lib/useMes.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar. **Step 4:** PASS + `npm run lint` + `npx tsc -b`.
- [ ] **Step 5:** Commit `feat(frontend): gráfico mensual con pestañas, dona de pedidos y mes en la url`.

### Task 5: Panel de plataforma

**Files:**
- Modify: `frontend/src/api/admin.ts` (`PanelPlataformaDTO` + `serie`, `pedidosPorEstado`; `obtenerPanelPlataforma(mes: string)` → `/panel/plataforma?mes=${mes}`)
- Modify: `frontend/src/paginas/plataforma/PanelPlataforma.tsx`
- Test: `frontend/src/paginas/plataforma/Plataforma.test.tsx`

**Interfaces:** Consumes Task 4 (`useMes`, `GraficoMensual`, `GraficoPedidos`) y Task 2 (DTO).

- Pestañas: Pedidos (`pedidos`, entero), Rutas (`rutas`, entero), Ingresos (`comision` "Comisión" + `cobrado` "Cobrado", `moneda`).
- Rótulos: `COMISIÓN DE {MES}`, `COBRADO EN {MES}`, `POR COBRAR A CLIENTES (AHORA)`, `POR PAGAR A TRANSPORTISTAS (AHORA)`, `AHORRO GENERADO (HISTÓRICO)`. Botón "Volver a este mes" si `!esActual`. Texto del encabezado: se actualiza cada minuto (igual).
- `useDatos(() => obtenerPanelPlataforma(mes), [mes])` + `useRecargarCada(recargar, 60_000)`.

- [ ] **Step 1: Failing tests:** fixture `panel` con `serie` (12) y `pedidosPorEstado`; ruta `/plataforma?mes=2026-10` pide `GET /panel/plataforma?mes=2026-10` y muestra "COMISIÓN DE OCTUBRE"; clic en botón de mes "sep" pide `?mes=2026-09`; "Volver a este mes" aparece y lleva al actual; tras `recargar` (avanzar timers 60 s) sigue pidiendo `?mes=2026-10`. Actualizar los tests existentes del panel a la nueva URL (`montarConApi` usa clave `"GET /panel/plataforma?mes=<actual>"`; verificar cómo `test/fetch` empareja query strings y ajustar).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS + lint.
- [ ] **Step 5:** Commit `feat(frontend): panel de plataforma con gráfico por mes`.

### Task 6: Panel de empresa

**Files:**
- Modify: `frontend/src/api/tipos.ts` (`PanelEmpresaDTO`), `frontend/src/api/panel.ts` (`obtenerPanelEmpresa(mes: string)`), `frontend/src/paginas/empresa/PanelEmpresa.tsx`
- Test: `frontend/src/paginas/empresa/PanelEmpresa.test.tsx`

- Pestañas: Pedidos, Ingresos (`gasto` "Gasto" + `ahorro` "Ahorro", `moneda`). Sin Rutas.
- Admin: `GASTO DE {MES}`; tabla por sucursal con encabezados "Gasto de {mes}" / "Ahorro de {mes}". Sucursal (CLIENTE): tarjeta nueva `GASTO DE {MES}` con `Ahorro: …`; `AHORRO ACUMULADO (HISTÓRICO)`.
- `cargar(esAdmin, mes)` agrupa en objeto si pasa de 3 parámetros; deps `[esAdmin, mes]`.

- [ ] **Step 1: Failing tests:** admin con `?mes=2026-10` → "GASTO DE OCTUBRE" y pide `?mes=2026-10`; CLIENTE ve la tarjeta de gasto del mes y "AHORRO ACUMULADO (HISTÓRICO)"; dona visible en la pestaña Pedidos y no en Ingresos.
- [ ] **Step 2–4:** FAIL → implementar → PASS + lint.
- [ ] **Step 5:** Commit `feat(frontend): panel de empresa con gráfico por mes`.

### Task 7: Ganancias del transportista

**Files:**
- Modify: `frontend/src/paginas/transportista/Ganancias.tsx`
- Test: `frontend/src/paginas/transportista/Rutas.test.tsx` (o donde estén los tests de Ganancias; `grep -rn "Ganancias" frontend/src --include=*.test.tsx`)

- Serie en el navegador con `ultimos12` equivalente en frontend (agregar `ultimosMeses(n, hoy)` a `lib/formato.ts` si no existe tras Task 4) y `diaLocal(...).slice(0, 7)`:
  - Rutas: liquidaciones por mes de `fechaRuta` (cuenta).
  - Ingresos: `neto` de PAGADA por mes de `fecha`.
- Tarjetas: `POR COBRAR (AHORA)`, `PAGADO EN {MES}`. Tabla: PAGADA con `fecha` en el mes elegido + todas las PENDIENTE.
- Sin dona (no hay pestaña Pedidos).

- [ ] **Step 1: Failing tests:** con `?mes=2026-10`, una PAGADA de octubre y una de noviembre y una PENDIENTE → "PAGADO EN OCTUBRE" suma solo la de octubre; la tabla muestra la de octubre y la pendiente, no la de noviembre.
- [ ] **Step 2–4:** FAIL → implementar → PASS + lint.
- [ ] **Step 5:** Commit `feat(frontend): ganancias del transportista por mes`.

### Task 8: Verificar y subir

- [ ] `cd frontend && npm test` y `cd backend && npm test` → cobertura ≥ 80 %, todo verde.
- [ ] Revisar a ojo en el navegador (skill `run`): los tres paneles en claro y oscuro, teléfono (≤ 1023 px).
- [ ] `git fetch && git rebase origin/main`; `./scripts/verificar.sh` → `OK: todo funciona`.
- [ ] Skill `subir-a-github`: revisar choques con PRs abiertos; `gh pr create --fill --base main && gh pr merge --auto --rebase`; `gh pr checks --watch`.
