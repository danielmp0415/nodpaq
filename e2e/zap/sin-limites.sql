-- Solo para la copia desechable de ZAP. Los límites de intentos (429) dejarían endpoints sin probar y darían falsos positivos,
-- y el propio escaneo suspende cuentas, cambia claves y cierra sesiones: aquí esos campos no cambian y los tokens siguen valiendo.
CREATE FUNCTION zap_sin_limite() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.cuenta_limite := 1; RETURN NEW; END $$;
CREATE TRIGGER zap BEFORE INSERT OR UPDATE ON limite_peticion FOR EACH ROW EXECUTE FUNCTION zap_sin_limite();

CREATE FUNCTION zap_conservar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RETURN jsonb_populate_record(NEW, (SELECT jsonb_object_agg(c, to_jsonb(OLD) -> c) FROM unnest(TG_ARGV) c));
END $$;
CREATE TRIGGER zap BEFORE UPDATE ON usuario_cliente FOR EACH ROW EXECUTE FUNCTION zap_conservar('estado_usuario_cliente', 'version_sesion_usuario_cliente', 'clave_cliente');
CREATE TRIGGER zap BEFORE UPDATE ON usuario_conductor FOR EACH ROW EXECUTE FUNCTION zap_conservar('estado_usuario_transportista', 'version_sesion_usuario_transportista', 'clave_transportista');
CREATE TRIGGER zap BEFORE UPDATE ON usuario_admin FOR EACH ROW EXECUTE FUNCTION zap_conservar('estado_admin_sistema', 'version_sesion_admin_sistema', 'clave_admin_sistema');
CREATE TRIGGER zap BEFORE UPDATE ON cliente FOR EACH ROW EXECUTE FUNCTION zap_conservar('estado_cliente');
CREATE TRIGGER zap BEFORE UPDATE ON transportista FOR EACH ROW EXECUTE FUNCTION zap_conservar('estado_transportista');
