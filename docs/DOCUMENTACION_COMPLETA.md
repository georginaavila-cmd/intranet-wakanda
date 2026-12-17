# Intranet Wakanda Travel · Documentación completa

Documento de referencia del proyecto: qué es, qué herramientas intervienen y para qué sirve cada una, cómo están organizados los datos y los permisos, cómo se usa y se edita cada pantalla, cómo se dan y quitan accesos, cómo se publica, cómo se prueba y qué hacer ante los problemas más comunes.

Versión del documento: 17 de diciembre de 2026 · Versión publicada de la intranet: `20261209f`.

> Este archivo vive en un repositorio **público**. Por eso no incluye nombres del equipo, correos, IP ni datos personales. Esos datos están en la bitácora operativa privada (repositorio privado `proyectos`, archivo `intranet/BITACORA_OPERATIVA.md`).
> Documentos relacionados: [`CONTINUIDAD.md`](CONTINUIDAD.md) (guía para retomar el trabajo y mapa del código) y [`BITACORA.md`](BITACORA.md) (historial de todo lo construido).

---

## Índice

1. [Resumen](#1-resumen)
2. [Herramientas que intervienen](#2-herramientas-que-intervienen)
3. [Arquitectura: cómo encajan las piezas](#3-arquitectura-cómo-encajan-las-piezas)
4. [Accesos: quién entra a qué y cómo se cambia](#4-accesos-quién-entra-a-qué-y-cómo-se-cambia)
5. [Roles y permisos dentro de la intranet](#5-roles-y-permisos-dentro-de-la-intranet)
6. [Módulos (pestañas) uno por uno](#6-módulos-pestañas-uno-por-uno)
7. [Reglas de cálculo de asistencia](#7-reglas-de-cálculo-de-asistencia)
8. [Base de datos](#8-base-de-datos)
9. [Seguridad](#9-seguridad)
10. [Cómo se hace un cambio (de principio a fin)](#10-cómo-se-hace-un-cambio-de-principio-a-fin)
11. [Cómo se prueba](#11-cómo-se-prueba)
12. [Problemas frecuentes y qué hacer](#12-problemas-frecuentes-y-qué-hacer)
13. [Configuración editable](#13-configuración-editable)
14. [Pendientes y mejoras posibles](#14-pendientes-y-mejoras-posibles)
15. [Glosario](#15-glosario)

---

## 1. Resumen

La intranet es el espacio de trabajo interno de la agencia, con dos sedes (Colombia y República Dominicana). Reemplaza hojas de cálculo y mensajes sueltos con una sola página web donde cada persona:

- **marca su jornada** (entrada, salida a almorzar, regreso y salida) con la hora del servidor;
- ve su **horario** de la semana y las **herramientas** de trabajo;
- lee los **comunicados** y confirma que los leyó;
- pide **vacaciones, permisos e incapacidades** con soportes;
- ve y actualiza las **tareas de proyectos** que le asignan.

La gerencia, además:

- arma la **malla de horarios**;
- revisa la **asistencia** del día y los **informes** con indicadores, y los descarga a Excel;
- aprueba solicitudes y publica comunicados;
- administra las **cuentas**;
- lleva el **tablero de proyectos**;
- controla **desde dónde** se puede marcar (red de la oficina y computadores autorizados).

Es una página estática (no hay servidor propio) publicada en GitHub Pages, que guarda y lee todo en Supabase. La seguridad está en la base de datos: aunque alguien manipule la página, solo puede ver o cambiar lo que su rol permite.

**Dirección de la intranet:** https://georginaavila-cmd.github.io/intranet-wakanda/

---

## 2. Herramientas que intervienen

### 2.1 En producción (lo que usa el equipo todos los días)

| Herramienta | Para qué sirve en este proyecto | Qué función cumple | Dónde se administra |
|---|---|---|---|
| **GitHub** (repositorio `georginaavila-cmd/intranet-wakanda`) | Guardar el código y su historial | Cada cambio queda registrado (commit) y se puede revertir. Es la fuente de la página publicada | github.com, cuenta dueña del repositorio |
| **GitHub Pages** | Publicar la página web | Sirve gratis los archivos de la rama `main` en la dirección de la intranet. Cada `push` publica en ~1 minuto (proceso "pages build and deployment") | Repositorio → Settings → Pages |
| **Supabase** (proyecto `tlppvxbusfocsgqppnbr`, región East US) | Todo el "servidor": datos, usuarios, archivos y funciones | Ver las filas siguientes | supabase.com, panel del proyecto |
| Supabase **Postgres** | Base de datos | Guarda personas, horarios, marcas, comunicados, solicitudes, proyectos, configuración. Las **reglas RLS** deciden quién ve y cambia cada fila. Las **funciones SQL** hacen las operaciones delicadas (marcar, aprobar, calcular la malla) | Panel → Table Editor / SQL Editor |
| Supabase **Auth** | Usuarios y contraseñas | Inicio de sesión con correo y contraseña. Las cuentas no se registran solas: las crea la administración | Panel → Authentication |
| Supabase **Storage** | Archivos privados | Bucket `comunicados` (imágenes de comunicados) y bucket `soportes` (soportes de solicitudes). Nada es público: se abren con enlaces firmados temporales solo para quien tiene permiso | Panel → Storage |
| Supabase **Edge Functions** | Operaciones que necesitan la llave secreta | `crear-usuario`: crear, editar, restablecer contraseña, desactivar, reactivar y eliminar cuentas. `avisos-proyectos`: correos de Proyectos (instalada, en pausa) | Panel → Edge Functions (y sus **Secrets**) |
| Extensiones **pg_cron / pg_net** | Tareas programadas y llamadas HTTP desde la base | Se usaron para la revisión diaria de tareas vencidas por correo; hoy no hay ninguna tarea programada | SQL (`cron.job`) |
| **supabase-js 2.45.4** | Librería que conecta la página con Supabase | Alojada dentro del repositorio (`assets/vendor/`) para no depender de servidores externos que algunas redes bloquean | Archivo en el repositorio |
| **Google Fonts** (Lato y Jost) | Tipografías de la marca | Se cargan sin bloquear la página; si no cargan, se usa una tipografía del sistema | — |
| **Navegador** (Chrome, Edge, etc.) | Donde corre la intranet | Guarda la sesión y, en los computadores autorizados, la **llave del computador** (`localStorage`, clave `wakanda-equipo`) | Cada computador |

### 2.2 Para construir y mantener (no las usa el equipo)

| Herramienta | Para qué sirve | Notas |
|---|---|---|
| **Claude Code** (este asistente) | Escribir y probar el código, aplicar cambios en Supabase, publicar | Trabaja en un contenedor en la nube; lo que no se sube a GitHub se pierde al cerrar la sesión |
| **Composio** | Conexión autorizada entre el asistente y Supabase (y otras apps) | Herramientas: `SUPABASE_BETA_RUN_SQL_QUERY` (consultas y correcciones), `SUPABASE_APPLY_A_MIGRATION` (cambios de estructura), `SUPABASE_DEPLOY_FUNCTION` (funciones), `SUPABASE_UPDATE_A_FUNCTION`, `SUPABASE_INVOKE_EDGE_FUNCTION`, `SUPABASE_GET_FUNCTION`. La conexión se administra en la cuenta de Composio del dueño |
| **Simulador** (`pruebas/demo.html` + `pruebas/supabase-simulado.js`) | Probar la interfaz sin tocar datos reales | Un Supabase falso en memoria con personas y casos de prueba. Contraseña de prueba `clave1234` |
| **Playwright + Chromium** | Abrir el simulador automáticamente, hacer clics y tomar capturas | Ya instalado en el entorno del asistente |
| **PostgreSQL 16 local** | Probar las reglas de seguridad antes de aplicarlas | Con `supabase/pruebas/00_simular_supabase.sql` imita `auth.uid()` y los roles de Supabase |
| **Claude Docs** | Manuales para personas (con capturas) | Manual "Seguridad de la marcación" y manual técnico genérico (enlaces en `CONTINUIDAD.md`) |
| **Repositorio privado `proyectos`** | Decisiones iniciales, prototipo, sistema de diseño y bitácora operativa con datos internos | Carpeta `intranet/` y `referencia/sistema-diseno/` |

### 2.3 Herramientas externas que aparecen dentro de la intranet

En Inicio hay accesos directos (tabla `herramientas`): OMNIAXIS (AppSheet), Wakanda Documentos, KAM 360 y Pasajeros. La intranet solo guarda el nombre, la descripción, el ícono y el enlace; cada herramienta tiene su propio acceso.

---

## 3. Arquitectura: cómo encajan las piezas

```
Navegador de la persona
  └─ index.html + assets/app.js (GitHub Pages)
        │  llave pública (assets/config.js)
        ▼
Supabase
  ├─ Auth .............. inicio de sesión
  ├─ Postgres + RLS .... datos y reglas de quién ve/cambia qué
  │    └─ funciones SQL  marcar(), malla_efectiva(), revisar_solicitud(), …
  ├─ Storage ........... imágenes de comunicados y soportes (privados)
  └─ Edge Functions .... crear-usuario (usa la llave secreta, que nunca sale de Supabase)
```

- La página **no tiene secretos**: la llave pública solo permite lo que las reglas RLS dejan hacer a la persona que inició sesión.
- Las operaciones que necesitan más poder (crear cuentas, cambiar contraseñas de otros) pasan por la Edge Function `crear-usuario`, que verifica quién llama y qué puede hacer.
- La **hora de las marcas** la pone el servidor, no el computador de la persona.
- **Versiones**: `index.html` carga los archivos con `?v=AAAAMMDDx`. Al publicar se cambia ese número. La página compara su versión con la publicada y se recarga sola si hay una nueva.

---

## 4. Accesos: quién entra a qué y cómo se cambia

Hay **cuatro niveles de acceso**, y cada uno se administra en un lugar distinto.

### 4.1 Acceso a la intranet (personas del equipo)

| Acción | Dónde | Quién puede | Cómo |
|---|---|---|---|
| Crear una cuenta | Intranet → **Equipo → Crear cuenta** | Administración (cualquier rol); supervisor (solo colaboradores) | Nombre, correo corporativo, sede, área y rol. Se muestra una contraseña temporal **una sola vez**: copiarla y entregarla por un canal privado. Al primer ingreso la persona crea su contraseña y acepta el tratamiento de datos |
| Restablecer la contraseña | Equipo → **Nueva contraseña** | Igual que arriba | Genera otra contraseña temporal; la persona la cambia al entrar |
| Editar nombre o correo | Equipo → **Editar** | Igual que arriba | El correo de acceso cambia de inmediato; la contraseña no cambia. No permite correos repetidos |
| Cambiar rol, sede o área | Listas de la fila en Equipo | Rol: solo administración. Sede/área: administración y supervisor (colaboradores) | Se guarda al elegir |
| Que no marque jornada | Casilla **Marca jornada** en Equipo | Administración y supervisor (colaboradores) | Apagada: la persona usa la intranet pero no ve el pase de jornada ni aparece en malla, asistencia, informes ni Excel |
| Retirar a alguien | Equipo → **Desactivar** | Administración; supervisor (colaboradores) | Ya no puede entrar; su historial se conserva. **Reactivar** lo devuelve |
| Borrar una cuenta | Equipo → **Eliminar definitivamente** | Administración; supervisor (colaboradores) | Solo cuentas **sin historial** (sin marcas, solicitudes ni comunicados), por ejemplo creadas por error. Hay que escribir ELIMINAR. Nunca la propia ni una de administración |
| Dar administración | Solo por SQL (`update perfiles set es_admin = true where …`) | Quien tenga acceso a Supabase | Administración = control total de cuentas, incluidas las de gerencia. Darlo con cuidado |
| Quitar administración | SQL (`es_admin = false`) | Igual | — |

Reglas que se cumplen siempre: nadie cambia su propia cuenta desde Equipo; el supervisor nunca toca cuentas de gerencia, directoras, administración ni otros supervisores; nadie aprueba sus propias solicitudes.

### 4.2 Acceso a Supabase (datos y configuración técnica)

- Lo tiene la **cuenta dueña** del proyecto en supabase.com.
- **Dar acceso a otra persona técnica:** Supabase → Organization → Team → Invite (rol Developer o Admin). Quitarlo desde la misma pantalla.
- **Secretos de las Edge Functions** (por ejemplo, para activar los correos): Panel → Edge Functions → Secrets. Se escriben ahí y nunca en el código ni en un chat.
- **Llave secreta (service_role) y contraseña de la base:** solo en el panel. Si alguna vez se filtran, se regeneran en Project Settings → API / Database.

### 4.3 Acceso al código (GitHub)

- Repositorio `georginaavila-cmd/intranet-wakanda`, **público** (necesario para GitHub Pages gratis). Cualquiera puede leer el código, pero solo los colaboradores pueden cambiarlo.
- **Dar acceso de escritura:** GitHub → repositorio → Settings → Collaborators → Add people. Quitarlo en la misma pantalla.
- El repositorio `proyectos` es **privado**: ahí están los datos internos.

### 4.4 Acceso del asistente (Claude Code + Composio)

- El asistente cambia el código porque la sesión tiene acceso a los repositorios de GitHub de la cuenta.
- Toca Supabase a través de la conexión **Composio**. Para quitarle el acceso, se desconecta Supabase en la cuenta de Composio. Para dárselo, se vuelve a conectar.

---

## 5. Roles y permisos dentro de la intranet

Roles (`rol`): **colaborador**, **supervisor**, **directora**, **gerente**. Aparte existe la marca **administración** (`es_admin`), que se suma a cualquier rol.

| Puede… | Colaborador | Directora | Supervisor | Gerente | Administración |
|---|---|---|---|---|---|
| Marcar su jornada (si "Marca jornada" está encendido) | ✓ | ✓ | ✓ | ✓* | ✓* |
| Ver la malla | ✓ | ✓ | ✓ | ✓ | ✓ |
| Editar malla, horario fijo y turnos | — | su sede | todas | todas | todas |
| Leer comunicados | ✓ | ✓ | ✓ | ✓ | ✓ |
| Publicar comunicados | — | ✓ | ✓ | ✓ | ✓ |
| Pedir solicitudes | ✓ (si el módulo está activo) | ✓ | ✓ | ✓ | ✓ |
| Revisar solicitudes | si es revisor | si es revisor | ✓ | ✓ | ✓ |
| Activar el módulo y asignar revisores | — | — | ✓ | ✓ | ✓ |
| Asistencia e Informes | — | su sede | todas | todas | todas |
| Proyectos (tablero completo) | — | — | ✓ | ✓ | ✓ |
| Mis tareas (solo sus tarjetas) | si tiene tarjetas | si tiene tarjetas | — | — | — |
| Seguridad de la marcación | — | — | ✓ | ✓ | ✓ |
| Equipo (cuentas) | — | — | solo colaboradores | — | todas |

\* Los gerentes sin horario asignado no cuentan en asistencia ni en informes. Si se les asigna horario, sí cuentan.

Desde el 14 de noviembre de 2026 el **supervisor tiene los mismos permisos que la gerencia** (funciones `es_gerencia()`, `lidera_sede()` y `puede_publicar()`), y además administra cuentas de colaboradores.

---

## 6. Módulos (pestañas) uno por uno

Para cada módulo: qué hace, quién lo usa, cómo se usa y cómo se edita (en la intranet y en el código). En el código, todo está en `assets/app.js`; las funciones se encuentran con `grep -n "function nombre" assets/app.js`.

### 6.1 Acceso (inicio de sesión)
- **Qué hace:** inicio de sesión con correo y contraseña. El primer ingreso obliga a cambiar la contraseña temporal y a aceptar el tratamiento de datos (Ley 1581 de 2012).
- **Cambiar la contraseña:** el menú del nombre → **Cambiar contraseña**.
- **Código:** `loginView`, `claveView`, `datosView`, `cargarUsuario`.

### 6.2 Inicio
- **Pase de jornada:** muestra el turno del día y los cuatro pasos (Entrada, Salida a almuerzo, Regreso, Salida) con la hora programada. Al marcar, guarda la hora del servidor y evalúa la marca ("A tiempo", "Tarde N min", "Almuerzo N min", "Salió N min antes").
  - Después de salir a almorzar, muestra **"Debes volver HH:MM"**, calculado desde la hora real de salida más el tiempo de almuerzo del turno.
  - Si hay un **permiso por horas** aprobado, avisa el horario ajustado del día.
  - Si hay vacaciones, permiso de día completo o incapacidad, dice "Hoy no tienes que marcar".
  - Si los controles de seguridad están encendidos y el dispositivo no puede marcar, lo advierte antes ("Desde este dispositivo no se puede marcar").
  - A quien tiene "Marca jornada" apagado le muestra "No tienes que marcar jornada".
- **Herramientas:** tarjetas con enlaces (tabla `herramientas`; se editan por SQL: nombre, descripción, ícono, pie, enlace, orden, activo).
- **Comunicados recientes**, **mis solicitudes**, **Tu semana** (mini malla).
- **Avisos**: comunicados sin confirmar; tareas vencidas (rojo); tarea nueva asignada; comentarios nuevos en tareas.
- **Código:** `cargarInicio`, `inicioView`, `paseView`, `herramientasView`, `semanaView`.

### 6.3 Malla de horarios
Tres vistas:
- **Semana:** la malla real de la semana elegida. Se llena sola con el horario fijo de cada persona; tocar una celda hace un **cambio puntual** solo ese día (borde verde). Para quitarlo: "Volver al horario fijo".
  - Solo muestra a quien tiene turnos esa semana. Debajo lista a quien no tiene horario.
  - Navegación: Anterior, Siguiente y "Esta semana".
- **Horario fijo:** el turno de cada persona por día de la semana (lunes a sábado; los días sin turno son Descanso). Solo muestra a quien tiene horario fijo.
- **Turnos:** las franjas de cada sede (nombre, entrada, salida a almorzar, regreso, salida). **Agregar turno** crea "Turno N". Cambiar las horas de un turno cambia el horario de todos los que lo tienen.
- **Agregar a la malla** (en Semana y en Horario fijo): lista desplegable con toda persona activa que no está en la malla. Cada una va marcada como "sin horario", "gerencia" o "no marca jornada". Si se elige a alguien que no marca jornada, la intranet pide confirmar y se lo vuelve a activar.
- Las personas se agrupan por área, con chips de color por turno y una leyenda.
- **Quién edita:** líderes de su sede, supervisores y gerencia.
- **Datos:** `horario_base` (horario fijo), `malla` (cambios puntuales), `turnos`; función `malla_efectiva()`.
- **Código:** `cargarMalla`, `mallaView`, `semanaMallaView`, `horarioFijoView`, `turnosView`, `agregarAMallaView`.

### 6.4 Comunicados
- Publican gerencia, supervisor y directoras, para todo el equipo, un área o una sede. Pueden llevar varias imágenes (se reducen a 1920 px y se guardan en privado) y pedir **confirmación de lectura**.
- Para cada persona: aviso en Inicio, número en la pestaña, comunicados pendientes resaltados, filtro "Sin confirmar" y botón **Confirmar lectura**.
- Quien publica y la gerencia ven cuántos confirmaron y quién falta. Se puede fijar un comunicado y eliminarlo.
- **Buscador** con resaltado. Al tocar una imagen se abre en grande.
- **Código:** `cargarComunicados`, `comunicadosView`, `notaView`, `lightboxView`.

### 6.5 Solicitudes
- **Tipos:** vacaciones, permiso (por días o **por horas**) e incapacidad. Se puede adjuntar un soporte (foto o PDF) y cancelar mientras esté pendiente.
- **Validaciones:** la fecha "hasta" no puede ser antes de "desde", y en los permisos por horas la hora final debe ser posterior a la inicial (evita confundir a. m. y p. m.). La base de datos también lo exige.
- **Revisión:** los revisores asignados aprueban o rechazan con comentario. Nadie revisa las suyas.
- **Configuración (gerencia/supervisor):** activar o apagar el módulo y definir revisores (persona, sede, tipos y nivel "ver" o "aprobar").
- **Efecto en asistencia:** lo aprobado de días completos cuenta como ausencia justificada. Los permisos por horas ajustan el horario esperado (sección 7).
- **Soportes:** bucket privado `soportes`. Solo los ven la persona, quien revisa y la gerencia.
- **Código:** `cargarSolicitudes`, `solicitudesView`, `solFormView`, `revisoresView`, `enviarSolicitud`.

### 6.6 Asistencia
- **Qué muestra:** el estado de cada persona en el día elegido: turno, horario, las cuatro marcas con su evaluación, permiso si lo tiene, y el estado.
  - Estados posibles: Al día, Tarde, Sin marcar entrada, Por llegar, Aún no inicia, Descanso, Vacaciones, Permiso, Almuerzo excedido, Marcó sin horario asignado.
  - Indicadores arriba: al día, con novedad, sin marcar, descanso o por llegar.
- **Selector de día:** Anterior, Siguiente, Hoy y calendario.
- **Exportar a Excel:** panel con Desde/Hasta, "Este mes" y "Mes pasado".
  - Descarga una fila por persona y por día: fecha, día, persona, correo, sede, área, turno, horario, marcas, estado, novedades y observación.
  - Antes de descargar **verifica** que estén todas las personas y todos los días, y muestra el resultado ("N personas × M días = K filas").
- **Seguridad de la marcación:** acceso directo con el botón del mismo nombre.
- **Código:** `cargarAsistencia`, `asistenciaView`, `estadoEn`, `exportarAsistencia`, `exportarAsistenciaView`.

### 6.7 Informes
- **Período:** mes (últimos 12) o rango Desde/Hasta (máximo un año). Filtros por sede y área.
- **Indicadores:** puntualidad contra la meta, llegadas tarde y minutos, almuerzos largos, salidas antes, horas extra, jornadas sin marcar y días con permiso.
- Gráfica de llegadas tarde por día, ranking, detalle por persona (al tocar una fila) y confirmación de comunicados.
- **Exportar a Excel:** un resumen por persona, con columna Observación.
- **Quién entra:** quien marca sin horario aparece como "Sin horario · marcó N días", porque no se le puede medir la puntualidad. Las personas con "Marca jornada" apagado no aparecen.
- **Código:** `cargarInforme`, `calcularInforme`, `informesView`, `exportarInforme`.

### 6.8 Equipo
Ver la sección 4.1. La tabla muestra a cada persona con su sede, área, rol, estado y la casilla "Marca jornada". Tiene un buscador por nombre o correo.
- **Código:** `equipoView`, `recargarPersonas`, `funcionCuentas` (llama a la Edge Function `crear-usuario`).

### 6.9 Proyectos
- **Lista de proyectos:** indicadores (activos, actividades abiertas, vencidas, avance promedio), tarjetas de proyecto con color, fechas, responsable y avance. Se crean con **Nuevo proyecto**; se archivan o eliminan desde **Editar proyecto** (para eliminar hay que escribir ELIMINAR).
- **Tablero:** cuatro columnas (Por hacer, En curso, En revisión, Hecho).
  - **Agregar tarjeta** crea una actividad. Las tarjetas se arrastran entre columnas; al llegar a Hecho quedan en 100 %.
  - Se puede buscar y filtrar por responsable.
- **Ficha de la tarjeta:**
  - columna, responsable (persona de la intranet o **externo** escrito a mano), prioridad (con color), inicio y fecha límite;
  - avance con un deslizador, y un avance sugerido según los pasos marcados;
  - descripción y lista de pasos;
  - **seguimiento** (comentarios con fecha y autor). Los comentarios nuevos aparecen resaltados.
- **Mis tareas:** quien no es gerencia y tiene tarjetas asignadas ve solo las suyas.
  - Puede moverlas de columna, ajustar el avance, marcar y agregar pasos y comentar.
  - El título, las fechas, la prioridad y el responsable solo los cambia la gerencia (lo impide el trigger `tareas_proteger`).
- **Avisos dentro de la intranet:**
  - **Tarea nueva:** la etiqueta "Nueva" queda hasta que la persona abre la tarjeta.
  - **Comentario nuevo:** aplica al responsable y a quien creó la tarjeta. Se revisa cada 2 minutos.
  - **Tareas vencidas:** alerta en rojo.
- **Correos:** existe la función `avisos-proyectos` (correo al asignar y al vencer), pero está **en pausa**. Para activarla hay que configurar en Supabase los secretos `RESEND_API_KEY`, o `SMTP_USUARIO` + `SMTP_CLAVE` (con contraseña de aplicación de Google), y `CORREO_REMITENTE`. Luego se vuelve a programar la tarea diaria con `cron.schedule` (ver la migración 014).
- **Código:** `cargarProyectos`, `proyectosView`, `listaProyectosView`, `tableroView`, `misTareasView`, `modalTarjetaView`, `modalProyectoView`.

### 6.10 Seguridad de la marcación ("Oficina")
Se abre desde Asistencia → **Seguridad de la marcación**, o desde el menú del nombre.
- **Control 1 · Solo desde la red de la oficina.** La marca solo se acepta si llega desde una IP registrada de la sede.
  - Pantalla: "Tu conexión ahora", **Registrar como IP de la oficina**, lista de IP registradas con **Quitar**, campo para agregar una IP a mano.
  - Muestra las IP desde las que se marcó en los últimos 30 días, con la etiqueta "probablemente la oficina", "casa o celular" o "IP anterior de la oficina".
  - Las IPv6 se registran como la red completa de la oficina (/64).
- **Control 2 · Solo desde computadores autorizados.** En cada computador de la oficina, alguien de gerencia entra y toca **Autorizar este computador**.
  - El navegador guarda una llave secreta y el servidor guarda solo su huella.
  - Lista de computadores con nombre editable, fecha de autorización, última marca y **Quitar**.
  - Si se borran los datos del navegador, se usa otro navegador o una ventana de incógnito, hay que autorizar de nuevo.
  - Este es el control que bloquea los celulares aunque estén en el Wi‑Fi de la oficina.
- **Actualizar la IP sola:** con el control 2 encendido, cuando dos computadores autorizados (o el único) se conectan desde la misma IP nueva en menos de 12 horas, esa IP se registra sola y se quitan las que llevan 3 días sin marcas. Todo queda en el **Historial de cambios de IP**.
- **Intentos bloqueados:** quién intentó marcar desde dónde y por qué.
- **Aviso "¿Cambió la IP de la oficina?":** aparece si 3 o más personas fueron bloqueadas desde una misma IP nueva.
- **Protecciones al encender:** no deja activar el control 1 sin una IP registrada, ni el control 2 sin un computador autorizado.
- **Si algo sale mal:** apagar los interruptores; todos vuelven a marcar de inmediato.
- **Límite:** programas de acceso remoto (AnyDesk, TeamViewer, Escritorio remoto) no se pueden detectar desde una página web. Se evitan desinstalándolos y quitando el permiso de instalar programas.
- **Código:** `cargarOficina`, `oficinaView`. **Base de datos:** migraciones 018 y 019.

### 6.11 Guía de uso
- Manual dentro de la intranet, con secciones según el rol de quien la abre: entrar la primera vez, marcar, malla, solicitudes, líderes, gerencia, supervisores, Mis tareas, Proyectos, preguntas frecuentes.
- **Editar:** en `guiaView`, lista `partes`. Cada sección tiene `id`, título `t`, condición `si:` (a quién se muestra) y `html`.

---

## 7. Reglas de cálculo de asistencia

| Regla | Cómo funciona |
|---|---|
| Quién cuenta | Personas activas con "Marca jornada" encendido. Los gerentes solo si tienen horario asignado (`marcaAsistencia`) |
| Horario del día | El cambio puntual de la malla si existe; si no, el horario fijo; si el horario fijo no tiene ese día, Descanso (`malla_efectiva`). Aplica desde el 5 de octubre de 2026 |
| Llegada tarde | Entrada real − entrada del turno > tolerancia de entrada (5 min) |
| Almuerzo | Se mide **desde la hora real de salida** a almorzar. Permitido = duración del almuerzo del turno + tolerancia (5 min). Si pasa ese tiempo sin marcar el regreso: "Almuerzo excedido N min" |
| Salida antes | Salida real antes de la salida del turno |
| Horas extra | Salida más de 30 min después de la salida del turno |
| Ausencias de día completo | Vacaciones, permiso o incapacidad aprobados: el día no cuenta como falta ni como tarde |
| Permiso por horas | Si cubre el inicio del turno (empieza hasta 15 min después de la entrada), la entrada esperada pasa al fin del permiso. Si cubre el final, la salida esperada pasa al inicio del permiso. Si cubre toda la jornada (±15 min), el día cuenta como permiso. Si queda a mitad del día, solo se anota |
| Días que se miden en informes | Solo días ya cerrados (antes de hoy) con turno que tiene horario |
| Puntualidad | 1 − (llegadas tarde ÷ jornadas trabajadas), contra la meta (95 %) |

Estas reglas viven en `assets/app.js` (`evaluar`, `estadoEn`, `turnoConPermiso`, `permisoHoras`, `regresoEsperado`, `calcularInforme`), así que **un cambio de regla se aplica también a los meses anteriores**, porque los informes se recalculan cada vez que se abren.

---

## 8. Base de datos

### 8.1 Tablas

| Tabla | Qué guarda |
|---|---|
| `sedes` | Sedes, zona horaria e IP de la oficina (`ips_oficina`) |
| `areas` | Áreas de la agencia |
| `perfiles` | Una fila por persona: nombre, correo, sede, área, rol, administración, activo, aceptación de datos, marca jornada |
| `turnos` | Franjas por sede (código, nombre, horas). `D` Descanso y `V` Vacaciones sin horas |
| `horario_base` | Horario fijo: persona × día de la semana → turno |
| `malla` / `malla_historial` | Cambios puntuales de la malla y su historial |
| `marcas` | Marcas de jornada (persona, fecha, tipo, hora del servidor, IP) |
| `herramientas` | Accesos de Inicio |
| `configuracion` | Ajustes (sección 13) |
| `comunicados`, `comunicado_imagenes`, `comunicado_lecturas` | Comunicados, sus imágenes y quién confirmó |
| `solicitudes`, `solicitud_adjuntos`, `revisores` | Solicitudes, soportes y quién revisa |
| `proyectos`, `tareas`, `tarea_items`, `tarea_comentarios`, `tarea_lecturas` | Proyectos, tarjetas, pasos, seguimiento y lecturas |
| `equipos_autorizados`, `marcas_bloqueadas`, `ip_vistas`, `ips_cambios` | Seguridad de la marcación |

### 8.2 Funciones principales

| Función | Para qué |
|---|---|
| `marcar(tipo, llave)` | Única forma de crear una marca: valida el orden, los controles de seguridad y pone la hora del servidor |
| `malla_efectiva(desde, hasta)` | Horario real de cada persona por día |
| `ausencias_aprobadas(desde, hasta)` | Ausencias aprobadas de día completo |
| `permisos_por_horas(desde, hasta)` | Permisos aprobados por horas |
| `revisar_solicitud(…)` | Aprobar o rechazar |
| `es_admin()`, `es_gerencia()`, `es_supervisor()`, `lidera_sede(s)`, `puede_publicar()`, `puede_gestionar_cuentas()` | Permisos que usan las reglas RLS |
| `mi_conexion`, `motivo_bloqueo`, `registrar_bloqueo`, `autorizar_equipo`, `oficina_registrar_ip`, `oficina_quitar_ip`, `ips_recientes`, `aprender_ip` | Seguridad de la marcación |
| `comentarios_sin_leer`, `es_responsable_tarea` | Proyectos |

### 8.3 Migraciones (orden de instalación)

| N.º | Qué hace |
|---|---|
| 001 | Esquema base, funciones y reglas RLS |
| 002 | Buckets privados `comunicados` y `soportes` |
| 003 | Datos iniciales (sedes, áreas, turnos, herramientas, configuración) |
| 004 | `ausencias_aprobadas` y borrado de soportes |
| 005 | Permisos del rol de servicio (corrige la creación de cuentas) |
| 006 | Permiso para gestionar cuentas sin ser administración |
| 007–008 | Rol Supervisor |
| 009–010 | Supervisor edita malla y turnos |
| 011 | Horario fijo y `malla_efectiva` |
| 012–016 | Proyectos (tablero, responsables, avisos, comentarios sin leer) |
| 017 | Supervisor con permisos de gerencia |
| 018–019 | Seguridad de la marcación e IP automática |
| 020 | Permisos por horas |
| 021 | Validación de horas de permiso |
| 022 | Marca jornada |

`supabase/instalar_todo.sql` contiene todas, en orden, para instalar desde cero.

---

## 9. Seguridad

- **Reglas en la base (RLS):** cada consulta pasa por reglas según quién inició sesión. La página puede ser pública porque los datos no lo son.
- **Sin secretos en la página:** solo la llave pública. La llave secreta vive en Supabase y la usa la Edge Function `crear-usuario`.
- **Marcas a prueba de manipulación:** solo se crean con `marcar()`, que pone la hora del servidor, exige el orden, evita duplicados y aplica los controles de red y de computador.
- **Archivos privados:** las imágenes y los soportes se abren con enlaces firmados temporales.
- **Cuentas:** sin registro libre; contraseña temporal obligatoria de cambiar; correos únicos; borrado solo sin historial.
- **Datos personales:** aceptación del tratamiento de datos al primer ingreso. Ningún dato personal en el repositorio público.
- **Cuenta dueña:** no se comparte. Los administradores pueden cambiar cualquier cuenta, así que solo se da administración a personas de total confianza.
- **Reglas de trabajo:** nunca pegar llaves ni contraseñas en un chat o archivo.

---

## 10. Cómo se hace un cambio (de principio a fin)

1. **Entender el pedido** y ubicar la pestaña en el mapa (`CONTINUIDAD.md`, sección "3 bis").
2. **¿Es un dato o es código?** Si es un dato (turno, rol, horario, herramienta, configuración), casi siempre se cambia desde la intranet o con SQL. Si es una función nueva o una regla, se cambia en el código.
3. **Base de datos:** si hace falta, una migración nueva `supabase/migrations/0NN_nombre.sql`. Debe incluir RLS y `grant` a `authenticated` y `service_role`. Se prueba en PostgreSQL local y se aplica con Composio (`SUPABASE_APPLY_A_MIGRATION`) **antes** de publicar la página, si la página la necesita. Luego se agrega a `instalar_todo.sql`.
4. **Código:** se edita `assets/app.js` / `assets/app.css`, se verifica con `node --check assets/app.js` y se prueba en el simulador.
5. **Publicar:** cambiar `?v=` en `index.html` (los 4 archivos), hacer commit en `main` y `git push`. GitHub Pages publica en ~1 minuto.
6. **Edge Functions:** desplegar con `SUPABASE_DEPLOY_FUNCTION`, con el `slug` y el `file_url` del archivo en un commit ya subido.
7. **Comunicar:** si alguien no ve el cambio, presiona **Ctrl + F5**.
8. **Registrar:** actualizar `docs/BITACORA.md` (y la bitácora privada si se tocaron datos de personas).

---

## 11. Cómo se prueba

- **Interfaz:** copiar `pruebas/demo.html` a `demo-test.html` en la raíz, ejecutar `python3 -m http.server 8765` y abrir `http://localhost:8765/demo-test.html`.
  - Usuarios de prueba: la administradora simulada, `camilo@x.co` (supervisor), `natalia@x.co`, `felipe@x.co`, `yoselin@x.co`, `carla@x.co` (sin horario), `dora@x.co` (gerente con horario).
  - La contraseña de todos es `clave1234`.
  - Automatizado con Playwright: `NODE_PATH=$(npm root -g) node script.js`.
  - Borrar `demo-test.html` antes de hacer commit.
- **Reglas de seguridad:** en PostgreSQL 16 local se ejecuta `supabase/pruebas/00_simular_supabase.sql` y luego las migraciones. Se prueba con `set role authenticated`, `set request.jwt.claim.sub = '<id>'` y `set request.headers = '{"x-forwarded-for":"…"}'`.
- **Pruebas en producción:** se hacen solo con lectura o con datos de prueba que se borran después. Siempre se informa qué se probó y qué no.

---

## 12. Problemas frecuentes y qué hacer

| Problema | Qué hacer |
|---|---|
| No veo un cambio recién publicado | **Ctrl + F5**. Si sigue igual, revisar en GitHub (Actions) que "pages build and deployment" terminó |
| Se queda en "Cargando la intranet…" | A los 20 s aparece un diagnóstico con botón Reintentar. Probar Ctrl + F5, otra red o cerrar otras pestañas de la intranet. La librería ya está alojada en la intranet y las peticiones tienen tiempo máximo y reintento |
| Alguien olvidó la contraseña | Equipo → **Nueva contraseña** y entregar la temporal por un canal privado |
| "Solo puedes marcar desde la red de la oficina" estando en la oficina | La IP cambió. En Seguridad de la marcación, registrar la nueva (aviso rojo o botón Registrar). Con el control 2 encendido se registra sola cuando dos computadores autorizados se conectan |
| "Este equipo no está autorizado" en un computador de la oficina | Se borraron los datos del navegador o se cambió de navegador. Autorizarlo de nuevo y quitar el registro viejo |
| Nadie puede marcar | Apagar los controles en Seguridad de la marcación mientras se revisa |
| Falta alguien en Asistencia o Informes | Revisar en Equipo que esté activo y con "Marca jornada" encendido, y en Malla que tenga horario. Los gerentes sin horario no cuentan |
| Un permiso no se refleja | Debe estar **aprobado**. Los permisos por horas ajustan la entrada o la salida solo si cubren el inicio o el final del turno |
| No se puede eliminar una cuenta | Tiene historial: desactivarla en su lugar |
| Error al crear una cuenta "Ya existe una cuenta con ese correo" | Buscar la cuenta (puede estar desactivada) y reactivarla o editar su correo |

---

## 13. Configuración editable

| Dato | Dónde se cambia |
|---|---|
| Turnos (horas y nombres) | Malla → Turnos |
| Horario fijo y cambios puntuales | Malla → Horario fijo / Semana |
| Módulo de solicitudes y revisores | Solicitudes (gerencia/supervisor) |
| Controles de marcación e IP automática | Seguridad de la marcación |
| Personas, roles, sede, área, Marca jornada | Equipo |
| Tolerancias (entrada y almuerzo, minutos) | SQL: `configuracion`, clave `tolerancias` (`{"entrada_min":5,"almuerzo_min":5}`) |
| Meta de puntualidad | SQL: `configuracion`, clave `meta_puntualidad` (`{"porcentaje":95}`) |
| Fecha desde la que aplica el horario fijo | SQL: `configuracion`, clave `inicio_horarios` |
| Herramientas de Inicio | SQL: tabla `herramientas` |
| Sedes y áreas | SQL: tablas `sedes` y `areas` |
| Textos de la Guía de uso | Código: `guiaView` |

---

## 14. Pendientes y mejoras posibles

- Pedir **IP fija** al proveedor de internet antes de encender el control 1 (la IP de la oficina cambia con frecuencia).
- Asignar horario fijo a las personas que marcan sin horario.
- Cargar horarios y la IP de la sede República Dominicana cuando se use.
- Activar los **correos** de Proyectos si se decide (sección 6.9).
- Opcionales ya ofrecidos:
  - proteger la cuenta dueña frente a otros administradores;
  - limitar Seguridad de la marcación solo a gerentes;
  - ocultar el pase de jornada a los gerentes;
  - arrastrar tarjetas en el celular (tablero estilo Trello).
- Pendientes de definición del inicio: sistema operativo de los computadores, logo en SVG y versión en blanco.

---

## 15. Glosario

| Término | Significado |
|---|---|
| **RLS** | Reglas de seguridad por fila en la base de datos: deciden qué filas ve o cambia cada persona |
| **Migración** | Archivo SQL numerado que cambia la estructura de la base de datos |
| **Edge Function** | Pequeño programa en Supabase que usa la llave secreta sin exponerla |
| **Llave pública / secreta** | La pública va en la página y no da poderes especiales; la secreta da acceso total y nunca sale de Supabase |
| **Horario fijo** | Turno de cada persona por día de la semana; llena la malla sola |
| **Cambio puntual** | Cambio de turno solo en una fecha; manda sobre el horario fijo |
| **Malla efectiva** | El horario real de una persona en una fecha (cambio puntual o, si no hay, horario fijo) |
| **Tolerancia** | Minutos de gracia antes de contar una llegada tarde o un almuerzo largo |
| **Marca jornada** | Casilla que indica si la persona registra asistencia |
| **IP** | Dirección del internet desde el que se conecta un equipo; en la oficina es la misma para todos |
| **Computador autorizado** | Computador de la oficina con la llave guardada en su navegador |
| **`?v=`** | Número de versión en `index.html` que obliga al navegador a cargar los archivos nuevos |
| **GitHub Pages** | Servicio de GitHub que publica la página desde el repositorio |
| **Composio** | Conexión que permite al asistente operar Supabase en nombre del dueño |
