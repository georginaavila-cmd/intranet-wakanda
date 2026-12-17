# Guía de continuidad · Intranet Wakanda Travel

Este documento permite retomar el trabajo en un chat nuevo sin perder contexto. Léelo completo antes de cambiar algo.
El historial detallado de lo construido está en [`BITACORA.md`](BITACORA.md). La documentación funcional completa (herramientas, accesos, roles y cada módulo) está en [`DOCUMENTACION_COMPLETA.md`](DOCUMENTACION_COMPLETA.md). Los datos operativos con nombres de personas,
correos e IP están en una bitácora **privada** (ver "Dónde está cada cosa"), porque este repositorio es **público**.

Última actualización: 17 de diciembre de 2026 (versión publicada `20261209f`, commit `e67b861`).

---

## 1. Qué es

Intranet del equipo de una agencia de viajes con dos sedes (Colombia y República Dominicana). Todo en español.

| Módulo | Para qué | Quién lo ve |
|---|---|---|
| Inicio | Pase de jornada (marcar entrada, salida a almuerzo, regreso, salida), herramientas, comunicados, solicitudes propias, "Tu semana", avisos | Todos |
| Malla | Horarios: vista Semana, Horario fijo por persona, Turnos (franjas) | Todos ven; editan líderes de sede, supervisores, gerencia |
| Comunicados | Publicar con imágenes, confirmar lectura, seguimiento | Todos leen; publican gerencia, supervisor y directoras |
| Asistencia | Estado del día por persona, selector de día, Excel por rango, acceso a Seguridad de la marcación | Gerencia, supervisor y directoras (su sede) |
| Informes | Indicadores por mes o rango, gráfica, ranking, detalle por persona, Excel | Gerencia, supervisor y directoras (su sede) |
| Solicitudes | Vacaciones, permisos (por días o por horas) e incapacidades con soporte; revisores asignados | Según módulo activo y revisores |
| Equipo | Crear, editar, nueva contraseña, desactivar/reactivar, eliminar (sin historial), rol, sede, área, "Marca jornada" | Administración (todo) y supervisor (solo colaboradores) |
| Proyectos | Tablero kanban de proyectos de la agencia | Gerencia y supervisor; quien tiene tarjetas asignadas ve "Mis tareas" |
| Seguridad de la marcación ("Oficina") | Control 1 (IP de la oficina), control 2 (computadores autorizados), IP automática, intentos bloqueados | Gerencia y supervisor |
| Guía de uso | Manual dentro de la intranet, por rol | Todos |

## 2. Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Página publicada | https://georginaavila-cmd.github.io/intranet-wakanda/ (GitHub Pages, rama `main` de este repositorio, sin compilación) |
| Código | Este repositorio, `georginaavila-cmd/intranet-wakanda` (**público**) |
| Base de datos, archivos y funciones | Supabase, proyecto `tlppvxbusfocsgqppnbr` (región East US). URL `https://tlppvxbusfocsgqppnbr.supabase.co` |
| Llave pública (va en la página, es segura) | `assets/config.js` (`sb_publishable_…`) |
| Llave secreta / contraseña de la base | **Nunca** en el código ni en un chat. Solo en el panel de Supabase |
| **Lista de pendientes** (estado, responsable, fechas) | Repositorio **privado** `georginaavila-cmd/proyectos`, rama `claude/happy-keller-hdui7k`, archivo `intranet/PENDIENTES.md`. Actualizarla al cerrar o abrir un pendiente |
| Bitácora operativa privada (personas, roles, IP, computadores, cambios hechos a datos) | Repositorio **privado** `georginaavila-cmd/proyectos`, rama `claude/happy-keller-hdui7k`, archivo `intranet/BITACORA_OPERATIVA.md` |
| Decisiones iniciales y prototipo | Repositorio privado `proyectos`, carpeta `intranet/` (`DECISIONES.md`, `prototipo/`) |
| Sistema de diseño de la marca | Repositorio privado `proyectos`, carpeta `referencia/sistema-diseno/` |
| Manual "Seguridad de la marcación" para la encargada (con capturas) | Documento de Claude Docs: https://claude.ai/artifact/VAcymDRGgMZhXCEpANBDc6 |
| Manual técnico genérico (sin datos de la agencia) | Documento de Claude Docs: https://claude.ai/code/artifact/e6312f50-0c7a-4429-b9fe-0cb4fdd957cc |

## 3. Estructura del repositorio

| Ruta | Qué es |
|---|---|
| `index.html` | La página. Carga `assets/vendor/supabase-2.45.4.js`, `config.js` y `app.js` con `?v=AAAAMMDDx`. Tiene un "vigía" que a los 20 s de "Cargando" muestra un diagnóstico |
| `assets/app.js` | Toda la aplicación (~2150 líneas, JavaScript sin dependencias, dentro de una función autoejecutable). Estado global `S`, vistas que devuelven HTML como texto, `render()` y listeners delegados en `document` |
| `assets/estilos.css` | Sistema de diseño (tokens: `--navy #1f3f63`, `--teal #00a8a8`, Lato 900 para títulos, Jost para texto; solo tema claro) |
| `assets/app.css` | Estilos propios de cada módulo (malla, kanban, oficina, etc.) |
| `assets/config.js` | URL y llave pública de Supabase |
| `assets/vendor/` | supabase-js 2.45.4 alojado aquí (antes venía de jsDelivr y algunas redes lo bloqueaban) |
| `assets/logo-wakanda.png` | Logo |
| `supabase/migrations/001…022` | Base de datos completa en orden (ver sección 6) |
| `supabase/instalar_todo.sql` | Las 22 migraciones unidas, para instalar desde cero |
| `supabase/functions/crear-usuario/` | Edge Function de cuentas (crear, editar, restablecer, desactivar, reactivar, eliminar) |
| `supabase/functions/avisos-proyectos/` | Edge Function de correos de Proyectos (instalada pero **en pausa**: no hay secretos de correo ni tarea programada) |
| `supabase/pruebas/` | Pruebas de permisos para un PostgreSQL local (`00_simular_supabase.sql` crea `auth.uid()`, roles, etc.) |
| `pruebas/demo.html` + `pruebas/supabase-simulado.js` | La intranet con un Supabase simulado en memoria para probar la interfaz sin conexión |
| `docs/` | Esta guía y la bitácora |

## 3 bis. Mapa rápido: dónde se edita cada pestaña

Todo está en `assets/app.js` (estilos en `assets/app.css`). Buscar por nombre de función con `grep -n "function nombre" assets/app.js` (los números de línea cambian).

| Pestaña / pantalla | Carga los datos | Dibuja la pantalla | Tablas de Supabase |
|---|---|---|---|
| Menú, pestañas, permisos de cada pestaña | `cargarUsuario` (arranque) | `appView` (lista `tabs`), mapa `vistas`, `ir(view)` | `perfiles`, `sedes`, `areas`, `turnos`, `herramientas`, `configuracion` |
| Acceso, cambio de contraseña, datos personales | — | `loginView`, `claveView`, `datosView` | Auth |
| Inicio (pase de jornada, herramientas, "Tu semana", avisos) | `cargarInicio` | `inicioView`, `paseView`, `herramientasView`, `semanaView`; avisos `alertaVencidas`, `alertaNuevas`, `alertaComentarios`, `avisoLectura` | `marcas` (vía `marcar()`), `herramientas` |
| Malla (Semana, Horario fijo, Turnos) | `cargarMalla` | `mallaView`, `semanaMallaView`, `horarioFijoView`, `turnosView`, `agregarAMallaView` | `horario_base`, `malla` (cambios), `turnos`, función `malla_efectiva` |
| Comunicados | `cargarComunicados` | `comunicadosView`, `notaView`, `lightboxView` | `comunicados`, `comunicado_imagenes`, `comunicado_lecturas`, bucket `comunicados` |
| Asistencia (+ Excel por rango) | `cargarAsistencia` | `asistenciaView`, `estadoEn`, `exportarAsistenciaView`, `exportarAsistencia` | `marcas`, `malla_efectiva`, `ausencias_aprobadas`, `permisos_por_horas` |
| Informes | `cargarInforme` | `informesView`, `calcularInforme`, `exportarInforme` | igual que Asistencia + `comunicado_lecturas` |
| Solicitudes | `cargarSolicitudes` | `solicitudesView`, `solFormView`, `revisoresView`, `enviarSolicitud` | `solicitudes`, `solicitud_adjuntos`, `revisores`, bucket `soportes`, `revisar_solicitud()` |
| Equipo (cuentas) | `recargarPersonas` | `equipoView`; acciones con `funcionCuentas` → Edge Function `crear-usuario` | `perfiles`, Auth |
| Proyectos / Mis tareas | `cargarProyectos` | `proyectosView`, `listaProyectosView`, `tableroView`, `misTareasView`, `modalTarjetaView`, `modalProyectoView` | `proyectos`, `tareas`, `tarea_items`, `tarea_comentarios`, `tarea_lecturas` |
| Seguridad de la marcación (Oficina) | `cargarOficina` | `oficinaView` | `sedes.ips_oficina`, `equipos_autorizados`, `marcas_bloqueadas`, `ips_cambios`, `configuracion` |
| Guía de uso | — | `guiaView` (lista `partes`, una sección por rol con `si:`) | — |

Reglas de cálculo compartidas: `evaluar` (llegada tarde, almuerzo, salida), `turnoConPermiso` y `permisoHoras` (permisos por horas), `regresoEsperado` (almuerzo), `marcaAsistencia` (quién cuenta), `tol()` (tolerancias), `PASOS` (las cuatro marcas), `ROLES`, `esGerencia`, `lideraSede`, `editaMalla`, `gestionaCuentas`, `puedeTocarCuenta`.

Eventos: un solo listener por tipo en `document`: `submit` (formularios por `id`), `click` (botones por `data-*` o `data-accion`), `change` (selects, casillas, interruptores), `input` (buscadores, deslizadores), `keydown` (Escape cierra), `focusout` (celdas de la malla). Para agregar una acción: poner `data-algo` en el botón y un `if (b.dataset.algo)` en el listener de `click`.

Estado global: objeto `S` (por ejemplo `S.malla`, `S.asistencia`, `S.inf`, `S.sol`, `S.equipo`, `S.pj`, `S.ofi`, `S.config`, `S.personas`). Tras cambiar datos: recargar con la función `cargar…` de la pestaña y llamar `render()`.

**Cambios de datos sin tocar código** (nombres de turnos, herramientas de Inicio, tolerancias, meta de puntualidad, roles, IP, etc.): casi todo se hace desde la propia intranet (Malla → Turnos, Equipo, Solicitudes, Oficina). Lo que no tiene pantalla (herramientas de Inicio, `tolerancias`, `meta_puntualidad`) se cambia con SQL en las tablas `herramientas` y `configuracion`.

## 4. Cómo se publica un cambio

1. Editar `assets/app.js` / `assets/app.css` (y la migración si hay cambio de base de datos).
2. Comprobar sintaxis: `node --check assets/app.js`.
3. Probar en el simulador (sección 7).
4. **Subir la versión** en `index.html`: reemplazar `?v=20261209f` por la fecha de hoy y una letra (`20261217a`, `20261217b`…) en los 4 lugares (estilos.css, app.css, config.js, app.js). Sin esto, los navegadores siguen con la versión vieja. La página compara su versión con la publicada y se recarga sola (`revisarVersion()`), pero igual conviene pedir **Ctrl + F5** a quien no vea el cambio.
5. Commit en `main` y `git push origin main`. GitHub Pages publica en ~1 minuto ("pages build and deployment").
6. Si hay migración: aplicarla en Supabase **antes** de publicar la página si la página nueva lee columnas nuevas (si no, la página se rompe al consultar una columna que no existe). Luego agregarla al final de `supabase/instalar_todo.sql` con su encabezado `-- ═══ 0NN_nombre ═══` y actualizar el texto "001 a 0NN" del encabezado.

Firma de los commits que se venían usando (autor `Claude <noreply@anthropic.com>`), mensaje en español: primera línea corta, cuerpo explicando qué y por qué.

## 5. Cómo se trabaja con Supabase desde el chat

No hay CLI de Supabase instalada. Se usó la conexión **Composio** (cuenta de Supabase ya conectada):

| Para | Herramienta Composio | Notas |
|---|---|---|
| Aplicar una migración | `SUPABASE_APPLY_A_MIGRATION` (`ref`, `name` = `0NN_nombre`, `query` = el SQL) | Se registra en el historial de migraciones de Supabase |
| Consultar o corregir datos | `SUPABASE_BETA_RUN_SQL_QUERY` (`ref`, `query`) | Para llamar `malla_efectiva()` no usar `read_only: true` (falla). Para cambios de datos, usar `returning` y verificar |
| Desplegar una Edge Function | `SUPABASE_DEPLOY_FUNCTION` (`ref`, **`slug`**, `file_url` = enlace raw de GitHub al archivo en un commit ya subido) | Sin `slug` crea una función con nombre aleatorio. Conserva `verify_jwt` |
| Cambiar `verify_jwt` | `SUPABASE_UPDATE_A_FUNCTION` | `crear-usuario` va con `verify_jwt: true`; `avisos-proyectos` con `false` |
| Probar una función | `SUPABASE_INVOKE_EDGE_FUNCTION` | |
| Estado del proyecto | `SUPABASE_GETS_PROJECT_S_SERVICE_HEALTH_STATUS` | |

Detalles de la base:
- **"Automatically expose new tables" está apagado**: toda tabla nueva necesita `grant` explícito a `authenticated` (lo que pueda hacer la página) y a `service_role` (funciones), además de RLS.
- La API devuelve **máximo 1000 filas** por consulta: en la página se usa `todas()` para paginar (marcas, malla efectiva, tareas).
- Funciones `security definer` llevan `set search_path = public`. Los `revoke … from public, anon` + `grant … to authenticated` son la norma.
- Un valor nuevo de un `enum` no se puede usar en la misma transacción que lo crea (por eso 007 y 008 están separadas).
- En PL/pgSQL, no nombrar variables igual que columnas usadas en `on conflict` (error "column reference is ambiguous").

## 6. Modelo de datos y reglas (resumen)

**Tablas principales:** `sedes` (con `zona_horaria` e `ips_oficina inet[]`), `areas`, `perfiles` (`rol`, `es_admin`, `activo`, `acepto_datos`, `marca_jornada`), `turnos` (por sede: `codigo`, `entrada`, `salida_almuerzo`, `regreso_almuerzo`, `salida`; `D` = Descanso, `V` = Vacaciones sin horas), `horario_base` (persona × día 1–7 → turno), `malla` (solo **cambios puntuales**), `malla_historial`, `marcas` (persona, fecha, tipo, hora del servidor, ip), `herramientas`, `configuracion` (clave/valor JSON), `comunicados` + `comunicado_imagenes` + `comunicado_lecturas`, `solicitudes` + `solicitud_adjuntos` + `revisores`, `proyectos` + `tareas` + `tarea_items` + `tarea_comentarios` + `tarea_lecturas`, `equipos_autorizados`, `marcas_bloqueadas`, `ip_vistas`, `ips_cambios`.

**Roles** (`rol_t`): `colaborador`, `supervisor`, `directora`, `gerente`; más la marca `es_admin` (administración).

| Función SQL | Devuelve verdadero para |
|---|---|
| `es_admin()` | `es_admin` y activo |
| `es_gerencia()` | rol gerente **o supervisor**, o `es_admin` (desde 017 el supervisor = gerencia) |
| `lidera_sede(s)` | gerencia/supervisor/admin, o directora de esa sede |
| `puede_publicar()` | gerente, supervisor, directora o admin |
| `es_supervisor()` | rol supervisor |
| `puede_gestionar_cuentas()` | admin o supervisor |

**Configuración** (`configuracion`): `tolerancias` (`entrada_min`, `almuerzo_min`, hoy 5 y 5), `meta_puntualidad` (95 %), `modulo_solicitudes` (`activo`), `inicio_horarios` (`fecha` desde la que aplica el horario fijo: 2026-10-05), `validar_ip`, `validar_equipo`, `ip_automatica` (cada uno `{activo: bool}`).

**Funciones de negocio:**
- `marcar(p_tipo, p_llave)` — única forma de crear marcas; hora del servidor; orden entrada → salida_almuerzo → regreso_almuerzo → salida; aplica `aprender_ip()` y `motivo_bloqueo()` (controles 1 y 2).
- `malla_efectiva(desde, hasta)` — por persona y fecha: el cambio puntual si existe; si no, el horario fijo; los días sin turno en el horario fijo = Descanso. Solo devuelve personas con horario fijo o con cambios.
- `ausencias_aprobadas(desde, hasta)` — solicitudes aprobadas **de día completo**.
- `permisos_por_horas(desde, hasta)` — solicitudes aprobadas **por horas** (020).
- `revisar_solicitud()` — aprobar/rechazar (nadie revisa las suyas).
- `mi_conexion(p_llave)`, `registrar_bloqueo()`, `autorizar_equipo()`, `oficina_registrar_ip()`, `oficina_quitar_ip()`, `ips_recientes()`, `aprender_ip()` — seguridad de la marcación (018–019).
- `comentarios_sin_leer()`, `es_responsable_tarea()`, trigger `tareas_proteger` (el responsable no-gerencia solo cambia columna, orden y avance), trigger `tareas_avisos` — Proyectos.

**Reglas de cálculo de asistencia (en `assets/app.js`):**
- `marcaAsistencia(x, malla)`: cuenta quien tiene `marca_jornada` encendido y (no es gerente, o es gerente con horario asignado).
- `estadoEn(x, fecha, A)`: estado de una persona en un día con `A = {malla, marcas, ausencias, permisos}`. Días pasados = cerrados; futuros = no iniciados.
- `evaluar(paso, minutos, turno, marcas)`: entrada tarde si pasa la tolerancia; **almuerzo medido desde la salida real a almorzar**, permitido = duración del almuerzo del turno + tolerancia; salida antes; extra > 30 min.
- `regresoEsperado(t, m)`: salida real a almorzar + duración del almuerzo del turno ("Debes volver …", "Almuerzo excedido").
- `turnoConPermiso(t, pm)`: un permiso por horas que cubre el inicio corre la entrada al fin del permiso; si cubre el final, corre la salida al inicio del permiso; si cubre toda la jornada (±15 min), el día cuenta como permiso.
- `calcularInforme()`: incluye a quien tiene horario, a quien marcó sin horario (sale "Sin horario · marcó N días") y a los activos.
- `exportarAsistencia(desde, hasta)`: una fila por persona y día; verifica `personas × días = filas` antes de descargar.

**Malla (interfaz):** Semana muestra solo a quien tiene turnos esa semana; Horario fijo solo a quien tiene horario fijo; la lista "Agregar a la malla" ofrece a toda persona activa fuera de la malla (sin horario, gerencia o con "Marca jornada" apagado; en este último caso pide confirmar y la vuelve a activar).

## 7. Cómo probar

**Simulador de la interfaz** (no toca datos reales):
```bash
cd intranet-wakanda
cp pruebas/demo.html demo-test.html          # demo.html carga rutas relativas a la raíz
python3 -m http.server 8765 &                # luego abrir http://localhost:8765/demo-test.html
```
Usuarios simulados (contraseña `clave1234`): la administradora (primer ingreso pide cambiar contraseña con `#c1`/`#c2` y aceptar datos con `[data-accion=aceptarDatos]`), `camilo@x.co` (supervisor), `natalia@x.co`, `felipe@x.co`, `yoselin@x.co`, `carla@x.co` (sin horario), `dora@x.co` (gerente con horario). El simulador trae proyectos, tarjetas, un permiso por horas y casos de prueba; `window.__ip` cambia la IP simulada. Con Playwright: `NODE_PATH=$(npm root -g) node script.js` (Chromium ya instalado; no ejecutar `playwright install`). Borrar `demo-test.html` antes del commit.

**Permisos en PostgreSQL local** (PostgreSQL 16 en `/usr/lib/postgresql/16/bin`): iniciar un clúster como usuario `postgres` en una carpeta de su propiedad, ejecutar `supabase/pruebas/00_simular_supabase.sql` y luego las migraciones en orden; probar con `set role authenticated; set request.jwt.claim.sub = '<uuid>'; set request.headers = '{"x-forwarded-for":"1.2.3.4"}';`. `pg_cron` no existe localmente (la 014 falla en ese punto; no afecta lo demás).

## 8. Seguridad y reglas que no se rompen

- La cuenta dueña (administración principal) **no se comparte con nadie**. No escribir la llave secreta ni la contraseña de la base en ningún archivo ni chat.
- Este repositorio es **público**: no agregar correos, IP, nombres del equipo ni datos personales en código o documentos. Para eso está la bitácora privada.
- La seguridad real está en RLS y en las funciones; la interfaz solo decide qué mostrar.
- Nunca borrar cuentas con historial: se desactivan (`eliminar` en `crear-usuario` lo impide si hay marcas, solicitudes o comunicados).

## 9. Pendientes conocidos (la lista viva está en `proyectos/intranet/PENDIENTES.md`)

- **IP de la oficina cambiante:** el proveedor la cambia con frecuencia (varias veces en noviembre y diciembre). El control 1 está apagado; el control 2 está encendido y la IP automática la va aprendiendo. Recomendación: pedir IP fija antes de encender el control 1.
- **Correos de Proyectos** en pausa: para activarlos hay que configurar `RESEND_API_KEY` o `SMTP_USUARIO`/`SMTP_CLAVE` (+ `CORREO_REMITENTE`) en los secretos de Edge Functions y volver a programar `cron.schedule('avisos-tareas-vencidas', …)` (ver 014).
- Personas activas sin horario fijo (se ven en la lista "Agregar a la malla").
- Sede República Dominicana sin IP registrada y sin horarios cargados.
- Pendientes de decisión heredados de `DECISIONES.md` (sistema de los computadores, logo en SVG, etc.).

## 10. Cómo arrancar el chat nuevo

Pega algo así al empezar:

> Vamos a continuar con la intranet de Wakanda Travel. Lee primero `docs/CONTINUIDAD.md` y `docs/BITACORA.md` del repositorio `georginaavila-cmd/intranet-wakanda`, y `intranet/BITACORA_OPERATIVA.md` e `intranet/PENDIENTES.md` del repositorio privado `georginaavila-cmd/proyectos` (rama `claude/happy-keller-hdui7k`). Supabase: proyecto `tlppvxbusfocsgqppnbr`, se maneja con la conexión Composio. Publica en `main` subiendo la versión `?v=` de `index.html`. Todo en español.
