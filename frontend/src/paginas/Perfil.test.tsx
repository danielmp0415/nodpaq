import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PerfilDTO, Rol } from "../api/tipos";
import { cuerpos, perfilFalso } from "../test/fetch";
import { montarConApi } from "../test/montar";
import { panelDeRol } from "../sesion/sesion";

const empresa: PerfilDTO["organizacion"] = {
  tipo: "EMPRESA", id: 1, nombre: "Distribuidora Ozama, SRL", rnc: "1-31-45678-9", contacto: "Carla Méndez", correo: "ops@ozama.do", estado: "ACTIVA",
};
const transportista: PerfilDTO["organizacion"] = {
  tipo: "TRANSPORTISTA", id: 2, nombre: "Transporte Cibao", rnc: "1-01-00000-1", contacto: "Luis", correo: "t@cibao.do", provincia: "Santiago", direccion: "Calle 1", estado: "APROBADO",
};

type Api = Parameters<typeof montarConApi>[0]["api"];
const montar = (rol: Rol, perfil: Partial<PerfilDTO>, api: Api = {}) => montarConApi({ rol, ruta: `${panelDeRol(rol)}/perfil`, perfil, api });
const sesionViva = () => expect(localStorage.getItem("token")).not.toBeNull();

describe("Perfil (10, 10b–10d, 14, C2, 10u)", () => {
  it("empresa edita el teléfono, ve 'Cambios guardados' y el RNC no es editable", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, {
      "PATCH /perfil": { cuerpo: perfilFalso("ADMIN_CLIENTE", { organizacion: empresa, telefono: "809-555-0142" }) },
    });
    const rnc = await screen.findByLabelText<HTMLInputElement>("RNC");
    expect(rnc.readOnly).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Razón social").readOnly).toBe(true);
    await userEvent.type(screen.getByLabelText("Teléfono"), "809-555-0142");
    await userEvent.clear(screen.getByLabelText("Correo de contacto"));
    await userEvent.type(screen.getByLabelText("Correo de contacto"), "nuevo@ozama.do");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Cambios guardados")).toBeTruthy();
    expect(cuerpos(fetchMock, "/perfil").at(-1)).toEqual({
      nombre: "Usuario de prueba", telefono: "809-555-0142", organizacion: { contacto: "Carla Méndez", correo: "nuevo@ozama.do" },
    });
  });

  it("al cambiar el nombre se actualiza la barra lateral", async () => {
    montar("CLIENTE", { organizacion: empresa }, {
      "PATCH /perfil": { cuerpo: perfilFalso("CLIENTE", { nombre: "Ana Pérez", organizacion: empresa }) },
    });
    const nombre = await screen.findByLabelText("Nombre");
    await userEvent.clear(nombre);
    await userEvent.type(nombre, "Ana Pérez");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await within(screen.getByRole("complementary")).findByText("Ana Pérez")).toBeTruthy();
  });

  it("contraseña actual errónea (401) muestra el error junto al campo y NO cierra la sesión", async () => {
    const { router } = montar("ADMIN_CLIENTE", { organizacion: empresa }, {
      "PATCH /perfil/password": { status: 401, cuerpo: { error: "La contraseña actual no es correcta" } },
    });
    await userEvent.type(await screen.findByLabelText("Contraseña actual"), "mala");
    await userEvent.type(screen.getByLabelText("Nueva contraseña"), "nueva12345");
    await userEvent.type(screen.getByLabelText("Confirmar nueva contraseña"), "nueva12345");
    await userEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));
    const actual = screen.getByLabelText("Contraseña actual");
    await waitFor(() => expect(actual.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByText("La contraseña actual no es correcta")).toBeTruthy();
    sesionViva();
    expect(router.state.location.pathname).toBe("/empresa/perfil");
  });

  it("si la nueva y la confirmación son distintas no se envía", async () => {
    const { fetchMock } = montar("CONDUCTOR", { organizacion: transportista });
    await userEvent.type(await screen.findByLabelText("Contraseña actual"), "actual123");
    await userEvent.type(screen.getByLabelText("Nueva contraseña"), "nueva12345");
    await userEvent.type(screen.getByLabelText("Confirmar nueva contraseña"), "otra12345");
    await userEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));
    expect(await screen.findByText("Las contraseñas no coinciden")).toBeTruthy();
    expect(cuerpos(fetchMock, "/perfil/password")).toHaveLength(0);
  });

  it("cambiar la contraseña guarda el token nuevo y avisa 'Contraseña actualizada'", async () => {
    montar("ADMIN_PLATAFORMA", {}, { "PATCH /perfil/password": { cuerpo: { token: "token-nuevo" } } });
    await userEvent.type(await screen.findByLabelText("Contraseña actual"), "actual123");
    await userEvent.type(screen.getByLabelText("Nueva contraseña"), "nueva12345");
    await userEvent.type(screen.getByLabelText("Confirmar nueva contraseña"), "nueva12345");
    await userEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));
    expect(await screen.findByText("Contraseña actualizada")).toBeTruthy();
    expect(localStorage.getItem("token")).toBe("token-nuevo");
    expect(screen.getByLabelText<HTMLInputElement>("Contraseña actual").value).toBe("");
  });

  it("activar dos pasos pide la contraseña, llama a PATCH /perfil/dos-pasos y muestra el interruptor encendido", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, { "PATCH /perfil/dos-pasos": { status: 204 } });
    const interruptor = await screen.findByRole("switch", { name: "Verificación en dos pasos" });
    expect(interruptor.getAttribute("aria-checked")).toBe("false");
    await userEvent.click(interruptor);
    const modal = screen.getByRole("dialog", { name: "Activar verificación en dos pasos" });
    expect(within(modal).getByText("Al iniciar sesión te enviaremos un código a prueba@ejemplo.com")).toBeTruthy();
    await userEvent.type(within(modal).getByLabelText("Contraseña"), "secreta123");
    await userEvent.click(within(modal).getByRole("button", { name: "Activar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(interruptor.getAttribute("aria-checked")).toBe("true");
    expect(cuerpos(fetchMock, "/perfil/dos-pasos")).toEqual([{ activo: true, password: "secreta123" }]);
  });

  it("desactivar dos pasos avisa de los dispositivos recordados", async () => {
    montar("ADMIN_TRANSPORTISTA", { organizacion: transportista, dosPasosActivo: true });
    await userEvent.click(await screen.findByRole("switch", { name: "Verificación en dos pasos" }));
    const modal = screen.getByRole("dialog", { name: "Desactivar verificación en dos pasos" });
    expect(within(modal).getByText("Los dispositivos recordados tendrán que volver a pedir el código")).toBeTruthy();
    await userEvent.click(within(modal).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("contraseña errónea al activar dos pasos (401) muestra el error en el modal y no cierra la sesión", async () => {
    montar("ADMIN_CLIENTE", { organizacion: empresa }, {
      "PATCH /perfil/dos-pasos": { status: 401, cuerpo: { error: "Contraseña incorrecta" } },
    });
    await userEvent.click(await screen.findByRole("switch", { name: "Verificación en dos pasos" }));
    const modal = screen.getByRole("dialog");
    await userEvent.type(within(modal).getByLabelText("Contraseña"), "mala");
    await userEvent.click(within(modal).getByRole("button", { name: "Activar" }));
    expect(await within(modal).findByText("Contraseña incorrecta")).toBeTruthy();
    sesionViva();
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
  });

  it("CLIENTE y CONDUCTOR no ven campos editables de la organización", async () => {
    montar("CLIENTE", { organizacion: empresa, sucursal: { id: 2, nombre: "Santiago" } });
    expect(await screen.findByText("Santiago")).toBeTruthy();
    expect(screen.getByText("Distribuidora Ozama, SRL", { selector: "dd" })).toBeTruthy();
    expect(screen.queryByLabelText("Correo de contacto")).toBeNull();
    expect(screen.queryByLabelText("RNC")).toBeNull();
  });

  it("el conductor ve su cédula y licencia y no edita el transportista", async () => {
    montar("CONDUCTOR", { organizacion: transportista, conductor: { cedula: "001-1234567-8", licencia: "L-998" } });
    expect(await screen.findByText("001-1234567-8")).toBeTruthy();
    expect(screen.getByText("L-998")).toBeTruthy();
    expect(screen.queryByLabelText("Persona de contacto")).toBeNull();
  });

  it("el transportista edita contacto, correo, provincia y dirección; ve documento y estado", async () => {
    const { fetchMock } = montar("ADMIN_TRANSPORTISTA", { organizacion: transportista }, {
      "PATCH /perfil": { cuerpo: perfilFalso("ADMIN_TRANSPORTISTA", { organizacion: transportista }) },
    });
    expect((await screen.findByLabelText<HTMLInputElement>("Documento (RNC)")).readOnly).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Estado").value).toBe("APROBADO");
    await userEvent.clear(screen.getByLabelText("Provincia"));
    await userEvent.type(screen.getByLabelText("Provincia"), "Puerto Plata");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Cambios guardados")).toBeTruthy();
    expect(cuerpos(fetchMock, "/perfil").at(-1)?.organizacion).toEqual({ contacto: "Luis", correo: "t@cibao.do", provincia: "Puerto Plata", direccion: "Calle 1" });
  });

  it("un error al guardar se muestra en el formulario", async () => {
    montar("ADMIN_PLATAFORMA", {}, { "PATCH /perfil": { status: 400, cuerpo: { error: "Datos inválidos" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Datos inválidos")).toBeTruthy();
  });
});
