import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useRecargarCada } from "./useRecargarCada";

let visible = "visible";
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visible as DocumentVisibilityState);
});
afterEach(() => {
  visible = "visible";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const cambiar = (estado: string) => {
  visible = estado;
  document.dispatchEvent(new Event("visibilitychange"));
};

it("recarga cada intervalo, no con la pestaña oculta, y al volver a ella", () => {
  const recargar = vi.fn();
  const { unmount } = renderHook(() => useRecargarCada(recargar, 1000));
  vi.advanceTimersByTime(2500);
  expect(recargar).toHaveBeenCalledTimes(2);
  cambiar("hidden");
  vi.advanceTimersByTime(5000);
  expect(recargar).toHaveBeenCalledTimes(2);
  cambiar("visible");
  expect(recargar).toHaveBeenCalledTimes(3);
  unmount();
  vi.advanceTimersByTime(5000);
  expect(recargar).toHaveBeenCalledTimes(3);
});
