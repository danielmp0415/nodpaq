import { useState } from "react";
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CampoCodigo } from "./CampoCodigo";

function Prueba({ inicial = "" }: { inicial?: string }) {
  const [valor, setValor] = useState(inicial);
  return <><CampoCodigo valor={valor} alCambiar={setValor} /><output>{`[${valor}]`}</output></>;
}
const casilla = (n: number) => screen.getByLabelText<HTMLInputElement>(`Dígito ${n}`);

it("Backspace en una casilla intermedia borra solo ese dígito, sin correr los demás", async () => {
  render(<Prueba inicial="123456" />);
  await userEvent.click(casilla(3));
  await userEvent.keyboard("{Backspace}");
  expect(["1", "2", "3", "4", "5", "6"].map((_, i) => casilla(i + 1).value)).toEqual(["1", "2", "", "4", "5", "6"]);
  expect(screen.getByText("[12 456]")).toBeTruthy(); // el hueco no cuenta como código completo
});

it("Backspace en una casilla vacía mueve el foco a la anterior", async () => {
  render(<Prueba inicial="12" />);
  await userEvent.click(casilla(4));
  await userEvent.keyboard("{Backspace}");
  expect(document.activeElement).toBe(casilla(3));
});

it("un segundo Backspace en la casilla que quedó vacía mueve el foco a la anterior", async () => {
  render(<Prueba inicial="123456" />);
  await userEvent.click(casilla(3));
  await userEvent.keyboard("{Backspace}{Backspace}");
  expect(document.activeElement).toBe(casilla(2));
});

it("escribir en orden y borrar el último deja solo dígitos", async () => {
  render(<Prueba />);
  await userEvent.keyboard("12");
  expect(screen.getByText("[12]")).toBeTruthy();
  await userEvent.keyboard("{Backspace}{Backspace}");
  expect(screen.getByText("[1]")).toBeTruthy();
});
