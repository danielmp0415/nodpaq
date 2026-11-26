import { beforeEach, expect, it } from "vitest";
import { listarIncidencias, listarTiposIncidencia, reportarIncidencia, resolverIncidencia } from "./incidencias";
import { cuerpos, simularApi } from "../test/fetch";

let mock: ReturnType<typeof simularApi>;
beforeEach(() => {
  mock = simularApi({
    "GET /incidencias": { cuerpo: [] }, "POST /incidencias": { status: 201, cuerpo: {} },
    "PATCH /incidencias/4": { cuerpo: {} }, "GET /tipos-incidencia": { cuerpo: [{ id: 1, nombre: "Avería" }] },
  });
});

it("listarIncidencias manda ?abiertas solo si se pide", async () => {
  await listarIncidencias();
  await listarIncidencias(true);
  const urls = mock.mock.calls.map(([u]) => u);
  expect(urls[0]).toMatch(/\/incidencias$/);
  expect(urls[1]).toMatch(/\/incidencias\?abiertas=true$/);
});

it("reportarIncidencia hace POST con el cuerpo", async () => {
  const nueva = { pedidoId: 1, tipoId: 2, detalle: "Llanta ponchada", requiereReasignacion: false };
  await reportarIncidencia(nueva);
  expect(cuerpos(mock, "/incidencias")[0]).toEqual(nueva);
});

it("resolverIncidencia hace PATCH con resuelta y la nota opcional", async () => {
  await resolverIncidencia(4, "Listo");
  await resolverIncidencia(4);
  expect(cuerpos(mock, "/incidencias/4")).toEqual([{ resuelta: true, nota: "Listo" }, { resuelta: true }]);
});

it("listarTiposIncidencia devuelve los tipos", async () => {
  expect(await listarTiposIncidencia()).toEqual([{ id: 1, nombre: "Avería" }]);
});
