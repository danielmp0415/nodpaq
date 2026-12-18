import { Router } from "express";
import { limitar } from "../../http/limite.js";
import { esquemaToken, seguimientoPublico } from "../seguimiento/seguimiento-publico.js";
import { cotizarPublico, esquemaCotizacionPublica, esquemaRastreo, rastrearPedido } from "./publico.service.js";
import { documentar } from "../../http/docs.js";

// Sin sesión: lo usa el landing. Tope por IP en los dos: cotizar pide distancias (de pago) y rastrear no debe
// servir para probar códigos y correos a ciegas.
export const publicoRouter = Router();

const cotizaciones = limitar({ nombre: "cotizar-publico", max: 20, ventanaMs: 15 * 60_000, mensaje: "Demasiadas cotizaciones; espera unos minutos" });
const rastreos = limitar({ nombre: "rastrear", max: 10, ventanaMs: 15 * 60_000, mensaje: "Demasiados intentos; espera unos minutos" });

publicoRouter.post("/cotizacion", cotizaciones, async (req, res) => {
  res.json(await cotizarPublico(esquemaCotizacionPublica.parse(req.body)));
});

// El mismo tope que rastrear: el enlace no debe poder adivinarse probando.
publicoRouter.get("/seguimiento/:token", rastreos, async (req, res) => {
  res.json(await seguimientoPublico(esquemaToken.parse(req.params).token));
});

publicoRouter.post("/rastreo", rastreos, async (req, res) => {
  res.json(await rastrearPedido(esquemaRastreo.parse(req.body)));
});

documentar(publicoRouter, {
  "POST /cotizacion": esquemaCotizacionPublica,
  "POST /rastreo": esquemaRastreo,
});
