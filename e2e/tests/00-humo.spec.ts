import { expect, test } from "@playwright/test";
import { CUENTAS, entrar } from "./helpers";

const PANELES = [
  [CUENTAS.plataforma, /\/plataforma/],
  [CUENTAS.adminEmpresa, /\/empresa/],
  [CUENTAS.adminTransportista, /\/transportista/],
] as const;

for (const [correo, panel] of PANELES) {
  test(`humo: ${correo} entra a su panel`, async ({ page }) => {
    await entrar(page, correo);
    await expect(page).toHaveURL(panel);
  });
}
