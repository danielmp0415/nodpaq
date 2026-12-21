import { beforeEach, describe, expect, it, vi } from "vitest";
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
const sesionViva = () => expect(localStorage.getItem("rol")).not.toBeNull();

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

  it("cambiar la contraseña mantiene la sesión y avisa 'Contraseña actualizada'", async () => {
    montar("ADMIN_PLATAFORMA", {}, { "PATCH /perfil/password": { status: 204 } });
    await userEvent.type(await screen.findByLabelText("Contraseña actual"), "actual123");
    await userEvent.type(screen.getByLabelText("Nueva contraseña"), "nueva12345");
    expect((await screen.findByText(/Seguridad:/, {}, { timeout: 5000 })).textContent).toMatch(/débil|Aceptable|Buena|fuerte/i); // medidor de fuerza
    await userEvent.type(screen.getByLabelText("Confirmar nueva contraseña"), "nueva12345");
    await userEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));
    expect(await screen.findByText("Contraseña actualizada")).toBeTruthy();
    expect(screen.queryByText(/Seguridad:/)).toBeNull(); // al limpiar los campos se va el medidor
    sesionViva();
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

  const visa = { id: 1, marca: "VISA", ultimos4: "4242", mes: 8, anio: 2029, titular: "Carla Méndez", predeterminada: true };
  const master = { id: 2, marca: "MASTERCARD", ultimos4: "4444", mes: 3, anio: 2028, titular: "Carla Méndez", predeterminada: false };

  it("empresa ve sus tarjetas, cambia la predeterminada y elimina una", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, {
      "GET /tarjetas": { cuerpo: [visa, master] },
      "PATCH /tarjetas/2/predeterminada": { cuerpo: [{ ...master, predeterminada: true }, { ...visa, predeterminada: false }] },
      "DELETE /tarjetas/1": { cuerpo: [master] },
    });
    expect(await screen.findByText("Visa •••• 4242")).toBeTruthy();
    expect(screen.getByText("PREDETERMINADA")).toBeTruthy();
    expect(screen.getByText("Carla Méndez · Vence 03/28")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Hacer predeterminada" }));
    expect(await screen.findByText("Tarjeta predeterminada cambiada")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Eliminar Visa •••• 4242" }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Eliminar tarjeta" })).getByRole("button", { name: "Eliminar" }));
    expect(await screen.findByText("Tarjeta eliminada")).toBeTruthy();
    const metodos = fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${String(url).replace(/^.*:\d+/, "")}`);
    expect(metodos).toEqual(expect.arrayContaining(["PATCH /tarjetas/2/predeterminada", "DELETE /tarjetas/1"]));
  });

  it("eliminar pide confirmación y cancelar no borra nada", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, { "GET /tarjetas": { cuerpo: [visa, master] } });
    await userEvent.click(await screen.findByRole("button", { name: "Eliminar Visa •••• 4242" }));
    const modal = screen.getByRole("dialog", { name: "Eliminar tarjeta" });
    expect(within(modal).getByText(/Los cobros irán a la tarjeta más reciente/)).toBeTruthy();
    await userEvent.click(within(modal).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
  });

  it("mientras una acción espera respuesta, los botones de las tarjetas quedan desactivados", async () => {
    let responder: (r: Response) => void = () => {};
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, { "GET /tarjetas": { cuerpo: [visa, master] } });
    const normal = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url, init) => (init?.method === "PATCH" ? new Promise<Response>((r) => { responder = r; }) : normal(url, init)));
    await userEvent.click(await screen.findByRole("button", { name: "Hacer predeterminada" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Hacer predeterminada" }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Eliminar Visa •••• 4242" }).disabled).toBe(true);
    responder(new Response(JSON.stringify([{ ...master, predeterminada: true }, { ...visa, predeterminada: false }]), { status: 200, headers: { "Content-Type": "application/json" } }));
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>("button", { name: "Eliminar Visa •••• 4242" }).disabled).toBe(false));
  });

  it("empresa sin tarjetas ve el aviso y agrega una; vencimiento mal escrito no se envía", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, {
      "GET /tarjetas": { cuerpo: [] },
      "POST /tarjetas": { status: 201, cuerpo: visa },
    });
    expect(await screen.findByText(/No tienes tarjetas/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Agregar tarjeta" }));
    const modal = screen.getByRole("dialog", { name: "Agregar tarjeta" });
    await userEvent.type(within(modal).getByLabelText("Nombre en la tarjeta"), "Carla Méndez");
    await userEvent.type(within(modal).getByLabelText("Número de tarjeta"), "4242 4242 4242 4242");
    await userEvent.type(within(modal).getByLabelText("Vencimiento (MM/AA)"), "13/29");
    await userEvent.type(within(modal).getByLabelText("CVV"), "123");
    await userEvent.click(within(modal).getByRole("button", { name: "Agregar" }));
    expect(await within(modal).findByText("Escribe el vencimiento como MM/AA")).toBeTruthy();
    expect(cuerpos(fetchMock, "/tarjetas")).toEqual([]);
    await userEvent.clear(within(modal).getByLabelText("Vencimiento (MM/AA)"));
    await userEvent.type(within(modal).getByLabelText("Vencimiento (MM/AA)"), "08/29");
    await userEvent.click(within(modal).getByRole("button", { name: "Agregar" }));
    expect(await screen.findByText("Tarjeta agregada")).toBeTruthy();
    expect(cuerpos(fetchMock, "/tarjetas")).toEqual([{ titular: "Carla Méndez", numero: "4242 4242 4242 4242", mes: 8, anio: 2029, cvv: "123" }]);
  });

  it("el operador (CLIENTE) y el transportista no ven métodos de pago", async () => {
    montar("CLIENTE", { organizacion: empresa });
    await screen.findByLabelText("Nombre");
    expect(screen.queryByRole("heading", { name: "Métodos de pago" })).toBeNull();
  });

  it("transportista registra su cuenta bancaria con su contraseña; una contraseña errónea no cierra la sesión", async () => {
    const conCuenta = { ...transportista, cuentaBancaria: { banco: "Banreservas", tipo: "AHORROS" as const, titular: "Transporte Cibao", ultimos4: "4567" } };
    const { fetchMock } = montar("ADMIN_TRANSPORTISTA", { organizacion: transportista }, {
      "PUT /perfil/cuenta-bancaria": { cuerpo: perfilFalso("ADMIN_TRANSPORTISTA", { organizacion: conCuenta }) },
    });
    expect(await screen.findByText(/Registra la cuenta a la que te pagaremos/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Métodos de pago" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Banco"), "Banreservas");
    await userEvent.selectOptions(screen.getByLabelText("Tipo de cuenta"), "AHORROS");
    await userEvent.type(screen.getByLabelText("Número de cuenta"), "9601234567");
    await userEvent.type(screen.getByLabelText("Titular de la cuenta"), "Transporte Cibao");
    await userEvent.type(screen.getByLabelText("Tu contraseña (para confirmar)"), "demo1234");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cuenta" }));
    expect(await screen.findByText("Cuenta bancaria guardada")).toBeTruthy();
    expect(screen.getByText("Pagamos a Banreservas · cuenta ahorros terminada en 4567.")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Nuevo número de cuenta").value).toBe("");
    expect(cuerpos(fetchMock, "/perfil/cuenta-bancaria")).toEqual([
      { banco: "Banreservas", tipo: "AHORROS", numero: "9601234567", titular: "Transporte Cibao", password: "demo1234" },
    ]);
  });

  it("cuenta bancaria con contraseña errónea (401) muestra el error y la sesión sigue", async () => {
    montar("ADMIN_TRANSPORTISTA", { organizacion: transportista }, {
      "PUT /perfil/cuenta-bancaria": { status: 401, cuerpo: { error: "Contraseña incorrecta" } },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Guardar cuenta" }));
    expect(await screen.findByText("Contraseña incorrecta")).toBeTruthy();
    sesionViva();
  });
});

describe("Perfil: actividad de la cuenta y sesiones (Tarea 8)", () => {
  const actividad = [
    { tipo: "LOGIN", en: "2026-12-17T14:05:00Z", navegador: "Chrome · macOS" },
    { tipo: "LOGIN_FALLIDO", en: "2026-12-17T14:04:00Z", navegador: "Safari · iOS" },
  ];

  it("lista la actividad reciente con el navegador", async () => {
    montar("CONDUCTOR", {}, { "GET /perfil/actividad": { cuerpo: actividad } });
    const lista = await screen.findByRole("list", { name: "Actividad reciente" });
    const filas = within(lista).getAllByRole("listitem");
    expect(filas[0].textContent).toContain("Inicio de sesión");
    expect(filas[0].textContent).toContain("Chrome · macOS");
    expect(filas[1].textContent).toContain("Intento fallido de inicio de sesión");
  });

  it("muestra 5 por página", async () => {
    const filas = Array.from({ length: 6 }, (_, i) => ({ tipo: "LOGIN", en: "2026-12-17T14:05:00Z", navegador: `Navegador ${i + 1}` }));
    montar("CONDUCTOR", {}, { "GET /perfil/actividad": { cuerpo: filas } });
    const lista = await screen.findByRole("list", { name: "Actividad reciente" });
    expect(within(lista).getAllByRole("listitem")).toHaveLength(5);
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(within(lista).getAllByRole("listitem").map((f) => f.textContent)).toEqual([expect.stringContaining("Navegador 6")]);
  });

  it("cerrar las demás sesiones avisa, mantiene esta y recarga la actividad", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, {
      "GET /perfil/actividad": { cuerpo: actividad }, "POST /perfil/sesiones/cerrar-otras": { status: 204 },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Cerrar las demás sesiones" }));
    const modal = screen.getByRole("dialog");
    await userEvent.type(within(modal).getByLabelText("Contraseña"), "secreta123");
    await userEvent.click(within(modal).getByRole("button", { name: "Cerrar sesiones" }));
    expect(await screen.findByText("Se cerraron las demás sesiones")).toBeTruthy();
    expect(cuerpos(fetchMock, "/perfil/sesiones/cerrar-otras")).toEqual([{ password: "secreta123" }]);
    sesionViva();
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/perfil/actividad"))).toHaveLength(2));
  });

  it("si la actividad no carga, el resto del perfil sigue", async () => {
    montar("CLIENTE", {});
    expect(await screen.findByText("No se pudo cargar la actividad.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cerrar las demás sesiones" })).toBeTruthy();
  });
});

describe("Perfil: logo de la empresa (Tarea 11)", () => {
  const conLogo = { ...empresa, logo: true };
  const archivo = (bytes: number, tipo = "image/png") => new File([new Uint8Array(bytes)], "logo.png", { type: tipo });
  const crear = vi.fn(() => "blob:logo");
  beforeEach(() => vi.stubGlobal("URL", class extends URL { static createObjectURL = crear; static revokeObjectURL = vi.fn(); }));

  it("el AC sube un logo (va como archivo) y lo ve; uno de más de 1 MB no se envía", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: empresa }, { "PUT /perfil/logo": { status: 204 }, "GET /perfil/logo": { cuerpo: "png" } });
    const campo = await screen.findByLabelText("Subir logo");
    await userEvent.upload(campo, archivo(2 * 1024 * 1024));
    expect(await screen.findByText("El logo debe ser JPG o PNG de hasta 1 MB")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
    await userEvent.upload(campo, archivo(500));
    await waitFor(() => expect(fetchMock.mock.calls.find(([url, init]) => url.endsWith("/perfil/logo") && init?.method === "PUT")?.[1]?.body).toBeInstanceOf(FormData));
    expect(await screen.findByText("Logo actualizado")).toBeTruthy();
  });

  it("con logo lo muestra y se puede quitar", async () => {
    const { fetchMock } = montar("ADMIN_CLIENTE", { organizacion: conLogo }, { "GET /perfil/logo": { cuerpo: "png" }, "DELETE /perfil/logo": { status: 204 } });
    expect(await screen.findByRole("img", { name: "Logo de Distribuidora Ozama, SRL" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Quitar logo" }));
    expect(await screen.findByText("Logo quitado")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith("/perfil/logo") && init?.method === "DELETE")).toBe(true);
  });

  it("el usuario de sucursal no puede cambiarlo", async () => {
    montar("CLIENTE", { organizacion: conLogo });
    await screen.findByRole("heading", { name: "Perfil" });
    expect(screen.queryByLabelText("Subir logo")).toBeNull();
  });
});
