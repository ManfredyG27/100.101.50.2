# Face to Face: GitHub + Cloudflare D1

Archivos de GitHub Pages: `index.html`, `app.js`, `styles.css`.
Archivo para Cloudflare Worker: `worker.js` (no se ejecuta en GitHub Pages).

1. Publica `worker.js` en el Worker `face-to-face-api` y conserva el binding
   D1 **DB_face_to_face** hacia **facetoface**.
2. Configura los secretos **SESSION_SECRET** (aleatorio, al menos 32 caracteres)
   y **ADMIN_TOKEN** en el Worker. No los agregues al repositorio.
3. Publica `index.html`, `app.js` y `styles.css` en GitHub Pages.
4. Inicia sesión con `usuario` y contraseña de una cuenta activa en la tabla
   `usuarios`. El rol se toma de `usuarios.rol`.
5. Si los hashes existentes no usan el formato PBKDF2 del Worker, restablece
   cada contraseña activa siguiendo `INSTRUCCIONES.txt`.
6. La importación de Excel requiere sesión de supervisor y también
   **ADMIN_TOKEN**.

La tabla `participantes` debe existir con el esquema usado por el Worker.
La importación actualiza o agrega registros por ID y conserva avances que no
vengan en la importación. Si falla un bloque, los anteriores pueden haberse
guardado; se puede reintentar porque UPSERT evita duplicados.

La URL de API configurada en `app.js` es
`https://face-to-face-api.iphone-antonio27.workers.dev`.
Tanto el inicio de sesión como la consulta de participantes se procesan en el
Worker. Las sesiones duran 4 horas; los vendedores solo pueden consultar las
categorías permitidas y los supervisores pueden importar datos.
