import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ultimosMeses } from "../lib/formato";
import { Variacion } from "./Variacion";

const meses = ["2026-08", "2026-09", "2026-10", "2026-11"];
const montar = (valores: number[], mes: string, claves = meses) =>
  render(<Variacion serie={claves.map((m, i) => ({ mes: m, n: valores[i] ?? 0 }))} clave="n" mes={mes} />).container.textContent;

it("dice cuánto subió o bajó frente al mes anterior", () => {
  expect(montar([100, 112, 56, 56], "2026-09")).toBe("↑ 12 % vs. agosto");
  expect(montar([100, 112, 56, 56], "2026-10")).toBe("↓ 50 % vs. septiembre");
  expect(montar([100, 112, 56, 56], "2026-11")).toBe("Igual que en octubre");
});

it("sin mes anterior, o con el anterior en cero, no dice nada", () => {
  expect(montar([100, 0, 50, 0], "2026-08")).toBe("");
  expect(montar([100, 0, 50, 0], "2026-10")).toBe("");
  expect(montar([100, 0, 50, 0], "2020-01")).toBe("");
});

it("el mes en curso avisa que se compara con el anterior completo", () => {
  montar([100, 50], ultimosMeses(2)[1] ?? "", ultimosMeses(2));
  expect(screen.getByText(/^↓ 50 % vs\. todo /)).toBeTruthy();
});
