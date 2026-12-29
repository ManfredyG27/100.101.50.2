const encoder = new TextEncoder();
const allowed = new Set([
  "Asesores CVC",
  "Vendedores y POS PDV",
  "Call Center",
  "Satelite y Venta Remota",
  "Promotores Pospago",
]);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Admin-Token",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};
const reply = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
const b64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
const decode = (s) =>
  Uint8Array.from(
    atob(
      s.replace(/-/g, "+").replace(/_/g, "/") +
        "=".repeat((4 - (s.length % 4)) % 4),
    ),
    (c) => c.charCodeAt(0),
  );
async function signature(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    "HMAC",
    { hash: "SHA-256" },
    false,
    ["sign"],
  );
  return b64(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function authorize(req, env) {
  const token = (req.headers.get("Authorization") || "").replace(
    /^Bearer /,
    "",
  );
  const [payload, mac] = token.split(".");
  if (!payload || !mac || !env.SESSION_SECRET) return null;
  const expected = await signature(payload, env.SESSION_SECRET);
  if (expected.length !== mac.length) return null;
  let diff = 0;
  for (let i = 0; i < mac.length; i++)
    diff |= expected.charCodeAt(i) ^ mac.charCodeAt(i);
  if (diff) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(decode(payload)));
    return data.exp > Date.now() &&
      ["vendedor", "supervisor"].includes(data.role)
      ? data
      : null;
  } catch {
    return null;
  }
}
const COLS = [
  "id",
  "canal",
  "llave",
  "codigo",
  "nombre",
  "grupo",
  "region",
  "premio",
  "post",
  "smart",
  "kit",
  "multi",
  "avance_post",
  "avance_smart",
  "avance_kit",
  "avance_multi",
];
const NUMS = new Set([
  "premio",
  "post",
  "smart",
  "kit",
  "multi",
  "avance_post",
  "avance_smart",
  "avance_kit",
  "avance_multi",
]);
export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    const path = new URL(req.url).pathname;
    if (path === "/login" && req.method === "POST") {
      if (
        !env.SESSION_SECRET ||
        !env.VENDEDOR_PASSWORD ||
        !env.SUPERVISOR_PASSWORD
      )
        return reply({ error: "Configura los secretos del Worker" }, 503);
      const { role, password } = await req.json().catch(() => ({}));
      if (
        !["vendedor", "supervisor"].includes(role) ||
        typeof password !== "string"
      )
        return reply({ error: "Credenciales inválidas" }, 401);
      const correct =
        role === "supervisor" ? env.SUPERVISOR_PASSWORD : env.VENDEDOR_PASSWORD;
      // Passwords are secrets stored server-side, never in GitHub.
      if (password !== correct)
        return reply({ error: "Credenciales inválidas" }, 401);
      const payload = b64(
        encoder.encode(
          JSON.stringify({ role, exp: Date.now() + 4 * 60 * 60 * 1000 }),
        ),
      );
      return reply({
        role,
        token: payload + "." + (await signature(payload, env.SESSION_SECRET)),
      });
    }
    const user = await authorize(req, env);
    if (!user) return reply({ error: "Sesión no válida o vencida" }, 401);
    if (path !== "/participantes")
      return reply({ error: "Ruta no encontrada" }, 404);
    if (!env.DB_face_to_face)
      return reply({ error: "Falta binding DB_face_to_face" }, 503);
    try {
      if (req.method === "GET") {
        const sql =
          user.role === "vendedor"
            ? `SELECT * FROM participantes WHERE canal IN (${[...allowed].map(() => "?").join(",")}) ORDER BY canal,llave,nombre`
            : "SELECT * FROM participantes ORDER BY canal,llave,nombre";
        const query = env.DB_face_to_face.prepare(sql);
        const { results } = await (user.role === "vendedor"
          ? query.bind(...allowed).all()
          : query.all());
        return reply({ participantes: results });
      }
      if (req.method !== "POST")
        return reply({ error: "Método no permitido" }, 405);
      if (user.role !== "supervisor")
        return reply({ error: "Acceso restringido" }, 403);
      if (
        !env.ADMIN_TOKEN ||
        req.headers.get("X-Admin-Token") !== env.ADMIN_TOKEN
      )
        return reply({ error: "Token administrador incorrecto" }, 401);
      const { participantes } = await req.json();
      if (
        !Array.isArray(participantes) ||
        !participantes.length ||
        participantes.length > 50
      )
        return reply({ error: "Máximo 50 registros por bloque" }, 400);
      const statements = [];
      for (const row of participantes) {
        if (
          !row ||
          !String(row.id || "").trim() ||
          !String(row.nombre || "").trim() ||
          !String(row.canal || "").trim() ||
          !String(row.llave || "").trim()
        )
          return reply({ error: "Campos obligatorios faltantes" }, 400);
        const values = COLS.map((c) =>
          NUMS.has(c)
            ? row[c] == null
              ? null
              : Number(row[c])
            : String(row[c] ?? ""),
        );
        if (
          values.some(
            (v, i) =>
              NUMS.has(COLS[i]) &&
              v !== null &&
              (!Number.isSafeInteger(v) || v < 0),
          )
        )
          return reply({ error: "Número inválido" }, 400);
        const update = COLS.filter((c) => c !== "id")
          .map((c) =>
            c.startsWith("avance_")
              ? `${c}=COALESCE(excluded.${c},participantes.${c})`
              : `${c}=excluded.${c}`,
          )
          .join(",");
        statements.push(
          env.DB_face_to_face.prepare(
            `INSERT INTO participantes (${COLS.join(",")}) VALUES (${COLS.map(() => "?").join(",")}) ON CONFLICT(id) DO UPDATE SET ${update},fecha_actualizacion=CURRENT_TIMESTAMP`,
          ).bind(...values),
        );
      }
      await env.DB_face_to_face.batch(statements);
      return reply({ guardados: participantes.length });
    } catch (e) {
      console.error(e);
      return reply({ error: "Error de D1" }, 500);
    }
  },
};
