import { createApp } from "./app.js";
import { iniciarJobs } from "./jobs.js";
import { config } from "./config.js";
import { registrarInfo } from "./lib/registro.js";

createApp().listen(config.port, () => {
  registrarInfo("Backend escuchando", { puerto: config.port });
  iniciarJobs();
});
