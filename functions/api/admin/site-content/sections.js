import { isAuthConfigured, json, readSession } from '../../../_lib/session.js';
import { normalizeSectionText, readSectionFields, SECTIONS } from '../../../_lib/site-sections.js';

async function authorize({ request, env }, write = false) {
  if (!isAuthConfigured(env)) return { response: json({ error: 'El acceso privado no está configurado.' }, 503) };
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session || session.email !== env.MANDARINITA_SYNC_EMAIL.trim().toLowerCase()) {
    return { response: json({ error: 'Inicia sesión con la cuenta autorizada.' }, 401) };
  }
  if (write && request.headers.get('Origin') !== new URL(request.url).origin) {
    return { response: json({ error: 'Origen no permitido.' }, 403) };
  }
  if (!env.MANDARINITA_INBOX) return { response: json({ error: 'La base de contenido no está conectada.' }, 503) };
  return { db: env.MANDARINITA_INBOX, session };
}

async function readInput(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let body = '';
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 16384) {
      await reader.cancel().catch(() => {});
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

export async function onRequestGet(context) {
  const auth = await authorize(context);
  if (auth.response) return auth.response;
  try {
    const values = await readSectionFields(auth.db);
    const sections = SECTIONS.map(({ page, fields, ...section }) => ({
      ...section, fields: fields.map(field => ({ ...field, ...values.get(field.key) }))
    }));
    return json({ sections });
  } catch (error) {
    console.error('Admin section query failed', { name: error?.name || 'Error' });
    return json({ error: 'No se pudieron cargar las secciones. Inténtalo de nuevo.' }, 503);
  }
}

export async function onRequestPut(context) {
  const auth = await authorize(context, true);
  if (auth.response) return auth.response;
  let body;
  try { body = await readInput(context.request); }
  catch { return json({ error: 'Formulario no válido.' }, 400); }
  const section = SECTIONS.find(item => item.id === body?.section);
  const fields = body?.fields;
  if (!section || !fields || Array.isArray(fields) || typeof fields !== 'object'
      || Object.keys(fields).length !== section.fields.length) {
    return json({ error: 'Selecciona una sección y completa sus textos en ambos idiomas.' }, 400);
  }
  const updates = new Map();
  for (const field of section.fields) {
    const es = normalizeSectionText(fields[field.key]?.es, field);
    const en = normalizeSectionText(fields[field.key]?.en, field);
    if (!es || !en) return json({ error: `Revisa «${field.label}» en ambos idiomas (máx. ${field.max} caracteres).` }, 400);
    updates.set(field.key, { es, en });
  }
  try {
    const now = new Date().toISOString();
    const sql = `INSERT INTO site_content (content_key, es, en, updated_at, updated_by)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(content_key) DO UPDATE SET
      es = excluded.es, en = excluded.en, updated_at = excluded.updated_at, updated_by = excluded.updated_by`;
    await auth.db.batch([...updates].map(([key, value]) =>
      auth.db.prepare(sql).bind(key, value.es, value.en, now, auth.session.email)));
    return json({ fields: Object.fromEntries(updates) });
  } catch (error) {
    console.error('Admin section write failed', { name: error?.name || 'Error' });
    return json({ error: 'No se pudieron publicar los textos. Los cambios siguen en el formulario.' }, 503);
  }
}
