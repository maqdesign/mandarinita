# Animación en el Taller: montaje y letra manual

Esta rama agrega **Animación** a los borradores de episodios. Usa el renderizador del Taller y muestra sus viñetas a medida que avanza el audio. El montaje nunca modifica ni publica el episodio. No requiere nuevas variables, secretos ni proveedores.

1. Abre un borrador y pulsa **Animación**.
2. Carga una canción. La pista de audio muestra la posición y, cuando el navegador puede decodificarla, la forma de onda.
3. Abre **Pegar letra**, pega una frase por línea y pulsa **Crear pista de letra**.
4. Escucha y pulsa **Marcar frase** al entrar cada línea. Puedes ir a la marca, volver a marcarla o editar el inicio y fin en **Ajustar tiempo**. Si no pones fin, el subtítulo dura hasta la siguiente frase o hasta cinco segundos, lo que ocurra antes.
5. Ajusta desde **Viñetas de la animación** el segundo de entrada de cada plano y, si hace falta, ajusta su encuadre en vertical y horizontal por separado. El archivo **.vtt** incluye solamente las frases con tiempos válidos.

El audio y los ajustes quedan en el navegador, separados por borrador. No se sincronizan ni se incluyen en el archivo editable del episodio. Reemplazar un audio conserva el texto, pero pide confirmación antes de quitar las marcas. Los archivos de hasta 100 MB pueden reproducirse según el soporte del navegador; la forma de onda se intenta con archivos de hasta 30 MB para no sobrecargar el dispositivo.

La ruta de demostración no abre borradores ni cuenta, contiene tres dibujos de prueba y permite cargar un compás de muestra. Es el mismo componente que abre el Taller; debe retirarse del paquete antes de publicar la función oficial si no se quiere mostrar como demo.

Pendiente: transcribir canto desde el audio, fotogramas clave y edición cuadro a cuadro. No se envía audio a terceros.

## Exportar video con audio y letra integrada

Pulsa **Exportar video** y mantén el Taller abierto hasta que aparezca la descarga. El archivo incluye la canción, las viñetas con su encuadre del formato elegido y las frases marcadas dibujadas sobre el video. No necesita un .vtt para reproducir el texto; ese archivo sigue siendo opcional. Exporta toda la pista en 1080 × 1920 o 1920 × 1080. Usa MP4 si el navegador puede codificarlo y WebM como alternativa; la extensión indica el formato real.

La grabación se genera en el navegador y tarda aproximadamente lo que dura la canción. No usa el micrófono, no sube el audio y no publica. Cambiar de pestaña cancela la grabación para evitar lagunas; puedes cancelarla manualmente sin alterar el montaje. La transcripción automática y las exportaciones por rango siguen fuera de esta prueba.

### Exportar un fragmento

En Animación → Qué exportar, elige «Solo un fragmento», marca inicio y final desde el cabezal y usa «Escuchar fragmento» si quieres comprobar el corte. También puedes ajustar ambos tiempos con los campos en segundos. El mismo rango sirve en vertical y horizontal; solo cambia el encuadre. La descarga contiene únicamente ese fragmento, con sus viñetas, audio y letra sincronizada, incluso si el corte comienza a mitad de una frase. La opción de canción completa sigue disponible. Descargar el .vtt exporta la letra de la línea de tiempo completa. Esto no modifica el audio original ni el borrador.

### Movimiento de cámara por viñeta

En «Encuadre de esta viñeta», activa «Mover el encuadre durante la viñeta». Ajusta la posición y el zoom en «Encuadre inicial» y «Encuadre final». Al reproducir, el encuadre se mueve entre esos dos puntos con una entrada y salida suaves. El video completo y los fragmentos usan el mismo tiempo de la canción: recortar el video no reinicia el movimiento. Los encuadres se guardan localmente por viñeta y formato; el dibujo del episodio queda intacto.

### Textos en pantalla

«Añadir texto aquí» crea una pieza de texto en la posición del cabezal. Se puede ajustar el inicio, el final, el estilo y la ubicación. Si dos textos coinciden, se muestra el último añadido. Esta pista se guarda en el navegador, aparece en el MP4/WebM completo o recortado y no entra en el .vtt. No cambia el dibujo del episodio.

### Estudio de animación

El visor separa «Montaje» del «Video final». La línea de tiempo mantiene a mano la forma de onda, las posiciones de las viñetas, los textos y la letra. En el inspector están Montaje, Textos y Salida. Desde Salida puedes generar el video, verlo con audio en el visor o descargar exactamente el mismo archivo. El tema Sistema, Oscuro o Claro se guarda en el navegador.

Las onomatopeyas nuevas de las viñetas usan Lilita One. Las existentes conservan su tipografía; se pueden cambiar individualmente desde Propiedades, en «Letra del sonido». La letra gruesa también se usa en las exportaciones de viñeta con ese estilo.

### Parpadeo y duración por dibujo (v15, en pruebas)

En [/prototypes/animatic/mando](../prototypes/animatic/mando.html), el cuerpo de Mando permanece fijo y los cinco dibujos de ojos se pueden modificar en Papel cebolla. El dibujo base se adaptó de la ficha pública de Mando; no se usaron borradores ni ilustraciones de terceros.

En Papel cebolla, **− / +** acorta o alarga el dibujo actual sin multiplicar sus trazos. Cambiar de encuadre mueve juntos el dibujo de animación y su fondo en el visor y en la exportación. Los ajustes permanecen en este navegador. La muestra tiene su propio montaje, separado del episodio y de la demo de letra.

Salida → GIF animado permite verlo antes de descargarlo, una vez o en bucle. El montaje también puede salir como video según los formatos que admita el navegador. Pendiente: insertar componentes del catálogo directamente por cuadro y animar varias capas de un personaje de forma independiente.

### Verificación desde un borrador del Taller

`scripts/test-editor-animation-draft.py` abre el editor real, crea una viñeta desde «Nuevo contenido», dibuja dos cuadros, alarga uno, reproduce sin exportar, reabre el borrador y comprueba el archivo descargado. El navegador de prueba no tiene acceso a las cuentas o API del Taller. La prueba verifica que el registro del episodio no cambia al editar y exportar la animación.

- WebKit con tamaños de iPhone y iPad: descarga GIF, valida los trazos y confirma persistencia local.
- Chromium con audio de prueba: descarga video vertical de 1080 × 1920, verifica pista de audio y reproduce el mismo archivo en el visor.
- Pendiente antes de publicar: abrir el Taller de pruebas desde Safari en un iPhone o iPad físico, generar un clip y reproducirlo en el visor y en Archivos. WebKit en Linux no confirma el codificador ni la descarga de iOS/iPadOS.

No publicar la muestra de Mando ni la demo de letra como parte del Taller oficial. La rama de pruebas no cambia la producción.

### Giro de Mando en tres vistas (piloto)

La muestra `/prototypes/animatic/giro` usa tres siluetas vectoriales de prueba: frente, tres cuartos y perfil. Mantiene un punto de apoyo común y asigna anclas y trazos de ojos distintos a cada vista. El cambio se produce entre dibujos: no es un modelo 3D. El control de ángulo permite probar cada vista; la reproducción cierra los ojos al pasar de frente a tres cuartos.

«Abrir en Animación» lleva las vistas y los ojos separados al montaje. Los trazos se pueden editar en «Papel cebolla» y salen por el renderizador existente. Este montaje se guarda localmente, con un identificador independiente de los borradores del Taller. Pendiente: utilizar vistas de una hoja de giros del usuario en una sola viñeta, en lugar de las tres vistas de muestra del piloto. No incluir el piloto en el despliegue oficial.

#### Giro de una hoja propia en una sola viñeta

Inserta en la viñeta un personaje que tenga dos o más vistas horizontales dibujadas en el Taller de piezas. En **Animación → Montaje → Giro del personaje**, elige ese personaje y su vista final. Parte de la vista colocada en la viñeta; recorre el camino más corto y usa solo dibujos existentes. Los puntos bajo el plano indican los cambios de vista. Se puede deshacer el giro con el historial del montaje.

Esta primera versión admite un personaje por viñeta. Mantiene su tamaño y posición, la expresión elegida donde esté dibujada y el resto del contenido de la viñeta. Los ojos del papel cebolla de la viñeta no se reubican automáticamente por personaje. No modifica la hoja de giros, el documento original ni su orden de viñetas. El GIF y el video usan la misma secuencia de vistas que el visor.

`scripts/test-editor-animation-turn.py` abre el Taller, dibuja tres vistas en una hoja nueva, la inserta, elige perfil, deshace y rehace el giro, reabre el montaje y comprueba las poses del GIF. «Probar el giro en una sola viñeta» en el piloto público de Mando permite usar los mismos controles con ilustraciones de muestra, sin autenticación ni acceso a datos del Taller.

### Integración sobre el Taller actual · 15 de diciembre

Abre un borrador de episodio y toca **Animación** arriba, junto a Deshacer y Rehacer. En la línea de tiempo, coloca el cabezal en una viñeta y entra en **Papel cebolla**. Al cerrar el montaje, la viñeta con cuadros dibujados muestra **▶** en el encabezado. Reproduce una vez solo esos cuadros, sin audio, sin avance a otra viñeta y sin modificar el episodio. Toca de nuevo para detener. Las viñetas estáticas no muestran el control. La reproducción del montaje mantiene sus propios controles y audio.

El montaje y sus cuadros se guardan en este navegador, no en la nube del episodio. Esta rama no incluye las demos públicas; no habilita YouTube ni transcripción automática. Pendiente confirmar guardado, reapertura y exportación con un iPad físico.
