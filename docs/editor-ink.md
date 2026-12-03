# Herramientas de tinta

Los dos lienzos del Taller usan la misma punta, grosor por herramienta, color y modo de borrador:

- **Grafito:** usa el perfil Pencil de Grafo como referencia y dibuja grano seco vectorial; la presión y la inclinación cambian la huella.
- **Bolígrafo, felpa y pluma:** punta fina, punta más ancha suave y punta sensible a dirección y presión, respectivamente.
- **Marcador:** se pinta como una sola huella al 50 %. No se acumula opacidad dentro del mismo trazo.
- **Borrador:** «Parte» recorta los cruces con el barrido, «Trazo» elimina la línea completa. La acción es reversible con Deshacer. En el Taller de piezas actúa en la capa activa; en la viñeta, sobre tinta visible y no bloqueada. No borra imágenes.
- **Paleta:** los mismos colores con nombre, elección de color libre y grosores visuales. El control del dedo sigue siendo independiente de la punta, sin dibujar por defecto.

Los perfiles de opacidad/ancho y el recorte geométrico se adaptaron del Grafo del propio autor (src/strokeStyle.js, src/responsiveInk.js y src/eraser.js de 552f8b4327ec21e305c1448ab1271c24d6886ac8). Esta adaptación conserva los trazos como vectores editables. No incorpora React ni copia las puntas experimentales Hokusai/Washes, que requieren una integración y revisión de licencias aparte. El lienzo y las exportaciones SVG/PNG comparten la geometría. Los trazos antiguos conservan su perfil. Para rellenar un contorno de Grafito o Marcador en una pieza se recomienda usar una capa final con Bolígrafo, Felpa o Pluma y activar «Relleno automático».

Las pruebas Playwright generan eventos Pointer Events sintéticos, sin publicar ni usar datos reales. No reproducen la presión ni la latencia de un Apple Pencil físico.
