import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cuerpos, jwtFalso, perfilFalso, simularApi } from "../../test/fetch";
import { montarSinSesion } from "../../test/montar";

const escribir = async (campos: Record<string, string>) => {
  for (const [etiqueta, valor] of Object.entries(campos)) await userEvent.type(screen.getByLabelText(etiqueta), valor);
};

const aceptar = () => userEvent.click(screen.getByLabelText(/Acepto los/));
const acceso = { "Tu nombre": "Carla", Correo: "c@d.com", Contraseña: "secreta123", "Confirmar contraseña": "secreta123" };
const empresa = { "Razón social": "Ozama, SRL", RNC: "101010101", "Persona de contacto": "Carla", "Correo de la empresa": "e@o.com" };

describe("Registro", () => {
  it("registro de empresa crea ADMIN_CLIENTE con sucursal principal y entra al panel", async () => {
    const mock = simularApi({
      "POST /auth/registro/empresa": { status: 201, cuerpo: { token: jwtFalso("ADMIN_CLIENTE"), rol: "ADMIN_CLIENTE" } },
      "GET /perfil": { cuerpo: perfilFalso("ADMIN_CLIENTE") },
    });
    const router = montarSinSesion("/registro");
    await escribir({ ...empresa, "Nombre de la sucursal": "Principal", Provincia: "Santo Domingo", Dirección: "Calle 1", ...acceso });
    await aceptar();
    await userEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa"));
    expect(cuerpos(mock, "/auth/registro/empresa")[0]).toMatchObject({
      razonSocial: "Ozama, SRL", rnc: "101010101", correoEmpresa: "e@o.com", nombreUsuario: "Carla", email: "c@d.com",
      sucursal: { nombre: "Principal", provincia: "Santo Domingo", direccion: "Calle 1" }, aceptaTerminos: true,
    });
  });

  it("contraseñas distintas no se envían", async () => {
    const mock = simularApi({});
    montarSinSesion("/registro");
    await escribir({ ...acceso, "Confirmar contraseña": "otra" });
    await userEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByText("Las contraseñas no coinciden")).toBeTruthy();
    expect(mock).not.toHaveBeenCalled();
  });

  it("sin aceptar los términos no se envía y lo explica; el enlace abre los términos", async () => {
    const mock = simularApi({});
    montarSinSesion("/registro");
    await escribir(acceso);
    await userEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByText("Debes aceptar los términos y condiciones para crear la cuenta")).toBeTruthy();
    expect(mock).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "términos y condiciones" }).getAttribute("href")).toBe("/terminos");
    expect(screen.getByRole("link", { name: "política de privacidad" }).getAttribute("href")).toBe("/privacidad");
  });

  it("Mostrar contraseña revela ambos campos; el logo lleva a la página principal", async () => {
    simularApi({});
    const router = montarSinSesion("/registro");
    const campos = ["Contraseña", "Confirmar contraseña"].map((e) => screen.getByLabelText<HTMLInputElement>(e));
    expect(campos.map((c) => c.type)).toEqual(["password", "password"]);
    await userEvent.click(screen.getByLabelText("Mostrar contraseña"));
    expect(campos.map((c) => c.type)).toEqual(["text", "text"]);
    await userEvent.click(screen.getByRole("link", { name: /Optimización Logística/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("error 409 muestra el mensaje del backend", async () => {
    simularApi({ "POST /auth/registro/empresa": { status: 409, cuerpo: { error: "El email ya está registrado" } } });
    montarSinSesion("/registro");
    await escribir(acceso);
    await aceptar();
    await userEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByText("El email ya está registrado")).toBeTruthy();
  });

  async function llenarTransportista() {
    await userEvent.click(screen.getByLabelText("Transportista"));
    await escribir({ ...empresa, Provincia: "Santiago", Dirección: "Av. 2", ...acceso });
    await escribir({ Placa: "A123456", "Capacidad de peso (kg)": "5000", "Capacidad de volumen (m³)": "20", "Costo por km (RD$)": "35" });
    await userEvent.click(screen.getByRole("button", { name: "Agregar otro camión" }));
    await userEvent.type(screen.getAllByLabelText("Placa")[1], "B654321");
    await userEvent.type(screen.getAllByLabelText("Capacidad de peso (kg)")[1], "3000");
    await userEvent.type(screen.getAllByLabelText("Capacidad de volumen (m³)")[1], "10");
    await userEvent.type(screen.getAllByLabelText("Costo por km (RD$)")[1], "25");
    await aceptar();
  }

  it("registro de transportista con dos camiones llama dos veces a POST /camiones", async () => {
    const mock = simularApi({
      "POST /auth/registro/transportista": { status: 201, cuerpo: { token: jwtFalso("ADMIN_TRANSPORTISTA"), rol: "ADMIN_TRANSPORTISTA" } },
      "GET /perfil": { cuerpo: perfilFalso("ADMIN_TRANSPORTISTA") },
      "POST /camiones": { status: 201, cuerpo: {} },
    });
    const router = montarSinSesion("/registro");
    await llenarTransportista();
    await userEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/transportista"));
    expect(cuerpos(mock, "/camiones")).toEqual([
      { placa: "A123456", capacidadPesoKg: 5000, capacidadVolumenM3: 20, costoPorKm: 35 },
      { placa: "B654321", capacidadPesoKg: 3000, capacidadVolumenM3: 10, costoPorKm: 25 },
    ]);
    expect(await screen.findByText("Tu cuenta quedó pendiente de aprobación")).toBeTruthy();
  });

  it("camión sin capacidades se valida antes de crear la cuenta", async () => {
    const mock = simularApi({});
    montarSinSesion("/registro");
    await userEvent.click(screen.getByLabelText("Transportista"));
    await escribir({ ...acceso, Placa: "A123456" });
    await userEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByText("Revisa las capacidades y el costo del camión A123456")).toBeTruthy();
    expect(mock).not.toHaveBeenCalled();
  });

  it("camión rechazado (409) entra igual y muestra el toast con la placa", async () => {
    simularApi({
      "POST /auth/registro/transportista": { status: 201, cuerpo: { token: jwtFalso("ADMIN_TRANSPORTISTA"), rol: "ADMIN_TRANSPORTISTA" } },
      "GET /perfil": { cuerpo: perfilFalso("ADMIN_TRANSPORTISTA") },
      "POST /camiones": { status: 409, cuerpo: { error: "La placa ya está registrada" } },
    });
    const router = montarSinSesion("/registro");
    await llenarTransportista();
    await userEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/transportista/flota"));
    expect(await screen.findByText("Tu cuenta se creó, pero el camión A123456 no se pudo registrar: La placa ya está registrada")).toBeTruthy();
  });
});
