# Animación en el Taller: montaje y letra manual

Esta rama agrega **Animación** a los borradores de episodios. Usa el renderizador del Taller y muestra sus viñetas a medida que avanza el audio. El montaje nunca modifica ni publica el episodio. No requiere nuevas variables, secretos ni proveedores.

1. Abre un borrador y pulsa **Animación**.
2. Carga una canción. La pista de audio muestra la posición y, cuando el navegador puede decodificarla, la forma de onda.
3. Abre **Pegar letra**, pega una frase por línea y pulsa **Crear pista de letra**.
4. Escucha y pulsa **Marcar frase** al entrar cada línea. Puedes ir a la marca, volver a marcarla o editar el inicio y fin en **Ajustar tiempo**. Si no pones fin, el subtítulo dura hasta la siguiente frase o hasta cinco segundos, lo que ocurra antes.
5. Ajusta desde **Viñetas de la animación** el segundo de entrada de cada plano y, si hace falta, ajusta su encuadre en vertical y horizontal por separado. El archivo **.vtt** incluye solamente las frases con tiempos válidos.

El audio y los ajustes quedan en el navegador, separados por borrador. No se sincronizan ni se incluyen en el archivo editable del episodio. Reemplazar un audio conserva el texto, pero pide confirmación antes de quitar las marcas. Los archivos de hasta 100 MB pueden reproducirse según el soporte del navegador; la forma de onda se intenta con archivos de hasta 30 MB para no sobrecargar el dispositivo.

La ruta de demostración no abre borradores ni cuenta, contiene tres dibujos de prueba y permite cargar un compás de muestra. Es el mismo componente que abre el Taller; debe retirarse del paquete antes de publicar la función oficial si no se quiere mostrar como demo.

Pendiente: transcribir canto desde el audio, fotogramas clave, edición cuadro a cuadro y exportación de video. No se envía audio a terceros.
