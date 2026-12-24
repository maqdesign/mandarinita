// Internal Club Gajos domain candidate; intentionally has NO HTTP route or auth adapter.
// Actor and evidence objects MUST come from future verified server-side adapters, never request JSON.
// The fixture transaction below is not a production D1 adapter. Do not wire public endpoints until QA.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUBJECT=/^[0-9a-f]{64}$/i; // HMAC-derived at the future provider adapter; no email/subject stored here
const EPISODE=/^ep-[a-z0-9][a-z0-9-]{2,95}$/;
const PROVIDER=/^[a-z][a-z0-9-]{1,31}$/;
const VERSION=/^[a-z0-9][a-z0-9.-]{0,31}$/i;
const DAY=86400000, MAX_PROOF_AGE=10*60000;
export const rules=Object.freeze({readPoints:5,commentPoints:3,maxReads24h:12,maxReadProofs24h:60,maxComments24h:3,maxCommentCredits24h:3,maxCommentLength:600});
export class ClubError extends Error {constructor(code){super(code);this.code=code;}}
const refuse=code=>{throw new ClubError(code)};
const assert=(condition,code)=>{if(!condition)refuse(code)};
const clone=value=>structuredClone(value);
const emptyState=()=>({members:[],consents:[],comments:[],rewards:[],events:[]});
const result=(status, points=0)=>({status,points});
function validActor(actor) {
  assert(actor?.namespace==='club-reader' && actor.verified===true&&UUID.test(actor.memberId||''),'UNVERIFIED_READER');
}
function activeReader(db,actor) {
  validActor(actor);
  const member=db.members.find(x=>x.id===actor.memberId);
  assert(member?.status==='active','MEMBER_UNAVAILABLE');
  return member;
}
function validModerator(actor) {
  assert(actor?.namespace==='club-moderator'&&actor.verified===true&&UUID.test(actor.moderatorId||''),'MODERATOR_REQUIRED');
}
function requireEpisode(id) {assert(EPISODE.test(id||''),'INVALID_EPISODE');}
function newId(idFactory){const id=idFactory();assert(UUID.test(id),'INVALID_ID_SOURCE');return id;}
function reward(db,member,kind,target,eventId,amount,now,limit,idFactory) {
  const replay=db.events.find(x=>x.eventId===eventId);
  if(replay) {
    assert(replay.memberId===member.id&&replay.kind===kind&&replay.target===target,'EVENT_REPLAY');
    return result('duplicate');
  }
  // Bound receipt volume, not just awarded credits. Proofs must be short-lived.
  if(kind==='read'&&db.events.filter(x=>x.memberId===member.id&&x.kind===kind&&x.at>now-DAY).length>=rules.maxReadProofs24h)return result('attempt-limited');
  // A consumed proof receipt is retained even for a duplicate target or a rate rejection.
  const finish=(status,points=0)=>{db.events.push({eventId,memberId:member.id,kind,target,status,at:now});return result(status,points)};
  if(db.rewards.some(x=>x.memberId===member.id&&x.kind===kind&&x.target===target))return finish('duplicate');
  const count=db.rewards.filter(x=>x.memberId===member.id&&x.kind===kind&&x.at>now-DAY).length;
  if(count>=limit)return finish('rate-limited');
  db.rewards.push({id:newId(idFactory),memberId:member.id,kind,target,eventId,points:amount,at:now});
  return finish('credited',amount);
}
export function createClubDomain({repository,isPublishedEpisode,clock=()=>Date.now(),idFactory=()=>crypto.randomUUID(),policyVersion='club-gajos-v1'}) {
  assert(repository&&typeof repository.transact==='function','TRANSACTION_REPOSITORY_REQUIRED');
  assert(VERSION.test(policyVersion),'INVALID_POLICY');
  assert(typeof isPublishedEpisode==='function','PUBLISHED_CATALOG_REQUIRED');
  const published=id=>{requireEpisode(id);assert(isPublishedEpisode(id)===true,'EPISODE_UNAVAILABLE')};
  const tx=fn=>repository.transact(db=>{const now=clock();assert(Number.isSafeInteger(now)&&now>=0,'INVALID_CLOCK');return fn(db,now)});
  return Object.freeze({
    // Accept only a server-verified identity envelope. The memberId is internally minted.
    establish(identity){return tx((db,now)=>{
      assert(identity?.namespace==='club-reader'&&identity.verified===true,'UNVERIFIED_READER');
      assert(PROVIDER.test(identity.provider||'')&&SUBJECT.test(identity.subjectDigest||''),'INVALID_IDENTITY');
      const subjectDigest=identity.subjectDigest.toLowerCase();
      const found=db.members.find(x=>x.provider===identity.provider&&x.subjectDigest===subjectDigest);
      if(found){assert(found.status==='active','MEMBER_UNAVAILABLE');return {memberId:found.id,created:false}}
      const member={id:newId(idFactory),provider:identity.provider,subjectDigest,status:'active',createdAt:now,marketing:false};
      assert(!db.members.some(x=>x.id===member.id),'DUPLICATE_MEMBER_ID');
      db.members.push(member);
      return {memberId:member.id,created:true};
    })},
    profile(actor){return tx(db=>{const member=activeReader(db,actor);return {memberId:member.id,marketing:member.marketing,
      balance:db.rewards.filter(x=>x.memberId===member.id).reduce((sum,x)=>sum+x.points,0)}})},
    consent(actor,choice){return tx((db,now)=>{
      const member=activeReader(db,actor);
      assert(typeof choice==='boolean','EXPLICIT_CHOICE_REQUIRED');
      const last=db.consents.filter(x=>x.memberId===member.id).at(-1);
      if(member.marketing===choice&&last?.version===policyVersion)return {marketing:choice,changed:false};
      member.marketing=choice;
      db.consents.push({id:newId(idFactory),memberId:member.id,scope:'promotions',choice,version:policyVersion,at:now});
      return {marketing:choice,changed:true};
    })},
    creditRead(actor,proof){return tx((db,now)=>{
      const member=activeReader(db,actor);
      assert(proof?.namespace==='club-reading-evidence'&&proof.verified===true&&proof.memberId===member.id,'UNVERIFIED_READING');
      assert(UUID.test(proof.eventId||'')&&Number.isSafeInteger(proof.completedAt)&&proof.completedAt<=now&&proof.completedAt>=now-MAX_PROOF_AGE,'INVALID_OR_STALE_EVIDENCE');
      published(proof.episodeId);
      // Verified adapter, not the client, must establish a real eligible published episode and completed reading.
      return reward(db,member,'read',proof.episodeId,proof.eventId,rules.readPoints,now,rules.maxReads24h,idFactory);
    })},
    submitComment(actor,input){return tx((db,now)=>{
      const member=activeReader(db,actor);
      published(input?.episodeId);
      assert(UUID.test(input?.requestId||''),'INVALID_REQUEST_ID');
      assert(typeof input?.body==='string'&&input.body.trim().length>0&&input.body.trim().length<=rules.maxCommentLength,'INVALID_COMMENT');
      const existing=db.comments.find(x=>x.memberId===member.id&&x.requestId===input.requestId);
      if(existing){assert(existing.episodeId===input.episodeId&&existing.body===input.body.trim(),'REQUEST_REPLAY');return {commentId:existing.id,status:existing.status}}
      assert(db.comments.filter(x=>x.memberId===member.id&&x.createdAt>now-DAY).length<rules.maxComments24h,'COMMENT_RATE_LIMIT');
      const row={id:newId(idFactory),memberId:member.id,requestId:input.requestId,episodeId:input.episodeId,body:input.body.trim(),status:'pending',createdAt:now};
      db.comments.push(row);return {commentId:row.id,status:row.status};
    })},
    moderate(actor,input){return tx((db,now)=>{
      validModerator(actor);
      assert(UUID.test(input?.commentId||'')&&['approve','reject'].includes(input?.decision),'INVALID_DECISION');
      const row=db.comments.find(x=>x.id===input.commentId);assert(row,'COMMENT_NOT_FOUND');
      if(row.status!=='pending')return {status:row.status,credit:result('duplicate')};
      published(row.episodeId);
      const member=db.members.find(x=>x.id===row.memberId);
      assert(member?.status==='active','MEMBER_UNAVAILABLE');
      row.status=input.decision==='approve'?'approved':'rejected';
      row.moderatorId=actor.moderatorId;row.moderatedAt=now;
      // One approval credit per episode, not per comment; rate-limited approvals still publish.
      const credit=row.status==='approved'?reward(db,member,'comment',row.episodeId,row.id,rules.commentPoints,now,rules.maxCommentCredits24h,idFactory):result('rejected');
      return {status:row.status,credit};
    })},
    publishedComments(episodeId){return tx(db=>{
      published(episodeId);
      return db.comments.filter(x=>x.episodeId===episodeId&&x.status==='approved'&&db.members.some(m=>m.id===x.memberId&&m.status==='active')).map(x=>({id:x.id,body:x.body,createdAt:x.createdAt}));
    })},
    suspend(actor,memberId){return tx(db=>{
      validModerator(actor);assert(UUID.test(memberId||''),'INVALID_MEMBER');
      const member=db.members.find(x=>x.id===memberId);assert(member,'MEMBER_UNAVAILABLE');
      member.status='suspended';return {status:'suspended'};
    })}
  });
}
// Only synthetic isolated tests. Real storage needs durable atomic compare-and-write or a transaction
// with unique constraints and caps under concurrent requests; no production binding or route exists.
export function createFixtureRepository(seed=emptyState()){
  let state=clone(seed);let busy=false;
  return Object.freeze({
    transact(work){
      assert(!busy,'NESTED_TRANSACTION');busy=true;
      try{
        const draft=clone(state);const value=work(draft);
        assert(!value?.then,'ASYNC_FIXTURE_TRANSACTION');
        state=draft;return clone(value);
      }finally{busy=false}
    },
    snapshot(){return clone(state)}
  });
}
