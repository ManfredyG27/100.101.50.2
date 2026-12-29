# Face to Face: GitHub + Cloudflare D1

Archivos de GitHub: `index.html`, `app.js`, `styles.css`.
Archivo para Cloudflare Worker: `worker.js` (NO se ejecuta en GitHub Pages).

1. En Cloudflare Workers & Pages > `face-to-face-api` > Edit code, reemplaza el Worker por `worker.js` y despliega.
2. Conserva el binding D1 **DB_face_to_face** hacia **facetoface**.
3. En Settings > Variables and Secrets crea un secreto **ADMIN_TOKEN** con un valor aleatorio largo. No lo subas a GitHub.
4. En GitHub reemplaza los 3 archivos web en la raíz del repositorio y haz commit. Espera a que Cloudflare Pages despliegue el commit conectado a GitHub.
5. Abre la web, entra a **Cargar participantes desde Excel** y comprueba el estado de D1.
6. Para importar, escribe el token administrador y carga el Excel. La lectura pública no requiere token.

La tabla `participantes` debe existir con las 17 columnas verificadas previamente. No se modifica el esquema.
La importación actualiza o agrega registros por ID, pero no borra los registros antiguos ausentes del Excel. Se conservan avances si no vienen en la importación.
Si falla un bloque, los anteriores pueden haberse guardado. Reintenta la importación completa (UPSERT evita duplicados).
La URL de API configurada en `app.js` es `https://face-to-face-api.iphone-antonio27.workers.dev`.
**Seguridad:** GET es público, por lo que la tabla de participantes es consultable sin autenticación. Si no quieres exponer nombres y códigos, hay que añadir acceso autenticado de lectura antes de publicar.
**Alcance:** conserva las reglas y navegación del último GitHub adjunto; no añade la regla de 30 productos que no existe en esa versión.
