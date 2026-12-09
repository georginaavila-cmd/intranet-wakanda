-- Intranet Wakanda Travel · instalación completa (001 + 002 + 003). Pegar todo en SQL Editor y ejecutar una sola vez.

-- ════════ migrations/001_esquema.sql ════════
-- Intranet Wakanda Travel · esquema base
-- Tablas, funciones y reglas de seguridad (RLS). Cada persona solo ve y cambia lo que su rol permite.
-- Se ejecuta una vez en el editor SQL de Supabase (o con `supabase db push`).

create extension if not exists pgcrypto;

-- ─── Tipos ─────────────────────────────────────────────────────────────
create type rol_t as enum ('colaborador', 'directora', 'gerente');
create type marca_t as enum ('entrada', 'salida_almuerzo', 'regreso_almuerzo', 'salida');
create type solicitud_tipo_t as enum ('vacaciones', 'permiso', 'incapacidad');
create type solicitud_estado_t as enum ('pendiente', 'aprobada', 'rechazada');
create type nivel_revisor_t as enum ('ver', 'aprobar');
create type destino_t as enum ('todos', 'area', 'sede');

-- ─── Organización ──────────────────────────────────────────────────────
create table sedes (
  id smallserial primary key,
  nombre text not null unique,
  zona_horaria text not null default 'America/Bogota',
  ips_oficina inet[] not null default '{}'          -- IP pública de la oficina; se llena en la etapa final
);

create table areas (
  id smallserial primary key,
  nombre text not null unique
);

create table perfiles (
  id uuid primary key references auth.users on delete cascade,
  nombre text not null,
  correo text not null unique,
  area_id smallint references areas,
  sede_id smallint not null references sedes,
  rol rol_t not null default 'colaborador',
  es_admin boolean not null default false,          -- crea cuentas y configura la intranet (la dueña)
  activo boolean not null default true,
  acepto_datos timestamptz,                         -- autorización de tratamiento de datos (Ley 1581 de 2012)
  creado timestamptz not null default now()
);

-- Configuración editable desde el panel (módulos, tolerancias, metas).
create table configuracion (
  clave text primary key,
  valor jsonb not null,
  actualizado timestamptz not null default now()
);

-- ─── Funciones de permiso ──────────────────────────────────────────────
-- security definer: leen perfiles sin quedar atrapadas en sus propias reglas.
create function mi_perfil() returns perfiles
language sql stable security definer set search_path = public as $$
  select * from perfiles where id = auth.uid() and activo
$$;

create function es_gerencia() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and (rol = 'gerente' or es_admin))
$$;

create function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and es_admin)
$$;

-- La gerencia lidera todas las sedes; cada directora, la suya.
create function lidera_sede(s smallint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from perfiles
    where id = auth.uid() and activo
      and (rol = 'gerente' or es_admin or (rol = 'directora' and sede_id = s))
  )
$$;

create function sede_de(persona uuid) returns smallint
language sql stable security definer set search_path = public as $$
  select sede_id from perfiles where id = persona
$$;

create function config(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select valor from configuracion where clave = k
$$;

-- ─── Turnos y malla ────────────────────────────────────────────────────
create table turnos (
  id serial primary key,
  sede_id smallint not null references sedes,
  codigo text not null,
  nombre text not null,
  entrada time,                                     -- null = sin horario (descanso, vacaciones)
  salida_almuerzo time,
  regreso_almuerzo time,
  salida time,
  activo boolean not null default true,
  unique (sede_id, codigo),
  check ((entrada is null) = (salida is null)),
  check ((salida_almuerzo is null) = (regreso_almuerzo is null))
);

create table malla (
  persona_id uuid not null references perfiles on delete cascade,
  fecha date not null,
  turno_id int not null references turnos,
  primary key (persona_id, fecha)
);

create table malla_historial (
  id bigserial primary key,
  persona_id uuid not null,
  fecha date not null,
  turno_antes int,
  turno_despues int,
  cambiado_por uuid default auth.uid(),
  cambiado_en timestamptz not null default now()
);

create function registrar_cambio_malla() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into malla_historial (persona_id, fecha, turno_antes, turno_despues)
  values (coalesce(new.persona_id, old.persona_id), coalesce(new.fecha, old.fecha),
          case when tg_op = 'INSERT' then null else old.turno_id end,
          case when tg_op = 'DELETE' then null else new.turno_id end);
  return coalesce(new, old);
end $$;

create trigger malla_historial_trg after insert or update or delete on malla
for each row execute function registrar_cambio_malla();

-- ─── Marcas de asistencia ──────────────────────────────────────────────
-- Nadie inserta marcas directo: solo con la función marcar(), que pone la hora del servidor.
create table marcas (
  id bigserial primary key,
  persona_id uuid not null references perfiles on delete cascade,
  fecha date not null,
  tipo marca_t not null,
  hora timestamptz not null default now(),
  ip inet,
  corregida_por uuid,                               -- si una líder la corrigió
  unique (persona_id, fecha, tipo)
);

create function marcar(p_tipo marca_t) returns marcas
language plpgsql security definer set search_path = public as $$
declare
  yo perfiles;
  s sedes;
  hoy date;
  ip_txt text;
  previa marca_t;
  r marcas;
begin
  select * into yo from perfiles where id = auth.uid() and activo;
  if yo.id is null then raise exception 'Tu cuenta no está activa.'; end if;
  select * into s from sedes where id = yo.sede_id;
  hoy := (now() at time zone s.zona_horaria)::date;

  -- IP de origen (la etapa final activa la validación)
  ip_txt := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1);
  if coalesce((config('validar_ip') ->> 'activo')::boolean, false) then
    if ip_txt = '' or not (ip_txt::inet = any (s.ips_oficina)) then
      raise exception 'Solo puedes marcar desde la red de la oficina.';
    end if;
  end if;

  -- Orden: entrada → salida a almuerzo → regreso → salida
  previa := case p_tipo
    when 'salida_almuerzo' then 'entrada'
    when 'regreso_almuerzo' then 'salida_almuerzo'
    else null end;
  if previa is not null and not exists (select 1 from marcas where persona_id = yo.id and fecha = hoy and tipo = previa) then
    raise exception 'Primero marca %.', replace(previa::text, '_', ' ');
  end if;
  if p_tipo = 'salida' and not exists (select 1 from marcas where persona_id = yo.id and fecha = hoy and tipo = 'entrada') then
    raise exception 'Primero marca la entrada.';
  end if;

  insert into marcas (persona_id, fecha, tipo, ip)
  values (yo.id, hoy, p_tipo, nullif(ip_txt, '')::inet)
  returning * into r;
  return r;
exception when unique_violation then
  raise exception 'Ya marcaste % hoy.', replace(p_tipo::text, '_', ' ');
end $$;

-- ─── Herramientas ──────────────────────────────────────────────────────
create table herramientas (
  id serial primary key,
  nombre text not null,
  descripcion text,
  icono text not null default 'file',
  pie text,
  url text not null,
  orden int not null default 0,
  areas_visibles smallint[],                        -- null = todo el equipo
  activo boolean not null default true
);

-- ─── Comunicados ───────────────────────────────────────────────────────
create table comunicados (
  id bigserial primary key,
  autor_id uuid not null references perfiles default auth.uid(),
  titulo text not null,
  cuerpo text not null,
  destino destino_t not null default 'todos',
  destino_id smallint,                              -- id del área o de la sede
  requiere_confirmacion boolean not null default true,
  fijado boolean not null default false,
  creado timestamptz not null default now(),
  check ((destino = 'todos') = (destino_id is null))
);

create table comunicado_imagenes (
  id bigserial primary key,
  comunicado_id bigint not null references comunicados on delete cascade,
  ruta text not null,                               -- ruta en el almacenamiento (bucket "comunicados")
  nombre text not null,
  orden int not null default 0
);

create table comunicado_lecturas (
  comunicado_id bigint not null references comunicados on delete cascade,
  persona_id uuid not null references perfiles on delete cascade,
  leido_en timestamptz not null default now(),
  primary key (comunicado_id, persona_id)
);

create function es_destinatario(c comunicados, persona uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from perfiles p
    where p.id = persona and p.activo
      and (c.destino = 'todos'
        or (c.destino = 'area' and p.area_id = c.destino_id)
        or (c.destino = 'sede' and p.sede_id = c.destino_id))
  )
$$;

create function puede_publicar() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and (rol in ('gerente', 'directora') or es_admin))
$$;

-- ─── Solicitudes: vacaciones, permisos, incapacidades ──────────────────
create table solicitudes (
  id bigserial primary key,
  persona_id uuid not null references perfiles default auth.uid(),
  tipo solicitud_tipo_t not null,
  desde date not null,
  hasta date not null,
  hora_desde time,
  hora_hasta time,
  motivo text,
  estado solicitud_estado_t not null default 'pendiente',
  revisado_por uuid references perfiles,
  revisado_en timestamptz,
  comentario text,
  creado timestamptz not null default now(),
  check (hasta >= desde),
  check ((hora_desde is null) = (hora_hasta is null))
);

create table solicitud_adjuntos (
  id bigserial primary key,
  solicitud_id bigint not null references solicitudes on delete cascade,
  ruta text not null,                               -- bucket "soportes"
  nombre text not null,
  tipo_mime text
);

-- Quién revisa: lo decide la gerencia. sede_id null = las dos sedes.
create table revisores (
  persona_id uuid primary key references perfiles on delete cascade,
  sede_id smallint references sedes,
  tipos solicitud_tipo_t[] not null default '{vacaciones,permiso,incapacidad}',
  nivel nivel_revisor_t not null default 'ver',
  check (cardinality(tipos) > 0)
);

create function puede_ver_solicitud(s solicitudes) returns boolean
language sql stable security definer set search_path = public as $$
  select s.persona_id = auth.uid()
      or es_gerencia()
      or exists (
        select 1 from revisores r
        where r.persona_id = auth.uid() and s.persona_id <> auth.uid()
          and s.tipo = any (r.tipos)
          and (r.sede_id is null or r.sede_id = sede_de(s.persona_id))
      )
$$;

create function revisar_solicitud(p_id bigint, p_aprobar boolean, p_comentario text default null) returns solicitudes
language plpgsql security definer set search_path = public as $$
declare s solicitudes; ok boolean;
begin
  select * into s from solicitudes where id = p_id for update;
  if s.id is null then raise exception 'La solicitud no existe.'; end if;
  if s.persona_id = auth.uid() then raise exception 'No puedes revisar tus propias solicitudes.'; end if;
  if s.estado <> 'pendiente' then raise exception 'Esta solicitud ya fue revisada.'; end if;
  ok := es_gerencia() or exists (
    select 1 from revisores r
    where r.persona_id = auth.uid() and r.nivel = 'aprobar'
      and s.tipo = any (r.tipos)
      and (r.sede_id is null or r.sede_id = sede_de(s.persona_id)));
  if not ok then raise exception 'No tienes permiso para aprobar esta solicitud.'; end if;
  update solicitudes set estado = case when p_aprobar then 'aprobada'::solicitud_estado_t else 'rechazada' end,
    revisado_por = auth.uid(), revisado_en = now(), comentario = nullif(trim(p_comentario), '')
  where id = p_id returning * into s;
  return s;
end $$;

-- ─── Reglas de seguridad (RLS) ─────────────────────────────────────────
alter table sedes enable row level security;
alter table areas enable row level security;
alter table perfiles enable row level security;
alter table configuracion enable row level security;
alter table turnos enable row level security;
alter table malla enable row level security;
alter table malla_historial enable row level security;
alter table marcas enable row level security;
alter table herramientas enable row level security;
alter table comunicados enable row level security;
alter table comunicado_imagenes enable row level security;
alter table comunicado_lecturas enable row level security;
alter table solicitudes enable row level security;
alter table solicitud_adjuntos enable row level security;
alter table revisores enable row level security;

-- Catálogos: todos los ven; solo administración los cambia.
create policy sedes_ver on sedes for select to authenticated using (true);
create policy sedes_admin on sedes for all to authenticated using (es_admin()) with check (es_admin());
create policy areas_ver on areas for select to authenticated using (true);
create policy areas_admin on areas for all to authenticated using (es_admin()) with check (es_admin());
create policy config_ver on configuracion for select to authenticated using (true);
create policy config_gerencia on configuracion for all to authenticated using (es_gerencia()) with check (es_gerencia());

-- Perfiles: el directorio es visible para el equipo; solo administración los edita.
create policy perfiles_ver on perfiles for select to authenticated using (true);
create policy perfiles_admin on perfiles for all to authenticated using (es_admin()) with check (es_admin());
-- Cada persona solo puede registrar su aceptación de tratamiento de datos (ver función aceptar_datos).

-- Turnos y malla: públicos; los edita quien lidera la sede.
create policy turnos_ver on turnos for select to authenticated using (true);
create policy turnos_editar on turnos for all to authenticated using (lidera_sede(sede_id)) with check (lidera_sede(sede_id));
create policy malla_ver on malla for select to authenticated using (true);
create policy malla_editar on malla for all to authenticated
  using (lidera_sede(sede_de(persona_id))) with check (lidera_sede(sede_de(persona_id)));
create policy malla_hist_ver on malla_historial for select to authenticated using (true);

-- Marcas: cada quien ve las suyas; las líderes, las de su sede. Sin insert directo (usar marcar()).
create policy marcas_ver on marcas for select to authenticated
  using (persona_id = auth.uid() or lidera_sede(sede_de(persona_id)));
create policy marcas_corregir on marcas for update to authenticated
  using (lidera_sede(sede_de(persona_id))) with check (lidera_sede(sede_de(persona_id)));

-- Herramientas
create policy herr_ver on herramientas for select to authenticated
  using (activo and (areas_visibles is null or (mi_perfil()).area_id = any (areas_visibles)) or es_gerencia());
create policy herr_admin on herramientas for all to authenticated using (es_gerencia()) with check (es_gerencia());

-- Comunicados
create policy com_ver on comunicados for select to authenticated
  using (autor_id = auth.uid() or es_gerencia() or puede_publicar() or es_destinatario(comunicados, auth.uid()));
create policy com_crear on comunicados for insert to authenticated with check (puede_publicar() and autor_id = auth.uid());
create policy com_editar on comunicados for update to authenticated using (autor_id = auth.uid() or es_gerencia());
create policy com_borrar on comunicados for delete to authenticated using (autor_id = auth.uid() or es_gerencia());

create policy comimg_ver on comunicado_imagenes for select to authenticated
  using (exists (select 1 from comunicados c where c.id = comunicado_id));   -- hereda la regla de comunicados
create policy comimg_crear on comunicado_imagenes for insert to authenticated
  with check (exists (select 1 from comunicados c where c.id = comunicado_id and (c.autor_id = auth.uid() or es_gerencia())));
create policy comimg_borrar on comunicado_imagenes for delete to authenticated
  using (exists (select 1 from comunicados c where c.id = comunicado_id and (c.autor_id = auth.uid() or es_gerencia())));

create policy lect_ver on comunicado_lecturas for select to authenticated
  using (persona_id = auth.uid() or es_gerencia() or puede_publicar());
create policy lect_confirmar on comunicado_lecturas for insert to authenticated
  with check (persona_id = auth.uid()
    and exists (select 1 from comunicados c where c.id = comunicado_id and es_destinatario(c, auth.uid())));

-- Solicitudes: el funcionario crea las suyas; revisan quienes la gerencia autorizó (con revisar_solicitud()).
create policy sol_ver on solicitudes for select to authenticated using (puede_ver_solicitud(solicitudes));
create policy sol_crear on solicitudes for insert to authenticated
  with check (persona_id = auth.uid() and estado = 'pendiente' and revisado_por is null
    and coalesce((config('modulo_solicitudes') ->> 'activo')::boolean, false));
create policy sol_cancelar on solicitudes for delete to authenticated using (persona_id = auth.uid() and estado = 'pendiente');

create policy soladj_ver on solicitud_adjuntos for select to authenticated
  using (exists (select 1 from solicitudes s where s.id = solicitud_id));        -- hereda la regla de solicitudes
create policy soladj_crear on solicitud_adjuntos for insert to authenticated
  with check (exists (select 1 from solicitudes s where s.id = solicitud_id and s.persona_id = auth.uid() and s.estado = 'pendiente'));

create policy rev_ver on revisores for select to authenticated using (persona_id = auth.uid() or es_gerencia());
create policy rev_gerencia on revisores for all to authenticated using (es_gerencia()) with check (es_gerencia());

-- Aceptación de tratamiento de datos: la persona solo toca su propia fecha.
create function aceptar_datos() returns void
language sql security definer set search_path = public as $$
  update perfiles set acepto_datos = now() where id = auth.uid() and acepto_datos is null
$$;

-- Permisos explícitos: el proyecto se crea con "Automatically expose new tables" apagado,
-- así que solo quien inició sesión llega a las tablas, y aun así las reglas RLS de arriba deciden qué filas ve.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- Funciones expuestas a la app
revoke all on function marcar(marca_t) from public, anon;
grant execute on function marcar(marca_t) to authenticated;
revoke all on function revisar_solicitud(bigint, boolean, text) from public, anon;
grant execute on function revisar_solicitud(bigint, boolean, text) to authenticated;
revoke all on function aceptar_datos() from public, anon;
grant execute on function aceptar_datos() to authenticated;

-- ════════ migrations/002_archivos.sql ════════
-- Intranet Wakanda Travel · almacenamiento de imágenes y soportes
-- Dos carpetas privadas (buckets). Nada es público: solo quien inició sesión y tiene permiso puede abrir un archivo.
--   comunicados/<id del comunicado>/<archivo>
--   soportes/<id de la solicitud>/<archivo>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('comunicados', 'comunicados', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('soportes', 'soportes', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

-- Convierte la primera carpeta de la ruta en número sin fallar si no lo es.
create function carpeta_id(ruta text) returns bigint
language sql immutable as $$
  select case when split_part(ruta, '/', 1) ~ '^[0-9]+$' then split_part(ruta, '/', 1)::bigint end
$$;

-- Imágenes de comunicados: las ve quien puede ver el comunicado; las sube su autora o la gerencia.
create policy archivos_comunicados_ver on storage.objects for select to authenticated
  using (bucket_id = 'comunicados'
    and exists (select 1 from public.comunicados c where c.id = public.carpeta_id(name)));
create policy archivos_comunicados_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'comunicados'
    and exists (select 1 from public.comunicados c where c.id = public.carpeta_id(name)
                and (c.autor_id = auth.uid() or public.es_gerencia())));
create policy archivos_comunicados_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'comunicados'
    and exists (select 1 from public.comunicados c where c.id = public.carpeta_id(name)
                and (c.autor_id = auth.uid() or public.es_gerencia())));

-- Soportes de solicitudes: los ve quien puede ver la solicitud; los sube solo su dueño mientras esté pendiente.
create policy archivos_soportes_ver on storage.objects for select to authenticated
  using (bucket_id = 'soportes'
    and exists (select 1 from public.solicitudes s where s.id = public.carpeta_id(name)));
create policy archivos_soportes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'soportes'
    and exists (select 1 from public.solicitudes s where s.id = public.carpeta_id(name)
                and s.persona_id = auth.uid() and s.estado = 'pendiente'));

-- ════════ migrations/003_datos_iniciales.sql ════════
-- Intranet Wakanda Travel · datos iniciales
-- Sedes, áreas, turnos de ejemplo, herramientas y configuración. Todo se puede cambiar después desde la intranet.

insert into sedes (nombre, zona_horaria) values
  ('Colombia', 'America/Bogota'),
  ('República Dominicana', 'America/Santo_Domingo');

insert into areas (nombre) values
  ('Dirección / Gerencia'),
  ('Comercial / KAM'),
  ('Operaciones / Reservas'),
  ('Administración / Finanzas');

-- Turnos de ejemplo. La primera tarea de cada directora es ajustarlos a los horarios reales de su sede.
insert into turnos (sede_id, codigo, nombre, entrada, salida_almuerzo, regreso_almuerzo, salida)
select s.id, t.codigo, t.nombre, t.entrada::time, t.salida_almuerzo::time, t.regreso_almuerzo::time, t.salida::time
from sedes s cross join (values
  ('M', 'Mañana',     '08:00', '12:30', '13:30', '17:30'),
  ('T', 'Tarde',      '10:00', '14:00', '15:00', '19:00'),
  ('S', 'Sábado',     '09:00', null,    null,    '13:00'),
  ('D', 'Descanso',   null,    null,    null,    null),
  ('V', 'Vacaciones', null,    null,    null,    null)
) as t(codigo, nombre, entrada, salida_almuerzo, regreso_almuerzo, salida);

insert into herramientas (nombre, descripcion, icono, pie, url, orden) values
  ('OMNIAXIS', 'Herramienta de operaciones en AppSheet. Se abre con la cuenta de Google de operaciones.', 'compass', 'Operaciones · AppSheet',
   'https://www.appsheet.com/start/66a528eb-aa3d-4979-ab72-52c53f755fd8?platform=desktop', 1),
  ('Wakanda Documentos', 'Cotizaciones, confirmaciones, vouchers e itinerarios con el diseño de Wakanda.', 'file', 'Documentos de viaje',
   'https://claude.ai/artifact/1PK4MfNXHBSgoozg83oksE', 2),
  ('KAM 360', 'Visitas, prospectos y solicitudes a Operaciones del equipo comercial.', 'target', 'Equipo comercial',
   'https://georginaavila-cmd.github.io/kam360/', 3);

insert into configuracion (clave, valor) values
  ('modulo_solicitudes', '{"activo": false}'),                 -- la gerencia lo activa cuando quiera
  ('tolerancias', '{"entrada_min": 5, "almuerzo_min": 5}'),     -- minutos antes de contar tarde / almuerzo largo
  ('meta_puntualidad', '{"porcentaje": 95}'),
  ('validar_ip', '{"activo": false}');                          -- se activa en la etapa final, desde la oficina


-- ═══ 004_ausencias_y_soportes ═══
-- Intranet Wakanda Travel · ausencias aprobadas y borrado de soportes
-- 1. ausencias_aprobadas(): la asistencia y los informes necesitan saber quién está de vacaciones, con permiso o incapacitado,
--    aunque la líder no sea revisora de solicitudes. Solo devuelve persona, tipo y fechas (nunca motivo ni soportes),
--    y solo de las personas que quien consulta lidera (o de sí misma).
-- 2. Quien envió una solicitud pendiente puede borrar sus propios soportes al cancelarla.

create function ausencias_aprobadas(p_desde date, p_hasta date)
returns table (persona_id uuid, tipo solicitud_tipo_t, desde date, hasta date)
language sql stable security definer set search_path = public as $$
  select s.persona_id, s.tipo, s.desde, s.hasta
  from solicitudes s
  where s.estado = 'aprobada' and s.hora_desde is null
    and s.desde <= p_hasta and s.hasta >= p_desde
    and (s.persona_id = auth.uid() or lidera_sede(sede_de(s.persona_id)))
$$;
revoke all on function ausencias_aprobadas(date, date) from public, anon;
grant execute on function ausencias_aprobadas(date, date) to authenticated;

create policy archivos_soportes_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'soportes'
    and exists (select 1 from public.solicitudes s where s.id = public.carpeta_id(name)
                and s.persona_id = auth.uid() and s.estado = 'pendiente'));


-- ═══ 005_permisos_servicio ═══
-- Intranet · permisos del rol de servicio
-- La Edge Function crear-usuario usa la llave de servicio (rol service_role) para crear el perfil
-- y activar o desactivar personas. Con "Automatically expose new tables" apagado, ese rol
-- tampoco recibe permisos solo: sin esto, crear una cuenta falla con "permission denied for table perfiles".

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;


-- ═══ 006_gestion_cuentas ═══
-- Intranet · permiso para gestionar cuentas sin ser administración
-- La administración puede darle a cualquier persona (por ejemplo, contabilidad) el permiso de crear cuentas.
-- Ese permiso NO da poderes de gerencia (informes, aprobaciones, configuración) y solo alcanza a colaboradores:
-- no puede crear ni modificar gerentes, directoras, administración ni a otras personas con este permiso.

alter table perfiles add column gestiona_cuentas boolean not null default false;

create function puede_gestionar_cuentas() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and (es_admin or gestiona_cuentas))
$$;
revoke all on function puede_gestionar_cuentas() from public, anon;
grant execute on function puede_gestionar_cuentas() to authenticated, service_role;

-- Quien gestiona cuentas puede cambiar sede, área y estado de colaboradores comunes (nunca de sí misma),
-- sin poder subirles el rol ni darles administración o este mismo permiso.
create policy perfiles_gestor on perfiles for update to authenticated
  using (puede_gestionar_cuentas() and id <> auth.uid() and rol = 'colaborador' and not es_admin and not gestiona_cuentas)
  with check (rol = 'colaborador' and not es_admin and not gestiona_cuentas);


-- ═══ 007_rol_supervisor ═══
-- Intranet · rol Supervisor (parte 1)
-- Postgres no deja usar un valor nuevo de un enum en la misma transacción que lo crea,
-- por eso el rol se agrega aquí y se usa en 008.
alter type rol_t add value if not exists 'supervisor' after 'colaborador';


-- ═══ 008_supervisor_cuentas ═══
-- Intranet · rol Supervisor (parte 2)
-- El permiso de crear cuentas pasa de una casilla (gestiona_cuentas) a un rol visible: Supervisor.
-- Un supervisor crea y administra cuentas de colaboradores; no tiene poderes de gerencia ni lidera sedes.

update perfiles set rol = 'supervisor' where gestiona_cuentas and rol = 'colaborador';

create or replace function puede_gestionar_cuentas() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and (es_admin or rol = 'supervisor'))
$$;

drop policy if exists perfiles_gestor on perfiles;
create policy perfiles_gestor on perfiles for update to authenticated
  using (puede_gestionar_cuentas() and id <> auth.uid() and rol = 'colaborador' and not es_admin)
  with check (rol = 'colaborador' and not es_admin);

alter table perfiles drop column gestiona_cuentas;


-- ═══ 009_supervisor_malla ═══
-- Intranet · los supervisores también editan la malla de horarios (en todas las sedes).
-- Los turnos (horarios de cada turno) siguen siendo solo de quien lidera la sede.

create function es_supervisor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and rol = 'supervisor')
$$;
revoke all on function es_supervisor() from public, anon;
grant execute on function es_supervisor() to authenticated, service_role;

create policy malla_supervisor on malla for all to authenticated
  using (es_supervisor()) with check (es_supervisor());


-- ═══ 010_supervisor_turnos ═══
-- Intranet · los supervisores también editan los turnos (nombre y horarios), en todas las sedes.
create policy turnos_supervisor on turnos for all to authenticated
  using (es_supervisor()) with check (es_supervisor());


-- ═══ 011_horario_fijo ═══
-- Intranet · horario fijo semanal por persona
-- Cada persona tiene un turno por día de la semana (1 = lunes … 7 = domingo). La malla se llena sola con ese horario;
-- las filas de la tabla malla pasan a ser solo los CAMBIOS puntuales, que mandan sobre el horario fijo.
-- Los días sin turno en el horario fijo cuentan como Descanso (turno con código D de la sede), si la persona tiene horario fijo.

create table horario_base (
  persona_id uuid not null references perfiles on delete cascade,
  dia smallint not null check (dia between 1 and 7),
  turno_id int not null references turnos,
  actualizado timestamptz not null default now(),
  actualizado_por uuid default auth.uid(),
  primary key (persona_id, dia)
);
alter table horario_base enable row level security;
create policy horario_base_ver on horario_base for select to authenticated using (true);
create policy horario_base_editar on horario_base for all to authenticated
  using (lidera_sede(sede_de(persona_id)) or es_supervisor())
  with check (lidera_sede(sede_de(persona_id)) or es_supervisor());
grant select, insert, update, delete on horario_base to authenticated;
grant select, insert, update, delete on horario_base to service_role;

-- Desde qué fecha aplica el horario fijo (antes de esa fecha solo cuenta la malla manual).
insert into configuracion (clave, valor) values ('inicio_horarios', jsonb_build_object('fecha', current_date))
on conflict (clave) do nothing;

-- Malla efectiva: el cambio puntual si existe; si no, el horario fijo. "cambio" dice cuál de los dos es.
create function malla_efectiva(p_desde date, p_hasta date)
returns table (persona_id uuid, fecha date, turno_id int, cambio boolean)
language sql stable set search_path = public as $$
  with dias as (
    select d::date as fecha from generate_series(p_desde, p_hasta, interval '1 day') d
    where d::date >= coalesce((config('inicio_horarios') ->> 'fecha')::date, 'infinity'::date)
  ),
  con_base as (select distinct hb.persona_id from horario_base hb),
  base as (
    select p.id as persona_id, d.fecha,
           coalesce(hb.turno_id, (select t.id from turnos t where t.sede_id = p.sede_id and t.codigo = 'D' order by t.id limit 1)) as turno_id
    from perfiles p
    join con_base c on c.persona_id = p.id
    cross join dias d
    left join horario_base hb on hb.persona_id = p.id and hb.dia = extract(isodow from d.fecha)
    where p.activo
  )
  select m.persona_id, m.fecha, m.turno_id, true from malla m where m.fecha between p_desde and p_hasta
  union all
  select b.persona_id, b.fecha, b.turno_id, false from base b
  where b.turno_id is not null
    and not exists (select 1 from malla m where m.persona_id = b.persona_id and m.fecha = b.fecha)
$$;
revoke all on function malla_efectiva(date, date) from public, anon;
grant execute on function malla_efectiva(date, date) to authenticated, service_role;

-- ═══ 012_proyectos ═══
-- Intranet · módulo Proyectos (tablero tipo kanban), solo para la gerencia.
-- Proyectos → tarjetas (actividades) en columnas → lista de pasos y seguimiento de cada tarjeta.

create table proyectos (
  id bigserial primary key,
  nombre text not null,
  descripcion text,
  color text not null default 'f0',                 -- clave de color de la interfaz (f0…f9)
  responsable_id uuid references perfiles on delete set null,
  fecha_inicio date,
  fecha_fin date,
  archivado boolean not null default false,
  orden int not null default 0,
  creado timestamptz not null default now(),
  creado_por uuid default auth.uid()
);

create table tareas (
  id bigserial primary key,
  proyecto_id bigint not null references proyectos on delete cascade,
  titulo text not null,
  descripcion text,
  columna text not null default 'pendiente' check (columna in ('pendiente', 'en_curso', 'revision', 'hecho')),
  orden double precision not null default 0,
  responsable_id uuid references perfiles on delete set null,
  fecha_inicio date,
  fecha_limite date,
  prioridad text not null default 'media' check (prioridad in ('baja', 'media', 'alta')),
  avance smallint not null default 0 check (avance between 0 and 100),
  creado timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  actualizado timestamptz not null default now()
);
create index tareas_proyecto on tareas (proyecto_id, columna, orden);

-- Lista de pasos dentro de una tarjeta.
create table tarea_items (
  id bigserial primary key,
  tarea_id bigint not null references tareas on delete cascade,
  texto text not null,
  hecho boolean not null default false,
  orden int not null default 0
);

-- Seguimiento: comentarios y avances registrados en la tarjeta.
create table tarea_comentarios (
  id bigserial primary key,
  tarea_id bigint not null references tareas on delete cascade,
  autor_id uuid references perfiles on delete set null default auth.uid(),
  texto text not null,
  creado timestamptz not null default now()
);

alter table proyectos enable row level security;
alter table tareas enable row level security;
alter table tarea_items enable row level security;
alter table tarea_comentarios enable row level security;

create policy proyectos_gerencia on proyectos for all to authenticated using (es_gerencia()) with check (es_gerencia());
create policy tareas_gerencia on tareas for all to authenticated using (es_gerencia()) with check (es_gerencia());
create policy tarea_items_gerencia on tarea_items for all to authenticated using (es_gerencia()) with check (es_gerencia());
create policy tarea_comentarios_gerencia on tarea_comentarios for all to authenticated using (es_gerencia()) with check (es_gerencia());

grant select, insert, update, delete on proyectos, tareas, tarea_items, tarea_comentarios to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ═══ 013_proyectos_responsables ═══
-- Intranet · Proyectos: responsable externo (texto libre) y acceso de la persona responsable a sus tarjetas.
-- Quien tiene una tarjeta asignada (sin ser gerencia) la ve, mueve la columna, ajusta el avance,
-- marca y agrega pasos y registra seguimiento. Lo demás de la tarjeta lo cambia solo la gerencia.

alter table proyectos add column responsable_externo text;
alter table tareas add column responsable_externo text;

create function es_responsable_tarea(tid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tareas where id = tid and responsable_id = auth.uid());
$$;
revoke all on function es_responsable_tarea(bigint) from public, anon;
grant execute on function es_responsable_tarea(bigint) to authenticated, service_role;

create policy tareas_responsable_ver on tareas for select to authenticated using (responsable_id = auth.uid());
create policy tareas_responsable_editar on tareas for update to authenticated
  using (responsable_id = auth.uid()) with check (responsable_id = auth.uid());

-- La persona responsable solo puede cambiar columna, orden y avance.
create function tareas_proteger() returns trigger
language plpgsql set search_path = public as $$
begin
  if not es_gerencia() then
    new.proyecto_id := old.proyecto_id; new.titulo := old.titulo; new.descripcion := old.descripcion;
    new.responsable_id := old.responsable_id; new.responsable_externo := old.responsable_externo;
    new.fecha_inicio := old.fecha_inicio; new.fecha_limite := old.fecha_limite; new.prioridad := old.prioridad;
    new.creado := old.creado; new.creado_por := old.creado_por;
  end if;
  return new;
end $$;
create trigger tareas_proteger before update on tareas for each row execute function tareas_proteger();

create policy proyectos_responsable_ver on proyectos for select to authenticated
  using (exists (select 1 from tareas t where t.proyecto_id = proyectos.id and t.responsable_id = auth.uid()));

create policy tarea_items_responsable_ver on tarea_items for select to authenticated using (es_responsable_tarea(tarea_id));
create policy tarea_items_responsable_crear on tarea_items for insert to authenticated with check (es_responsable_tarea(tarea_id));
create policy tarea_items_responsable_editar on tarea_items for update to authenticated
  using (es_responsable_tarea(tarea_id)) with check (es_responsable_tarea(tarea_id));

create policy tarea_comentarios_responsable_ver on tarea_comentarios for select to authenticated using (es_responsable_tarea(tarea_id));
create policy tarea_comentarios_responsable_crear on tarea_comentarios for insert to authenticated
  with check (es_responsable_tarea(tarea_id) and autor_id = auth.uid());

-- ═══ 014_avisos_proyectos ═══
-- Intranet · Proyectos: avisos por correo (tarjeta asignada y tarjeta vencida).
-- La función avisos-proyectos (Edge Function) envía los correos y marca estas columnas para no repetir avisos.

alter table tareas add column aviso_asignado_a uuid;      -- a quién se le avisó la asignación
alter table tareas add column aviso_vencida date;         -- día en que se avisó el vencimiento

-- Si cambia la fecha límite o el responsable, el aviso de vencimiento vuelve a quedar pendiente.
create function tareas_avisos() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.fecha_limite is distinct from old.fecha_limite or new.responsable_id is distinct from old.responsable_id then
    new.aviso_vencida := null;
  end if;
  return new;
end $$;
create trigger tareas_avisos before update on tareas for each row execute function tareas_avisos();

-- Cada día a las 8:07 a. m. (hora de Colombia) se revisan las tarjetas vencidas.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('avisos-tareas-vencidas', '7 13 * * *', $$
  select net.http_post(
    url := 'https://tlppvxbusfocsgqppnbr.supabase.co/functions/v1/avisos-proyectos',
    headers := '{"Content-Type": "application/json", "apikey": "sb_publishable_tDJ1qBqy6wdlzwh7slC8Ig_38NYL3w_"}'::jsonb,
    body := '{"accion": "vencidas"}'::jsonb)
$$);

-- ═══ 015_aviso_asignacion ═══
-- Intranet · Proyectos: aviso dentro de la intranet cuando a alguien le asignan una tarjeta.
-- asignacion_vista queda en falso al asignar (o reasignar) y pasa a verdadero cuando la persona abre la tarjeta.
-- Por ahora no se envían correos: se apaga la revisión diaria de vencidas por correo (la función queda instalada).

alter table tareas add column asignacion_vista boolean not null default false;

create or replace function tareas_avisos() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.fecha_limite is distinct from old.fecha_limite or new.responsable_id is distinct from old.responsable_id then
    new.aviso_vencida := null;
  end if;
  if new.responsable_id is distinct from old.responsable_id then
    new.asignacion_vista := false;
  end if;
  return new;
end $$;

select cron.unschedule('avisos-tareas-vencidas');

-- ═══ 016_comentarios_sin_leer ═══
-- Intranet · Proyectos: aviso de comentarios nuevos en las tarjetas.
-- Cada persona guarda cuándo abrió por última vez cada tarjeta; los comentarios de otros posteriores a esa hora
-- cuentan como "nuevos" para el responsable de la tarjeta y para quien la creó.

create table tarea_lecturas (
  tarea_id bigint not null references tareas on delete cascade,
  persona_id uuid not null references perfiles on delete cascade default auth.uid(),
  visto timestamptz not null default now(),
  primary key (tarea_id, persona_id)
);
alter table tarea_lecturas enable row level security;
create policy tarea_lecturas_propias on tarea_lecturas for all to authenticated
  using (persona_id = auth.uid()) with check (persona_id = auth.uid());
grant select, insert, update, delete on tarea_lecturas to authenticated, service_role;

-- Comentarios nuevos (de otras personas) en las tarjetas donde soy responsable o que yo creé.
-- Corre con los permisos de quien la llama: solo cuenta lo que esa persona puede ver.
create function comentarios_sin_leer() returns table (tarea_id bigint, sin_leer int)
language sql stable set search_path = public as $$
  select c.tarea_id, count(*)::int
  from tarea_comentarios c
  join tareas t on t.id = c.tarea_id
  left join tarea_lecturas l on l.tarea_id = c.tarea_id and l.persona_id = auth.uid()
  where (t.responsable_id = auth.uid() or t.creado_por = auth.uid())
    and c.autor_id is distinct from auth.uid()
    and c.creado > coalesce(l.visto, '-infinity'::timestamptz)
  group by c.tarea_id;
$$;
revoke all on function comentarios_sin_leer() from public, anon;
grant execute on function comentarios_sin_leer() to authenticated, service_role;

-- ═══ 017_supervisor_como_gerencia ═══
-- Intranet · el rol Supervisor tiene los mismos permisos que la gerencia: ve y maneja asistencia, informes,
-- solicitudes, comunicados, malla, turnos y proyectos de todas las sedes.
-- Las cuentas siguen igual: el supervisor administra las de colaboradores; las de gerencia y administración
-- solo las cambia la administración.

create or replace function es_gerencia() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and (rol in ('gerente', 'supervisor') or es_admin))
$$;

create or replace function lidera_sede(s smallint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from perfiles
    where id = auth.uid() and activo
      and (rol in ('gerente', 'supervisor') or es_admin or (rol = 'directora' and sede_id = s))
  )
$$;

create or replace function puede_publicar() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and (rol in ('gerente', 'supervisor', 'directora') or es_admin))
$$;

-- ═══ 018_seguridad_marcacion ═══
-- Intranet · seguridad de la marcación ("Oficina").
-- Control 1: solo desde la red de la oficina (IP pública registrada por sede; IPv6 se registra como red /64).
-- Control 2: solo desde computadores autorizados (cada computador guarda una llave secreta; aquí solo su huella SHA-256).
-- Los intentos bloqueados quedan registrados para que la gerencia vea, por ejemplo, que cambió la IP de la oficina.

insert into configuracion (clave, valor) values ('validar_equipo', '{"activo": false}') on conflict (clave) do nothing;

-- IP de quien hace la petición (la pone el servidor de Supabase; el navegador no la puede cambiar).
create function ip_cliente() returns inet
language sql stable set search_path = public as $$
  select nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), '')::inet
$$;

create function huella_llave(p_llave text) returns text
language sql immutable as $$
  select case when coalesce(p_llave, '') = '' then null else encode(sha256(convert_to(p_llave, 'UTF8')), 'hex') end
$$;

create table equipos_autorizados (
  id bigserial primary key,
  nombre text not null,
  llave_hash text not null unique,
  creado timestamptz not null default now(),
  creado_por uuid references perfiles on delete set null default auth.uid(),
  ultima_marca timestamptz,
  ultima_ip inet
);
alter table equipos_autorizados enable row level security;
create policy equipos_gerencia_ver on equipos_autorizados for select to authenticated using (es_gerencia());
create policy equipos_gerencia_editar on equipos_autorizados for update to authenticated using (es_gerencia()) with check (es_gerencia());
create policy equipos_gerencia_borrar on equipos_autorizados for delete to authenticated using (es_gerencia());
grant select, update, delete on equipos_autorizados to authenticated;
grant all on equipos_autorizados to service_role;
grant usage, select on sequence equipos_autorizados_id_seq to service_role;

create table marcas_bloqueadas (
  id bigserial primary key,
  persona_id uuid references perfiles on delete cascade,
  cuando timestamptz not null default now(),
  tipo marca_t,
  ip inet,
  motivo text not null
);
alter table marcas_bloqueadas enable row level security;
create policy bloqueos_gerencia on marcas_bloqueadas for select to authenticated using (es_gerencia());
grant select on marcas_bloqueadas to authenticated;
grant all on marcas_bloqueadas to service_role;

-- ¿Desde dónde se conecta quien llama? Lo usa la intranet para avisar antes de marcar.
create function mi_conexion(p_llave text default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  yo perfiles; s sedes; ip inet := ip_cliente();
begin
  select * into yo from perfiles where id = auth.uid() and activo;
  select * into s from sedes where id = yo.sede_id;
  return json_build_object(
    'ip', host(ip),
    'red_oficina', ip is not null and exists (select 1 from unnest(coalesce(s.ips_oficina, '{}')) r where ip <<= r),
    'equipo', (select nombre from equipos_autorizados where llave_hash = huella_llave(p_llave)),
    'validar_ip', coalesce((config('validar_ip') ->> 'activo')::boolean, false),
    'validar_equipo', coalesce((config('validar_equipo') ->> 'activo')::boolean, false));
end $$;

-- Motivo por el que no se podría marcar ahora (null = se puede).
create function motivo_bloqueo(p_llave text) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  yo perfiles; s sedes; ip inet := ip_cliente();
begin
  select * into yo from perfiles where id = auth.uid() and activo;
  select * into s from sedes where id = yo.sede_id;
  if coalesce((config('validar_ip') ->> 'activo')::boolean, false)
     and (ip is null or not exists (select 1 from unnest(coalesce(s.ips_oficina, '{}')) r where ip <<= r)) then
    return 'Solo puedes marcar desde la red de la oficina.';
  end if;
  if coalesce((config('validar_equipo') ->> 'activo')::boolean, false)
     and not exists (select 1 from equipos_autorizados where llave_hash = huella_llave(p_llave)) then
    return 'Este equipo no está autorizado para marcar. Marca desde un computador de la oficina.';
  end if;
  return null;
end $$;

-- Deja constancia de un intento bloqueado (el motivo y la IP los calcula el servidor).
create function registrar_bloqueo(p_tipo marca_t, p_llave text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m text := motivo_bloqueo(p_llave);
begin
  if auth.uid() is null or m is null then return; end if;
  -- Como máximo un registro por persona y minuto, para no llenar la tabla.
  if exists (select 1 from marcas_bloqueadas where persona_id = auth.uid() and cuando > now() - interval '1 minute') then return; end if;
  insert into marcas_bloqueadas (persona_id, tipo, ip, motivo) values (auth.uid(), p_tipo, ip_cliente(), m);
end $$;

-- Autorizar el computador desde el que se llama (solo gerencia).
create function autorizar_equipo(p_nombre text, p_llave text) returns equipos_autorizados
language plpgsql security definer set search_path = public as $$
declare r equipos_autorizados;
begin
  if not es_gerencia() then raise exception 'Solo la gerencia autoriza computadores.'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Escribe un nombre para este computador.'; end if;
  if length(coalesce(p_llave, '')) < 32 then raise exception 'Llave no válida.'; end if;
  insert into equipos_autorizados (nombre, llave_hash, ultima_ip) values (trim(p_nombre), huella_llave(p_llave), ip_cliente())
  on conflict (llave_hash) do update set nombre = excluded.nombre
  returning * into r;
  return r;
end $$;

-- Registrar o quitar IP de la oficina de una sede (solo gerencia). Sin IP, registra la conexión actual.
create function oficina_registrar_ip(p_sede smallint, p_ip text default null) returns inet[]
language plpgsql security definer set search_path = public as $$
declare ip inet; out inet[];
begin
  if not es_gerencia() then raise exception 'Solo la gerencia registra la IP de la oficina.'; end if;
  begin ip := coalesce(nullif(trim(p_ip), '')::inet, ip_cliente()); exception when others then raise exception 'Esa IP no es válida.'; end;
  if ip is null then raise exception 'No se pudo leer la IP de esta conexión.'; end if;
  if family(ip) = 6 and masklen(ip) = 128 then ip := network(set_masklen(ip, 64)); end if;   -- IPv6: toda la red de la oficina
  update sedes set ips_oficina = (select array_agg(distinct x) from unnest(ips_oficina || ip) x) where id = p_sede returning ips_oficina into out;
  return out;
end $$;

create function oficina_quitar_ip(p_sede smallint, p_ip inet) returns inet[]
language plpgsql security definer set search_path = public as $$
declare out inet[];
begin
  if not es_gerencia() then raise exception 'Solo la gerencia cambia la IP de la oficina.'; end if;
  update sedes set ips_oficina = array_remove(ips_oficina, p_ip) where id = p_sede returning ips_oficina into out;
  return out;
end $$;

-- IP desde las que se marcó en los últimos días (para reconocer la de la oficina y las de celulares).
create function ips_recientes(p_dias int default 30) returns table (ip text, marcas bigint, personas bigint, ultima date, sede_id smallint)
language sql stable security definer set search_path = public as $$
  select host(m.ip), count(*), count(distinct m.persona_id), max(m.fecha), min(p.sede_id)
  from marcas m join perfiles p on p.id = m.persona_id
  where es_gerencia() and m.ip is not null and m.fecha > current_date - p_dias
  group by m.ip order by count(*) desc limit 40
$$;

-- Marcar: ahora revisa también el computador autorizado.
drop function marcar(marca_t);
create function marcar(p_tipo marca_t, p_llave text default null) returns marcas
language plpgsql security definer set search_path = public as $$
declare
  yo perfiles;
  s sedes;
  hoy date;
  ip inet := ip_cliente();
  bloqueo text;
  previa marca_t;
  r marcas;
begin
  select * into yo from perfiles where id = auth.uid() and activo;
  if yo.id is null then raise exception 'Tu cuenta no está activa.'; end if;
  select * into s from sedes where id = yo.sede_id;
  hoy := (now() at time zone s.zona_horaria)::date;

  bloqueo := motivo_bloqueo(p_llave);
  if bloqueo is not null then raise exception '%', bloqueo; end if;

  -- Orden: entrada → salida a almuerzo → regreso → salida
  previa := case p_tipo
    when 'salida_almuerzo' then 'entrada'
    when 'regreso_almuerzo' then 'salida_almuerzo'
    else null end;
  if previa is not null and not exists (select 1 from marcas where persona_id = yo.id and fecha = hoy and tipo = previa) then
    raise exception 'Primero marca %.', replace(previa::text, '_', ' ');
  end if;
  if p_tipo = 'salida' and not exists (select 1 from marcas where persona_id = yo.id and fecha = hoy and tipo = 'entrada') then
    raise exception 'Primero marca la entrada.';
  end if;

  insert into marcas (persona_id, fecha, tipo, ip) values (yo.id, hoy, p_tipo, ip) returning * into r;
  update equipos_autorizados set ultima_marca = now(), ultima_ip = ip where llave_hash = huella_llave(p_llave);
  return r;
exception when unique_violation then
  raise exception 'Ya marcaste % hoy.', replace(p_tipo::text, '_', ' ');
end $$;

revoke all on function marcar(marca_t, text) from public, anon;
grant execute on function marcar(marca_t, text) to authenticated;
revoke all on function mi_conexion(text), registrar_bloqueo(marca_t, text), autorizar_equipo(text, text),
  oficina_registrar_ip(smallint, text), oficina_quitar_ip(smallint, inet), ips_recientes(int), motivo_bloqueo(text) from public, anon;
grant execute on function mi_conexion(text), registrar_bloqueo(marca_t, text), autorizar_equipo(text, text),
  oficina_registrar_ip(smallint, text), oficina_quitar_ip(smallint, inet), ips_recientes(int) to authenticated;

-- ═══ 019_ip_automatica ═══
-- Intranet · la IP de la oficina se actualiza sola.
-- Si el proveedor de internet cambia la IP, los computadores autorizados (control 2) delatan la nueva: cuando
-- dos de ellos (o el único, si solo hay uno) se conectan desde la misma IP nueva en menos de 12 horas, esa IP
-- se registra para la sede. Un celular o un computador de la casa no puede provocarlo: no tiene la llave.
-- Las IP registradas antes que llevan 3 días sin marcas se quitan, y todo cambio queda en ips_cambios.
-- Solo funciona con el control 2 encendido y la opción ip_automatica activa (viene activa).

insert into configuracion (clave, valor) values ('ip_automatica', '{"activo": true}') on conflict (clave) do nothing;

create table ip_vistas (
  ip inet not null,
  equipo_id bigint not null references equipos_autorizados on delete cascade,
  sede_id smallint not null references sedes,
  visto timestamptz not null default now(),
  primary key (ip, equipo_id)
);
alter table ip_vistas enable row level security;
grant all on ip_vistas to service_role;

create table ips_cambios (
  id bigserial primary key,
  cuando timestamptz not null default now(),
  sede_id smallint references sedes,
  accion text not null check (accion in ('agregada', 'quitada')),
  ip inet not null,
  detalle text
);
alter table ips_cambios enable row level security;
create policy ips_cambios_gerencia on ips_cambios for select to authenticated using (es_gerencia());
grant select on ips_cambios to authenticated;
grant all on ips_cambios to service_role;

-- Anota desde qué IP se conecta un computador autorizado y, si corresponde, registra la IP nueva de la oficina.
create function aprender_ip(p_llave text) returns void
language plpgsql security definer set search_path = public as $$
declare
  yo perfiles; s sedes; ipc inet := ip_cliente(); eq equipos_autorizados; red inet;
  necesarios int; vistos int; nombres text; vieja inet;
begin
  if ipc is null or not coalesce((config('validar_equipo') ->> 'activo')::boolean, false)
     or not coalesce((config('ip_automatica') ->> 'activo')::boolean, false) then return; end if;
  select * into eq from equipos_autorizados where llave_hash = huella_llave(p_llave);
  if eq.id is null then return; end if;
  select * into yo from perfiles where id = auth.uid() and activo;
  if yo.id is null then return; end if;
  select * into s from sedes where id = yo.sede_id;
  red := case when family(ipc) = 6 then network(set_masklen(ipc, 64)) else ipc end;
  if exists (select 1 from unnest(coalesce(s.ips_oficina, '{}')) r where ipc <<= r) then return; end if;   -- ya es de la oficina

  insert into ip_vistas (ip, equipo_id, sede_id, visto) values (red, eq.id, s.id, now())
  on conflict (ip, equipo_id) do update set visto = now(), sede_id = excluded.sede_id;

  necesarios := least(2, (select count(*) from equipos_autorizados));
  select count(*), string_agg(e.nombre, ', ' order by e.nombre) into vistos, nombres
  from ip_vistas v join equipos_autorizados e on e.id = v.equipo_id
  where v.ip = red and v.sede_id = s.id and v.visto > now() - interval '12 hours';
  if vistos < necesarios then return; end if;

  -- Registrar la IP nueva y quitar las viejas que llevan 3 días sin marcas.
  update sedes set ips_oficina = (select array_agg(distinct x) from unnest(ips_oficina || red) x) where id = s.id;
  insert into ips_cambios (sede_id, accion, ip, detalle) values (s.id, 'agregada', red, 'Automática: se conectaron desde ella ' || nombres);
  for vieja in select x from unnest(s.ips_oficina) x loop
    if not exists (select 1 from marcas m join perfiles p on p.id = m.persona_id
                   where p.sede_id = s.id and m.ip <<= vieja and m.hora > now() - interval '3 days') then
      update sedes set ips_oficina = array_remove(ips_oficina, vieja) where id = s.id;
      insert into ips_cambios (sede_id, accion, ip, detalle) values (s.id, 'quitada', vieja, 'Automática: 3 días sin marcas desde ella');
    end if;
  end loop;
  delete from ip_vistas v where v.ip = red;
end $$;
revoke all on function aprender_ip(text) from public, anon, authenticated;

-- Registro manual o quitado manual: también quedan en el historial.
create or replace function oficina_registrar_ip(p_sede smallint, p_ip text default null) returns inet[]
language plpgsql security definer set search_path = public as $$
declare ip inet; out inet[];
begin
  if not es_gerencia() then raise exception 'Solo la gerencia registra la IP de la oficina.'; end if;
  begin ip := coalesce(nullif(trim(p_ip), '')::inet, ip_cliente()); exception when others then raise exception 'Esa IP no es válida.'; end;
  if ip is null then raise exception 'No se pudo leer la IP de esta conexión.'; end if;
  if family(ip) = 6 and masklen(ip) = 128 then ip := network(set_masklen(ip, 64)); end if;
  update sedes set ips_oficina = (select array_agg(distinct x) from unnest(ips_oficina || ip) x) where id = p_sede returning ips_oficina into out;
  insert into ips_cambios (sede_id, accion, ip, detalle) values (p_sede, 'agregada', ip, 'Manual: ' || coalesce((select nombre from perfiles where id = auth.uid()), ''));
  return out;
end $$;

create or replace function oficina_quitar_ip(p_sede smallint, p_ip inet) returns inet[]
language plpgsql security definer set search_path = public as $$
declare out inet[];
begin
  if not es_gerencia() then raise exception 'Solo la gerencia cambia la IP de la oficina.'; end if;
  update sedes set ips_oficina = array_remove(ips_oficina, p_ip) where id = p_sede returning ips_oficina into out;
  insert into ips_cambios (sede_id, accion, ip, detalle) values (p_sede, 'quitada', p_ip, 'Manual: ' || coalesce((select nombre from perfiles where id = auth.uid()), ''));
  return out;
end $$;

-- mi_conexion: al abrir la intranet en un computador autorizado, se aprende la IP nueva si hace falta.
drop function mi_conexion(text);
create function mi_conexion(p_llave text default null) returns json
language plpgsql security definer set search_path = public as $$
declare
  yo perfiles; s sedes; ip inet := ip_cliente();
begin
  perform aprender_ip(p_llave);
  select * into yo from perfiles where id = auth.uid() and activo;
  select * into s from sedes where id = yo.sede_id;
  return json_build_object(
    'ip', host(ip),
    'red_oficina', ip is not null and exists (select 1 from unnest(coalesce(s.ips_oficina, '{}')) r where ip <<= r),
    'equipo', (select nombre from equipos_autorizados where llave_hash = huella_llave(p_llave)),
    'validar_ip', coalesce((config('validar_ip') ->> 'activo')::boolean, false),
    'validar_equipo', coalesce((config('validar_equipo') ->> 'activo')::boolean, false));
end $$;
revoke all on function mi_conexion(text) from public, anon;
grant execute on function mi_conexion(text) to authenticated;

-- marcar: aprende la IP antes de revisar los controles (un computador autorizado nunca queda por fuera
-- más de lo necesario: el segundo computador que se conecte desde la IP nueva ya la registra).
create or replace function marcar(p_tipo marca_t, p_llave text default null) returns marcas
language plpgsql security definer set search_path = public as $$
declare
  yo perfiles;
  s sedes;
  hoy date;
  ip inet := ip_cliente();
  bloqueo text;
  previa marca_t;
  r marcas;
begin
  select * into yo from perfiles where id = auth.uid() and activo;
  if yo.id is null then raise exception 'Tu cuenta no está activa.'; end if;
  select * into s from sedes where id = yo.sede_id;
  hoy := (now() at time zone s.zona_horaria)::date;

  perform aprender_ip(p_llave);
  bloqueo := motivo_bloqueo(p_llave);
  if bloqueo is not null then raise exception '%', bloqueo; end if;

  previa := case p_tipo
    when 'salida_almuerzo' then 'entrada'
    when 'regreso_almuerzo' then 'salida_almuerzo'
    else null end;
  if previa is not null and not exists (select 1 from marcas where persona_id = yo.id and fecha = hoy and tipo = previa) then
    raise exception 'Primero marca %.', replace(previa::text, '_', ' ');
  end if;
  if p_tipo = 'salida' and not exists (select 1 from marcas where persona_id = yo.id and fecha = hoy and tipo = 'entrada') then
    raise exception 'Primero marca la entrada.';
  end if;

  insert into marcas (persona_id, fecha, tipo, ip) values (yo.id, hoy, p_tipo, ip) returning * into r;
  update equipos_autorizados set ultima_marca = now(), ultima_ip = ip where llave_hash = huella_llave(p_llave);
  return r;
exception when unique_violation then
  raise exception 'Ya marcaste % hoy.', replace(p_tipo::text, '_', ' ');
end $$;

-- registrar_bloqueo también anota la IP vista (cuando marcar falla, su transacción se deshace).
create or replace function registrar_bloqueo(p_tipo marca_t, p_llave text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m text;
begin
  perform aprender_ip(p_llave);
  m := motivo_bloqueo(p_llave);
  if auth.uid() is null or m is null then return; end if;
  if exists (select 1 from marcas_bloqueadas where persona_id = auth.uid() and cuando > now() - interval '1 minute') then return; end if;
  insert into marcas_bloqueadas (persona_id, tipo, ip, motivo) values (auth.uid(), p_tipo, ip_cliente(), m);
end $$;

-- ═══ 020_permisos_por_horas ═══
-- Intranet · permisos por horas aprobados (los de día completo ya los da ausencias_aprobadas).
-- La asistencia y los informes ajustan con ellos la hora esperada de entrada o de salida de ese día.
create function permisos_por_horas(p_desde date, p_hasta date)
returns table (persona_id uuid, tipo solicitud_tipo_t, desde date, hasta date, hora_desde time, hora_hasta time)
language sql stable security definer set search_path = public as $$
  select s.persona_id, s.tipo, s.desde, s.hasta, s.hora_desde, s.hora_hasta
  from solicitudes s
  where s.estado = 'aprobada' and s.hora_desde is not null and s.hora_hasta is not null
    and s.desde <= p_hasta and s.hasta >= p_desde
    and (s.persona_id = auth.uid() or lidera_sede(sede_de(s.persona_id)))
$$;
revoke all on function permisos_por_horas(date, date) from public, anon;
grant execute on function permisos_por_horas(date, date) to authenticated, service_role;

-- ═══ 021_permiso_horas_validas ═══
-- Intranet · un permiso por horas debe terminar después de empezar (evita confundir a. m. y p. m.).
alter table solicitudes add constraint solicitudes_horas_validas
  check ((hora_desde is null and hora_hasta is null) or (hora_desde is not null and hora_hasta is not null and hora_hasta > hora_desde));

-- ═══ 022_marca_jornada ═══
-- Intranet · personas que no marcan jornada (por ejemplo, comerciales que trabajan en la calle).
-- Siguen usando la intranet, pero no aparecen en asistencia, informes ni indicadores.
alter table perfiles add column marca_jornada boolean not null default true;
