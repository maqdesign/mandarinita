/* Smart alignment for objects on one viñeta. Distances are in screen CSS pixels. */
(() => {
  const axes = ['x','y'];
  function bounds(object) {
    const {x,y,w,h} = object;
    if (![x,y,w,h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
    const angle = (Number(object.rotation) || 0) * Math.PI / 180;
    if (!Number.isFinite(angle)) return null;
    const sin = Math.abs(Math.sin(angle)), cos = Math.abs(Math.cos(angle));
    const extent = [(w*cos+h*sin)/2,(w*sin+h*cos)/2];
    return [x+w/2,y+h/2].map((center,i)=>[center-extent[i],center,center+extent[i]]);
  }
  function targets(items, object, width, height, showMockup = true) {
    return items.filter(item=>item.id!==object.id && !item.hidden && item.visible!==false
      && (showMockup || !item.mockupOnly) && Number(item.opacity??100)!==0)
      .map(bounds).filter(box=>box && box[0][2]>0 && box[0][0]<width && box[1][2]>0 && box[1][0]<height);
  }
  // Center-to-center or edge-to-edge, with matching edges preferred on ties.
  const pairs = [[1,1],[0,0],[2,2],[0,2],[2,0]];
  function align(object, references, scale, locks = [], tolerance = 7, release = 10) {
    const box = bounds(object);
    if (!box || !(scale > 0) || !Number.isFinite(scale))
      return {x:object.x,y:object.y,locks:[],guides:[]};
    const result = {x:object.x,y:object.y,locks:[],guides:[]};
    axes.forEach((axis,i)=>{
      let match=locks[i];
      const rawDistance=lock=>lock.reference[i][lock.to]-box[i][lock.from];
      if (!match || !references.includes(match.reference) || Math.abs(rawDistance(match))*scale>release) {
        let best = tolerance/scale+1e-8;
        match=null;
        for(const [from,to] of pairs) for(const reference of references) {
          const distance=Math.abs(reference[i][to]-box[i][from]);
          if(distance >= best-1e-9)continue;
          best=distance;
          match={reference,from,to};
        }
      }
      if (!match) return;
      result[axis]+=rawDistance(match);
      result.locks[i]=match;
    });
    // Include the final movement on the perpendicular axis when drawing both lines.
    const snapped = bounds({...object,x:result.x,y:result.y});
    axes.forEach((axis,i)=>{
      const match = result.locks[i];
      if(!match) return;
      const other = 1-i, padding=13/scale;
      result.guides.push({axis,position:match.reference[i][match.to],
        start:Math.min(snapped[other][0],match.reference[other][0])-padding,
        end:Math.max(snapped[other][2],match.reference[other][2])+padding});
    });
    return result;
  }
  globalThis.MandarinitaAlignment = Object.freeze({ bounds, targets, align });
})();
