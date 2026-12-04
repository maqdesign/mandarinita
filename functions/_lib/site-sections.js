export const SECTIONS = [
  {
    "id": "historia",
    "title": "Historia",
    "description": "La historia de Mandarinita en la portada.",
    "href": "/#historia",
    "page": "index.html",
    "fields": [
      {
        "key": "historia.entrada",
        "label": "Frase de entrada",
        "max": 100,
        "es": "La historia detrás de la fruta",
        "en": "The story behind the fruit"
      },
      {
        "key": "historia.titulo",
        "label": "Título",
        "max": 120,
        "es": "Un universo nacido de una conversación.",
        "en": "A universe born from a conversation."
      },
      {
        "key": "historia.descripcion",
        "label": "Descripción",
        "max": 800,
        "es": "Mandarinita® comenzó como una serie de tiras cómicas digitales creadas por Mauricio Quezada y Yosdina García, publicadas desde el 16 de noviembre de 2019. El proyecto creció alrededor del humor cotidiano dominicano, los personajes frutales y el gusto de contar historias dibujadas.",
        "en": "Mandarinita® began as a series of digital comic strips created by Mauricio Quezada and Yosdina García, published from November 16, 2019. The project grew around Dominican everyday humor, fruit characters, and a shared love of illustrated storytelling."
      },
      {
        "key": "historia.boton",
        "label": "Texto del enlace",
        "max": 80,
        "es": "Explorar todas las historietas",
        "en": "Browse all comics"
      }
    ]
  },
  {
    "id": "personajes",
    "title": "Personajes",
    "description": "La presentación del elenco, sin cambiar sus fichas.",
    "href": "/personajes",
    "page": "personajes.html",
    "fields": [
      {
        "key": "personajes.entrada",
        "label": "Frase de entrada",
        "max": 100,
        "es": "Un universo con mucha pulpa",
        "en": "A world full of pulp"
      },
      {
        "key": "personajes.titulo",
        "label": "Título",
        "max": 120,
        "es": "Conoce al elenco de Mandarinita",
        "en": "Meet Mandarinita's cast"
      },
      {
        "key": "personajes.descripcion",
        "label": "Descripción",
        "max": 420,
        "es": "En este mundo hasta las frutas tienen sus días buenos… y sus lunes.",
        "en": "Around here, even fruit has good days… and Mondays."
      }
    ]
  },
  {
    "id": "stickers",
    "title": "Stickers",
    "description": "La introducción de los paquetes en la portada.",
    "href": "/#descargas",
    "page": "index.html",
    "fields": [
      {
        "key": "stickers.entrada",
        "label": "Frase de entrada",
        "max": 100,
        "es": "Un chin de Mandarinita en tu chat",
        "en": "A little Mandarinita in your chats"
      },
      {
        "key": "stickers.titulo",
        "label": "Título",
        "max": 120,
        "es": "Stickers para cada ocasión",
        "en": "Stickers for every occasion"
      },
      {
        "key": "stickers.descripcion",
        "label": "Descripción",
        "max": 420,
        "es": "¿Te quedaste sin palabras? ¡Manda una mandarina! Aquí van siete paquetes para darle sabor a tus conversaciones.",
        "en": "Lost for words? Send a mandarin instead! Seven sticker packs to spice up your chats."
      }
    ]
  },
  {
    "id": "servicios",
    "title": "Servicios",
    "description": "La presentación de diseño web.",
    "href": "/servicios",
    "page": "servicios.html",
    "fields": [
      {
        "key": "servicios.entrada",
        "label": "Frase de entrada",
        "max": 100,
        "es": "DISEÑO WEB · SANTO DOMINGO",
        "en": "WEB DESIGN · SANTO DOMINGO"
      },
      {
        "key": "servicios.titulo",
        "label": "Título",
        "max": 120,
        "es": "¿Tu negocio también merece su propia página?",
        "en": "Does your business deserve a place of its own online?"
      },
      {
        "key": "servicios.descripcion",
        "label": "Descripción",
        "max": 800,
        "es": "Mandarinita nació como una historieta y terminó convirtiéndose también en su casa en internet. Yo diseñé y construí este sitio para que el archivo, los personajes y el humor tuvieran un lugar propio. Si tu negocio necesita una página que haga bien su trabajo y se sienta como tuya, cuéntame qué tienes en mente.",
        "en": "Mandarinita started as a comic and grew into its own home on the internet. I designed and built this site so its archive, characters, and humor could have a place of their own. If your business needs a website that works well and feels like yours, tell me what you have in mind."
      },
      {
        "key": "servicios.autor",
        "label": "Firma",
        "max": 160,
        "es": "Soy Mauricio Quezada, ilustrador y diseñador dominicano.",
        "en": "I’m Mauricio Quezada, a Dominican illustrator and designer."
      }
    ]
  },
  {
    "id": "contacto",
    "title": "Formulario de contacto",
    "description": "La introducción del formulario; no cambia cómo se envían los mensajes.",
    "href": "/servicios#inquiry-title",
    "page": "servicios.html",
    "fields": [
      {
        "key": "contacto.entrada",
        "label": "Frase de entrada",
        "max": 100,
        "es": "CUÉNTAME TU IDEA",
        "en": "TELL ME ABOUT YOUR IDEA"
      },
      {
        "key": "contacto.titulo",
        "label": "Título",
        "max": 120,
        "es": "¿Qué página te hace falta?",
        "en": "What kind of website do you need?"
      },
      {
        "key": "contacto.descripcion",
        "label": "Descripción",
        "max": 420,
        "es": "Cuéntame un poco sobre tu proyecto. La consulta llega al buzón privado de Mandarinita para que pueda responderte.",
        "en": "Tell me a little about your project. Your message goes to Mandarinita’s private inbox so I can get back to you."
      },
      {
        "key": "contacto.boton",
        "label": "Texto del botón",
        "max": 80,
        "es": "Enviar al buzón",
        "en": "Send to the inbox"
      }
    ]
  }
];

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const BY_PATH = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'],
  ['/personajes', 'personajes.html'], ['/personajes/', 'personajes.html'], ['/personajes.html', 'personajes.html'],
  ['/servicios', 'servicios.html'], ['/servicios/', 'servicios.html'], ['/servicios.html', 'servicios.html']
]);

export function isManagedSectionPage(request) {
  const url = new URL(request.url);
  return request.method === 'GET' && BY_PATH.has(url.pathname) && !url.searchParams.has('admin-banner-preview');
}

export function normalizeSectionText(value, field) {
  if (typeof value !== 'string' || CONTROL_CHARS.test(value)) return null;
  const cleaned = value.trim();
  return cleaned && cleaned.length <= field.max ? cleaned : null;
}

export async function readSectionFields(db, sections = SECTIONS) {
  const fields = sections.flatMap(section => section.fields);
  const byKey = new Map(fields.map(field => [field.key, field]));
  const rows = await db.prepare(
    `SELECT content_key, es, en FROM site_content WHERE content_key IN (${fields.map(() => '?').join(',')})`
  ).bind(...byKey.keys()).all();
  const values = new Map();
  for (const row of rows.results || []) {
    const field = byKey.get(row.content_key);
    if (!field) continue;
    const es = normalizeSectionText(row.es, field);
    const en = normalizeSectionText(row.en, field);
    if (es && en) values.set(field.key, { es, en });
  }
  return values;
}

export async function renderPublicSections(request, env, response) {
  const url = new URL(request.url);
  const page = BY_PATH.get(url.pathname);
  if (!page || request.method !== 'GET' || !response.ok || !env.MANDARINITA_INBOX
      || !response.headers.get('content-type')?.startsWith('text/html')
      || url.searchParams.has('admin-banner-preview')) return response;
  try {
    const values = await readSectionFields(env.MANDARINITA_INBOX, SECTIONS.filter(section => section.page === page));
    if (!values.size) return response;
    const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'es';
    return new HTMLRewriter().on('[data-site-section]', {
      element(element) {
        const value = values.get(element.getAttribute('data-site-section'));
        if (!value) return;
        element.setAttribute('data-es', value.es);
        element.setAttribute('data-en', value.en);
        element.setInnerContent(value[lang], { html: false });
      }
    }).transform(response);
  } catch (error) {
    console.error('Public section text unavailable', { name: error?.name || 'Error' });
    return response;
  }
}
