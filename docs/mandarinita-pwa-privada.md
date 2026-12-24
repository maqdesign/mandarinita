# Una app privada de Mandarinita

Administración y Taller comparten el manifiesto `editor.webmanifest`. Conserva el identificador histórico `/editor` y la misma ubicación del manifiesto; el inicio de nuevas instalaciones es `/admin`. El Administrador enlaza al Taller y viceversa dentro de la misma ventana. Algunos lanzadores muestran los accesos directos a ambos.

La cuenta, la sesión y el almacenamiento de borradores conservan su flujo actual. No hay nuevas variables ni secretos. El service worker conserva su URL y no entrega desde caché HTML privado, API ni datos del Administrador. La instalación no concede permisos ni habilita el trabajo sin conexión en el Administrador.

El ícono usa el símbolo vectorial oficial ya existente en `assets/favicon.svg`, sin modificarlo. Fondo crema, sin letras ni degradados. La variante de Android conserva el símbolo dentro del área segura circular; iOS usa una imagen cuadrada opaca para aplicar su propia máscara.

Comprobación reproducible: `WEBKIT_EXECUTABLE=/ruta/webkit python scripts/test-private-workspace-pwa-webkit.py`. Usa servidor local, sesión ficticia y bloquea escritura. No simula la instalación real del sistema operativo. Un ícono que ya esté instalado puede no actualizarse de inmediato.
