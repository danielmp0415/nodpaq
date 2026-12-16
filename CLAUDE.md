# Estrategia de commits

Claude puede hacer commit y push del progreso sin pedir permiso cada vez, siguiendo estas reglas:

## Ramas
- Nunca trabajar directo en `main`. Cada tarea va en su propia rama desde `main` actualizado:
  `feat/<tema>`, `fix/<tema>`, `docs/<tema>`, `chore/<tema>` (ej. `feat/login-frontend`).

## Pasar a main (automático, solo si funciona)
`main` está protegida en GitHub: solo acepta cambios con la CI (`verificar`) en verde.
Antes de abrir un PR o hacer push con uno abierto, seguir la skill `subir-a-github`
(un PR a la vez, cuidar los minutos de Actions).
Al terminar una tarea, sin preguntar al usuario:
1. `git fetch && git rebase origin/main` en la rama (si cambió, `git push --force-with-lease`).
2. `./scripts/verificar.sh` (compila backend y frontend, levanta Docker, revisa `/health`
   con base de datos y que el frontend responda). Requiere Docker Desktop abierto.
   Si falla, se arregla en la rama.
3. Abrir PR con auto-merge:
   `gh pr create --fill --base main && gh pr merge --auto --rebase`
   GitHub fusiona solo cuando la CI pasa y borra la rama remota.
4. Confirmar con `gh pr checks --watch`. Si la CI falla, arreglar en la misma rama y
   hacer push (el PR se reintenta solo). Después: `git checkout main && git pull`
   y `git branch -d <rama>`.
- Si se agregan tests o lint al proyecto, se añaden a `scripts/verificar.sh`.
- La CI corre en cada PR y en cada push a `main`. Todo cambio a `main` entra por PR.
- Dependencias (OWASP A06): Dependabot abre PRs de seguridad y revisa a diario las menores y parches (un PR agrupado por ecosistema). No se
  fusionan solos: se revisan con la CI en verde. Las mayores se hacen a mano, como tarea propia.
- `overrides` en `package.json` fuerza versiones corregidas de dependencias indirectas: quitarlos cuando
  el paquete que las trae ya las use.

## Calidad del código
- ESLint (`eslint.config.js` en backend y frontend) impone: funciones ≤ 30 líneas,
  complejidad ≤ 10, anidación ≤ 3, ≤ 3 parámetros (agrupar en un objeto si hay más),
  sin `any`, sin promesas sin manejar. Cero warnings.
- Cobertura mínima de tests: 80 % (`vitest run --coverage`). Código nuevo va con sus tests.
- Si una regla falla, se arregla el código. Desactivar una regla solo con
  `// eslint-disable-next-line <regla> -- <motivo>` y un motivo real.
- Mientras se programa, `npm run lint` y `npm test` en el paquete tocado dan feedback rápido.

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
