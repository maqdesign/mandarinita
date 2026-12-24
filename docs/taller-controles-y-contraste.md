# Controles del Taller en pantallas estrechas y ambos temas

En el Taller principal se corrigió el corte de Vista previa en 320 px y la pérdida de la barra de herramientas en móviles horizontales entre 641 y 720 px. Los desplegables de Formato, Grosor y Color se ajustan al espacio visible; sus opciones pueden desplazarse si no caben. El Taller de piezas utiliza la anchura disponible en horizontal en lugar de comprimir el lienzo y las capas uno encima del otro.

Los textos de opciones principales ya no quedan blancos sobre naranja claro; los filtros, etiquetas y cierres reutilizan colores legibles de cada tema. Los colores de los dibujos no cambian. La revisión toma como referencia 4.5:1 para textos normales y 3:1 para textos grandes, de acuerdo con las reglas visuales del proyecto.

Prueba: `WEBKIT_EXECUTABLE=/ruta/webkit python scripts/test-workbench-viewport-contrast-webkit.py`. Simula 320, 390, 667 horizontal, 820, 1024 y 1440 px, en claro y oscuro. No escribe en la nube ni publica en Instagram. La comparación calculada cubre textos de controles con fondo plano; no equivale a una auditoría integral de accesibilidad ni prueba en iPad físico.
