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

## Paleta monocromática permitida

El propietario solicitó limitar los colores de las variantes monocromáticas. Incluimos solo cinco tintas planas: negro `#000000`, blanco `#FFFFFF`, naranja `#F87209` (fruta), verde `#607D3B` (hoja) y gris `#55504D` (lettering). Los tres últimos se toman literalmente del maestro, no del UI kit. Cada color dispone de imagotipo y símbolo en SVG independiente. Nada se recolorea en tiempo real, no hay selector libre de HEX, ni se cambian la forma o los calados. No se asume que estos tratamientos monocromáticos alteren la identidad registrada: siguen siendo candidatos de uso, a revisar en la imprenta/arte final.

`brand-palette.mjs` ofrece únicamente selección por ID de tinta y tipo de lockup validados; cualquier otro color o ruta devuelve null. `catalog.json` describe las 10 opciones, su color y máximo contraste recomendado. En la comprobación usamos umbral orientativo de 4.5:1 (no obligación normativa para logos): blanco y naranja sobre oscuro (#242424: 15.52 y 5.47), negro, verde y gris sobre blanco (21.00, 4.67, 7.95). El naranja sobre blanco (2.84), verde sobre oscuro (3.32) y gris sobre oscuro (1.95) generan advertencia.
