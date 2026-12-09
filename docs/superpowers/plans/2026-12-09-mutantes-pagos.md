# Plan: matar los mutantes sobrevivientes de pagos y cancelación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** subir el mutation score de `backend/src/pagos` y la cancelación de pedidos del 81,7 % a 90 % o más, con tests que fallen si se rompe el aislamiento entre empresas, la validación de tarjetas, la cancelación o los pagos.

**Architecture:** solo se agregan o amplían tests en `backend/tests/`. El código de producción está bien; si un test nuevo destapa un bug real, se arregla en la misma tarea y se dice en el commit. Cada test se prueba "en rojo" aplicando a mano el mutante que debe matar.

**Tech Stack:** Vitest, supertest, Prisma (BD `<POSTGRES_DB>_test`), Stryker (`npm run mutacion`).

**Spec:** resultado de la primera corrida de Stryker (2026-12-09): 508 mutantes, 85 sobrevivieron. Reporte local en `backend/reports/mutation/index.html`. El código está en `src/pagos/*.ts` y en `src/core/pedidos/cancelacion*.ts`.

## Global Constraints

- Reglas de `CLAUDE.md`: rama propia desde `main` (`test/mutantes-pagos`), un commit por tarea, formato `test(backend): …` en español y minúscula, PR con auto-merge.
- Funciones ≤ 30 líneas, salvo dentro de `*.test.ts`, donde no hay límite por `it`. Un `describe` también es una función: si pasa de 30 líneas, el test nuevo va en un `describe` aparte. Sin `any` y cero warnings (`npm run lint`).
- Los tests corren en serie contra una BD compartida: nada de `fileParallelism`. El estado se crea en cada test o en `beforeEach`.
- No se cambian mensajes de error ni rutas de la API.

## Cómo probar que un test mata su mutante (paso "rojo")

Cada tarea dice qué línea mutar. El procedimiento:

1. Edita la línea de `src/` como indica el mutante.
2. Corre el test con `npx vitest run tests/<archivo> -t "<nombre>"`. Debe fallar.
3. Revierte con `git checkout -- src/`. El test debe volver a pasar.

## Mutantes que se aceptan (no se matan)

Son equivalentes, o matarlos no protege nada. Se dejan anotados en el reporte final:

- `tarjetas.service.ts:19` `acc + …` → `acc - …`: da la suma negada, y `-s % 10 === 0` vale igual que `s % 10 === 0`.
- `tarjetas.service.ts:44` `tokenizar({})`: la pasarela simulada no usa los datos.
- `tarjetas.routes.ts:19,23` y `liquidaciones.routes.ts:14` `"/"` → `""`: en un `Router` de Express significan lo mismo.
- `cancelacion.service.ts:24`, el filtro de la última parada con `horaReal`. **No es equivalente: es un hueco aceptado.** Sin el filtro, en una ruta ya iniciada las horas estimadas se recalcularían desde la salida y no desde la última recogida real. Afecta solo las horas mostradas, no el dinero.
- `cancelacion.service.ts:56,57` (`?.`), `:60` `if (!cargo)` y `:74` `if (true)`. El `horasDeRecogida([])` del `:57` no es equivalente, porque cambia el porcentaje del cargo: lo mata el test "se calcula desde la hora estimada de recogida" (revisión final). En el `:60`, si se quita la guarda, la comprobación del `:72` lanza el mismo 409; en el `:74`, nunca hay un pedido sin ruta.
- `liquidaciones.service.ts:17` y `:57` (`?.`), `:67` `.catch(() => undefined)` y `:14` `select: { camion: {} }`. El último falla al compilar con los tipos de Prisma, y Stryker lo cuenta porque no corre `tsc`.

Agregados al ejecutar (2026-12-09, segunda corrida): `cancelacion.service.ts:33` `else if (true)` (si la ruta no está abierta,
`horario` siempre existe), `cobros.service.ts:42` `estado: {}` (una factura ya pagada se rechaza al cobrar y solo queda un log),
`liquidaciones.service.ts:30,31` `ruta: {}` y `transportista: {}` (en un `include` de Prisma, `{}` trae todos los campos),
y `:59` el texto del log. (El separador del detalle del correo, `:56`, lo mata un test agregado después de la revisión final.)

## Review Focus

1. **Dos empresas con tarjetas a la vez.** Ninguna acción de una empresa cambia las tarjetas de otra: ni listar, ni marcar la predeterminada, ni borrar, ni registrar la primera.
2. **Cancelar con otras facturas en la BD.** Solo se anula o cambia la factura del pedido cancelado.
3. **Dos rutas del mismo transportista.** El cobro, la liquidación y el pago de una ruta no tocan la otra.
4. **Carrera entre cancelar y recoger.** Si el conductor recoge la carga mientras se cancela, el pedido queda recogido y la respuesta es 409.
5. **Transportista sin correo, o correo que falla.** El pago queda hecho y no se intenta mandar un correo a `null`.

Cada punto tiene su test en la tarea que corresponde: 1 → Tarea 1, 2 y 4 → Tarea 2, 3 → Tareas 3 y 4, 5 → Tarea 4.

---

### Task 1: Tarjetas, validación y aislamiento entre empresas

**Files:**
- Test: `backend/tests/tarjetas.test.ts`

**Interfaces:**
- Consumes: los helpers de la cabecera del archivo, `registrar(cuerpo, token?)` y `listar(token?)`, y las constantes `VISA` y `MASTER`.
- Produces: nada que usen otras tareas.

- [ ] **Step 1: Ampliar el test "marca, Luhn y vencimiento"**

```ts
expect(luhnValido("79927398713")).toBe(true);      // mata d > 9 → d >= 9 (tiene 9 sin duplicar)
expect(marcaDe("6034")).toBeNull();                 // mata AMEX /^3[47]/ → /3[47]/
```

- [ ] **Step 2: Test nuevo `it("número y CVV solo con dígitos de principio a fin; mensajes de zod", …)`**

```ts
for (const numero of ["x4242424242424242", "4242424242424242x", "42424242424242424242"]) {
  const r = await registrar({ ...VISA, numero });
  expect(r.body).toMatchObject({ error: "Datos inválidos", detalles: [{ message: "Número de tarjeta inválido" }] });
}
for (const cvv of ["x123", "123x", "12345"]) {
  expect((await registrar({ ...VISA, cvv })).body).toMatchObject({ error: "Datos inválidos", detalles: [{ message: "CVV inválido" }] });
}
```

Mata: los 4 mutantes de regex y los 2 de mensaje vacío de `tarjetas.routes.ts:10,13`.

- [ ] **Step 3: Test nuevo `it("dos empresas: listar, predeterminar, borrar y registrar la primera no cruzan datos", …)`**

Escenario: la empresa A registra `VISA` y luego `MASTER`. La empresa B (`crearEmpresa(app)`) registra `VISA`.

- `listar(B)` tiene 1 tarjeta, predeterminada. Mata `count({ where: {} })` en `:44`.
- `listar(A)` tiene 2 tarjetas, y ninguna es de B. Mata `findMany({ where: {} })` en `:39`.
- A marca `MASTER` como predeterminada: la tarjeta de B sigue predeterminada. Mata `updateMany({ where: {} })` en `:61`.
- A borra `MASTER`, que es la predeterminada: B sigue con su tarjeta predeterminada y la `VISA` de A pasa a serlo. Mata el `findFirst` sin filtro en `:73`. Para que el mutante elija la de B, B debe registrar su tarjeta después que A.
- Borrar en A una tarjeta que no existe devuelve `{ error: "Tarjeta no encontrada" }`. Mata el mensaje vacío en `:54`.

- [ ] **Step 4: Test nuevo `it("orden: primero la predeterminada y luego de la más nueva a la más vieja; borrar una no predeterminada no cambia la predeterminada", …)`**

Registra 3 tarjetas: `VISA` (queda predeterminada), `MASTER` y otra `VISA`.
- `listar()` devuelve `[visa1, visa2, master]` por id. Mata los dos mutantes de `orden` en `:36`.
- Borra `master`: `visa1` sigue siendo la única predeterminada. Mata `if (!t.predeterminada) return` → `if (false)` en `:72`.

- [ ] **Step 5: Correr el archivo y hacer los rojos**

Corre `npx vitest run tests/tarjetas.test.ts`: todo pasa. Haz el rojo de al menos 3 mutantes: el regex `^` en `routes:10`, el `where: {}` en `service:61` y el `if (false)` en `service:72`.

- [ ] **Step 6: Commit**

```bash
git add backend/tests/tarjetas.test.ts
git commit -m "test(backend): aislamiento entre empresas y validación de tarjetas"
```

---

### Task 2: Cancelación, facturas, horario de la ruta y carrera con la recogida

**Files:**
- Test: `backend/tests/cancelacion.test.ts`

**Interfaces:**
- Consumes: `crear(extra?)`, `cancelar(id, token?)`, `pedido(id)` y `paradasDe(id)` del propio archivo; `cerrarRuta(rutaId, ahora)`; `fechaEnDias(n)` de `helpers.ts`.
- Produces: nada.

- [ ] **Step 1: Ampliar el test unitario de `cargoCancelacion`**

```ts
const recogido = { estimada: null, real: new Date() };
expect(cargoCancelacion({ estado: "ASIGNADO", precio: 1000, fechaRecogida, rutaIniciada: false, recogida: recogido }, ahora)).toBeNull();
```

Mata `porcentaje === null ? …` → `false ? …` en `cancelacion.ts:35`.

- [ ] **Step 2: Test nuevo `it("gratis con factura emitida: la anula sin cobrar y no toca las facturas de otros pedidos", …)`**

- `x = await crear()`, luego `cerrarRuta(x.rutaId, new Date())`. Su factura queda EMITIDA.
- `y = await crear({ fechaRecogida: fechaEnDias(6) })`, luego `cerrarRuta(y.rutaId, new Date())`. Si `cerrarRuta` rechaza una ruta a 6 días, crea la factura de `y` con `prisma.factura.create(datosFactura(y.id, precio, new Date()))`.
- Espía `console.error` y cancela `y`. Comprueba:
  - `cargo` es `{ porcentaje: 0, monto: 0 }`.
  - La factura de `y` queda ANULADA. Mata `data: {}` en `:45`.
  - La factura de `x` sigue EMITIDA. Mata `where: {}` en `:45`.
  - `console.error` no se llamó. Mata `if (facturaId !== null)` → `if (true)` en `:84`.

- [ ] **Step 3: Test nuevo `it("ruta cerrada: al cancelar un pedido se recalcula la llegada; si era el único, la ruta queda CANCELADA", …)`**

- Parte A: `a = crear()`, `b = crear(cercano)`, cierra la ruta y guarda `antes = ruta.llegadaEstimada`. Cancela `b`: la nueva `llegadaEstimada` es menor que `antes`. Mata los mutantes de `:25`, `:33` y `:34`.
- Parte B: `c = crear({ fechaRecogida: fechaEnDias(3) })`, solo en su ruta. Cierra la ruta y cancela `c`: la ruta queda `CANCELADA`. Mata `:23` y `:29`.

- [ ] **Step 4: Test nuevo `it("si el conductor recoge mientras se cancela, el pedido queda recogido y responde 409", …)`**

- `a = crear()`, cierra su ruta y toma `viejo = await prisma.pedido.findUniqueOrThrow({ where: { id: a.id }, include: { ruta: true } })`.
- El conductor recoge: `POST /pedidos/:id/recogida` → 204.
- `vi.spyOn(prisma.pedido, "findUniqueOrThrow").mockImplementation(...)`: devuelve `viejo` solo cuando `args.include?.ruta` es `true`, y en cualquier otro caso llama al método original. Restáuralo en `finally`.
- Cancela `a`: responde 409 con `"La carga ya fue recogida: el pedido no se puede cancelar"`, y `pedido(a.id).estado` sigue siendo el de recogido (no `CANCELADO`). Mata `count !== 1` → `false` en `:72` y `estado: {}` en `:70`.

- [ ] **Step 5: En `pagos.test.ts`, el test "cancelar un pedido con la factura ya pagada → 409": comprobar el mensaje**

```ts
expect(r.body).toEqual({ error: "El pedido ya está pagado: no se puede cancelar" });
```

Mata el mensaje vacío en `cancelacion.service.ts:43`.

- [ ] **Step 6: Correr y hacer los rojos**

Corre `npx vitest run tests/cancelacion.test.ts tests/pagos.test.ts`: todo pasa. Haz el rojo de `:45` `where: {}`, de `:72` `if (false)` y de `:23` `if (false)`.

- [ ] **Step 7: Commit**

```bash
git add backend/tests/cancelacion.test.ts backend/tests/pagos.test.ts
git commit -m "test(backend): cancelación no toca otras facturas y resiste la recogida simultánea"
```

---

### Task 3: Cobros, solo la ruta completada y con la tarjeta predeterminada

**Files:**
- Test: `backend/tests/pagos.test.ts`

**Interfaces:**
- Consumes: `cerrado()`, `completar(id)`, `factura(id)`, `usarPasarela` y `pasarelaSimulada` del archivo; `cobrarRutaCompletada(rutaId)` de `src/pagos/cobros.service.ts`.
- Produces: nada.

- [ ] **Step 1: Test nuevo `it("completar una ruta cobra solo sus facturas; una ruta sin completar o inexistente no cobra", …)`**

- `p1 = await cerrado()`. Para `p2`, crea un pedido con `nuevoPedido({ fechaRecogida: fechaEnDias(3) })` y cierra su ruta (`cerrarRuta`); queda en otra ruta.
- `await cobrarRutaCompletada(p2.rutaId)` → la factura de `p2` sigue EMITIDA. Mata `if (false)` en `:41`.
- `await expect(cobrarRutaCompletada(999_999)).resolves.toBeUndefined()`. Mata `ruta.estado` sin `?.` en `:41`.
- `completar(p1.id)` → la factura de `p1` queda PAGADA y la de `p2` sigue EMITIDA. Mata los 4 mutantes de `where` en `:42`.

- [ ] **Step 2: Test nuevo `it("cobra a la tarjeta predeterminada aunque no sea la primera", …)`**

- Pon `predeterminada: false` a la tarjeta de `conTarjeta` (`4242`). Crea otra con `prisma.tarjeta.create`: `MASTERCARD`, `ultimos4: "0005"`, `token: "tok_pred"`, `predeterminada: true`.
- Espía la pasarela con `usarPasarela({ ...pasarelaSimulada, cobrar: vi.fn(pasarelaSimulada.cobrar) })`.
- Cierra la ruta y completa el pedido. Comprueba:
  - `factura(id).pago.metodo` es `"MASTERCARD •••• 0005"`.
  - El espía se llamó con `expect.objectContaining({ token: "tok_pred" })`.
  - `pago.referencia` cumple `/^SIM-/`. Mata los 3 mutantes de `cobros:10` y el de `pasarela.ts:19`.

- [ ] **Step 3: Correr y hacer los rojos**

Corre `npx vitest run tests/pagos.test.ts`: todo pasa. Haz el rojo de `:41` `if (false)` y de `:10` `where: {}`.

- [ ] **Step 4: Commit**

```bash
git add backend/tests/pagos.test.ts
git commit -m "test(backend): el cobro solo toca la ruta completada y usa la tarjeta predeterminada"
```

---

### Task 4: Liquidaciones, separación por ruta, una transferencia por transportista y aviso por correo

**Files:**
- Test: `backend/tests/liquidaciones.test.ts`

**Interfaces:**
- Consumes: `rutaCompletada()`, `listar(token, query?)`, `pagar(cuerpo?, token?)` y `darCuenta()` del archivo, más `enviarCorreo`, que ya está mockeado.
- Produces: `rutaCompletada(extra?: Record<string, unknown>)`, que pasa `extra` a `nuevoPedido(extra)`. Es un cambio compatible.

- [ ] **Step 1: Ampliar `rutaCompletada` con `extra` opcional**

Así se pueden crear dos rutas del mismo transportista en días distintos: `rutaCompletada()` y `rutaCompletada({ fechaRecogida: fechaEnDias(3) })`.

- [ ] **Step 2: Test nuevo `it("dos rutas: cada liquidación suma solo sus facturas y una ruta sin completar no se liquida", …)`**

- Crea `r1 = rutaCompletada()` y `r2 = rutaCompletada({ fechaRecogida: fechaEnDias(3) })`. Crea además un pedido a 4 días con la ruta cerrada, sin completar.
- Para cada `rK`, `listar(plataforma)` trae una liquidación con `bruto` igual a la suma de `factura.subtotal` de sus pedidos (léela con Prisma). Mata los mutantes de `:15`.
- La ruta sin completar no tiene liquidación. Mata `:25`.
- Cada fila trae `placa`, `fechaRuta` (string ISO) y `transportista: { id, nombre, tieneCuenta: false }`. Mata `:30`, `:31` y `:37` (la parte `false`).
- El orden es `[r2, r1]` por id descendente. Mata `orderBy: {}` en `:45`.

- [ ] **Step 3: Test nuevo `it("paga ambas en una sola transferencia por transportista, con el monto sumado, y avisa con el detalle", …)`**

- Usa `darCuenta()` y crea `r1` y `r2`. Espía la pasarela con `transferir: vi.fn(pasarelaSimulada.transferir)`.
- `pagar()` devuelve `{ pagadas: 2, total: neto1 + neto2 }`. `transferir` se llamó 1 vez, con `{ transportistaId, monto: neto1 + neto2, cuenta: "9601234567" }`. Mata `:83` y `:67`.
- `listar(plataforma)` muestra las dos con `estado: "PAGADA"` y `fecha` como string; antes de pagar, `fecha` era `null`. Mata `:39`.
- `enviarCorreo` se llamó con un objeto que cumple:
  - `asunto: "Te pagamos tus liquidaciones"`;
  - `texto` contiene `terminada en 4567` y una línea `Ruta R-${rutaId con 4 dígitos}: RD$ ${neto.toFixed(2)}` por cada ruta.

  Mata `:56`, `:57` y `:59`.
- Con `?estado=PAGADA`, `listar` trae 2; con `?estado=PENDIENTE`, 0. Mata `liquidaciones.routes.ts:18`.

- [ ] **Step 4: Test nuevo `it("pagar solo una deja la otra pendiente; sin correo no se avisa; si el correo falla el pago queda", …)`**

- Usa `darCuenta()` y crea `r1` y `r2`. `pagar({ ids: [idDeR1] })`: r1 queda PAGADA y r2 sigue PENDIENTE. Mata los 2 mutantes de `where` en `:70`.
- Pon `correo: null` al transportista, `vi.mocked(enviarCorreo).mockClear()` y `pagar()`: r2 queda PAGADA y `enviarCorreo` no se llamó. Mata `if (false)` en `:55`.
- Con una ruta nueva y `enviarCorreo.mockRejectedValueOnce(new Error("smtp"))`, `pagar()` sigue respondiendo 200 y la liquidación queda PAGADA. Cubre el `.catch` de `:59`.

- [ ] **Step 5: Correr y hacer los rojos**

Corre `npx vitest run tests/liquidaciones.test.ts`: todo pasa. Haz el rojo de `:15` `where: {}`, de `:83` `if (false)` y de `:70` `where: {}`.

- [ ] **Step 6: Commit**

```bash
git add backend/tests/liquidaciones.test.ts
git commit -m "test(backend): liquidaciones separadas por ruta, una transferencia por transportista y aviso"
```

---

### Task 5: Volver a medir y subir el umbral

**Files:**
- Modify: `backend/stryker.config.mjs` (`thresholds.break`)
- Modify: `docs/plan-de-pruebas.md` (el párrafo de Stryker, en "Calidad continua")

- [ ] **Step 1: Suite completa y lint**

Corre `cd backend && npm run lint && npm test`. Todo debe pasar, con cobertura ≥ 80 %.

- [ ] **Step 2: Correr Stryker**

Corre `cd backend && npm run mutacion`. Tarda unas 2 h 20 min, porque es la primera corrida con el archivo incremental. Si no se espera, se deja corriendo con `caffeinate -i -w <pid>`.

Resultado esperado: score ≥ 90 %, con solo los mutantes de la lista "que se aceptan" y los que no cubra ningún test (`NoCoverage`).

- [ ] **Step 3: Si sobrevive alguno no listado**

Agrega su test en la tarea del archivo que corresponda, o justifícalo y súmalo a la lista de aceptados en este plan.

- [ ] **Step 4: Subir el umbral y documentar**

- En `stryker.config.mjs`, pon `break` en el score obtenido menos 3 puntos, redondeado hacia abajo. Actualiza también el comentario.
- En `docs/plan-de-pruebas.md`, agrega la segunda corrida con su fecha, el score, los detectados y los sobrevivientes.

- [ ] **Step 5: Verificar, commit y PR**

```bash
./scripts/verificar.sh
git add backend/stryker.config.mjs docs/plan-de-pruebas.md
git commit -m "test(backend): mutation score de pagos y cancelación a <score> %"
gh pr create --fill --base main && gh pr merge --auto --rebase
```
