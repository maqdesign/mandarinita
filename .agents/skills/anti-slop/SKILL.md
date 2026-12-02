---
name: anti-slop
description: Audita, corrige y previene AI design slop en páginas web, aplicaciones, dashboards, componentes y previews. Úsala para diseño, rediseño, revisión visual, UX/UI, responsive, pulido y accesibilidad; no para cambios exclusivamente backend.
---

# Anti-Slop · v1.0

Objetivo: interfaces intencionales, reconocibles, accesibles y útiles, no una estética genérica impuesta. Preservar identidad, contenido real, funcionalidades y datos. No confundir diseño minimalista con falta de información.

## Activación y alcance
- **audit:** solo diagnóstico, sin editar.
- **fix:** corregir problemas evidenciados de forma incremental.
- **prevent:** aplicar criterios desde el inicio y revisar antes de entregar.
- Si se solicita mejorar una interfaz existente, usar audit + fix. Respetar AGENTS.md, permisos, rama autorizada y restricciones de despliegue. No instalar dependencias, ejecutar scripts de terceros ni cambiar producción sin autorización.

## Flujo obligatorio
1. Leer documentación de producto, sistema de diseño, tokens, componentes, navegación y pantallas de referencia aprobadas. Identificar usuario, tarea principal y personalidad de la superficie (producto, marketing o editor). No inventar un sistema si ya existe.
2. Si hay navegador autorizado, capturar estado inicial real con contenido representativo/sintético: móvil 390×844, tablet 1024×768 y desktop 1440×900 (adaptar al producto). Incluir estados vacío, carga, error, selección, menú y tema oscuro si existen. Si no hay navegador, declarar revisión de código únicamente; nunca inventar capturas o afirmar QA visual.
3. Diagnosticar por pantalla y componente: ruta, evidencia (captura o archivo/línea), impacto, cambio concreto y prioridad P0 bloqueo funcional/accesibilidad, P1 fricción o jerarquía, P2 inconsistencia visual, P3 pulido. Distinguir preferencias de defectos.
4. Corregir primero navegación, legibilidad, flujo y densidad. Reutilizar componentes y tokens; cambios pequeños y reversibles. No modificar lógica, autenticación, permisos, sincronización, contenido o datos por motivos estéticos. No eliminar controles útiles. No introducir nuevo framework ni reemplazar toda la UI sin aprobación.
5. Revisar visualmente antes/después a tamaños equivalentes; comprobar teclado, foco visible, semántica, contraste WCAG AA (4.5:1 texto normal, 3:1 texto grande y componentes relevantes), zoom/reflow, táctil, estados y reduced motion. Probar rutas y acciones críticas con datos sintéticos. Ejecutar pruebas, lint y build existentes cuando sean accesibles.
6. Entregar resumen corto: 3–5 correcciones prioritarias, capturas comparativas o preview autorizada, pruebas ejecutadas y fallos, archivos/commit y pendientes. No declarar PASS visual si no se comprobó en navegador. No publicar producción, ni gastar, ni tocar datos reales por esta skill.

## Checklist de diseño
- Jerarquía: una acción principal por contexto, lectura natural, títulos proporcionados, contenido antes que decoración.
- Composición: agrupación semántica y espacio por relación, no por plantilla; evitar tarjetas anidadas, bento por defecto, secciones repetidas y vacíos sin función.
- Tipografía: escala y pesos coherentes; no abusar de mayúsculas, tracking, texto gris diminuto o párrafos centrados. Usar tipografías existentes.
- Color: respetar paleta y contraste; color de marca como recurso intencional; no añadir púrpura/azul, gradientes, halos o glassmorphism solo porque son frecuentes en IA.
- Superficies: bordes, sombras y radios justificados; no convertir todos los controles en píldoras ni usar rayas decorativas de acento por defecto.
- Iconos: familia consistente, tamaño adecuado, significado claro; etiqueta accesible en controles solo-icono. No sustituir iconos funcionales por emoji.
- Copy: específico, breve, humano y fiel al producto; sin slogans de relleno, métricas inventadas, testimonios falsos ni etiquetas repetitivas.
- Interacción: estados reales de carga/éxito/error, feedback útil, navegación y foco, controles distinguibles. Animación breve con propósito y respeto de preferencias de movimiento.
- Responsive: adaptar composición y densidad; no limitarse a reducir tamaños ni ocultar acciones esenciales. Evitar overflow y solapamientos.
- No prohibiciones ciegas: una tarjeta, sombra, degradado, asimetría o ilustración puede ser correcta si cumple una función o pertenece a la identidad. Documentar excepciones justificadas.

## Calidad y evidencia
Evaluar cada pantalla en identidad, jerarquía, composición/densidad, tipografía/color, consistencia, interacción, accesibilidad y responsive. Registrar OK / CORREGIR / NO VERIFICADO con evidencia. Cerrar solo si no hay P0/P1 pendientes del alcance, no hay regresiones conocidas y existe evidencia de revisión. Separar automatización determinista de juicio visual humano: si Impeccable u otras herramientas ya están instaladas y autorizadas, aprovecharlas como señales, no como árbitro ni instalar por defecto.

Referencias de consulta (no dependencias): https://impeccable.style/slop/ ; https://www.w3.org/WAI/standards-guidelines/wcag/ ; https://developers.openai.com/codex/skills .

## Perfil Mandarinita
- Leer README.md, design-system/IMPLEMENTATION-REVIEW.md, tokens y referencias oficiales disponibles antes de editar. Mantener una estética editorial, cálida, juguetona e intencional, con el cómic como protagonista.
- Preservar logo ONAPI original, geometría y colores; no confundir colores del logo con tokens UI. Respetar ilustraciones, expresiones, proporciones, firmas, créditos y assets originales. No generar sustitutos, personajes inventados ni episodios/títulos oficiales ficticios.
- Web pública: priorizar lectura, archivo, descubrimiento de episodios, legibilidad bilingüe, espacios equilibrados y navegación sencilla. No convertir la marca en plantilla SaaS ni usar imágenes genéricas de frutas como reemplazo de los personajes.
- Editor de episodios: priorizar lienzo, viñetas, arrastrar personajes/expresiones, globos, texto, capas y publicación. Mantener selección, zoom, undo/redo y estados reales; no añadir flujos falsos o cambiar permisos ni publicar en redes.
- Verificar lectores móvil/tablet/escritorio, imágenes y proporciones de viñetas, funcionamiento táctil y teclado donde corresponda. Mantener SEO, enlaces, metadatos y rendimiento de arte existente.
