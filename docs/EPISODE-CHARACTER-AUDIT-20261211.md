# Auditoría del elenco público · 11 de diciembre de 2026

El alcance fue todo el elenco de `characters.json` (14 fichas) y los episodios históricos del #1 al #105: 370 láminas de los 99 cómics estáticos, el arte en movimiento de #75 (muestreo de fotogramas, además de su portada) y 27 láminas de las cinco publicaciones recuperadas del Taller. Se contrastaron hojas de contacto y ampliaciones de los candidatos con los retratos del sitio, las fuentes originales y el índice de arte. #106 ya está etiquetado para Mando y Aguacatelo. No se incluyeron ilustraciones sin número, borradores, recortes privados ni nombres que solo se mencionan. No se retiró ninguna etiqueta existente.

## Nuevas apariciones verificadas

| Episodio · viñeta | Personajes añadidos | Indicio en el arte |
| --- | --- | --- |
| 13 · 1, 4 | Mandy | Figura con pestañas que cambia de expresión; Mando duerme al lado. |
| 15 · 1, 4 | Mando, Mandy | Mando espera en el sillón con bigote; Mandy está con Sra. Pera. |
| 37 · 1–4 | Limón Agrio | Limón verde con gafas junto al carro de compras; coincide con su retrato y el cotejo a resolución completa del archivo. |
| 40 · 1–4 | Morita | Mascota de ojos redondos; la llaman Morita en la primera viñeta. |
| 41 · 4 | Greg | Zanahorio con gafas turquesas que habla frente a Mando. |
| 43 · 1, 2, 4 | Mandy | Pestañas, hoja y rubor; protagoniza la secuencia de los vasos. |
| 48 · 1, 3 | Mandy | Le dan la palabra a Mandarinita y se ven sus pestañas al hablar. |
| 57 · 1 | Mandy | Le ofrece la merienda a Mando; pestañas visibles en el lado izquierdo. |
| 65 · 1 | Morita | Mascota oscura con dos ojos grandes en la escena de la persecución (no el monstruo del anuncio). |
| 68 · 1 | Aguacatelo, Mandy | Aguacatelo habla y reaparece en el supermercado con la pareja; se distinguen las dos mandarinas y las pestañas de Mandy. |
| 70 · 1, 2 | Greg, Mandy | El zanahorio de gafas turquesas presenta el invento; Mandy está junto a Mando. |
| 73 · 1 | Mando | Bigote y hoja, intentando refrescarse con un abanico. |
| 74 · 2 | Mandy | Está rotulada «Mandarinita» y se ven sus pestañas junto a la sartén. |
| 75 · 0:12 y 0:20 | Mando | Animación «Notificaciones»: personaje de bigote mirando el teléfono y después desde la cama. |
| 76 · 4–8 | Mando, Mandy | Mando se bloquea y Mandy le propone el juego; ambos continúan en la historia. |
| 86 · 1 | Mandy | A la derecha conversa con Mando; contorno y pestañas visibles. |
| 89 · 4 | Mando, Mandy | Aparecen juntos bajo la cobija, él con su bigote y ella con pestañas. |
| 91 · 1 | Mandy | Entrevista con micrófono, pestañas y rubor. |
| 96 · 1–4 | Mando | Está en el espejo mirando a Mandy; bigote visible, y el atlas confirma el panel 1. |
| 98 · 4 | Aguacatelo, Don Guineo, Don Manzanillo | En el cuadro del aniversario se distinguen el aguacate de semilla marrón, el guineo con gafas y la manzana oscura con dientes detrás de la pareja. |
| 99 · 1–2 | Mando | Presenta y entrevista a Greg, bigote visible en el dibujo lineal. |
| 101 · 4 | Mando | El pasajero de Limón Agrio: mandarina de bigote, hoja y rubor, mostrado de frente. |
| 104 · 1–5 | Mando, Limón Agrio, Greg, Mandy, Aguacatelo | Una lámina de la historia para cada personaje; se mantiene el crédito editorial existente. |
| 105 · 1–6 | Mando, Greg | Se identifican entre sí en la secuencia de la historia; no se contó la despedida de marca. |

Se mantuvieron fuera las identidades ambiguas (por ejemplo, el parecido del motorista del #27 con Limón y la fruta parcial al borde de #14 con Superfreso). El catálogo de recortes tenía un indicio de Don Guineo en #8, pero al ampliar las cuatro viñetas el personaje claro del grupo es el aguacate con semilla, no el guineo. Superfreso queda sin episodio verificado en esta pasada; no se inventó una aparición.

## Datos y mantenimiento

- Los cómics estáticos y la animación numerada se corrigieron en `episodes.json`; no se cambió arte, títulos, atribución ni fechas.
- Las relaciones de los cinco importados se exponen desde la API pública solo si el manifiesto no tiene elenco y coincide exactamente la revisión visualmente comprobada. No se escribe en R2. Un elenco consignado por el editor tiene prioridad; una futura revisión del arte no hereda automáticamente estas relaciones.
- La ficha de personaje cuenta también animaciones numeradas aprobadas, igual que el archivo filtrado. Los clips independientes siguen fuera.
