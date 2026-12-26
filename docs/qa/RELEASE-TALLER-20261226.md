# Candidato de release Taller · 26 diciembre 2026
Estado: NO-GO hasta revisión. No se ha desplegado ni se ha escrito a bases o perfiles reales.

## Alcance
Base main 9c5c579; QA canónico PR93 68193a3, 64 commits ahead, 86 archivos modificados antes de este RC.
PR73/74/75/77/78/80/81/82/83/85/86/87/88/89/90/91/92 son ancestros reales de PR93. Incluye papel cebolla, animación/audio, biblioteca original, marca/mercancía, notas/capa privada, Gajitos. PR71 y PR72 ya están en main. PR68 (miniaturas y cabezal timeline) tiene dos commits divergentes; revisar y portar aparte, no fusionar ciegamente. PR70 tienda pública y PR76/84 Club Gajos quedan fuera; no habilitar comercio, cuenta, suscripción ni promociones. PR94 Lighthouse independiente.
 
## Cambios candidatos
- Tres composiciones de diseños de una viñeta: jerarquía de titulares, alineaciones, tipografías locales y recortes originales independientes. No se reescriben borradores previos.
- Versiones coherentes editor CSS/JS/publicador/service worker. El cache debe invalidarse sin perder borradores.
- Rutas exactas de propietario para biblioteca, paleta, Gajos de papel; hosts canónicos QA y mandarinita.art únicamente. Middleware conserva sesión/email permitido, privado/no-store/noindex. Demo de papel cebolla permanece solo QA. No cambios de credenciales, permisos o bindings; modo local QA sigue sin sincronizar a producción.
 
## Evidencia
- Chromium simulado: notas/ZIP revisión/.mandarinita editable/reimportación/igualdad de imágenes/legacy en 390×844 y 1194×834.
- Gajitos: tres presets, JPG 1080×1080 / 1080×1350, selector tipo publicación independiente de destino, ensayo Meta interceptado sin publicación.
- Node: pruebas de middleware (hosts exactos y sesión falsa/sin sesión), catálogo y variantes, sincronización aislada, exportación de capa privada. Scheduler SQLite sintético, sin llamada externa.
 
## GO pendiente
1. Revisar cambios de middleware y API auth/sync contra configuración de producción, exclusivamente mediante lectura. Verificar R2/D1, ETag/restauración, sesión propietario y aislamiento; no usar borradores reales para pruebas de escritura.
2. Prueba física iPhone: reabrir después de actualizar, importar/exportar, selección Gajitos no consume número. Probar iPad/Apple Pencil: capa boceto a 35%, ocultar al exportar, notas sobre lienzo, papel cebolla, gesto y audio.
3. Aprobar las composiciones visuales y confirmar que catálogos de recursos ya aprobados son accesibles únicamente al dueño. Verificar no-store y caché de scripts actual.
4. Revisar separadamente PR68 (timeline), no presentar como entregada. Revisar riesgo de publicar Gajitos como página pública y snapshots/orden si se decide incluir esa función.
5. Autorización explícita de Mauricio antes de merge/deploy. Plan de reversión al despliegue estable b561a19e-88b4-45d0-8ddb-51f9161f6d26, sin borrar datos. Estimación 30–45 min de despliegue/verificación después de aprobación y pruebas físicas satisfactorias, no promesa de hora hasta resolver los gates.
