import { createApp } from "./app.js";
import { iniciarJobs } from "./jobs.js";
import { config } from "./config.js";
import { registrarInfo, vigilarProceso } from "./lib/registro.js";

vigilarProceso();

createApp().listen(config.port, () => {
  registrarInfo("Backend escuchando", { puerto: config.port });
  if (config.jobsAutomaticos) iniciarJobs();
});
