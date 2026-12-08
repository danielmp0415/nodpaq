import { execFileSync, type ExecFileSyncOptions } from "node:child_process";
import { fileURLToPath } from "node:url";

// El CLI de prisma con el mismo node: «npx» y node_modules/.bin no se pueden ejecutar sin shell en Windows.
const cli = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));

export function prismaCli(args: string[], opciones: ExecFileSyncOptions = {}): void {
  execFileSync(process.execPath, [cli, ...args], { stdio: "pipe", ...opciones });
}
