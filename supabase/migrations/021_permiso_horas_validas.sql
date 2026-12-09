-- Intranet · un permiso por horas debe terminar después de empezar (evita confundir a. m. y p. m.).
alter table solicitudes add constraint solicitudes_horas_validas
  check ((hora_desde is null and hora_hasta is null) or (hora_desde is not null and hora_hasta is not null and hora_hasta > hora_desde));
