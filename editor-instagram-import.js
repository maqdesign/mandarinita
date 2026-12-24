(() => {
  'use strict';
  const API = '/api/editor/instagram-import';
  const POST_ID = /^\d{1,32}$/;
  const MAX_IMAGES = 20;
  const PROJECT_DATA_LIMIT = 2_400_000; // Base64 chars across all editable images; leave quota for app/project metadata.
  const ORIGIN = 'https://mandarinita.art';
  const allowedMime = new Set(['image/jpeg','image/png','image/webp']);
  const dateLabel = value => value ? new Date(value).toLocaleDateString('es-DO',{year:'numeric',month:'short',day:'numeric'}) : '';

  async function request(suffix, options) {
    const response = await fetch(API+suffix,{
      credentials:'same-origin', cache:'no-store', mode:'same-origin', redirect:'error', ...options
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      const error = new Error(data?.error || 'No se pudo conectar con Instagram.');
      error.code = data?.code || 'instagram_import_failed';
      throw error;
    }
    return data;
  }

  function imageOf(record) {
    if (!allowedMime.has(record?.mime) || typeof record.body !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(record.body)) {
      throw new Error('Instagram no devolvió una imagen compatible.');
    }
    return new Promise((resolve,reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Una imagen de Instagram no se pudo abrir.'));
      image.src = 'data:'+record.mime+';base64,'+record.body;
    });
  }

  function fitImage(image, budget) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', {alpha:false});
    const originalWidth = image.naturalWidth, originalHeight = image.naturalHeight;
    if (!originalWidth || !originalHeight || originalWidth*originalHeight > 24_000_000) throw new Error('Una imagen de Instagram excede el límite.');
    const largest = Math.max(originalWidth,originalHeight);
    for (const [edge,quality] of [[1350,.88],[1080,.79],[900,.73],[720,.68],[560,.62],[440,.59]]) {
      const scale = Math.min(1,edge/largest);
      canvas.width = Math.max(1,Math.round(originalWidth*scale));
      canvas.height = Math.max(1,Math.round(originalHeight*scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const src = canvas.toDataURL('image/jpeg',quality);
      if (src.length <= budget) return src;
    }
    throw new Error('Las imágenes no caben en un borrador editable en este navegador.');
  }

  function postTitle(source) {
    const first = source.caption.split(/\r?\n/).map(line=>line.trim()).find(line=>line && !line.startsWith('#'));
    return first?.slice(0,90).trim() || ('Instagram · ' + (dateLabel(source.publishedAt) || source.id));
  }

  window.MandarinitaInstagramImport = {
    thumbnail(entry) {
      if (location.origin !== ORIGIN || typeof entry?.id !== 'string' || !POST_ID.test(entry.id)
          || typeof entry?.ticket !== 'string' || !/^\d{13}\.[a-f0-9]{64}$/.test(entry.ticket)) return '';
      return API+'?'+new URLSearchParams({thumbnail:entry.id,ticket:entry.ticket});
    },

    async list(cursor='') {
      if (location.origin !== ORIGIN) throw new Error('La recuperación solo está disponible en el taller de producción.');
      return request(cursor ? '?cursor='+encodeURIComponent(cursor) : '');
    },

    async prepare(entry) {
      if (location.origin !== ORIGIN) throw new Error('La recuperación solo está disponible en el taller de producción.');
      if (typeof entry?.id !== 'string' || !POST_ID.test(entry.id) || typeof entry.ticket !== 'string') {
        throw new Error('Selecciona una publicación de la lista.');
      }
      const {post,images} = await request('',{
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:entry.id,ticket:entry.ticket})
      });
      if (post?.id !== entry.id || !Array.isArray(images) || images.length < 1 || images.length > MAX_IMAGES) {
        throw new Error('Instagram no devolvió las viñetas de la publicación seleccionada.');
      }
      const panels = [];
      const width = 600, height = 750;
      let remaining = PROJECT_DATA_LIMIT;
      for (const [index,record] of images.entries()) {
        const image = await imageOf(record);
        const src = fitImage(image,Math.floor(remaining/(images.length-index)));
        remaining -= src.length;
        const ratio = Math.min(width/image.naturalWidth,height/image.naturalHeight);
        const w = image.naturalWidth*ratio, h = image.naturalHeight*ratio;
        panels.push({id:crypto.randomUUID(),backgroundColor:'#FFFFFF',items:[{
          id:crypto.randomUUID(),type:'image',name:'Foto de Instagram '+(index+1),category:'instagram',
          src,x:(width-w)/2,y:(height-h)/2,w,h,rotation:0,locked:false
        }]});
      }
      const media = {
        mediaId:post.id,permalink:post.permalink,caption:post.caption,publishedAt:post.publishedAt,
        type:post.type,account:'mandarinita.art'
      };
      const now = Date.now();
      return {
        schemaVersion:1,
        projectId:'ig-'+post.id,
        title:postTitle(post),
        contentType:'episode',
        status:'review',
        format:'portrait',
        exportStyle:'bleed',
        pageHeight:height,
        active:0, selected:null, zoom:1, grid:true,
        customComponents:[],
        editorialMetadata:{externalLinks:[{label:'Instagram',url:post.permalink}]},
        instagramSource:media,
        panels,createdAt:now,updatedAt:now
      };
    }
  };
})();
