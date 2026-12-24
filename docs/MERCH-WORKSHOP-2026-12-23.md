# Taller público de mercancía — propuesta funcional

No se cambia el sitio publicado; esta propuesta se revisa en una rama independiente. No constituye tienda, contrato, pedido pagado ni precio anunciado.

## Experiencia
1. Taza, hoodie o totebag; color, talla y cantidad.
2. Catálogo de arte propio ya publicado: logotipo SVG oficial (intacto), retratos del elenco, viñetas de los episodios completos del archivo, portadas de paquetes de stickers, dos viñetas de objetos de Ep. 85 y títulos originales como texto. Los stickers individuales/recortes de objetos necesitan selección y aprobación del arte de producción: no se usa material de revisión privado.
3. Simulación esquemática con tamaño, alineación y área de impresión limitada; el logo mantiene proporciones. No se interpreta la pantalla como muestra de color o dimensiones reales.
4. Solicitud de cotización: nombre, correo, ciudad/país opcional y notas. Sin domicilio exacto, tarjeta, pago ni datos innecesarios. El buzón devuelve UUID y conserva sus estados actuales (nueva, en revisión, respondida, archivada).

## Backend y datos
- `/api/merch-quote` solo habilita escrituras en mandarinita.art o www, con `MERCH_QUOTE_ENABLED=true`, autenticación y D1 configurados. En preview el formulario simula localmente sin transmitir datos; el servidor también rechaza cualquier escritura.
- Usa controles existentes de consulta: validación, consentimiento, origen, honeypot, tiempo mínimo, límites e IP hash; valida producto, arte, talla, cantidad, color, escala y posición con catálogo compartido.
- Migración aditiva `0012_merch_inquiry_details.sql`: solicitud y diseño se guardan atómicamente en un batch D1. Guarda art_id, category, episode_id, tipo de producto, talla, color, cantidad y posiciones. No duplica datos de contacto. Las consultas de arte son interés comercial, no compras ni ingresos. La API privada del buzón añade la propiedad merch solo si hay esquema y fila; los mensajes existentes siguen siendo legibles.
- El formulario general de servicios se conserva; si la nueva migración falta, no se crea una solicitud incompleta de mercancía.
- Aviso opcional de correo al propietario después de guardarse el pedido. Se envía únicamente código, producto y enlace al buzón privado; el contacto del visitante queda en D1. Si el envío está desactivado, falla o no se confirma, se registra la incidencia en el mensaje privado y la solicitud sigue disponible. No se envía nada en QA. Un correo aceptado o en cola no equivale a entrega confirmada.

## Antes de aceptar solicitudes reales
1. Confirmar con Mauricio las ilustraciones imprimibles y si necesita un recorte individual; verificar calidad de imagen, permiso, resolución, zona imprimible, color y materiales con proveedor. No lanzar con artes de muestra como arte de imprenta.
2. Decidir proveedores, inventario o bajo pedido, muestras físicas, tallas, mínimo de producción, coste unitario/de preparación, embalaje, envíos locales/internacionales, impuestos, margen, política de cambios y plazos. Definir presupuesto de producción, no prometer tiempos ni precios sin evidencia.
3. Verificar ambas bases D1 (preview y producción diferentes). Aplicar la nueva migración a ambiente aislado primero, con pruebas ficticias; luego, con aprobación, crear la tabla independiente en producción.
4. Email (opcional y desactivado): verificar elegibilidad, dominio emisor y coste/plan de Cloudflare Email Sending; configurar secreto de ámbito mínimo y destinatario fijo verificado. Variables `MERCH_EMAIL_ENABLED`, `MERCH_EMAIL_ACCOUNT`, `MERCH_EMAIL_TOKEN` (secreto), `MERCH_EMAIL_FROM`, `MERCH_EMAIL_TO`. La API REST está documentada en https://developers.cloudflare.com/email-service/api/send-emails/rest-api/index.md. No activar ni cambiar DNS, plan o secretos sin decisión del propietario.
5. Decidir si quiere una pasarela en una fase posterior. Primero validar demanda con cotizaciones y aprobación de diseño/precio. La funcionalidad actual no cobra ni inicia órdenes de cumplimiento.
6. El harness `/prototypes/merch-responsive-qa.html?width=390` (también 820 y 1440) solo carga la app en hosts de preview. Revisar a 390, 820 y 1440 px; comprobar estados vacíos, teclado y texto largo, modificar el robots noindex si se aprueba la publicación y habilitar `MERCH_QUOTE_ENABLED=true` en producción después de aprobación y pruebas.

## QA
`node scripts/test-merch-workshop.mjs`: catálogo, límites de colocación, bloqueo de preview, validación, inserción atómica D1, lectura de metadata solo por administrador, y email simulado (sin llamadas reales).


## Composición y superficies v2
- Hasta cinco capas: catálogo y texto propio, fondo de impresión opcional, tinta, tipografía, escala, posición y orden. Una capa de arte del catálogo debe permanecer. Los diseños se conservan completos en composition_json; el primer arte mantiene campos analíticos existentes. El administrador recupera la composición en fragmento de URL (el texto no se transmite a los servidores por el URL).
- El filtro básico de frases no sustituye la moderación: un humano debe comprobar odio, política y temática religiosa en toda solicitud, además del arte. No hay aprobación automática; no cobrar ni imprimir antes de revisión. No almacenar contacto en URL.
- Mockup digital: geometría de superficie en franjas afines SVG (taza cilíndrica, tela con pliegue sutil), luces, sombra, tejido. El arte se reutiliza sin redraw. No son fotografías ni pruebas de impresión ni especificaciones de proveedor. Realismo final pendiente de muestras o fotos autorizadas de proveedor.
- Probar móviles y estados del editor, restaurar desde fragmento, comprobar contraste y tamaño final. El preview sigue sin envíos reales.


## Base fotográfica del prototipo
La hoja de tres productos vacíos (assets/merch-blank-studio.png) fue generada específicamente para esta prueba. No reproduce mercancía física existente y no contiene ningún arte comercial. Se recorta cada panel y se superpone exclusivamente el diseño original del catálogo y las capas de texto; la curva de taza y pliegues de textiles se simulan por mapeo de franjas, con tonalidades configurables y cordones delante de la impresión. Las formas fotográficas/colores son aproximaciones, no garantía de inventario ni del producto de imprenta final. Usar fotografías del proveedor y pruebas de muestra antes de vender.

## Edición directa y borrador local v3
- La capa seleccionada se puede arrastrar sobre la superficie con mouse o toque, limitada al área imprimible; los deslizadores conservan control preciso y alternativa de teclado. El gesto fuera de la capa no intercepta el desplazamiento.
- Guardar diseño y Recuperar guardan una composición explícitamente en el dispositivo; nunca los datos del formulario, ni hacen solicitudes o envían correo. No se sincroniza entre dispositivos ni se restaura automáticamente sobre un diseño compartido.
- Toda composición recuperada se valida con el mismo modelo del servidor. El borrador no es una orden de compra.

### Señales comerciales con consentimiento
El taller registra una prueba de producto/arte únicamente tras un gesto explícito con consentimiento voluntario, no al iniciarse ni restaurar un diseño. No transmite el texto libre. Depende de Rendimiento: migración 0013 y endpoints de PR #71, con flags aprobados; antes de integrar o en preview no se generan datos reales. Las solicitudes aceptadas y las pruebas son métricas separadas; ninguna implica una venta.
