# Plan: cierre del cronograma (14 de diciembre al 29 de enero)

**Punto de partida:** el informe «Estado del Proyecto frente al Cronograma» del 9 de diciembre (50 de 76 actividades hechas)
y lo que entró a `main` desde entonces. Responsables según la RACI; se confirman en la reunión semanal.

## Lo que se cerró desde el informe del 9 de diciembre

| ID | Actividad | Evidencia |
|---|---|---|
| 38 | Diccionario de BD | [`docs/diccionario-de-datos.md`](../../diccionario-de-datos.md) (24 tablas, 222 columnas) |
| 35 | UML de clases y de secuencia | [`docs/arquitectura.md`](../../arquitectura.md), secciones 3 y 4 |
| 42 | Arquitectura del sistema | `docs/arquitectura.md`, secciones 1 y 2 |
| 43 | Arquitectura cloud (AWS) | Pasa a trabajo futuro (decisión del 14/12): queda como hoja de ruta en `docs/arquitectura.md`, sección 5 |
| 62 | Seguimiento/GPS (solo diseño) | `docs/arquitectura.md`, sección 6 |
| 72 | No funcionales: ZAP, casos SEC, tiempos con Google | Plan de pruebas, 7.1 y 11 (0 Altas reales; SEC-01 a SEC-12 cubiertos) |
| 74 | Validación del algoritmo (CP-11) | Plan de pruebas 11.1: cumple con 30, 60 y 120 pedidos y con 10 semillas |
| — | PR de límites persistentes | Fusionado (#136) |

Los diagramas de 35 y 42 son borradores: cuentan como hechos cuando el asesor los apruebe (criterio de éxito de 4.5.4).

**Decisión del 14/12: la arquitectura de microservicios en AWS pasa a trabajo futuro.** Construirla serían siete servicios
separados, y mantener cada parte funcionando aunque otra se caiga es un proyecto en sí mismo. La plataforma se queda como
monolito modular en un servidor con Docker. Cambia el alcance del Word (4.5.1, 4.5.4, 6.2.2 y objetivo específico de la
arquitectura), así que se registra como solicitud de cambio.

## Pendientes, por fecha

### Semana del 14 al 20 de diciembre: cerrar las pruebas

- [ ] **Carga con JMeter (72).** D. Martínez, E. De La Cruz. Rama `test/carga-jmeter`. La corrida corta del 13/12 dio 0 fallos,
      0 camiones sobrecargados y p95 de crear pedido de 61 ms con 10 usuarios y 80 ms con 25. Falta: agregar
      `export MSYS_NO_PATHCONV=1` y un temporal con ruta de Windows a `correr.sh` (sin eso no corre en Git Bash), la corrida
      completa (300 s con 10, 25 y 50), anotar el equipo y los resultados en el plan de pruebas, y fusionar.
- [ ] **Caché de distancias (6.10.3 y 6.13.4).** A. Matías. El documento la promete y no existe. Lo más simple: guardar en
      memoria la matriz por par de coordenadas, con vencimiento de 24 h, en `ruteo/distancias.ts`. Si no se hace, quitar la
      promesa del Word. El plan de respaldo ya existe: sin clave de Google, distancias en línea recta.
- [ ] **Evaluación heurística de Nielsen (73).** E. De La Cruz. Es lo comprometido en el 6.10.2; la prueba con personas está en
      pausa. Tres integrantes, por separado, revisan las pantallas principales de cada rol con las 10 heurísticas y dan una
      severidad de 0 a 4; luego se unen los hallazgos. Plantilla y resultados en el plan de pruebas, sección 8. Alinear el 6.10.2
      y la sección 8 para que digan lo mismo.
- [ ] **Revisión con el asesor (35, 42, 62 y la decisión sobre AWS).** Llevar `docs/arquitectura.md` y el diccionario a la
      reunión; presentar el paso de microservicios y AWS a trabajo futuro y anotar su aprobación.

### Hasta el 23 de diciembre: defectos (75)

- [ ] **Registrar los defectos como issues.** A. Matías, D. Castillo. Uno por defecto ya corregido (los del plan de pruebas:
      login tapado en el teléfono, las 20 respuestas 500 por caracteres no válidos, la Alta de ZAP, etc.), cerrado con el enlace
      a su PR. Desde ahora, cada defecto nuevo se abre como issue antes de corregirlo (6.10.6).
- [ ] **Corregir lo que salga de la evaluación heurística** con severidad 3 o 4.
- [ ] **Revisión de código (6.9.2).** Desde ahora cada PR lleva la aprobación de otro integrante antes de fusionarse. La
      desviación (127 PR sin aprobación registrada) se reporta en el 7.6.

### 24 de diciembre al 6 de enero: borradores del capítulo de resultados

Se pueden escribir desde el repositorio y los informes, sin esperar a lo demás:

- [ ] **7.3 Cronograma e hitos.** D. Martínez. Plan contra real (las fechas reales están en el informe del 9/12 y en el
      historial de `main`). Insertar el Gantt en el 6.4 y el Anexo 10.2 (vencido desde el 30/10).
- [ ] **7.6 Calidad y 7.7 Pruebas.** E. De La Cruz. Métricas del plan de pruebas (sección 11): cobertura, E2E, Newman,
      mutation testing, Lighthouse, ZAP, carga y CP-11.
- [ ] **7.8 Cambios y Anexo 10.10.** Registrar como solicitudes de cambio lo que el sistema hace distinto del Word: precio con
      tope en el envío individual, re-cotización, pantallas para teléfono y modo sin conexión, mapa interactivo, cobros y
      liquidaciones, cinco roles, orden de carga, herramientas de prueba y **microservicios y AWS a trabajo futuro** (con su efecto
      en el objetivo específico y en los criterios de éxito). Renumerar el SC-01, que mezcla dos cambios.
- [ ] **6.1 Marco metodológico.** D. Martínez. Está vacío; hay texto en el borrador de julio.
- [ ] **Registro de horas (23).** Todo el equipo. Sin horas no hay IDP ni IDC reales para el 7.4. Cada uno estima sus horas por
      semana desde su historial (commits, minutas); si no es posible, el 7.4 lo declara como limitación.

### 7 al 11 de enero: resultados y conclusiones

- [ ] 7.1, 7.2, 7.4, 7.5, 7.9 y 7.10 (todo el equipo; dueño por apartado en la próxima reunión semanal).
- [ ] Capítulo V: conclusiones y recomendaciones, una por objetivo específico, con su evidencia. En las recomendaciones, el
      trabajo futuro: separar los microservicios y desplegarlos en AWS siguiendo `docs/arquitectura.md` (secciones 2 y 5).

### 12 al 15 de enero: cierre del documento

- [ ] Anexos 10.4 a 10.11 (10.5: desglose de costos).
- [ ] 8.4 Lecciones aprendidas.
- [ ] Revisión APA y revisión final del documento completo.

### 16 al 29 de enero: entrega

- [ ] Presentación y ensayo de la defensa, con la demostración en la producción local (y la línea recta como respaldo si
      Google falla).
- [ ] Confirmar con el equipo si la entrega del 30/10 (92) se hizo formalmente; si no, cerrarla en el 7.3 como desviación.
- [ ] 29/01: entrega final y presentación oral.

## Fuera de este plan

Prueba de usabilidad con personas (en pausa), microservicios y despliegue en AWS (trabajo futuro) y seguimiento en vivo (solo
diseño, 4.5.1).
