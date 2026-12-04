// Intranet Wakanda Travel · administración de cuentas
// Crea cuentas, restablece contraseñas y desactiva personas. La usa la administración (es_admin) y quien
// tenga el rol Supervisor; este último solo puede crear y tocar cuentas de colaboradores.
// Corre en Supabase (Edge Functions) porque necesita la llave de servicio, que nunca va en la página.

import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return responder({ error: "Método no permitido." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const servicio = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // 1. ¿Quién llama? Administración o alguien con permiso para gestionar cuentas.
  const comoUsuario = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const [{ data: puede, error: errPuede }, { data: esAdmin }, { data: yo }] = await Promise.all([
    comoUsuario.rpc("puede_gestionar_cuentas"), comoUsuario.rpc("es_admin"), comoUsuario.auth.getUser((req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "")),
  ]);
  if (errPuede || !puede || !yo?.user) return responder({ error: "No tienes permiso para gestionar cuentas." }, 403);

  const admin = createClient(url, servicio, { auth: { persistSession: false } });
  // Quien no es administración solo toca cuentas de colaboradores comunes, y nunca la suya.
  const alcance = async (id: string) => {
    if (esAdmin) return null;
    if (id === yo.user.id) return "No puedes cambiar tu propia cuenta desde aquí.";
    const { data: p } = await admin.from("perfiles").select("rol,es_admin").eq("id", id).maybeSingle();
    if (!p) return "La persona no existe.";
    if (p.rol !== "colaborador" || p.es_admin) return "Solo la administración puede cambiar la cuenta de esta persona.";
    return null;
  };
  let datos: Record<string, unknown>;
  try { datos = await req.json(); } catch { return responder({ error: "Datos inválidos." }, 400); }

  const contrasenaValida = (c: unknown) => typeof c === "string" && c.length >= 8;

  switch (datos.accion) {
    case "crear": {
      const { correo, nombre, sede_id, area_id, rol, contrasena } = datos as Record<string, string>;
      if (!correo || !nombre || !sede_id) return responder({ error: "Faltan correo, nombre o sede." }, 400);
      if (!contrasenaValida(contrasena)) return responder({ error: "La contraseña temporal debe tener al menos 8 caracteres." }, 400);
      if (!esAdmin && (rol ?? "colaborador") !== "colaborador") return responder({ error: "Solo la administración puede crear cuentas de supervisores, directoras o gerentes." }, 403);
      const { data: u, error } = await admin.auth.admin.createUser({
        email: String(correo).trim().toLowerCase(),
        password: contrasena,
        email_confirm: true,                       // no se envía correo de confirmación
        user_metadata: { debe_cambiar_contrasena: true },
      });
      if (error) return responder({ error: error.message.includes("already") ? "Ya existe una cuenta con ese correo." : error.message }, 400);
      const { error: errPerfil } = await admin.from("perfiles").insert({
        id: u.user.id, nombre, correo: String(correo).trim().toLowerCase(),
        sede_id: Number(sede_id), area_id: area_id ? Number(area_id) : null, rol: rol ?? "colaborador",
      });
      if (errPerfil) {
        await admin.auth.admin.deleteUser(u.user.id);   // no dejar cuentas a medias
        return responder({ error: errPerfil.message }, 400);
      }
      return responder({ ok: true, id: u.user.id });
    }
    case "editar": {
      // Corrige nombre y correo. El correo es el usuario de acceso: se cambia también en Auth, ya confirmado.
      const { id, nombre, correo } = datos as Record<string, string>;
      const email = String(correo ?? "").trim().toLowerCase();
      if (!id || !String(nombre ?? "").trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return responder({ error: "Faltan el nombre o un correo válido." }, 400);
      const fuera = await alcance(id); if (fuera) return responder({ error: fuera }, 403);
      const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
      if (error) return responder({ error: /already|exists|registered/i.test(error.message) ? "Ya existe una cuenta con ese correo." : error.message }, 400);
      const { error: errPerfil } = await admin.from("perfiles").update({ nombre: String(nombre).trim(), correo: email }).eq("id", id);
      if (errPerfil) return responder({ error: errPerfil.message.includes("duplicate") ? "Ya existe una cuenta con ese correo." : errPerfil.message }, 400);
      return responder({ ok: true });
    }
    case "restablecer": {
      const { id, contrasena } = datos as Record<string, string>;
      if (!id || !contrasenaValida(contrasena)) return responder({ error: "Falta la persona o la contraseña tiene menos de 8 caracteres." }, 400);
      const fuera = await alcance(id); if (fuera) return responder({ error: fuera }, 403);
      const { error } = await admin.auth.admin.updateUserById(id, { password: contrasena, user_metadata: { debe_cambiar_contrasena: true } });
      return error ? responder({ error: error.message }, 400) : responder({ ok: true });
    }
    case "desactivar":
    case "reactivar": {
      const { id } = datos as Record<string, string>;
      const fuera = await alcance(id); if (fuera) return responder({ error: fuera }, 403);
      const activo = datos.accion === "reactivar";
      const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: activo ? "none" : "876000h" });
      if (error) return responder({ error: error.message }, 400);
      await admin.from("perfiles").update({ activo }).eq("id", id);
      return responder({ ok: true });
    }
    case "eliminar": {
      // Borrado definitivo: solo cuentas sin historial (al borrar, la base de datos borraría también sus marcaciones).
      const { id } = datos as Record<string, string>;
      if (!id) return responder({ error: "Falta la persona." }, 400);
      if (id === yo.user.id) return responder({ error: "No puedes eliminar tu propia cuenta." }, 403);
      const fuera = await alcance(id); if (fuera) return responder({ error: fuera }, 403);
      const { data: p } = await admin.from("perfiles").select("nombre,es_admin").eq("id", id).maybeSingle();
      if (!p) return responder({ error: "La persona no existe." }, 404);
      if (p.es_admin) return responder({ error: "Esta cuenta es de administración. Quítale primero la administración." }, 403);
      const contar = async (tabla: string, col: string) => (await admin.from(tabla).select("*", { count: "exact", head: true }).eq(col, id)).count ?? 0;
      const [marcas, solicitudes, revisadas, comunicados] = await Promise.all([
        contar("marcas", "persona_id"), contar("solicitudes", "persona_id"), contar("solicitudes", "revisado_por"), contar("comunicados", "autor_id"),
      ]);
      const historial = [marcas && `${marcas} marcaciones`, solicitudes && `${solicitudes} solicitudes`, revisadas && `${revisadas} solicitudes revisadas`, comunicados && `${comunicados} comunicados`].filter(Boolean);
      if (historial.length) return responder({ error: `${p.nombre} tiene historial (${historial.join(", ")}). Para no perderlo, desactiva la cuenta en lugar de eliminarla.` }, 409);
      const { error } = await admin.auth.admin.deleteUser(id);   // borra también su perfil, malla y horario
      return error ? responder({ error: error.message }, 400) : responder({ ok: true });
    }
    default:
      return responder({ error: "Acción desconocida." }, 400);
  }
});
