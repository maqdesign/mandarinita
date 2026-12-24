# Candidato para QA autenticada fija — 24 diciembre 2026

**No desplegar ni reapuntar sin revisión.** Esta integración es exclusivamente para `mandarinita-taller-qa.pages.dev`, no para producción. La rama anterior `fix/editor-instagram-carousel-preview` (6eca8c2bcd4c69997e1abf87d06104ca6ec0bb35) permanece intacta, y se conserva como primer padre / ruta de rollback. La versión base de producción utilizada es 9c5c579152491ae660ad007284aa7fecde740f67, que contiene las estadísticas y tipografías ya aprobadas.

## Alcance de integración
- #73 d3514869: montaje/onda audio; no añade generación o envío de audio.
- #74 0adfe234: papel cebolla ajustable, guía anterior/siguiente, rango y selección de fotogramas. Conflicto con #77 resuelto en los bloques distintos de editor.js; CSS concatenado; HTML/Service Worker reciben un único versionado de caché y subversiones dibujo/animación.
- #75 a3f766f6: biblioteca de personajes, poses, partes, objetos y fondos (78 originales, lectura/consulta). Entrada privada en Inicio del Taller. No es editor maestro ni proceso de publicación.
- #77 b95b6a92: laboratorio de mercancía y motor compartido con el editor. Nueve productos, WebP y PNG de prueba; sin cotización real, ventas, correos ni recogida de estadísticas. No incluye #79 (demo pública sintética).
- #78 7bf790d0: Gajos de papel, calendario / agenda / libreta multipágina de ensayo. Entrada privada en Inicio; impresión del prototipo, no gestión comercial ni fabricación automática.

## Reconciliación con la rama QA antigua
La rama QA tiene 34 commits exclusivos desde da1403aa; main tiene 162 commits más nuevos. Los commits QA de continuidad de paneles, edición, versiones, sincronización, componentes, dibujo, publicación web e Instagram fueron incorporados mayormente por cherry-pick/squash en main (#31–36 y commits posteriores). Auditamos los 51 paths afectados por esos 34 commits, comparando SHAs y texto. 12 archivos son idénticos (incluidos sesión, login, OAuth inicio, fixtures Instagram, helper de proyectos y dos migraciones), 1 helper de programación se reemplazó por episode-schedule con hora Santo Domingo y 38 evolucionaron. No se reemplazan el editor moderno ni admin con código de diciembre 2. Las diferencias de nombres de función reflejan refactors; paridad total de comportamiento no se afirma sin QA.

Dos regresiones QA específicas encontradas y preservadas deliberadamente:
1. Callback OAuth de QA original utiliza URLSearchParams y valores trim, distingue redirect_uri_mismatch/code/unverified_email. Se mantiene ese callback y se añaden mensajes conservando la página moderna de errores, sin tocar configuración OAuth. `readSession` e inicio de sesión actuales conservados.
2. Restauración histórica de QA original maneja fallos de lectura, backup, escritura y pruning; se mantienen y se incorporan el borrado del marcador archiveWorkspace y la condición R2 etagMatches de main. No se toca bucket.

La integración mantiene el publicador moderno (programación si existe capacidad; ensayo previewOnly sin publicaciones), el endpoint Instagram QA existente con su token y R2 exclusivos, y su flujo de archivos temporales autorizados por el diseño anterior. No ejecutamos operaciones reales contra Instagram, datos de producción, R2 ni D1. El antiguo API schedule.js no se vuelve a instalar porque las rutas modernas usan episode-schedule.js.

## Privacidad / host
Los ejemplos de personajes y papelería solo existen para el hostname fijo y pasan el mismo middleware con sesión GitHub y allowlist de correo del Taller. HTML, JS, CSS, JSON y aliases devuelven 404 antes de evaluar sesión fuera de ese hostname. Las URLs codificadas/aliases se normalizan antes del control de acceso; no se admiten dobles codificaciones. En QA sin sesión: 302 al login y no-store; autorizado: private/no-store. No se agrega una excepción no-login. En el Taller principal los enlaces se muestran únicamente en la QA fija. El laboratorio normal sigue autenticado. No se comparte el preview aleatorio OAuth como acceso válido.

## Salida y rollback
Antes de tocar Cloudflare:
- Verifica que QA canonical actual sigue siendo el commit 6eca8c2b y rama fix/editor-instagram-carousel-preview. Confirma que no cambió configuración.
- Verifica rama candidata y checks; revisa integración de imagen, carga, exportación, dibujo, animación, papelería y privacidad.
- Solo con autorización, cambia exclusivamente production_branch/source.config.production_branch de proyecto QA a rama candidata; conserva configuraciones actuales exactamente. No edites variables, OAuth, token, callback, DNS, R2 o D1.
- Verifica canonical deploy exacto, prueba sin login (302), login real con el GitHub autorizado en la URL fija y revisa flujos locales con contenido ficticio. No se hará publicación web/Instagram real ni se usará contenido privado para pruebas.
- Rollback: vuelve a fijar production_branch de QA en fix/editor-instagram-carousel-preview y verifica canonical de 6eca8c2b (o usa rollback a despliegue previo ca2b20df-5bda-4102-8635-f6fe10b52f96). Los datos de producción no se vinculan ni modifican.

Configuración observada: proyecto QA production tiene las variables de OAuth y sesión y token QA, más R2 META_INSTAGRAM_QA_MEDIA, sin D1, KV ni binding de proyectos. Preview de ese proyecto no tiene esas variables. No se registran sus valores. Se espera que cloud sync / admin de datos reales queden no disponibles por diseño. La prueba autenticada física y el recorrido completo del editor siguen siendo puerta de publicación interna.
