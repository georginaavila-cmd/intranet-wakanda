/* Intranet Wakanda Travel · aplicación
   Página estática (GitHub Pages) que habla con Supabase. Las reglas de seguridad viven en la base de datos (RLS):
   aquí solo se decide qué mostrar; lo que cada persona puede leer o cambiar lo decide Supabase. */
(() => {
'use strict';

/* Conexión resistente a redes inestables:
   - Cada petición tiene tiempo máximo. Si el Wi-Fi deja una conexión colgada, se corta y se reintenta
     (consultas: 15 s y hasta 3 intentos; sesión: 20 s y 2 intentos; guardados y archivos: 60 s, un intento) en vez de esperar para siempre.
   - Sin candado entre pestañas: una pestaña vieja o congelada ya no puede dejar a las demás esperando la sesión. */
async function fetchConTiempo(url, opciones = {}) {
  const metodo = String(opciones.method || 'GET').toUpperCase(), lectura = metodo === 'GET' || metodo === 'HEAD';
  const sesion = String(url).includes('/auth/v1/');   // iniciar sesión y renovar la sesión: cortos y con reintento
  const intentos = lectura ? 3 : sesion ? 2 : 1, limite = lectura ? 15000 : sesion ? 20000 : 60000;
  for (let i = 0; i < intentos; i++) {
    const ctrl = new AbortController(), reloj = setTimeout(() => ctrl.abort(), limite);
    if (opciones.signal) { if (opciones.signal.aborted) ctrl.abort(); else opciones.signal.addEventListener('abort', () => ctrl.abort()); }
    try { return await fetch(url, { ...opciones, signal: ctrl.signal }); }
    catch (e) {
      if (opciones.signal && opciones.signal.aborted) throw e;
      if (i === intentos - 1) throw new TypeError('Failed to fetch');
      await new Promise(r => setTimeout(r, 700 * (i + 1)));
    } finally { clearTimeout(reloj); }
  }
}
const sb = window.supabase.createClient(window.WAKANDA_CONFIG.supabaseUrl, window.WAKANDA_CONFIG.supabaseKey, {
  global: { fetch: fetchConTiempo },
  auth: { lock: async (_nombre, _espera, fn) => await fn() }
});

/* ── Versión: si se publicó una nueva, recargar solo (el navegador guarda la página anterior hasta 10 minutos) ── */
const VERSION = (/[?&]v=([\w-]+)/.exec((document.currentScript || {}).src || '') || [])[1] || '';
async function revisarVersion() {
  if (!VERSION || location.protocol === 'file:') return;
  try {
    const html = await (await fetch('index.html?_=' + Date.now(), { cache: 'no-store' })).text();
    const nueva = (/assets\/app\.js\?v=([\w-]+)/.exec(html) || [])[1];
    if (nueva && nueva !== VERSION) {
      const clave = 'recarga-' + nueva;
      if (sessionStorage.getItem(clave)) return;          // evita recargar en bucle
      sessionStorage.setItem(clave, '1');
      location.replace(location.pathname + '?v=' + nueva);
    }
  } catch (_) {}
}
revisarVersion();
// Cada 2 minutos (y al volver a la pestaña) revisa si hay tareas o comentarios nuevos, sin interrumpir a quien escribe.
async function refrescarAvisos() {
  if (S.pantalla !== 'app' || document.visibilityState !== 'visible') return;
  const antes = JSON.stringify([S.pj.nuevas, S.pj.vencidas, S.pj.sinLeer, S.pj.tengo]);
  await contarTareas();
  if (JSON.stringify([S.pj.nuevas, S.pj.vencidas, S.pj.sinLeer, S.pj.tengo]) === antes) return;
  const ocupada = S.pj.abierta || S.pj.editProyecto || S.pj.nuevo || S.pj.nuevaCol || ['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement || {}).tagName);
  if (ocupada) return;
  if (S.view === 'proyectos') await cargarProyectos();
  render();
}
setInterval(refrescarAvisos, 120000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refrescarAvisos(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisarVersion(); });

/* ── Íconos (Lucide, trazo 2px) ── */
const IC = {
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8M12 17v4"/>',
  wifi: '<path d="M12 20h.01M2 8.82a15 15 0 0 1 20 0M5 12.86a10 10 0 0 1 14 0M8.5 16.43a5 5 0 0 1 7 0"/>',
  in: '<path d="m10 17 5-5-5-5"/><path d="M15 12H3"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>',
  out: '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
  lunch: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  back: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  x: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  clock: '<path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="10"/>',
  mega: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'
};
const ico = k => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${IC[k] || IC.file}</svg>`;
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();

/* ── Fechas y horas en la zona de cada sede ── */
const fechaEn = (tz, d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const horaEn = (tz, d = new Date()) => new Intl.DateTimeFormat('es-CO', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
const segEn = (tz, d = new Date()) => new Intl.DateTimeFormat('es-CO', { timeZone: tz, second: '2-digit' }).format(d).padStart(2, '0');
const toMin = hhmm => { if (!hhmm) return null; const [h, m] = hhmm.slice(0, 5).split(':').map(Number); return h * 60 + m; };
const hhmm = t => t ? t.slice(0, 5) : '';
const sumarDias = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const f = new Date(Date.UTC(y, m - 1, d + n)); return f.toISOString().slice(0, 10); };
const lunesDe = iso => { const [y, m, d] = iso.split('-').map(Number); const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return sumarDias(iso, dow === 0 ? -6 : 1 - dow); };
const fechaLarga = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es-CO', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }); };
const fechaCorta = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es-CO', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }); };
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/* ── Estado ── */
const S = {
  pantalla: 'cargando', error: '', aviso: '', usuario: null, perfil: null,
  sedes: [], areas: [], turnos: [], herramientas: [], personas: [], config: {},
  view: 'inicio', menu: false,
  hoy: { malla: null, marcas: [], semana: [] },
  malla: { lunes: null, sede: null, filas: [], base: [], vista: 'semana', edit: null, guardando: false },
  turnoSede: null,
  asistencia: { filas: [] },
  equipo: { claveNueva: null, filtro: '', editando: null },
  inf: { mes: null, desde: null, hasta: null, sede: 0, area: 0, orden: 'minT', sel: null, datos: null },
  com: { lista: [], imgs: {}, lect: [], filtro: 'todos', q: '', borrador: [], hl: null },
  lb: null,
  pj: { lista: [], tareas: [], items: [], coms: [], actual: null, abierta: null, editProyecto: null, nuevo: false, nuevaCol: null, verArch: false, filtro: '', filtroResp: '', drag: null, tengo: false, vencidas: 0, nuevas: 0, sinLeer: {}, lecturas: {}, vistoAntes: null, extEdit: null, extEditP: null, filtroPj: '' },
  sol: { lista: [], adj: {}, revisores: [], tipo: 'vacaciones', borrador: [], ausencias: [] }
};

const PASOS = [
  { k: 'entrada', code: 'ENT', lbl: 'Entrada', plan: 'entrada', ico: 'in', btn: 'Marcar entrada' },
  { k: 'salida_almuerzo', code: 'ALM', lbl: 'Salida a almuerzo', plan: 'salida_almuerzo', ico: 'lunch', btn: 'Salir a almorzar' },
  { k: 'regreso_almuerzo', code: 'REG', lbl: 'Regreso de almuerzo', plan: 'regreso_almuerzo', ico: 'back', btn: 'Marcar regreso' },
  { k: 'salida', code: 'SAL', lbl: 'Salida', plan: 'salida', ico: 'out', btn: 'Marcar salida' }
];

/* ── Permisos (solo para mostrar u ocultar; la base de datos decide de verdad) ── */
const P = () => S.perfil || {};
// El rol Supervisor tiene los mismos permisos que la gerencia (además de administrar cuentas de colaboradores).
const esGerencia = () => P().rol === 'gerente' || P().rol === 'supervisor' || P().es_admin;
const ROLES = { colaborador: 'Colaborador', supervisor: 'Supervisor', directora: 'Directora', gerente: 'Gerente' };
const gestionaCuentas = () => !!(P().es_admin || P().rol === 'supervisor');
// Quien gestiona cuentas sin ser administración solo toca colaboradores comunes, y nunca su propia cuenta.
const puedeTocarCuenta = x => x.id !== P().id && (P().es_admin || (x.rol === 'colaborador' && !x.es_admin));
// La malla la editan quienes lideran la sede y, además, los supervisores (en todas las sedes).
// Los supervisores también editan los horarios de los turnos, en todas las sedes.
const editaMalla = sedeId => lideraSede(sedeId) || P().rol === 'supervisor';
// Quien marca asistencia: todos menos la gerencia (no marca y no debe afectar los indicadores).
// Quién cuenta en asistencia e informes: todos menos la gerencia que no tiene horario.
// Si a alguien con rol gerente se le asigna horario (fijo o en la malla), sí se le controla la asistencia.
// Quien tiene apagado "Marca jornada" (p. ej. comerciales de calle) nunca cuenta, aunque tenga horario.
const marcaAsistencia = (x, malla) => x.marca_jornada !== false && (x.rol !== 'gerente' || (malla || []).some(r => r.persona_id === x.id));
const esLider = () => esGerencia() || P().rol === 'directora';
const lideraSede = sedeId => esGerencia() || (P().rol === 'directora' && P().sede_id === sedeId);
const sede = id => S.sedes.find(s => s.id === id) || { nombre: '—', zona_horaria: 'America/Bogota' };
const area = id => S.areas.find(a => a.id === id) || { nombre: 'Sin área' };
const turno = id => S.turnos.find(t => t.id === id);
const persona = id => S.personas.find(p => p.id === id);
const miTz = () => sede(P().sede_id).zona_horaria;
const puedePublicar = () => esLider();
const tol = () => ({ entrada: 5, almuerzo: 5, ...(S.config.tolerancias ? { entrada: S.config.tolerancias.entrada_min, almuerzo: S.config.tolerancias.almuerzo_min } : {}) });
const hm = t => t ? String(Number(t.slice(0, 2))) + t.slice(2, 5) : '';
// Etiqueta de un turno con sus horas, para elegirlo sin tener que recordar qué es "Turno 7".
const turnoEtq = t => !t ? '' : t.entrada ? `${hm(t.entrada)}–${hm(t.salida)} · ${t.nombre}${t.salida_almuerzo ? ` · alm ${hm(t.salida_almuerzo)}` : ''}` : t.nombre;
const turnoPie = t => !t || !t.entrada ? '' : `<small class="num">${esc(t.nombre)}${t.salida_almuerzo ? ` · alm ${hm(t.salida_almuerzo)}` : ' · sin almuerzo'}</small>`;
const claseTurno = t => !t ? 't-none' : ['M', 'T', 'S', 'D', 'V'].includes(t.codigo) ? `t-${t.codigo}` : (t.entrada ? 't-X' : 't-D');

/* ── Utilidades de interfaz ── */
let toastTimer;
function toast(msg) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
  document.body.appendChild(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 3200);
}
const errorTexto = e => {
  const m = (e && (e.message || e.error_description || e.error)) || String(e || '');
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/banned/i.test(m)) return 'Tu cuenta está desactivada. Habla con la administración.';
  if (/Password should be at least/i.test(m)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/same.*password|different from the old/i.test(m)) return 'La nueva contraseña debe ser distinta de la anterior.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.';
  if (/row-level security/i.test(m)) return 'No tienes permiso para hacer este cambio.';
  return m.replace(/^.*?ERROR:\s*/, '');
};
async function q(promesa) { const { data, error } = await promesa; if (error) throw error; return data; }
// Trae todas las filas de una consulta, de 1.000 en 1.000 (Supabase entrega máximo 1.000 por vez).
// Malla efectiva: el cambio puntual del día si existe; si no, el horario fijo de la persona (función malla_efectiva).
async function mallaEfectiva(desde, hasta) { return todas(() => sb.rpc('malla_efectiva', { p_desde: desde, p_hasta: hasta }).order('fecha').order('persona_id')); }
async function todas(armar) { const out = []; for (let i = 0; ; i += 1000) { const d = await q(armar().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; } }
function render() { document.getElementById('app').innerHTML = vista(); }
function vista() {
  switch (S.pantalla) {
    case 'cargando': return '<div class="cargando">Cargando la intranet…</div>';
    case 'login': return loginView();
    case 'clave': return claveView(true);
    case 'datos': return datosView();
    case 'sinperfil': return sinPerfilView();
    default: return appView();
  }
}

/* ── Arranque y sesión ── */
// Corta una espera si el servidor no responde, para no dejar la pantalla en "Cargando" indefinidamente.
const conTiempo = (promesa, ms = 20000) => Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(new Error('Failed to fetch')), ms))]);
async function iniciar() {
  try {
    const { data } = await conTiempo(sb.auth.getSession());
    if (!data.session) { S.pantalla = 'login'; render(); return; }
    await cargarUsuario(data.session.user);
  } catch (e) { S.pantalla = 'login'; S.error = errorTexto(e); render(); }
}
async function cargarUsuario(user) {
  S.usuario = user; S.pantalla = 'cargando'; render();
  try {
    const [perfil, sedes, areas, turnos, herr, conf] = await conTiempo(Promise.all([
      q(sb.from('perfiles').select('*').eq('id', user.id).maybeSingle()),
      q(sb.from('sedes').select('id,nombre,zona_horaria').order('id')),
      q(sb.from('areas').select('id,nombre').order('id')),
      q(sb.from('turnos').select('*').order('sede_id').order('id')),
      q(sb.from('herramientas').select('*').eq('activo', true).order('orden')),
      q(sb.from('configuracion').select('clave,valor'))
    ]));
    S.perfil = perfil; S.sedes = sedes; S.areas = areas; S.turnos = turnos; S.herramientas = herr;
    S.config = Object.fromEntries(conf.map(c => [c.clave, c.valor]));
    if (!perfil || !perfil.activo) { S.pantalla = 'sinperfil'; render(); return; }
    if (user.user_metadata && user.user_metadata.debe_cambiar_contrasena) { S.pantalla = 'clave'; render(); return; }
    if (!perfil.acepto_datos) { S.pantalla = 'datos'; render(); return; }
    S.personas = await q(sb.from('perfiles').select('id,nombre,correo,sede_id,area_id,rol,es_admin,activo,marca_jornada').order('nombre'));
    await contarTareas();
    S.pantalla = 'app'; S.view = 'inicio';
    await cargarInicio(); render();
  } catch (e) { S.pantalla = 'login'; S.error = errorTexto(e); render(); }
}
async function salir() { await sb.auth.signOut(); Object.assign(S, { usuario: null, perfil: null, pantalla: 'login', menu: false, error: '' }); render(); }

/* ── Pantallas de acceso ── */
function marcoAcceso(contenido) {
  return `<div class="login">
    <section class="login-hero">
      <img src="assets/logo-wakanda.png" alt="Wakanda Travel">
      <div class="eyebrow">Intranet Wakanda Travel</div>
      <h1>Tu jornada empieza <em>aquí</em></h1>
      <p>Marca tu horario, abre tus herramientas y entérate de lo que pasa en la agencia, todo en un solo lugar.</p>
    </section>
    <section class="login-side">${contenido}</section></div>`;
}
function loginView() {
  return marcoAcceso(`<form id="fLogin" novalidate>
      <div><div class="eyebrow">Iniciar sesión</div><h2 style="font-size:28px;margin-top:8px">Hola de <em>nuevo</em></h2></div>
      ${S.error ? `<div class="err" role="alert">${esc(S.error)}</div>` : ''}
      <div class="field"><label for="lCorreo">Correo corporativo</label><input id="lCorreo" type="email" autocomplete="username" required placeholder="nombre@wakandatravel.com.co" value="${esc(S.correoLogin || '')}"></div>
      <div class="field"><label for="lClave">Contraseña</label><input id="lClave" type="password" autocomplete="current-password" required ${S.correoLogin ? 'autofocus' : ''}></div>
      <button class="btn teal" type="submit">${ico('in')} Entrar</button>
      <p class="hint" style="margin:0">¿Olvidaste tu contraseña? Pídele a la administración que la restablezca.</p>
    </form>`);
}
function claveView(obligatorio) {
  const form = `<form id="fClave" novalidate style="display:grid;gap:18px;width:100%;max-width:360px">
      <div><div class="eyebrow">${obligatorio ? 'Primer ingreso' : 'Tu cuenta'}</div><h2 style="font-size:28px;margin-top:8px">Crea tu <em>contraseña</em></h2>
        ${obligatorio ? '<p class="hint" style="margin:8px 0 0">Entraste con una contraseña temporal. Crea la tuya para seguir; solo tú la conocerás.</p>' : ''}</div>
      ${S.error ? `<div class="err" role="alert">${esc(S.error)}</div>` : ''}
      <div class="field"><label for="c1">Nueva contraseña</label><input id="c1" type="password" autocomplete="new-password" minlength="8" required></div>
      <div class="field"><label for="c2">Repítela</label><input id="c2" type="password" autocomplete="new-password" minlength="8" required></div>
      <p class="hint" style="margin:-6px 0 0">Mínimo 8 caracteres. Mejor si mezclas letras y números.</p>
      <button class="btn teal" type="submit">${ico('check')} Guardar contraseña</button>
      ${obligatorio ? '<button class="btn ghost" type="button" data-accion="salir">Salir</button>' : '<button class="btn ghost" type="button" data-accion="cerrarClave">Cancelar</button>'}
    </form>`;
  return obligatorio ? marcoAcceso(form) : `<div style="display:grid;place-items:center;padding:24px 0">${form}</div>`;
}
function datosView() {
  return marcoAcceso(`<div class="datos-legal">
      <div class="eyebrow">Antes de empezar</div>
      <h2>Autorización de <em>tratamiento de datos</em></h2>
      <p>Wakanda Travel S.A.S. (NIT 901516423-6) usará tu nombre, correo, área, sede y los registros de tu jornada (horas de entrada, almuerzo y salida, y la red desde la que marcas) para administrar la asistencia, la comunicación interna y las solicitudes de vacaciones, permisos e incapacidades.</p>
      <p>Estos datos solo los ven las personas autorizadas de la agencia. Puedes conocerlos, actualizarlos o pedir que se corrijan escribiendo a la administración, según la Ley 1581 de 2012.</p>
      ${S.error ? `<div class="err" role="alert">${esc(S.error)}</div>` : ''}
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn teal" type="button" data-accion="aceptarDatos">${ico('check')} Acepto</button>
      <button class="btn ghost" type="button" data-accion="salir">Salir</button></div></div>`);
}
function sinPerfilView() {
  return marcoAcceso(`<div class="datos-legal"><h2>Tu cuenta aún no está <em>lista</em></h2>
    <p>Entraste bien, pero tu cuenta no tiene un perfil activo en la intranet. Pídele a la administración que lo revise.</p>
    <div><button class="btn ghost" type="button" data-accion="salir">Salir</button></div></div>`);
}

/* ── Marco de la aplicación ── */
function appView() {
  const p = P();
  const tabs = [['inicio', 'Inicio'], ['malla', 'Malla'], ['comunicados', 'Comunicados']];
  const pendCom = sinConfirmar().length;
  if (esLider()) tabs.push(['asistencia', 'Asistencia'], ['informes', 'Informes']);
  if (moduloSol() || esGerencia()) tabs.push(['solicitudes', 'Solicitudes']);
  if (gestionaCuentas()) tabs.push(['equipo', 'Equipo']);
  if (esGerencia()) tabs.push(['proyectos', 'Proyectos']); else if (S.pj.tengo) tabs.push(['proyectos', 'Mis tareas']);
  const pendSol = moduloSol() ? porRevisar().filter(x => puedeAprobar(x)).length : 0;
  const vistas = { oficina: oficinaView, proyectos: proyectosView, informes: informesView, inicio: inicioView, malla: mallaView, comunicados: comunicadosView, solicitudes: solicitudesView, asistencia: asistenciaView, equipo: equipoView, guia: guiaView, clave: () => claveView(false) };
  const rol = ROLES[p.rol] + (p.es_admin ? ' · administración' : '');
  return `<header class="top"><div class="wrap">
      <div class="brand"><img src="assets/logo-wakanda.png" alt=""><span>Wakanda Travel</span></div>
      <nav class="tabs" aria-label="Secciones">${tabs.map(([k, l]) => `<button type="button" data-view="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${l}${k === 'comunicados' && pendCom ? `<span class="badge" aria-label="${pendCom} sin confirmar">${pendCom}</span>` : ''}${k === 'proyectos' && S.pj.vencidas ? `<span class="badge roja" aria-label="${S.pj.vencidas} vencidas">${S.pj.vencidas}</span>` : k === 'proyectos' && ((esGerencia() ? 0 : S.pj.nuevas) + comentariosNuevos()) ? `<span class="badge" aria-label="avisos nuevos">${(esGerencia() ? 0 : S.pj.nuevas) + comentariosNuevos()}</span>` : ''}${k === 'solicitudes' && pendSol ? `<span class="badge" aria-label="${pendSol} por revisar">${pendSol}</span>` : ''}</button>`).join('')}</nav>
      <div class="menu"><button type="button" data-accion="menu" aria-expanded="${S.menu}" aria-label="Menú de ${esc(p.nombre)}"><span class="avatar">${initials(p.nombre)}</span></button>
        ${S.menu ? `<div class="menu-pop"><div class="who"><b>${esc(p.nombre)}</b>${esc(rol)} · ${esc(sede(p.sede_id).nombre)}</div>
          <button type="button" data-view="guia">Guía de uso</button>${esGerencia() ? '<button type="button" data-view="oficina">Seguridad de la marcación</button>' : ''}<button type="button" data-view="clave">Cambiar contraseña</button><button type="button" data-accion="salir">Cerrar sesión</button></div>` : ''}</div>
    </div></header>
    <main class="wrap">${(vistas[S.view] || inicioView)()}</main>
    <footer class="foot-site"><div class="wrap"><span><b>Wakanda Travel</b> — Diseñadores de viajes, diseñadores de sueños</span><span>Intranet · RNT 101438</span></div></footer>
    ${lightboxView()}`;
}

/* ── Guía de uso (cada persona ve las partes que le aplican) ── */
function guiaView() {
  const partes = [
    { id: 'g-entrar', t: 'Entrar la primera vez', html: `
      <ol><li>Abre la intranet y entra con tu correo corporativo y la contraseña temporal que te entregó la gerencia.</li>
      <li>La intranet te pedirá crear tu propia contraseña (mínimo 8 caracteres). Nadie más la conoce.</li>
      <li>Lee y acepta el tratamiento de datos. Solo se pide una vez.</li></ol>
      <p>Tu cuenta es personal: no la compartas. Para cambiar la contraseña, toca tu inicial arriba a la derecha y elige <b>Cambiar contraseña</b>.</p>` },
    { id: 'g-marcar', t: 'Marcar la jornada', html: `
      <p>En <b>Inicio</b> está el pase de jornada con cuatro marcas: <b>Entrada</b>, <b>Salida a almuerzo</b>, <b>Regreso de almuerzo</b> y <b>Salida</b>.</p>
      <ul><li>La hora la pone el sistema, no tu computador.</li>
      <li>Las marcas van en orden: el botón muestra siempre la siguiente.</li>
      <li>No se puede marcar dos veces lo mismo en el día.</li>
      <li>Tu turno sale de la malla. Si llegas más de <b>${tol().entrada} minutos</b> después de tu hora de entrada, cuenta como llegada tarde. El almuerzo cuenta como extendido si pasa <b>${tol().almuerzo} minutos</b> del tiempo permitido.</li>
      <li>Si tu turno de hoy no está en la malla, igual puedes marcar. Avísale a tu líder.</li>
      <li>Si tienes vacaciones, permiso o incapacidad aprobados, verás <b>Hoy no tienes que marcar</b> y el día queda justificado.</li></ul>
      <p><b>¿Se te olvidó marcar o marcaste mal?</b> Escríbele a tu líder el mismo día con la hora real.</p>` },
    { id: 'g-equipo', t: 'Malla, comunicados y herramientas', html: `
      <p><b>Malla.</b> En <b>Malla</b> ves los turnos de tu sede semana a semana. Solo las líderes y los supervisores la cambian, y cualquier cambio se refleja de inmediato.</p>
      <p><b>Comunicados.</b> El número rojo en <b>Comunicados</b> indica cuántos tienes sin confirmar. Léelos y toca <b>Confirmar lectura</b>: la gerencia ve quién ya los leyó. Las imágenes se abren en grande al tocarlas y el buscador encuentra comunicados por palabra.</p>
      <p><b>Herramientas.</b> Desde <b>Inicio</b> abres OMNIAXIS, Wakanda Documentos y KAM 360.</p>` },
    { id: 'g-sol', t: 'Vacaciones, permisos e incapacidades', si: moduloSol() || esGerencia(), html: `
      <p>En <b>Solicitudes</b> pides vacaciones o permisos y reportas incapacidades:</p>
      <ol><li>Elige el tipo y las fechas.</li><li>Escribe el motivo.</li><li>Si tienes soporte, adjunta una foto o un PDF (es opcional).</li></ol>
      <p>Verás si está <b>Pendiente</b>, <b>Aprobada</b> o <b>Rechazada</b>, con el comentario de quien la revisó. Mientras esté pendiente puedes cancelarla.</p>` },
    { id: 'g-lider', t: 'Para las líderes de sede', si: esLider(), html: `
      <p><b>Turnos.</b> Al final de la pestaña <b>Malla</b> están los turnos de tu sede. Ajusta los de ejemplo a los horarios reales (entrada, almuerzo y salida) o crea los que falten.</p>
      <p><b>Malla semanal.</b> Elige la semana y asigna a cada persona su turno por día. Si la semana se repite, usa <b>Copiar la semana anterior</b> y cambia solo lo distinto. Cada cambio queda registrado y los informes se recalculan solos.</p>
      <p><b>Asistencia.</b> Muestra el día: quién marcó, quién llegó tarde, quién falta y quién tiene una ausencia aprobada.</p>
      <p><b>Informes.</b> Elige el mes: puntualidad, quién llegó más tarde, detalle por persona y comunicados sin confirmar. Solo cuentan los días ya cerrados. Con <b>Exportar a Excel</b> descargas los datos.</p>
      <p><b>Comunicados.</b> Puedes publicar comunicados, con imágenes, y pedir confirmación de lectura.</p>` },
    { id: 'g-gerencia', t: 'Para la gerencia y administración', si: esGerencia(), html: `
      ${P().es_admin ? `<p><b>Cuentas</b> (pestaña <b>Equipo</b>).</p>
      <ul><li><b>Crear:</b> nombre, correo corporativo, sede, área y rol. La contraseña temporal se muestra <b>una sola vez</b>: cópiala y entrégala en privado. La persona la cambia al primer ingreso.</li>
      <li><b>Nueva contraseña:</b> para quien la olvidó.</li>
      <li><b>Desactivar:</b> cuando alguien sale de la empresa. Su historial se conserva y se puede reactivar.</li>
      <li><b>Eliminar definitivamente:</b> solo para cuentas sin historial, por ejemplo una creada por error o con el correo equivocado. Si la persona ya marcó, hizo solicitudes o publicó comunicados, la intranet no deja borrarla: desactívala.</li>
      <li><b>Rol Supervisor:</b> tiene los mismos permisos que la gerencia (ve y maneja todo) y, además, crea y administra las cuentas de colaboradores. Las cuentas de gerencia y administración solo las cambia la administración.</li></ul>` : ''}
      <p><b>Solicitudes.</b> En <b>Solicitudes</b> activas o apagas el módulo para todo el equipo y asignas los <b>revisores</b>: quién puede ver, aprobar y rechazar, por sede y por tipo (por ejemplo, contabilidad para incapacidades). Las directoras solo revisan si las asignas. Nadie aprueba sus propias solicitudes.</p>
      <p><b>Seguridad de la marcación.</b> En el menú de tu nombre, <b>Seguridad de la marcación</b>: registra la IP de la oficina (control 1, evita marcar desde la casa o con datos del celular) y autoriza cada computador de la oficina (control 2, evita marcar con el celular aunque esté en el Wi-Fi). Activa los controles cuando todo esté registrado. Si cambia la IP de la oficina, allí mismo verás el aviso y podrás registrar la nueva con un clic.</p>
      <p><b>Almuerzo y permisos en los cálculos.</b> El almuerzo se mide desde la hora real en que la persona marca la salida a almorzar, aunque salga antes o después de lo que dice su horario: debe volver dentro del tiempo de almuerzo de su turno (más la tolerancia). Los permisos por horas aprobados corren la hora esperada: si el permiso cubre el inicio del turno, se espera la entrada al terminar el permiso; si cubre el final, la salida al empezar; si cubre toda la jornada, el día cuenta como permiso.</p>
      <p><b>Personas que no marcan jornada.</b> En <b>Equipo</b>, apaga <b>Marca jornada</b> a quien trabaja fuera de la oficina (por ejemplo, comerciales de calle). Sigue usando la intranet, pero no ve el pase de jornada ni aparece en la malla de horarios, asistencia, informes, el Excel ni los indicadores.</p>
      <p><b>Asistencia a Excel.</b> En <b>Asistencia</b>, el botón <b>Exportar a Excel</b> pide un rango de fechas (o <b>Este mes</b> / <b>Mes pasado</b>) y descarga una fila por persona y por día con turno, horas, estado y novedades. Incluye a todos los colaboradores, también a quien no tiene horario fijo (sale como "Sin turno"), y verifica que no falte ninguno. Las personas con rol gerente solo aparecen si tienen horario asignado.</p>
      <p><b>Informes.</b> Ves ambas sedes o una sola, con los indicadores del mes, la gráfica por día, el ranking de llegadas tarde y la confirmación de comunicados.</p>` },
    { id: 'g-proyectos', t: 'Proyectos (tablero de gerencia)', si: esGerencia(), html: `
      <p>La pestaña <b>Proyectos</b> solo la ve la gerencia. Sirve para planear y seguir los proyectos de la agencia, al estilo de un tablero de tarjetas.</p>
      <ol><li><b>Nuevo proyecto:</b> nombre, descripción, responsable, fechas y un color para reconocerlo.</li>
      <li>Dentro del proyecto hay cuatro columnas: <b>Por hacer, En curso, En revisión y Hecho</b>. Con <b>Agregar tarjeta</b> creas cada actividad.</li>
      <li><b>Arrastra</b> las tarjetas de una columna a otra a medida que avanzan. Al pasar a <b>Hecho</b> quedan en 100 %.</li>
      <li>Haz clic en una tarjeta para abrirla: responsable, prioridad, fecha límite, <b>porcentaje de avance</b>, descripción, <b>lista de pasos</b> y <b>seguimiento</b> (avances, acuerdos o novedades con fecha y autor).</li></ol>
      <p><b>Responsables:</b> puedes asignar a cualquier persona de la intranet o elegir <b>Externo</b> y escribir el nombre (un proveedor, una agencia, un consultor). Quien recibe una tarjeta y tiene cuenta en la intranet ve la pestaña <b>Mis tareas</b> con solo sus tarjetas: puede moverlas de columna, actualizar el avance, marcar y agregar pasos y registrar seguimiento, pero no cambiar el título, las fechas ni el responsable, ni ver el resto del proyecto.</p>
      <p><b>Comentarios:</b> lo que escribes en el seguimiento de una tarjeta le aparece a su responsable como <b>comentario nuevo</b> en Inicio y en la tarjeta. Igual a ti: cuando el responsable comenta en una tarjeta que tú creaste, lo ves como nuevo.</p>
      <p><b>Avisos:</b> quien recibe una tarjeta ve en Inicio el aviso de tarea nueva (con la etiqueta <b>Nueva</b> en la tarjeta hasta que la abre). Las tarjetas vencidas generan una alerta en rojo en Inicio y en la pestaña, tanto para la gerencia como para su responsable. Los responsables externos no tienen cuenta, así que no ven avisos.</p>
      <p>El avance del proyecto es el promedio del avance de sus tarjetas. Las tarjetas con la fecha límite vencida se marcan en rojo. Los proyectos terminados se pueden <b>archivar</b> desde <b>Editar proyecto</b>.</p>` },
    { id: 'g-cuentas', t: 'Para supervisores: cuentas y malla', si: P().rol === 'supervisor' && !P().es_admin, html: `
      <p>Como supervisor tienes <b>los mismos permisos que la gerencia</b>: asistencia e informes de todas las sedes, solicitudes, comunicados, malla, turnos y proyectos (mira también la sección <b>Para la gerencia y administración</b>).</p>
      <p>Además manejas las cuentas de los colaboradores desde la pestaña <b>Equipo</b>.</p>
      <ul><li><b>Crear:</b> nombre, correo corporativo, sede y área. La contraseña temporal se muestra <b>una sola vez</b>: cópiala y entrégala en privado. La persona la cambia al primer ingreso.</li>
      <li><b>Nueva contraseña:</b> para quien la olvidó.</li>
      <li><b>Desactivar:</b> cuando alguien sale de la empresa. Su historial se conserva y se puede reactivar.</li>
      <li><b>Eliminar definitivamente:</b> solo para cuentas sin historial, por ejemplo una creada por error o con el correo equivocado. Si la persona ya marcó, hizo solicitudes o publicó comunicados, la intranet no deja borrarla: desactívala.</li>
      <li>También puedes cambiar la sede y el área de los colaboradores.</li></ul>
      <p><b>Malla de horarios.</b> En <b>Malla</b> puedes asignar el turno de cada persona, en todas las sedes, y usar <b>Copiar la semana anterior</b>. Debajo de la malla, en <b>Turnos</b>, también puedes ajustar el nombre y los horarios de cada turno de cualquier sede.</p>
      <p>Las cuentas de directoras, gerentes, administración y la tuya propia solo las cambia la administración.</p>` },
    { id: 'g-mistareas', t: 'Mis tareas (proyectos)', si: !esGerencia() && S.pj.tengo, html: `
      <p>Si la gerencia te asigna una actividad de un proyecto, aparece la pestaña <b>Mis tareas</b> con tus tarjetas.</p>
      <ul><li><b>Arrastra</b> cada tarjeta a la columna que corresponda: Por hacer, En curso, En revisión o Hecho.</li>
      <li>Ábrela para <b>actualizar el porcentaje de avance</b>, marcar o agregar <b>pasos</b> y escribir el <b>seguimiento</b> (qué hiciste, qué falta, novedades).</li>
      <li>El título, las fechas y la prioridad los define la gerencia.</li>
      <li>Cuando alguien comenta en tu tarjeta, en <b>Inicio</b> verás <b>"Tienes un comentario nuevo"</b> y la tarjeta tendrá una marca azul hasta que la abras. Responde en el seguimiento y actualiza el avance.</li>
      <li>Cuando te asignan una tarea, en <b>Inicio</b> verás el aviso <b>"Tienes una tarea nueva asignada"</b> y la tarjeta tendrá la etiqueta <b>Nueva</b> hasta que la abras. Si una tarea se vence sin estar en Hecho, el aviso aparece en <b>rojo</b>.</li></ul>` },
    { id: 'g-faq', t: 'Preguntas frecuentes', html: `
      <p><b>Olvidé mi contraseña.</b> Pídele a la gerencia que la restablezca; recibirás una temporal.</p>
      <p><b>¿Puedo marcar desde el celular?</b> ${controlActivo('validar_equipo') ? 'No. Solo se puede marcar desde los computadores autorizados de la oficina.' : controlActivo('validar_ip') ? 'No con datos móviles: solo conectado a la red de la oficina.' : 'Pronto solo se podrá marcar desde la oficina y tu computador asignado. Acostúmbrate a marcar desde tu puesto.'}</p>
      <p><b>Mi turno no es el que aparece.</b> Habla con tu directora para que corrija la malla.</p>
      ${moduloSol() || esGerencia() ? '' : '<p><b>No veo Solicitudes.</b> El módulo está apagado; la gerencia decide cuándo activarlo.</p>'}
      <p><b>¿A quién acudo?</b> Turnos, malla y marcas: tu directora de operaciones. Cuentas y contraseñas: la gerencia. Solicitudes: quien las revisa o la gerencia.</p>` }
  ].filter(x => x.si !== false);
  return `<div class="hello"><div><div class="eyebrow">Ayuda</div><h1>Guía de <em>uso</em></h1>
      <p>Todo lo que necesitas para usar la intranet. Solo ves las partes que aplican a tu rol.</p></div></div>
    <div class="guia"><nav class="card guia-indice" aria-label="Contenido">${partes.map(x => `<button type="button" data-guia="${x.id}">${esc(x.t)}</button>`).join('')}</nav>
      <div class="guia-texto">${partes.map(x => `<section class="card" id="${x.id}"><h2>${esc(x.t)}</h2>${x.html}</section>`).join('')}</div></div>`;
}

/* ── Inicio: pase de jornada ── */
async function cargarInicio() {
  const tz = miTz(), hoy = fechaEn(tz), lunes = lunesDe(hoy);
  const [efectiva, marcas] = await Promise.all([
    mallaEfectiva(lunes, sumarDias(lunes, 6)),
    q(sb.from('marcas').select('tipo,hora').eq('persona_id', P().id).eq('fecha', hoy))
  ]);
  const semana = efectiva.filter(r => r.persona_id === P().id);
  S.hoy = { fecha: hoy, malla: semana.find(r => r.fecha === hoy) || null, marcas, semana, lunes };
  S.conexion = null;
  if (controlActivo('validar_ip') || controlActivo('validar_equipo')) { try { S.conexion = await q(sb.rpc('mi_conexion', { p_llave: llaveEquipo() })); } catch (_) {} }
  await Promise.all([cargarComunicados(), cargarSolicitudes()]);
}
function evaluar(paso, realMin, t, marcas) {
  if (!t || !t.entrada) return null;
  const T = tol();
  if (paso === 'entrada') { const d = realMin - toMin(t.entrada); return d > T.entrada ? ['warn', `Tarde ${d} min`] : ['ok', 'A tiempo']; }
  if (paso === 'salida_almuerzo') return ['mute', 'Registrado'];
  if (paso === 'regreso_almuerzo') {
    const sal = marcas.salida_almuerzo; if (sal == null) return null;
    // Se mide desde la hora real en que salió, aunque haya salido antes o después de lo que dice el horario.
    const dur = realMin - sal, perm = toMin(t.regreso_almuerzo) - toMin(t.salida_almuerzo);
    return dur > perm + T.almuerzo ? ['warn', `Almuerzo ${dur} min (+${dur - perm})`] : ['ok', `Almuerzo ${dur} min`];
  }
  const d = realMin - toMin(t.salida);
  if (d < 0) return ['warn', `Salió ${-d} min antes`];
  if (d > 30) return ['info', `${d} min extra`];
  return ['ok', 'A tiempo'];
}
// Permiso por horas aprobado de una persona en una fecha → { d, h } en minutos (los de día completo van aparte).
function permisoHoras(lista, pid, fecha) {
  const p = (lista || []).find(x => x.persona_id === pid && x.hora_desde && x.hora_hasta && (x.estado == null || x.estado === 'aprobada') && x.desde <= fecha && fecha <= x.hasta);
  if (!p) return null; let d = toMin(p.hora_desde), h = toMin(p.hora_hasta); if (h < d) [d, h] = [h, d]; return { d, h };
}
const minTxt = v => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
const permisoTxt = pm => `Permiso ${minTxt(pm.d)}–${minTxt(pm.h)}`;
// Turno del día ajustado al permiso: si cubre el inicio, la entrada se espera al terminar el permiso;
// si cubre el final, la salida se espera al empezar; si cubre toda la jornada, el día es de permiso (total).
function turnoConPermiso(t, pm) {
  if (!t || !t.entrada || !pm) return { t, pm: null, total: false };
  const E = toMin(t.entrada), Sx = toMin(t.salida);
  if (pm.d <= E + 15 && pm.h >= Sx - 15) return { t, pm, total: true };
  const x = { ...t };
  if (pm.d <= E + 15 && pm.h > E) x.entrada = minTxt(pm.h) + ':00';
  if (pm.h >= Sx - 15 && pm.d < Sx) x.salida = minTxt(pm.d) + ':00';
  return { t: x, pm, total: false };
}
// Hora a la que debe volver del almuerzo: la salida real a almorzar + el tiempo de almuerzo del turno.
const regresoEsperado = (t, m) => t && t.salida_almuerzo && t.regreso_almuerzo && m.salida_almuerzo != null ? m.salida_almuerzo + toMin(t.regreso_almuerzo) - toMin(t.salida_almuerzo) : null;
function inicioView() {
  const p = P(), tz = miTz(), h = Number(horaEn(tz).slice(0, 2));
  const saludo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return `<div class="hello"><div><div class="eyebrow">Intranet · ${esc(fechaLarga(S.hoy.fecha))}</div>
      <h1>${saludo}, <em>${esc(p.nombre.split(' ')[0])}</em></h1>
      <p>${esc(area(p.area_id).nombre)} · Sede ${esc(sede(p.sede_id).nombre)}. Marca tu jornada y abre tus herramientas desde aquí.</p></div><button class="btn ghost sm" type="button" data-view="guia">¿Dudas? Guía de uso</button></div>
    ${alertaVencidas()}${alertaNuevas()}${alertaComentarios()}${avisoLectura()}
    <div class="grid-home"><div class="col">${paseView()}
      <section><div class="sec-h"><h2>Herramientas</h2><span class="hint">Se abren en una pestaña nueva</span></div>${herramientasView()}</section></div>
      <div class="col">${comunicadosMini()}${moduloSol() ? misSolicitudesMini() : ''}${P().marca_jornada === false ? '' : semanaView()}</div></div>`;
}
function paseView() {
  const p = P(), tz = miTz();
  if (p.marca_jornada === false) return `<section class="card pass" aria-label="Pase de jornada"><div class="pass-body"><div class="away"><span class="sq">${ico('compass')}</span><div>
      <span class="chip info">Sin marcación</span><h2 style="font-size:24px;margin-top:8px">No tienes que <em>marcar jornada</em></h2>
      <p style="margin:6px 0 0;color:var(--ink-2)">Por tu trabajo fuera de la oficina, tu asistencia no se registra en la intranet. Usa las herramientas, comunicados y solicitudes como siempre.</p></div></div></div></section>`;
  const { t, pm, total } = turnoConPermiso(S.hoy.malla ? turno(S.hoy.malla.turno_id) : null, permisoHoras((S.sol.lista || []).filter(x => x.persona_id === p.id), p.id, S.hoy.fecha));
  const m = Object.fromEntries(S.hoy.marcas.map(x => [x.tipo, toMin(horaEn(tz, new Date(x.hora)))]));
  const [hh, mm] = horaEn(tz).split(':');
  const stub = `<div class="stub"><div class="eyebrow">Pase de jornada</div><div class="who">${esc(p.nombre)}</div>
      <dl><dt>Turno</dt><dd>${t ? esc(t.nombre) : 'Sin asignar'}</dd>${t && t.entrada ? `<dt>Horario</dt><dd class="num">${hhmm(t.entrada)}–${hhmm(t.salida)}</dd>` : ''}
        <dt>Sede</dt><dd>${esc(sede(p.sede_id).nombre)}</dd><dt>Fecha</dt><dd class="num">${esc(fechaCorta(S.hoy.fecha))}</dd></dl>
      <div class="clock num" id="clock">${hh}:${mm}<small>:${segEn(tz)}</small></div></div>`;
  const aus = ausenciaHoy();
  if (aus) {
    const T = TIPOS[aus.tipo];
    return `<section class="card pass" aria-label="Pase de jornada">${stub}<div class="pass-body"><div class="away"><span class="sq">${ico(T.i)}</span><div>
      <span class="chip info">${T.estado}</span><h2 style="font-size:24px;margin-top:8px">Hoy no tienes que <em>marcar</em></h2>
      <p style="margin:6px 0 0;color:var(--ink-2)">${T.nombre} del ${esc(fechaCorta(aus.desde))} al ${esc(fechaCorta(aus.hasta))}${aus.revisado_por ? `, aprobada por ${esc((persona(aus.revisado_por) || {}).nombre || 'la gerencia')}` : ''}.</p></div></div></div></section>`;
  }
  if (t && !t.entrada) {
    return `<section class="card pass" aria-label="Pase de jornada">${stub}<div class="pass-body"><div><span class="chip mute">${esc(t.nombre)}</span></div>
      <h2 style="font-size:24px">Hoy no tienes jornada <em>programada</em></h2>
      <p style="margin:0;color:var(--ink-2)">Así está en la malla de horarios. Si es un error, avísale a tu líder para que la corrija.</p></div></section>`;
  }
  const pasos = t && !t.salida_almuerzo ? PASOS.filter(x => x.k === 'entrada' || x.k === 'salida') : PASOS;
  const sig = pasos.find(x => m[x.k] == null);
  const legs = pasos.map(x => {
    const real = m[x.k], ev = real != null ? evaluar(x.k, real, t, m) : null;
    const reg = x.k === 'regreso_almuerzo' && real == null ? regresoEsperado(t, m) : null;
    const plan = reg != null ? `Debes volver ${minTxt(reg)}` : t && t[x.plan] ? `Programado ${hhmm(t[x.plan])}` : null;
    return `<div class="leg ${real != null ? 'done' : x === sig ? 'next' : ''}"><div class="dot">${ico(real != null ? 'check' : x.ico)}</div>
      <div class="code">${x.code}</div><div class="lbl">${x.lbl}</div>
      <div class="real num">${real != null ? `${String(Math.floor(real / 60)).padStart(2, '0')}:${String(real % 60).padStart(2, '0')}` : '—'}</div>
      ${plan ? `<div class="plan num">${plan}</div>` : ''}${ev ? `<span class="chip ${ev[0]}">${ev[1]}</span>` : ''}</div>`;
  }).join('');
  const accion = sig ? `<button class="mark-btn" type="button" data-marcar="${sig.k}">${ico(sig.ico)} ${sig.btn}</button>`
    : `<span class="chip ok" style="font-size:14px;padding:6px 14px">${ico('check')} Jornada completa</span>`;
  const avisoPermiso = pm ? `<div class="notice" style="margin:0">${ico('clock')}<div><b>Tienes un permiso aprobado hoy de ${minTxt(pm.d)} a ${minTxt(pm.h)}.</b> ${total ? 'Cubre toda tu jornada: hoy no tienes que marcar.' : `Tu horario de hoy queda de ${hhmm(t.entrada)} a ${hhmm(t.salida)}.`}</div></div>` : '';
  const sinMalla = !t ? `<div class="notice" style="margin:0">${ico('alert')}<div>Tu turno de hoy todavía no está en la malla. Puedes marcar igual; tu líder lo verá en la asistencia.</div></div>` : '';
  const ipOn = controlActivo('validar_ip') || controlActivo('validar_equipo'), bloq = motivoLocal();
  return `<section class="card pass" aria-label="Pase de jornada">${stub}<div class="pass-body">${avisoPermiso}${sinMalla}
      <div class="legs">${legs}</div>
      ${bloq && sig ? `<div class="notice" style="margin:0;border-color:#f2b8b5;background:#fdecea">${ico('alert')}<div><b>Desde este dispositivo no se puede marcar.</b> ${esc(bloq)}</div></div>` : ''}
      <div class="action">${accion}<div class="where">${ico('shield')} ${ipOn ? `Solo desde ${controlActivo('validar_equipo') ? 'computadores autorizados de ' : ''}la oficina ${esc(sede(p.sede_id).nombre)}` : 'La hora la pone el servidor'}</div></div></div></section>`;
}
function herramientasView() {
  if (!S.herramientas.length) return '<div class="card vacio">Todavía no hay herramientas publicadas.</div>';
  return `<div class="tools">${S.herramientas.map(h => `<a class="tool" href="${esc(h.url)}" target="_blank" rel="noopener">
      <span class="sq">${ico(h.icono)}</span><h3>${esc(h.nombre)}</h3><p>${esc(h.descripcion || '')}</p>
      <span class="foot"><span>${esc(h.pie || 'Abrir')}</span>${ico('chev')}</span></a>`).join('')}</div>`;
}
function semanaView() {
  const dias = DIAS.map((d, i) => { const f = sumarDias(S.hoy.lunes, i), r = S.hoy.semana.find(x => x.fecha === f), t = r ? turno(r.turno_id) : null;
    return `<div class="day ${f === S.hoy.fecha ? 'today' : ''}"><b>${d}</b><span class="chip ${claseTurno(t)}">${t ? esc(t.nombre) : 'Sin turno'}</span>
      <span class="num hint" style="font-size:12px">${t && t.entrada ? `${hhmm(t.entrada)}–${hhmm(t.salida)}` : '—'}</span></div>`; }).join('');
  return `<section><div class="sec-h"><h2>Tu semana</h2><button type="button" class="link" data-view="malla">Ver malla</button></div><div class="card week">${dias}</div></section>`;
}

/* ── Malla de horarios ── */
async function cargarMalla() {
  if (!S.malla.lunes) S.malla.lunes = lunesDe(fechaEn(miTz()));
  if (S.malla.sede == null) S.malla.sede = esGerencia() || P().rol === 'supervisor' ? 0 : P().sede_id;
  [S.malla.filas, S.malla.base] = await Promise.all([
    mallaEfectiva(S.malla.lunes, sumarDias(S.malla.lunes, 5)),
    q(sb.from('horario_base').select('persona_id,dia,turno_id'))
  ]);
  if ((esLider() || P().rol === 'supervisor') && !S.turnoSede) S.turnoSede = esGerencia() || P().rol === 'supervisor' ? S.sedes[0]?.id : P().sede_id;
}
// Color de cada franja: el mismo turno siempre con el mismo color, ordenado por hora de entrada.
const colorTurno = t => {
  if (!t) return 't-none';
  if (!t.entrada) return t.codigo === 'V' ? 't-V' : 't-D';
  const orden = S.turnos.filter(y => y.sede_id === t.sede_id && y.entrada).sort((a, b) => a.entrada.localeCompare(b.entrada) || a.salida.localeCompare(b.salida) || a.id - b.id);
  return `f${orden.findIndex(y => y.id === t.id) % 10}`;
};
const chipTxt = t => !t ? '—' : t.entrada ? `${hm(t.entrada)}–${hm(t.salida)}` : t.nombre;
// Una celda de la malla o del horario fijo: chip de color; al tocarla (si puede editar) se vuelve un selector.
function celdaTurno({ clave, t, edita, opciones, vacio, cambio, extra = '' }) {
  const titulo = t ? turnoEtq(t) : vacio;
  if (edita && S.malla.edit === clave) {
    return `<select class="shift ${colorTurno(t)}" data-celda="${clave}" autofocus aria-label="Elegir turno">
      <option value="">${vacio}</option>${opciones.map(o => `<option value="${o.id}" ${t && t.id === o.id ? 'selected' : ''}>${esc(turnoEtq(o))}</option>`).join('')}</select>`;
  }
  const chip = `<span class="chipt ${colorTurno(t)} ${cambio ? 'cambio' : ''}" title="${esc(titulo)}${cambio ? ' · cambio puntual' : ''}">${esc(chipTxt(t))}</span>`;
  return edita ? `<button type="button" class="celda" data-editar="${clave}" aria-label="${esc(titulo)}. Cambiar">${chip}${extra}</button>` : chip;
}
// Personas agrupadas por área, en orden alfabético.
function porArea(gente, fila, cols) {
  return S.areas.map(a => [a, gente.filter(x => x.area_id === a.id)]).concat([[{ nombre: 'Sin área' }, gente.filter(x => !x.area_id)]])
    .filter(([, g]) => g.length).map(([a, g]) => `<tr class="grupo"><th colspan="${cols}">${esc(a.nombre)}</th></tr>${g.map(fila).join('')}`).join('');
}
function leyendaTurnos(ids) {
  const ts = [...new Set(ids)].map(turno).filter(t => t && t.entrada).sort((a, b) => a.entrada.localeCompare(b.entrada) || a.salida.localeCompare(b.salida));
  if (!ts.length) return '';
  const vistos = new Set(), unicos = ts.filter(t => { const k = turnoEtq(t); if (vistos.has(k)) return false; vistos.add(k); return true; });
  return `<div class="leyenda">${unicos.map(t => `<span><i class="chipt ${colorTurno(t)}">${esc(chipTxt(t))}</i> ${esc(t.nombre)} · ${t.salida_almuerzo ? `almuerzo ${hm(t.salida_almuerzo)}–${hm(t.regreso_almuerzo)}` : 'sin almuerzo'}</span>`).join('')}</div>`;
}
const personaTd = x => `<td><div class="person"><div class="avatar soft">${initials(x.nombre)}</div><div><b>${esc(x.nombre)}</b>${S.malla.sede === 0 && S.sedes.length > 1 ? `<small>${esc(sede(x.sede_id).nombre)}</small>` : ''}</div></div></td>`;

function mallaView() {
  const puede = esLider() || P().rol === 'supervisor';
  const vista = puede ? (S.malla.vista || 'semana') : 'semana';
  const ayuda = vista === 'fijo' ? 'El horario de cada persona, día por día. Se llena una vez y la malla de todas las semanas sale de aquí.'
    : vista === 'turnos' ? 'Las franjas de horario. Si cambias las horas de un turno, cambian para todas las personas que lo tienen.'
    : puede ? 'Sale sola del horario fijo de cada persona. Toca una celda para hacer un cambio solo ese día.'
    : 'La malla es pública: todo el equipo la ve. Solo las líderes, la gerencia y los supervisores pueden cambiarla.';
  const tabs = puede ? `<div class="seg" role="group" aria-label="Vista de la malla">${[['semana', 'Semana'], ['fijo', 'Horario fijo'], ['turnos', 'Turnos']].map(([k, l]) =>
    `<button type="button" data-mvista="${k}" aria-pressed="${vista === k}">${l}</button>`).join('')}</div>` : '';
  const sedeSel = S.sedes.length > 1 && vista !== 'turnos' ? `<select id="mSede" aria-label="Sede"><option value="0" ${S.malla.sede === 0 ? 'selected' : ''}>Todas las sedes</option>${S.sedes.map(x => `<option value="${x.id}" ${S.malla.sede === x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>` : '';
  const cuerpo = vista === 'fijo' ? horarioFijoView() : vista === 'turnos' ? turnosView() : semanaMallaView();
  return `<div class="hello"><div><div class="eyebrow">Intranet · malla de horarios</div><h1>Malla de <em>horarios</em></h1><p>${ayuda}</p></div></div>
    <div class="toolbar">${tabs}<span style="flex:1"></span>${sedeSel}</div>${cuerpo}`;
}
// Lista para sumar a la malla a cualquier persona activa que hoy no está: sin horario, o con "Marca jornada" apagado.
function agregarAMallaView(enMalla) {
  if (!(editaMalla(P().sede_id) || P().rol === 'supervisor')) return '';
  const fuera = S.personas.filter(x => x.activo && editaMalla(x.sede_id) && (S.malla.sede === 0 || x.sede_id === S.malla.sede) && !enMalla.includes(x))
    .sort((a, b) => (a.marca_jornada === false) - (b.marca_jornada === false) || (a.rol === 'gerente') - (b.rol === 'gerente') || a.nombre.localeCompare(b.nombre));
  if (!fuera.length) return '';
  const etq = x => x.marca_jornada === false ? ' — no marca jornada' : x.rol === 'gerente' ? ' — gerencia' : ' — sin horario';
  return `<div class="toolbar agregar-malla" style="margin:0 0 12px"><label for="mAgregar" class="hint" style="font-weight:600;color:var(--navy)">${ico('plus')} Agregar a la malla:</label>
    <select id="mAgregar"><option value="">Elige una persona (${fuera.length} fuera de la malla)…</option>${fuera.map(x => `<option value="${x.id}">${esc(x.nombre)}${etq(x)}</option>`).join('')}</select></div>`;
}
function semanaMallaView() {
  const lunes = S.malla.lunes, hoy = fechaEn(miTz());
  // Solo quien tiene horario esa semana (horario fijo o cambios puntuales); así la malla no se llena de filas vacías.
  const base = S.personas.filter(x => x.activo && x.marca_jornada !== false && (S.malla.sede === 0 || x.sede_id === S.malla.sede));
  const gente = base.filter(x => S.malla.filas.some(y => y.persona_id === x.id) || (S.malla.agregados || []).includes(x.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const sinHorario = base.filter(x => !gente.includes(x) && x.rol !== 'gerente').sort((a, b) => a.nombre.localeCompare(b.nombre));
  const usados = [];
  const fila = x => `<tr>${personaTd(x)}${DIAS.map((_, i) => {
    const f = sumarDias(lunes, i), r = S.malla.filas.find(y => y.persona_id === x.id && y.fecha === f), t = r ? turno(r.turno_id) : null;
    if (t) usados.push(t.id);
    const tieneFijo = S.malla.base.some(b => b.persona_id === x.id);
    return `<td class="${f === hoy ? 'today' : ''}">${celdaTurno({ clave: `m|${x.id}|${f}`, t, edita: editaMalla(x.sede_id), cambio: r && r.cambio,
      opciones: S.turnos.filter(y => y.sede_id === x.sede_id && y.activo), vacio: tieneFijo ? (r && r.cambio ? '↺ Volver al horario fijo' : '—') : '—' })}</td>`;
  }).join('')}</tr>`;
  const filas = porArea(gente, fila, 7);
  return `${agregarAMallaView(gente)}<div class="weeknav" style="margin-bottom:14px"><button class="btn ghost sm" type="button" data-semana="-7">‹ Anterior</button><b>${esc(fechaCorta(lunes))} – ${esc(fechaCorta(sumarDias(lunes, 5)))}</b><button class="btn ghost sm" type="button" data-semana="7">Siguiente ›</button>
      ${lunes !== lunesDe(hoy) ? '<button class="btn ghost sm" type="button" data-semana="0">Esta semana</button>' : ''}</div>
    <div class="card tablewrap"><table class="malla"><thead><tr><th>Persona</th>${DIAS.map((d, i) => { const f = sumarDias(lunes, i); return `<th class="${f === hoy ? 'today' : ''}">${d} ${Number(f.slice(8))}</th>`; }).join('')}</tr></thead>
      <tbody>${filas || '<tr><td colspan="7" class="vacio">No hay personas en esta sede todavía.</td></tr>'}</tbody></table></div>
    ${leyendaTurnos(usados)}
    ${sinHorario.length ? `<p class="hint" style="margin:6px 0 0">Sin horario asignado (no aparecen en la malla): ${sinHorario.map(x => esc(x.nombre)).join(', ')}.${editaMalla(P().sede_id) || P().rol === 'supervisor' ? ' Súmalos con <b>Agregar a la malla</b>, arriba.' : ''}</p>` : ''}
    ${editaMalla(P().sede_id) || P().rol === 'supervisor' ? '<p class="hint" style="margin:6px 0 0">Las celdas con borde verde son cambios puntuales de ese día. Para quitarlos, tócalas y elige "Volver al horario fijo".</p>' : ''}`;
}
function horarioFijoView() {
  const todos = S.personas.filter(x => x.activo && x.marca_jornada !== false && editaMalla(x.sede_id) && (S.malla.sede === 0 || x.sede_id === S.malla.sede));
  // Solo quien tiene horario fijo, más las personas que se acaban de agregar para asignarles uno.
  const agregados = S.malla.agregados || [];
  const gente = todos.filter(x => S.malla.base.some(b => b.persona_id === x.id) || agregados.includes(x.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const usados = [];
  const fila = x => `<tr>${personaTd(x)}${[1, 2, 3, 4, 5, 6].map(d => {
    const b = S.malla.base.find(y => y.persona_id === x.id && y.dia === d), t = b ? turno(b.turno_id) : null;
    if (t) usados.push(t.id);
    return `<td>${celdaTurno({ clave: `b|${x.id}|${d}`, t: t || (S.malla.base.some(y => y.persona_id === x.id) ? { nombre: 'Descanso', codigo: 'D' } : null), edita: true,
      opciones: S.turnos.filter(y => y.sede_id === x.sede_id && y.activo && y.entrada), vacio: 'Descanso' })}</td>`;
  }).join('')}</tr>`;
  const agregar = agregarAMallaView(gente);
  return `${agregar}<div class="card tablewrap"><table class="malla"><thead><tr><th>Persona</th>${DIAS.map(d => `<th>${d}</th>`).join('')}</tr></thead>
    <tbody>${porArea(gente, fila, 7) || '<tr><td colspan="7" class="vacio">No hay personas con horario fijo.</td></tr>'}</tbody></table></div>${leyendaTurnos(usados)}`;
}
function turnosView() {
  const sedesEd = S.sedes.filter(s => editaMalla(s.id));
  const sid = S.turnoSede, lista = S.turnos.filter(t => t.sede_id === sid && t.activo);
  const inp = (t, f, lbl) => t.entrada == null && f !== 'nombre' ? '<span class="hint">—</span>'
    : f === 'nombre' ? `<input type="text" class="tname" data-turno="${t.id}|nombre" value="${esc(t.nombre)}" aria-label="Nombre del turno ${esc(t.codigo)}">`
    : (f.includes('almuerzo') && t.salida_almuerzo == null) ? '<span class="hint">Sin almuerzo</span>'
    : `<input type="time" data-turno="${t.id}|${f}" value="${hhmm(t[f])}" aria-label="${lbl} del turno ${esc(t.nombre)}">`;
  return `<section style="margin-top:32px"><div class="sec-h"><h2>Turnos</h2>
      <span style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${sedesEd.length > 1 ? `<select id="tSede" aria-label="Sede de los turnos">${sedesEd.map(s => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</select>` : ''}
      <button class="btn sm teal" type="button" data-accion="agregarTurno">${ico('plus')} Agregar turno</button></span></div>
    <div class="notice">${ico('alert')}<div><b>Cada turno es una franja de horario.</b> Si cambias sus horas aquí, cambian para todas las personas que lo tienen en su horario fijo o en la malla de la sede ${esc(sede(sid).nombre)}. Para un horario nuevo, usa <b>Agregar turno</b>.</div></div>
    <div class="card tablewrap"><table class="turnos"><thead><tr><th>Código</th><th>Nombre</th><th>Entrada</th><th>Sale a almorzar</th><th>Regresa</th><th>Salida</th></tr></thead><tbody>
      ${lista.map(t => `<tr><td><span class="chip ${claseTurno(t)}">${esc(t.codigo)}</span></td><td>${inp(t, 'nombre')}</td>
        ${t.entrada == null ? '<td colspan="4" class="hint">Sin horario: no se marca asistencia</td>' : `<td>${inp(t, 'entrada', 'Entrada')}</td><td>${inp(t, 'salida_almuerzo', 'Salida a almuerzo')}</td><td>${inp(t, 'regreso_almuerzo', 'Regreso de almuerzo')}</td><td>${inp(t, 'salida', 'Salida')}</td>`}</tr>`).join('')}
    </tbody></table></div></section>`;
}

/* ── Asistencia de hoy (líderes) ── */
// Día que se consulta: S.asisDia (AAAA-MM-DD) o, si no hay, hoy en la zona horaria de cada sede.
const diaAsistencia = tz => S.asisDia || fechaEn(tz);
async function cargarAsistencia() {
  const fechas = [...new Set(S.sedes.map(s => diaAsistencia(s.zona_horaria)))];
  const [malla, marcas] = await Promise.all([
    mallaEfectiva(fechas.slice().sort()[0], fechas.slice().sort().pop()).then(rs => rs.filter(r => fechas.includes(r.fecha))),
    q(sb.from('marcas').select('persona_id,fecha,tipo,hora').in('fecha', fechas))
  ]);
  const desde = fechas.slice().sort()[0], hasta = fechas.slice().sort().pop();
  const [{ data: aus }, { data: perm }] = await Promise.all([sb.rpc('ausencias_aprobadas', { p_desde: desde, p_hasta: hasta }), sb.rpc('permisos_por_horas', { p_desde: desde, p_hasta: hasta })]);
  S.asistencia = { malla, marcas, ausencias: aus || [], permisos: perm || [] };
}
function estadoPersona(x) { return estadoEn(x, diaAsistencia(sede(x.sede_id).zona_horaria), S.asistencia); }
// Estado de una persona en un día, con los datos A = { malla, marcas, ausencias }.
function estadoEn(x, hoy, A) {
  // En días pasados el día ya cerró (cuenta como si fueran las 24:00); en días futuros aún no empieza.
  const tz = sede(x.sede_id).zona_horaria, hoyReal = fechaEn(tz);
  const ahora = hoy < hoyReal ? 24 * 60 : hoy > hoyReal ? -1 : toMin(horaEn(tz));
  const r = A.malla.find(y => y.persona_id === x.id && y.fecha === hoy);
  const { t, pm, total } = turnoConPermiso(r ? turno(r.turno_id) : null, permisoHoras(A.permisos, x.id, hoy));
  const m = Object.fromEntries(A.marcas.filter(y => y.persona_id === x.id && y.fecha === hoy).map(y => [y.tipo, toMin(horaEn(tz, new Date(y.hora)))]));
  let est;
  const aus = (A.ausencias || []).find(a => a.persona_id === x.id && a.desde <= hoy && hoy <= a.hasta);
  if (aus) est = ['info', TIPOS[aus.tipo].estado];
  else if (total) est = ['info', permisoTxt(pm)];
  else if (t && !t.entrada) est = ['mute', t.nombre];
  else if (m.entrada == null && pm && ahora < toMin(t.entrada) && pm.d <= ahora + 15) est = ['info', `Con permiso hasta ${minTxt(pm.h)}`];
  else if (m.entrada == null) est = !t ? (ahora > 12 * 60 ? ['bad', 'Sin turno ni marca'] : ['mute', 'Sin turno']) : ahora < toMin(t.entrada) ? ['mute', 'Aún no inicia'] : ahora > toMin(t.entrada) + 15 ? ['bad', 'Sin marcar entrada'] : ['info', 'Por llegar'];
  else if (!t) est = ['info', 'Marcó sin horario asignado'];
  else {
    est = ['ok', 'Al día']; for (const p of PASOS) if (m[p.k] != null) { const ev = evaluar(p.k, m[p.k], t, m); if (ev && ev[0] === 'warn') est = ev; }
    // Sigue en almuerzo y ya pasó su tiempo (contado desde la hora real en que salió).
    const reg = regresoEsperado(t, m);
    if (hoy === hoyReal && reg != null && m.regreso_almuerzo == null && ahora > reg + tol().almuerzo) est = ['warn', `Almuerzo excedido ${ahora - reg} min`];
  }
  return { t, m, est, pm };
}
function asistenciaView() {
  const gente = S.personas.filter(x => x.activo && marcaAsistencia(x, S.asistencia.malla) && lideraSede(x.sede_id));
  const filas = gente.map(x => ({ x, ...estadoPersona(x) }));
  const cnt = k => filas.filter(f => f.est[0] === k).length;
  const fmt = v => v == null ? '' : `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
  const celda = (f, p) => { if (f.t && f.t.entrada && p.plan && !f.t[p.plan]) return '<td class="hint">—</td>'; const v = f.m[p.k];
    if (v == null) { const reg = p.k === 'regreso_almuerzo' ? regresoEsperado(f.t, f.m) : null;
      return `<td><span class="hint num">${reg != null ? `Debe volver ${minTxt(reg)}` : f.t && f.t[p.plan] ? hhmm(f.t[p.plan]) : ''}</span></td>`; }
    const ev = evaluar(p.k, v, f.t, f.m); return `<td><b class="num" style="color:var(--navy)">${fmt(v)}</b>${ev && (ev[0] === 'warn' || ev[0] === 'info') ? ` <span class="chip ${ev[0]}">${ev[1]}</span>` : ''}</td>`; };
  const kpi = (c, n, l, i) => `<div class="card kpi"><span class="sq ${c}">${ico(i)}</span><div><b class="num">${n}</b><br><span>${l}</span></div></div>`;
  const hoyR = fechaEn(miTz()), dia = S.asisDia || hoyR, esHoy = dia === hoyR;
  return `<div class="hello"><div><div class="eyebrow">Intranet · asistencia${esHoy ? ' · hoy' : ''}</div>
      <h1>${esHoy ? '¿Quién está <em>trabajando hoy?</em>' : `Asistencia del <em>${esc(fechaLarga(dia))}</em>`}</h1>
      <p>${esGerencia() ? 'Las dos sedes' : `Sede ${esc(sede(P().sede_id).nombre)}`}, comparado con la malla de ${esHoy ? 'hoy' : 'ese día'}.</p></div>
      <div class="weeknav"><button class="btn ghost sm" type="button" data-asisdia="-1" aria-label="Día anterior">‹ Anterior</button>
        <input type="date" id="asisDia" value="${dia}" max="${sumarDias(hoyR, 31)}" aria-label="Elegir día">
        <button class="btn ghost sm" type="button" data-asisdia="1" aria-label="Día siguiente">Siguiente ›</button>
        ${esHoy ? '' : '<button class="btn ghost sm" type="button" data-asisdia="0">Hoy</button>'}
        <button class="btn ghost sm" type="button" data-accion="recargarAsistencia">Actualizar</button>
        <button class="btn ghost sm" type="button" data-accion="exportarAsistencia">${ico('file')} Exportar a Excel</button>
        ${esGerencia() ? `<button class="btn ghost sm" type="button" data-view="oficina">${ico('shield')} Seguridad de la marcación</button>` : ''}</div></div>
    ${S.asisExp ? exportarAsistenciaView() : ''}
    <div class="kpis">${kpi('ok', cnt('ok'), 'Al día', 'check')}${kpi('warn', cnt('warn'), 'Con novedad', 'alert')}${kpi('bad', cnt('bad'), 'Sin marcar entrada', 'x')}${kpi('mute', cnt('mute') + cnt('info'), 'Descanso o por llegar', 'moon')}</div>
    <div class="card tablewrap"><table><thead><tr><th>Persona</th><th>Turno</th><th>Entrada</th><th>Sale a almorzar</th><th>Regresa</th><th>Salida</th><th>Estado</th></tr></thead><tbody>
      ${filas.map(f => `<tr><td><div class="person"><div class="avatar soft">${initials(f.x.nombre)}</div><div><b>${esc(f.x.nombre)}</b><small>${esc(area(f.x.area_id).nombre)} · ${esc(sede(f.x.sede_id).nombre)}${S.asistencia.malla.some(r => r.persona_id === f.x.id) ? '' : ' · <span style="color:var(--bad)">sin horario fijo</span>'}</small></div></div></td>
        <td><span class="chip ${claseTurno(f.t)}">${f.t ? esc(f.t.nombre) : 'Sin turno'}</span>${f.t && f.t.entrada ? `<div class="hint num">${hhmm(f.t.entrada)}–${hhmm(f.t.salida)}</div>` : ''}${f.pm ? `<div><span class="chip info">${permisoTxt(f.pm)}</span></div>` : ''}</td>
        ${PASOS.map(p => celda(f, p)).join('')}<td><span class="chip ${f.est[0]}">${esc(f.est[1])}</span></td></tr>`).join('') || '<tr><td colspan="7" class="vacio">No hay personas en tu sede todavía.</td></tr>'}
    </tbody></table></div>`;
}

/* ── Comunicados ── */
const DESTINOS = () => [['todos', null, 'Todo el equipo'], ...S.areas.map(a => ['area', a.id, a.nombre]), ...S.sedes.map(x => ['sede', x.id, `Sede ${x.nombre}`])];
const paraTexto = c => c.destino === 'todos' ? 'Todo el equipo' : c.destino === 'area' ? area(c.destino_id).nombre : `Sede ${sede(c.destino_id).nombre}`;
// Destinatarios: personas activas a quienes va el comunicado, sin contar a quien lo escribió.
const destinatarios = c => S.personas.filter(x => x.activo && x.id !== c.autor_id &&
  (c.destino === 'todos' || (c.destino === 'area' && x.area_id === c.destino_id) || (c.destino === 'sede' && x.sede_id === c.destino_id)));
const leyo = (c, pid) => S.com.lect.some(l => l.comunicado_id === c.id && l.persona_id === pid);
const sinConfirmar = () => (S.com.lista || []).filter(c => c.requiere_confirmacion && c.autor_id !== P().id && destinatarios(c).some(x => x.id === P().id) && !leyo(c, P().id));
const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const cuando = ts => { const d = new Date(ts); return d.toLocaleDateString('es-CO', { timeZone: miTz(), day: 'numeric', month: 'short' }) + ', ' + horaEn(miTz(), d); };

async function cargarComunicados() {
  const lista = await q(sb.from('comunicados').select('id,autor_id,titulo,cuerpo,destino,destino_id,requiere_confirmacion,fijado,creado')
    .order('fijado', { ascending: false }).order('creado', { ascending: false }).limit(100));
  const ids = lista.map(c => c.id);
  let imgs = [], lect = [];
  if (ids.length) {
    [imgs, lect] = await Promise.all([
      q(sb.from('comunicado_imagenes').select('id,comunicado_id,ruta,nombre,orden').in('comunicado_id', ids).order('orden')),
      q(sb.from('comunicado_lecturas').select('comunicado_id,persona_id,leido_en').in('comunicado_id', ids))
    ]);
  }
  const porCom = {};
  if (imgs.length) {
    const { data: firmadas } = await sb.storage.from('comunicados').createSignedUrls(imgs.map(i => i.ruta), 3600);
    const url = Object.fromEntries((firmadas || []).map(f => [f.path, f.signedUrl]));
    for (const i of imgs) (porCom[i.comunicado_id] = porCom[i.comunicado_id] || []).push({ ...i, url: url[i.ruta] });
  }
  Object.assign(S.com, { lista, imgs: porCom, lect });
}
function avisoLectura() {
  const n = sinConfirmar().length; if (!n) return '';
  return `<div class="alerta" role="status"><span class="sq">${ico('mega')}</span><div><b>Tienes ${n} ${n === 1 ? 'comunicado' : 'comunicados'} sin confirmar</b>
    <span>Léelos y toca <b>Confirmar lectura</b>. La gerencia ve quién ya los leyó.</span></div>
    <button type="button" class="btn sm teal" data-comf="pend">Ver ${n === 1 ? 'comunicado' : 'comunicados'}</button></div>`;
}
function notaView(c, compacto) {
  const autor = persona(c.autor_id), imgs = S.com.imgs[c.id] || [], dest = destinatarios(c);
  const conf = dest.filter(x => leyo(c, x.id)), faltan = dest.filter(x => !leyo(c, x.id));
  const soyDest = dest.some(x => x.id === P().id), yaLei = leyo(c, P().id), esAutor = c.autor_id === P().id;
  const veSeguimiento = c.requiere_confirmacion && (esGerencia() || esAutor || puedePublicar());
  const pendiente = c.requiere_confirmacion && soyDest && !yaLei;
  let pie = '';
  if (c.requiere_confirmacion && soyDest) pie += `<div class="note-foot">${yaLei ? `<span class="chip ok">${ico('check')} Leído</span>`
      : `<span class="chip warn">Requiere confirmación</span><button type="button" class="btn sm teal" data-leer="${c.id}">Confirmar lectura</button>`}</div>`;
  if (veSeguimiento && !compacto) {
    const pct = dest.length ? Math.round(conf.length / dest.length * 100) : 100;
    pie += `<div class="note-foot"><span class="hint num">Confirmado por ${conf.length} de ${dest.length}</span><div class="bar"><span style="width:${pct}%"></span></div></div>
      ${faltan.length ? `<div class="hint">Faltan: ${faltan.map(x => esc(x.nombre)).join(', ')}</div>` : ''}`;
  }
  const qtxt = compacto ? '' : S.com.q;
  const resaltar = t => { if (!qtxt.trim()) return esc(t); const i = norm(t).indexOf(norm(qtxt.trim())); if (i < 0) return esc(t); const L = qtxt.trim().length;
    return esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + L)) + '</mark>' + esc(t.slice(i + L)); };
  const galeria = imgs.length ? `<div class="thumbs">${(compacto ? imgs.slice(0, 3) : imgs).map((im, i) =>
    `<button type="button" class="thumb ${compacto ? 'sm' : ''}" data-lb="${c.id}|${i}" aria-label="Ver imagen ${esc(im.nombre)}">${im.url ? `<img src="${esc(im.url)}" alt="" loading="lazy">` : ''}</button>`).join('')}</div>` : '';
  const borrar = !compacto && (esAutor || esGerencia()) ? `<button type="button" class="link" data-borrarcom="${c.id}" style="font-size:13px;color:var(--bad)">${ico('trash')} Eliminar</button>` : '';
  return `<article class="card note ${c.fijado ? 'pin' : ''} ${pendiente ? 'unread' : ''} ${S.com.hl === c.id ? 'hl' : ''}" id="com-${c.id}">
    <div class="note-meta">${c.fijado ? `<span class="chip info">${ico('pin')} Fijado</span>` : ''}<span>${esc(autor ? autor.nombre : 'Alguien del equipo')}</span><span>·</span><span>${esc(cuando(c.creado))}</span>
      ${imgs.length ? `<span>·</span><span class="imgcount">${ico('image')} ${imgs.length}</span>` : ''}${borrar ? `<span style="margin-left:auto">${borrar}</span>` : ''}</div>
    <h3>${resaltar(c.titulo)}</h3>${compacto ? '' : `<p style="white-space:pre-line">${resaltar(c.cuerpo)}</p><div class="hint">Para: ${esc(paraTexto(c))}</div>`}${galeria}${pie}</article>`;
}
function comunicadosMini() {
  const pend = sinConfirmar(), resto = S.com.lista.filter(c => !pend.includes(c));
  const lista = [...pend, ...resto].slice(0, 3);
  return `<section><div class="sec-h"><h2>Comunicados</h2><button type="button" class="link" data-view="comunicados">Ver todos</button></div>
    <div class="news">${lista.length ? lista.map(c => notaView(c, true)).join('') : '<div class="card vacio">Todavía no hay comunicados.</div>'}</div></section>`;
}
function listaComunicados() {
  const pend = sinConfirmar();
  const lista = S.com.lista.filter(c => (S.com.filtro !== 'pend' || pend.includes(c)) && (!S.com.q.trim() || norm(`${c.titulo} ${c.cuerpo}`).includes(norm(S.com.q.trim()))));
  if (lista.length) return lista.map(c => notaView(c, false)).join('');
  if (S.com.filtro === 'pend' && !S.com.q.trim()) return `<div class="card vacio">${ico('check')} Estás al día: no tienes comunicados por confirmar.</div>`;
  return S.com.q.trim() ? `<div class="card vacio">No hay comunicados que digan "${esc(S.com.q)}". Prueba con otra palabra.</div>` : '<div class="card vacio">Todavía no hay comunicados.</div>';
}
function borradorView() {
  return S.com.borrador.map((im, i) => `<span class="thumb sm"><img src="${esc(im.vista)}" alt="${esc(im.file.name)}"><button type="button" class="x" data-quitarimg="${i}" aria-label="Quitar ${esc(im.file.name)}">×</button></span>`).join('');
}
function comunicadosView() {
  const n = sinConfirmar().length;
  const form = puedePublicar() ? `<section><div class="sec-h"><h2>Nuevo comunicado</h2></div>
    <form class="card compose" id="fCom" novalidate>
      <div class="field"><label for="cTit">Título</label><input id="cTit" maxlength="140" placeholder="Ej.: Cierre de mes de facturación"></div>
      <div class="field"><label for="cTxt">Mensaje</label><textarea id="cTxt" rows="5" placeholder="Escribe el comunicado"></textarea></div>
      <div class="row2"><div class="field"><label for="cPara">Para</label><select id="cPara">${DESTINOS().map(([d, id, l]) => `<option value="${d}|${id ?? ''}">${esc(l)}</option>`).join('')}</select></div>
        <div class="field" style="align-content:end;gap:10px"><label class="check"><input type="checkbox" id="cReq" checked> Pedir confirmación de lectura</label>
          <label class="check"><input type="checkbox" id="cPin"> Fijar arriba</label></div></div>
      <div class="field"><span style="font-size:14px;font-weight:600;color:var(--navy)">Imágenes <span class="hint">(opcional, JPG o PNG)</span></span>
        <div class="drop"><label class="btn ghost sm" for="cImg">${ico('image')} Agregar imágenes</label><input id="cImg" type="file" accept="image/jpeg,image/png,image/webp" multiple>
          <span>Se guardan en una carpeta privada; solo las ve quien recibe el comunicado.</span></div>
        <div class="thumbs" id="borrador">${borradorView()}</div></div>
      <div><button class="btn" type="submit">${ico('mega')} Publicar</button></div></form></section>`
    : `<section><div class="sec-h"><h2>¿Cómo funciona?</h2></div><div class="card vacio">Cuando un comunicado pide confirmación, léelo y toca <b>Confirmar lectura</b>. La gerencia ve quién ya lo leyó.</div></section>`;
  return `<div class="hello"><div><div class="eyebrow">Intranet · comunicación interna</div><h1>¿Qué hay de <em>nuevo</em>?</h1>
      <p>${puedePublicar() ? 'Publica para todo el equipo, un área o una sede, y mira quién ya leyó.' : 'Lo que la agencia necesita que sepas.'}</p></div></div>
    <div class="grid-home"><div class="col"><section>
      <div class="sec-h"><h2>Comunicados</h2><div class="seg" role="group" aria-label="Filtrar comunicados">
        <button type="button" data-comf="todos" aria-pressed="${S.com.filtro !== 'pend'}">Todos</button><button type="button" data-comf="pend" aria-pressed="${S.com.filtro === 'pend'}">Sin confirmar (${n})</button></div></div>
      <div class="search" style="max-width:none;margin-bottom:14px">${ico('search')}<input id="qCom" type="search" placeholder="Buscar en comunicados" aria-label="Buscar en comunicados" value="${esc(S.com.q)}" autocomplete="off"></div>
      <div class="news" id="listaCom">${listaComunicados()}</div></section></div>
      <div class="col">${form}</div></div>`;
}
function lightboxView() {
  const lb = S.lb; if (!lb) return '';
  const imgs = lb.items, im = imgs[lb.i]; if (!im) return '';
  return `<div class="lightbox" role="dialog" aria-modal="true" aria-label="Imagen">
    <div class="lb-top"><div><b>${esc(lb.titulo)}</b><div style="font-size:13px;opacity:.8">${esc(im.nombre)} · ${lb.i + 1} de ${imgs.length}</div></div>
      <button type="button" class="btn ghost sm" data-accion="lbCerrar">Cerrar</button></div>
    <div class="lb-img"><img src="${esc(im.url)}" alt="${esc(im.nombre)}"></div>
    <div class="lb-nav">${imgs.length > 1 ? '<button type="button" class="btn ghost sm" data-lbmover="-1">Anterior</button><button type="button" class="btn ghost sm" data-lbmover="1">Siguiente</button>' : ''}
      <a class="btn ghost sm" href="${esc(im.url)}" target="_blank" rel="noopener">Abrir en tamaño completo</a></div></div>`;
}
// Reduce fotos grandes antes de subirlas (máx. 1920 px, JPG), para que carguen rápido y quepan en el límite de 10 MB.
async function prepararImagen(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(`"${file.name}" no es JPG, PNG ni WEBP.`);
  let bmp; try { bmp = await createImageBitmap(file); } catch (_) { return file; }
  const max = 1920, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 1.5e6) return file;
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
}
const slug = t => norm(t).replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'imagen';
async function publicarComunicado(f) {
  const titulo = f.querySelector('#cTit').value.trim(), cuerpo = f.querySelector('#cTxt').value.trim();
  if (!titulo || !cuerpo) { toast('Escribe un título y un mensaje para publicar.'); return false; }
  const [destino, did] = f.querySelector('#cPara').value.split('|');
  const nuevo = await q(sb.from('comunicados').insert({ autor_id: P().id, titulo, cuerpo, destino, destino_id: did ? Number(did) : null,
    requiere_confirmacion: f.querySelector('#cReq').checked, fijado: f.querySelector('#cPin').checked }).select('id').single());
  const fallidas = [];
  for (const [i, b] of S.com.borrador.entries()) {
    try {
      const archivo = await prepararImagen(b.file), ruta = `${nuevo.id}/${Date.now()}-${i}-${slug(archivo.name)}`;
      const { error } = await sb.storage.from('comunicados').upload(ruta, archivo, { contentType: archivo.type, upsert: false });
      if (error) throw error;
      await q(sb.from('comunicado_imagenes').insert({ comunicado_id: nuevo.id, ruta, nombre: b.file.name, orden: i }));
    } catch (e) { fallidas.push(b.file.name); }
  }
  S.com.borrador = [];
  await cargarComunicados(); render();
  toast(fallidas.length ? `Comunicado publicado, pero no se pudieron subir: ${fallidas.join(', ')}.` : 'Comunicado publicado. El equipo lo verá en su inicio.');
  return true;
}

/* ── Solicitudes: vacaciones, permisos e incapacidades ── */
const TIPOS = {
  vacaciones: { nombre: 'Vacaciones', estado: 'Vacaciones', i: 'plane', ayuda: 'Días de descanso' },
  permiso: { nombre: 'Permiso', estado: 'Ausencia con permiso', i: 'clock', ayuda: 'Un día, unas horas o una cita' },
  incapacidad: { nombre: 'Incapacidad', estado: 'Incapacidad', i: 'heart', ayuda: 'Sube la foto de la incapacidad' }
};
const TODOS_TIPOS = ['vacaciones', 'permiso', 'incapacidad'];
const ESTADOS = { pendiente: ['warn', 'Pendiente'], aprobada: ['ok', 'Aprobada'], rechazada: ['bad', 'Rechazada'] };
const moduloSol = () => !!(S.config.modulo_solicitudes && S.config.modulo_solicitudes.activo);
const miAcceso = () => esGerencia() ? { sede_id: null, tipos: TODOS_TIPOS, nivel: 'aprobar' } : S.sol.revisores.find(r => r.persona_id === P().id) || null;
const puedeVerSol = x => { const a = miAcceso(), quien = persona(x.persona_id); if (!a || x.persona_id === P().id || !quien) return false;
  return (a.sede_id == null || quien.sede_id === a.sede_id) && a.tipos.includes(x.tipo); };
const puedeAprobar = x => puedeVerSol(x) && miAcceso().nivel === 'aprobar';
const porRevisar = () => S.sol.lista.filter(x => x.estado === 'pendiente' && puedeVerSol(x));
const ausenciaHoy = () => S.sol.lista.find(x => x.persona_id === P().id && x.estado === 'aprobada' && !x.hora_desde && x.desde <= S.hoy.fecha && S.hoy.fecha <= x.hasta);
function diasHabiles(a, b) { let n = 0; for (let f = a; f <= b; f = sumarDias(f, 1)) { const [y, m, d] = f.split('-').map(Number); if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() !== 0) n++; } return n; }
const listaTipos = ts => { const n = ts.map(t => ({ vacaciones: 'vacaciones', permiso: 'permisos', incapacidad: 'incapacidades' }[t])); const u = n.pop(); return n.length ? `${n.join(', ')} ${/^i/.test(u) ? 'e' : 'y'} ${u}` : u; };

async function cargarSolicitudes() {
  const [lista, revisores] = await Promise.all([
    q(sb.from('solicitudes').select('*').order('creado', { ascending: false }).limit(300)),
    q(sb.from('revisores').select('*'))
  ]);
  const ids = lista.map(x => x.id), adj = {};
  if (ids.length) {
    const filas = await q(sb.from('solicitud_adjuntos').select('*').in('solicitud_id', ids));
    if (filas.length) {
      const { data: firmadas } = await sb.storage.from('soportes').createSignedUrls(filas.map(f => f.ruta), 3600);
      const url = Object.fromEntries((firmadas || []).map(f => [f.path, f.signedUrl]));
      for (const f of filas) (adj[f.solicitud_id] = adj[f.solicitud_id] || []).push({ ...f, url: url[f.ruta] });
    }
  }
  Object.assign(S.sol, { lista, revisores, adj });
}
function solTarjeta(x, conAcciones) {
  const quien = persona(x.persona_id) || { nombre: 'Alguien del equipo' }, T = TIPOS[x.tipo], [cls, est] = ESTADOS[x.estado], mia = x.persona_id === P().id;
  const rango = x.desde === x.hasta ? fechaCorta(x.desde) : `${fechaCorta(x.desde)} al ${fechaCorta(x.hasta)}`;
  const dias = diasHabiles(x.desde, x.hasta), dur = x.hora_desde ? `${hhmm(x.hora_desde)}–${hhmm(x.hora_hasta)}` : `${dias} ${dias === 1 ? 'día' : 'días'}`;
  const adj = S.sol.adj[x.id] || [];
  const soportes = adj.length ? `<div class="thumbs">${adj.map((a, i) => /^image\//.test(a.tipo_mime || '')
      ? `<button type="button" class="thumb sm" data-lbsol="${x.id}|${i}" aria-label="Ver ${esc(a.nombre)}">${a.url ? `<img src="${esc(a.url)}" alt="" loading="lazy">` : ''}</button>`
      : `<a class="file" href="${esc(a.url || '#')}" target="_blank" rel="noopener">${ico('file')} ${esc(a.nombre)}</a>`).join('')}</div>` : '';
  const revisor = x.revisado_por ? (persona(x.revisado_por) || {}).nombre || 'la gerencia' : '';
  return `<article class="card sol" id="sol-${x.id}">
    <div class="sol-h"><div style="display:flex;gap:12px;align-items:center"><span class="sq">${ico(T.i)}</span><div>
      <h3>${T.nombre}${mia ? '' : ` · ${esc(quien.nombre)}`}</h3>
      <div class="meta">${esc(rango)} · ${dur}${mia ? '' : ` · ${esc(area(quien.area_id).nombre)} · ${esc(sede(quien.sede_id).nombre)}`}</div></div></div>
      <span class="chip ${cls}">${est}</span></div>
    ${x.motivo ? `<p style="white-space:pre-line">${esc(x.motivo)}</p>` : ''}${soportes}
    ${x.estado !== 'pendiente' ? `<div class="meta">${est} por ${esc(revisor)}${x.comentario ? ` · "${esc(x.comentario)}"` : ''}</div>`
      : `<div class="meta">Enviada ${esc(cuando(x.creado))}${adj.length ? '' : ' · sin soporte adjunto'}</div>`}
    ${conAcciones ? `<div class="acts"><input id="cm-${x.id}" placeholder="Comentario (opcional)" aria-label="Comentario para ${esc(quien.nombre)}">
      <button type="button" class="btn sm teal" data-revisar="${x.id}|1">${ico('check')} Aprobar</button>
      <button type="button" class="btn sm danger" data-revisar="${x.id}|0">Rechazar</button></div>` : ''}
    ${mia && x.estado === 'pendiente' ? `<div><button type="button" class="link" data-cancelarsol="${x.id}" style="font-size:13px;color:var(--bad)">Cancelar solicitud</button></div>` : ''}
  </article>`;
}
function misSolicitudesMini() {
  const mias = S.sol.lista.filter(x => x.persona_id === P().id).slice(0, 2);
  return `<section><div class="sec-h"><h2>Mis solicitudes</h2><button type="button" class="link" data-view="solicitudes">Nueva solicitud</button></div>
    <div class="news">${mias.length ? mias.map(x => solTarjeta(x, false)).join('') : '<div class="card vacio">Aquí verás tus vacaciones, permisos e incapacidades. Toca <b>Nueva solicitud</b> para pedir una.</div>'}</div></section>`;
}
function solBorradorView() {
  return S.sol.borrador.map((a, i) => a.vista
    ? `<span class="thumb sm"><img src="${esc(a.vista)}" alt="${esc(a.file.name)}"><button type="button" class="x" data-quitarsop="${i}" aria-label="Quitar ${esc(a.file.name)}">×</button></span>`
    : `<span class="file">${ico('file')} ${esc(a.file.name)} <button type="button" class="link" data-quitarsop="${i}" aria-label="Quitar ${esc(a.file.name)}">×</button></span>`).join('');
}
function solFormView() {
  const tipo = S.sol.tipo, hoy = fechaEn(miTz());
  return `<section><div class="sec-h"><h2>Nueva solicitud</h2></div>
    <form class="card compose" id="fSol" novalidate>
      <fieldset style="border:0;padding:0;margin:0"><legend style="font-size:14px;font-weight:600;color:var(--navy);margin-bottom:6px">¿Qué necesitas?</legend>
        <div class="tipos">${Object.entries(TIPOS).map(([k, t]) => `<label><input type="radio" name="sTipo" value="${k}" ${k === tipo ? 'checked' : ''}><span class="sq" style="width:36px;height:36px">${ico(t.i)}</span><b>${t.nombre}</b>${t.ayuda}</label>`).join('')}</div></fieldset>
      <div class="row2"><div class="field"><label for="sDesde">Desde</label><input id="sDesde" type="date" value="${hoy}"></div>
        <div class="field"><label for="sHasta">Hasta</label><input id="sHasta" type="date" value="${hoy}"></div></div>
      ${tipo === 'permiso' ? `<div class="row2"><div class="field"><label for="sHd">Hora desde (opcional)</label><input id="sHd" type="time"></div>
        <div class="field"><label for="sHh">Hora hasta (opcional)</label><input id="sHh" type="time"></div></div>
        <p class="hint" style="margin:-6px 0 0">Déjalas vacías si el permiso es por el día completo.</p>` : ''}
      <div class="field"><label for="sMot">${tipo === 'incapacidad' ? 'Diagnóstico o comentario' : 'Motivo'}</label>
        <textarea id="sMot" rows="3" placeholder="${tipo === 'vacaciones' ? 'Ej.: vacaciones de fin de año' : tipo === 'permiso' ? 'Ej.: cita médica, diligencia personal' : 'Ej.: incapacidad por gripe, 2 días'}"></textarea></div>
      <div class="field"><span style="font-size:14px;font-weight:600;color:var(--navy)">Soporte <span class="hint">(opcional)</span></span>
        <div class="drop"><label class="btn ghost sm" for="sFile">${ico('clip')} Adjuntar foto o PDF</label><input id="sFile" type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" multiple>
          <span>${tipo === 'incapacidad' ? 'Toma una foto clara de la incapacidad.' : 'Por ejemplo, la cita médica o el soporte del permiso.'}</span></div>
        <div class="thumbs" id="solBorrador">${solBorradorView()}</div></div>
      <div><button class="btn teal" type="submit">${ico('check')} Enviar solicitud</button></div></form></section>`;
}
function revisoresView() {
  const gerentes = S.personas.filter(x => x.rol === 'gerente' || x.rol === 'supervisor' || x.es_admin);
  const libres = S.personas.filter(x => x.activo && !gerentes.includes(x) && !S.sol.revisores.some(r => r.persona_id === x.id));
  const filas = S.sol.revisores.map(r => { const x = persona(r.persona_id); if (!x) return '';
    return `<tr><td><div class="person"><div class="avatar soft">${initials(x.nombre)}</div><div><b>${esc(x.nombre)}</b><small>${esc(area(x.area_id).nombre)} · ${esc(sede(x.sede_id).nombre)}</small></div></div></td>
      <td><select data-rev="${r.persona_id}|sede_id" aria-label="Sede que revisa ${esc(x.nombre)}"><option value="">Las dos sedes</option>${S.sedes.map(s2 => `<option value="${s2.id}" ${r.sede_id === s2.id ? 'selected' : ''}>${esc(s2.nombre)}</option>`).join('')}</select></td>
      <td><div class="chk">${TODOS_TIPOS.map(t => `<label><input type="checkbox" data-revtipo="${r.persona_id}|${t}" ${r.tipos.includes(t) ? 'checked' : ''}> ${TIPOS[t].nombre}</label>`).join('')}</div></td>
      <td><select data-rev="${r.persona_id}|nivel" aria-label="Permiso de ${esc(x.nombre)}"><option value="aprobar" ${r.nivel === 'aprobar' ? 'selected' : ''}>Ver, aprobar y rechazar</option><option value="ver" ${r.nivel === 'ver' ? 'selected' : ''}>Solo ver</option></select></td>
      <td><button type="button" class="btn sm danger" data-revquitar="${r.persona_id}">Quitar</button></td></tr>`; }).join('');
  return `<section style="margin-bottom:28px"><div class="sec-h"><h2>¿Quién revisa las solicitudes?</h2><span class="hint">Solo la gerencia cambia estos permisos</span></div>
    <div class="card"><div class="tablewrap"><table class="perm"><thead><tr><th>Persona</th><th>Sede</th><th>Tipos de solicitud</th><th>Permiso</th><th></th></tr></thead><tbody>
      ${gerentes.map(x => `<tr><td><div class="person"><div class="avatar soft">${initials(x.nombre)}</div><div><b>${esc(x.nombre)}</b><small>Gerencia</small></div></div></td><td>Las dos sedes</td><td>Todas</td><td>Ver, aprobar y rechazar</td><td><span class="hint">Siempre</span></td></tr>`).join('')}${filas}</tbody></table></div>
      <div class="addrow"><label for="revNuevo" class="hint">Dar acceso a</label><select id="revNuevo"><option value="">Elige una persona…</option>${libres.map(x => `<option value="${x.id}">${esc(x.nombre)} · ${esc(area(x.area_id).nombre)}</option>`).join('')}</select>
        <button type="button" class="btn sm" data-accion="revAgregar">${ico('plus')} Dar acceso</button></div></div></section>`;
}
function solicitudesView() {
  const ger = esGerencia(), acc = miAcceso(), activo = moduloSol();
  const sub = ger ? 'Tú decides quién revisa cada tipo de solicitud. La gerencia siempre puede ver, aprobar y rechazar todas.'
    : acc ? `La gerencia te dio acceso para ${acc.nivel === 'aprobar' ? 'ver, aprobar y rechazar' : 'ver'} ${listaTipos(acc.tipos.slice())} de ${acc.sede_id == null ? 'las dos sedes' : `la sede ${esc(sede(acc.sede_id).nombre)}`}. Tus propias solicitudes las revisa otra persona.`
    : 'Pide vacaciones o un permiso, o sube tu incapacidad. Te avisamos aquí cuando la revisen.';
  const head = `<div class="hello"><div><div class="eyebrow">Intranet · solicitudes</div><h1>${acc ? 'Vacaciones, permisos e <em>incapacidades</em>' : '¿Necesitas un <em>permiso?</em>'}</h1><p>${sub}</p></div></div>`;
  const modulo = ger ? `<div class="card modcard"><div><b style="color:var(--navy);font-family:var(--f-display);font-size:17px">Módulo de solicitudes</b>
      <p>${activo ? 'Activo: el equipo ve "Solicitudes" en su menú y en su inicio, y puede pedir vacaciones, permisos e incapacidades.' : 'Apagado: el equipo no ve la opción de solicitudes. Lo ya aprobado se conserva.'}</p></div>
      <label class="switch"><input type="checkbox" id="modSol" ${activo ? 'checked' : ''}><span class="tr"></span>${activo ? 'Activo' : 'Apagado'}</label></div>` : '';
  if (!activo && !ger) return head + '<div class="card vacio">La gerencia aún no ha activado las solicitudes.</div>';
  const mias = S.sol.lista.filter(x => x.persona_id === P().id);
  const misSol = `<section><div class="sec-h"><h2>Mis solicitudes</h2></div><div class="news">${mias.length ? mias.map(x => solTarjeta(x, false)).join('') : '<div class="card vacio">Todavía no has enviado solicitudes.</div>'}</div></section>`;
  if (!acc) return head + `<div class="grid-home"><div class="col">${solFormView()}</div><div class="col">${misSol}</div></div>`;
  const pend = porRevisar(), hist = S.sol.lista.filter(x => x.estado !== 'pendiente' && puedeVerSol(x));
  return head + modulo + (ger ? revisoresView() : '') + `<div class="grid-home"><div class="col">
      <section><div class="sec-h"><h2>${acc.nivel === 'aprobar' ? 'Por aprobar' : 'Pendientes'} <span class="hint num">(${pend.length})</span></h2></div>
        <div class="news">${pend.length ? pend.map(x => solTarjeta(x, puedeAprobar(x))).join('') : '<div class="card vacio">No hay solicitudes pendientes.</div>'}</div></section>
      <section><div class="sec-h"><h2>Historial</h2></div><div class="news">${hist.length ? hist.map(x => solTarjeta(x, false)).join('') : '<div class="card vacio">Sin historial todavía.</div>'}</div></section></div>
    <div class="col">${activo ? solFormView() + misSol : '<div class="card vacio">Activa el módulo para que el equipo pueda enviar solicitudes.</div>'}</div></div>`;
}
async function enviarSolicitud(f) {
  const desde = f.querySelector('#sDesde').value, hasta = f.querySelector('#sHasta').value;
  if (!desde || !hasta) { toast('Elige las fechas de la solicitud.'); return; }
  if (hasta < desde) { toast('La fecha "hasta" no puede ser antes de "desde".'); return; }
  const hd = f.querySelector('#sHd')?.value || '', hh = f.querySelector('#sHh')?.value || '';
  if ((hd && !hh) || (!hd && hh)) { toast('Completa las dos horas del permiso o deja ambas vacías.'); return; }
  if (hd && hh && hh <= hd) { toast('La hora "hasta" debe ser después de la hora "desde" (por ejemplo, de 07:00 a 08:30). Revisa si elegiste a. m. o p. m.'); return; }
  const nueva = await q(sb.from('solicitudes').insert({ persona_id: P().id, tipo: S.sol.tipo, desde, hasta, hora_desde: hd || null, hora_hasta: hh || null,
    motivo: f.querySelector('#sMot').value.trim() || null }).select('id').single());
  const fallidos = [];
  for (const [i, b] of S.sol.borrador.entries()) {
    try {
      const archivo = /^image\/(jpeg|png|webp)$/.test(b.file.type) ? await prepararImagen(b.file) : b.file;
      const ruta = `${nueva.id}/${Date.now()}-${i}-${slug(archivo.name)}`;
      const { error } = await sb.storage.from('soportes').upload(ruta, archivo, { contentType: archivo.type, upsert: false });
      if (error) throw error;
      await q(sb.from('solicitud_adjuntos').insert({ solicitud_id: nueva.id, ruta, nombre: b.file.name, tipo_mime: archivo.type }));
    } catch (e) { fallidos.push(b.file.name); }
  }
  S.sol.borrador.forEach(b => b.vista && URL.revokeObjectURL(b.vista)); S.sol.borrador = [];
  await cargarSolicitudes(); render();
  toast(fallidos.length ? `Solicitud enviada, pero no se pudieron subir: ${fallidos.join(', ')}.` : 'Solicitud enviada. Te avisaremos aquí cuando la revisen.');
}

/* ── Informes mensuales (líderes) ── */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mesesDisponibles = () => { const [y, m] = fechaEn(miTz()).split('-').map(Number); return Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - i, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; }); };
const nombreMes = k => { const [y, m] = k.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };
const fmtHM = v => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
const horasTxt = m => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
// Período del informe: un mes completo (S.inf.mes = 'AAAA-MM') o un rango libre (S.inf.mes = 'rango' + desde/hasta).
const fechaMes = d => `${Number(d.slice(8))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
function periodo() {
  if (S.inf.mes === 'rango' && S.inf.desde && S.inf.hasta) {
    const [a, b] = S.inf.desde <= S.inf.hasta ? [S.inf.desde, S.inf.hasta] : [S.inf.hasta, S.inf.desde];
    const titulo = a === b ? fechaLarga(a) : `${fechaMes(a)}${a.slice(0, 4) !== b.slice(0, 4) ? ' ' + a.slice(0, 4) : ''} al ${fechaMes(b)} ${b.slice(0, 4)}`;
    return { desde: a, hasta: b, titulo, clave: `${a}_a_${b}` };
  }
  const [y, m] = S.inf.mes.split('-').map(Number);
  return { desde: `${S.inf.mes}-01`, hasta: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), titulo: nombreMes(S.inf.mes), clave: S.inf.mes };
}
const meta = () => (S.config.meta_puntualidad && S.config.meta_puntualidad.porcentaje) || 95;

async function cargarInforme() {
  if (!S.inf.mes) { const ms = mesesDisponibles(); S.inf.mes = Number(fechaEn(miTz()).slice(8)) <= 5 ? ms[1] : ms[0]; }
  if (!esGerencia()) S.inf.sede = P().sede_id;
  const { desde, hasta } = periodo();
  const [malla, marcas, ausR, permR] = await Promise.all([
    mallaEfectiva(desde, hasta),
    todas(() => sb.from('marcas').select('persona_id,fecha,tipo,hora').gte('fecha', desde).lte('fecha', hasta).order('fecha')),
    sb.rpc('ausencias_aprobadas', { p_desde: desde, p_hasta: hasta }),
    sb.rpc('permisos_por_horas', { p_desde: desde, p_hasta: hasta })
  ]);
  if (!S.com.lista.length) await cargarComunicados();
  S.inf.datos = { desde, hasta, malla, marcas, ausencias: ausR.data || [], permisos: permR.data || [] };
}
function calcularInforme() {
  const D = S.inf.datos, T = tol();
  // Todos los que tienen horario o marcaron en el período (también quien no tiene horario fijo asignado).
  const gente = S.personas.filter(x => marcaAsistencia(x, D.malla) && lideraSede(x.sede_id) && (!S.inf.sede || x.sede_id === S.inf.sede) && (!S.inf.area || x.area_id === S.inf.area)
    && (D.malla.some(r => r.persona_id === x.id) || D.marcas.some(r => r.persona_id === x.id) || x.activo));
  const ids = new Set(gente.map(x => x.id));
  const st = Object.fromEntries(gente.map(x => [x.id, { p: x, dias: 0, tardes: 0, minT: 0, almL: 0, temp: 0, extra: 0, aus: 0, just: 0, sinConf: 0, detalle: [] }]));
  const marcasDe = {};
  for (const r of D.marcas) if (ids.has(r.persona_id)) { const k = r.persona_id + '|' + r.fecha; (marcasDe[k] = marcasDe[k] || {})[r.tipo] = toMin(horaEn(sede(persona(r.persona_id).sede_id).zona_horaria, new Date(r.hora))); }
  const porDia = {};
  for (const r of D.malla) {
    if (!ids.has(r.persona_id)) continue;
    const x = persona(r.persona_id), hoy = fechaEn(sede(x.sede_id).zona_horaria);
    // Con permiso por horas, la entrada o la salida esperada de ese día se corre según el permiso.
    const { t, pm, total } = turnoConPermiso(turno(r.turno_id), permisoHoras(D.permisos, x.id, r.fecha));
    if (!t || !t.entrada || r.fecha >= hoy) continue;              // solo días cerrados con horario
    const s2 = st[x.id], dia = r.fecha; porDia[dia] = porDia[dia] || [];
    const aus = D.ausencias.find(a => a.persona_id === x.id && a.desde <= r.fecha && r.fecha <= a.hasta);
    if (aus) { s2.just++; s2.detalle.push({ f: r.fecha, txt: TIPOS[aus.tipo].estado, cls: 'info' }); continue; }
    if (total) { s2.just++; s2.detalle.push({ f: r.fecha, txt: permisoTxt(pm), cls: 'info' }); continue; }
    if (pm) s2.detalle.push({ f: r.fecha, txt: permisoTxt(pm) + ' (horario ajustado)', cls: 'info' });
    const mk = marcasDe[x.id + '|' + r.fecha] || {};
    if (mk.entrada == null) { s2.aus++; s2.detalle.push({ f: r.fecha, txt: 'Sin marcar', cls: 'bad' }); continue; }
    s2.dias++;
    const tarde = mk.entrada - toMin(t.entrada);
    if (tarde > T.entrada) { s2.tardes++; s2.minT += tarde; porDia[dia].push({ n: x.nombre, min: tarde }); s2.detalle.push({ f: r.fecha, txt: `Tarde ${tarde} min`, cls: 'warn' }); }
    if (t.salida_almuerzo && mk.salida_almuerzo != null && mk.regreso_almuerzo != null) {
      const dur = mk.regreso_almuerzo - mk.salida_almuerzo, perm = toMin(t.regreso_almuerzo) - toMin(t.salida_almuerzo);
      if (dur > perm + T.almuerzo) { s2.almL++; s2.detalle.push({ f: r.fecha, txt: `Almuerzo ${dur} min`, cls: 'warn' }); }
    }
    if (mk.salida != null) { const d = mk.salida - toMin(t.salida); if (d < 0) { s2.temp++; s2.detalle.push({ f: r.fecha, txt: `Salió ${-d} min antes`, cls: 'warn' }); } else if (d > 30) s2.extra += d; }
  }
  // Quien no tiene horario no se puede medir contra un turno: se cuentan solo los días que marcó entrada.
  for (const x of gente) if (!D.malla.some(r => r.persona_id === x.id)) {
    st[x.id].sinHorario = true; st[x.id].marcados = new Set(D.marcas.filter(r => r.persona_id === x.id && r.tipo === 'entrada').map(r => r.fecha)).size;
  }
  const coms = S.com.lista.filter(c => c.requiere_confirmacion && (c => { const f = fechaEn(miTz(), new Date(c.creado)); return f >= D.desde && f <= D.hasta; })(c)).map(c => {
    const dest = destinatarios(c).filter(x => ids.has(x.id));
    return { c, dest, conf: dest.filter(x => leyo(c, x.id)), faltan: dest.filter(x => !leyo(c, x.id)) };
  }).filter(x => x.dest.length);
  for (const x of coms) for (const p of x.faltan) st[p.id].sinConf++;
  const lista = Object.values(st), tot = k => lista.reduce((a, b) => a + b[k], 0);
  const dias = Object.keys(porDia).sort();
  return { lista, tot, porDia, dias, coms };
}
function graficaDias(I) {
  const W = 720, H = 220, L = 30, R = 8, Tp = 12, B = 26, iw = W - L - R, ih = H - Tp - B, ds = I.dias, n = ds.length || 1, bw = iw / n;
  const vals = ds.map(d => I.porDia[d].length), max = Math.max(4, ...vals), paso = max <= 6 ? 1 : max <= 12 ? 2 : 5, top = Math.ceil(max / paso) * paso;
  const yv = v => Tp + ih - (v / top) * ih;
  let g = '<g class="grid">'; for (let v = 0; v <= top; v += paso) g += `<line x1="${L}" x2="${W - R}" y1="${yv(v)}" y2="${yv(v)}"/><text x="${L - 8}" y="${yv(v) + 4}" text-anchor="end">${v}</text>`; g += '</g>';
  const barras = ds.map((d, i) => {
    const v = vals[i], x = L + i * bw, w = Math.max(2, bw - 2), h = ih * v / top, yy = Tp + ih - h, r = Math.min(4, h, w / 2);
    const path = v ? `M${x + 1},${Tp + ih} V${yy + r} Q${x + 1},${yy} ${x + 1 + r},${yy} H${x + 1 + w - r} Q${x + 1 + w},${yy} ${x + 1 + w},${yy + r} V${Tp + ih} Z` : '';
    // Etiqueta el primer día y cada lunes; si cambia el mes, se agrega el mes ("1 nov").
    const lbl = new Date(d + 'T12:00:00Z').getUTCDay() === 1 || i === 0, nuevoMes = i === 0 || ds[i - 1].slice(0, 7) !== d.slice(0, 7);
    return `<g data-dia="${d}"><rect class="hit" x="${x}" y="${Tp}" width="${bw}" height="${ih}"/>${v ? `<path class="bar" d="${path}"/>` : ''}${lbl || nuevoMes ? `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${nuevoMes && i > 0 ? fechaMes(d) : Number(d.slice(8))}</text>` : ''}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Llegadas tarde por día">${g}<line x1="${L}" x2="${W - R}" y1="${Tp + ih}" y2="${Tp + ih}" stroke="var(--blue-200)"/>${barras}</svg>`;
}
function informesView() {
  const D = S.inf.datos; if (!D) return '<div class="cargando">Cargando el informe…</div>';
  const I = calcularInforme(), L = I.lista, mes = periodo().titulo;
  const dias = I.tot('dias'), tardes = I.tot('tardes'), punt = dias ? Math.round((1 - tardes / dias) * 1000) / 10 : 0;
  const pc = x => x.dias ? Math.round((1 - x.tardes / x.dias) * 100) : 0, pcCls = v => v >= meta() ? 'ok' : v >= meta() - 10 ? 'warn' : 'bad';
  const opt = (arr, v) => arr.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const filtros = `<div class="filters">
    <div class="field"><label for="iMes">Período</label><select id="iMes">${opt([...mesesDisponibles().map(k => [k, nombreMes(k).replace(/^./, c => c.toUpperCase())]), ['rango', 'Rango de fechas…']], S.inf.mes)}</select></div>
    <div class="field"><label for="iDesde">Desde</label><input type="date" id="iDesde" value="${periodo().desde}" max="${fechaEn(miTz())}"></div>
    <div class="field"><label for="iHasta">Hasta</label><input type="date" id="iHasta" value="${periodo().hasta}"></div>
    ${esGerencia() ? `<div class="field"><label for="iSede">Sede</label><select id="iSede">${opt([[0, 'Las dos sedes'], ...S.sedes.map(x => [x.id, x.nombre])], S.inf.sede)}</select></div>`
      : `<div class="field"><label>Sede</label><select disabled><option>${esc(sede(P().sede_id).nombre)}</option></select></div>`}
    <div class="field"><label for="iArea">Área</label><select id="iArea">${opt([[0, 'Todas'], ...S.areas.map(a => [a.id, a.nombre])], S.inf.area)}</select></div>
    <span style="flex:1"></span><button class="btn ghost" type="button" data-accion="exportar" ${L.length ? '' : 'disabled'}>${ico('file')} Exportar a Excel</button></div>`;
  const head = `<div class="hello"><div><div class="eyebrow">Intranet · informes de asistencia</div><h1>Asistencia ${S.inf.mes === 'rango' ? 'del' : 'de'} <em>${esc(mes)}</em></h1>
    <p>${S.inf.sede ? `Sede ${esc(sede(S.inf.sede).nombre)}` : 'Las dos sedes'}${S.inf.area ? ` · ${esc(area(S.inf.area).nombre)}` : ''}, comparado con la malla de cada día. Solo cuentan los días ya cerrados.</p></div></div>`;
  if (!I.dias.length && !I.coms.length) return head + filtros + `<div class="card vacio">No hay jornadas programadas en la malla para ese período todavía. El informe se llena a medida que las directoras publican la malla y el equipo marca.</div>`;
  const kpi = (c, v, l, sub, i) => `<div class="card kpi"><span class="sq ${c}">${ico(i)}</span><div><b class="num">${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  const rk = L.filter(x => x.tardes).sort((a, b) => b.minT - a.minT || b.tardes - a.tardes).slice(0, 8), maxR = rk.length ? rk[0].minT : 1;
  const sel = L.find(x => x.p.id === S.inf.sel);
  const orden = L.slice().sort((a, b) => S.inf.orden === 'punt' ? pc(a) - pc(b) : b[S.inf.orden] - a[S.inf.orden]);
  const th = (k, l) => `<th class="n sortable" data-orden="${k}" aria-sort="${S.inf.orden === k ? 'descending' : 'none'}">${l}${S.inf.orden === k ? ' ↓' : ''}</th>`;
  const totD = I.coms.reduce((a, x) => a + x.dest.length, 0), totC = I.coms.reduce((a, x) => a + x.conf.length, 0);
  return head + filtros + `
    <div class="kpis six">
      <div class="card kpi hero"><div style="display:flex;gap:14px;align-items:center"><span class="sq ${pcCls(punt)}">${ico('check')}</span><span class="lbl">Puntualidad del equipo</span></div>
        <div><b class="num">${punt} %</b><small>${dias - tardes} de ${dias} jornadas marcadas empezaron a tiempo</small></div>
        <div class="meter" aria-hidden="true"><div class="track2"><i style="width:${punt}%;background:var(--${pcCls(punt) === 'ok' ? 'ok' : pcCls(punt) === 'warn' ? 'teal' : 'bad'})"></i></div><div class="scale"><span>0 %</span><span>Meta ${meta()} %</span><span>100 %</span></div></div></div>
      ${kpi('warn', tardes, 'Llegadas tarde', `${I.tot('minT')} min de retraso en total`, 'clock')}
      ${kpi('warn', I.tot('almL'), 'Almuerzos largos', `Más de ${tol().almuerzo} min sobre lo permitido`, 'lunch')}
      ${kpi('warn', I.tot('temp'), 'Salidas antes de hora', '', 'out')}
      ${kpi('bad', I.tot('aus'), 'Jornadas sin marcar', 'Programadas en la malla', 'x')}
      ${kpi('mute', I.tot('just'), 'Ausencias con permiso', 'Vacaciones, permisos e incapacidades aprobadas', 'plane')}
      ${kpi('mute', horasTxt(I.tot('extra')), 'Horas extra', 'Salidas 30 min o más después', 'moon')}
    </div>
    <div class="grid-rep">
      <section class="card chartbox"><h3>Llegadas tarde por día</h3><div class="sub">Pasa el cursor sobre un día para ver quién llegó tarde.</div>
        <div class="chart" id="chartDias">${I.dias.length ? graficaDias(I) : '<p class="hint">Sin días cerrados con horario.</p>'}</div><div class="tip" id="tip" hidden></div></section>
      <section class="card rankbox"><h3>¿Quién llegó más tarde?</h3><div class="sub">Minutos de retraso acumulados en el período. Toca un nombre para ver el detalle.</div>
        <div class="rank">${rk.length ? rk.map((x, i) => `<button type="button" data-selinf="${x.p.id}" class="${S.inf.sel === x.p.id ? 'sel' : ''}"><span class="pos">${i + 1}</span><span class="nm">${esc(x.p.nombre)}</span>
          <span class="track"><span class="fill" style="display:block;width:${Math.max(3, x.minT / maxR * 100)}%"></span></span><span class="val">${x.minT} min · ${x.tardes} ${x.tardes === 1 ? 'vez' : 'veces'}</span></button>`).join('')
          : '<p class="hint">Nadie llegó tarde este mes.</p>'}</div></section></div>
    ${sel ? `<section class="card detail"><div class="sec-h" style="margin:0"><h3 style="font-size:18px">${esc(sel.p.nombre)} · ${esc(mes)}</h3><button type="button" class="link" data-selinf="">Cerrar detalle</button></div>
      <div class="hint">${sel.dias} jornadas · ${sel.tardes} llegadas tarde · ${sel.almL} almuerzos largos · ${sel.temp} salidas antes · ${sel.aus} sin marcar · ${sel.just} con permiso · ${sel.sinConf} comunicados sin confirmar</div>
      <div class="days">${sel.detalle.length ? sel.detalle.sort((a, b) => a.f < b.f ? -1 : 1).map(d => `<span class="chip ${d.cls}">${esc(fechaCorta(d.f))} · ${esc(d.txt)}</span>`).join('') : '<span class="chip ok">Sin novedades en el mes</span>'}</div></section>` : ''}
    <section style="margin-top:28px"><div class="sec-h"><h2>Confirmación de comunicados</h2><span class="hint">${I.coms.length ? `${totD ? Math.round(totC / totD * 100) : 100} % confirmados · ${totD - totC} pendientes en ${esc(mes)}` : ''}</span></div>
      ${I.coms.length ? `<div class="card tablewrap"><table class="lect"><thead><tr><th>Comunicado</th><th>Confirmaron</th><th>Faltan por confirmar</th></tr></thead><tbody>
        ${I.coms.map(x => `<tr><td class="tit"><b>${esc(x.c.titulo)}</b><span class="hint">${esc(cuando(x.c.creado))} · Para: ${esc(paraTexto(x.c))}</span></td>
          <td><span class="num" style="font-weight:600;color:var(--navy)">${x.conf.length} de ${x.dest.length}</span><div class="bar" style="margin-top:6px"><span style="width:${Math.round(x.conf.length / x.dest.length * 100)}%"></span></div></td>
          <td>${x.faltan.length ? `<div class="falt">${x.faltan.map(p => `<span class="chip warn">${esc(p.nombre)}</span>`).join('')}</div>` : '<span class="chip ok">Todos confirmaron</span>'}</td></tr>`).join('')}</tbody></table></div>`
        : `<div class="card vacio">En ese período no hubo comunicados con confirmación de lectura para este grupo.</div>`}</section>
    <section style="margin-top:28px"><div class="sec-h"><h2>Detalle por persona</h2><span class="hint">Solo aparecen quienes tienen turnos en la malla del mes · toca una columna para ordenar o una fila para ver sus días</span></div>
      <div class="card tablewrap"><table><thead><tr><th>Persona</th><th class="n">Jornadas</th>${th('tardes', 'Llegadas tarde')}${th('minT', 'Min. tarde')}<th class="n">Promedio</th>${th('almL', 'Almuerzos largos')}${th('temp', 'Salidas antes')}${th('extra', 'Horas extra')}${th('aus', 'Sin marcar')}${th('just', 'Con permiso')}${th('sinConf', 'Comunicados sin confirmar')}${th('punt', 'Puntualidad')}</tr></thead><tbody>
        ${orden.map(x => `<tr class="clickable ${S.inf.sel === x.p.id ? 'hl' : ''}" data-selinf="${x.p.id}"><td><div class="person"><div class="avatar soft">${initials(x.p.nombre)}</div><div><b>${esc(x.p.nombre)}</b><small>${esc(area(x.p.area_id).nombre)} · ${esc(sede(x.p.sede_id).nombre)}</small></div></div></td>
          <td class="n">${x.sinHorario ? `<span class="chip warn" title="No tiene horario fijo asignado: no se puede medir la puntualidad. Asígnale horario en Malla.">Sin horario · marcó ${x.marcados} día${x.marcados === 1 ? '' : 's'}</span>` : x.dias}</td><td class="n">${x.tardes}</td><td class="n">${x.minT}</td><td class="n">${x.tardes ? Math.round(x.minT / x.tardes) : 0}</td><td class="n">${x.almL}</td><td class="n">${x.temp}</td>
          <td class="n">${horasTxt(x.extra)}</td><td class="n">${x.aus}</td><td class="n">${x.just}</td><td class="n">${x.sinConf ? `<span class="chip warn">${x.sinConf}</span>` : '0'}</td>
          <td class="n"><span class="chip ${x.dias ? pcCls(pc(x)) : 'mute'}">${x.dias ? pc(x) + ' %' : '—'}</span></td></tr>`).join('') || '<tr><td colspan="12" class="vacio">No hay personas en este grupo.</td></tr>'}
      </tbody></table></div></section>`;
}
// Descarga de asistencia por rango de fechas: una fila por persona y por día, para TODAS las personas que
// cuentan en asistencia (activas, o inactivas con datos en el rango), tengan o no horario fijo.
function exportarAsistenciaView() {
  const E = S.asisExp, hoyR = fechaEn(miTz()), mes = hoyR.slice(0, 8) + '01', mesAnt = sumarDias(mes, -1).slice(0, 8) + '01';
  return `<form class="card compose" id="fExpAsis" novalidate style="margin-bottom:18px"><div class="sec-h" style="margin:0"><h2 style="font-size:20px">Exportar asistencia a Excel</h2><button type="button" class="link" data-accion="cerrarExpAsis">Cerrar</button></div>
    <p class="hint" style="margin:0">Una fila por persona y por día, con turno, horas marcadas, estado y novedades. Incluye a todos los colaboradores, tengan o no horario asignado.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div class="field"><label for="expDesde">Desde</label><input type="date" id="expDesde" value="${E.desde}" max="${hoyR}" required></div>
      <div class="field"><label for="expHasta">Hasta</label><input type="date" id="expHasta" value="${E.hasta}" max="${hoyR}" required></div>
      <button type="button" class="btn ghost sm" data-exprango="${mes}|${hoyR}">Este mes</button>
      <button type="button" class="btn ghost sm" data-exprango="${mesAnt}|${sumarDias(mes, -1)}">Mes pasado</button>
      <button class="btn teal" type="submit">${ico('file')} Descargar</button></div>
    ${E.resultado ? `<div class="${E.resultado.ok ? 'ok-box' : 'err'}" role="status">${esc(E.resultado.msg)}</div>` : ''}</form>`;
}
async function exportarAsistencia(desde, hasta) {
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  const dias = []; for (let f = desde; f <= hasta; f = sumarDias(f, 1)) dias.push(f);
  if (dias.length > 370) throw new Error('El rango puede ser de máximo un año.');
  const [malla, marcas, ausR, permR] = await Promise.all([
    mallaEfectiva(desde, hasta),
    todas(() => sb.from('marcas').select('persona_id,fecha,tipo,hora').gte('fecha', desde).lte('fecha', hasta).order('fecha').order('persona_id').order('tipo')),
    sb.rpc('ausencias_aprobadas', { p_desde: desde, p_hasta: hasta }),
    sb.rpc('permisos_por_horas', { p_desde: desde, p_hasta: hasta })
  ]);
  const A = { malla, marcas, ausencias: ausR.data || [], permisos: (permR && permR.data) || [] };
  const tieneDatos = x => malla.some(r => r.persona_id === x.id) || marcas.some(r => r.persona_id === x.id);
  const gente = S.personas.filter(x => lideraSede(x.sede_id) && marcaAsistencia(x, malla) && (x.activo || tieneDatos(x)))
    .sort((a, b) => a.sede_id - b.sede_id || area(a.area_id).nombre.localeCompare(area(b.area_id).nombre) || a.nombre.localeCompare(b.nombre));
  const fmt = v => v == null ? '' : `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
  const NDIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const filas = [['Fecha', 'Día', 'Persona', 'Correo', 'Sede', 'Área', 'Turno', 'Horario', 'Entrada', 'Sale a almorzar', 'Regresa', 'Salida', 'Estado', 'Novedades', 'Observación']];
  const sinHorario = gente.filter(x => !malla.some(r => r.persona_id === x.id));
  for (const x of gente) for (const f of dias) {
    const { t, m, est } = estadoEn(x, f, A);
    const nov = PASOS.map(p => m[p.k] != null ? evaluar(p.k, m[p.k], t, m) : null).filter(ev => ev && (ev[0] === 'warn' || ev[0] === 'info')).map(ev => ev[1]).join(' · ');
    const { pm } = estadoEn(x, f, A);
    const obs = [!x.activo ? 'Cuenta desactivada' : '', sinHorario.includes(x) ? 'Sin horario fijo asignado' : '', pm ? permisoTxt(pm) + ' (horario ajustado)' : ''].filter(Boolean).join(' · ');
    filas.push([f, NDIA[new Date(f + 'T12:00:00Z').getUTCDay()], x.nombre, x.correo, sede(x.sede_id).nombre, area(x.area_id).nombre, t ? t.nombre : 'Sin turno',
      t && t.entrada ? `${hhmm(t.entrada)}–${hhmm(t.salida)}` : '', ...PASOS.map(p => fmt(m[p.k])), est[1], nov, obs]);
  }
  // Verificación: cada persona debe tener exactamente una fila por día del rango, y toda marca del rango
  // de alguien que no está en la lista se reporta (no debería pasar).
  const esperadas = gente.length * dias.length, generadas = filas.length - 1;
  const fuera = [...new Set(marcas.map(r => r.persona_id))].filter(id => !gente.some(x => x.id === id)).map(id => persona(id)).filter(Boolean)
    .filter(x => lideraSede(x.sede_id));
  if (generadas !== esperadas) throw new Error(`La verificación falló: se esperaban ${esperadas} filas y salieron ${generadas}. No se descargó el archivo.`);
  const csv = '﻿' + filas.map(f => f.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = desde === hasta ? `asistencia-${desde}.csv` : `asistencia-${desde}-a-${hasta}.csv`; document.body.appendChild(a); a.click(); a.remove();
  return { personas: gente.length, dias: dias.length, filas: generadas, sinHorario, fuera };
}
function exportarInforme() {
  const I = calcularInforme(), pc = x => x.dias ? Math.round((1 - x.tardes / x.dias) * 100) : '';
  const filas = [['Persona', 'Correo', 'Sede', 'Área', 'Jornadas', 'Llegadas tarde', 'Minutos tarde', 'Promedio tarde (min)', 'Almuerzos largos', 'Salidas antes', 'Horas extra (min)', 'Sin marcar', 'Con permiso', 'Comunicados sin confirmar', 'Puntualidad %', 'Observación'],
    ...I.lista.map(x => [x.p.nombre, x.p.correo, sede(x.p.sede_id).nombre, area(x.p.area_id).nombre, x.dias, x.tardes, x.minT, x.tardes ? Math.round(x.minT / x.tardes) : 0, x.almL, x.temp, x.extra, x.aus, x.just, x.sinConf, pc(x),
      x.sinHorario ? `Sin horario fijo asignado: marcó entrada ${x.marcados} día(s), no se mide puntualidad` : !x.p.activo ? 'Cuenta desactivada' : ''])];
  const csv = '﻿' + filas.map(f => f.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `asistencia-${periodo().clave}${S.inf.sede ? '-' + slug(sede(S.inf.sede).nombre) : ''}.csv`; document.body.appendChild(a); a.click(); a.remove();
  toast('Informe descargado. Ábrelo con Excel.');
}

/* ── Equipo: cuentas (administración) ── */
function claveTemporal() {
  const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = new Uint32Array(10); crypto.getRandomValues(r);
  return Array.from(r, n => a[n % a.length]).join('');
}
function equipoView() {
  const nueva = S.equipo.claveNueva;
  const filtro = S.equipo.filtro.trim().toLowerCase();
  const lista = S.personas.filter(x => !filtro || `${x.nombre} ${x.correo}`.toLowerCase().includes(filtro));
  const opt = (arr, v) => arr.map(o => `<option value="${o.id}" ${o.id === v ? 'selected' : ''}>${esc(o.nombre)}</option>`).join('');
  return `<div class="hello"><div><div class="eyebrow">Intranet · administración</div><h1>Cuentas del <em>equipo</em></h1>
      <p>Crea las cuentas con el correo corporativo de cada persona. Le entregas una contraseña temporal y, al entrar por primera vez, la intranet le pide crear la suya.</p></div></div>
    ${nueva ? `<div class="card" style="padding:18px 20px;margin-bottom:24px;display:grid;gap:10px;border-color:var(--teal)">
      <b style="color:var(--navy);font-family:var(--f-display);font-size:17px">${esc(nueva.titulo)}</b>
      <span style="font-size:14px;color:var(--ink-2)">Entrégale estos datos a <b>${esc(nueva.nombre)}</b> en persona o por un canal privado. Esta contraseña no se vuelve a mostrar.</span>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><span class="hint">Usuario</span><span class="clave">${esc(nueva.correo)}</span><span class="hint">Contraseña temporal</span><span class="clave">${esc(nueva.clave)}</span>
      <button class="btn ghost sm" type="button" data-copiar="${esc(`Intranet Wakanda\nUsuario: ${nueva.correo}\nContraseña temporal: ${nueva.clave}`)}">${ico('copy')} Copiar</button>
      <button class="btn ghost sm" type="button" data-accion="ocultarClave">Listo</button></div></div>` : ''}
    <section style="margin-bottom:28px"><div class="sec-h"><h2>Crear cuenta</h2></div>
      <form class="card compose" id="fCuenta" novalidate><div class="form-grid">
        <div class="field"><label for="nNombre">Nombre completo</label><input id="nNombre" required placeholder="Ej.: Laura Méndez"></div>
        <div class="field"><label for="nCorreo">Correo corporativo</label><input id="nCorreo" type="email" required placeholder="nombre@wakandatravel.com.co"></div>
        <div class="field"><label for="nSede">Sede</label><select id="nSede">${opt(S.sedes, P().sede_id)}</select></div>
        <div class="field"><label for="nArea">Área</label><select id="nArea">${opt(S.areas, null)}</select></div>
        <div class="field"><label for="nRol">Rol</label><select id="nRol" ${P().es_admin ? '' : 'disabled'}><option value="colaborador">Colaborador</option>${P().es_admin ? '<option value="supervisor">Supervisor (crea cuentas)</option><option value="directora">Directora de operaciones</option><option value="gerente">Gerente</option>' : ''}</select>${P().es_admin ? '' : '<span class="hint">Las cuentas de supervisores, directoras y gerentes las crea la administración.</span>'}</div>
      </div><div><button class="btn teal" type="submit">${ico('plus')} Crear cuenta</button></div></form></section>
    <section><div class="sec-h"><h2>Personas <span class="hint num">(${S.personas.filter(x => x.activo).length} activas)</span></h2>
      <div class="search" style="flex:0 1 260px"><input id="eFiltro" type="search" placeholder="Buscar por nombre o correo" value="${esc(S.equipo.filtro)}" aria-label="Buscar personas" style="padding-left:14px"></div></div>
      <div class="card tablewrap"><table class="perm"><thead><tr><th>Persona</th><th>Sede</th><th>Área</th><th>Rol</th><th>Estado</th><th></th></tr></thead><tbody>
      ${lista.map(x => { const yo = x.id === P().id, ed = puedeTocarCuenta(x); return `<tr class="${x.activo ? '' : 'inactivo'}"><td>${S.equipo.editando === x.id
          ? `<form class="editar-persona" data-editarpersona="${x.id}" novalidate><input name="nombre" value="${esc(x.nombre)}" aria-label="Nombre completo" required><input name="correo" type="email" value="${esc(x.correo)}" aria-label="Correo corporativo" required>
             <span><button class="btn sm teal" type="submit">Guardar</button> <button class="btn ghost sm" type="button" data-accion="cancelarEdicion">Cancelar</button></span></form>`
          : `<div class="person"><div class="avatar soft">${initials(x.nombre)}</div><div><b>${esc(x.nombre)}</b><small>${esc(x.correo)}</small></div></div>`}</td>
        <td><select data-perfil="${x.id}|sede_id" aria-label="Sede de ${esc(x.nombre)}" ${ed ? '' : 'disabled'}>${opt(S.sedes, x.sede_id)}</select></td>
        <td><select data-perfil="${x.id}|area_id" aria-label="Área de ${esc(x.nombre)}" ${ed || (yo && P().es_admin) ? '' : 'disabled'}>${opt(S.areas, x.area_id)}</select></td>
        <td><select data-perfil="${x.id}|rol" aria-label="Rol de ${esc(x.nombre)}" ${!yo && P().es_admin ? '' : 'disabled'}>${Object.entries(ROLES).map(([r, l]) => `<option value="${r}" ${x.rol === r ? 'selected' : ''}>${l}</option>`).join('')}</select>${x.es_admin ? '<div class="hint">Administración</div>' : x.rol === 'supervisor' ? '<div class="hint">Crea cuentas</div>' : ''}</td>
        <td><span class="chip ${x.activo ? 'ok' : 'mute'}">${x.activo ? 'Activa' : 'Desactivada'}</span>
          <label class="check marca-j" title="Apágalo para quien no marca horario (por ejemplo, trabaja en la calle): no aparece en asistencia ni en los indicadores."><input type="checkbox" data-marcajornada="${x.id}" ${x.marca_jornada !== false ? 'checked' : ''} ${ed || (yo && P().es_admin) ? '' : 'disabled'}> Marca jornada</label></td>
        <td class="acc">${yo ? '<span class="hint">Tu cuenta</span>' : !ed ? '<span class="hint">Solo administración</span>' : `<button class="btn ghost sm" type="button" data-editar-persona="${x.id}">Editar</button>
          <button class="btn ghost sm" type="button" data-restablecer="${x.id}">Nueva contraseña</button>
          <button class="btn sm ${x.activo ? 'danger' : 'ghost'}" type="button" data-activar="${x.id}|${x.activo ? 'desactivar' : 'reactivar'}">${x.activo ? 'Desactivar' : 'Reactivar'}</button>
          ${x.es_admin ? '' : `<button class="btn sm danger" type="button" data-eliminar="${x.id}" title="Solo para cuentas sin historial, por ejemplo creadas por error">${ico('trash')} Eliminar definitivamente</button>`}`}</td></tr>`; }).join('')}
      </tbody></table></div></section>`;
}
async function funcionCuentas(cuerpo) {
  const { data, error } = await sb.functions.invoke('crear-usuario', { body: cuerpo });
  if (error) { let m = error.message; try { const j = await error.context.json(); m = j.error || m; } catch (_) {} throw new Error(m); }
  if (data && data.error) throw new Error(data.error);
  return data;
}
async function recargarPersonas() { S.personas = await q(sb.from('perfiles').select('id,nombre,correo,sede_id,area_id,rol,es_admin,activo,marca_jornada').order('nombre')); }

/* ── Proyectos: tablero tipo kanban (solo gerencia) ── */
// Cuántas tarjetas tiene la persona (para mostrar Mis tareas) y cuántas están vencidas (alerta roja).
// A la gerencia le cuentan las vencidas de todos los proyectos activos; a los demás, solo las suyas.
async function contarTareas() {
  try {
    if (esGerencia()) {
      const [ts, ps] = await Promise.all([q(sb.from('tareas').select('id,proyecto_id').lt('fecha_limite', fechaEn(miTz())).neq('columna', 'hecho')), q(sb.from('proyectos').select('id').eq('archivado', true))]);
      S.pj.vencidas = ts.filter(t => !ps.some(p => p.id === t.proyecto_id)).length;
    } else {
      const ts = await q(sb.from('tareas').select('id,columna,fecha_limite,asignacion_vista').eq('responsable_id', P().id));
      S.pj.tengo = ts.length > 0; S.pj.vencidas = ts.filter(vencida).length; S.pj.nuevas = ts.filter(t => !t.asignacion_vista).length;
    }
  } catch (_) { /* si falla, la intranet sigue funcionando sin la alerta */ }
  try { S.pj.sinLeer = Object.fromEntries((await q(sb.rpc('comentarios_sin_leer'))).map(r => [r.tarea_id, r.sin_leer])); } catch (_) {}
}
const comentariosNuevos = () => Object.values(S.pj.sinLeer).reduce((a, n) => a + n, 0);
function alertaComentarios(conBoton = true) {
  const n = comentariosNuevos(); if (!n) return '';
  const tareas = Object.values(S.pj.sinLeer).filter(Boolean).length;
  return `<div class="alerta coment" role="status"><span class="sq">${ico('mega')}</span><div><b>Tienes ${n === 1 ? 'un comentario nuevo' : `${n} comentarios nuevos`} en ${tareas === 1 ? 'una tarea' : `${tareas} tareas`}</b>
    <span>${conBoton ? 'Revísalo y actualiza la tarea si hace falta.' : 'Las tarjetas con comentarios nuevos tienen la marca azul. Ábrelas para leerlos.'}</span></div>
    ${conBoton ? `<button type="button" class="btn sm" style="background:#2f6fb5;color:#fff" data-view="proyectos">${esGerencia() ? 'Ver proyectos' : 'Ver mis tareas'}</button>` : ''}</div>`;
}
function alertaVencidas(conBoton = true) {
  const n = S.pj.vencidas; if (!n || (!esGerencia() && !S.pj.tengo)) return '';
  const ger = esGerencia();
  return `<div class="alerta roja" role="alert"><span class="sq">${ico('alert')}</span><div><b>${ger ? `Hay ${n} ${n === 1 ? 'actividad vencida' : 'actividades vencidas'} en los proyectos` : `Tienes ${n} ${n === 1 ? 'tarea vencida' : 'tareas vencidas'}`}</b>
    <span>${ger ? 'Su fecha límite ya pasó y todavía no están en Hecho. Aparecen con borde rojo en el tablero.' : 'Su fecha límite ya pasó. Actualiza el avance o escribe en el seguimiento qué falta y cuándo quedará lista.'}</span></div>
    ${conBoton ? `<button type="button" class="btn sm danger" data-view="proyectos">${ger ? 'Ver proyectos' : 'Ver mis tareas'}</button>` : ''}</div>`;
}
function alertaNuevas(conBoton = true) {
  const n = esGerencia() ? 0 : S.pj.nuevas; if (!n) return '';
  return `<div class="alerta nueva" role="status"><span class="sq">${ico('target')}</span><div><b>Tienes ${n === 1 ? 'una tarea nueva asignada' : `${n} tareas nuevas asignadas`}</b>
    <span>La gerencia te asignó ${n === 1 ? 'una actividad' : 'actividades'} de un proyecto. Ábrela${n === 1 ? '' : 's'} para ver el detalle, la fecha límite y lo que hay que hacer.</span></div>
    ${conBoton ? `<button type="button" class="btn sm teal" data-view="proyectos">Ver mis tareas</button>` : ''}</div>`;
}
const COLUMNAS = [['pendiente', 'Por hacer'], ['en_curso', 'En curso'], ['revision', 'En revisión'], ['hecho', 'Hecho']];
const PRIORIDAD = { alta: ['bad', 'Alta'], media: ['warn', 'Media'], baja: ['mute', 'Baja'] };
const COLORES_PJ = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9'];
const avanceTarea = t => t.columna === 'hecho' ? 100 : (t.avance || 0);
const tareasDe = pid => S.pj.tareas.filter(t => t.proyecto_id === pid);
const avanceProyecto = pid => { const ts = tareasDe(pid); return ts.length ? Math.round(ts.reduce((a, t) => a + avanceTarea(t), 0) / ts.length) : 0; };
const vencida = t => t.fecha_limite && t.columna !== 'hecho' && t.fecha_limite < fechaEn(miTz());
const fechaCortaPj = d => d ? `${Number(d.slice(8))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}${d.slice(0, 4) !== fechaEn(miTz()).slice(0, 4) ? ' ' + d.slice(0, 4) : ''}` : '';
const barraAvance = (v, grande) => `<div class="pj-barra ${grande ? 'grande' : ''}" role="progressbar" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="100"><span style="width:${v}%"></span></div>`;
// Responsable: una persona de la intranet (responsable_id) o alguien externo (responsable_externo, texto libre).
const respNombre = x => { const r = persona(x.responsable_id); return r ? r.nombre : x.responsable_externo ? x.responsable_externo : ''; };
const respTxt = x => { const r = persona(x.responsable_id); return r ? esc(r.nombre) : x.responsable_externo ? `${esc(x.responsable_externo)} <span class="chip mute">externo</span>` : ''; };
const respAvatar = x => { const n = respNombre(x); return n ? `<span class="avatar soft ${x.responsable_id ? '' : 'ext'}" title="${esc(n)}${x.responsable_id ? '' : ' (externo)'}">${initials(n)}</span>` : ''; };
const opcionesResp = (x, editandoExt) => { const ext = editandoExt || (!x.responsable_id && x.responsable_externo); return opcionesPersonas(ext ? '__ext' : x.responsable_id) + `<option value="__ext" ${ext ? 'selected' : ''}>Externo (escribir nombre)…</option>`; };
const opcionesPersonas = (sel, vacio = 'Sin responsable') => `<option value="">${vacio}</option>` + S.personas.filter(x => x.activo || x.id === sel).map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');

async function cargarProyectos() {
  const [lista, tareas] = await Promise.all([
    q(sb.from('proyectos').select('*').order('archivado').order('orden').order('id')),
    todas(() => sb.from('tareas').select('*').order('proyecto_id').order('orden').order('id'))
  ]);
  S.pj.lista = lista; S.pj.tareas = tareas;
  try {
    const [lec, sl] = await Promise.all([q(sb.from('tarea_lecturas').select('tarea_id,visto').eq('persona_id', P().id)), q(sb.rpc('comentarios_sin_leer'))]);
    S.pj.lecturas = Object.fromEntries(lec.map(l => [l.tarea_id, l.visto])); S.pj.sinLeer = Object.fromEntries(sl.map(r => [r.tarea_id, r.sin_leer]));
  } catch (_) {}
  if (!esGerencia()) { S.pj.tengo = tareas.length > 0; S.pj.actual = null; S.pj.vencidas = tareas.filter(vencida).length; S.pj.nuevas = tareas.filter(t => !t.asignacion_vista).length; }
  else S.pj.vencidas = tareas.filter(t => vencida(t) && lista.some(p => p.id === t.proyecto_id && !p.archivado)).length;
  if (S.pj.actual && !lista.some(p => p.id === S.pj.actual)) S.pj.actual = null;
  const ids = !esGerencia() ? tareas.map(t => t.id) : S.pj.actual ? tareasDe(S.pj.actual).map(t => t.id) : [];
  [S.pj.items, S.pj.coms] = ids.length ? await Promise.all([
    q(sb.from('tarea_items').select('*').in('tarea_id', ids).order('orden').order('id')),
    q(sb.from('tarea_comentarios').select('*').in('tarea_id', ids).order('creado'))
  ]) : [[], []];
}
function proyectosView() {
  if (!esGerencia()) return misTareasView() + modalTarjetaView();
  if (!S.pj.actual) return listaProyectosView().replace('<div class="kpis">', `${alertaVencidas(false)}${alertaComentarios(false)}<div class="kpis">`) + modalTarjetaView() + modalProyectoView();
  return (S.pj.actual ? tableroView() : listaProyectosView()) + modalTarjetaView() + modalProyectoView();
}
function listaProyectosView() {
  const visibles = S.pj.lista.filter(p => S.pj.verArch ? p.archivado : !p.archivado);
  const activos = S.pj.lista.filter(p => !p.archivado), tAct = S.pj.tareas.filter(t => activos.some(p => p.id === t.proyecto_id));
  const abiertas = tAct.filter(t => t.columna !== 'hecho').length, venc = tAct.filter(vencida).length;
  const prom = activos.length ? Math.round(activos.reduce((a, p) => a + avanceProyecto(p.id), 0) / activos.length) : 0;
  const kpi = (c, v, l, i) => `<div class="card kpi"><span class="sq ${c}">${ico(i)}</span><div><b class="num">${v}</b><br><span>${l}</span></div></div>`;
  const tarjeta = p => {
    const ts = tareasDe(p.id), av = avanceProyecto(p.id), nv = ts.filter(vencida).length;
    return `<button type="button" class="card pj-card" data-pjabrir="${p.id}"><span class="pj-banda ${p.color}"></span>
      <h3>${esc(p.nombre)}</h3>${p.descripcion ? `<p>${esc(p.descripcion.length > 120 ? p.descripcion.slice(0, 117) + '…' : p.descripcion)}</p>` : ''}
      <div class="pj-meta">${p.fecha_inicio || p.fecha_fin ? `<span>${ico('clock')} ${esc(fechaCortaPj(p.fecha_inicio) || '…')} – ${esc(fechaCortaPj(p.fecha_fin) || '…')}</span>` : ''}${respAvatar(p)}</div>
      <div class="pj-av"><b class="num">${av} %</b>${barraAvance(av)}</div>
      <div class="pj-cuenta">${COLUMNAS.map(([k, l]) => `<span title="${l}">${l}: <b>${ts.filter(t => t.columna === k).length}</b></span>`).join('')}${nv ? `<span class="chip bad">${nv} vencida${nv === 1 ? '' : 's'}</span>` : ''}${(() => { const c = ts.reduce((a, t) => a + (S.pj.sinLeer[t.id] || 0), 0); return c ? `<span class="chip info">${c} comentario${c === 1 ? '' : 's'} nuevo${c === 1 ? '' : 's'}</span>` : ''; })()}</div></button>`;
  };
  const form = S.pj.nuevo ? `<form class="card compose" id="fProyecto" novalidate style="margin-bottom:22px"><div class="form-grid">
      <div class="field" style="grid-column:1/-1"><label for="pjNombre">Nombre del proyecto</label><input id="pjNombre" required maxlength="120" placeholder="Ej.: Lanzamiento de la nueva página web"></div>
      <div class="field" style="grid-column:1/-1"><label for="pjDesc">Descripción u objetivo</label><textarea id="pjDesc" rows="2" placeholder="¿Qué se quiere lograr?"></textarea></div>
      <div class="field"><label for="pjResp">Responsable</label><select id="pjResp">${opcionesPersonas(P().id)}<option value="__ext">Externo (escribir nombre)…</option></select>
        <input id="pjRespExt" hidden maxlength="120" placeholder="Nombre del externo (persona o empresa)" style="margin-top:6px"></div>
      <div class="field"><label for="pjIni">Inicio</label><input id="pjIni" type="date"></div>
      <div class="field"><label for="pjFin">Fecha objetivo</label><input id="pjFin" type="date"></div>
      <div class="field"><span style="font-size:14px;font-weight:600;color:var(--navy)">Color</span><div class="pj-colores">${COLORES_PJ.map((c, i) => `<label class="${c}"><input type="radio" name="pjColor" value="${c}" ${i === S.pj.lista.length % 10 ? 'checked' : ''}><span></span></label>`).join('')}</div></div>
    </div><div style="display:flex;gap:10px"><button class="btn teal" type="submit">${ico('plus')} Crear proyecto</button><button class="btn ghost" type="button" data-accion="pjNuevoCancelar">Cancelar</button></div></form>` : '';
  return `<div class="hello"><div><div class="eyebrow">Intranet · gerencia</div><h1>Proyectos de la <em>agencia</em></h1>
      <p>Organiza cada proyecto en tarjetas, asigna responsables y fechas, y haz seguimiento al avance. Solo la gerencia ve este módulo.</p></div>
      ${S.pj.nuevo ? '' : `<button class="btn teal" type="button" data-accion="pjNuevo">${ico('plus')} Nuevo proyecto</button>`}</div>
    <div class="kpis">${kpi('ok', activos.length, 'Proyectos activos', 'target')}${kpi('info', abiertas, 'Actividades abiertas', 'file')}${kpi('bad', venc, 'Actividades vencidas', 'alert')}${kpi('mute', prom + ' %', 'Avance promedio', 'check')}</div>
    ${form}
    <div class="sec-h"><h2>${S.pj.verArch ? 'Proyectos archivados' : 'Proyectos'}</h2><button type="button" class="link" data-accion="pjVerArch">${S.pj.verArch ? 'Ver activos' : 'Ver archivados'}</button></div>
    ${visibles.length ? `<div class="pj-grid">${visibles.map(tarjeta).join('')}</div>` : `<div class="card vacio">${S.pj.verArch ? 'No hay proyectos archivados.' : 'Todavía no hay proyectos. Toca <b>Nuevo proyecto</b> para crear el primero.'}</div>`}`;
}
function tableroView() {
  const p = S.pj.lista.find(x => x.id === S.pj.actual); if (!p) return '';
  const filtro = norm(S.pj.filtro || ''), fr = S.pj.filtroResp || '';
  const ts = tareasDe(p.id), vis = ts.filter(t => (!filtro || norm(`${t.titulo} ${t.descripcion || ''}`).includes(filtro)) && filtraResp(t, fr));
  const av = avanceProyecto(p.id), nv = ts.filter(vencida).length;
  const externos = [...new Set(ts.filter(t => !t.responsable_id && t.responsable_externo).map(t => t.responsable_externo))].sort();
  const card = t => tarjetaKanban(t, false);
  const col = ([k, l]) => {
    const lista = vis.filter(t => t.columna === k).sort((a, b) => a.orden - b.orden || a.id - b.id);
    return `<section class="kcol" data-columna="${k}"><header><b>${l}</b><span class="num">${ts.filter(t => t.columna === k).length}</span></header>
      <div class="klista">${lista.map(card).join('')}</div>
      ${S.pj.nuevaCol === k ? `<form class="knueva" data-nuevatarjeta="${k}" novalidate><textarea name="titulo" rows="2" placeholder="¿Qué hay que hacer?" required></textarea><span><button class="btn sm teal" type="submit">Agregar</button> <button class="btn ghost sm" type="button" data-accion="pjNuevaCancelar">Cancelar</button></span></form>`
        : `<button type="button" class="kagregar" data-nuevacol="${k}">${ico('plus')} Agregar tarjeta</button>`}</section>`;
  };
  return `<div class="pj-cabeza"><button type="button" class="link" data-accion="pjVolver">‹ Todos los proyectos</button>
      <div class="hello" style="margin-bottom:16px"><div><div class="eyebrow"><span class="pj-punto ${p.color}"></span> Proyecto${p.archivado ? ' · archivado' : ''}</div><h1>${esc(p.nombre)}</h1>
        ${p.descripcion ? `<p>${esc(p.descripcion)}</p>` : ''}
        <p class="hint" style="margin-top:6px">${respNombre(p) ? `Responsable: <b>${respTxt(p)}</b>` : 'Sin responsable'}${p.fecha_inicio || p.fecha_fin ? ` · ${esc(fechaCortaPj(p.fecha_inicio) || '…')} – ${esc(fechaCortaPj(p.fecha_fin) || '…')}` : ''}</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" type="button" data-accion="pjEditar">Editar proyecto</button></div></div></div>
    <div class="pj-resumen card"><div class="pj-av grande"><span>Avance del proyecto</span><b class="num">${av} %</b>${barraAvance(av, true)}</div>
      ${COLUMNAS.map(([k, l]) => `<div><span>${l}</span><b class="num">${ts.filter(t => t.columna === k).length}</b></div>`).join('')}
      <div><span>Vencidas</span><b class="num" style="color:${nv ? 'var(--bad)' : 'inherit'}">${nv}</b></div></div>
    <div class="toolbar" style="margin:16px 0"><div class="search" style="flex:0 1 280px">${ico('search')}<input id="pjFiltro" type="search" placeholder="Buscar tarjeta" value="${esc(S.pj.filtro || '')}" aria-label="Buscar tarjeta"></div>
      <select id="pjFiltroResp" aria-label="Filtrar por responsable"><option value="">Todos los responsables</option>${S.personas.filter(x => ts.some(t => t.responsable_id === x.id)).map(x => `<option value="${x.id}" ${fr === x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}${externos.map(n => `<option value="ext:${esc(n)}" ${fr === 'ext:' + n ? 'selected' : ''}>${esc(n)} (externo)</option>`).join('')}</select>
      <span class="hint">Arrastra las tarjetas entre columnas o ábrelas para ver el detalle.</span></div>
    <div class="kanban">${COLUMNAS.map(col).join('')}</div>`;
}
const filtraResp = (t, fr) => !fr || (fr.startsWith('ext:') ? !t.responsable_id && t.responsable_externo === fr.slice(4) : t.responsable_id === fr);
function tarjetaKanban(t, conProyecto) {
  const it = S.pj.items.filter(i => i.tarea_id === t.id), nc = S.pj.coms.filter(c => c.tarea_id === t.id).length;
  const hechos = it.filter(i => i.hecho).length, pr = PRIORIDAD[t.prioridad] || PRIORIDAD.media, a = avanceTarea(t);
  const pj = conProyecto && S.pj.lista.find(x => x.id === t.proyecto_id);
  return `<button type="button" class="kcard ${vencida(t) ? 'vencida' : ''}" draggable="true" data-arrastrar="${t.id}" data-tarjeta="${t.id}">
      ${pj ? `<span class="kproyecto"><span class="pj-punto ${pj.color}"></span> ${esc(pj.nombre)}${!t.asignacion_vista ? '<span class="chip info" style="margin-left:auto">Nueva</span>' : ''}</span>` : ''}
      <span class="kcard-top"><span class="chip ${pr[0]}">${pr[1]}</span>${t.fecha_limite ? `<span class="kfecha ${vencida(t) ? 'mal' : ''}">${ico('clock')} ${esc(fechaCortaPj(t.fecha_limite))}</span>` : ''}</span>
      <b>${esc(t.titulo)}</b>
      ${a > 0 ? `<span class="kav"><span class="num">${a} %</span>${barraAvance(a)}</span>` : ''}
      <span class="kcard-pie">${it.length ? `<span class="${hechos === it.length ? 'ok' : ''}">${ico('check')} ${hechos}/${it.length}</span>` : ''}${S.pj.sinLeer[t.id] ? `<span class="kcom-nuevo" title="Comentarios nuevos">${ico('mega')} ${S.pj.sinLeer[t.id]} nuevo${S.pj.sinLeer[t.id] === 1 ? '' : 's'}</span>` : nc ? `<span>${ico('mega')} ${nc}</span>` : ''}<span style="flex:1"></span>${conProyecto ? '' : respAvatar(t)}</span></button>`;
}
// Vista para quien no es gerencia: solo las tarjetas que tiene asignadas, de todos los proyectos.
function misTareasView() {
  const fp = Number(S.pj.filtroPj) || 0, ts = S.pj.tareas.filter(t => !fp || t.proyecto_id === fp);
  const abiertas = S.pj.tareas.filter(t => t.columna !== 'hecho').length, venc = S.pj.tareas.filter(vencida).length;
  const col = ([k, l]) => `<section class="kcol" data-columna="${k}"><header><b>${l}</b><span class="num">${ts.filter(t => t.columna === k).length}</span></header>
      <div class="klista">${ts.filter(t => t.columna === k).sort((a, b) => a.orden - b.orden || a.id - b.id).map(t => tarjetaKanban(t, true)).join('') || '<p class="hint" style="margin:4px">—</p>'}</div></section>`;
  return `<div class="hello"><div><div class="eyebrow">Proyectos</div><h1>Mis <em>tareas</em></h1>
      <p>Estas son las actividades de proyectos que la gerencia te asignó. Muévelas de columna, actualiza el avance, marca los pasos y registra el seguimiento.</p></div></div>
    ${alertaVencidas(false)}${alertaNuevas(false)}${alertaComentarios(false)}
    <div class="toolbar" style="margin:0 0 16px"><select id="pjFiltroPj" aria-label="Filtrar por proyecto"><option value="">Todos los proyectos</option>${S.pj.lista.map(p => `<option value="${p.id}" ${fp === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select>
      <span class="hint">${abiertas} abierta${abiertas === 1 ? '' : 's'}${venc ? ` · <b style="color:var(--bad)">${venc} vencida${venc === 1 ? '' : 's'}</b>` : ''} · Arrastra las tarjetas entre columnas o ábrelas para ver el detalle.</span></div>
    ${S.pj.tareas.length ? `<div class="kanban">${COLUMNAS.map(col).join('')}</div>` : '<div class="card vacio">No tienes tareas asignadas en este momento.</div>'}`;
}
function modalTarjetaView() {
  const t = S.pj.tareas.find(x => x.id === S.pj.abierta); if (!t) return '';
  const it = S.pj.items.filter(i => i.tarea_id === t.id), cm = S.pj.coms.filter(c => c.tarea_id === t.id).slice().reverse();
  const hechos = it.filter(i => i.hecho).length, sugerido = it.length ? Math.round(hechos / it.length * 100) : null;
  const sel = (campo, opciones, val) => `<select data-tcampo="${campo}">${opciones.map(([k, l]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const ger = esGerencia(), pj = S.pj.lista.find(x => x.id === t.proyecto_id), ext = S.pj.extEdit === t.id || (!t.responsable_id && t.responsable_externo);
  const dato = (l, v) => `<div class="field"><label>${l}</label><div class="dato">${v || '<span class="hint">—</span>'}</div></div>`;
  return `<div class="modal-fondo" data-cerrarmodal><div class="modal card" role="dialog" aria-modal="true" aria-label="Tarjeta">
    <div class="modal-cabeza"><div style="flex:1;min-width:0">${!ger && pj ? `<div class="eyebrow" style="padding-left:8px"><span class="pj-punto ${pj.color}"></span> ${esc(pj.nombre)}</div>` : ''}${ger ? `<input class="modal-titulo" data-tcampo="titulo" value="${esc(t.titulo)}" aria-label="Título de la tarjeta">` : `<h2 class="modal-titulo" style="border:0">${esc(t.titulo)}</h2>`}</div><button class="btn ghost sm" type="button" data-accion="cerrarModal">Cerrar</button></div>
    <div class="modal-cuerpo"><div class="modal-principal">
      <div class="form-grid">
        <div class="field"><label>Columna</label>${sel('columna', COLUMNAS, t.columna)}</div>
        ${ger ? `<div class="field"><label>Responsable</label><select data-tcampo="responsable_id">${opcionesResp(t, S.pj.extEdit === t.id)}</select>
          ${ext ? `<input data-tcampo="responsable_externo" maxlength="120" placeholder="Nombre del externo (persona o empresa)" value="${esc(t.responsable_externo || '')}" style="margin-top:6px">` : ''}</div>
        <div class="field"><label>Prioridad</label>${sel('prioridad', [['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']], t.prioridad)}</div>
        <div class="field"><label>Inicio</label><input type="date" data-tcampo="fecha_inicio" value="${t.fecha_inicio || ''}"></div>
        <div class="field"><label>Fecha límite</label><input type="date" data-tcampo="fecha_limite" value="${t.fecha_limite || ''}"></div>`
        : dato('Responsable', respTxt(t)) + dato('Prioridad', (PRIORIDAD[t.prioridad] || PRIORIDAD.media)[1]) + dato('Inicio', esc(fechaCortaPj(t.fecha_inicio))) + dato('Fecha límite', t.fecha_limite ? `<span style="${vencida(t) ? 'color:var(--bad);font-weight:600' : ''}">${esc(fechaCortaPj(t.fecha_limite))}</span>` : '')}
      </div>
      <div class="field"><label for="tAvance">Avance: <b id="tAvanceTxt">${avanceTarea(t)} %</b>${sugerido != null && sugerido !== avanceTarea(t) ? ` <button type="button" class="link" data-avancesugerido="${sugerido}" style="font-size:13px">usar ${sugerido} % según la lista</button>` : ''}</label>
        <input id="tAvance" type="range" min="0" max="100" step="5" value="${avanceTarea(t)}" data-tcampo="avance" ${t.columna === 'hecho' ? 'disabled' : ''}>${t.columna === 'hecho' ? '<span class="hint">Las tarjetas en Hecho cuentan como 100 %.</span>' : ''}</div>
      ${ger ? `<div class="field"><label>Descripción</label><textarea data-tcampo="descripcion" rows="4" placeholder="Detalles, enlaces, acuerdos…">${esc(t.descripcion || '')}</textarea></div>`
        : t.descripcion ? `<div class="field"><label>Descripción</label><div class="dato" style="white-space:pre-wrap">${esc(t.descripcion)}</div></div>` : ''}
      <div class="field"><label>Lista de pasos ${it.length ? `<span class="hint">${hechos}/${it.length}</span>` : ''}</label>
        <div class="checklist">${it.map(i => `<div class="ck ${i.hecho ? 'hecho' : ''}"><label><input type="checkbox" data-item="${i.id}" ${i.hecho ? 'checked' : ''}> <span>${esc(i.texto)}</span></label>${ger ? `<button type="button" class="link" data-borraritem="${i.id}" aria-label="Quitar paso">×</button>` : ''}</div>`).join('')}</div>
        <form id="fItem" class="fila-form" novalidate><input name="texto" placeholder="Agregar un paso" required><button class="btn ghost sm" type="submit">Agregar</button></form></div>
    </div><aside class="modal-lado">
      <b class="lado-titulo">Seguimiento</b>
      <form id="fComentario" novalidate><textarea name="texto" rows="3" placeholder="Escribe un avance, un acuerdo o una novedad" required></textarea><button class="btn sm teal" type="submit">Registrar</button></form>
      <div class="seguimiento">${cm.map(c => { const a = persona(c.autor_id), nuevo = c.autor_id !== P().id && (!S.pj.vistoAntes || c.creado > S.pj.vistoAntes); return `<div class="seg-item ${nuevo ? 'nuevo' : ''}"><span class="avatar soft">${initials(a ? a.nombre : '?')}</span><div><b>${esc(a ? a.nombre : 'Alguien')}</b> <span class="hint">${esc(cuando(c.creado))}</span>${nuevo ? ' <span class="chip info">Nuevo</span>' : ''}<p>${esc(c.texto)}</p></div></div>`; }).join('') || '<p class="hint">Todavía no hay seguimiento en esta tarjeta.</p>'}</div>
      <p class="hint">Creada ${esc(cuando(t.creado))}</p>
      ${ger ? `<button type="button" class="btn sm danger" data-borrartarjeta="${t.id}">${ico('trash')} Eliminar tarjeta</button>` : ''}
    </aside></div></div></div>`;
}
function modalProyectoView() {
  const p = S.pj.editProyecto && S.pj.lista.find(x => x.id === S.pj.editProyecto); if (!p) return '';
  return `<div class="modal-fondo" data-cerrarmodal><div class="modal card pequeno" role="dialog" aria-modal="true" aria-label="Editar proyecto">
    <div class="modal-cabeza"><b style="font-family:var(--f-display);font-size:18px;color:var(--navy)">Editar proyecto</b><button class="btn ghost sm" type="button" data-accion="cerrarModal">Cerrar</button></div>
    <div class="form-grid">
      <div class="field" style="grid-column:1/-1"><label>Nombre</label><input data-pjcampo="nombre" value="${esc(p.nombre)}"></div>
      <div class="field" style="grid-column:1/-1"><label>Descripción u objetivo</label><textarea data-pjcampo="descripcion" rows="3">${esc(p.descripcion || '')}</textarea></div>
      <div class="field"><label>Responsable</label><select data-pjcampo="responsable_id">${opcionesResp(p, S.pj.extEditP === p.id)}</select>
        ${S.pj.extEditP === p.id || (!p.responsable_id && p.responsable_externo) ? `<input data-pjcampo="responsable_externo" maxlength="120" placeholder="Nombre del externo (persona o empresa)" value="${esc(p.responsable_externo || '')}" style="margin-top:6px">` : ''}</div>
      <div class="field"><label>Inicio</label><input type="date" data-pjcampo="fecha_inicio" value="${p.fecha_inicio || ''}"></div>
      <div class="field"><label>Fecha objetivo</label><input type="date" data-pjcampo="fecha_fin" value="${p.fecha_fin || ''}"></div>
      <div class="field"><span style="font-size:14px;font-weight:600;color:var(--navy)">Color</span><div class="pj-colores">${COLORES_PJ.map(c => `<label class="${c}"><input type="radio" name="pjColorEd" data-pjcampo="color" value="${c}" ${c === p.color ? 'checked' : ''}><span></span></label>`).join('')}</div></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px"><button class="btn ghost sm" type="button" data-pjarchivar="${p.id}">${p.archivado ? 'Restaurar proyecto' : 'Archivar proyecto'}</button>
      <button class="btn sm danger" type="button" data-pjborrar="${p.id}">${ico('trash')} Eliminar proyecto</button></div></div></div>`;
}
// Guarda que abrí la tarjeta: sus comentarios dejan de contar como nuevos para mí.
async function marcarLeida(id) {
  const ahora = new Date().toISOString(); S.pj.lecturas[id] = ahora; const habia = S.pj.sinLeer[id]; delete S.pj.sinLeer[id];
  try { await q(sb.from('tarea_lecturas').upsert({ tarea_id: id, persona_id: P().id, visto: ahora }, { onConflict: 'tarea_id,persona_id' })); } catch (_) {}
  if (habia) render();
}
async function pjGuardar(tabla, id, campos) {
  await q(sb.from(tabla).update(campos).eq('id', id));
  await cargarProyectos(); render();
}
// Mueve una tarjeta a una columna; si se suelta sobre otra tarjeta, queda justo antes de ella.
async function pjMover(id, columna, antesDe) {
  const t = S.pj.tareas.find(x => x.id === id); if (!t) return;
  const lista = tareasDe(t.proyecto_id).filter(x => x.columna === columna && x.id !== id).sort((a, b) => a.orden - b.orden || a.id - b.id);
  let orden;
  if (antesDe) { const i = lista.findIndex(x => x.id === antesDe); const prev = lista[i - 1]; orden = prev ? (prev.orden + lista[i].orden) / 2 : lista[i].orden - 1; }
  else orden = lista.length ? lista[lista.length - 1].orden + 1 : 1;
  const campos = { columna, orden, actualizado: new Date().toISOString() };
  if (columna === 'hecho') campos.avance = 100;
  Object.assign(t, campos); render();                  // se ve al instante; luego se confirma con el servidor
  try { await pjGuardar('tareas', id, campos); } catch (err) { toast(errorTexto(err)); await cargarProyectos(); render(); }
}

/* ── Seguridad de la marcación (gerencia) ── */
const controlActivo = k => !!(S.config[k] && S.config[k].activo);
// Llave secreta de este computador (la crea la gerencia al autorizarlo). Si el navegador borra sus datos, se pierde.
const LLAVE = 'wakanda-equipo';
function llaveEquipo() { try { return localStorage.getItem(LLAVE) || null; } catch (_) { return null; } }
// Lo que el servidor dirá si se intenta marcar desde aquí (para avisar antes; la decisión final es del servidor).
function motivoLocal() {
  const c = S.conexion; if (!c) return null;
  if (c.validar_ip && !c.red_oficina) return 'Solo puedes marcar conectado a la red (Wi-Fi o cable) de la oficina.';
  if (c.validar_equipo && !c.equipo) return 'Solo se puede marcar desde un computador autorizado de la oficina, no desde el celular ni desde otro equipo.';
  return null;
}
async function cargarOficina() {
  const [con, sedes, ips, equipos, bloqueos, conf, cambios] = await Promise.all([
    q(sb.rpc('mi_conexion', { p_llave: llaveEquipo() })),
    q(sb.from('sedes').select('id,nombre,ips_oficina').order('id')),
    q(sb.rpc('ips_recientes', { p_dias: 30 })),
    q(sb.from('equipos_autorizados').select('*').order('nombre')),
    q(sb.from('marcas_bloqueadas').select('*').order('cuando', { ascending: false }).limit(40)),
    q(sb.from('configuracion').select('clave,valor')),
    q(sb.from('ips_cambios').select('*').order('cuando', { ascending: false }).limit(15)).catch(() => [])
  ]);
  S.config = Object.fromEntries(conf.map(c => [c.clave, c.valor]));
  S.ofi = { ...(S.ofi || {}), con, sedes, ips, equipos, bloqueos, cambios };
  if (!S.ofi.sede) S.ofi.sede = P().sede_id;
}
const ipsDe = sid => ((S.ofi.sedes.find(x => x.id === sid) || {}).ips_oficina || []).map(String);
// ¿La IP cae dentro de lo registrado? (IPv4 exacta; IPv6 por los primeros 4 bloques, la red /64 de la oficina)
const ipRegistrada = (ip, sid) => ipsDe(sid).some(r => r === ip || r === ip + '/32' || (r.includes(':') && r.endsWith('/64') && ip.includes(':') && prefijo64(ip) === prefijo64(r.split('/')[0])));
function prefijo64(ip) { const [a, b = ''] = ip.split('::'), A = a ? a.split(':') : [], B = b ? b.split(':') : [], full = [...A, ...Array(8 - A.length - B.length).fill('0'), ...B]; return full.slice(0, 4).map(x => parseInt(x || '0', 16)).join(':'); }
function oficinaView() {
  const O = S.ofi; if (!O) return '<div class="cargando">Cargando…</div>';
  const ipOn = controlActivo('validar_ip'), eqOn = controlActivo('validar_equipo'), miIp = O.con.ip, sedeSel = O.sede;
  const varias = O.sedes.length > 1, miLlave = llaveEquipo();
  const sw = (k, on) => `<label class="switch"><input type="checkbox" data-oficontrol="${k}" ${on ? 'checked' : ''}><span class="tr"></span> ${on ? 'Activado' : 'Apagado'}</label>`;
  const sedeOpts = sel => O.sedes.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');
  const listaIps = O.sedes.map(x => { const l = ipsDe(x.id); return `<div class="ofi-sede">${varias ? `<b>Sede ${esc(x.nombre)}</b>` : ''}
      ${l.length ? l.map(ip => `<div class="ofi-fila"><code>${esc(ip)}</code>${miIp && ip === miIp ? ' <span class="chip ok">tu conexión actual</span>' : ''}<span style="flex:1"></span><button type="button" class="link" data-ofiquitar="${x.id}|${esc(ip)}">Quitar</button></div>`).join('')
        : `<div class="ofi-fila vacia">Sin IP registrada${ipOn ? ': <b style="color:var(--bad)">nadie de esta sede puede marcar</b>' : ''}</div>`}</div>`; }).join('');
  const recientes = O.ips.filter(r => !O.sedes.some(x => ipRegistrada(r.ip, x.id)));
  const bloqRecientes = O.bloqueos.filter(b => Date.now() - Date.parse(b.cuando) < 7 * 864e5);
  // Si varias personas fueron bloqueadas por red desde una misma IP nueva, probablemente cambió la IP de la oficina.
  const porIp = {}; for (const b of bloqRecientes) if (b.motivo.includes('red') && b.ip) (porIp[b.ip] = porIp[b.ip] || new Set()).add(b.persona_id);
  const sospechosa = Object.entries(porIp).filter(([, set]) => set.size >= 3).map(([ip]) => ip)[0];
  return `<div class="hello"><div><div class="eyebrow">Seguridad de la marcación</div><h1>Oficina</h1>
      <p>Decide desde dónde se puede marcar la jornada. Lo más seguro es activar los dos controles: el 1 evita que marquen desde la casa o con datos del celular, y el 2 evita que marquen con el celular aunque esté conectado al Wi-Fi de la oficina.</p></div></div>
    ${(() => { const c = O.cambios.find(x => x.accion === 'agregada' && (x.detalle || '').startsWith('Automática') && Date.now() - Date.parse(x.cuando) < 7 * 864e5);
      return c ? `<div class="alerta nueva" role="status"><span class="sq">${ico('wifi')}</span><div><b>La IP de la oficina cambió y se actualizó sola</b><span>El ${esc(cuando(c.cuando))} se registró <b>${esc(String(c.ip).replace('/32', ''))}</b> para la sede ${esc(sede(c.sede_id).nombre)}. Se detectó porque los computadores ${esc((c.detalle || '').replace('Automática: se conectaron desde ella ', ''))} se conectaron desde ella. No tienes que hacer nada.</span></div></div>` : ''; })()}
    ${sospechosa ? `<div class="alerta roja" role="alert"><span class="sq">${ico('wifi')}</span><div><b>¿Cambió la IP de la oficina?</b><span>${porIp[sospechosa].size} personas intentaron marcar desde <b>${esc(sospechosa)}</b> y fueron bloqueadas. Si esa es la nueva IP de la oficina, regístrala.</span></div>
      <button type="button" class="btn sm danger" data-ofiregip="${esc(sospechosa)}|${sedeSel}">Registrar ${esc(sospechosa)}</button></div>` : ''}

    <section class="card ofi-control"><div class="ofi-cab"><div><div class="eyebrow" style="color:var(--ink-3)">Control 1</div><h2>Solo desde la red de la oficina</h2>
        <p class="hint">${ipOn ? 'Activado: solo se puede marcar desde la IP registrada de la oficina.' : 'Apagado: se puede marcar desde cualquier internet.'}</p></div>${sw('validar_ip', ipOn)}</div>
      <div class="ofi-ahora"><span class="hint">Tu conexión ahora</span><code class="grande">${esc(miIp || 'desconocida')}</code>
        ${miIp && !ipRegistrada(miIp, sedeSel) ? `${varias ? `<select id="ofiSede" aria-label="Sede">${sedeOpts(sedeSel)}</select>` : ''}<button type="button" class="btn sm teal" data-ofiregistrar="1">${ico('plus')} Registrar como IP de la oficina</button>`
          : miIp ? `<span class="chip ok">${ico('check')} Es la IP registrada de la oficina</span>` : ''}</div>
      <p class="hint">Haz esto desde un computador conectado al internet de la oficina. La IP es la dirección pública del internet de la oficina: todos los equipos conectados allí salen con la misma.</p>
      <h3 class="ofi-h">IP registradas</h3>${listaIps}
      <form id="fOfiIp" class="fila-form" novalidate style="margin-top:8px">${varias ? `<select name="sede" aria-label="Sede">${sedeOpts(sedeSel)}</select>` : ''}<input name="ip" placeholder="Agregar otra IP a mano (ej.: 152.202.102.248)" aria-label="IP"><button class="btn ghost sm" type="submit">Agregar</button></form>
      ${recientes.length ? `<h3 class="ofi-h">Otras IP desde las que se marcó (últimos 30 días)</h3>
        <div class="tablewrap"><table><thead><tr><th>IP</th><th class="n">Marcas</th><th class="n">Personas</th><th>Última</th><th></th></tr></thead><tbody>
        ${recientes.slice(0, 12).map(r => { const vieja = O.cambios.some(c => c.accion === 'quitada' && String(c.ip).replace('/32', '') === r.ip);
          return `<tr><td><code>${esc(r.ip)}</code>${vieja ? ' <span class="chip mute">IP anterior de la oficina</span>' : r.personas >= 3 ? ' <span class="chip info">probablemente la oficina</span>' : ' <span class="chip mute">casa o celular</span>'}</td><td class="n">${r.marcas}</td><td class="n">${r.personas}</td><td>${esc(fechaCortaPj(r.ultima))}</td>
          <td>${vieja ? '<span class="hint">Ya no se usa</span>' : `<button type="button" class="link" data-ofiregip="${esc(r.ip)}|${r.sede_id || sedeSel}">Registrar como oficina</button>`}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
      <div class="ofi-auto"><div><b>Actualizar la IP sola</b><p class="hint">Si el proveedor cambia la IP, la intranet registra la nueva cuando dos computadores autorizados se conectan desde ella, y quita la vieja si lleva 3 días sin usarse. Un celular nunca puede cambiarla.${!eqOn ? ' <b style="color:var(--warn)">Funciona solo con el control 2 encendido.</b>' : ''}</p></div>${sw('ip_automatica', controlActivo('ip_automatica'))}</div>
      <div class="notice">${ico('alert')}<div>${controlActivo('ip_automatica') && eqOn ? 'Si el proveedor de internet cambia la IP de la oficina, la intranet la actualiza sola (arriba lo verás en el historial).' : 'Si el proveedor de internet cambia la IP de la oficina, nadie podrá marcar hasta que registres la nueva aquí (la intranet te avisará arriba si ve varios intentos bloqueados desde una IP nueva).'} Lo ideal es pedir al proveedor una <b>IP fija</b>. Ojo: un celular conectado al Wi-Fi de la oficina sale con la misma IP; para evitarlo, activa también el control 2.</div></div>
      ${O.cambios.length ? `<h3 class="ofi-h">Historial de cambios de IP</h3><div class="tablewrap"><table><thead><tr><th>Cuándo</th><th>Sede</th><th>Cambio</th><th>IP</th><th>Detalle</th></tr></thead><tbody>
        ${O.cambios.map(c => `<tr><td>${esc(cuando(c.cuando))}</td><td>${esc(sede(c.sede_id).nombre)}</td><td><span class="chip ${c.accion === 'agregada' ? 'ok' : 'mute'}">${c.accion === 'agregada' ? 'Agregada' : 'Quitada'}</span></td><td><code>${esc(String(c.ip).replace('/32', ''))}</code></td><td class="hint">${esc(c.detalle || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}
    </section>

    <section class="card ofi-control"><div class="ofi-cab"><div><div class="eyebrow" style="color:var(--ink-3)">Control 2</div><h2>Solo desde computadores autorizados</h2>
        <p class="hint">${eqOn ? 'Activado: solo se puede marcar desde los computadores de la lista.' : 'Apagado: se puede marcar desde cualquier equipo.'}</p></div>${sw('validar_equipo', eqOn)}</div>
      <div class="ofi-ahora">${O.con.equipo ? `<span class="chip ok">${ico('check')} Este computador está autorizado como «${esc(O.con.equipo)}»</span>`
        : `<input id="ofiNombre" placeholder="Nombre de este computador (ej.: Recepción, Ventas 1)" maxlength="60" style="flex:1;min-width:220px"><button type="button" class="btn sm teal" data-accion="ofiAutorizar">${ico('monitor')} Autorizar este computador</button>`}</div>
      <p class="hint">Entra a la intranet con tu cuenta <b>en cada computador de la oficina</b> y toca «Autorizar este computador». El navegador guarda una llave secreta; si se borran sus datos, se usa otro navegador o una ventana de incógnito, hay que autorizarlo otra vez. <b>No autorices celulares.</b></p>
      <div class="tablewrap"><table><thead><tr><th>Computador</th><th>Autorizado</th><th>Última marca</th><th></th></tr></thead><tbody>
        ${O.equipos.map(e => `<tr><td><input class="tname" data-equiponombre="${e.id}" value="${esc(e.nombre)}" aria-label="Nombre del computador">${miLlave && O.con.equipo === e.nombre ? ' <span class="chip ok">Este</span>' : ''}</td>
          <td class="hint">${esc(cuando(e.creado))}${persona(e.creado_por) ? ' · ' + esc(persona(e.creado_por).nombre) : ''}</td><td>${e.ultima_marca ? esc(cuando(e.ultima_marca)) : '<span class="hint">Nunca</span>'}</td>
          <td><button type="button" class="link" style="color:var(--bad)" data-equipoquitar="${e.id}">Quitar</button></td></tr>`).join('') || '<tr><td colspan="4" class="vacio">Aún no hay computadores autorizados.</td></tr>'}
      </tbody></table></div></section>

    <section class="card ofi-control"><h2 style="margin-bottom:8px">Intentos bloqueados</h2>
      ${O.bloqueos.length ? `<div class="tablewrap"><table><thead><tr><th>Cuándo</th><th>Persona</th><th>Marca</th><th>IP</th><th>Motivo</th></tr></thead><tbody>
        ${O.bloqueos.map(b => `<tr><td>${esc(cuando(b.cuando))}</td><td>${esc((persona(b.persona_id) || { nombre: '—' }).nombre)}</td><td>${b.tipo ? esc(PASOS.find(p => p.k === b.tipo).lbl) : ''}</td><td><code>${esc(b.ip || '')}</code></td><td class="hint">${esc(b.motivo)}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="hint">Nadie ha intentado marcar desde un lugar no permitido.</p>'}</section>

    <section class="card ofi-control"><div class="eyebrow" style="color:var(--ink-3)">Fuera de la intranet</div><h2>Programas de acceso remoto</h2>
      <p>Con AnyDesk, TeamViewer, Chrome Remote Desktop o Escritorio remoto de Windows, alguien desde su casa puede manejar un computador de la oficina. Para la intranet eso se ve igual que estar sentado allí: ninguna página web puede detectarlo con certeza. Se evita con medidas en los computadores:</p>
      <ul><li>Desinstalar esos programas y quitar a los asesores el permiso de administrador para instalar otros.</li>
      <li>Apagar el Escritorio remoto de Windows (Configuración → Sistema → Escritorio remoto).</li>
      <li>Bloquear en el router de la oficina los sitios de esos programas (anydesk.com, teamviewer.com, remotedesktop.google.com).</li>
      <li>Revisar cada mes la columna «Última marca» y las marcas a horas raras.</li></ul></section>`;
}
async function ofiRecargar(msg) { await cargarOficina(); render(); if (msg) toast(msg); }

/* ── Navegación ── */
async function ir(view) {
  S.view = view; S.menu = false; S.error = '';
  try {
    if (view === 'inicio') await cargarInicio();
    if (view === 'malla') await cargarMalla();
    if (view === 'comunicados') await cargarComunicados();
    if (view === 'solicitudes') await cargarSolicitudes();
    if (view === 'asistencia') await cargarAsistencia();
    if (view === 'informes') await cargarInforme();
    if (view === 'equipo') await recargarPersonas();
    if (view === 'oficina') await cargarOficina();
    if (view === 'proyectos') { S.pj.abierta = null; S.pj.editProyecto = null; await cargarProyectos(); }
  } catch (e) { toast(errorTexto(e)); }
  render(); window.scrollTo(0, 0);
}
function ocupado(el, si) { if (el) el.classList.toggle('spin', si); }

/* ── Eventos ── */
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]');
  if (f.id === 'fOfiIp') {
    const ip = f.ip.value.trim(), sid = Number(f.sede ? f.sede.value : S.ofi.sede); if (!ip) return;
    ocupado(btn, true);
    try { await q(sb.rpc('oficina_registrar_ip', { p_sede: sid, p_ip: ip })); await ofiRecargar('IP registrada.'); } catch (err) { ocupado(btn, false); toast(errorTexto(err)); }
    return;
  }
  if (f.id === 'fExpAsis') {
    const desde = f.querySelector('#expDesde').value, hasta = f.querySelector('#expHasta').value;
    if (!desde || !hasta) { toast('Elige las dos fechas.'); return; }
    S.asisExp = { desde, hasta }; ocupado(btn, true);
    try {
      const r = await exportarAsistencia(desde, hasta);
      ocupado(btn, false);
      let msg = `Descargado: ${r.personas} personas × ${r.dias} día${r.dias === 1 ? '' : 's'} = ${r.filas} filas, todas completas. Ábrelo con Excel.`;
      if (r.sinHorario.length) msg += ` Sin horario fijo (salen como "Sin turno"): ${r.sinHorario.map(x => x.nombre).join(', ')}.`;
      if (r.fuera.length) msg += ` Atención: hay marcas de ${r.fuera.map(x => x.nombre).join(', ')}, que no cuentan en asistencia.`;
      S.asisExp.resultado = { ok: true, msg }; render();
    } catch (err) { ocupado(btn, false); S.asisExp.resultado = { ok: false, msg: errorTexto(err) }; render(); }
    return;
  }
  if (f.id === 'fProyecto') {
    const nombre = f.querySelector('#pjNombre').value.trim(); if (!nombre) { toast('Escribe el nombre del proyecto.'); return; }
    ocupado(btn, true);
    try {
      const nuevo = await q(sb.from('proyectos').insert({ nombre, descripcion: f.querySelector('#pjDesc').value.trim() || null, responsable_id: ['', '__ext'].includes(f.querySelector('#pjResp').value) ? null : f.querySelector('#pjResp').value,
        responsable_externo: f.querySelector('#pjResp').value === '__ext' ? (f.querySelector('#pjRespExt').value.trim() || null) : null,
        fecha_inicio: f.querySelector('#pjIni').value || null, fecha_fin: f.querySelector('#pjFin').value || null,
        color: (f.querySelector('input[name=pjColor]:checked') || {}).value || 'f0', archivado: false, orden: 0 }).select('id').single());
      Object.assign(S.pj, { nuevo: false, actual: nuevo.id, nuevaCol: 'pendiente' }); await cargarProyectos(); render();
      document.querySelector('.knueva textarea')?.focus(); toast('Proyecto creado. Agrega sus primeras tarjetas.');
    } catch (err) { ocupado(btn, false); toast(errorTexto(err)); }
    return;
  }
  if (f.dataset.nuevatarjeta) {
    const titulo = f.titulo.value.trim(), col = f.dataset.nuevatarjeta; if (!titulo) return;
    const enCol = tareasDe(S.pj.actual).filter(t => t.columna === col);
    ocupado(btn, true);
    try {
      await q(sb.from('tareas').insert({ proyecto_id: S.pj.actual, titulo, columna: col, orden: enCol.length ? Math.max(...enCol.map(t => t.orden)) + 1 : 1,
        prioridad: 'media', avance: col === 'hecho' ? 100 : 0, responsable_id: null }));
      await cargarProyectos(); render(); document.querySelector('.knueva textarea')?.focus();
    } catch (err) { ocupado(btn, false); toast(errorTexto(err)); }
    return;
  }
  if (f.id === 'fItem' || f.id === 'fComentario') {
    const texto = f.texto.value.trim(); if (!texto) return;
    ocupado(btn, true);
    try {
      if (f.id === 'fItem') await q(sb.from('tarea_items').insert({ tarea_id: S.pj.abierta, texto, hecho: false, orden: S.pj.items.filter(i => i.tarea_id === S.pj.abierta).length }));
      else { await q(sb.from('tarea_comentarios').insert({ tarea_id: S.pj.abierta, texto, autor_id: P().id })); await marcarLeida(S.pj.abierta); }
      await cargarProyectos(); render(); if (f.id === 'fItem') document.querySelector('#fItem input')?.focus();
    } catch (err) { ocupado(btn, false); toast(errorTexto(err)); }
    return;
  }
  if (f.id === 'fLogin') {
    const correo = f.querySelector('#lCorreo').value.trim(), clave = f.querySelector('#lClave').value;
    S.correoLogin = correo;
    if (!correo || !clave) { S.error = 'Escribe tu correo y tu contraseña.'; render(); return; }
    ocupado(btn, true);
    const { data, error } = await sb.auth.signInWithPassword({ email: correo.toLowerCase(), password: clave });
    if (error) { S.error = errorTexto(error); render(); return; }
    S.error = ''; await cargarUsuario(data.user);
  }
  if (f.id === 'fClave') {
    const c1 = f.querySelector('#c1').value, c2 = f.querySelector('#c2').value;
    if (c1.length < 8) { S.error = 'La contraseña debe tener al menos 8 caracteres.'; render(); return; }
    if (c1 !== c2) { S.error = 'Las dos contraseñas no coinciden.'; render(); return; }
    ocupado(btn, true);
    const { data, error } = await sb.auth.updateUser({ password: c1, data: { debe_cambiar_contrasena: false } });
    if (error) { S.error = errorTexto(error); render(); return; }
    S.error = ''; toast('Contraseña guardada.');
    if (S.pantalla === 'clave') await cargarUsuario(data.user); else ir('inicio');
  }
  if (f.id === 'fSol') {
    ocupado(btn, true);
    try { await enviarSolicitud(f); } catch (err) { toast(errorTexto(err)); } finally { ocupado(btn, false); }
    return;
  }
  if (f.id === 'fCom') {
    ocupado(btn, true);
    try { await publicarComunicado(f); } catch (err) { toast(errorTexto(err)); } finally { ocupado(btn, false); }
    return;
  }
  if (f.dataset.editarpersona) {
    const x = persona(f.dataset.editarpersona), nombre = f.nombre.value.trim(), correo = f.correo.value.trim().toLowerCase();
    if (!nombre || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) { toast('Escribe el nombre y un correo válido.'); return; }
    if (nombre === x.nombre && correo === x.correo) { S.equipo.editando = null; render(); return; }
    ocupado(btn, true);
    try {
      await funcionCuentas({ accion: 'editar', id: x.id, nombre, correo });
      S.equipo.editando = null; await recargarPersonas(); render();
      toast(correo !== x.correo ? `Datos guardados. ${nombre} ahora entra con ${correo} y la misma contraseña.` : 'Datos guardados.');
    } catch (err) { ocupado(btn, false); toast(errorTexto(err)); }
    return;
  }
  if (f.id === 'fCuenta') {
    const nombre = f.querySelector('#nNombre').value.trim(), correo = f.querySelector('#nCorreo').value.trim().toLowerCase();
    if (!nombre || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) { toast('Escribe el nombre y un correo válido.'); return; }
    const clave = claveTemporal();
    ocupado(btn, true);
    try {
      await funcionCuentas({ accion: 'crear', nombre, correo, sede_id: Number(f.querySelector('#nSede').value), area_id: Number(f.querySelector('#nArea').value), rol: f.querySelector('#nRol').value, contrasena: clave });
      S.equipo.claveNueva = { titulo: 'Cuenta creada', nombre, correo, clave };
      await recargarPersonas(); render(); toast(`Cuenta de ${nombre} creada.`);
    } catch (err) { ocupado(btn, false); toast(errorTexto(err)); }
  }
});

document.addEventListener('click', async e => {
  const fila = e.target.closest('tr[data-selinf], th[data-orden]');
  if (fila && !e.target.closest('button')) {
    if (fila.dataset.orden) S.inf.orden = fila.dataset.orden; else S.inf.sel = S.inf.sel === fila.dataset.selinf ? null : fila.dataset.selinf;
    render(); return;
  }
  if (e.target.matches && e.target.matches('[data-cerrarmodal]')) { S.pj.abierta = null; S.pj.editProyecto = null; render(); return; }
  const b = e.target.closest('button'); if (b && b.dataset.exprango) { const [d, h] = b.dataset.exprango.split('|'); S.asisExp = { desde: d, hasta: h }; render(); return; }
  if (!b) { if (S.menu && !e.target.closest('.menu')) { S.menu = false; render(); } return; }
  if (b.dataset.pjabrir) { Object.assign(S.pj, { actual: Number(b.dataset.pjabrir), filtro: '', filtroResp: '', nuevaCol: null }); await cargarProyectos(); render(); window.scrollTo(0, 0); return; }
  if (b.dataset.ofiregistrar) {
    const sid = Number((document.getElementById('ofiSede') || {}).value || S.ofi.sede); ocupado(b, true);
    try { await q(sb.rpc('oficina_registrar_ip', { p_sede: sid, p_ip: null })); await ofiRecargar('IP de la oficina registrada.'); } catch (err) { ocupado(b, false); toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.ofiregip) {
    const [ip, sid] = b.dataset.ofiregip.split('|');
    if (!confirm(`¿Registrar ${ip} como IP de la oficina ${sede(Number(sid)).nombre}? Desde esa IP se podrá marcar.`)) return;
    try { await q(sb.rpc('oficina_registrar_ip', { p_sede: Number(sid), p_ip: ip })); await ofiRecargar('IP registrada.'); } catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.ofiquitar) {
    const [sid, ip] = b.dataset.ofiquitar.split('|');
    if (controlActivo('validar_ip') && ipsDe(Number(sid)).length === 1 && !confirm('Es la única IP de esta sede y el control 1 está activado: nadie de la sede podrá marcar. ¿Quitarla igual?')) return;
    try { await q(sb.rpc('oficina_quitar_ip', { p_sede: Number(sid), p_ip: ip })); await ofiRecargar('IP quitada.'); } catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.equipoquitar) {
    const e = S.ofi.equipos.find(x => x.id === Number(b.dataset.equipoquitar));
    if (!confirm(`¿Quitar la autorización de «${e.nombre}»? Desde ese computador ya no se podrá marcar.`)) return;
    try { await q(sb.from('equipos_autorizados').delete().eq('id', e.id)); await ofiRecargar('Computador quitado.'); } catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.tarjeta) {
    S.pj.abierta = Number(b.dataset.tarjeta); S.pj.vistoAntes = S.pj.lecturas[S.pj.abierta] || null; render();
    marcarLeida(S.pj.abierta);
    const t = S.pj.tareas.find(x => x.id === S.pj.abierta);
    if (t && !esGerencia() && !t.asignacion_vista) { t.asignacion_vista = true; S.pj.nuevas = Math.max(0, S.pj.nuevas - 1); try { await q(sb.from('tareas').update({ asignacion_vista: true }).eq('id', t.id)); } catch (_) {} render(); }
    return;
  }
  if (b.dataset.nuevacol) { S.pj.nuevaCol = b.dataset.nuevacol; render(); document.querySelector('.knueva textarea')?.focus(); return; }
  if (b.dataset.avancesugerido) { await pjGuardar('tareas', S.pj.abierta, { avance: Number(b.dataset.avancesugerido), actualizado: new Date().toISOString() }); return; }
  if (b.dataset.borraritem) { await q(sb.from('tarea_items').delete().eq('id', Number(b.dataset.borraritem))); await cargarProyectos(); render(); return; }
  if (b.dataset.borrartarjeta) {
    if (!confirm('¿Eliminar esta tarjeta con su lista de pasos y su seguimiento? No se puede deshacer.')) return;
    await q(sb.from('tareas').delete().eq('id', Number(b.dataset.borrartarjeta))); S.pj.abierta = null; await cargarProyectos(); render(); toast('Tarjeta eliminada.'); return;
  }
  if (b.dataset.pjarchivar) {
    const p = S.pj.lista.find(x => x.id === Number(b.dataset.pjarchivar));
    await q(sb.from('proyectos').update({ archivado: !p.archivado }).eq('id', p.id));
    Object.assign(S.pj, { editProyecto: null, actual: null, verArch: false }); await cargarProyectos(); render(); toast(p.archivado ? 'Proyecto restaurado.' : 'Proyecto archivado. Lo encuentras en "Ver archivados".'); return;
  }
  if (b.dataset.pjborrar) {
    const p = S.pj.lista.find(x => x.id === Number(b.dataset.pjborrar));
    if (prompt(`Para eliminar "${p.nombre}" y todas sus tarjetas, escribe ELIMINAR`) !== 'ELIMINAR') return;
    await q(sb.from('proyectos').delete().eq('id', p.id)); Object.assign(S.pj, { editProyecto: null, actual: null }); await cargarProyectos(); render(); toast('Proyecto eliminado.'); return;
  }
  if (b.dataset.guia) { document.getElementById(b.dataset.guia)?.scrollIntoView({ behavior: 'smooth' }); return; }
  if (b.dataset.selinf !== undefined) { S.inf.sel = b.dataset.selinf && S.inf.sel !== b.dataset.selinf ? b.dataset.selinf : null; render(); return; }
  const a = b.dataset.accion;
  if (b.dataset.view) { ir(b.dataset.view); return; }
  if (a === 'menu') { S.menu = !S.menu; render(); return; }
  if (a === 'exportar') { exportarInforme(); return; }
  if (a === 'pjVolver') { Object.assign(S.pj, { actual: null, nuevaCol: null }); await cargarProyectos(); render(); return; }
  if (a === 'pjNuevo') { S.pj.nuevo = true; render(); document.getElementById('pjNombre')?.focus(); return; }
  if (a === 'pjNuevoCancelar') { S.pj.nuevo = false; render(); return; }
  if (a === 'pjVerArch') { S.pj.verArch = !S.pj.verArch; render(); return; }
  if (a === 'pjEditar') { S.pj.editProyecto = S.pj.actual; render(); return; }
  if (a === 'pjNuevaCancelar') { S.pj.nuevaCol = null; render(); return; }
  if (a === 'cerrarModal') { Object.assign(S.pj, { abierta: null, editProyecto: null, extEdit: null, extEditP: null }); render(); return; }
  if (a === 'exportarAsistencia') { const d = S.asisDia || fechaEn(miTz()); S.asisExp = S.asisExp ? null : { desde: d, hasta: d }; render(); return; }
  if (a === 'cerrarExpAsis') { S.asisExp = null; render(); return; }
  if (a === 'ofiAutorizar') {
    const nombre = (document.getElementById('ofiNombre') || {}).value?.trim();
    if (!nombre) { toast('Escribe un nombre para este computador, por ejemplo "Recepción".'); return; }
    if (/android|iphone|ipad|mobile/i.test(navigator.userAgent) && !confirm('Parece que estás en un celular o tableta. Solo se deben autorizar computadores de la oficina. ¿Autorizar igual?')) return;
    let llave = llaveEquipo();
    if (!llave) { const r = new Uint8Array(32); crypto.getRandomValues(r); llave = Array.from(r, n => n.toString(16).padStart(2, '0')).join(''); }
    ocupado(b, true);
    try { await q(sb.rpc('autorizar_equipo', { p_nombre: nombre, p_llave: llave })); localStorage.setItem(LLAVE, llave); await ofiRecargar(`«${nombre}» quedó autorizado para marcar.`); }
    catch (err) { ocupado(b, false); toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.comf) {
    S.com.filtro = b.dataset.comf;
    if (S.view !== 'comunicados') { await ir('comunicados'); return; }
    document.querySelectorAll('[data-comf]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.comf === S.com.filtro)));
    document.getElementById('listaCom').innerHTML = listaComunicados(); return;
  }
  if (b.dataset.leer) {
    ocupado(b, true);
    try { await q(sb.from('comunicado_lecturas').insert({ comunicado_id: Number(b.dataset.leer), persona_id: P().id })); await cargarComunicados(); render(); toast('Lectura confirmada.'); }
    catch (err) { ocupado(b, false); toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.borrarcom) {
    const c = S.com.lista.find(x => x.id === Number(b.dataset.borrarcom));
    if (!confirm(`¿Eliminar el comunicado "${c.titulo}"? No se puede deshacer.`)) return;
    try {
      const rutas = (S.com.imgs[c.id] || []).map(i => i.ruta);
      if (rutas.length) await sb.storage.from('comunicados').remove(rutas);
      await q(sb.from('comunicados').delete().eq('id', c.id)); await cargarComunicados(); render(); toast('Comunicado eliminado.');
    } catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.lbsol) { const [sid, i] = b.dataset.lbsol.split('|').map(Number); const x = S.sol.lista.find(y => y.id === sid), imgs = (S.sol.adj[sid] || []).filter(a => /^image\//.test(a.tipo_mime || ''));
    S.lb = { titulo: `${TIPOS[x.tipo].nombre} · ${(persona(x.persona_id) || {}).nombre || ''}`, items: imgs, i: Math.max(0, imgs.indexOf((S.sol.adj[sid] || [])[i])) }; render(); return; }
  if (b.dataset.revisar) {
    const [id, ap] = b.dataset.revisar.split('|'), coment = document.getElementById(`cm-${id}`)?.value.trim() || null;
    ocupado(b, true);
    const { error } = await sb.rpc('revisar_solicitud', { p_id: Number(id), p_aprobar: ap === '1', p_comentario: coment });
    if (error) { ocupado(b, false); toast(errorTexto(error)); return; }
    await cargarSolicitudes(); render(); toast(ap === '1' ? 'Solicitud aprobada. Ya cuenta en la asistencia como ausencia justificada.' : 'Solicitud rechazada.'); return;
  }
  if (b.dataset.cancelarsol) {
    if (!confirm('¿Cancelar esta solicitud?')) return;
    const id = Number(b.dataset.cancelarsol), rutas = (S.sol.adj[id] || []).map(a => a.ruta);
    try { if (rutas.length) await sb.storage.from('soportes').remove(rutas); await q(sb.from('solicitudes').delete().eq('id', id)); await cargarSolicitudes(); render(); toast('Solicitud cancelada.'); }
    catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.quitarsop) { const [x] = S.sol.borrador.splice(Number(b.dataset.quitarsop), 1); if (x.vista) URL.revokeObjectURL(x.vista); document.getElementById('solBorrador').innerHTML = solBorradorView(); return; }
  if (a === 'revAgregar') {
    const id = document.getElementById('revNuevo').value; if (!id) { toast('Elige primero a la persona.'); return; }
    try { await q(sb.from('revisores').insert({ persona_id: id, sede_id: null, tipos: TODOS_TIPOS, nivel: 'ver' })); await cargarSolicitudes(); render();
      toast(`${persona(id).nombre} ahora puede ver las solicitudes. Ajusta la sede, los tipos y el permiso.`); } catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.revquitar) {
    try { await q(sb.from('revisores').delete().eq('persona_id', b.dataset.revquitar)); await cargarSolicitudes(); render(); toast(`${persona(b.dataset.revquitar).nombre} ya no revisa solicitudes.`); }
    catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.lb) { const [cid, i] = b.dataset.lb.split('|').map(Number); const c = S.com.lista.find(x => x.id === cid); S.lb = { titulo: c.titulo, items: S.com.imgs[cid] || [], i }; render(); return; }
  if (a === 'lbCerrar') { S.lb = null; render(); return; }
  if (b.dataset.lbmover) { const n = S.lb.items.length; S.lb.i = (S.lb.i + Number(b.dataset.lbmover) + n) % n; render(); return; }
  if (b.dataset.quitarimg) { const [x] = S.com.borrador.splice(Number(b.dataset.quitarimg), 1); URL.revokeObjectURL(x.vista); document.getElementById('borrador').innerHTML = borradorView(); return; }
  if (a === 'salir') { salir(); return; }
  if (a === 'cerrarClave') { ir('inicio'); return; }
  if (a === 'aceptarDatos') {
    ocupado(b, true);
    const { error } = await sb.rpc('aceptar_datos');
    if (error) { S.error = errorTexto(error); render(); return; }
    await cargarUsuario(S.usuario); return;
  }
  if (b.dataset.marcar) {
    ocupado(b, true);
    const { error } = await sb.rpc('marcar', { p_tipo: b.dataset.marcar, p_llave: llaveEquipo() });
    if (error) {
      ocupado(b, false); toast(errorTexto(error));
      if (/oficina|autorizado/.test(error.message || '')) { try { await sb.rpc('registrar_bloqueo', { p_tipo: b.dataset.marcar, p_llave: llaveEquipo() }); } catch (_) {} }
      return;
    }
    await cargarInicio(); render(); toast(`${PASOS.find(p => p.k === b.dataset.marcar).lbl} registrada a las ${horaEn(miTz())}.`); return;
  }
  if (b.dataset.semana) { S.malla.lunes = b.dataset.semana === '0' ? lunesDe(fechaEn(miTz())) : sumarDias(S.malla.lunes, Number(b.dataset.semana)); S.malla.edit = null; await cargarMalla(); render(); return; }
  if (b.dataset.mvista) { S.malla.vista = b.dataset.mvista; S.malla.edit = null; render(); return; }
  if (b.dataset.editar) {
    S.malla.edit = b.dataset.editar; render();
    const sel = document.querySelector(`select[data-celda="${b.dataset.editar}"]`);
    if (sel) { sel.focus(); try { sel.showPicker(); } catch (_) {} }
    return;
  }
  if (a === 'agregarTurno') {
    // Nueva franja con código numérico consecutivo por sede (1, 2, 3…) y un horario base que luego se ajusta.
    const sid = S.turnoSede, nums = S.turnos.filter(t => t.sede_id === sid && /^\d+$/.test(t.codigo)).map(t => Number(t.codigo));
    const n = nums.length ? Math.max(...nums) + 1 : 1;
    ocupado(b, true);
    try {
      await q(sb.from('turnos').insert({ sede_id: sid, codigo: String(n), nombre: `Turno ${n}`, entrada: '08:00', salida_almuerzo: '12:00', regreso_almuerzo: '13:00', salida: '17:00', activo: true }));
      S.turnos = await q(sb.from('turnos').select('*').order('sede_id').order('id'));
      render(); toast(`Turno ${n} agregado en ${sede(sid).nombre}. Ajusta su nombre y sus horarios.`);
    } catch (err) { ocupado(b, false); toast(errorTexto(err)); }
    return;
  }
  if (a === 'copiarSemana') {
    const ant = sumarDias(S.malla.lunes, -7);
    try {
      const prev = await q(sb.from('malla').select('persona_id,fecha,turno_id').gte('fecha', ant).lte('fecha', sumarDias(ant, 5)));
      const filas = prev.filter(r => { const x = persona(r.persona_id); return x && x.activo && editaMalla(x.sede_id) && (S.malla.sede === 0 || x.sede_id === S.malla.sede); })
        .map(r => ({ persona_id: r.persona_id, fecha: sumarDias(r.fecha, 7), turno_id: r.turno_id }));
      if (!filas.length) { toast('La semana anterior no tiene turnos para copiar.'); return; }
      await q(sb.from('malla').upsert(filas, { onConflict: 'persona_id,fecha' }));
      await cargarMalla(); render(); toast(`Copiados ${filas.length} turnos de la semana anterior.`);
    } catch (err) { toast(errorTexto(err)); }
    return;
  }
  if (a === 'recargarAsistencia') { await cargarAsistencia(); render(); return; }
  if (b.dataset.asisdia) {
    const hoyR = fechaEn(miTz()), n = Number(b.dataset.asisdia), nuevo = n === 0 ? hoyR : sumarDias(S.asisDia || hoyR, n);
    S.asisDia = nuevo === hoyR ? null : nuevo; ocupado(b, true);
    try { await cargarAsistencia(); } catch (err) { toast(errorTexto(err)); }
    render(); return;
  }
  if (a === 'ocultarClave') { S.equipo.claveNueva = null; render(); return; }
  if (b.dataset.copiar) {
    try { await navigator.clipboard.writeText(b.dataset.copiar); toast('Copiado. Pégalo en un mensaje privado.'); } catch (_) { toast('No se pudo copiar; selecciona el texto y cópialo a mano.'); }
    return;
  }
  if (b.dataset.editarPersona) { S.equipo.editando = b.dataset.editarPersona; render(); document.querySelector('.editar-persona input')?.focus(); return; }
  if (a === 'cancelarEdicion') { S.equipo.editando = null; render(); return; }
  if (b.dataset.restablecer) {
    const x = persona(b.dataset.restablecer), clave = claveTemporal();
    ocupado(b, true);
    try { await funcionCuentas({ accion: 'restablecer', id: x.id, contrasena: clave }); S.equipo.claveNueva = { titulo: 'Contraseña restablecida', nombre: x.nombre, correo: x.correo, clave }; render(); window.scrollTo(0, 0); }
    catch (err) { ocupado(b, false); toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.eliminar) {
    const x = persona(b.dataset.eliminar);
    const r = prompt(`Vas a eliminar para siempre la cuenta de ${x.nombre} (${x.correo}). No se puede deshacer.\n\nSolo se puede si no tiene marcaciones, solicitudes ni comunicados; si los tiene, desactívala.\n\nPara confirmar escribe ELIMINAR`);
    if (r === null) return;
    if (r.trim().toUpperCase() !== 'ELIMINAR') { toast('No se eliminó: no escribiste ELIMINAR.'); return; }
    ocupado(b, true);
    try { await funcionCuentas({ accion: 'eliminar', id: x.id }); S.equipo.editando = null; if (S.equipo.claveNueva && S.equipo.claveNueva.correo === x.correo) S.equipo.claveNueva = null; await recargarPersonas(); render(); toast(`La cuenta de ${x.nombre} se eliminó.`); }
    catch (err) { ocupado(b, false); toast(errorTexto(err)); }
    return;
  }
  if (b.dataset.activar) {
    const [id, accion] = b.dataset.activar.split('|'), x = persona(id);
    ocupado(b, true);
    try { await funcionCuentas({ accion, id }); await recargarPersonas(); render(); toast(accion === 'desactivar' ? `${x.nombre} ya no puede entrar a la intranet.` : `${x.nombre} puede volver a entrar.`); }
    catch (err) { ocupado(b, false); toast(errorTexto(err)); }
  }
});

// Si se abre una celda y se sale sin elegir, vuelve a mostrarse como chip.
document.addEventListener('focusout', e => {
  const el = e.target; if (!el.dataset || !el.dataset.celda) return;
  setTimeout(() => { if (S.malla.edit === el.dataset.celda && !S.malla.guardando && !document.querySelector(`select[data-celda="${el.dataset.celda}"]:focus`)) { S.malla.edit = null; render(); } }, 200);
});
document.addEventListener('change', async e => {
  const el = e.target;
  try {
    if (el.dataset.oficontrol) {
      const k = el.dataset.oficontrol, on = el.checked;
      if (on && k === 'validar_ip') {
        const sin = S.ofi.sedes.filter(x => !ipsDe(x.id).length && S.personas.some(p => p.activo && p.sede_id === x.id && p.rol !== 'gerente'));
        if (!S.ofi.sedes.some(x => ipsDe(x.id).length)) { el.checked = false; toast('Primero registra la IP de la oficina.'); return; }
        if (sin.length && !confirm(`${sin.map(x => 'La sede ' + x.nombre).join(' y ')} no tiene IP registrada: nadie de allí podrá marcar. ¿Activar igual?`)) { el.checked = false; return; }
      }
      if (on && k === 'validar_equipo') {
        if (!S.ofi.equipos.length) { el.checked = false; toast('Primero autoriza al menos un computador de la oficina.'); return; }
        if (!confirm(`Desde ahora solo se podrá marcar desde los ${S.ofi.equipos.length} computador(es) autorizado(s). ¿Activar?`)) { el.checked = false; return; }
      }
      try { await q(sb.from('configuracion').update({ valor: { ...(S.config[k] || {}), activo: on } }).eq('clave', k)); await ofiRecargar(on ? 'Control activado.' : 'Control apagado.'); }
      catch (err) { el.checked = !on; toast(errorTexto(err)); }
      return;
    }
    if (el.dataset.equiponombre) {
      const v = el.value.trim(); if (!v) { render(); return; }
      try { await q(sb.from('equipos_autorizados').update({ nombre: v }).eq('id', Number(el.dataset.equiponombre))); await ofiRecargar('Nombre guardado.'); } catch (err) { toast(errorTexto(err)); }
      return;
    }
    if (el.id === 'ofiSede') { S.ofi.sede = Number(el.value); return; }
    if (el.dataset.tcampo) {
      const t = S.pj.tareas.find(x => x.id === S.pj.abierta), campo = el.dataset.tcampo; let v = el.value;
      if (campo === 'titulo' && !v.trim()) { render(); return; }
      if (campo === 'columna') { await pjMover(t.id, v); return; }
      if (campo === 'responsable_id') {
        if (v === '__ext') { S.pj.extEdit = t.id; render(); document.querySelector('[data-tcampo=responsable_externo]')?.focus(); return; }
        S.pj.extEdit = null; await pjGuardar('tareas', t.id, { responsable_id: v || null, responsable_externo: null, actualizado: new Date().toISOString() });
        if (v && v !== P().id) toast(`${(persona(v) || { nombre: '' }).nombre.split(' ')[0]} verá el aviso de la tarea nueva al entrar a la intranet.`); return;
      }
      if (campo === 'responsable_externo') {
        v = v.trim(); S.pj.extEdit = null;
        await pjGuardar('tareas', t.id, v ? { responsable_externo: v, responsable_id: null, actualizado: new Date().toISOString() } : { responsable_externo: null, actualizado: new Date().toISOString() }); return;
      }
      if (campo === 'avance') v = Number(v); else if (['responsable_id', 'fecha_inicio', 'fecha_limite', 'descripcion'].includes(campo)) v = v.trim() || null; else v = v.trim();
      await pjGuardar('tareas', t.id, { [campo]: v, actualizado: new Date().toISOString() }); return;
    }
    if (el.dataset.item) { await pjGuardar('tarea_items', Number(el.dataset.item), { hecho: el.checked }); return; }
    if (el.dataset.pjcampo) {
      const campo = el.dataset.pjcampo; let v = el.value.trim();
      if (campo === 'responsable_id') {
        if (v === '__ext') { S.pj.extEditP = S.pj.editProyecto; render(); document.querySelector('[data-pjcampo=responsable_externo]')?.focus(); return; }
        S.pj.extEditP = null; await pjGuardar('proyectos', S.pj.editProyecto, { responsable_id: v || null, responsable_externo: null }); return;
      }
      if (campo === 'responsable_externo') { S.pj.extEditP = null; await pjGuardar('proyectos', S.pj.editProyecto, v ? { responsable_externo: v, responsable_id: null } : { responsable_externo: null }); return; }
      if (campo === 'nombre' && !v) { render(); return; }
      if (campo !== 'nombre' && campo !== 'color') v = v || null;
      await pjGuardar('proyectos', S.pj.editProyecto, { [campo]: v }); return;
    }
    if (el.id === 'pjFiltroResp') { S.pj.filtroResp = el.value; render(); return; }
    if (el.id === 'mAgregar') {
      const x = persona(el.value); if (!x) return;
      if (x.marca_jornada === false) {
        if (!confirm(`${x.nombre} tiene apagado "Marca jornada": hoy no marca ni cuenta en asistencia. Si lo agregas a la malla, vuelve a marcar y a contar en asistencia e indicadores. ¿Agregarlo?`)) { el.value = ''; return; }
        try { await q(sb.from('perfiles').update({ marca_jornada: true }).eq('id', x.id)); await recargarPersonas(); }
        catch (err) { el.value = ''; toast('No se pudo: solo la administración o un supervisor puede volver a activar "Marca jornada".'); return; }
      }
      S.malla.agregados = [...(S.malla.agregados || []), x.id]; S.malla.vista = 'fijo'; render();
      toast(`${x.nombre.split(' ')[0]} quedó en la malla. Asígnale el turno de cada día tocando las celdas de su fila.`); return;
    }
    if (el.id === 'pjFiltroPj') { S.pj.filtroPj = el.value; render(); return; }
    if (el.id === 'pjResp') { const x = document.getElementById('pjRespExt'); x.hidden = el.value !== '__ext'; if (!x.hidden) x.focus(); return; }
    if (el.dataset.celda) {
      const [tipo, pid, k] = el.dataset.celda.split('|'), v = el.value;
      S.malla.guardando = true;
      if (tipo === 'm') {
        if (v) await q(sb.from('malla').upsert({ persona_id: pid, fecha: k, turno_id: Number(v) }, { onConflict: 'persona_id,fecha' }));
        else await q(sb.from('malla').delete().eq('persona_id', pid).eq('fecha', k));
      } else {
        if (v) await q(sb.from('horario_base').upsert({ persona_id: pid, dia: Number(k), turno_id: Number(v) }, { onConflict: 'persona_id,dia' }));
        else await q(sb.from('horario_base').delete().eq('persona_id', pid).eq('dia', Number(k)));
      }
      S.malla.edit = null; S.malla.guardando = false;
      await cargarMalla(); render();
      toast(tipo === 'm' ? (v ? 'Cambio guardado para ese día.' : 'Ese día vuelve al horario fijo.') : 'Horario fijo guardado. La malla ya lo usa.'); return;
    }
    if (el.dataset.base) {
      const [pid, dia] = el.dataset.base.split('|');
      if (el.value) await q(sb.from('horario_base').upsert({ persona_id: pid, dia: Number(dia), turno_id: Number(el.value) }, { onConflict: 'persona_id,dia' }));
      else await q(sb.from('horario_base').delete().eq('persona_id', pid).eq('dia', Number(dia)));
      await cargarMalla(); render(); toast('Horario fijo guardado. La malla ya lo usa.'); return;
    }
    if (el.dataset.malla) {
      const [pid, fecha] = el.dataset.malla.split('|');
      if (el.value) await q(sb.from('malla').upsert({ persona_id: pid, fecha, turno_id: Number(el.value) }, { onConflict: 'persona_id,fecha' }));
      else await q(sb.from('malla').delete().eq('persona_id', pid).eq('fecha', fecha));
      await cargarMalla(); render(); toast('Turno guardado.'); return;
    }
    if (el.id === 'modSol') {
      await q(sb.from('configuracion').update({ valor: { activo: el.checked }, actualizado: new Date().toISOString() }).eq('clave', 'modulo_solicitudes'));
      S.config.modulo_solicitudes = { activo: el.checked }; render();
      toast(el.checked ? 'Solicitudes activadas para todo el equipo.' : 'Solicitudes apagadas. El equipo ya no ve la opción.'); return;
    }
    if (el.name === 'sTipo') { S.sol.tipo = el.value; render(); return; }
    if (el.id === 'sFile') {
      for (const file of el.files) {
        if (!/^(image\/(jpeg|png|webp|heic)|application\/pdf)$/.test(file.type)) { toast(`"${file.name}" no es una foto ni un PDF.`); continue; }
        if (file.size > 10 * 1024 * 1024 && !/^image\/(jpeg|png|webp)$/.test(file.type)) { toast(`"${file.name}" pesa más de 10 MB.`); continue; }
        S.sol.borrador.push({ file, vista: /^image\/(jpeg|png|webp)$/.test(file.type) ? URL.createObjectURL(file) : null });
      }
      el.value = ''; document.getElementById('solBorrador').innerHTML = solBorradorView(); return;
    }
    if (el.dataset.rev) {
      const [pid, campo] = el.dataset.rev.split('|'), v = campo === 'sede_id' ? (el.value ? Number(el.value) : null) : el.value;
      await q(sb.from('revisores').update({ [campo]: v }).eq('persona_id', pid)); await cargarSolicitudes(); render(); toast(`Permisos de ${persona(pid).nombre} actualizados.`); return;
    }
    if (el.dataset.revtipo) {
      const [pid, t] = el.dataset.revtipo.split('|'), r = S.sol.revisores.find(x => x.persona_id === pid);
      const tipos = el.checked ? TODOS_TIPOS.filter(x => r.tipos.includes(x) || x === t) : r.tipos.filter(x => x !== t);
      if (!tipos.length) { toast('Cada persona debe revisar al menos un tipo de solicitud. Si no, quítale el acceso.'); render(); return; }
      await q(sb.from('revisores').update({ tipos }).eq('persona_id', pid)); await cargarSolicitudes(); render(); toast(`Permisos de ${persona(pid).nombre} actualizados.`); return;
    }
    if (el.id === 'cImg') {
      for (const file of el.files) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast(`"${file.name}" no es JPG, PNG ni WEBP.`); continue; }
        S.com.borrador.push({ file, vista: URL.createObjectURL(file) });
      }
      el.value = ''; document.getElementById('borrador').innerHTML = borradorView(); return;
    }
    if (el.id === 'iMes' || el.id === 'iSede' || el.id === 'iArea') {
      if (el.id === 'iMes') {
        if (el.value === 'rango' && !S.inf.desde) { const p = periodo(); S.inf.desde = p.desde; S.inf.hasta = p.hasta > fechaEn(miTz()) ? fechaEn(miTz()) : p.hasta; }
        S.inf.mes = el.value; S.inf.datos = null; render(); await cargarInforme();
      }
      if (el.id === 'iSede') S.inf.sede = Number(el.value);
      if (el.id === 'iArea') S.inf.area = Number(el.value);
      S.inf.sel = null; render(); return;
    }
    if (el.id === 'iDesde' || el.id === 'iHasta') {
      if (!el.value) return;
      // Al tocar Desde o Hasta se pasa a rango libre, partiendo del período que se estaba viendo.
      if (S.inf.mes !== 'rango') { const p = periodo(); S.inf.desde = p.desde; S.inf.hasta = p.hasta; S.inf.mes = 'rango'; }
      S.inf[el.id === 'iDesde' ? 'desde' : 'hasta'] = el.value;
      if (S.inf.desde && S.inf.hasta && (Date.parse(S.inf.hasta) - Date.parse(S.inf.desde)) / 864e5 > 366) { toast('El rango puede ser de máximo un año.'); return; }
      S.inf.sel = null; S.inf.datos = null; render(); await cargarInforme(); render(); return;
    }
    if (el.id === 'asisDia') {
      if (!el.value) return;
      S.asisDia = el.value === fechaEn(miTz()) ? null : el.value;
      await cargarAsistencia(); render(); return;
    }
    if (el.id === 'mSede') { S.malla.sede = Number(el.value); render(); return; }
    if (el.id === 'tSede') { S.turnoSede = Number(el.value); render(); return; }
    if (el.dataset.turno) {
      const [id, campo] = el.dataset.turno.split('|'), v = el.value.trim();
      if (!v) { render(); return; }
      await q(sb.from('turnos').update({ [campo]: v }).eq('id', Number(id)));
      S.turnos = await q(sb.from('turnos').select('*').order('sede_id').order('id'));
      render(); toast('Turno actualizado. La malla y la asistencia ya usan el nuevo horario.'); return;
    }
    if (el.dataset.marcajornada) {
      const x = persona(el.dataset.marcajornada), on = el.checked;
      await q(sb.from('perfiles').update({ marca_jornada: on }).eq('id', x.id));
      await recargarPersonas(); render(); toast(on ? `${x.nombre} vuelve a contar en asistencia e indicadores.` : `${x.nombre} ya no cuenta en asistencia ni en los indicadores. Sigue usando la intranet.`); return;
    }
    if (el.dataset.perfil) {
      const [id, campo] = el.dataset.perfil.split('|'), v = campo === 'rol' ? el.value : Number(el.value);
      await q(sb.from('perfiles').update({ [campo]: v }).eq('id', id));
      await recargarPersonas(); render(); toast('Cambio guardado.'); return;
    }
  } catch (err) { toast(errorTexto(err)); render(); }
});

document.addEventListener('input', e => {
  if (e.target.id === 'tAvance') { const x = document.getElementById('tAvanceTxt'); if (x) x.textContent = e.target.value + ' %'; return; }
  if (e.target.id === 'pjFiltro') { S.pj.filtro = e.target.value; const pos = e.target.selectionStart; render(); const n = document.getElementById('pjFiltro'); n.focus(); n.setSelectionRange(pos, pos); return; }
  if (e.target.id === 'qCom') { S.com.q = e.target.value; document.getElementById('listaCom').innerHTML = listaComunicados(); return; }
  if (e.target.id === 'eFiltro') { S.equipo.filtro = e.target.value; const pos = e.target.selectionStart; render(); const n = document.getElementById('eFiltro'); n.focus(); n.setSelectionRange(pos, pos); }
});
document.addEventListener('mousemove', e => {
  const tip = document.getElementById('tip'); if (!tip || !S.inf.datos) return;
  const g = e.target.closest && e.target.closest('#chartDias g[data-dia]');
  document.querySelectorAll('#chartDias g.on').forEach(x => x !== g && x.classList.remove('on'));
  if (!g) { tip.hidden = true; return; }
  g.classList.add('on');
  const d = g.dataset.dia, lst = (calcularInforme().porDia[d] || []).slice().sort((a, b) => b.min - a.min);
  tip.innerHTML = `<b>${esc(fechaLarga(d))}</b><br>${lst.length ? `${lst.length} ${lst.length === 1 ? 'llegada tarde' : 'llegadas tarde'}<br>${lst.map(x => `${esc(x.n)} · ${x.min} min`).join('<br>')}` : 'Nadie llegó tarde'}`;
  tip.hidden = false;
  const box = g.closest('.chartbox').getBoundingClientRect();
  let x = e.clientX - box.left + 14; if (x + 240 > box.width) x = e.clientX - box.left - 250;
  tip.style.left = x + 'px'; tip.style.top = (e.clientY - box.top + 14) + 'px';
});
// Arrastrar tarjetas entre columnas del tablero de proyectos.
document.addEventListener('dragstart', e => {
  const c = e.target.closest && e.target.closest('[data-arrastrar]'); if (!c) return;
  S.pj.drag = Number(c.dataset.arrastrar); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.arrastrar);
  setTimeout(() => c.classList.add('arrastrando'), 0);
});
document.addEventListener('dragover', e => {
  const col = S.pj.drag && e.target.closest && e.target.closest('.kcol'); if (!col) return;
  e.preventDefault(); document.querySelectorAll('.kcol.sobre').forEach(x => x !== col && x.classList.remove('sobre')); col.classList.add('sobre');
});
document.addEventListener('drop', e => {
  const col = S.pj.drag && e.target.closest && e.target.closest('.kcol'); if (!col) return;
  e.preventDefault(); const destino = e.target.closest('[data-tarjeta]'), id = S.pj.drag; S.pj.drag = null;
  const antes = destino && Number(destino.dataset.tarjeta) !== id ? Number(destino.dataset.tarjeta) : null;
  pjMover(id, col.dataset.columna, antes);
});
document.addEventListener('dragend', () => { S.pj.drag = null; document.querySelectorAll('.kcol.sobre, .arrastrando').forEach(x => x.classList.remove('sobre', 'arrastrando')); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && (S.menu || S.lb || S.malla.edit || S.pj.abierta || S.pj.editProyecto)) { S.menu = false; S.lb = null; S.malla.edit = null; S.pj.abierta = null; S.pj.editProyecto = null; render(); }
  if (S.lb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { const n = S.lb.items.length; S.lb.i = (S.lb.i + (e.key === 'ArrowRight' ? 1 : -1) + n) % n; render(); }
});

setInterval(() => {
  const c = document.getElementById('clock'); if (!c || !S.perfil) return;
  const tz = miTz(); c.innerHTML = `${horaEn(tz)}<small>:${segEn(tz)}</small>`;
}, 1000);

sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && S.pantalla !== 'login') { S.pantalla = 'login'; render(); } });
iniciar();
})();
