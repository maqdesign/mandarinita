# Mandarinita · revisión antes de publicar

Se usó WebKit con 390 × 844 (móvil), 820 × 1180 (tableta) y 1440 × 900 (escritorio), más una comprobación horizontal del banner. No se publicaron episodios ni se enviaron formularios a producción.

| Área | Hallazgo verificado | Primera mejora |
| --- | --- | --- |
| Web pública | Inicio, archivo, personajes, bocetos y servicios cargaron en vivo. Búsqueda abre, acepta texto y cierra con Escape. En móvil, la viñeta destacada existente empezaba cerca de y=665 px y solo medía 180 px de ancho. | Viñeta protagonista y etiqueta única junto a su título. En un caso 4:5 aislado, arte completo a partir de y=246 px, antes de la descripción. Título más compacto. |
| Contraste del banner | Marrón oscuro sobre naranja oficial: 5.40:1. | Mantener la combinación accesible, con menos adorno y jerarquía más clara. El mínimo para texto normal es 4.5:1 según [W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). |
| Admin de banners | Guardar quedaba recortado en el móvil; la vista se iba a más de 2,000 px. | Guardar visible, un botón que lleva directo a la vista previa y mayor ancho en tableta. En escritorio, la vista comienza cerca de y=277 px. Probado con sesión y banners simulados. |
| Rendimiento | No existía la tabla de vistas en la base conectada. Aplicada en producción la migración aditiva existente; ya hay vistas nuevas registradas. | Excluir bot/prefetch identificable, vistas privadas y rutas que no existen en el catálogo de páginas. Medir páginas vistas, no personas. El contador no tiene historial anterior. |
| Buzón | No había consultas guardadas en producción al comprobarlo. Verificado formulario → guardado → buzón → cambio de estado con funciones reales e SQLite local; en UI se usaron datos ficticios. | No se enviaron ni se leyeron mensajes de clientes. |
| Taller | Continuidad carecía de firma y el logo de algunos marcos partía del borde superior. | Continuidad por defecto en borradores nuevos, sin sobrescribir las opciones guardadas; logo SVG oficial y copyright discreto solo al cierre. Inspeccionados los cuatro estilos en 4:5 y Continuidad también en 1:1 y 3:2. |

El recorrido de publicación se ha ensayado sin publicar; Meta aceptó el carrusel en producción, pero no se ha hecho un estreno real completo. El plan de [dibujo unificado](EDITOR-DRAWING-UNIFICATION.md) separa la corrección de los trazos del resto de herramientas.

## Segunda entrega: dibujo y taller de piezas

- Compartimos la entrada del lápiz entre el lienzo y **Taller de piezas**. En WebKit, el lienzo mantuvo puntos rápidos, presión muestreada, trazos interrumpidos, cruce de viñetas y deshacer/rehacer; el borrador respeta bloqueos.
- En 390, 820 y 1440 px creamos un brazo, guardamos su variante, recargamos el editor y lo insertamos como capa editable. La pieza queda en el proyecto; no es aún una biblioteca entre episodios. La entrada física del Apple Pencil, carbón con grano y paridad de apariencias de pinceles siguen pendientes.
- Las cuatro plantillas renderizaron en 3:2, 1:1 y 4:5 con un título curvo de muestra. La firma de Continuidad solo aparece al cierre.
- Pruebas repetibles: `scripts/test-ink-webkit.py`, `scripts/test-component-studio.py`, `scripts/test-export-webkit.py`. Usan un origen simulado; no publican.
