// Prepara el escaneo de ZAP (lo llama correr.sh): entra con un usuario de cada rol, escribe una lista OpenAPI por perfil
// con ids y cuerpos que la API acepta, y el plan de ZAP. Uso: node preparar.mjs <carpeta con openapi.json>
import { readFileSync, writeFileSync } from "node:fs";

const carpeta = process.argv[2];
const API = "http://localhost:8180/api";
const spec = JSON.parse(readFileSync(`${carpeta}/openapi.json`, "utf8"));
// Cada perfil escanea con su propio nombre de host (todos son el mismo nginx): así el reporte sale separado por rol.
export const PERFILES = {
  anonimo: null,
  "admin-empresa": "maria.rodriguez@districaribe.do",
  "usuario-empresa": "kelvin.sosa@districaribe.do",
  "admin-transportista": "ramon.duarte@transduarte.do",
  conductor: "juan.perez@transduarte.do",
  plataforma: "andrea.cabrera@plataformalog.do",
};

const dia = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
// Valores por nombre de campo; lo que no esté aquí sale del esquema.
const VALORES = {
  email: "zap@prueba.do", correo: "zap@prueba.do", correoEmpresa: "zap@prueba.do", password: "demo1234", actual: "demo1234", nueva: "demo12345",
  telefono: "8095550100", rnc: "101000001", cedula: "00100000011", placa: "L000101", codigo: "123456", numero: "4242424242424242", cvv: "123",
  anio: 2099, mes: 12, desde: dia(20), hasta: dia(21), fechaRecogida: dia(5), vencimientoLicencia: dia(700), vencimientoSeguro: dia(300),
  provincia: "Santo Domingo", lat: 18.479, lng: -69.964, hechaEn: new Date().toISOString(), color: "#AA3300",
};

function ejemplo(esquema, nombre) {
  if (nombre in VALORES) return VALORES[nombre];
  if (esquema.const !== undefined) return esquema.const;
  if (esquema.enum) return esquema.enum[0];
  if (esquema.anyOf) return ejemplo(esquema.anyOf[0], nombre);
  if (esquema.properties) return Object.fromEntries(Object.entries(esquema.properties).map(([k, v]) => [k, ejemplo(v, k)]));
  if (esquema.type === "array") return [ejemplo(esquema.items ?? {}, nombre)];
  if (esquema.type === "boolean") return true;
  if (esquema.type === "integer" || esquema.type === "number") return Math.max(esquema.minimum ?? 1, 1);
  return "Prueba";
}

// Del ejemplo a un esquema simple con «example» en cada campo: es lo que ZAP usa para armar la petición.
function conEjemplos(v) {
  if (Array.isArray(v)) return { type: "array", items: conEjemplos(v[0]) };
  if (v && typeof v === "object") return { type: "object", properties: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conEjemplos(x)])) };
  return { type: typeof v, example: v };
}

async function pedir(token, ruta) {
  const r = await fetch(API + ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) return [];
  const cuerpo = await r.json();
  return Array.isArray(cuerpo) ? cuerpo : (Object.values(cuerpo).find(Array.isArray) ?? []);
}

async function entrar(email) {
  if (!email) return null;
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "demo1234" }) });
  const token = r.headers.getSetCookie().map((c) => c.match(/^sesion(?:_\d+)?=([^;]+)/)?.[1]).find(Boolean);
  if (!token) throw new Error(`No se pudo entrar con ${email} (${r.status})`);
  return token;
}

/** Un id que el rol puede ver, tomado de la lista del recurso: /pedidos/{id}/ruta → el primero de /pedidos. */
async function valorDe(token, ruta, parametro) {
  if (parametro === "momento") return "entrega";
  if (parametro === "token") return "a".repeat(43);
  const [primero] = await pedir(token, ruta.slice(0, ruta.indexOf(`/{${parametro}}`)));
  return primero?.[parametro] ?? primero?.id ?? 1;
}

async function openapiDe(perfil, token) {
  const paths = {};
  for (const [ruta, metodos] of Object.entries(spec.paths)) {
    let concreta = ruta;
    for (const [, parametro] of ruta.matchAll(/\{(\w+)\}/g)) concreta = concreta.replace(`{${parametro}}`, await valorDe(token, concreta, parametro));
    for (const [metodo, op] of Object.entries(metodos)) {
      const nueva = { responses: { 200: { description: "ok" } } };
      if (op.requestBody) {
        const [[tipo, { schema }]] = Object.entries(op.requestBody.content).sort(([a]) => (a === "application/json" ? -1 : 1));
        nueva.requestBody = { content: { [tipo]: { schema: tipo === "application/json" ? conEjemplos(ejemplo(schema)) : schema } } };
      }
      (paths[concreta] ??= {})[metodo] = nueva;
    }
  }
  return { openapi: "3.0.3", info: { title: perfil, version: "1" }, servers: [{ url: `http://${perfil}:8080/api` }], paths };
}

const contextos = [{ name: "app", urls: ["http://app:8080"] }];
const reglas = [];
const trabajos = [
  { type: "spider", parameters: { context: "app", url: "http://app:8080", maxDuration: 1 } },
  { type: "spiderAjax", parameters: { context: "app", url: "http://app:8080", maxDuration: 2, browserId: "firefox-headless", numberOfBrowsers: 1 } },
];
const elegidos = process.env.PERFILES ? process.env.PERFILES.split(",") : Object.keys(PERFILES);
for (const perfil of elegidos) {
  const token = await entrar(PERFILES[perfil]);
  writeFileSync(`${carpeta}/${perfil}.json`, JSON.stringify(await openapiDe(perfil, token)));
  contextos.push({ name: perfil, urls: [`http://${perfil}:8080`] });
  if (token) reglas.push({ description: perfil, url: `http://${perfil}:8080/.*`, matchType: "req_header", matchString: "Authorization", replacementString: `Bearer ${token}` });
  trabajos.push(
    { type: "openapi", parameters: { apiFile: `/zap/wrk/entrada/${perfil}.json`, targetUrl: `http://${perfil}:8080/api`, context: perfil } },
    { type: "activeScan", name: `activo ${perfil}`, parameters: { context: perfil, threadPerHost: 8, maxRuleDurationInMins: Number(process.env.MINUTOS_POR_REGLA ?? 5) },
      // DOM XSS (40026) abre un Firefox por hilo: agota la memoria de Docker y no aplica a una API que responde JSON.
      policyDefinition: { rules: [{ id: 40026, threshold: "Off" }] } },
  );
}
const reporte = (template, reportFile) => ({ type: "report", parameters: { template, reportDir: "/zap/wrk", reportFile, reportTitle: "Carga compartida: OWASP ZAP" } });
const plan = {
  env: { contexts: contextos, parameters: { failOnError: false, progressToStdout: true } },
  jobs: [
    ...(reglas.length ? [{ type: "replacer", parameters: { deleteAllRules: true }, rules: reglas }] : []),
    ...trabajos,
    { type: "passiveScan-wait", parameters: { maxDuration: 10 } },
    reporte("traditional-html", "reporte-zap.html"), reporte("risk-confidence-html", "reporte-zap-resumen.html"), reporte("traditional-json", "reporte-zap.json"),
  ],
};
writeFileSync(`${carpeta}/plan.yaml`, JSON.stringify(plan, null, 1)); // JSON también es YAML
