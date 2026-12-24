# Herramientas de tinta

Los dos lienzos del Taller usan la misma punta, grosor por herramienta, color y modo de borrador:

- **Grafito:** usa el perfil Pencil de Grafo como referencia y dibuja grano seco vectorial; la presión y la inclinación cambian la huella.
- **Bolígrafo, felpa y pluma:** punta fina, punta más ancha suave y punta sensible a dirección y presión, respectivamente.
- **Marcador:** se pinta como una sola huella al 50 %. No se acumula opacidad dentro del mismo trazo.
- **Borrador:** «Parte» recorta los cruces con el barrido, «Trazo» elimina la línea completa. La acción es reversible con Deshacer. En el Taller de piezas actúa en la capa activa; en la viñeta, sobre tinta visible y no bloqueada. No borra imágenes.
- **Paleta:** los mismos colores con nombre, elección de color libre y grosores visuales. El control del dedo sigue siendo independiente de la punta, sin dibujar por defecto.

Los perfiles de opacidad/ancho y el recorte geométrico se adaptaron del Grafo del propio autor (src/strokeStyle.js, src/responsiveInk.js y src/eraser.js de 552f8b4327ec21e305c1448ab1271c24d6886ac8). Esta adaptación conserva los trazos como vectores editables. No incorpora React ni copia las puntas experimentales Hokusai/Washes, que requieren una integración y revisión de licencias aparte. El lienzo y las exportaciones SVG/PNG comparten la geometría. Los trazos antiguos conservan su perfil. Para rellenar un contorno de Grafito o Marcador en una pieza se recomienda usar una capa final con Bolígrafo, Felpa o Pluma y activar «Relleno automático».

Las pruebas Playwright generan eventos Pointer Events sintéticos, sin publicar ni usar datos reales. No reproducen la presión ni la latencia de un Apple Pencil físico.

## Cubeta de relleno

Selecciona **Rellenar**, escoge un color y toca dentro de un contorno hecho de un solo trazo. La abertura máxima es compartida por los dos lienzos y se puede ajustar de 0 a 32 unidades del dibujo (no aumenta con el zoom); el valor inicial es 14. Una abertura grande respecto a la forma, un trazo recto o un contorno que se cruza no se rellenan. Cuando hay figuras anidadas, se rellena la más pequeña que contiene el punto. En una pieza solo se rellena la capa activa; en una viñeta se excluyen capas bloqueadas u ocultas.

La cubeta añade color vectorial al interior sin redibujar la línea ni colorear el fondo. El relleno se puede deshacer, se conserva al guardar y al exportar, y desaparece si la goma corta el contorno. No combina varios trazos, no modifica imágenes y no es un relleno por píxeles. El relleno automático de piezas sigue disponible como opción separada.

## Preparar la viñeta y la pieza

Al abrir el editor, la punta activa es **Pluma** y la tinta es **Contorno Mandarinita** (`#55504D`, el trazo oscuro del isotipo SVG oficial). Negro sigue en la paleta. Cambiar la punta o el color en un lienzo cambia la herramienta activa en el otro, no modifica tinta guardada.

**Nueva capa de dibujo** crea una capa vacía y lista para dibujar en ambos lienzos. En una viñeta, **Capa** añade más trazos a la capa activa; cerrarla devuelve los trazos sueltos. El Taller de piezas sigue usando la capa o parte activa. El borrador se ve durante el movimiento y se deshace de una sola vez al terminar el gesto.

En el lienzo de episodios, **Separado** crea partes independientes si un trazo atraviesa el borde de la viñeta. **Continuo** lo conserva como un solo dibujo que se puede mover desde cualquiera de las dos viñetas, y cada exportación sigue recortada a su propio marco. Se elige antes de iniciar el trazo; no cambia dibujos guardados previamente. El zoom con dos dedos sigue el punto bajo el centro del gesto sin reconstruir las viñetas.

Con el dibujo al dedo desactivado, un dedo sigue tocando herramientas y permitiendo poner o arrastrar componentes. En la biblioteca se puede arrastrar lateralmente una tarjeta o tomarla por su agarre; el arrastre vertical normal desplaza el catálogo. En el lienzo vacío, el dedo mueve la vista sin dejar tinta.
