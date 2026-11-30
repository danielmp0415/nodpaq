import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { simularApi } from "../../test/fetch";
import { montarSinSesion } from "../../test/montar";

describe("Términos y condiciones", () => {
  it("es pública y muestra las reglas de precio y cancelación", async () => {
    simularApi({});
    montarSinSesion("/terminos");
    expect(await screen.findByRole("heading", { name: "Términos y condiciones" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "3. Precio y consolidación de carga" })).toBeTruthy();
    expect(screen.getByText(/con la ruta iniciada, 85 %/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Política de privacidad" }).getAttribute("href")).toBe("/privacidad");
  });

  it("la política de privacidad es pública, dice qué datos se guardan y enlaza a los términos", async () => {
    simularApi({});
    montarSinSesion("/privacidad");
    expect(await screen.findByRole("heading", { name: "Política de privacidad" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "7. Tus derechos" })).toBeTruthy();
    expect(screen.getByText(/nunca el número completo ni el CVV/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Términos y condiciones" }).getAttribute("href")).toBe("/terminos");
  });
});
