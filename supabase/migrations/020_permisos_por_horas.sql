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
