import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../',import.meta.url));
const id = (process.env.CF_PAGES_COMMIT_SHA ?? process.argv[2] ?? execFileSync('git',['rev-parse','HEAD'],{ cwd:root,encoding:'utf8' })).trim();
if (!/^[\da-f]{40}$/i.test(id)) throw new Error('Missing or invalid Pages commit SHA');
const pages = ['editor.html','admin.html','admin-buzon.html','admin-rendimiento.html','admin-secciones.html'];
const workspaceAsset = /((?:editor|editor-publication-translation|admin|admin-data|admin-secciones|admin-summary|workspace-update)\.(?:min\.)?(?:js|css))\?v=[\w.-]+/g;
const withVersion = source => source.replace(workspaceAsset,(_whole,path) => `${path}?v=${id}`);
for (const page of pages) {
  const source = readFileSync(root+page,'utf8');
  if (!/<meta name="mandarinita-release" content="[^"]*">/.test(source)) throw new Error('Missing workspace release marker in '+page);
  writeFileSync(root+page,withVersion(source.replace(/(<meta name="mandarinita-release" content=")[^"]*(">)/, (_match,start,end)=>start+id+end)));
}
const worker = root+'editor-service-worker.js';
writeFileSync(worker,withVersion(readFileSync(worker,'utf8')).replace(/const CACHE_NAME = 'mandarinita-editor-[^']+';/, `const CACHE_NAME = 'mandarinita-editor-${id}';`));
writeFileSync(root+'workspace-release.json',JSON.stringify({ version:id })+'\n');
console.log('Stamped workspace release '+id);
