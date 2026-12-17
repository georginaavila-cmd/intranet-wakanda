# Bitácora de trabajo · Intranet Wakanda Travel

Registro cronológico de todo lo construido, con el pedido, la solución, los archivos y migraciones, los problemas encontrados y las decisiones.
Repositorio público: aquí no van nombres del equipo, correos ni IP (ver la bitácora operativa privada, `proyectos/intranet/BITACORA_OPERATIVA.md`).
Para retomar el trabajo, leer primero [`CONTINUIDAD.md`](CONTINUIDAD.md).

Convenciones: fechas en hora de Colombia; "commit" = identificador corto en este repositorio; "migración" = archivo en `supabase/migrations/`.

---

## Fase 0 · Definición y prototipo (septiembre de 2026)

- Se definió con la agencia el alcance (equipo de 11 a 30 personas, cuatro áreas, dos sedes, correo corporativo en hosting propio, Google Workspace para algunas cuentas) y se registró en `proyectos/intranet/DECISIONES.md` (repositorio privado).
- Se construyó un prototipo navegable con el sistema de diseño de la marca (Lato/Jost, azul noche y turquesa, solo tema claro, barra blanca con logo grande y filete turquesa) en `proyectos/intranet/prototipo/`.
- Decisión: página estática en GitHub Pages + Supabase (Postgres, Auth, Storage, Edge Functions), sin compilación ni framework, para que cualquiera pueda mantenerla.

## Fase 1 · Primera versión real (2 y 3 de octubre de 2026)

**Commit `f96e984` — base de la intranet.** Acceso con correo y contraseña; primer ingreso obliga a cambiar la contraseña temporal y a aceptar el tratamiento de datos (Ley 1581 de 2012). Pase de jornada con las cuatro marcas (la hora la pone el servidor con `marcar()`; nadie marca dos veces lo mismo; orden obligatorio). Malla semanal y turnos por sede. Asistencia del día. Administración de cuentas con la Edge Function `crear-usuario` (la llave de servicio nunca va en la página). Simulador `pruebas/` para probar sin conexión.
- Migraciones `001_esquema` (tablas, funciones, RLS), `002_archivos` (buckets privados `comunicados` y `soportes`), `003_datos_iniciales` (sedes, áreas, turnos de ejemplo, herramientas, configuración).

**Commit `9e3cd7e` — Comunicados.** Publican gerencia y directoras para todo el equipo, un área o una sede. Imágenes en bucket privado, reducidas a 1920 px antes de subir, vistas en miniatura y en grande (lightbox). "Requiere confirmación de lectura": aviso en Inicio, número en la pestaña, resaltado y filtro "Sin confirmar"; seguimiento de quién confirmó y quién falta; buscador con resaltado.

**Commit `978ee19` — Solicitudes.** Vacaciones, permisos e incapacidades; soporte opcional (foto o PDF, bucket privado `soportes/<id>/`); cancelar mientras está pendiente. La gerencia activa o apaga el módulo y asigna revisores (sede, tipos, nivel "ver" o "aprobar"). Aprobación con `revisar_solicitud()` (nadie aprueba las suyas). Lo aprobado de días completos aparece en el pase y en la asistencia como ausencia justificada.
- Migración `004_ausencias_y_soportes`: `ausencias_aprobadas()` (solo persona, tipo y fechas; nunca motivo ni soportes) y borrado de soportes.

**Commits `6305e1a`, `6e2be32`.** Sedes renombradas a Colombia y República Dominicana. **Informes**: filtros por mes (últimos 12), sede y área; solo días cerrados; puntualidad contra la meta, llegadas tarde, almuerzos largos, salidas antes, jornadas sin marcar, ausencias con permiso, horas extra; gráfica de llegadas tarde por día; ranking; detalle por persona; confirmación de comunicados; exportación CSV (abre en Excel).

**Commit `564ac75` — Guía de uso** dentro de la intranet, con secciones según el rol; se abre desde Inicio y desde el menú.

## Fase 2 · Cuentas, supervisores y horarios (5 al 13 de octubre)

**Error "permission denied for table perfiles" al crear cuentas (commit `c307a45`).** Causa: con "Automatically expose new tables" apagado, `service_role` no tenía permisos. Migración `005_permisos_servicio` con los `grant` necesarios. Lección: toda tabla nueva necesita `grant` explícito.

**Delegar la creación de cuentas (commits `4a6b957`, `ed8d028`).** Primero una casilla "Crea cuentas" (migración `006`), luego reemplazada por el **rol Supervisor** (migraciones `007` enum y `008` función/regla; separadas porque un valor nuevo de enum no se puede usar en la misma transacción). El supervisor administra solo cuentas de colaboradores, nunca su propia cuenta ni las de gerencia/administración (regla `perfiles_gestor` y función `alcance()` en `crear-usuario`).

**Caché del navegador (commits `885ede2`, `3fd5689`).** Algunos no veían los cambios. Solución: `?v=AAAAMMDDx` en `index.html` y `revisarVersion()`, que compara la versión cargada con la publicada y recarga una vez.

**Supervisor edita malla y turnos (commits `3637793`, `958f945`)** — migraciones `009_supervisor_malla` (`es_supervisor()`), `010_supervisor_turnos`. **Botón "Agregar turno"** (commit `07643c8`): crea "Turno N" con código consecutivo y horario base editable.

**Horario fijo (commit `81fc950`)** — a partir de un PDF de horarios de la sede Colombia. Migración `011_horario_fijo`: tabla `horario_base` (persona × día de la semana → turno) y función `malla_efectiva()` (cambio puntual > horario fijo > Descanso). La tabla `malla` pasó a guardar solo cambios puntuales. Configuración `inicio_horarios.fecha = 2026-10-05`. Se cargaron los horarios del PDF (turnos 1–11 y Sábado 1–4) y se borraron las filas manuales viejas.

**Malla ordenada (commit `a8fac88`)** — tras el comentario "se ve desorganizado": tres vistas (Semana, Horario fijo, Turnos), celdas como chips con la franja de horas y color por hora de entrada, edición al tocar, grupos por área, leyenda y botón "Esta semana".

**La gerencia no cuenta en asistencia ni informes (commit `d2fbcf9`).**

**"Cargando la intranet…" en algunos equipos (commits `fdcb4c9`, `fb66610`).** Causas encontradas: librería supabase-js desde jsDelivr bloqueada o lenta en ciertas redes; peticiones colgadas sin tiempo máximo; candado de sesión entre pestañas que se bloqueaba. Soluciones: supabase-js 2.45.4 alojado en `assets/vendor/`; `fetchConTiempo` con tiempo máximo y reintentos (consultas 15 s ×3, sesión 20 s ×2, guardados 60 s ×1); `auth.lock` sin candado; fuentes sin bloquear; vigía en `index.html` que a los 20 s muestra un diagnóstico (intranet, servidor de datos, internet general, navegador, hora) y botón Reintentar.

**Editar nombre y correo (commit `87fe309`).** Acción `editar` en `crear-usuario` (cambia el correo en Auth ya confirmado y en el perfil; rechaza repetidos).

## Fase 3 · Asistencia e informes (19 de octubre)

- **Asistencia por día** (commit `0282aaa`): selector con Anterior/Siguiente/Hoy; días pasados se tratan como cerrados.
- **Informes por rango** (commits `76954bc`, `9679c7d`): Desde y Hasta siempre visibles junto a Período; al cambiarlos el informe pasa a rango (máximo un año).
- **Exportar asistencia del día** (commit `04305a5`).

## Fase 4 · Proyectos (10 de noviembre)

**Commit `7f9321c` — tablero tipo kanban solo para gerencia.** Lista de proyectos con indicadores (activos, actividades abiertas, vencidas, avance promedio); tablero con cuatro columnas (Por hacer, En curso, En revisión, Hecho), arrastrar y soltar con el mouse; ficha de la tarjeta con responsable, prioridad, fechas, avance (deslizador y sugerido según la lista de pasos), descripción, lista de pasos y seguimiento; archivar y eliminar proyectos. Migración `012_proyectos` con RLS `es_gerencia()`.

**Commit `8b5463e` — responsables.** Responsable externo (texto libre) o interno. Quien tiene tarjetas asignadas sin ser gerencia ve la pestaña "Mis tareas" solo con ellas: mueve columna, ajusta avance, marca y agrega pasos y comenta; el resto lo protege el trigger `tareas_proteger`. Migración `013` (probada en PostgreSQL local).

**Commits `0f82373`, `3861452` — avisos.** Se construyó la Edge Function `avisos-proyectos` (correo al asignar y correo con alerta roja al vencer; envío por Resend o SMTP de Google; `pg_cron` diario) y la migración `014`. Por decisión de la agencia ("la parte del correo es compleja") se pausaron los correos: migración `015` apaga la tarea programada y agrega `asignacion_vista`; en su lugar, aviso dentro de la intranet ("Tienes una tarea nueva asignada", etiqueta "Nueva") y alerta roja de vencidas en Inicio, en la pestaña y en el tablero.

**Commit `66ee82e` — comentarios nuevos.** Migración `016`: `tarea_lecturas` y `comentarios_sin_leer()`. El responsable (y quien creó la tarjeta) ve "Tienes un comentario nuevo" en Inicio, marca azul en la tarjeta y contador en la pestaña; se revisa cada 2 minutos sin interrumpir a quien escribe.
- Se probó y se descartó (por pedido) un rediseño estilo Trello con arrastre táctil; quedó la versión de lista de proyectos + kanban.

## Fase 5 · Excel completo y supervisor = gerencia (14 de noviembre)

**Commit `5ac39fc` — exportar asistencia por rango y con todas las personas.** Diagnóstico con datos reales: faltaban personas en los informes porque (a) quien marcaba sin horario fijo quedaba fuera y (b) quien tenía rol de gerente pero sí marcaba quedaba fuera. Solución: `marcaAsistencia(x, malla)` incluye a gerentes con horario; informes incluyen a quien marcó sin horario ("Sin horario · marcó N días"); exportación con Desde/Hasta, "Este mes", "Mes pasado", una fila por persona y día, columna Observación y **verificación** personas × días = filas antes de descargar (resultado visible en el panel).

**Commit `ac38c70` — supervisor con los mismos permisos que la gerencia.** Migración `017`: `es_gerencia()`, `lidera_sede()` y `puede_publicar()` incluyen al supervisor. Las cuentas siguen limitadas a colaboradores.

## Fase 6 · Seguridad de la marcación (23 de noviembre)

**Commit `4e6a2d7`.** Pedido: impedir marcar desde el celular, con un ejemplo de otra agencia. Hallazgos en los datos: la IP de la oficina ya había cambiado una vez y había marcas desde redes móviles. Migración `018_seguridad_marcacion`:
- `ip_cliente()` (primera IP de `x-forwarded-for`, la pone el servidor), `huella_llave()` (SHA-256).
- Control 1: IP por sede en `sedes.ips_oficina` (IPv6 se registra como red /64).
- Control 2: `equipos_autorizados`; el navegador guarda una llave secreta en `localStorage` (`wakanda-equipo`) y el servidor solo su huella.
- `motivo_bloqueo()`, `marcar(p_tipo, p_llave)` (se reemplazó la firma anterior), `mi_conexion()`, `registrar_bloqueo()`, `marcas_bloqueadas`, `autorizar_equipo()`, `oficina_registrar_ip()`, `oficina_quitar_ip()`, `ips_recientes()`.
- Pantalla "Oficina" (menú del nombre y botón en Asistencia): interruptores con validaciones (no activar sin IP o sin computadores), "Tu conexión ahora", IP registradas por sede, IP recientes con etiqueta "probablemente la oficina / casa o celular", lista de computadores (renombrar, quitar, última marca), intentos bloqueados, aviso "¿Cambió la IP de la oficina?" cuando 3+ personas son bloqueadas desde una IP nueva, recomendaciones sobre programas de acceso remoto.
- En Inicio, aviso previo "Desde este dispositivo no se puede marcar".
- Probado en PostgreSQL local (bloqueo de celular, red móvil, IPv6 de la misma red, registro de intentos).

**Commit `5f8b260`** — acceso directo a la pantalla desde Asistencia (no se encontraba en el menú).

**Commit `8a7f270` — la IP se actualiza sola.** Migración `019_ip_automatica`: con el control 2 encendido, cuando dos computadores autorizados (o el único) se conectan desde la misma IP nueva en menos de 12 horas, `aprender_ip()` la registra y quita las IP con 3 días sin marcas; historial en `ips_cambios`; interruptor "Actualizar la IP sola". Error encontrado en la prueba local: variable PL/pgSQL `ip` ambigua con la columna en `on conflict` (se renombró a `ipc`).

**Manuales.** Manual sencillo con capturas anotadas y portada de marca para la persona encargada (Claude Docs). Las capturas se generaron con Playwright sobre el simulador, con IP y personas de ejemplo.

## Fase 7 · Cuentas y administración (24 de noviembre al 4 de diciembre)

- Se otorgó administración completa a un segundo gerente (cambio de datos, sin código; detalle en la bitácora privada).
- **Commit `876c7e4` — eliminar definitivamente.** Acción `eliminar` en `crear-usuario` (desplegada como versión 5): solo cuentas sin marcaciones, solicitudes, solicitudes revisadas ni comunicados (al borrar el usuario de Auth se borrarían en cascada sus marcas); nunca la propia ni una de administración; confirmación escribiendo ELIMINAR.

## Fase 8 · Reglas de cálculo y malla (9 de diciembre)

**Commit `6179a71` — almuerzo y permisos por horas.**
- Almuerzo: la duración ya se medía desde la salida real; se agregó `regresoEsperado()` ("Debes volver HH:MM" en el pase, "Debe volver" en Asistencia) y el estado "Almuerzo excedido N min" en vivo; la novedad muestra el exceso ("Almuerzo 75 min (+15)").
- Permisos: los de día completo ya se consideraban; los **por horas** no. Migración `020_permisos_por_horas` y `turnoConPermiso()`: el permiso que cubre el inicio corre la entrada esperada; el que cubre el final corre la salida; el que cubre toda la jornada cuenta como permiso. Aplica en Asistencia, Informes (también meses anteriores, porque se recalculan), Excel (columna Observación) y en el pase ("Tienes un permiso aprobado hoy de … a …").

**Commit `3b71241` — horas de permiso válidas.** Un permiso tenía las horas al revés (a. m./p. m.); se corrigió el dato con la confirmación de la agencia, se agregó validación en el formulario y la restricción `solicitudes_horas_validas` (migración `021`).

**Commit `1bc4e74` — "Marca jornada".** Migración `022`: `perfiles.marca_jornada`. Para comerciales que trabajan en la calle: siguen usando la intranet pero no ven el pase de jornada ni aparecen en asistencia, informes, Excel ni indicadores. Casilla en Equipo (administración y supervisor). La migración se aplicó **antes** de publicar la página porque la página consulta la columna nueva.

**Commits `35cf912`, `35a4d6b`, `e67b861` — malla ordenada.** Quien no marca jornada no aparece en la malla; Semana muestra solo a quien tiene turnos esa semana (aviso aparte con quien no tiene horario); Horario fijo solo a quien lo tiene; lista "Agregar a la malla" en ambas vistas con toda persona activa fuera de la malla (etiquetada "sin horario", "gerencia" o "no marca jornada"); si no marca jornada, pide confirmar y la vuelve a activar.

## Fase 9 · Continuidad (17 de diciembre)

- Se verificó que todo el código esté en `main` (último commit de funcionalidad `e67b861`) y se escribieron `docs/CONTINUIDAD.md`, esta bitácora y la bitácora operativa privada.
- Se tomó una foto del estado de producción (ver bitácora privada): control 2 encendido con 11 computadores, control 1 apagado, IP automática encendida y aprendiendo IP nuevas, 30 turnos, 2 proyectos con 7 tarjetas.

---

## Lecciones técnicas

1. Tablas nuevas: RLS + `grant` a `authenticated` y `service_role` (la exposición automática está apagada).
2. Valor nuevo de enum: en una migración aparte.
3. Columnas nuevas que la página lee: aplicar la migración antes de publicar.
4. API con máximo 1000 filas: paginar con `todas()`.
5. Publicar siempre subiendo `?v=` en `index.html`.
6. Desplegar funciones con `slug` explícito y desde un commit ya subido (`file_url` de raw.githubusercontent.com).
7. Probar reglas de seguridad en PostgreSQL local y la interfaz en el simulador antes de publicar; decir siempre qué se probó y qué no.
8. Nunca pegar llaves secretas en chats ni archivos; los secretos de funciones se escriben en el panel de Supabase.
