-- Para la demo: todos los avisos llegan a un solo buzón. Cambia el correo de las cuentas de demo a un alias
-- (tucorreo+usuario@gmail.com), que Gmail entrega en tucorreo@gmail.com. Después se entra con el nombre de
-- usuario (mrodriguez, jperez, acabrera...). Necesita un SMTP real en SMTP_*. No subas tu correo a git.
--
--   docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -v correo=tucorreo@gmail.com -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/correos-demo.sql
BEGIN;
-- Las cuentas registradas desde la app tienen su correo como usuario y no se tocan.
UPDATE usuario_cliente SET correo_usuario_cliente = replace(:'correo', '@', '+' || usuario_cliente || '@')
 WHERE usuario_cliente NOT LIKE '%@%';
UPDATE usuario_conductor SET correo_usuario_transportista = replace(:'correo', '@', '+' || usuario_transportista || '@')
 WHERE usuario_transportista NOT LIKE '%@%';
UPDATE usuario_admin SET correo_admin_sistema = replace(:'correo', '@', '+' || usuario_admin_sistema || '@')
 WHERE usuario_admin_sistema NOT LIKE '%@%';
-- Los avisos de liquidación van al correo del transportista, no al de su usuario.
UPDATE transportista t SET correo_transportista = u.correo_usuario_transportista FROM usuario_conductor u
 WHERE u.id_transportista_usuario = t.id_transportista AND u.id_conductor_transportista IS NULL AND u.usuario_transportista NOT LIKE '%@%';
COMMIT;
