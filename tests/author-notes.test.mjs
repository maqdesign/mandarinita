import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const js=fs.readFileSync('editor.js','utf8'),html=fs.readFileSync('editor.html','utf8'),sw=fs.readFileSync('editor-service-worker.js','utf8');
const get=(first,last)=>js.slice(js.indexOf(first),js.indexOf(last,js.indexOf(first)));
test('notes are backward compatible, type safe and bounded',()=>{
 const code=get('  const AUTHOR_NOTE_LIMITS','  function refreshAuthorNotesButton');
 const ctx=vm.createContext({});vm.runInContext(code+';this.normalize=normalizeAuthorNotes',ctx);
 assert.equal(JSON.stringify(ctx.normalize()),JSON.stringify({origin:'',intent:'',direction:''}));
 assert.equal(JSON.stringify(ctx.normalize({origin:'abc',intent:123,direction:'d'.repeat(17000),surprise:'x'})),JSON.stringify({origin:'abc',intent:'',direction:'d'.repeat(16000)}));
});
test('notes save as private draft metadata and keep source portability',()=>{
 const install=get('  function installAuthorNotes','  function normalizeProject');
 assert.match(install,/state\.authorNotes=notes/);
 assert.match(install,/autosave\(\{requireLocal:true\}\)/);
 assert.match(install,/state\.projectId!==projectId/);
 assert.match(install,/dialog\.addEventListener\('cancel'/);
 assert.match(js,/normalized\.authorNotes = normalizeAuthorNotes\(normalized\.authorNotes\)/);
 assert.match(get('  function downloadEditableProject','  function svgEscape'),/JSON\.stringify\(project\)/);
 assert.match(get('  async function importProjectFile','  function validateEditableProject'),/normalizeProject\(project\)/);
});
test('notes are excluded from published artwork and review metadata',()=>{
 for (const [first,last] of [['  async function exportReview','  function suggestedPanelAlt'],['  function episodeCanvasMetadata','  function parseExternalLinks'],['  async function submitEpisodePublication','  function '],['  async function renderPanelSvg','  async function exportPanelSvg']]) {
 const exportCode=get(first,last);assert.ok(exportCode.length>100);assert.doesNotMatch(exportCode,/authorNotes|authorSketches|author-notes|author-sketch/);
 }
 const modal=html.match(/<dialog id="author-notes-dialog"[\s\S]*?<\/dialog>/)?.[0];
 assert.ok(modal);assert.match(modal,/no en imágenes, videos, revisiones ni publicaciones/);
 assert.match(modal,/aria-labelledby="author-notes-title"/);
 assert.equal((modal.match(/<textarea/g)||[]).length,3);
 assert.match(sw,/const CACHE_NAME = 'mandarinita-editor-v146-taller-clean-rc'/);
});
