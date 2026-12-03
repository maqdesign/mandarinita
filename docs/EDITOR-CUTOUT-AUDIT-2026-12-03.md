# Recortes del archivo para el Taller

**Catálogo actual:** Mauricio pidió colocar estos recortes originales directamente en Objetos, Fondos y las variantes de Personajes. Las tandas de abajo documentan el trabajo histórico; ya no existe la separación «Por revisar» para estos recortes. Las partes aisladas están ligadas a su personaje en Taller de piezas. La procedencia por viñeta sigue disponible y el permiso no se extiende a arte generado.

## Qué se miró

El 3 de diciembre de 2026 se cotejaron, en hojas de contacto, los **105 números** del archivo público: **371 láminas o portadas** de 100 episodios del catálogo estático, más **27 láminas** de las cinco publicaciones activas del Taller (#73, #76, #89, #104 y #105). Para #75 se revisó la portada, no se extrajeron fotogramas del video. También se compararon las fuentes estáticas alternas #73, #76 y #89. Las dos ilustraciones sin número, los borradores y las entradas retiradas no son fuentes de recortes aprobados.

Una hoja de contacto sirve para detectar candidatos, no para certificar la silueta. La tanda de abajo se revisó luego sobre sus fuentes completas y sobre fondo claro y oscuro. No se borró, modificó ni completó ningún panel original. Al catalogar se usó solo lo visible; no se dedujeron actitudes, nombres nuevos ni partes ocultas.

## Primera tanda: Componentes → Por revisar

| Pieza | Fuente exacta | Qué se conserva |
| --- | --- | --- |
| Mando sentado de espaldas | #71.1 | Contorno, hoja, patas y asiento tal como aparecen juntos |
| Aguacatelo sosteniendo una funda de pan | #80.1 | Pose completa con la funda; sin reconstruir la mano |
| Regalo con lazo | #22.5 | Caja y lazo de la tarjeta intermedia, sin el título exterior |
| Cucaracha en vuelo | #35.4 | Insecto y alas, sin la onomatopeya |
| Sol dibujado | #30.2 | Disco y rayos del original |
| Cielo turquesa con nube | #30.2 | Región limpia de cielo, sin adivinar el resto del paisaje |

Son **2 poses, 3 objetos y 1 fondo**. Cada ficha incluye términos de búsqueda, el vínculo a la viñeta y la opción **Añadir al borrador**. Se inserta una capa de imagen editable con la proporción y procedencia del recorte. No son extremidades editables por separado, no se añaden por defecto a las poses aprobadas y no se publica nada al insertarlos.

El manifiesto `editor-art-review-assets.json` registra origen, dimensiones, identificador y estado editorial, sin cambiar el catálogo de episodios. La receta `scripts/build-taller-review-assets.py` solo hace recorte, selección de transparencia y reducción de tamaño. Las fichas se guardan con el editor para que buscarlas no requiera otra petición; al ampliar la tanda, mantener los datos de ambos archivos sincronizados (lo comprueba la prueba del catálogo).

## Segunda tanda: utilería y partes separadas

| Pieza | Fuente exacta | Límite |
| --- | --- | --- |
| Mesa con dos cuencos | #59.4 | Los cuencos son parte de la ilustración original |
| Escritorio volcado | #35.4 | No se completó la silla junto al crédito lateral |
| Auto con Mando al volante | #100.3 | Mando permanece en la ventana; no es un auto vacío |
| Mando en silla plegable | #22.7 | Pose sentada completa con vaso y silla; no se reconstruyó el asiento |
| Brazos de Aguacatelo, en pinza y sujetando | #80.2 | Son dos dibujos de brazo independientes en el encuadre original, sin inventar unión al cuerpo |
| Hoja angulosa de Mando | #92.2 | Recorte del dibujo independiente de la hoja, sin inventar tallo |
| Ojos de Mando mirando al lado | #92.2 | Dos trazos de ojos, sin completar cejas o rostro |
| Bigote de Mando en el gesto de duda | #82.3 | Solo bigote, no boca ni cara completa |

La tanda añade **3 objetos, 1 pose y 5 piezas**. Las piezas etiquetadas `partKey` se distinguen de las poses completas y mantienen la escala/color del dibujo fuente. No se partió una ilustración completa para inventar espaldas, hombros o el reverso de una extremidad. Para rig completo o cuerpo pelado hacen falta dibujos separados; la misma limitación se aplica si las piernas se funden con la sombra o la silla.

La bicicleta de #17.1 y la de #17.4 se solapan con el personaje; no hay bicicleta completa recortada de esos episodios. Algo parecido pasa con las sillas vacías y los asientos tapados en #22.7, #35.4 y #59.4. Si se muestran propuestas IA para esas búsquedas, se etiquetan por separado como propuestas, nunca como recorte ni dibujo original de Mauricio.

## Candidatos siguientes: conservar, no reconstruir

| Prioridad | Referencia | Para qué sirve | ¿Hace falta un original por capas? |
| --- | --- | --- | --- |
| Mueble azul de la sala | #19.2–4, #26.1–3, #51.1–4 | Poses sentadas y escenas de sala | **Sí** para el sofá completo: los cuerpos y sombras cubren el asiento. No reutilizar la reconstrucción rechazada del #51. |
| Fregadero de lado | #22.7–10, #49.1–4 | Fondo recurrente de cocina | **Sí** para fondo completo; la grifería y algunos frentes son visibles, pero el plano de cocina aparece ocluido. |
| Cama y cobija | #21.1–4, #72.1–2, #89.1 | Dormitorio y acciones bajo la cobija | **Sí** para cama y ropa separadas. El borde y la almohada están detrás de protagonistas. |
| Silla junto al escritorio | #35.4, #44.3 | Escena de oficina | **Sí** para la silla sola: el respaldo del #35.4 se funde con el crédito lateral; el del #44.3 queda detrás de Mando. |
| Vajilla | #40.1–4, #49.1, #57.1–4 | Utilería y acciones en la cocina | **Buscar primero un panel mejor**: los platos y tazas suelen tocar manos, rostros o mesas. |
| Carro de lluvia | #100.1–4 | Transporte en estilo de dibujo lineal | **Sí** para un auto limpio y completo; los personajes, la espuma y la lluvia tapan partes distintas del dibujo. |
| Giros, brazos y caras de Mando y Aguacatelo | #71.1–3, #80.1–4 | Armar poses reutilizables con cambios de gesto | **Sí**, o dibujarlos directamente en el Taller de piezas. Los cuerpos de estas escenas son planos; no cortar una silueta para inventar lo que estaría debajo. |

Guía de fuentes y límites del canon: [sprites de personajes](EDITOR-CHARACTER-SPRITES.md) y [cola de componentes](EDITOR-REUSABLE-ASSET-QUEUE.md).

## Regla tras la revisión del autor

La bicicleta y el sillón generados se retiraron de la biblioteca porque el acabado no corresponde a su dibujo. Las rutas antiguas se conservan para no romper borradores donde ya se hayan usado, pero no aparecen en las búsquedas. Priorizar recortes del propio archivo. Una propuesta generada va primero a revisión privada con Mauricio, no a la biblioteca del Taller. No se toma como referencia un episodio generado, ni se da por hecha la procedencia solo por su aspecto.

## Tercera tanda: 26 recortes adicionales

Son 8 variantes de Mando, Mandy y Morita, 2 detalles de cara y 16 objetos. Incluye ventilador, bocina, cesto, ducha, vaso, cajas, espejo, tablas, maceta, dispensador y teléfono. Se revisaron sobre fondos claros y oscuros. El espejo de #33.1 lleva el reflejo que trae el dibujo; el espejo de #53.3 es otra pieza. La ducha es el cabezal visible, no toda la instalación. Ninguno de los 26 usa generación ni completa tramos tapados.

El catálogo suma 41 recortes de viñetas para borradores. En `Personajes` las poses se agrupan por personaje y en `Objetos` se ven los recortes aunque no hayas escrito una búsqueda. `Por revisar` mantiene visible su estado. Consulta el [estudio de trazo](EDITOR-ESTUDIO-DE-TRAZO.md) para los casos excluidos y las comparaciones de estilo.

## Cuarta tanda: vehículos, fondos y poses

Ocho recortes nuevos llevan el total a 49. El auto sin ocupantes viene de #100.2; no se borró un personaje de la ventana. La franja de agua de #100.4 solo conserva ondas sin diálogo ni auto, y se coloca inicialmente abajo. De #85.4 se recupera el cielo con dos nubes y de #86.2 una mancha azul sobre su papel original, no fondos completos ni ampliados. Las cuatro poses nuevas son Greg con mascarilla (#82.4), Mandy de pie (#22.9) y dos deformaciones de Mando por el calor (#87.2 y #87.3). Todas llevan el enlace a su viñeta para revisión.

## Catálogo por categoría: cinco recortes más

El catálogo suma 54 originales. Se añaden el televisor con su mueble (#9.1), una cubeta y un charco del mismo panel (#45.1), Mandy celebrando (#43.1) y Greg con uniforme de pizzería (#92.4). Los tres objetos se insertan directamente y las dos poses son variantes de sus personajes, sin pasar por «Por revisar». Los borradores que ya usaban un recorte conservan su imagen original.
