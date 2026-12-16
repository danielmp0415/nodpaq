---
name: subir-a-github
description: Use when about to push, open a pull request, re-run CI, or merge in this repo, or when a GitHub Actions run fails in seconds, says a job "was not started" (billing / spending limit), or several PRs are open at once.
---

# Subir a GitHub sin gastar minutos de Actions

Los minutos de GitHub Actions son limitados (plan de estudiante, repo privado). Cada ejecución
de `verificar` dura ~15 min y corre en el PR; al fusionar en `main` solo corre el job liviano
`sonar` (tests con cobertura + Sonar, sin lint, build ni e2e).
Esta skill complementa la estrategia de commits de `CLAUDE.md`: no la reemplaza.

## Qué dispara la CI (y qué no)

| Acción | ¿Gasta minutos? |
|---|---|
| `git push` de una rama **sin PR abierto** | No |
| Abrir un PR | Sí, una ejecución |
| `git push` a una rama **con PR abierto** | Sí, una ejecución por push (la cancelada también cobra lo que alcanzó a correr) |
| Fusionar un PR en `main` | Poco: solo el job `sonar` (tests + Sonar), no `verificar` completo |
| PR que solo toca `*.md`, `.claude/skills/` o `imagenes/` | Casi nada: el job `cambios` lo detecta y `verificar` se salta (cuenta como aprobado) |
| Fusionar un PR mientras hay **otros PRs abiertos** | Solo los PRs que tocan alguno de los mismos archivos: el job `revisar-prs` los rebasa y relanza `verificar`. Los demás entran sin repetir (`main` no exige ramas al día) |

## Reglas

1. **Un PR a la vez.** Antes de abrir uno, `gh pr list --author @me --state open`. Si hay otro
   abierto, espera a que se fusione (`gh pr checks <n> --watch`) y recién entonces
   `git fetch && git rebase origin/main` en la rama nueva y abre su PR. Mientras tanto sigue
   trabajando y haz push de la rama: sin PR no gasta.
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

- Abrir varios PRs que tocan los mismos archivos: cada fusión rebasa y relanza los otros. Si se
  pisan, uno a la vez.
- Abrir el PR al principio "para ir viendo la CI": cada push posterior es una ejecución completa.
- Reintentar un job que no arrancó por facturación: falla igual y no arregla nada.
