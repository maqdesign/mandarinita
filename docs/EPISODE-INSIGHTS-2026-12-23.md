# Rendimiento orientado a decisiones

## Pregunta editorial
¿Qué episodios generan interés y cuáles conviene volver a mostrar? La sección Rendimiento ordena cada episodio por una métrica elegida y explica qué siguiente experimento puede justificarse con la evidencia.

- **Visitas a enlaces individuales**: desglosa los registros existentes de `/share/<episodio>` y `/share/en/<episodio>`. Español e inglés se consolidan por ID del episodio.
- **Aperturas dentro del lector**: nuevo contador agregado y anónimo por fecha local y episodio. Una apertura de cada episodio por carga de página (no cada viñeta). Los enlaces antiguos y las aperturas pueden solaparse; no se suman.
- El ranking incluye título y número cuando hay coincidencia con el catálogo público, búsqueda, proporción dentro de la métrica y comparación con el periodo previo cuando existe historial completo. Las variaciones excluyen la jornada en curso.
- No significa "me gusta", visitantes únicos, personas que terminaron el episodio ni tasa de conversión. Favoritos locales no se convierten en estadísticas de audiencia.
- La sugerencia es una hipótesis editorial: con muestras pequeñas o empates se propone observar más días, no afirmar una tendencia. Con señal suficiente, probar el episodio destacado y comparar periodos.
- No se registran identificadores personales, cookies, direcciones IP, huellas ni contenidos de lectura. Se excluyen previsualizaciones y agentes identificables como bots; el contador no es antifraude.

## Activación y comprobación
1. La migración aditiva `0010_episode_insights.sql` crea la tabla de aperturas agregadas. No altera las vistas históricas, no retroalimenta y no elimina datos.
2. Antes de publicar, revisar la vista responsive y los estados vacíos con datos sintéticos. Verificar que el acceso admin siga privado con la cuenta autorizada.
3. Aplicar la migración únicamente a la base vinculada a Mandarinita y verificar después con un episodio público. La API del panel tolera la tabla ausente y sigue mostrando las visitas a enlaces directos de histórico.
4. Considerar un límite de solicitudes de borde para `POST /api/episode-open` si el volumen crece o hay abuso; no se impone un nuevo servicio de pago.
5. Pruebas locales: `node scripts/test-admin-insights.mjs` y `node scripts/test-episode-insights.mjs`. No ejecutar eventos contra producción durante QA: se usan SQLite en memoria e identidades ficticias.

