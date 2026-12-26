import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const editor=read('editor.js'),animation=read('editor-animation.js');
const qa='mandarinita-taller-qa.pages.dev';
test('verified QA owner can use local Taller while storage capability stays false',async()=>{
 const src=read('functions/api/auth/session.js').replace(/^import .*?;\n/gm,'').replace(/\bexport (?=async function)/g,'');
 const run=new Function('isAllowedEmail','isAuthConfigured','json','readSession',src+'\nreturn onRequestGet;');
 const fixture=(user,configured=true,projects=false)=>run((env,email)=>email==='owner@example.test',()=>configured,(body,status,headers)=>({body,status,headers}),async()=>user)({request:{},env:{SESSION_SECRET:'mock',...(projects?{MANDARINITA_PROJECTS:{}}:{})}});
 const allowed=await fixture({login:'owner',email:'owner@example.test'});assert.equal(allowed.body.canUsePrivateTaller,true);assert.equal(allowed.body.canEditEpisodes,false);assert.equal(allowed.headers['Cache-Control'],'private, no-store');
 const cloud=await fixture({login:'owner',email:'owner@example.test'},true,true);assert.equal(cloud.body.canEditEpisodes,true);
 const revoked=await fixture({login:'other',email:'other@example.test'},true,true);assert.equal(revoked.body.canUsePrivateTaller,false);assert.equal(revoked.body.canEditEpisodes,false);
 const absent=await fixture(null);assert.equal(absent.body.canUsePrivateTaller,false);
 const off=await fixture(null,false);assert.equal(off.body.canUsePrivateTaller,false);assert.equal(off.headers['Cache-Control'],'private, no-store');
});
test('QA local-only session bypasses cloud sync/poll but authenticated production path keeps existing capability',async()=>{
 const a=editor.indexOf('  async function setupCloudSync()'),b=editor.indexOf('  function autosave(',a);assert.ok(a>=0&&b>a);
 const setup=editor.slice(a,b);
 const start=new Function('session','hostname',`let cloudUser=null,cloudConfigured=false,cloudReady=false,cloudAuthExpired=false,qaPrivateAuthorized=false,qaLocalOnly=false,syncs=0,polls=0,status='';const QA_LIBRARY_HOST='mandarinita-taller-qa.pages.dev',location={hostname,search:''},window={addEventListener(){}},document={addEventListener(){}},$=()=>({addEventListener(){}}),loadCloudBases=()=>{},scheduleCloudRefresh=()=>{},retryCloudSync=()=>{},cloudFetch=async()=>session,syncCloudProjects=async()=>{syncs++},startCloudPolling=()=>{polls++},setCloudStatus=(x)=>{status=x},toast=()=>{};${setup}\nreturn setupCloudSync().then(()=>({qaLocalOnly,qaPrivateAuthorized,cloudAuthExpired,syncs,polls,status}));`);
 const user={login:'owner',email:'owner@example.test'};
 const local=await start({configured:true,user,canUsePrivateTaller:true,canEditEpisodes:false},qa);
 assert.equal(local.qaLocalOnly,true);assert.equal(local.syncs,0);assert.equal(local.polls,0);assert.match(local.status,/solo en este dispositivo/);
 const cloud=await start({configured:true,user,canUsePrivateTaller:true,canEditEpisodes:true},'mandarinita.art');assert.equal(cloud.qaLocalOnly,false);assert.equal(cloud.qaPrivateAuthorized,true);assert.equal(cloud.syncs,1);assert.equal(cloud.polls,1);
 const revoked=await start({configured:true,user,canUsePrivateTaller:false,canEditEpisodes:false},qa);assert.equal(revoked.cloudAuthExpired,true);assert.equal(revoked.syncs,0);assert.equal(revoked.polls,0);
});
test('real library card handler inserts only after current same-owner authorization and same panel',async()=>{
 const start=editor.indexOf('button.onclick=async()=>',editor.indexOf('async function openApprovedLibrary'));
 const end=editor.indexOf('          card.append',start);assert.ok(start>=0&&end>start);
 const handler=editor.slice(start,end);
 const fixture=new Function('response','changeTarget',`const button={disabled:false},token=1,anchor={projectId:'p',panelId:'a'};let qaLibraryAnchor=anchor,qaLibrarySession=1,insertions=[],status={textContent:''};const dialog={open:true,close(){this.open=false;}},cloudUser={login:'owner',email:'owner@example.test'},state={projectId:'p',status:'draft',active:0,panels:[{id:'a'},{id:'b'}]},qaLibraryEligible=()=>true,currentPanel=()=>state.panels[state.active],bridge={targetMatches:(a,s,p)=>a.projectId===s.projectId&&a.panelId===p.id},cloudFetch=async()=>{if(changeTarget)state.active=1;return response;},row={category:'object',resource:{src:'approved.webp'},variantIndex:0,metadata:{schemaVersion:1,sourcePath:'approved.webp',ref:'object:fixture@1'}},addResource=(...args)=>insertions.push(args),toast=()=>{};${handler}\nreturn button.onclick().then(()=>({insertions,dialog,status:status.textContent,disabled:button.disabled}));`);
 const user={login:'owner',email:'owner@example.test'};
 const ok=await fixture({canUsePrivateTaller:true,canEditEpisodes:false,user},false);assert.equal(ok.insertions.length,1);assert.equal(ok.dialog.open,false);assert.equal(ok.insertions[0][4].ref,'object:fixture@1');
 for(const session of [{canUsePrivateTaller:false,user},{canUsePrivateTaller:true,user:{login:'different',email:'owner@example.test'}},{canUsePrivateTaller:true,user:{login:'owner',email:'other@example.test'}}])assert.equal((await fixture(session,false)).insertions.length,0);
 assert.equal((await fixture({canUsePrivateTaller:true,user},true)).insertions.length,0);
});
test('numeric audio edit uses aligned pipeline, commits after success and rolls back on failure without media generation',async()=>{
 const a=animation.indexOf('    async function applyAudioEdit('),b=animation.indexOf("    e('audio-apply').onclick",a);assert.ok(a>=0&&b>a);
 const fn=animation.slice(a,b);
 const fixture=new Function('success','blocked','prior','next',`let currentFile={},exporting=blocked,preparingSound=false,historyBusy=false,selecting=false,decodedAudio={},model={audioEdit:prior},timelineAfter=null,audioFieldKey='old',calls=0,saves=0,rollbacks=0,notices={};const dlg={open:true},rememberTimeline=()=>()=>rollbacks++,clearOutput=()=>{},videoMessage=()=>{},syncAlignedSound=async()=>{calls++;return success},save=()=>saves++,drawWave=()=>{},audioState=()=>{},e=k=>notices[k]??=( {textContent:''} );${fn}\nreturn applyAudioEdit(next).then(()=>({model,calls,saves,rollbacks,notices}));`);
 const prior={at:0,in:0,out:3},next={at:0.25,in:1,out:3};
 const good=await fixture(true,false,prior,next);assert.equal(good.calls,1);assert.equal(good.saves,1);assert.equal(good.rollbacks,0);assert.deepEqual(good.model.audioEdit,next);
 const fail=await fixture(false,false,prior,next);assert.equal(fail.calls,1);assert.equal(fail.saves,0);assert.equal(fail.rollbacks,1);assert.deepEqual(fail.model.audioEdit,prior);
 const busy=await fixture(true,true,prior,next);assert.equal(busy.calls,0);assert.deepEqual(busy.model.audioEdit,prior);
});
test('persisted edit with raw playback file blocks both previews and export (explicit handlers)',()=>{
 assert.match(animation,/function togglePreview\(\)\{\s*if\(preparingSound\|\|exporting\|\|Boolean\(model\.audioEdit&&currentFile===playbackFile\)/);
 assert.match(animation,/e\('play-clip'\)\.onclick=\(\)=>\{\s*if\(preparingSound\|\|exporting\|\|Boolean\(model\.audioEdit&&currentFile===playbackFile\)/);
 assert.match(animation,/if\(exporting\|\|preparingSound\|\|Boolean\(model\.audioEdit&&currentFile===playbackFile\)\|\|!range\|\|!panels\.length\)return/);
});
test('cache versions and new module protected, no public or Club Gajos endpoints',()=>{
 const html=read('editor.html'),sw=read('editor-service-worker.js'),mid=read('functions/_middleware.js');
 for(const asset of ['editor-animation.js','editor-animation.css','editor-drawing-workspace.js','editor.js','editor.css','editor-instagram-publisher.js']){
   const path=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]).find(p=>p.startsWith(asset+'?v='));
   assert.ok(path,asset);assert.ok(sw.includes('/'+path+"'"),path);
 }
 assert.ok(html.includes('editor-drawing-workspace.js?v=4'));assert.ok(html.includes('editor-animation.css?v=21'));
 assert.ok(mid.includes("'/prototypes/character-library-bridge.mjs'"));assert.ok(!sw.includes('character-library-bridge.mjs'));assert.ok(!sw.includes('character-library-preview.json'));
 const marker=html.match(/<meta name="mandarinita-release" content="([a-f0-9]{40})">/)[1];assert.equal(marker,JSON.parse(read('workspace-release.json')).version);
});
