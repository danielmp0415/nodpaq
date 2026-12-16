import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EmpresaDTO, UsuarioEmpresaDTO } from "../../api/admin";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";

const empresa = (extra: Partial<EmpresaDTO> = {}): EmpresaDTO => ({
  id: 4, nombre: "Ferretería Sur, SRL", nombreComercial: "Ferretería Sur", rnc: "131000001", contacto: "Ana Pérez", correo: "info@fsur.do",
  estado: "ACTIVO", creadoEn: "2026-11-02T12:00:00.000Z", usuarios: 2, sucursales: 1, ...extra,
});
const usuario = (extra: Partial<UsuarioEmpresaDTO> = {}): UsuarioEmpresaDTO => ({
  id: 10, nombre: "Ana Pérez", email: "ana@fsur.do", telefono: null, activo: true, bloqueado: false, rol: "ADMIN_CLIENTE", sucursal: "Principal", ...extra,
});

const sucursales = (id = 4) => ({ [`GET /admin/empresas/${id}/sucursales`]: { cuerpo: [
  { id: 1, nombre: "Principal", provincia: "Santo Domingo", municipio: null, direccion: "Av. Luperón 10", lat: null, lng: null, esPrincipal: true, estado: "ACTIVA", usuarios: 2, pedidosMes: 7 },
] } });

describe("Empresas (plataforma)", () => {
  it("lista activas y suspendidas con contador, busca y enlaza al detalle", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/empresas", api: {
      "GET /admin/empresas": { cuerpo: [empresa(), empresa({ id: 5, nombre: "Colmado Luz", nombreComercial: null, rnc: "131000002", estado: "SUSPENDIDA" })] },
    } });
    expect(await screen.findByText("Ferretería Sur")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activas (1)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver" }).getAttribute("href")).toBe("/plataforma/empresas/4");
    await userEvent.click(screen.getByRole("button", { name: "Suspendidas (1)" }));
    expect(screen.getByText("Colmado Luz")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Buscar empresa"), "ferre");
    expect(screen.getByRole("button", { name: "Suspendidas (0)" })).toBeTruthy();
  });

  it("detalle: suspender pide confirmación y manda SUSPENDIDA", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/empresas/4", api: {
      "GET /admin/empresas": { cuerpo: [empresa()] }, "GET /admin/empresas/4/usuarios": { cuerpo: [usuario()] },
      "PATCH /admin/empresas/4": { status: 204 }, ...sucursales(),
    } });
    await userEvent.click(await screen.findByRole("button", { name: "Suspender empresa" }));
    const filas = within(screen.getByRole("table", { name: "Sucursales de la empresa" })).getAllByRole("row").slice(1);
    expect(filas.map((f) => f.textContent)).toEqual(["PrincipalPrincipalAv. Luperón 10Santo Domingo27"]);
    const modal = within(screen.getByRole("dialog", { name: "Suspender empresa" }));
    expect(modal.getByText(/quienes estén dentro salen al instante/)).toBeTruthy();
    await userEvent.click(modal.getByRole("button", { name: "Suspender" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/admin/empresas/4")).toEqual([{ estado: "SUSPENDIDA" }]));
    expect(await screen.findByText("Ferretería Sur, SRL quedó suspendida")).toBeTruthy();
  });

  it("detalle: una suspendida se reactiva con confirmación; los usuarios se bloquean o desbloquean con confirmación", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/empresas/4", api: {
      "GET /admin/empresas": { cuerpo: [empresa({ estado: "SUSPENDIDA" })] },
      "GET /admin/empresas/4/usuarios": { cuerpo: [usuario(), usuario({ id: 11, nombre: "Rosa", activo: false, bloqueado: true, rol: "CLIENTE", sucursal: "Norte" })] },
      "PATCH /admin/empresas/4": { status: 204 }, "PATCH /admin/empresas/4/usuarios/10": { status: 204 }, "PATCH /admin/empresas/4/usuarios/11": { status: 204 }, ...sucursales(),
    } });
    expect(await screen.findByText("SUSPENDIDA")).toBeTruthy();
    const tabla = within(screen.getByRole("table", { name: "Usuarios de la empresa" }));
    expect(tabla.getByText("BLOQUEADO")).toBeTruthy();
    expect(tabla.getByText("Sucursal Norte")).toBeTruthy();
    await userEvent.click(tabla.getByRole("button", { name: "Bloquear" }));
    expect(cuerpos(fetchMock, "/admin/empresas/4/usuarios/10")).toEqual([]); // espera la confirmación
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Bloquear" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/admin/empresas/4/usuarios/10")).toEqual([{ activo: false }]));
    await userEvent.click(tabla.getByRole("button", { name: "Activar" }));
    expect(cuerpos(fetchMock, "/admin/empresas/4/usuarios/11")).toEqual([]); // bloqueada: también confirma
    const desbloquear = within(await screen.findByRole("dialog", { name: "Desbloquear usuario" }));
    await userEvent.click(desbloquear.getByRole("button", { name: "Activar" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/admin/empresas/4/usuarios/11")).toEqual([{ activo: true }]));
    await userEvent.click(screen.getByRole("button", { name: "Reactivar empresa" }));
    expect(cuerpos(fetchMock, "/admin/empresas/4")).toEqual([]); // espera la confirmación
    const reactivar = within(await screen.findByRole("dialog", { name: "Reactivar empresa" }));
    expect(reactivar.getByText(/cada uno como estaba/)).toBeTruthy();
    await userEvent.click(reactivar.getByRole("button", { name: "Reactivar" }));
    await waitFor(() => expect(cuerpos(fetchMock, "/admin/empresas/4")).toEqual([{ estado: "ACTIVO" }]));
  });

  it("detalle de una empresa que no existe", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/empresas/99", api: {
      "GET /admin/empresas": { cuerpo: [empresa()] }, "GET /admin/empresas/99/usuarios": { cuerpo: [] }, ...sucursales(99),
    } });
    expect(await screen.findByText("Empresa no encontrada")).toBeTruthy();
  });
});
