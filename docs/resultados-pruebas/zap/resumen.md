# Escaneo de seguridad con OWASP ZAP, 2026-12-26

`./e2e/zap/correr.sh` ([guía](../../../e2e/zap/README.md)), con ZAP 2.17.1, contra una copia desechable de producción con datos de
demo: recorrido pasivo de las páginas públicas y ataque activo a la API con 6 perfiles (sin sesión y 5 cuentas que cubren
todos los roles). Se corrió dos veces: la primera encontró un defecto y la segunda comprueba la corrección.

| | Antes de corregir | Después |
|---|---|---|
| Duración | 23 min | 22 min |
| Peticiones al backend | 279.064 | 279.062 |
| Errores 5xx | 122 | **0** |
| Alertas Altas reales | 0 | **0** |
| Alertas Medias | 1 | **0** |

**Defecto corregido.** Un formulario con un archivo mal formado o cortado respondía 500 en `PUT /perfil/logo`; repetido a mano,
también en la entrega con foto. Ahora responde 400 en el logo y en las fotos de recogida, entrega y no entrega
(`backend/src/http/foto.ts`, tests en `backend/tests/foto.test.ts`). De ahí venía también la alerta Media, *Format String Error*.

## Alertas que quedan

| Riesgo (confianza) | Alerta | Casos | Conclusión |
|---|---|---|---|
| Alto (media) | *SQL Injection* en el nombre de la sucursal | 1 | **Falso positivo.** Repetido a mano: las condiciones verdadera y falsa se guardan como texto y `pg_sleep(5)` no retrasa la respuesta. Una diferencia como la que vio ZAP aparece cuando el nombre ya existe (409) |
| Alto (baja) | *Path Traversal* en el teléfono del perfil y el nombre de la sucursal | 3 | **Falso positivo.** El valor se guarda como texto; no se usa para abrir archivos |
| Bajo (baja) | Script guardado que vuelve en el JSON | 2 | Justificada: la API responde JSON, React lo muestra como texto y la CSP bloquea scripts inyectados |
| Informativo | 5 tipos de aviso | 45 | Sin riesgo |

**Límites:** la copia no tenía límite de intentos ni cierre de sesiones, para que el ataque no se bloqueara solo. Esas defensas
las cubren los tests del backend.
