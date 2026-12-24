// QA-only bridge. The editor's approved resources—not the JSON payload—authorize insertion.
const MASTER_IDS={'Mando Mandarinita':'mando-mandarinita','Mandy Mandarinita':'mandy-mandarinita','Greg el Zanahorio':'greg-el-zanahorio','Limón Agrio':'limon-agrio','Aguacatelo':'aguacatelo','Morita':'morita','Sra. Pera':'sra-pera','Champi Ñón':'champi-non','Los Cherrys':'los-cherrys','Don Guineo':'don-guineo','Don Pepino':'don-pepino','Don Manzanillo':'don-manzanillo','Sandy la Sandía':'sandy-la-sandia','Superfreso':'superfreso'};
const ARCHIVE_MASTER_IDS={mando:'mando-mandarinita',mandy:'mandy-mandarinita',greg:'greg-el-zanahorio',sandy:'sandy-la-sandia','champi-ñon':'champi-non'};
function sourcePath(value){if(typeof value!=='string'||!/^\/?assets\/(?:characters|taller-revision)\/[A-Za-z0-9_.-]+\.(?:png|webp)$/.test(value))return null;return value.replace(/^\//,'');}
const fold=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function identifier(value){return typeof value==='string'&&/^[a-z0-9][a-z0-9-]{0,127}$/.test(value);}
export function buildApprovedLibrary(catalog,people,archive){
  if(catalog?.schemaVersion!==1||!Array.isArray(catalog.characters)||!Array.isArray(catalog.episodes)||!Array.isArray(catalog.objects)||!Array.isArray(catalog.backgrounds))throw Error('Catálogo incompatible');
  const approved=new Map(),rows=[],refs=new Set(),paths=new Set();
  for(const resource of people){if(resource.approvedCutout!==true||resource.category!=='character'||!MASTER_IDS[resource.name])continue;for(const [variantIndex,variant] of (resource.variants??[]).entries()){const path=sourcePath(variant.src);if(path)approved.set(path,{resource,variantIndex,masterId:MASTER_IDS[resource.name],archive:false});}}
  for(const resource of archive){if(resource.approvedCutout!==true||resource.reviewOnly===true||resource.catalogStatus!=='original')continue;const path=sourcePath(resource.src);if(path)approved.set(path,{resource,variantIndex:0,masterId:resource.category==='character'?(ARCHIVE_MASTER_IDS[resource.characterId]??resource.characterId):null,archive:true});}
  function add(p,category,master=null){
    if(!identifier(p.id)||p.revision!==1||typeof p.label!=='string'||p.label.length>256)throw Error('Referencia incompatible');
    const path=sourcePath(p.src),candidate=approved.get(path);if(!path||!candidate||candidate.resource.category!==category||candidate.masterId!==(master?.id??null))throw Error('Recorte no aprobado en el editor');
    const origin=p.provenance;
    let provenance=null;
    if(origin){
      const e=catalog.episodes.find(e=>e.id===origin.episode&&e.number===origin.number&&(!master||e.characters?.includes(master.id)));
      if(!e||!identifier(e.id)||!Number.isInteger(origin.panel)||origin.panel<1||!Number.isInteger(origin.number))throw Error('Origen no verificable');
      provenance={episodeId:e.id,episodeNumber:origin.number,panelOrder:origin.panel};
    }
    if(!candidate.archive){
      const variant=candidate.resource.variants[candidate.variantIndex],labelled=variant.name?.match(/episodio\s+(\d+)\.(\d+)/i);
      if(labelled?(!origin||origin.number!==Number(labelled[1])||origin.panel!==Number(labelled[2])):Boolean(origin))throw Error('Origen base discrepante');
    }
    if(candidate.archive){const r=candidate.resource;if(r.id!==p.id||r.episodeNumber!==origin?.number||r.panelOrder!==origin?.panel||r.source!==origin?.source||!identifier(r.id)||String(r.partKey??'')!==String(p.partKey??''))throw Error('Origen del manifiesto discrepante');provenance.sourcePanel=r.source;}
    const ref=master?'character:'+master.id+'/pose:'+p.id+'@'+p.revision:category+':'+p.id+'@'+p.revision;
    if(refs.has(ref)||paths.has(path))throw Error('Recurso duplicado');refs.add(ref);paths.add(path);
    const metadata={schemaVersion:1,ref,masterId:master?.id??null,resourceId:p.id,revision:p.revision,sourcePath:path,provenance};
    rows.push({ref,category,kind:candidate.resource.partKey?'pieza':p.kind,label:p.label,masterName:master?.name??'',src:'/'+path,metadata,sourceLabel:provenance?'Episodio '+provenance.episodeNumber+' · viñeta '+provenance.panelOrder:null,
      terms:fold([master?.name,...(master?.aliases??[]),p.label,p.kind,...(p.aliases??[]),...(p.tags??[]),origin?'episodio '+origin.number+' '+origin.number+'.'+origin.panel:''].join(' ')),note:candidate.archive?candidate.resource.note??'':null,resource:candidate.resource,variantIndex:candidate.variantIndex});
  }
  for(const master of catalog.characters){if(!identifier(master.id)||!Array.isArray(master.poses))throw Error('Personaje incompatible');for(const p of master.poses)add(p,'character',master);}
  for(const p of catalog.objects)add(p,'object');
  for(const p of catalog.backgrounds)add(p,'background');
  return rows;
}
export function filterLibrary(rows,category,query=''){const words=fold(query).split(/\s+/).filter(Boolean);return rows.filter(r=>(category==='all'||(category==='parts'?r.kind==='pieza':r.category===category))&&words.every(w=>r.terms.includes(w)));}
export function targetMatches(anchor,project,panel){
 return Boolean(anchor?.projectId&&anchor?.panelId&&anchor.projectId===project?.projectId&&anchor.panelId===panel?.id&&project.panels?.[project.active]===panel&&project.status==='draft');
}
export function libraryReferenceForArtwork(item,src){
 const ref=item?.libraryRef;return ref&&sourcePath(src)===ref.sourcePath?ref:null;
}