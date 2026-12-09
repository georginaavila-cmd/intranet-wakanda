-- Intranet · personas que no marcan jornada (por ejemplo, comerciales que trabajan en la calle).
-- Siguen usando la intranet, pero no aparecen en asistencia, informes ni indicadores.
alter table perfiles add column marca_jornada boolean not null default true;
