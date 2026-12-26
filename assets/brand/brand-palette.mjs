// Fuente de los tres colores de marca: assets/mandarinita-logo.svg (blob c2e098…).
// Negro y blanco son las tintas neutras autorizadas por el propietario para estas pruebas.
export const BRAND_PALETTE = Object.freeze([
  {
    "id": "negro",
    "label": "Negro",
    "ink": "#000000",
    "source": "neutral monochrome",
    "recommendedBackground": "light",
    "contrast": {
      "light": 21,
      "dark": 1.35
    }
  },
  {
    "id": "blanco",
    "label": "Blanco",
    "ink": "#FFFFFF",
    "source": "neutral monochrome",
    "recommendedBackground": "dark",
    "contrast": {
      "light": 1,
      "dark": 15.52
    }
  },
  {
    "id": "naranja",
    "label": "Naranja Mandarinita",
    "ink": "#F87209",
    "source": "master:fruit",
    "recommendedBackground": "dark",
    "contrast": {
      "light": 2.84,
      "dark": 5.47
    }
  },
  {
    "id": "verde",
    "label": "Verde hoja",
    "ink": "#607D3B",
    "source": "master:leaf",
    "recommendedBackground": "light",
    "contrast": {
      "light": 4.67,
      "dark": 3.32
    }
  },
  {
    "id": "gris",
    "label": "Gris lettering",
    "ink": "#55504D",
    "source": "master:lettering and face",
    "recommendedBackground": "light",
    "contrast": {
      "light": 7.95,
      "dark": 1.95
    }
  }
].map(s=>Object.freeze({...s,contrast:Object.freeze(s.contrast)})));
export const BRAND_BACKGROUNDS = Object.freeze({light:'#FFFFFF',dark:'#242424'});
export const RECOMMENDED_CONTRAST = 4.5;
const byId = new Map(BRAND_PALETTE.map(s=>[s.id,s]));
export function getBrandSwatch(id) { return byId.get(id) || null; }
export function getBrandVariant(id,lockup='imagotipo') {
  const swatch=getBrandSwatch(id);
  if(!swatch||!['imagotipo','simbolo'].includes(lockup))return null;
  return Object.freeze({
    id:'brand-'+lockup+'-'+swatch.id,
    path:'/assets/brand/mandarinita-'+lockup+'-'+swatch.id+'.svg',
    ink:swatch.ink,
    lockup,
    recommendedBackground:swatch.recommendedBackground
  });
}
export function getBrandContrast(id,background) {
  const swatch=getBrandSwatch(id);
  if(!swatch||!Object.hasOwn(BRAND_BACKGROUNDS,background))return null;
  const ratio=swatch.contrast[background];
  return Object.freeze({ratio,passes:ratio>=RECOMMENDED_CONTRAST,recommended:swatch.recommendedBackground});
}
