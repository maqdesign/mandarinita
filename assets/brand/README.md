# Variantes de marca a una tinta (candidatas)

No sustituyen el logotipo registrado, no están aprobadas para comercialización y no se cambió `assets/mandarinita-logo.svg` ni `assets/mandarinita-logo-white.svg`. Guardar en revisión según `design-system/BRAND-GUARDRAILS.md`.

El maestro utilizado es `assets/mandarinita-logo.svg` (Git blob `c2e098e2d496dd8a939b557a94bd5010be4e5002`), referenciado directamente por la cabecera de la web. Su versión existente `-white.svg` tiene el lettering blanco, pero conserva la fruta naranja y verde. No es una marca a una tinta.

- `mandarinita-imagotipo-negro.svg` y `-blanco.svg`: vista original 405 × 151 sin alteración de la silueta, letras ni ®.
- `mandarinita-simbolo-negro.svg` y `-blanco.svg`: vista 120 × 151 como el favicon de origen; solo contiene las curvas de fruta y hoja.
- La cara es un calado vectorial transparente: las curvas originales de los dos ojos y smile se incorporan al contorno del cuerpo con regla par-impar. No hay máscara de imagen, fondo blanco, fuentes, trazado, filtro ni color extra.
- Usar negro `#000000` sobre claro y blanco `#FFFFFF` sobre oscuro. Contraste de 21:1 sobre blanco/negro respectivamente; verificar fondo de cada diseño, evitar colocar sobre fotografía compleja. Sobre #242424, blanco ~15.5:1.
- El símbolo es preferible en tamaños reducidos; para impresión, vinil, grabado y bordado, validar legibilidad y tolerancias de calado con proveedor (el SVG es un arte digital, no una prueba de imprenta).
- `catalog.json` propone IDs estables para integraciones futuras de Taller/mercancía, sin activar automáticamente ningún recurso.

Prueba visual: `/prototypes/brand-monochrome-preview` (solo QA).
