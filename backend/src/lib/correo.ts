import nodemailer, { type Transporter } from "nodemailer";
import { config } from "../config.js";

export type Correo = { para: string; asunto: string; texto: string; adjuntos?: { nombre: string; ruta: string }[] };

let transporte: Transporter | undefined;

export async function enviarCorreo({ para, asunto, texto, adjuntos }: Correo): Promise<void> {
  const { host, port, user, pass, from } = config.smtp;
  // Los defaults de nodemailer (2 min al conectar) superan los 60 s que espera el frontend: un SMTP caído colgaba la petición.
  transporte ??= nodemailer.createTransport({
    host, port, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000, ...(user ? { auth: { user, pass } } : {}),
  });
  await transporte.sendMail({
    from, to: para, subject: asunto, text: texto,
    attachments: adjuntos?.map((a) => ({ filename: a.nombre, path: a.ruta })),
  });
}
