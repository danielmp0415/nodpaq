import nodemailer, { type Transporter } from "nodemailer";
import { config } from "../config.js";

export type Correo = { para: string; asunto: string; texto: string; adjuntos?: { nombre: string; ruta: string }[] };

let transporte: Transporter | undefined;

export async function enviarCorreo({ para, asunto, texto, adjuntos }: Correo): Promise<void> {
  const { host, port, user, pass, from } = config.smtp;
  transporte ??= nodemailer.createTransport({ host, port, ...(user ? { auth: { user, pass } } : {}) });
  await transporte.sendMail({
    from, to: para, subject: asunto, text: texto,
    attachments: adjuntos?.map((a) => ({ filename: a.nombre, path: a.ruta })),
  });
}
