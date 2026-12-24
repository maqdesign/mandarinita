# Rendimiento: comunidad y señales comerciales

**Estado: candidato de revisión privada, no desplegado, sin cambios en D1 de producción.** Las vistas históricas son solicitudes agregadas, no personas únicas. Las tablas de aperturas pueden estar vacías si aún no hay tráfico medido o si falla la instrumentación. La rama añade diagnóstico de errores sin datos personales; las pruebas contra el endpoint se ejecutan con SQLite en memoria. No inferimos que fallara el contador ni que no hubiera lectores.

## Métricas y límites
- Las vistas históricas y el ranking de episodios se conservan. Los tests/manual QA usan preview o el parámetro analytics-qa y no se añaden vistas reales ficticias.
- Origen (Instagram, Facebook, WhatsApp, búsqueda, compartido, directo/interno, otro) por categoría de UTM o dominio reconocido; no enviar URL ni texto de referrer.
- Embudo de navegador opt-in: llegada con interacción confiable, primera apertura, elegibilidad para final, final, siguiente y regreso en un día distinto. Un evento por etapa por pestaña/día; no identifica lectores únicos ni retención por persona; no sumar a vistas. El estado local conserva solo preferencia, fecha y categorías; se elimina al desactivar. Los usuarios sin consentimiento siguen leyendo sin obstáculos. DNT/GPC excluyen la nueva medición.
- Mercado: prueba de arte por producto, agregada solo tras selección explícita y consentimiento. No se registran frases escritas por el cliente. API valida ID contra catálogo público; se distingue solicitud de cotización real (inbox producción, arte principal) de prueba de diseño. No equivale a venta.
- Auditoría: public_reader_journey_daily y public_merch_interest_daily. Los valores son agregados y estimaciones; la protección contra bots conocidos y gestos de navegador no es prueba criptográfica de humanidad. El futuro Club Gajos requiere ledger autenticado y antifraude independiente. Con menos de diez llegadas no recomendamos canales o mercancía basándonos en estas cifras.

## Activación
1. Revisar código, pruebas y privacidad de consentimiento. Aplicar migración aditiva 0013 solo a la D1 correcta después de autorización; 0012 queda reservada para PR de taller público.
2. Definir JOURNEY_METRICS_ENABLED=true solo cuando esté aprobado el aviso y la migración. La UI de consentimiento no aparece antes.
3. Integrar el hook window.MandarinitaAudience?.artTrial(product, artId) en los manejadores de selección efectiva de producto y arte del taller público (no en render, arranque ni restauración); cargar /audience-insights.js?v=1 antes del módulo del taller. Habilitar MERCH_INSIGHTS_ENABLED=true únicamente cuando el taller está listo y su catálogo público verificado. No habilita cobros o solicitudes por sí mismo.
4. Validar en preview aislado, sin escribir datos de prueba a producción. Al llegar tráfico real, comprobar registros y tasas coherentes. No activar métricas de regreso ni envíos promocionales sin consentimiento.

Pruebas: node --test scripts/test-admin-insights.mjs scripts/test-episode-insights.mjs scripts/test-audience-insights.mjs.
