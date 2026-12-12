# Bitácora técnica del Taller de Mandarinita

Última actualización: 11 de diciembre de 2026.

## Para retomar

| Estado | Cambio | Evidencia o siguiente paso |
| --- | --- | --- |
| En el Taller oficial | Hoja de giros compacta, con espacio para dibujar y guía por parte. | [Versión de referencia](https://github.com/maqdesign/mandarinita/commit/286f0a4426e773a9aff58916c698437c52856072). |
| En el Taller oficial | Selector de expresión por ángulo y recortes originales en Componentes. | [Versión de referencia](https://github.com/maqdesign/mandarinita/commit/1ae71978044f23c917e7ae9e91c297fd965b87f9). |
| En rama, no publicado | Arrastrar color para rellenar en las viñetas; tolerancia de cierre compartida y ajustes de deshacer/rehacer con varios dedos en el Taller de piezas. | [Cambio y prueba reproducible](https://github.com/maqdesign/mandarinita/commit/fbcde9bcbb4038203ebed7c544ea43126a51865d). Verificado en WebKit con tres tamaños de pantalla; falta prueba en iPad con Apple Pencil físico. |
| Validado en producción | Un episodio programado salió tanto en web como en Instagram con el Taller cerrado. | «La pizza va así», 9 de diciembre: web a las 10:00 p. m.; Instagram a las 10:01 p. m., hora de Santo Domingo. |
| En rama, no publicado | Orden en Capas: indica dónde está la capa seleccionada y el arrastre sigue funcionando si falla la captura del puntero. | [Cambio y pruebas](https://github.com/maqdesign/mandarinita/commit/5c2bad66bed6f422cb50b0d5d592295af3f62eb7). WebKit: teléfono, tableta y escritorio; orden, teclado, foco y Deshacer. |
| En preview, no publicado | Lector público: navegación de viñetas sin sombras recortadas; Instagram y otras acciones en una fila aparte del contador. | [Preview del lector](https://preview-lector-controles.mandarinita-bbb.pages.dev/episodios?episode=ep-001-la-mosca) · [cambio](https://github.com/maqdesign/mandarinita/commit/25ff0c8382965760a2b1b526304eb05b76086e14). |
| Reemplazado en preview | El gesto del lector acompaña el dedo, vuelve si queda corto y responde al deslizamiento rápido; un gesto vertical no pasa de viñeta. | [Cambio y pruebas](https://github.com/maqdesign/mandarinita/commit/e7bf2c007661da33136dae6c055019d8c9c1eea7). WebKit en teléfono vertical/horizontal y tableta, con reducción de movimiento y carga lenta simulada. |
| En rama, no publicado | Los objetos se pueden agrandar más allá del borde; la exportación conserva el recorte de la viñeta. | [Cambio y pruebas](https://github.com/maqdesign/mandarinita/commit/235f182c0cf5629558f9deddc2492a376c2f37fa). WebKit en teléfono, tableta y escritorio; imagen girada, proporción, guardado y Deshacer/Rehacer. |
| En prueba, no publicado | El gesto horizontal vuelve a doblar la hoja y actualiza el contador; la ventana permanece fija. Hacia arriba muestra el título del próximo episodio antes de abrirlo. | [Cambio y pruebas](https://github.com/maqdesign/mandarinita/commit/77fd17dc6e636bd2531cc212bd0caf4eefba4fb5). WebKit con teléfono vertical/horizontal, tableta, carga lenta y reducción de movimiento. Falta confirmar la sensación en iPhone físico. |
| En el Taller oficial | Aerógrafo y Veladura con intensidad ajustable y recorte opcional dentro de un contorno dibujado. | [Cambio y pruebas](https://github.com/maqdesign/mandarinita/commit/a40cb74a089c27d8c9c1654571ea0ec8ea8a33c3). WebKit: recorte en vivo, historial, PNG/SVG e inserción desde el Taller de piezas. Cloudflare y marcador de versión oficial verificados; reversión disponible a `1ae7197`. Falta probar con Pencil físico; no aplica a recortes fotográficos. |
| En producción (11 dic 2026) | Tarjetas públicas 4:5 con relleno del arte en Inicio, Episodios y Calendario; previsualización social y descargas firmadas del Taller. Cotejo de las 14 fichas del elenco. | [Versión publicada](https://github.com/maqdesign/mandarinita/commit/f0a25d05120cc5ed005ee433b5217ababd26ae47); 36 apariciones nuevas verificadas en 24 episodios. Pruebas WebKit en tres tamaños y regresión de horarios de publicación. |
| Siguiente | Verificar el relleno y los gestos en hardware real, y conservar la opción de volver a la última versión estable antes de desplegar. | Probar por separado el lienzo de la viñeta y el Taller de piezas, con un proyecto de prueba. |

Al actualizar la bitácora, distinguir **En producción**, **En prueba** y **Pendiente**. Anotar qué se verificó, enlazar el cambio y dejar claro el siguiente paso. No guardar credenciales, datos de cuenta ni borradores editoriales en este repositorio.

## Histórico

Lo que sigue documenta la primera etapa. Para el estado actual, manda la tabla de arriba.

## Flujo actual

El taller está desplegado en `mandarinita.art` y en el preview de Cloudflare Pages. GitHub OAuth restringe el acceso a la cuenta autorizada y Pages Functions almacena los proyectos editables en el bucket privado R2 `mandarinita-editor-projects`. Los borradores se comparten entre dispositivos con la misma cuenta. El índice de proyectos usa metadatos ligeros; los documentos de la nube se descargan al abrirlos para evitar agotar la cuota local de Safari. El archivo editable también queda en el dispositivo cuando cabe.

El flujo cubre creación, composición, vista previa, exportación de revisión, publicación web y administración del catálogo publicado. La publicación genera PNG por viñeta, exige títulos en español e inglés y textos alternativos bilingües, sugiere metadatos de búsqueda y permite programar o retirar episodios. Publicar a Instagram o programar allí aún no está integrado.

`episodes.json` continúa siendo el archivo editorial existente y los episodios publicados desde el editor se guardan como manifiestos en R2; no se reescribe el catálogo estático. Los episodios se pueden administrar desde el editor y el buscador público consulta el índice combinado.

## Capacidades implementadas

- Biblioteca de componentes aprobados, alias para búsquedas y más espacio para capas.
- Composición multipanel; mover, seleccionar, redimensionar, bloquear, duplicar y reordenar elementos.
- Globos de diálogo, pensamiento, narración, voz fuerte y efectos; texto editable y crecimiento automático.
- Formatos Web 3:2, Instagram cuadrado 1:1 e Instagram vertical 4:5; el lienzo adopta el formato elegido y avisa de elementos fuera de cuadro.
- Borradores locales y en R2 privado, con sincronización entre dispositivos, carga de proyectos de nube al abrirlos, conflictos protegidos por ETag y paquete editable `.mandarinita`. El ZIP conserva el proyecto versionado (`schemaVersion: 1`) y valida estructura y archivos al importarse.
- Vista previa final y exportación de revisión. La publicación web desde el editor sube las viñetas, registra metadatos de búsqueda y accesibilidad y admite programación y retiro por fecha. Los episodios publicados se administran desde el editor.
- La cuota de Safari se controla con un índice remoto ligero: el taller no descarga todos los proyectos en cada dispositivo. Cuando una copia de nube se abre, el editor mantiene el documento en memoria y sincroniza los cambios sin exigir otra copia local completa.
- Tema oscuro, modo de lienzo amplio y trazos vectoriales básicos para ratón, dedo y Apple Pencil.

Los tamaños son presets iniciales basados en el inventario actual y las relaciones de aspecto comunes. Son una propuesta de trabajo, no un formato canónico obligatorio.

## Inventario y fidelidad

La biblioteca reconoce Mando y Señor Mandarino como una sola identidad con alias y variantes disponibles. Los recortes transparentes existentes se pueden colocar sin fondo. Los stickers existentes conservan su arte original. Las láminas con el mueble azul se muestran como referencias no insertables: quitar personas y globos exige un original por capas o una restauración manual revisada por Mauricio. La importación de dibujos permite incorporar arte propio; el editor no inventa variantes de personajes.

## Archivo e integración con IA

`.man` ya es una extensión conocida para fuentes de páginas de manual Unix/groff. Para evitar colisiones, el archivo nativo del editor usa `.mandarinita`; es un ZIP con `proyecto.json` y, al importar dibujos, sus datos de imagen. Ese JSON legible ofrece un formato de intercambio útil para ChatGPT, Codex, Claude y Gemini. Un siguiente paso puede definir un esquema versionado y un conjunto de operaciones/endpoint local o MCP para que los agentes editen borradores sin automatizar aprobación ni publicación.

## Guardado entre dispositivos

Pages Functions, GitHub OAuth y R2 privado ya están configurados y desplegados. La sesión se limita al correo autorizado y los secretos permanecen en Pages. La sincronización y sus límites están documentados en [EDITOR-CLOUD-SYNC.md](EDITOR-CLOUD-SYNC.md).

El historial privado y restaurable ya está implementado para borradores en la nube. La prioridad pendiente es revisar manualmente el flujo entre dispositivos, incluida la recuperación tras uso offline. No hay edición simultánea en vivo: las escrituras concurrentes quedan protegidas por ETags y requieren elegir qué versión conservar. R2 sigue siendo suficiente para el taller personal; una base relacional no aportaría valor claro mientras no haya flujos de equipo y consultas más complejas.

## Progreso del atlas piloto

Mando es el primer personaje en revisión: el catálogo enlaza 73 apariciones observables en treinta y cinco episodios y hay una hoja comparativa de paneles completos. Solo la pose sonriente con brazos levantados de 46.3 tiene un recorte de cuerpo completo con origen de episodio verificado. El retrato neutral de cabeza aún no tiene fuente de episodio asociada. No se ha construido rig ni se han añadido partes anatómicas separadas. El contrato de intercambio para importar futuras capas quedó especificado en [la guía de sprites](EDITOR-CHARACTER-SPRITES.md), pendiente de validarse con la primera muestra real de Procreate. Véase [atlas piloto de Mando](MANDO-PILOT-ATLAS.md).

El editor ya permite buscar entre las 424 imágenes de `assets/episodes/`, además de las referencias de personajes, usando etiquetas y notas visuales para localizar mobiliario, lugares, objetos, vehículos y fondos candidatos. En esta pasada se añadieron 30 paneles publicados en JPG que no estaban indexados y cinco archivos de episodio sin vínculo editorial, marcados en revisión. Las viñetas siguen siendo solo consulta y no se insertan como componentes. El atlas de personajes conserva 133 apariciones confirmadas de episodios y siete imágenes de personaje opacas; las etiquetas nuevas de la hoja de contacto no se promueven a identidades de personaje sin cotejo a resolución completa.

La última validación local confirmó la reapertura de un `.mandarinita` de dos viñetas con su capa, el rechazo de imágenes remotas al importar proyectos, la consulta offline del catálogo en la PWA y el manejo de cancelación de un trazo. Un navegador móvil simulado hizo zoom con pellizco de dos dedos (51% → 82%) y con rueda (82% → 92%), sin desbordamiento horizontal. Falta comprobar la sensación real en iPad y Apple Pencil.

## Próximos hitos

1. Verificar el flujo real entre iPhone, iPad y escritorio: abrir proyectos “En la nube”, editarlos, trabajar sin conexión y resolver cambios simultáneos sin perder trabajo.
2. Conectar y autorizar una Meta App para Instagram Graph API; después implementar el Worker programado y el calendario. Hasta contar con permisos y credenciales de Meta, la interfaz no debe indicar que una publicación de Instagram está en cola o publicada. La publicación web funciona de forma independiente.
4. Seguir aprobando recortes de personajes, objetos y fondos a partir de fuentes originales; las referencias pendientes no deben habilitarse como piezas insertables sin revisión.
5. Evaluar una interfaz de revisión previa al estreno que reúna títulos, textos alternativos, numeración, fechas, firma de marca y vista previa en una sola lista de comprobación.

## Animación: canciones completas y versiones por formato (11 dic 2026)

- Objetivo: animar una canción completa para YouTube en horizontal 16:9 (1920 × 1080) y sacar uno o varios cortes verticales 9:16 (1080 × 1920) para Reels. Los 10–15 segundos solo son una prueba técnica inicial, no un límite del Taller ni de los cortes.
- Una línea de tiempo maestra con el audio completo, forma de onda, marcadores y escenas. Papel cebolla regulable con fotogramas anteriores y posteriores en ambos formatos; previsualización sincronizada y MP4 con audio. Exportar la canción entera o un rango sin reemplazar el proyecto. No imponer al proyecto el límite de un canal; validar las reglas vigentes solo al publicar.
- Conversiones sin estirar ni destruir: conservar los trazos y capas en un lienzo de trabajo amplio. Cada formato guarda un encuadre independiente por escena: posición y escala uniforme, guías de zona segura, reencuadre y extensión lateral del fondo cuando haga falta. «Crear versión horizontal/vertical» conserva la original, la animación y los tiempos. Avisar cuando queden personajes o texto fuera del cuadro, con vista previa y ajuste manual por plano.
- Prueba de aceptación: crear primero en vertical, derivar 16:9 y volver al 9:16 sin pérdida de trazos ni desfase de audio. Exportar un MP4 16:9 por toda la canción y un MP4 9:16 de un rango del mismo proyecto.
- La regla de Mandarinita sigue siendo dibujo a mano. Suno Visuals es un experimento opcional con dibujos originales como referencia; si se usa un resultado, acreditar por pieza qué se hizo con apoyo de IA. No tratarlo como reemplazo del flujo dibujado.
- Separar el motor reutilizable (lienzo, capas, secuencia, audio, exportación) de la marca y de la edición/página pública. Cualquier reutilización deberá esperar a que el flujo de Mandarinita esté estable.

### Integración en el Taller: viñetas, fotogramas clave y letra

- Prueba en iPhone confirmada por Mauricio: el audio y los planos se sincronizan y se puede alternar entre horizontal y vertical. Fue una animática web aislada, no una función integrada ni publicada del Taller.
- El modo **Animación** debe abrirse dentro del Taller y aprovechar viñetas, capas y personajes existentes sin exportar y reimportar PNG. Guardar la secuencia aparte del episodio original, con Deshacer y Rehacer. Poder montar viñetas primero y añadir después dibujos cuadro a cuadro con papel cebolla.
- Línea de tiempo táctil: arrastrar y recortar planos, pellizcar para ampliar, mover el cabezal y ver la forma de onda. Mostrar pistas separadas para viñetas, audio, texto y efectos; exponer los fotogramas clave del elemento seleccionado, no los de toda la escena. Primera tanda: posición, escala, rotación y opacidad; texto y efectos por tramo sin alterar el dibujo base.
- Letra como pista editable: primero permitir pegar la letra y alinearla al audio por frases; ofrecer además **Generar desde la canción** sin exigir una letra previa. La voz cantada puede quedar tapada por la música: devolver una propuesta para revisar, marcar dudas y dejar ajustar texto y tiempos arrastrando cada frase. Probar con una canción real autorizada antes de elegir proveedor; no enviar audio a terceros por defecto. La letra va en una pista aparte del texto creativo y puede exportarse dentro del video o como archivo de subtítulos.
- Orden de implementación: integrar el montaje táctil y su guardado privado; añadir fotogramas clave, papel cebolla, efectos y texto; validar la alineación de una letra propia y después la transcripción directa. Mantener los encuadres 9:16 y 16:9 independientes y el audio como referencia común.

**En rama de prueba, no en producción (11 dic):** [montaje desde las viñetas del borrador y letra marcada a mano](https://github.com/maqdesign/mandarinita/commit/65481b2a2f9994f9fbe0da9a430daf2ef993981f). Permite cargar audio local, ajustar el inicio de planos, guardar encuadres 9:16 y 16:9, marcar y corregir frases, y exportar WebVTT. WebKit comprobó guardado y reapertura, audio de 122 segundos y que el episodio no se modifica. El guardado del montaje es local; la transcripción automática sigue pendiente.

**Exportación de video en preview:** [cambio probado](https://github.com/maqdesign/mandarinita/commit/b1c6fe2289f1b8cb2abdb1dd809f3bc507aee7bf). Exporta la pista completa con viñetas y letra incrustada en 1080 × 1920 o 1920 × 1080, sin archivos separados. Se comprobó audio no silencioso y fotogramas con y sin subtítulos al tiempo marcado en Chromium. MP4 depende del navegador; Chromium de QA usó WebM. Mauricio confirmó que le funcionó en su iPhone. Sigue sin publicar en el Taller oficial.

**Fragmentos en preview (11 dic):** [exportación por rango](https://github.com/maqdesign/mandarinita/commit/07daeea88b962932f39b6bb7caa46de2287aecb9). Elegir canción completa o un fragmento; marcar ambos extremos desde el cabezal y escuchar el corte antes de exportar. El clip mantiene audio, viñetas y letra sincronizada. No modifica el proyecto ni sustituye la opción completa. No publicado en el Taller oficial.

**Movimiento de cámara en preview (12 dic):** [encuadre inicial y final por viñeta](https://github.com/maqdesign/mandarinita/commit/e6e36f44488c27aca61dea951e36b4fb04a996ac). Pan y zoom con aceleración al inicio y frenado al final. Cada formato conserva su propio movimiento. Verificado en la vista previa WebKit y con vídeo completo y fragmento en Chromium. No incluye todavía animación de elementos individuales ni papel cebolla; sin cambios en producción.

**Textos en pantalla en preview (12 dic):** [títulos y onomatopeyas](https://github.com/maqdesign/mandarinita/commit/fe0cc16b42c2352df324e0d39ec06d8d811f88ea) con inicio, final y posición arriba o al centro. Pista independiente de la letra, incorporada al video completo y al fragmento; sin cambios en el .vtt ni en los dibujos. Probada en WebKit y exportada en Chromium, con verificación de los fotogramas antes, durante y después de cada texto. Sin publicar en producción.

**Estudio de animación rediseñado (12 dic):** [versión de prueba](https://github.com/maqdesign/mandarinita/commit/2dfe6bbac6535f226a7adcebda1ad4426169396f) con visor final del archivo generado, controles rápidos de tema, línea de tiempo e inspector. En las viñetas, las onomatopeyas nuevas tienen Lilita One por defecto y las existentes conservan su diseño hasta cambiarlo. Producción pendiente de aprobación. Después, prioridad Holoteles: confirmar qué sigue en Supabase y si cabe en Free antes del 20 de diciembre; no desconectar bases ni apps sin validar dependencias.
