// Responsive first-panel previews are optional derivatives. The signed PNG stays canonical.
export const PREVIEW_WIDTHS = [480, 720, 1080];
export const PREVIEW_TYPES = {webp:'image/webp', avif:'image/avif'};
const MAX_PREVIEW_BYTES = 1024 * 1024;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const EPISODE_ID = /^ep-[a-zA-Z0-9_-]{1,96}$/;
const signature = [137,80,78,71,13,10,26,10];
const saneDimension = n => Number.isInteger(n) && n > 0 && n <= 16384;
export const saneDimensions = v => v && saneDimension(v.width) && saneDimension(v.height);
const ascii = (b,start,length) => String.fromCharCode(...b.subarray(start,start+length));
const be32 = (b,o) => new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(o);
const le32 = (b,o) => new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(o,true);

export function pngDimensions(bytes) {
  if (bytes.length < 24 || !signature.every((v,i)=>bytes[i]===v) || be32(bytes,8)!==13 || ascii(bytes,12,4)!=='IHDR') return null;
  const dims={width:be32(bytes,16),height:be32(bytes,20)};
  return saneDimensions(dims) ? dims : null;
}
function webpDimensions(bytes) {
  if(bytes.length<30 || ascii(bytes,0,4)!=='RIFF' || ascii(bytes,8,4)!=='WEBP')return [];
  for(let o=12;o+8<=bytes.length;){
    const tag=ascii(bytes,o,4),length=le32(bytes,o+4),j=o+8;
    if(tag==='VP8X'&&length>=10&&j+10<=bytes.length)return [{width:1+bytes[j+4]+(bytes[j+5]<<8)+(bytes[j+6]<<16),height:1+bytes[j+7]+(bytes[j+8]<<8)+(bytes[j+9]<<16)}];
    if(tag==='VP8L'&&length>=5&&j+5<=bytes.length&&bytes[j]===0x2f){const v=le32(bytes,j+1);return [{width:(v&0x3fff)+1,height:((v>>>14)&0x3fff)+1}];}
    if(tag==='VP8 '&&length>=10&&j+10<=bytes.length&&bytes[j+3]===0x9d&&bytes[j+4]===1&&bytes[j+5]===0x2a)return [{width:(bytes[j+6]|bytes[j+7]<<8)&0x3fff,height:(bytes[j+8]|bytes[j+9]<<8)&0x3fff}];
    if(length>bytes.length-j)return [];
    o=j+length+(length%2);
  }
  return [];
}
function avifDimensions(bytes) {
  if(bytes.length<24 || ascii(bytes,4,4)!=='ftyp')return [];
  const size=be32(bytes,0);
  if(size<16||size>bytes.length)return [];
  const brands=[ascii(bytes,8,4)];
  for(let i=16;i+4<=size;i+=4)brands.push(ascii(bytes,i,4));
  if(!brands.includes('avif'))return [];
  const found=[];
  function walk(start,end,depth=0) {
    if(depth>5)return;
    for(let offset=start;offset+8<=end;) {
      const length=be32(bytes,offset),type=ascii(bytes,offset+4,4);
      // Reject an unbounded/extended box in this optional preview header parser.
      if(length<8||offset+length>end)return;
      const finish=offset+length;
      if(type==='ispe'&&length>=20){const value={width:be32(bytes,offset+12),height:be32(bytes,offset+16)};if(saneDimensions(value))found.push(value);}
      if(type==='meta'&&length>=12)walk(offset+12,finish,depth+1);
      if(type==='iprp'||type==='ipco')walk(offset+8,finish,depth+1);
      offset=finish;
    }
  }
  walk(size,bytes.length);
  return found;
}
export function matchesPreview(bytes,format,width,height) {
  const dims = format==='webp'?webpDimensions(bytes):format==='avif'?avifDimensions(bytes):[];
  return dims.some(v=>v.width===width&&v.height===height);
}
export function normalizePanelDimensions(panel) {
  if(!saneDimensions(panel))return null;
  const {width,height}=panel;
  return {width,height};
}
export function getPreviewSpecs(panel) {
  const dims=normalizePanelDimensions(panel);
  if(!dims||!Array.isArray(panel.previews))return [];
  const seen=new Set();
  return panel.previews.filter(item=>{
    const key=item?.format+':'+item?.width;
    if(seen.has(key)||!Object.hasOwn(PREVIEW_TYPES,item?.format)||!PREVIEW_WIDTHS.includes(item.width)||item.width>dims.width
      ||item.height!==Math.round(dims.height*item.width/dims.width)||!saneDimension(item.height)||!Number.isInteger(item.bytes)||item.bytes<=0||item.bytes>MAX_PREVIEW_BYTES)return false;
    seen.add(key);return true;
  }).map(({format,width,height,bytes})=>({format,width,height,bytes}));
}
// One audited legacy publication. R2 stores derivatives under its immutable revision;
// the original manifest/PNG are deliberately never rewritten. New publications
// carry their native preview metadata, and any new revision ignores this entry.
const LEGACY_HERO_PREVIEWS = Object.freeze({
  id:'ep-b55551b8-ced1-4e8c-a6e7-a26e5755a2a2',
  revision:'1af295f2-45cd-4ec8-a2f3-b9342c1d5115',
  width:1080,height:1350,
  previews:[{"format":"webp","width":480,"height":600,"bytes":44468},{"format":"avif","width":480,"height":600,"bytes":45408},{"format":"webp","width":720,"height":900,"bytes":74874},{"format":"avif","width":720,"height":900,"bytes":78082},{"format":"webp","width":1080,"height":1350,"bytes":125344},{"format":"avif","width":1080,"height":1350,"bytes":133215}]
});
export function panelForPublicPreview(id,revision,panel) {
  const legacy=LEGACY_HERO_PREVIEWS;
  if(id!==legacy.id||revision!==legacy.revision||panel?.order!==1||panel.width!=null||panel.height!=null||panel.previews!=null)return panel;
  return {...panel,width:legacy.width,height:legacy.height,previews:legacy.previews};
}
export function panelPreviewUrls(id,revision,panel) {
  panel=panelForPublicPreview(id,revision,panel);
  if(!EPISODE_ID.test(id)||!UUID.test(revision)||!Number.isInteger(panel?.order)||panel.order<1||panel.order>20)return null;
  const dimensions=normalizePanelDimensions(panel);
  if(!dimensions)return null;
  const preview={webp:[],avif:[]};
  for(const spec of getPreviewSpecs(panel)){
    const {format,width,height}=spec;
    preview[format].push({url:`/api/published-episodes/${id}/${panel.order}-${width}.${format}?v=${revision}`,width,height});
  }
  for(const format of Object.keys(preview))preview[format].sort((a,b)=>a.width-b.width);
  return {dimensions,preview};
}
export function panelPreviewKey(prefix,id,revision,order,format,width) {
  return `${prefix}${id}/releases/${revision}/panels/${String(order).padStart(2,'0')}-${width}.${format}`;
}
export async function acceptedFirstPanelPreviews(form,first,remainingBytes) {
  const original=first?.file, dims=normalizePanelDimensions(first);
  if(!original||!dims||remainingBytes<=0)return [];
  const accepted=[];
  let remaining=remainingBytes;
  for(const width of PREVIEW_WIDTHS){
    if(width>dims.width)continue;
    const height=Math.round(dims.height*width/dims.width);
    for(const [format,mime] of Object.entries(PREVIEW_TYPES)){
      const file=form.get(`preview-1-${width}-${format}`);
      if(!(file instanceof File)||file.type!==mime||file.size<24||file.size>MAX_PREVIEW_BYTES||file.size>=original.size||file.size>remaining)continue;
      try {
        const bytes=new Uint8Array(await file.arrayBuffer());
        if(!matchesPreview(bytes,format,width,height))continue;
        accepted.push({format,width,height,bytes:file.size,file});
        remaining-=file.size;
      } catch { /* Optional derivatives never block publishing the original. */ }
    }
  }
  return accepted;
}
