# Intranet Wakanda Travel

Intranet del equipo de Wakanda Travel: pase de jornada (entrada, almuerzo y salida), malla de horarios con horario fijo, turnos, asistencia, comunicados con imágenes y confirmación de lectura, solicitudes de vacaciones, permisos e incapacidades, informes con exportación a Excel, proyectos (kanban), seguridad de la marcación (IP de la oficina y computadores autorizados) y administración de cuentas.

> **Para retomar el trabajo** (por ejemplo, en un chat nuevo): leer [`docs/CONTINUIDAD.md`](docs/CONTINUIDAD.md) y la bitácora [`docs/BITACORA.md`](docs/BITACORA.md).
> **Documentación completa** (herramientas, accesos, roles, cada módulo, reglas, base de datos, problemas frecuentes): [`docs/DOCUMENTACION_COMPLETA.md`](docs/DOCUMENTACION_COMPLETA.md).

- **Página:** https://georginaavila-cmd.github.io/intranet-wakanda/ (GitHub Pages, rama `main`)
- **Datos:** Supabase, proyecto `tlppvxbusfocsgqppnbr` (East US). Cuenta dueña: `georgina.avila@wakanda.travel`.
- **Diseño y decisiones:** prototipo y `DECISIONES.md` en el repositorio `proyectos`, carpeta `intranet/`.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html` | La página. No necesita compilación |
| `assets/app.js` | La aplicación (JavaScript sin dependencias; supabase-js 2.45.4 alojado en `assets/vendor/`) |
| `assets/estilos.css`, `assets/app.css` | Estilos con el sistema de diseño de Wakanda |
| `assets/config.js` | URL y llave **pública** de Supabase. Nunca pongas aquí la llave secreta |
| `supabase/migrations/` | Base de datos 001 a 022: tablas, reglas de seguridad (RLS), carpetas de archivos, datos iniciales y cada cambio posterior. `supabase/instalar_todo.sql` las une |
| `supabase/functions/crear-usuario/` | Cuentas: crear, editar, restablecer contraseña, desactivar, reactivar y eliminar (administración; supervisor solo colaboradores) |
| `supabase/functions/avisos-proyectos/` | Correos de Proyectos (instalada, en pausa) |
| `docs/` | Guía de continuidad y bitácora de trabajo |
| `supabase/pruebas/` | Pruebas de permisos para un PostgreSQL local |
| `pruebas/demo.html` | La página con un Supabase simulado, para probar la interfaz sin conexión (contraseña de prueba: `clave1234`) |

## Seguridad

La página es pública, pero los datos no: cada consulta pasa por las reglas de la base de datos. La hora de cada marca la pone el servidor, nadie puede marcar dos veces lo mismo, la malla solo la editan quienes lideran la sede, los supervisores y la gerencia, las cuentas las crea la administración (y el supervisor, solo de colaboradores), y la marcación se puede limitar a la red de la oficina y a computadores autorizados. Ver `supabase/migrations/001_esquema.sql`.

## Cómo se crea una cuenta

1. La administración entra a **Equipo → Crear cuenta** con el nombre, el correo corporativo, la sede, el área y el rol.
2. La intranet genera una contraseña temporal y la muestra una sola vez. Se le entrega a la persona por un canal privado.
3. Al entrar por primera vez, la persona crea su propia contraseña y acepta el tratamiento de datos (Ley 1581 de 2012).
