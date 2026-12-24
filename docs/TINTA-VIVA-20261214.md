# Tinta viva: curva común con Grafo

- Mantener los mismos radios normalizados para la presión real y modular suavemente con mouse, sin simular presión sobre el Pencil.
- Usar el mismo contorno en la vista en vivo, edición y exportación. Mantener grosor por defecto del Taller.
- Pruebas: `node --test scripts/test-tinta-viva.mjs`.
- No promover hasta probar un trazo real con Apple Pencil y revisar que el PNG se vea igual que el lienzo.

- Textura de papel: modulación determinista de los bordes sin mover el centro del trazo ni perder presión. Los trazos nuevos guardan su estilo; los hechos con la primera versión conservan el borde original. La vista previa y la exportación usan la misma geometría.
