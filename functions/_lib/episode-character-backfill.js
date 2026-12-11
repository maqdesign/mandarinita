// Review of the actual public panels, not captions or inferred labels.
// See docs/EPISODE-CHARACTER-AUDIT-20261211.md for panel references.
const reviewedPublishedRevisions = new Map(Object.entries({
  "ep-ig-17910253977235652": {
    "revision": "8a3b169b-0112-43bd-8f66-fd799f837515",
    "characters": [
      "mando-mandarinita",
      "greg-el-zanahorio"
    ]
  },
  "ep-ig-17910331569168126": {
    "revision": "957d7a4d-3fb2-44b7-9919-2027b12da735",
    "characters": [
      "mando-mandarinita",
      "limon-agrio",
      "greg-el-zanahorio",
      "mandy-mandarinita",
      "aguacatelo"
    ]
  },
  "ep-ig-17963171416848630": {
    "revision": "becd7d8c-816c-42a4-9790-509fa15743eb",
    "characters": [
      "mando-mandarinita",
      "mandy-mandarinita"
    ]
  },
  "ep-ig-17937060241658674": {
    "revision": "58c08d72-bc77-4a16-8358-d5141da0562f",
    "characters": [
      "mando-mandarinita",
      "mandy-mandarinita"
    ]
  },
  "ep-ig-17881792685360440": {
    "revision": "cc9fc5af-27e3-4d34-8021-e27d7c7ee39e",
    "characters": [
      "mando-mandarinita"
    ]
  }
}));

export function publicEpisodeCharacters(record) {
  const editorCast = record.metadata?.characters;
  if (Array.isArray(editorCast) && editorCast.length) return editorCast;
  const reviewed = reviewedPublishedRevisions.get(record.id);
  // This backfill must not follow a new art revision, replace an edited cast,
  // or depend on the episode number (which the editor can change).
  return reviewed?.revision === record.revision && reviewed
    ? [...reviewed.characters] : [];
}
