## Sincronización segura con Firebase

La API key web de Firebase puede verse desde el navegador y no es una contraseña. La seguridad real depende de Firestore y de las reglas incluidas en `firestore.rules`.

Antes de publicar:

1. Instala Firebase CLI y ejecuta `firebase login`.
2. Ejecuta `firebase use --add` y selecciona el proyecto `timesound-7f7e1`.
3. Ejecuta `firebase deploy --only firestore:rules`.
4. En Firebase Authentication, configura solo los dominios autorizados que realmente uses.
5. En Google Cloud, restringe la API key web a tu sitio de Vercel y a los dominios personalizados, permitiendo únicamente Firebase Authentication y Cloud Firestore.
6. En Vercel, agrega la aplicación con `vercel.json`; no necesitas ni debes poner la API key web como variable secreta.

Las reglas permiten acceder únicamente al subárbol `users/{uid}/songs` del mismo usuario autenticado. Se rechazan todas las demás lecturas y escrituras.
