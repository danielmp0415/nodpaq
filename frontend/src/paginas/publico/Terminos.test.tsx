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
  });
});
