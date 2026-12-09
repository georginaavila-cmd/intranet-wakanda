/* Simulador mínimo de supabase-js para probar la interfaz sin conexión (solo para pruebas locales). */
(() => {
  const uid = () => crypto.randomUUID();
  const hoyTz = tz => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
  const ADMIN = '00000000-0000-0000-0000-00000000000a';
  const DB = {
    sedes: [{ id: 1, nombre: 'Colombia', zona_horaria: 'America/Bogota', ips_oficina: [] }, { id: 2, nombre: 'República Dominicana', zona_horaria: 'America/Santo_Domingo', ips_oficina: [] }],
    areas: [{ id: 1, nombre: 'Dirección / Gerencia' }, { id: 2, nombre: 'Comercial / KAM' }, { id: 3, nombre: 'Operaciones / Reservas' }, { id: 4, nombre: 'Administración / Finanzas' }],
    turnos: [], herramientas: [
      { id: 1, nombre: 'OMNIAXIS', descripcion: 'Operaciones en AppSheet.', icono: 'compass', pie: 'Operaciones', url: 'https://example.com', orden: 1, activo: true },
      { id: 2, nombre: 'KAM 360', descripcion: 'Equipo comercial.', icono: 'target', pie: 'Comercial', url: 'https://example.com', orden: 2, activo: true }],
    configuracion: [{ clave: 'tolerancias', valor: { entrada_min: 5, almuerzo_min: 5 } }, { clave: 'validar_ip', valor: { activo: false } }, { clave: 'validar_equipo', valor: { activo: false } }, { clave: 'ip_automatica', valor: { activo: true } }, { clave: 'modulo_solicitudes', valor: { activo: false } }],
    perfiles: [{ id: ADMIN, nombre: 'Georgina Ávila', correo: 'georgina.avila@wakanda.travel', sede_id: 1, area_id: 1, rol: 'gerente', es_admin: true, activo: true, acepto_datos: null }],
    malla: [], horario_base: [], marcas: [], comunicados: [], comunicado_imagenes: [], comunicado_lecturas: [], solicitudes: [], solicitud_adjuntos: [], revisores: [], proyectos: [], tareas: [], tarea_items: [], tarea_comentarios: [], tarea_lecturas: [], equipos_autorizados: [], marcas_bloqueadas: [], ips_cambios: [{ id: 1, cuando: new Date(Date.now() - 2 * 864e5).toISOString(), sede_id: 1, accion: 'agregada', ip: '181.50.20.30', detalle: 'Automática: se conectaron desde ella Recepción, Ventas 1' }, { id: 2, cuando: new Date(Date.now() - 2 * 864e5).toISOString(), sede_id: 1, accion: 'quitada', ip: '152.202.103.93', detalle: 'Automática: 3 días sin marcas desde ella' }]
  };
  let tid = 1;
  for (const s of [1, 2]) for (const [c, n, e, a, r, sa] of [['M', 'Mañana', '08:00:00', '12:30:00', '13:30:00', '17:30:00'], ['T', 'Tarde', '10:00:00', '14:00:00', '15:00:00', '19:00:00'], ['S', 'Sábado', '09:00:00', null, null, '13:00:00'], ['D', 'Descanso', null, null, null, null]])
    DB.turnos.push({ id: tid++, sede_id: s, codigo: c, nombre: n, entrada: e, salida_almuerzo: a, regreso_almuerzo: r, salida: sa, activo: true });
  DB.malla.push({ persona_id: ADMIN, fecha: hoyTz('America/Bogota'), turno_id: 1 });
  // Equipo de ejemplo con 45 días de jornadas, para probar los informes.
  const ejemplo = [['Camilo Herrera', 2, 1, .05], ['Natalia Suárez', 3, 1, .1], ['Felipe Arango', 2, 1, .3], ['Yoselin Matos', 2, 2, .15]];
  let semilla = 7; const azar = () => (semilla = (semilla * 9301 + 49297) % 233280) / 233280;
  const iso = d => d.toISOString().slice(0, 10), hoy = new Date(hoyTz('America/Bogota') + 'T12:00:00Z');
  ejemplo.forEach(([nombre, areaId, sedeId, prop], k) => {
    const id = `00000000-0000-0000-0000-0000000001${k}0`;
    DB.perfiles.push({ id, nombre, correo: `${nombre.split(' ')[0].toLowerCase()}@x.co`, sede_id: sedeId, area_id: areaId, rol: k === 0 ? 'supervisor' : 'colaborador', es_admin: false, activo: true, acepto_datos: '2026-01-01' });
    const tz = sedeId === 1 ? 'America/Bogota' : 'America/Santo_Domingo', off = sedeId === 1 ? 5 : 4;
    for (let i = 1; i <= 45; i++) {
      const d = new Date(hoy); d.setUTCDate(d.getUTCDate() - i); if (d.getUTCDay() === 0) continue;
      const tId = DB.turnos.find(t => t.sede_id === sedeId && t.codigo === (d.getUTCDay() === 6 ? 'S' : 'M')).id, t = DB.turnos.find(x => x.id === tId);
      DB.malla.push({ persona_id: id, fecha: iso(d), turno_id: tId });
      if (azar() < .03) continue;
      const hm = (base, delta) => { const [h, m] = base.split(':').map(Number), tot = h * 60 + m + delta; return new Date(`${iso(d)}T${String(Math.floor(tot / 60) + off).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}:00Z`).toISOString(); };
      const tarde = azar() < prop ? 6 + Math.floor(azar() * 35) : -8 + Math.floor(azar() * 10);
      DB.marcas.push({ persona_id: id, fecha: iso(d), tipo: 'entrada', hora: hm(t.entrada, tarde) });
      if (t.salida_almuerzo) { DB.marcas.push({ persona_id: id, fecha: iso(d), tipo: 'salida_almuerzo', hora: hm(t.salida_almuerzo, 0) }); DB.marcas.push({ persona_id: id, fecha: iso(d), tipo: 'regreso_almuerzo', hora: hm(t.regreso_almuerzo, azar() < .1 ? 20 : 0) }); }
      DB.marcas.push({ persona_id: id, fecha: iso(d), tipo: 'salida', hora: hm(t.salida, azar() < .1 ? -15 : azar() < .2 ? 45 : 5) });
    }
  });
  DB.perfiles.filter(x => x.id !== ADMIN).forEach(x => { const M = DB.turnos.find(t => t.sede_id === x.sede_id && t.codigo === 'M'), Sa = DB.turnos.find(t => t.sede_id === x.sede_id && t.codigo === 'S'); for (let d = 1; d <= 5; d++) DB.horario_base.push({ persona_id: x.id, dia: d, turno_id: M.id }); DB.horario_base.push({ persona_id: x.id, dia: 6, turno_id: Sa.id }); });
  DB.proyectos.push({ id: 1, nombre: 'Nueva página web', descripcion: 'Rediseño del sitio de la agencia', color: 'f3', responsable_id: ADMIN, responsable_externo: null, fecha_inicio: null, fecha_fin: '2027-03-31', archivado: false, orden: 0, creado: new Date().toISOString() });
  [['Fotos de destinos', '00000000-0000-0000-0000-000000000110', null, 'en_curso', 30], ['Desarrollo del sitio', null, 'Agencia Pixel', 'pendiente', 0], ['Textos de paquetes', '00000000-0000-0000-0000-000000000110', null, 'pendiente', 0], ['Aprobar diseño', ADMIN, null, 'revision', 80]]
    .forEach(([titulo, rid, ext, columna, avance], i) => DB.tareas.push({ id: i + 1, proyecto_id: 1, titulo, descripcion: null, columna, orden: i, responsable_id: rid, responsable_externo: ext, fecha_inicio: null, fecha_limite: i === 0 ? '2026-12-15' : i === 2 ? '2026-11-01' : null, asignacion_vista: i === 0, prioridad: 'media', avance, creado_por: ADMIN, creado: new Date().toISOString(), actualizado: new Date().toISOString() }));
  DB.tarea_comentarios.push({ id: 1, tarea_id: 3, autor_id: ADMIN, texto: '¿Cómo vas con los textos? Necesitamos los de Cartagena primero.', creado: new Date(Date.now() - 36e5).toISOString() });
  // Casos de prueba de asistencia: una colaboradora que marca pero no tiene horario fijo, y una gerente con horario.
  DB.perfiles.push({ id: '00000000-0000-0000-0000-000000000901', nombre: 'Carla Sin Horario', correo: 'carla@x.co', sede_id: 1, area_id: 3, rol: 'colaborador', es_admin: false, activo: true, acepto_datos: '2026-01-01' });
  DB.perfiles.push({ id: '00000000-0000-0000-0000-000000000902', nombre: 'Dora Gerente Con Horario', correo: 'dora@x.co', sede_id: 1, area_id: 1, rol: 'gerente', es_admin: false, activo: true, acepto_datos: '2026-01-01' });
  for (let i = 1; i <= 10; i++) { const d = new Date(hoy); d.setUTCDate(d.getUTCDate() - i); if (d.getUTCDay() === 0) continue; DB.marcas.push({ persona_id: '00000000-0000-0000-0000-000000000901', fecha: iso(d), tipo: 'entrada', hora: `${iso(d)}T13:05:00Z` }); }
  for (let dd = 1; dd <= 5; dd++) DB.horario_base.push({ persona_id: '00000000-0000-0000-0000-000000000902', dia: dd, turno_id: 1 });
  // Permisos por horas de prueba.
  { const nat = '00000000-0000-0000-0000-000000000110', fel = '00000000-0000-0000-0000-000000000120';
    const habil = k => { const d = new Date(hoy); let n = 0; while (n < k) { d.setUTCDate(d.getUTCDate() - 1); if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n++; } return iso(d); };
    const f1 = habil(2), f2 = habil(3);
    DB.solicitudes.push({ id: 901, persona_id: nat, tipo: 'permiso', desde: f1, hasta: f1, hora_desde: '08:00:00', hora_hasta: '10:00:00', motivo: 'Cita médica', estado: 'aprobada', creado: new Date().toISOString() });
    const e = DB.marcas.find(m => m.persona_id === nat && m.fecha === f1 && m.tipo === 'entrada'); if (e) e.hora = `${f1}T15:03:00Z`;
    DB.solicitudes.push({ id: 902, persona_id: fel, tipo: 'permiso', desde: f2, hasta: f2, hora_desde: '08:00:00', hora_hasta: '17:30:00', motivo: 'Diligencia', estado: 'aprobada', creado: new Date().toISOString() });
    DB.marcas = DB.marcas.filter(m => !(m.persona_id === fel && m.fecha === f2));
    window.__fechasPrueba = { f1, f2 }; }
  let sesion = null, meta = { debe_cambiar_contrasena: true };
  class Q {
    constructor(t) { this.t = t; this.f = []; this.op = 'select'; this.one = false; }
    select() { this.sel = true; return this; } order() { return this; } limit() { return this; } range(a, b) { this.rg = [a, b]; return this; }
    single() { this.one = true; return this; }
    insert(v) { this.op = 'insert'; this.v = [].concat(v); return this; }
    eq(c, v) { this.f.push(r => String(r[c]) === String(v)); return this; }
    gte(c, v) { this.f.push(r => r[c] >= v); return this; } lte(c, v) { this.f.push(r => r[c] <= v); return this; }
    lt(c, v) { this.f.push(r => r[c] != null && r[c] < v); return this; } neq(c, v) { this.f.push(r => String(r[c]) !== String(v)); return this; }
    in(c, vs) { this.f.push(r => vs.includes(r[c])); return this; }
    maybeSingle() { this.one = true; return this; }
    upsert(v, o) { this.op = 'upsert'; this.v = [].concat(v); this.k = ((o && o.onConflict) || 'persona_id,fecha').split(','); return this; }
    update(v) { this.op = 'update'; this.v = v; return this; }
    delete() { this.op = 'delete'; return this; }
    then(ok, ko) { return Promise.resolve(this.run()).then(ok, ko); }
    run() {
      const T = DB[this.t], m = r => this.f.every(f => f(r));
      if (this.op === 'insert') { const out = this.v.map(v => { const r = { id: (T.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1), creado: new Date().toISOString(), ...(this.t === 'solicitudes' ? { estado: 'pendiente' } : {}), ...v }; T.push(r); return r; }); return { data: this.one ? out[0] : out, error: null }; }
      if (this.op === 'upsert') { for (const v of this.v) { const i = T.findIndex(r => this.k.every(k => String(r[k]) === String(v[k]))); if (i >= 0) T[i] = { ...T[i], ...v }; else T.push(v); } return { data: null, error: null }; }
      if (this.op === 'update') { T.filter(m).forEach(r => Object.assign(r, this.v)); return { data: null, error: null }; }
      if (this.op === 'delete') { DB[this.t] = T.filter(r => !m(r)); return { data: null, error: null }; }
      let rows = T.filter(m).map(r => ({ ...r }));
      // RLS simulada de Proyectos: quien no es gerencia solo ve sus tarjetas asignadas.
      const yo = sesion && DB.perfiles.find(x => x.id === sesion.user.id), ger = yo && (yo.rol === 'gerente' || yo.es_admin);
      if (yo && !ger && ['proyectos', 'tareas', 'tarea_items', 'tarea_comentarios'].includes(this.t)) {
        const mias = DB.tareas.filter(t => t.responsable_id === yo.id);
        rows = rows.filter(r => this.t === 'tareas' ? r.responsable_id === yo.id : this.t === 'proyectos' ? mias.some(t => t.proyecto_id === r.id) : mias.some(t => t.id === r.tarea_id));
      }
      const out = this.rg ? rows.slice(this.rg[0], this.rg[1] + 1) : rows;
      return { data: this.one ? (out[0] || null) : out, error: null };
    }
  }
  // Igual que la función SQL malla_efectiva: el cambio puntual o, si no hay, el horario fijo (Descanso si el día no tiene).
  const mallaEf = args => {
    const out = DB.malla.filter(m => m.fecha >= args.p_desde && m.fecha <= args.p_hasta).map(m => ({ ...m, cambio: true }));
    const inicio = hoyTz('America/Bogota');
    for (let f = args.p_desde; f <= args.p_hasta; f = new Date(Date.parse(f + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10)) {
      if (f < inicio) continue;
      const dow = new Date(f + 'T12:00:00Z').getUTCDay() || 7;
      for (const p of DB.perfiles.filter(x => x.activo && DB.horario_base.some(b => b.persona_id === x.id))) {
        if (out.some(o => o.persona_id === p.id && o.fecha === f)) continue;
        const b = DB.horario_base.find(y => y.persona_id === p.id && y.dia === dow), d = DB.turnos.find(t => t.sede_id === p.sede_id && t.codigo === 'D');
        const tid = b ? b.turno_id : d && d.id; if (tid) out.push({ persona_id: p.id, fecha: f, turno_id: tid, cambio: false });
      }
    }
    DB.__me = out; return new Q('__me');
  };
  const rpcAsync = async (fn, args) => {
      // Seguridad de la marcación (la IP simulada se cambia con window.__ip).
      const miIp = () => window.__ip || '152.202.102.248', cfg = k => (DB.configuracion.find(c => c.clave === k) || {}).valor || {};
      const huella = l => l ? 'h:' + l : null, yoS = () => DB.perfiles.find(x => x.id === actual), sedeS = () => DB.sedes.find(x => x.id === yoS().sede_id);
      const motivo = l => cfg('validar_ip').activo && !sedeS().ips_oficina.includes(miIp()) ? 'Solo puedes marcar desde la red de la oficina.'
        : cfg('validar_equipo').activo && !DB.equipos_autorizados.some(e => e.llave_hash === huella(l)) ? 'Este equipo no está autorizado para marcar. Marca desde un computador de la oficina.' : null;
      if (fn === 'mi_conexion') { const e = DB.equipos_autorizados.find(x => x.llave_hash === huella(args.p_llave)); return { data: { ip: miIp(), red_oficina: sedeS().ips_oficina.includes(miIp()), equipo: e ? e.nombre : null, validar_ip: !!cfg('validar_ip').activo, validar_equipo: !!cfg('validar_equipo').activo }, error: null }; }
      if (fn === 'oficina_registrar_ip') { const s2 = DB.sedes.find(x => x.id === args.p_sede), ip = args.p_ip || miIp(); if (!s2.ips_oficina.includes(ip)) s2.ips_oficina.push(ip); return { data: s2.ips_oficina, error: null }; }
      if (fn === 'oficina_quitar_ip') { const s2 = DB.sedes.find(x => x.id === args.p_sede); s2.ips_oficina = s2.ips_oficina.filter(x => x !== args.p_ip); return { data: s2.ips_oficina, error: null }; }
      if (fn === 'autorizar_equipo') { const h = huella(args.p_llave); let e = DB.equipos_autorizados.find(x => x.llave_hash === h); if (!e) { e = { id: DB.equipos_autorizados.length + 1, llave_hash: h, creado: new Date().toISOString(), creado_por: actual }; DB.equipos_autorizados.push(e); } e.nombre = args.p_nombre; return { data: e, error: null }; }
      if (fn === 'ips_recientes') { const out = {}; for (const m of DB.marcas) { const ip = m.ip || '152.202.103.93'; const o = out[ip] = out[ip] || { ip, marcas: 0, per: new Set(), ultima: m.fecha, sede_id: 1 }; o.marcas++; o.per.add(m.persona_id); if (m.fecha > o.ultima) o.ultima = m.fecha; } return { data: Object.values(out).map(o => ({ ...o, personas: o.per.size })), error: null }; }
      if (fn === 'registrar_bloqueo') { const m = motivo(args.p_llave); if (m) DB.marcas_bloqueadas.push({ id: DB.marcas_bloqueadas.length + 1, persona_id: actual, cuando: new Date().toISOString(), tipo: args.p_tipo, ip: miIp(), motivo: m }); return { data: null, error: null }; }
      if (fn === 'marcar') { const m = motivo(args.p_llave); if (m) return { error: { message: 'ERROR: ' + m } }; }
      if (fn === 'comentarios_sin_leer') {
        const out = {};
        for (const c of DB.tarea_comentarios) { const t = DB.tareas.find(x => x.id === c.tarea_id); if (!t || c.autor_id === actual || (t.responsable_id !== actual && t.creado_por !== actual)) continue;
          const l = DB.tarea_lecturas.find(x => x.tarea_id === c.tarea_id && x.persona_id === actual); if (l && c.creado <= l.visto) continue; out[c.tarea_id] = (out[c.tarea_id] || 0) + 1; }
        return { data: Object.entries(out).map(([k, v]) => ({ tarea_id: Number(k), sin_leer: v })), error: null };
      }
      if (fn === 'aceptar_datos') { DB.perfiles.find(x => x.id === actual).acepto_datos = new Date().toISOString(); return { error: null }; }
      if (fn === 'marcar') {
        const f = hoyTz('America/Bogota');
        if (DB.marcas.some(x => x.persona_id === ADMIN && x.fecha === f && x.tipo === args.p_tipo)) return { error: { message: 'ERROR: Ya marcaste entrada hoy.' } };
        DB.marcas.push({ persona_id: ADMIN, fecha: f, tipo: args.p_tipo, hora: new Date(Date.now() - 3600e3 * (4 - DB.marcas.length)).toISOString() }); return { data: {}, error: null };
      }
      if (fn === 'revisar_solicitud') { const x = DB.solicitudes.find(y => y.id === args.p_id); if (x.persona_id === actual) return { error: { message: 'ERROR: No puedes revisar tus propias solicitudes.' } }; Object.assign(x, { estado: args.p_aprobar ? 'aprobada' : 'rechazada', revisado_por: actual, comentario: args.p_comentario }); return { data: x, error: null }; }
      if (fn === 'permisos_por_horas') return { data: DB.solicitudes.filter(x => x.estado === 'aprobada' && x.hora_desde && x.desde <= args.p_hasta && x.hasta >= args.p_desde), error: null };
      if (fn === 'ausencias_aprobadas') return { data: DB.solicitudes.filter(x => x.estado === 'aprobada' && !x.hora_desde && x.desde <= args.p_hasta && x.hasta >= args.p_desde), error: null };
      return { error: { message: 'rpc desconocida' } };
  };
  let actual = ADMIN;
  const user = () => { const p = DB.perfiles.find(x => x.id === actual); return { id: actual, email: p.correo, user_metadata: actual === ADMIN ? meta : {} }; };
  window.supabase = { createClient: () => ({
    from: t => new Q(t),
    auth: {
      getSession: async () => ({ data: { session: sesion } }),
      signInWithPassword: async ({ email, password }) => { const p = DB.perfiles.find(x => x.correo === email); if (password !== 'clave1234' || !p) return { data: {}, error: { message: 'Invalid login credentials' } }; actual = p.id; sesion = { user: user() }; return { data: { user: user() }, error: null }; },
      updateUser: async ({ data }) => { Object.assign(meta, data || {}); return { data: { user: user() }, error: null }; },
      signOut: async () => { sesion = null; return {}; },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
    },
    rpc: (fn, args) => fn === 'malla_efectiva' ? mallaEf(args) : rpcAsync(fn, args),
    storage: { from: () => ({
      upload: async (ruta, file) => { (window.__archivos = window.__archivos || {})[ruta] = URL.createObjectURL(file); return { data: { path: ruta }, error: null }; },
      createSignedUrls: async rutas => ({ data: rutas.map(r => ({ path: r, signedUrl: (window.__archivos || {})[r] })), error: null }),
      remove: async () => ({ data: [], error: null }) }) },
    functions: { invoke: async (n, { body }) => {
      if (n === 'avisos-proyectos') { window.__avisos = (window.__avisos || []).concat(body); return { data: { enviado: true }, error: null }; }
      if (body.accion === 'eliminar') { if (DB.marcas.some(m => m.persona_id === body.id)) return { data: { error: (DB.perfiles.find(x => x.id === body.id) || {}).nombre + ' tiene historial (marcaciones). Para no perderlo, desactiva la cuenta en lugar de eliminarla.' }, error: null }; DB.perfiles = DB.perfiles.filter(x => x.id !== body.id); return { data: { ok: true }, error: null }; }
      if (body.accion === 'editar') { if (DB.perfiles.some(x => x.correo === body.correo && x.id !== body.id)) return { data: { error: 'Ya existe una cuenta con ese correo.' }, error: null }; Object.assign(DB.perfiles.find(x => x.id === body.id), { nombre: body.nombre, correo: body.correo }); return { data: { ok: true }, error: null }; }
      if (body.accion === 'crear') { DB.perfiles.push({ id: uid(), nombre: body.nombre, correo: body.correo, sede_id: body.sede_id, area_id: body.area_id, rol: body.rol, es_admin: false, activo: true, acepto_datos: null }); return { data: { ok: true }, error: null }; }
      if (body.accion === 'desactivar' || body.accion === 'reactivar') { DB.perfiles.find(p => p.id === body.id).activo = body.accion === 'reactivar'; return { data: { ok: true }, error: null }; }
      return { data: { ok: true }, error: null };
    } }
  }) };
})();
