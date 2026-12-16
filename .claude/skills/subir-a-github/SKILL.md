---
name: subir-a-github
description: Use when about to push, open a pull request, re-run CI, or merge in this repo, or when a GitHub Actions run fails in seconds, says a job "was not started" (billing / spending limit), or several PRs are open at once.
---

# Subir a GitHub sin gastar minutos de Actions

Los minutos de GitHub Actions son limitados (plan de estudiante, repo privado). Cada ejecución
de `verificar` dura ~15 min y corre en el PR; al fusionar en `main` solo corre `revisar-prs`
(~1 min). Sonar (tests con cobertura, ~7 min) corre una vez al día, no en cada merge.
Esta skill complementa la estrategia de commits de `CLAUDE.md`: no la reemplaza.

## Qué dispara la CI (y qué no)

| Acción | ¿Gasta minutos? |
|---|---|
| `git push` de una rama **sin PR abierto** | No |
| Abrir un PR | Sí, una ejecución |
| `git push` a una rama **con PR abierto** | Sí, una ejecución por push (la cancelada también cobra lo que alcanzó a correr) |
| Fusionar un PR en `main` | Casi nada: solo `revisar-prs` (~1 min). Sonar corre aparte, una vez al día |
| PR que solo toca `*.md`, `.claude/skills/` o `imagenes/` | Casi nada: el job `cambios` lo detecta y `verificar` se salta (cuenta como aprobado) |
| Fusionar un PR mientras hay **otros PRs abiertos** | Solo los PRs que tocan alguno de los mismos archivos: el job `revisar-prs` los rebasa y relanza `verificar`. Los demás entran sin repetir (`main` no exige ramas al día) |

## Reglas

1. **No abras un PR que comparta archivos con otro PR abierto** (tuyo o de tu compañero). Antes
   de abrirlo, desde la rama:
   ```bash
   git fetch && mios="$(git diff --name-only origin/main...HEAD)"
   for n in $(gh pr list --state open --json number --jq '.[].number'); do
     comunes="$(gh pr diff "$n" --name-only | grep -Fx -f <(echo "$mios"))" && echo "PR #$n comparte: $comunes"
   done
   ```
   - **Sin salida**: abre el PR. Los PRs que tocan archivos distintos entran sin repetir pruebas.
   - **Algún PR comparte archivos**: espera a que se fusione (`gh pr checks <n> --watch`), luego
     `git fetch && git rebase origin/main` y abre el tuyo. Si lo abres antes, al fusionarse el otro
     `revisar-prs` rebasa el tuyo y `verificar` corre dos veces. Mientras esperas sigue trabajando
     y haz push de la rama: sin PR no gasta.
2. **Abre el PR solo cuando el trabajo esté terminado**, con `./scripts/verificar.sh` en verde en
   local. La CI confirma; no se usa para descubrir errores.
3. **Junta los cambios chicos** relacionados (ajustes de estilos, tests, docs) en un mismo PR en
   vez de un PR por cada uno.
4. **Con el PR abierto, un solo push por corrección**: arregla todo en local, verifica, y sube
   los commits juntos.
5. **Si la CI falla, reprodúcelo en local** antes de volver a subir. No uses `gh run rerun`
   "a ver si pasa", salvo que el fallo sea claramente de infraestructura y ya esté resuelto.
6. **Fallo por facturación**: si el job falló en segundos sin pasos, revisa la anotación:
   ```bash
   gh api repos/{owner}/{repo}/check-runs/<job_id>/annotations --jq '.[].message'
   ```
   Si dice *"The job was not started because recent account payments have failed or your
   spending limit needs to be increased"*, **no reintentes ni hagas push**: no hay minutos.
   Avisa al usuario (subir el presupuesto en Settings → Billing, o esperar al próximo ciclo) y
   deja la rama subida sin PR nuevo.

## Errores comunes

- Abrir un PR sin revisar si otro PR abierto toca los mismos archivos: cuando el otro se fusiona,
  el tuyo se rebasa y `verificar` corre de nuevo (~15 min más).
- Revisar solo tus PRs (`--author @me`): los de tu compañero también chocan.
- Abrir el PR al principio "para ir viendo la CI": cada push posterior es una ejecución completa.
- Reintentar un job que no arrancó por facturación: falla igual y no arregla nada.
