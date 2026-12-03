# Unificar el dibujo de Mandarinita

## Base verificada

- [Taller de producción](https://github.com/maqdesign/mandarinita/commit/d15863f34b15b72a8a204af9d7cf135953df5030): el lienzo de viñetas tiene entrada, vista SVG y exportación PNG/JPG/SVG separadas. Depende de capturar el puntero y pierde los trazos cortos en cancelación.
- [Taller de piezas](https://github.com/maqdesign/mandarinita/commit/0049534386cb88bfbadc96db41f690f667f79443): solo en `mandarinita-editor-preview`. Ya permite capas, parte/lado/variante, referencia, pan/zoom, historial y guardar/insertar en el mismo proyecto. No comparte biblioteca entre proyectos ni tiene pivotes o esqueleto. Está 26 commits por delante y 50 por detrás de la base observada, con 46 archivos distintos. Portar lo necesario desde `#component-studio-dialog` y `componentBegin/Move/FinishStroke`; no fusionar toda la rama que modificaría auth, CMS, publicación y almacenamiento.
- [Grafo probado](https://github.com/maqdesign/grafo/commit/93e8d7b1e63cafbd26861863cb09b6a170f9c096): `pointerInput.js`, `pendingInkBuffer.js`, `strokeGroups.js`, `pencilDynamics.js`, `responsiveInk.js` e `inkCanvas.js`. Diez pruebas portables sobre su código real pasaron. El experimento de eventos predichos no dio buen resultado físico; no se propone como base. El Lápiz sirve de referencia para presión e inclinación, no como carbón terminado.

## Iteraciones

1. Compartir una entrada de puntero para ambos lienzos con identidad, coalescencia, respaldo de captura, conservación de muestras tras cancelación o pérdida, puntos aislados y separación lápiz/dedos. Cada superficie transforma sus coordenadas: viñetas continuas vs. un lienzo de piezas con zoom. Registrar cada pasada como una sola operación reversible.
2. Usar la misma barra y pinceles con un rótulo visible **Viñeta N** o **Taller de piezas · [parte]**. Una sola geometría para pantalla, guardado, miniatura, SVG y PNG/JPG. Mantener compatibilidad con trazos heredados. Boceto con carbón de grano determinista, tinta, color, goma y relleno de contornos cerrados; capas con nombre, opacidad, visibilidad y bloqueo. Por defecto, la capa Boceto no sale en la exportación.
3. Guardar piezas versionadas y reutilizables entre episodios; al insertar, crear una copia editable que no cambie otros episodios. Adelantar `componentId`, `partId`, `parentId`, pivote y transformaciones locales: primero rotar una pierna desde la cadera. Separar rig, línea de tiempo, audio y Reels. No prometer música del catálogo de Instagram hasta verificar el flujo exacto; evaluar un Reel con audio propio o autorizado.
4. Reutilizar el lienzo de artes y sus estilos de texto en un flujo **Crear arte → Guardar borrador de banner**. Las capas y textos se conservan editables y el arte se previsualiza en horizontal/vertical. No sustituir el banner activo solo por guardar el arte.

**Motor recomendado:** mantener SVG/Canvas con entrada compartida. [Perfect Freehand](https://github.com/steveruizok/perfect-freehand) sirve para contornos de presión, no para recuperar eventos perdidos. [Paper.js](https://paperjs.org/reference/pathitem/) se justifica solo si se necesitan operaciones complejas entre contornos.

## Pruebas

- WebKit y Chromium, móvil, iPad vertical/horizontal y escritorio; 20 puntos y rayas rápidas, captura fallida/perdida, cancelación, eventos atrasados y lápiz + dos dedos. Nunca cambiar un trazo por otro.
- Mantener continuidad entre viñetas, coincidencia con zoom y DPR 1/2/3, presión/inclinación sintética y operación única al deshacer. No borrar una capa bloqueada.
- Boceto oculto sin exportar, tinta de la misma forma en pantalla/PNG/JPG/SVG, relleno sin inundar el fondo y guardar/reabrir/insertar una pierna como copia editable.
- Interceptar todas las escrituras públicas. Reprobar `Probar sin publicar`, sincronización y proyectos antiguos. No depender de una sesión del propietario para las pruebas automáticas.
- Emulación no mide latencia real, presión/tilt físicos o Scribble de iPadOS. Reportar el límite en vez de declarar validado un Apple Pencil físico.
