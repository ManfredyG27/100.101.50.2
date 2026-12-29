// Publicar en Cloudflare Worker face-to-face-api.
// Binding D1 existente: DB_face_to_face. Configurar secreto ADMIN_TOKEN.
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
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
};
function output(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (url.pathname !== "/participantes")
      return output({ error: "Ruta no encontrada" }, 404);
    if (!env.DB_face_to_face)
      return output({ error: "Falta binding DB_face_to_face" }, 503);
    try {
      if (request.method === "GET") {
        const { results } = await env.DB_face_to_face.prepare(
          "SELECT * FROM participantes ORDER BY canal, llave, nombre",
        ).all();
        return output({ participantes: results });
      }
      if (request.method !== "POST")
        return output({ error: "Método no permitido" }, 405);
      if (!env.ADMIN_TOKEN)
        return output(
          { error: "Configura ADMIN_TOKEN como secreto del Worker" },
          503,
        );
      if (request.headers.get("Authorization") !== "Bearer " + env.ADMIN_TOKEN)
        return output({ error: "No autorizado" }, 401);
      const { participantes } = await request.json();
      if (
        !Array.isArray(participantes) ||
        !participantes.length ||
        participantes.length > 50
      )
        return output(
          { error: "Envía de 1 a 50 participantes por bloque" },
          400,
        );
      const seen = new Set(),
        statements = [];
      for (const row of participantes) {
        if (
          !row ||
          !String(row.id || "").trim() ||
          !String(row.canal || "").trim() ||
          !String(row.llave || "").trim() ||
          !String(row.nombre || "").trim()
        )
          return output({ error: "Faltan campos obligatorios" }, 400);
        if (seen.has(String(row.id)))
          return output({ error: "ID repetido" }, 400);
        seen.add(String(row.id));
        const vals = COLS.map((c) =>
          NUMS.has(c)
            ? row[c] === null || row[c] === undefined
              ? null
              : Number(row[c])
            : String(row[c] ?? ""),
        );
        if (
          vals.some(
            (v, i) =>
              NUMS.has(COLS[i]) &&
              v !== null &&
              (!Number.isSafeInteger(v) || v < 0),
          )
        )
          return output({ error: "Cantidad inválida" }, 400);
        const update = COLS.filter((c) => c !== "id")
          .map((c) =>
            c.startsWith("avance_")
              ? `${c}=COALESCE(excluded.${c},participantes.${c})`
              : `${c}=excluded.${c}`,
          )
          .join(",");
        const sql = `INSERT INTO participantes (${COLS.join(",")}) VALUES (${COLS.map(() => "?").join(",")}) ON CONFLICT(id) DO UPDATE SET ${update}, fecha_actualizacion=CURRENT_TIMESTAMP`;
        statements.push(env.DB_face_to_face.prepare(sql).bind(...vals));
      }
      await env.DB_face_to_face.batch(statements);
      return output({ guardados: participantes.length });
    } catch (error) {
      console.error(error);
      return output({ error: "No se pudo procesar la solicitud en D1" }, 500);
    }
  },
};
