# Programación de Instagram

En el Taller, programa una o varias publicaciones con fecha y hora de Santo Domingo. Una publicación programada requiere una confirmación explícita y conserva las viñetas y el texto exacto de ese momento. Cambiar el proyecto no cambia la cola: cancela y vuelve a programar si necesitas editarla. Una prueba de carrusel o un guardado en la web no crea trabajos de Instagram.

**No activar con trabajos existentes sin inspeccionar la cola.** Este cambio no publica nada por sí mismo.

## Producción

1. Aplicar la migración aditiva `migrations/0008_instagram_schedule.sql` en D1. Vincular esa base al proyecto Pages como `META_INSTAGRAM_SCHEDULE_DB`. No usar bases o almacenamiento de producción en previews.
2. Pages sigue usando el secreto `META_INSTAGRAM_PRODUCTION_TOKEN` y el bucket privado `META_INSTAGRAM_PRODUCTION_MEDIA`. No copiar el token a otro servicio, mostrarlo ni cambiar su valor. Confirmar también `MANDARINITA_SYNC_EMAIL`. Mantener `META_INSTAGRAM_SCHEDULER_ENABLED` apagado hasta estar listos.
3. Generar un secreto aleatorio nuevo (32 bytes o más) para el programador y guardarlo como secreto `META_INSTAGRAM_SCHEDULER_SECRET` tanto en Pages producción como en el Worker de cron. No anotar el valor en configuración o logs. En el Worker no hacen falta token de Meta, R2 ni permisos de usuario.
4. Aplicar la migración aditiva `0009_instagram_dispatch_diagnostics.sql`; el Worker usa el mismo D1 solo para guardar una marca operativa del último intento. Desplegar el Worker con entrada `workers/instagram-scheduler.js` como módulos (incluye `functions/_lib/instagram-scheduler-auth.js`). Sin manejador HTTP, vista previa pública ni subdominio workers.dev. Añadir Cron Trigger `* * * * *`. La observabilidad registra solo fase, hora y código de respuesta, nunca títulos, leyendas, imágenes, secretos ni HMAC.
5. Tras desplegar Pages y el Worker preparado, habilitar `META_INSTAGRAM_SCHEDULER_ENABLED=true` solo en Pages producción. Obtener un primer heartbeat real del cron y verificar que la lista autenticada devuelve `enabled:true`, una lista vacía, y el callback sin firma devuelve 404. No publicar un trabajo real para probar una instalación. Eliminar la variable o ponerla en `false` es el interruptor de pausa (el cambio puede requerir redespliegue).
6. En R2 configurar borrado por prefijo `ig-scheduled/` después de 185 días como red de seguridad de subidas huérfanas; la operación borra normalmente los archivos al cancelar, completar o expirar. Mantener la regla existente `ig-qa/` solo para archivos temporales, no para el material programado. Los recibos `ig-publish-receipts/` respaldan la protección de duplicados y no son imágenes.

## Garantías y límites

- Web e Instagram son destinos separados. Ni esta API ni el Worker publican la web.
- El minuto seleccionado se convierte a UTC desde Santo Domingo; Cloudflare puede correr unos segundos o minutos después. Pasados 30 minutos, se cancela la ejecución tardía. No se debería anunciar una puntualidad al segundo.
- Solo se cancela en estado `scheduled`; en `processing` no se promete reversión. Si Meta no confirma la publicación o se pierde la ejecución, aparece `uncertain` y no se reintenta sin que la persona confirme su estado. Comprueba el perfil antes de repetir una publicación incierta.
- Caducidad/renovación del token Meta, cuotas, permisos y caídas pueden causar un fallo visible. Una actualización del contenido no autoriza a reprogramar un trabajo existente.
- El callback no admite instrucciones ni identificadores del exterior. Exige de forma criptográfica POST, ruta exacta, fecha reciente y cuerpo vacío; los reclamos en D1 evitan duplicados aun si se repite. Las viñetas programadas son privadas. Meta solo obtiene enlaces temporales durante el intento, mediante las rutas existentes de JPG.
