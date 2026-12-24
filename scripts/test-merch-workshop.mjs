import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { ART, PRODUCTS, INITIAL, geometry, designError, quoteMessage, searchArt, designFromQuery, compositionFor, textPolicy, serializeDraft, parseDraft, dragPosition } from '../merch-model.js';
import {onRequestGet,onRequestPost,sendOwnerNotice} from '../functions/api/merch-quote.js';
import {onRequestGet as adminInbox} from '../functions/api/admin/inquiries.js';
import {makeSessionCookie} from '../functions/_lib/session.js';
const database=new DatabaseSync(':memory:');
for(const file of ['0001_inquiries.sql','0012_merch_inquiry_details.sql'])database.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
const db={
 prepare(query){const wrap=(args=[])=>({bind:(...a)=>wrap(a),run:async()=>{const x=database.prepare(query).run(...args);return {meta:{changes:Number(x.changes)}}},first:async()=>database.prepare(query).get(...args),all:async()=>({results:database.prepare(query).all(...args)})});return wrap()},
 async batch(queries){database.exec('BEGIN');try{const rows=[];for(const q of queries) rows.push(await q.run());database.exec('COMMIT');return rows}catch(e){database.exec('ROLLBACK');throw e}}
};
const env={MANDARINITA_INBOX:db,MERCH_QUOTE_ENABLED:'true',GITHUB_CLIENT_ID:'example',GITHUB_CLIENT_SECRET:'example',SESSION_SECRET:'fake-fixture-only',MANDARINITA_SYNC_EMAIL:'owner@example.invalid'};
const d={...INITIAL,quantity:3,artId:'ep-001-la-mosca-p1'};
assert.equal(designError(d),'');
const config=new URLSearchParams({product:d.product,art:d.artId,color:d.color,size:d.size,quantity:String(d.quantity),scale:String(d.scale),x:String(d.x),y:String(d.y)});
assert.deepEqual(designFromQuery(config.toString()),d);
config.set('art','no-existe');assert.equal(designFromQuery(config.toString()),null);
assert.ok(ART.some(a=>a.category==='objeto'));
assert.ok(searchArt('episodio','mosca').length>0);
assert.equal(new Set(ART.map(a=>a.id)).size,ART.length);
assert.match(quoteMessage(d,{}),/Cantidad: 3/);
for(const product of Object.keys(PRODUCTS)){
 const p=PRODUCTS[product],base={...INITIAL,product,color:Object.keys(p.colors)[0],size:p.sizes[0]};
 for(const x of [-100,0,100])for(const y of [-100,0,100])for(const scale of [35,75,100]){
   const [a,b,w,h]=geometry({...base,x,y,scale}),[left,top,width,height]=p.zone;
   assert.ok(a>=left-1e-7&&b>=top-1e-7&&a+w<=left+width+1e-7&&b+h<=top+height+1e-7);
 }
}
const composed={...d,background:'mandarina',layers:[{kind:'art',artId:d.artId,scale:d.scale,x:d.x,y:d.y},{kind:'text',text:'Exprime el día',ink:'hoja',font:'redondo',scale:45,x:0,y:100}]};
assert.equal(designError(composed),''); assert.ok(textPolicy('Vota por'));assert.equal(textPolicy('Palabras bonitas'),'');
assert.ok(designError({...composed,layers:[...composed.layers,{kind:'text',text:'<script>',ink:'bad',font:'redondo',scale:50,x:0,y:0}]}));
config.set('art',d.artId);
assert.deepEqual(designFromQuery(config.toString(),'#composicion='+encodeURIComponent(JSON.stringify(compositionFor(composed)))),composed);
assert.match(quoteMessage(composed,{}),/Exprime el día/);
const saved=serializeDraft({...composed,email:'not-save@example.invalid',notes:'private notes',consent:true});
assert.deepEqual(parseDraft(saved),composed);
assert.ok(!saved.includes('example.invalid')&&!saved.includes('private notes')&&!saved.includes('consent'));
assert.equal(parseDraft('not json'),null);
assert.equal(parseDraft(JSON.stringify({version:2,design:composed})),null);
assert.equal(serializeDraft({...composed,quantity:0}),null);
assert.deepEqual(dragPosition({scale:50,x:0,y:0},[0,0,200,100],25,-12.5),{x:50,y:-50});
assert.deepEqual(dragPosition({scale:50,x:0,y:0},[0,0,200,100],1000,-1000),{x:100,y:-100});
assert.deepEqual(dragPosition({scale:100,x:0,y:0},[0,0,200,100],1000,-1000),{x:0,y:0});
const body={design:composed,name:'Visitante de prueba',email:'customer@example.invalid',city:'Ciudad ficticia',notes:'Sin contacto real',website:'',consent:true,startedAt:Date.now()-5000};
const req=(origin='https://mandarinita.art',b=body)=>new Request(origin+'/api/merch-quote',{method:'POST',headers:{'Origin':origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.3'},body:JSON.stringify(b)});
assert.equal((await onRequestGet({request:new Request('https://preview.pages.dev/api/merch-quote'),env})).status,200);
assert.equal((await (await onRequestGet({request:new Request('https://preview.pages.dev/api/merch-quote'),env})).json()).accepting,false);
assert.equal((await onRequestPost({request:req('https://preview.pages.dev'),env})).status,503);
assert.equal((await onRequestPost({request:req(undefined,{...body,design:{...d,artId:'arbitrary-private'}}),env})).status,400);
assert.equal((await onRequestPost({request:req(undefined,{...body,design:{...d,quantity:0}}),env})).status,400);
assert.equal(database.prepare('SELECT COUNT(*) n FROM inquiries').get().n,0);
const pending=[];
const response=await onRequestPost({request:req(),env,waitUntil:p=>pending.push(p)});
assert.equal(response.status,201); const {id}=await response.json();await Promise.all(pending);
const row=database.prepare('SELECT id,project,message,status FROM inquiries').get();
assert.equal(row.id,id);assert.equal(row.status,'new');assert.match(row.project,/Mercancía/);assert.match(row.message,/correo no activado/);
const detail=database.prepare('SELECT * FROM inquiry_merch_details').get();assert.equal(detail.quantity,3);assert.equal(detail.episode_id,'ep-001-la-mosca');assert.equal(detail.product,'mug');assert.deepEqual(JSON.parse(detail.composition_json),compositionFor(composed));
const cookie=(await makeSessionCookie({email:'owner@example.invalid'},env.SESSION_SECRET)).split(';')[0];
const admin=await adminInbox({env,request:new Request('https://mandarinita.art/api/admin/inquiries',{headers:{Cookie:cookie}})});
assert.equal(admin.status,200);assert.equal((await admin.json()).inquiries[0].merch.quantity,3);
let called=false;
const unset=await sendOwnerNotice(env,id,'Taza',async()=>{called=true;throw Error()});assert.match(unset,/no activado/);assert.equal(called,false);
const emailEnv={...env,MERCH_EMAIL_ENABLED:'true',MERCH_EMAIL_ACCOUNT:'a'.repeat(32),MERCH_EMAIL_TOKEN:'fake-only',MERCH_EMAIL_FROM:'notify@example.invalid',MERCH_EMAIL_TO:'owner@example.invalid'};
const notice=await sendOwnerNotice(emailEnv,id,'Taza',async(url,options)=>{const data=JSON.parse(options.body);assert.equal(data.to,'owner@example.invalid');assert.ok(!options.body.includes('customer@example.invalid'));called=true;return Response.json({success:true,result:{queued:['owner@example.invalid']}})});
assert.equal(called,true);assert.match(notice,/en cola/);
console.log('Merch workshop: catalog, placement bounds, preview guard, input validation, atomic D1 inbox, authenticated metadata, and mocked email all passed.');
