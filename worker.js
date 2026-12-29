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
const PASSWORD_ITERATIONS = 100000;
async function derivePassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  try {
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256"
    },
    key,
    256
  );

  return new Uint8Array(bits);
} catch (error) {
  console.error(
    "Error PBKDF2:",
    error.name,
    error.message
  );
  throw error;
}
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePassword(password, salt);
  return `pbkdf2_sha256$${PASSWORD_ITERATIONS}$${b64(salt)}$${b64(hash)}`;
}
function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function verifyPassword(password, encoded) {
  const parts = typeof encoded === "string" ? encoded.split("$") : [];
  if (
    parts.length !== 4 ||
    parts[0] !== "pbkdf2_sha256" ||
    Number(parts[1]) !== PASSWORD_ITERATIONS
  )
    return false;
  let salt;
  let expected;
  try {
    salt = decode(parts[2]);
    expected = decode(parts[3]);
  } catch {
    return false;
  }
  if (salt.length !== 16 || expected.length !== 32) return false;
  return equalBytes(await derivePassword(password, salt), expected);
}
async function signature(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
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
      if (!env.SESSION_SECRET)
        return reply({ error: "Configura SESSION_SECRET en el Worker" }, 503);
      if (!env.DB_face_to_face)
        return reply({ error: "Falta binding DB_face_to_face" }, 503);
      const body = await req.json().catch(() => null);
      const usuario = typeof body?.usuario === "string" ? body.usuario.trim() : "";
      const password = body?.password;
      if (
        !usuario ||
        typeof password !== "string" ||
        password.length > 128
      )
        return reply({ error: "Credenciales inválidas" }, 401);
      try {
        const account = await env.DB_face_to_face
          .prepare(
            "SELECT nombre, password_hash, rol FROM usuarios WHERE usuario = ? AND activo = 1 LIMIT 1",
          )
          .bind(usuario)
          .first();
        if (
          !account ||
          !["vendedor", "supervisor"].includes(account.rol) ||
          !(await verifyPassword(password, account.password_hash))
        )
          return reply({ error: "Usuario o contraseña incorrectos" }, 401);
        const payload = b64(
          encoder.encode(
            JSON.stringify({
              role: account.rol,
              exp: Date.now() + 4 * 60 * 60 * 1000,
            }),
          ),
        );
        return reply({
          role: account.rol,
          nombre: account.nombre,
          token: payload + "." + (await signature(payload, env.SESSION_SECRET)),
        });
      } catch (e) {
        console.error(e);
        return reply({ error: "No se pudo validar la cuenta en D1" }, 500);
      }
    }
      if (path === "/admin/create-user" && req.method === "POST") {
        if (!env.DB_face_to_face) return reply({ error: "Falta binding DB_face_to_face" }, 503);
        if (!env.ADMIN_TOKEN || req.headers.get("X-Admin-Token") !== env.ADMIN_TOKEN)
          return reply({ error: "Token administrador incorrecto" }, 401);
        const body = await req.json().catch(() => null);
        const usuario = typeof body?.usuario === "string" ? body.usuario.trim() : "";
        const nombre = typeof body?.nombre === "string" ? body.nombre.trim() : "";
        const password = body?.password;
        const rol = body?.rol;
        if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(usuario) || !nombre || nombre.length > 100 ||
            !["vendedor", "supervisor"].includes(rol) || typeof password !== "string" ||
            password.length < 12 || password.length > 128)
          return reply({ error: "Datos invalidos: usuario 3-50 caracteres, nombre, rol y contrasena de 12-128 caracteres" }, 400);
        try {
          const hash = await hashPassword(password);
          const result = await env.DB_face_to_face.prepare(
            "INSERT INTO usuarios (usuario,nombre,password_hash,rol,activo) VALUES (?,?,?,?,1) ON CONFLICT(usuario) DO NOTHING"
          ).bind(usuario,nombre,hash,rol).run();
          if (!result.meta?.changes) return reply({ error: "El usuario ya existe. Usa reset-password para cambiar la contrasena." }, 409);
          return reply({ creado: true, usuario, rol }, 201);
        } catch (e) { console.error(e); return reply({ error: "No se pudo crear el usuario en D1" }, 500); }
      }
    if (path === "/admin/reset-password" && req.method === "POST") {
      if (!env.DB_face_to_face)
        return reply({ error: "Falta binding DB_face_to_face" }, 503);
      if (
        !env.ADMIN_TOKEN ||
        req.headers.get("X-Admin-Token") !== env.ADMIN_TOKEN
      )
        return reply({ error: "Token administrador incorrecto" }, 401);
      const body = await req.json().catch(() => null);
      const usuario = typeof body?.usuario === "string" ? body.usuario.trim() : "";
      const password = body?.password;
      if (!usuario || typeof password !== "string" || password.length < 12)
        return reply(
          { error: "Indica un usuario y una contraseña de al menos 12 caracteres" },
          400,
        );
      if (password.length > 128)
        return reply({ error: "La contraseña no puede superar 128 caracteres" }, 400);
      try {
        const passwordHash = await hashPassword(password);
        const result = await env.DB_face_to_face
          .prepare(
            "UPDATE usuarios SET password_hash = ? WHERE usuario = ? AND activo = 1",
          )
          .bind(passwordHash, usuario)
          .run();
        if (!result.meta?.changes)
          return reply({ error: "Usuario no encontrado o desactivado" }, 404);
        return reply({ actualizado: true });
      } catch (e) {
        console.error(e);
        return reply({ error: "No se pudo actualizar la contraseña en D1" }, 500);
      }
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

