# Video en el Taller: condiciones antes de publicar

**La demo anterior no se promociona a producción.** El editor se abre desde el borrador del Taller y opera sobre una copia de montaje independiente: editar tiempos no modifica las viñetas originales.

## Montaje
- En la prueba, el visor de montaje permanece visible al desplazarse y reproduce antes de exportar. El cabezal tiene un objetivo táctil de 46 × 46 px, arrastre y acceso por teclado. Sin audio, se pueden mover cortes, añadir textos, controlar la duración y exportar; elegir un audio es opcional.
- Un visor y una línea de tiempo común para viñetas, audio (forma de onda), letra, texto y efectos. Regla desplazable, zoom, cabezal, cambios visibles y edición por arrastre con alternativa de teclado.
- La pista de audio y el fragmento de salida son independientes. Al recortar o desplazar audio se conserva el largo del montaje, se rellena con silencio y no se mueven dibujos ni letra. La vista previa y exportación consumen la misma pista preparada; el archivo original se conserva. Probar con canciones largas y Safari físico antes de publicar.
- Mostrar los encuadres inicial/final como marcas visibles. Falta validar edición directa de esas marcas, pulso de reproducción y cambios cuadro a cuadro/papel cebolla como pista propia.
- Primer uso: elegir audio, marcar una frase, insertar un texto en el cabezal, reproducir y ver el archivo final sin descargar. Mantener el tema Sistema/Claro/Oscuro.
- Verificar un proyecto desde el Taller con toque real o emulado, teclado y tamaños iPhone/iPad/escritorio; comparar visor y archivo final con el mismo tramo, audio, letra, texto y efecto.

## Publicar video, no publicar un episodio por accidente
- Seleccionar explícitamente Web, Instagram y/o YouTube. Elegir «Publicar ahora» o fecha y hora por destino, mostrando la zona horaria. Antes de confirmar, mostrar archivo, canal, visibilidad, fecha y portada. No programar al exportar ni al conectar cuentas.
- Reutilizar el patrón de cola del Taller (D1, archivo privado en R2, ejecución en Cloudflare); no reutilizar los endpoints de carrusel para videos. Guardar un archivo/snapshot inmutable para que se procese con el Taller cerrado. Mantener un resultado por destino, ID remoto, cancelación cuando aún sea posible y no reintentar ciegamente una respuesta incierta.
- Web: usar el catálogo público de Videos, no asignar número de episodio a un Reel. La fecha de salida y la visibilidad se verifican por separado.
- Instagram: confirmar que la cuenta y sus permisos aceptan Reels y que el formato/duración son válidos antes de programar; verificar que el proveedor completó el procesamiento. La prueba previa de un carrusel **no** acredita publicación de Reel.
- YouTube: habilitar YouTube Data API v3 en el proyecto comercial Mandarinita (no Nidoki ni la cuenta de la organización); OAuth de aplicación web con autorización del propietario del canal, alcance mínimo y credenciales exclusivamente del servidor. Confirmar nombre/canal antes de habilitar; subir un video privado de prueba sin notificar ni publicar. Para programar probar `status.publishAt` en un video privado que nunca se haya publicado. Para videos largos probar la carga reanudable y verificar procesamiento antes de confirmar.
- Todavía no hay canal conectado ni publicador de video oficial. No cambiar credenciales, habilitar proveedores ni subir contenido real como parte de esta revisión.

## Paso al Taller oficial
1. Comparar la rama de prueba con el último despliegue oficial. Promover solo los archivos de Animación; no copiar la página de demostración ni cambiar el contexto de acceso del editor.
2. Probar un borrador de dos viñetas con y sin audio desde el botón Animación del Taller. Verificar arrastre, cortes, control táctil, texto, deshacer/rehacer y reapertura. Comparar la reproducción del archivo final con el montaje, incluyendo el fundido y el desfase intencional de audio. El montaje sin audio usa el mismo reloj para tiempos, textos y efectos. Al exportar en silencio, el codificador recibe únicamente una pista de video; confirmar las pistas del archivo generado antes de promover.
3. Validar en Safari físico (iPhone o iPad) y navegador de escritorio. Una vez verificado el alcance y autorizado el paso, promover solo el editor con aviso de actualización. Si hay una regresión, volver al despliegue anterior de Cloudflare Pages sin restaurar ni borrar datos.

## GIF animado
En **Salida → GIF animado**, elegir **Una vez** o **En bucle**. El GIF exporta el montaje completo o el fragmento seleccionado, sin pista de audio. Conserva cortes, encuadres, textos, letra visible y efectos. Usa 360 × 640 en vertical, 640 × 360 en horizontal y un máximo de 20 segundos; para videos más largos, exportar el video o seleccionar un fragmento. El archivo se genera en el dispositivo, se previsualiza ahí mismo y no cambia el borrador ni lo publica.

## Papel cebolla
En la línea de tiempo, ubica el cabezal en una viñeta y abre **Papel cebolla**. Dibuja sobre la viñeta sin cambiar el arte original. **Nuevo** añade un cuadro vacío; **Duplicar** copia el dibujo actual para retocarlo. **Guías** muestra el cuadro anterior en rojo y el siguiente en azul: solo aparecen al dibujar. La pista **Dibujo** abre el grupo de cuadros de cada viñeta. La secuencia empieza con la viñeta y conserva el último cuadro hasta el siguiente corte. Puedes cambiar la velocidad en **Cuadros/s**. Video y GIF incluyen el dibujo, nunca las guías. Se guarda localmente en el mismo montaje, sin publicarlo.
