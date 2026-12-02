import type { ChangeEvent } from "react";
import { Campo } from "./Campo";

type Enlace = { value: string; onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void };
type Props = { enlazar: (k: "nombre" | "email" | "telefono") => Enlace };

/** Nombre, correo y teléfono de quien un administrador invita a la plataforma. */
export function CamposPersona({ enlazar }: Props) {
  return (
    <>
      <Campo etiqueta="Nombre completo" maxLength={100} required autoComplete="off" {...enlazar("nombre")} />
      <Campo etiqueta="Correo (será su usuario)" type="email" maxLength={50} required autoComplete="off" {...enlazar("email")} />
      <Campo etiqueta="Teléfono (opcional)" type="tel" maxLength={15} autoComplete="off" {...enlazar("telefono")} />
    </>
  );
}

export const AVISO_INVITACION = "Le enviaremos un correo para que elija su contraseña. El enlace vence en 72 horas; si vence, puede usar «¿Olvidaste tu contraseña?».";
