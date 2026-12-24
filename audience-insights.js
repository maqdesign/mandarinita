// Optional first-party audience measurement. No unique IDs, personal data,
// free-text, full referrers, or fingerprints leave this browser.
(function(){
 'use strict';
 const channels=['instagram','facebook','whatsapp','search','shared','direct','other'];
 const stages=['arrival','open','eligible','finish','next','returned'];
 const PREF='mandarinita:audience-opt-in-v1',LAST='mandarinita:audience-last-day-v1',TAB='mandarinita:audience-tab-v1';
 const day=()=>new Date(Date.now()-4*3600000).toISOString().slice(0,10);
 function channel(url,referrer){
  const utm=(url.searchParams.get('utm_source')||'').toLowerCase();
  if(['instagram','ig'].includes(utm))return 'instagram';
  if(['facebook','fb'].includes(utm))return 'facebook';
  if(['whatsapp','wa'].includes(utm))return 'whatsapp';
  if(['google','bing','duckduckgo','search'].includes(utm))return 'search';
  if(['share','shared','compartido'].includes(utm))return 'shared';
  if(/^\/share\//.test(url.pathname))return 'shared';
  if(!referrer)return 'direct';
  try{const host=new URL(referrer).hostname.toLowerCase();const inDomain=d=>host===d||host.endsWith('.'+d);
   if(inDomain('instagram.com'))return 'instagram';
   if(inDomain('facebook.com')||inDomain('fb.com'))return 'facebook';
   if(inDomain('whatsapp.com')||inDomain('whatsapp.net'))return 'whatsapp';
   if(inDomain('google.com')||inDomain('google.com.do')||inDomain('bing.com')||inDomain('duckduckgo.com'))return 'search';
   if(inDomain('mandarinita.art'))return 'direct';
  }catch{}
  return 'other';
 }
 function create({url,referrer,local,session,send,now=day,allowed=()=>true}){
  const read=(s,k)=>{try{return s.getItem(k)}catch{return null}},write=(s,k,v)=>{try{s.setItem(k,v);return true}catch{return false}},remove=(s,k)=>{try{s.removeItem(k)}catch{}};
  let state=null,active=false;
  const opt=()=>read(local,PREF)==='yes';
  function start(){
   if(!allowed()||!opt())return false;
   const date=now();if(state?.day!==date)state=null;
   if(!state){try{const old=JSON.parse(read(session,TAB)||'null');if(old?.day===date&&channels.includes(old.channel)&&Array.isArray(old.stages))state={day:date,channel:old.channel,stages:old.stages.filter(s=>stages.includes(s)),trials:Array.isArray(old.trials)?old.trials.filter(v=>typeof v==='string').slice(0,50):[]};}catch{}}
   if(!state)state={day:date,channel:channel(url,referrer),stages:[],trials:[]};
   active=true;return true;
  }
  function persist(){write(session,TAB,JSON.stringify(state))}
  function stage(name){
   if(!stages.includes(name)||!active||!start())return;
   if(name!=='arrival'&&!state.stages.includes('arrival'))return;
   if(name==='eligible'&&!state.stages.includes('open')||name==='finish'&&!state.stages.includes('eligible')||name==='next'&&!state.stages.includes('open'))return;
   if(state.stages.includes(name))return;
   state.stages.push(name);persist();send('/api/reader-journey',{channel:state.channel,stage:name});
  }
  function activate(){
   if(!start())return false;
   const previous=read(local,LAST),date=now();
   stage('arrival');
   if(/^\d{4}-\d{2}-\d{2}$/.test(previous||'')&&previous<date)stage('returned');
   write(local,LAST,date);
   return true;
  }
  function preference(on){
   if(on){write(local,PREF,'yes');return activate()}
   remove(local,PREF);remove(local,LAST);remove(session,TAB);state=null;active=false;return false;
  }
  function artTrial(product,artId){
   if(!active||!start()||!['mug','hoodie','tote'].includes(product)||!/^[a-zA-Z0-9_-]{1,150}$/.test(artId||''))return;
   const key=product+':'+artId;if(state.trials.includes(key)||state.trials.length>=50)return;
   state.trials.push(key);persist();send('/api/merch-interest',{product,artId});
  }
  return {stage,activate,preference,opt,artTrial};
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={channel,create};return;}
 if(typeof window==='undefined')return;
 const url=new URL(location.href);
 if(url.origin!=='https://mandarinita.art')return;
 const allowed=()=>url.origin==='https://mandarinita.art'&&!navigator.webdriver&&navigator.doNotTrack!=='1'&&navigator.globalPrivacyControl!==true&&document.visibilityState==='visible'&&!url.searchParams.has('admin-banner-preview')&&!url.searchParams.has('analytics-qa');
 let local,session;try{local=window.localStorage;session=window.sessionStorage}catch{return;}
 // Do not ask for consent, write storage or send events when the feature is disabled.
 fetch('/api/reader-journey',{credentials:'omit',cache:'no-store'}).then(r=>r.ok?r.json():null).then(config=>{
 if(config?.active!==true)return;
 const tracker=create({url,referrer:document.referrer,local,session,allowed,send:(path,value)=>{fetch(path,{method:'POST',credentials:'omit',cache:'no-store',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify(value)}).catch(()=>{})}});
 // A human action, not a server hit, activates an opted-in tab.
 for(const name of ['pointerdown','keydown','click'])document.addEventListener(name,e=>{if(e.isTrusted)tracker.activate()},{capture:true,passive:true});
 window.MandarinitaAudience=tracker;
 function mount(){
  const footer=document.querySelector('.site-footer,.merch-footer');if(!footer||footer.querySelector('[data-audience-pref]'))return;
  const wrapper=document.createElement('details');wrapper.dataset.audiencePref='true';wrapper.style.cssText='max-width:33rem;margin:.7rem auto;text-align:left;font-size:.85rem';
  const summary=document.createElement('summary');summary.textContent='Medición anónima / Anonymous analytics';wrapper.append(summary);
  const line=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=tracker.opt();line.append(check,document.createTextNode(' Ayudar a mejorar Mandarinita / Help improve Mandarinita'));
  const note=document.createElement('p');note.textContent='Opcional. Cuenta interacciones, origen general y regreso por fecha, sin identificarte. Puedes desactivarlo aquí. / Optional: counts interactions, general source and return dates without identifying you. You can turn it off here.';
  check.addEventListener('change',()=>{tracker.preference(check.checked);check.checked=tracker.opt()});wrapper.append(line,note);footer.append(wrapper);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
 }).catch(()=>{});
})();
