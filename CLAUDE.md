# Estrategia de commits

Claude puede hacer commit y push del progreso sin pedir permiso cada vez, siguiendo estas reglas:

## Ramas
- Nunca trabajar directo en `main`. Cada tarea va en su propia rama desde `main` actualizado:
  `feat/<tema>`, `fix/<tema>`, `docs/<tema>`, `chore/<tema>` (ej. `feat/login-frontend`).
- Al terminar la tarea, Claude pregunta antes de fusionar a `main`. La fusión se hace con
  `git merge --ff-only` (o rebase sobre `main` si no es posible) y luego `git push origin main`.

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
