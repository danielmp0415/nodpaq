# Ilustración y color de cada camión

**Por qué:** en Flota todas las tarjetas de camión eran iguales (solo texto); el transportista no tenía nada visual para reconocer cada camión.

**Qué:** el transportista elige para cada camión una ilustración (camión de carga o tráiler, íconos con licencia de Flaticon) y un color: 8 fijos o cualquiera con el selector nativo (`<input type="color">`).

## Enfoques considerados
- **SVG con la carrocería en `var(--color-camion)` (elegido):** nítido, liviano, color exacto. Los tonos de sombra y luz se calculan con `color-mix` según cuánto más claro u oscuro era cada tono original respecto al base.
- Teñir el PNG con una máscara: bordes con halo y se pixela al ampliarlo.
- `filter: hue-rotate`: no llega a un color exacto y tiñe todo (ruedas, vidrios).

## Decisiones
- BD: `vehiculo.modelo_vehiculo VARCHAR(10) DEFAULT 'carga'` y `vehiculo.color_vehiculo CHAR(7) DEFAULT '#FDBC22'` (`db/cambios/2026-12-15-apariencia-camion.sql`).
- API `/camiones`: `modelo` ∈ {carga, trailer} y `color` `#RRGGBB` (se guarda en mayúsculas), opcionales al crear y editar.
- En el tráiler se pinta también la cabina; en el camión de carga, solo la caja (los faros no).
- Los SVG son trazados automáticos (VTracer) de los PNG; `frontend/src/assets/camiones/` ya tiene los fills reemplazados.

## Fuera por ahora
Mostrar la ilustración en seguimiento o rutas: `IlustracionCamion` ya sirve para usarla ahí.
