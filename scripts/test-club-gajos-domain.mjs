import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
const src=await readFile(new URL('../functions/_lib/club-gajos-domain.js',import.meta.url),'utf8');
const {createClubDomain,createFixtureRepository,rules}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const uid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const fixtures=()=>{
 let now=Date.UTC(2026,11,24,20),seq=0;
 const repository=createFixtureRepository();
 const service=createClubDomain({repository,isPublishedEpisode:id=>/^ep-(?:00[1-9]|0[1-9][0-9])-fixture$/.test(id),clock:()=>now,idFactory:()=>uid(++seq)});
 const identity=(s='a')=>({namespace:'club-reader',verified:true,provider:'fixture',subjectDigest:s.repeat(64)});
 const member=(s='a')=>({namespace:'club-reader',verified:true,memberId:service.establish(identity(s)).memberId});
 const moderator={namespace:'club-moderator',verified:true,moderatorId:uid(900)};
 const proof=(actor,episode=1,event=1000)=>({namespace:'club-reading-evidence',verified:true,memberId:actor.memberId,episodeId:'ep-'+String(episode).padStart(3,'0')+'-fixture',eventId:uid(event),completedAt:now});
 const comment=(actor,episode=1,request=2000,body='Texto de prueba')=>service.submitComment(actor,{episodeId:'ep-'+String(episode).padStart(3,'0')+'-fixture',requestId:uid(request),body});
 const advance=ms=>{now+=ms};
 return {service,repository,identity,member,moderator,proof,comment,advance};
};
const code=(expected,fn)=>assert.throws(fn,e=>e.code===expected);
test('anonymous and owner GitHub context cannot establish or access reader account',()=>{
 const {service,identity}=fixtures();
 code('UNVERIFIED_READER',()=>service.establish({...identity(),verified:false}));
 code('UNVERIFIED_READER',()=>service.establish({...identity(),namespace:'owner-github'}));
 code('UNVERIFIED_READER',()=>service.profile({namespace:'owner-github',verified:true,memberId:uid(99)}));
 code('INVALID_IDENTITY',()=>service.establish({...identity(),subjectDigest:'real@example.invalid'}));
});
test('verified opaque identity is stable; consent default off and PII excluded from profile',()=>{
 const {service,identity,member,repository}=fixtures();const a=member(),b=member('b');
 assert.notEqual(a.memberId,b.memberId);
 assert.deepEqual(service.establish(identity()),{memberId:a.memberId,created:false});
 assert.deepEqual(service.profile(a),{memberId:a.memberId,marketing:false,balance:0});
 const raw=repository.snapshot().members[0];assert.equal(raw.subjectDigest,'a'.repeat(64));assert.ok(!('email' in raw));
});
test('explicit marketing consent and withdrawal are independently recorded; repeated action is idempotent',()=>{
 const {service,member,repository}=fixtures();const a=member();
 code('EXPLICIT_CHOICE_REQUIRED',()=>service.consent(a,'yes'));
 assert.deepEqual(service.consent(a,true),{marketing:true,changed:true});
 assert.equal(service.consent(a,true).changed,false);assert.equal(service.consent(a,false).marketing,false);
 assert.deepEqual(repository.snapshot().consents.map(c=>[c.choice,c.version]),[[true,'club-gajos-v1'],[false,'club-gajos-v1']]);
});
test('unverified, stale, future or mismatched reading evidence cannot credit',()=>{
 const {service,member,proof}=fixtures();const a=member(),b=member('b'),p=proof(a);
 code('UNVERIFIED_READING',()=>service.creditRead(a,{...p,verified:false}));
 code('UNVERIFIED_READING',()=>service.creditRead(b,p));
 code('UNVERIFIED_READING',()=>service.creditRead(a,{episodeId:p.episodeId,eventId:p.eventId}));
 code('INVALID_OR_STALE_EVIDENCE',()=>service.creditRead(a,{...p,completedAt:p.completedAt-600001}));
 code('INVALID_OR_STALE_EVIDENCE',()=>service.creditRead(a,{...p,completedAt:p.completedAt+1}));
 code('INVALID_EPISODE',()=>service.creditRead(a,{...p,episodeId:'../../editor'}));
 code('EPISODE_UNAVAILABLE',()=>service.creditRead(a,{...p,episodeId:'ep-999-private'}));
 assert.equal(service.profile(a).balance,0);
});
test('valid read rewards once, second event for same target consumed, replay cannot cross members or targets',()=>{
 const {service,member,proof,repository}=fixtures();const a=member(),b=member('b');
 assert.deepEqual(service.creditRead(a,proof(a)),{status:'credited',points:5});
 assert.deepEqual(service.creditRead(a,proof(a)),{status:'duplicate',points:0});
 assert.deepEqual(service.creditRead(a,proof(a,1,1001)),{status:'duplicate',points:0});
 code('EVENT_REPLAY',()=>service.creditRead(b,proof(b,1,1000)));
 code('EVENT_REPLAY',()=>service.creditRead(a,proof(a,2,1001)));
 assert.equal(service.profile(a).balance,5);assert.equal(service.profile(b).balance,0);
 assert.equal(repository.snapshot().events.length,2);assert.equal(repository.snapshot().rewards.length,1);
});
test('rolling read cap, rate-rejected receipts cannot be reused and old window releases',()=>{
 const {service,member,proof,advance,repository}=fixtures();const a=member();
 for(let i=1;i<=rules.maxReads24h;i++)assert.equal(service.creditRead(a,proof(a,i,1100+i)).status,'credited');
 const limit=proof(a,99,1199);assert.equal(service.creditRead(a,limit).status,'rate-limited');
 assert.equal(service.profile(a).balance,60);assert.equal(repository.snapshot().events.at(-1).status,'rate-limited');
 advance(86400001);
 code('INVALID_OR_STALE_EVIDENCE',()=>service.creditRead(a,limit));
 assert.equal(service.creditRead(a,proof(a,99,1200)).status,'credited');assert.equal(service.profile(a).balance,65);
});
test('duplicate-target receipt flood is bounded without changing the balance',()=>{
 const {service,member,proof,repository}=fixtures();const a=member();
 for(let i=0;i<rules.maxReadProofs24h;i++)assert.equal(service.creditRead(a,proof(a,1,4000+i)).status,i===0?'credited':'duplicate');
 assert.equal(service.creditRead(a,proof(a,1,4099)).status,'attempt-limited');
 assert.equal(repository.snapshot().events.length,rules.maxReadProofs24h);assert.equal(service.profile(a).balance,5);
});
test('pending and rejected comments never publish or earn; moderator role required',()=>{
 const {service,member,moderator,comment}=fixtures();const a=member(),c=comment(a);
 assert.deepEqual(service.publishedComments('ep-001-fixture'),[]);assert.equal(service.profile(a).balance,0);
 code('MODERATOR_REQUIRED',()=>service.moderate(a,{commentId:c.commentId,decision:'approve'}));
 code('MODERATOR_REQUIRED',()=>service.moderate({...moderator,namespace:'owner-github'},{commentId:c.commentId,decision:'approve'}));
 assert.equal(service.moderate(moderator,{commentId:c.commentId,decision:'reject'}).credit.points,0);
 assert.deepEqual(service.publishedComments('ep-001-fixture'),[]);
});
test('only first approved comment per episode earns; duplicate submission and moderation are idempotent',()=>{
 const {service,member,moderator,comment}=fixtures();const a=member(),c=comment(a);
 assert.deepEqual(comment(a),c);
 code('REQUEST_REPLAY',()=>comment(a,2,2000,'Texto distinto'));
 const approve=()=>service.moderate(moderator,{commentId:c.commentId,decision:'approve'});
 assert.equal(approve().credit.points,3);assert.equal(approve().credit.points,0);
 const other=comment(a,1,2001,'Otro comentario');
 assert.equal(service.moderate(moderator,{commentId:other.commentId,decision:'approve'}).credit.points,0);
 const visible=service.publishedComments('ep-001-fixture');assert.equal(visible.length,2);
 assert.deepEqual(Object.keys(visible[0]).sort(),['body','createdAt','id']);assert.equal(service.profile(a).balance,3);
});
test('comment bounds and rate are enforced; rate-limited approval remains approved without points',()=>{
 const {service,member,moderator,comment,advance}=fixtures();const a=member();
 code('EPISODE_UNAVAILABLE',()=>comment(a,999,2000));
 code('INVALID_COMMENT',()=>comment(a,1,2000,' '.repeat(4)));
 code('INVALID_COMMENT',()=>comment(a,1,2000,'x'.repeat(601)));
 const backlog=[];for(let i=1;i<=3;i++)backlog.push(comment(a,i,2000+i));
 code('COMMENT_RATE_LIMIT',()=>comment(a,4,2004));
 advance(86400001);backlog.push(comment(a,4,2004));
 for(let i=0;i<4;i++)assert.equal(service.moderate(moderator,{commentId:backlog[i].commentId,decision:'approve'}).credit.status,i<3?'credited':'rate-limited');
 assert.equal(service.profile(a).balance,9);assert.equal(service.publishedComments('ep-004-fixture').length,1);
});
test('suspension blocks new activity and hides published comments',()=>{
 const {service,member,moderator,comment,proof,identity}=fixtures();const a=member();
 const c=comment(a);service.moderate(moderator,{commentId:c.commentId,decision:'approve'});
 assert.equal(service.suspend(moderator,a.memberId).status,'suspended');
 code('MEMBER_UNAVAILABLE',()=>service.profile(a));code('MEMBER_UNAVAILABLE',()=>service.creditRead(a,proof(a)));
 code('MEMBER_UNAVAILABLE',()=>service.establish(identity()));assert.deepEqual(service.publishedComments('ep-001-fixture'),[]);
});
test('transaction rollback, isolated copies and asynchronous work rejected',()=>{
 const r=createFixtureRepository();assert.throws(()=>r.transact(db=>{db.members.push({id:uid(99)});throw new Error('rollback')}));
 assert.deepEqual(r.snapshot().members,[]);
 const snapshot=r.snapshot();snapshot.members.push({id:uid(99)});assert.deepEqual(r.snapshot().members,[]);
 code('ASYNC_FIXTURE_TRANSACTION',()=>r.transact(async db=>{db.members.push({id:uid(99)})}));assert.deepEqual(r.snapshot().members,[]);
});
test('SQL reference enforces constraints on an isolated in-memory database, never production',async()=>{
 const sql=await readFile(new URL('../docs/club-gajos/qa-schema.sql',import.meta.url),'utf8');const db=new DatabaseSync(':memory:');
 try{
  db.exec(sql);
  const mem=db.prepare('INSERT INTO club_member(id,provider,subject_digest,created_at) VALUES (?,?,?,?)');
  mem.run(uid(1),'fixture','a'.repeat(64),100);mem.run(uid(2),'fixture','b'.repeat(64),100);
  assert.equal(db.prepare('SELECT marketing FROM club_member WHERE id=?').get(uid(1)).marketing,0);
  assert.throws(()=>mem.run(uid(3),'fixture','a'.repeat(64),101));
  const event=db.prepare('INSERT INTO club_event_receipt(event_id,member_id,kind,target,status,at) VALUES (?,?,?,?,?,?)');
  event.run(uid(11),uid(1),'read','ep-001-fixture','credited',100);
  event.run(uid(12),uid(1),'read','ep-001-fixture','credited',100);
  event.run(uid(13),uid(1),'read','ep-002-fixture','rate-limited',100);
  const reward=db.prepare('INSERT INTO club_reward(id,member_id,kind,target,event_id,points,at) VALUES (?,?,?,?,?,?,?)');
  reward.run(uid(20),uid(1),'read','ep-001-fixture',uid(11),5,100);
  assert.throws(()=>reward.run(uid(21),uid(1),'read','ep-001-fixture',uid(12),5,100));
  assert.throws(()=>reward.run(uid(22),uid(2),'read','ep-001-fixture',uid(12),5,100));
  assert.throws(()=>reward.run(uid(23),uid(1),'read','ep-002-fixture',uid(13),5,100));
  assert.throws(()=>reward.run(uid(24),uid(1),'read','ep-003-fixture',uid(11),100,100));
  assert.equal(db.prepare('SELECT SUM(points) n FROM club_reward').get().n,5);
 }finally{db.close()}
});
