# Estrategia de commits

Claude puede hacer commit y push del progreso sin pedir permiso cada vez, siguiendo estas reglas:

## Ramas
- Nunca trabajar directo en `main`. Cada tarea va en su propia rama desde `main` actualizado:
  `feat/<tema>`, `fix/<tema>`, `docs/<tema>`, `chore/<tema>` (ej. `feat/login-frontend`).

## Pasar a main (solo si funciona)
1. `git fetch && git rebase origin/main` en la rama de la tarea.
2. `./scripts/verificar.sh` (compila backend y frontend, levanta Docker, revisa `/health`
   con base de datos y que el frontend responda). Requiere Docker Desktop abierto.
   Si falla, se arregla en la rama; nunca se fusiona algo que no pasa.
3. Tras el push, la CI de GitHub (`.github/workflows/ci.yml`) ejecuta el mismo script.
   Revisarla con `gh run list --branch <rama>` / `gh run watch`; tiene que salir `success`.
4. Con la verificación local y la CI en verde, Claude pregunta al usuario y luego:
   `git checkout main && git merge --ff-only <rama> && git push origin main`.
5. Borrar la rama: `git branch -d <rama> && git push origin --delete <rama>`.
- Si se agregan tests o lint al proyecto, se añaden a `scripts/verificar.sh`.

## Cuándo hacer commit
- Un commit por cada paso lógico terminado y verificado (compila / corre / tests pasan).
  Nada de commits con código roto a medias.
- `git push` de la rama después de cada commit, para que el progreso quede en GitHub.

## Mensajes
- Formato: `tipo(alcance): descripción corta en español, en minúscula`
  - tipos: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`
  - alcance: `backend`, `frontend`, `db`, `docker`, ...
  - ej: `feat(backend): endpoint para crear usuarios`
- Si hace falta, cuerpo explicando el porqué.

## Nunca subir
- `.env` ni ningún secreto (usar `.env.example`), `node_modules/`, builds,
  `.claude/settings.local.json`.
- Revisar `git status` antes de cada commit y agregar archivos por nombre, no con `git add -A`.
- Nunca `git push --force` a `main`.
