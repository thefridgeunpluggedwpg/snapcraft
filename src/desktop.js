'use strict';
/* ================= Desktop (fine pointer + min-width 900px) =================
   Phones always keep the original mobile path. This file no-ops when !isDesktop().
*/
const Desk=(()=>{
  let layers=[], active=0, hist=[], hi=-1, maskView=false, maskEdit=false;
  let fg='#000000', bg='#ffffff', space=false, altDown=false, inited=false, savedAt=0, gen=0;
  const id=()=>'L'+Math.random().toString(36).slice(2,9);
  const cur=()=>layers[active];
  const scale=()=> (Ed.srcFull&&Ed.srcPrev)? (Ed.srcFull.width/Math.max(1,Ed.srcPrev.width)) : 1;

  function sizeCanv(c,w,h){ if(!c) c=cnv(w,h); if(c.width===w&&c.height===h) return c; const n=cnv(w,h); n.getContext('2d').drawImage(c,0,0,w,h); return n; }
  function whiteMask(w,h){ const c=cnv(w,h); const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,w,h); return c; }
  function invertMask(c){ const o=cloneC(c); const x=o.getContext('2d'); x.globalCompositeOperation='difference'; x.fillStyle='#fff'; x.fillRect(0,0,o.width,o.height); return o; }
  function applyMask(content, mask, inv, on){
    if(!mask||!on) return content;
    const o=cloneC(content); const x=o.getContext('2d');
    let m=mask; if(m.width!==o.width||m.height!==o.height){ m=cnv(o.width,o.height); m.getContext('2d').drawImage(mask,0,0,o.width,o.height); }
    if(inv) m=invertMask(m);
    x.globalCompositeOperation='destination-in'; x.drawImage(m,0,0); return o;
  }
  function layerImage(L, full){
    let src;
    if(L.isBg){
      const base=full?runOps(Ed.srcFull,Ed.ops()):Ed.cur;
      const paint=full?L.paintFull:L.paintPrev;
      src=cloneC(base);
      if(paint) src.getContext('2d').drawImage(paint,0,0,src.width,src.height);
    } else {
      src=full?L.paintFull:L.paintPrev;
    }
    return applyMask(src, full?L.maskFull:L.maskPrev, L.maskInv, L.maskOn);
  }
  function composite(full){
    if(!Ed.cur&&!full) return cnv(1,1);
    const W=full?(Ed.outDims()[0]):Ed.cur.width, H=full?(Ed.outDims()[1]):Ed.cur.height;
    const out=cnv(W,H); const x=out.getContext('2d');
    for(const L of layers){
      if(!L.visible) continue;
      const img=layerImage(L,full);
      x.save(); x.globalAlpha=L.opacity; x.imageSmoothingQuality='high'; x.drawImage(img,0,0,W,H); x.restore();
    }
    return out;
  }
  function belowComposite(full){
    // all visible layers under the active one
    const W=full?(Ed.outDims()[0]):Ed.cur.width, H=full?(Ed.outDims()[1]):Ed.cur.height;
    const out=cnv(W,H); const x=out.getContext('2d');
    for(let i=0;i<active;i++){
      const L=layers[i]; if(!L.visible) continue;
      const img=layerImage(L,full);
      x.save(); x.globalAlpha=L.opacity; x.drawImage(img,0,0,W,H); x.restore();
    }
    return out;
  }
  function hasAlpha(c){
    try{ const x=c.getContext('2d',{willReadFrequently:true}); const d=x.getImageData(0,0,Math.min(c.width,200),Math.min(c.height,200)).data; for(let i=3;i<d.length;i+=4) if(d[i]<250) return true; }catch(e){}
    return layers.some(L=>!L.isBg|| (L.maskOn&&L.maskFull)||L.opacity<1);
  }

  function onOpen(full){
    if(!isDesktop()){ layers=[]; return; }
    const pw=Ed.srcPrev.width, ph=Ed.srcPrev.height, fw=full.width, fh=full.height;
    layers=[{ id:id(), name:'Background', visible:true, opacity:1, isBg:true,
      paintPrev:cnv(pw,ph), paintFull:cnv(fw,fh),
      maskPrev:null, maskFull:null, maskOn:true, maskInv:false }];
    active=0; maskView=false; maskEdit=false; gen++; savedAt=gen;
    hist=[captureDoc('open')]; hi=0;
    renderRail(); renderLayers(); updateStatus();
  }

  function syncLayerSizes(){
    if(!isDesktop()||!Ed.cur||!layers.length) return;
    const pw=Ed.cur.width, ph=Ed.cur.height, [fw,fh]=Ed.outDims();
    for(const L of layers){
      L.paintPrev=sizeCanv(L.paintPrev,pw,ph);
      L.paintFull=sizeCanv(L.paintFull,fw,fh);
      if(L.maskPrev) L.maskPrev=sizeCanv(L.maskPrev,pw,ph);
      if(L.maskFull) L.maskFull=sizeCanv(L.maskFull,fw,fh);
    }
  }

  function remapGeometry(geom){
    // A crop/rotate committed through Ed.commit must crop the desktop layer
    // canvases by the same rect, not stretch them (syncLayerSizes would
    // stretch any canvas left at the old size). Called from Ed.commit before
    // the refresh, so the canvases already match the new dims afterwards.
    if(!isDesktop()||!layers.length) return;
    for(const L of layers){
      for(const key of ['paintPrev','paintFull','maskPrev','maskFull']){
        if(!L[key]) continue;
        let c=L[key];
        for(const g of geom) c = g.t==='crop' ? opCrop(c,g) : opRotate(c,g);
        L[key]=c;
      }
    }
  }

  /* ---------- history ---------- */
  function snapshotLayer(L){
    return { id:L.id, name:L.name, visible:L.visible, opacity:L.opacity, isBg:L.isBg,
      paintPrev:L.paintPrev&&cloneC(L.paintPrev), paintFull:L.paintFull&&cloneC(L.paintFull),
      maskPrev:L.maskPrev&&cloneC(L.maskPrev), maskFull:L.maskFull&&cloneC(L.maskFull),
      maskOn:L.maskOn, maskInv:L.maskInv };
  }
  function restoreLayer(s){
    return { id:s.id, name:s.name, visible:s.visible, opacity:s.opacity, isBg:s.isBg,
      paintPrev:s.paintPrev&&cloneC(s.paintPrev), paintFull:s.paintFull&&cloneC(s.paintFull),
      maskPrev:s.maskPrev&&cloneC(s.maskPrev), maskFull:s.maskFull&&cloneC(s.maskFull),
      maskOn:s.maskOn, maskInv:s.maskInv };
  }
  function captureDoc(label){
    return {t:'doc', label, layers:layers.map(snapshotLayer), active, ops:Ed.ops().slice(), di:Ed.di, docs:Ed.docs.map(o=>o.slice())};
  }
  function pushDoc(label){
    try{
      hist=hist.slice(0,hi+1);
      hist.push(captureDoc(label));
      hi=hist.length-1;
      if(hist.length>24){ hist.shift(); hi--; }
      gen++;
    }catch(e){ console.warn('history snapshot failed', e); toast('Undo buffer is full — later steps may not undo'); }
    syncUndo();
  }
  function applyDoc(e){
    layers=e.layers.map(restoreLayer);
    active=Math.min(e.active, layers.length-1);
    Ed.docs=e.docs.map(o=>o.slice()); Ed.di=e.di; Ed.cache={ops:[],canvas:Ed.srcPrev}; Ed.refresh();
    renderLayers(); updateStatus(); Ed.draw();
  }
  function undo(){
    if(!isDesktop()){ if(Ed.di>0){ Ed.di--; Ed.refresh(); } return; }
    if(hi>0){ hi--; applyDoc(hist[hi]); gen++; }
    syncUndo();
  }
  function redo(){
    if(!isDesktop()){ if(Ed.di<Ed.docs.length-1){ Ed.di++; Ed.refresh(); } return; }
    if(hi<hist.length-1){ hi++; applyDoc(hist[hi]); gen++; }
    syncUndo();
  }
  function syncUndo(){
    const u=$('#edUndo'), r=$('#edRedo');
    if(!u) return;
    if(isDesktop()){ u.disabled=hi<0; r.disabled=hi>=hist.length-1; }
  }

  /* ---------- status / UI ---------- */
  function updateStatus(){
    if(!isDesktop()) return;
    const z=$('#stZoom'), px=$('#stPx'), pr=$('#stPrint'), tl=$('#stTool'), nt=$('#stNote');
    if(!z) return;
    const zoom=Ed.view?Ed.view.z:1;
    z.textContent = zoom===1 ? 'Fit' : Math.round(zoom*100)+'%';
    const dz=$('#dzPct'); if(dz) dz.textContent = zoom===1 ? 'Fit' : Math.round(zoom*100)+'%';
    const dr=$('#stDirty');
    if(dr){ const dirty=Ed.dirty&&Ed.dirty(); dr.textContent=dirty?'● Unsaved changes':'Saved'; dr.classList.toggle('dirty',!!dirty); dr.classList.toggle('saved',!dirty); }
    if(Ed.srcFull){
      const [ow,oh]=Ed.outDims();
      const origW=Ed.srcFull.origW||Ed.srcFull.width, origH=Ed.srcFull.origH||Ed.srcFull.height;
      px.textContent=`${ow} × ${oh} px`;
      pr.textContent=printSizeIn(ow,oh).label;
      if(origW!==Ed.srcFull.width||origH!==Ed.srcFull.height) nt.textContent=`Original ${origW}×${origH} → working ${Ed.srcFull.width}×${Ed.srcFull.height} (browser limit)`;
      else if(origW!==ow||origH!==oh) nt.textContent=`Original ${origW}×${origH} px`;
      else nt.textContent='';
      const title=$('#editor .title'); if(title) title.textContent=`${ow}×${oh} px`;
      const doc=$('#lyDocBody');
      if(doc){
        const rows=[
          ['Working', `${ow} × ${oh} px`],
          ['Original', `${origW} × ${origH} px`],
          ['Print', printSizeIn(ow,oh).label],
          ['Layers', String(layers.length)],
          ['Zoom', zoom===1 ? 'Fit' : Math.round(zoom*100)+'%'],
        ];
        doc.innerHTML='';
        for(const [k,v] of rows) doc.append(h('div',{},h('span',{class:'k'},k),h('span',{class:'v'},v)));
      }
    }
    tl.textContent = (Ed.tool&&Ed.tool.name) || (maskEdit?'Paint Mask':'Move');
    syncUndo();
  }

  function renderRail(){
    const rail=$('#deskRail'); if(!rail||!isDesktop()) return;
    rail.innerHTML='';
    const all=[...TOOLS.filter(t=>!t.mobileOnly), DeskCloneTool, HealTool, EraserTool, MaskBrushTool];
    for(const T of all){
      const b=h('button',{class:'tool',type:'button','data-tool':T.id, 'aria-pressed':'false'});
      b.append(h('span',{class:'t-icon',html:icon(T.icon)}), h('span',{class:'t-lab'}, T.name));
      b.onclick=()=>{ startDeskTool(T); markRail(T.id); };
      rail.append(b);
    }
  }
  function markRail(id){
    const rail=$('#deskRail'); if(!rail) return;
    rail.querySelectorAll('.tool').forEach(b=>{
      const on=b.dataset.tool===id;
      b.classList.toggle('sel',on); b.setAttribute('aria-pressed', on?'true':'false');
    });
  }

  async function startDeskTool(T){
    if(T.id==='maskbrush' && (!cur()||!cur().maskPrev)){ toast('Add a layer mask first'); return; }
    if(!Ed.cur) return;
    if(Ed.tool) endDeskTool(true); // switching tools discards the old tool first (exit + _revert): its overlay (crop frame, Konva stage) must not survive into the new tool's bar
    maskEdit = T.id==='maskbrush';
    const t=Object.assign(Object.create(T),{}); Ed.tool=t; Ed.display=null;
    $('#edTop').classList.remove('hidden'); $('#toolTop').classList.add('hidden');
    const host=$('#deskOpts'); host.hidden=false; host.innerHTML='';
    host.append(h('div',{class:'desk-opt-title'}, T.name));
    const p=h('div',{class:'desk-opt-body'}); host.append(p);
    const acts=h('div',{class:'desk-opt-acts'});
    if(T.undo){ const u=h('button',{class:'ib',type:'button',title:'Undo step','aria-label':'Undo step',html:icon('undo')}); u.onclick=()=>Ed.tool&&Ed.tool.undo&&(Ed.tool.undo(),Ed.updToolUndo()); 
      const r=h('button',{class:'ib',type:'button',title:'Redo step','aria-label':'Redo step',html:icon('redo')}); r.onclick=()=>Ed.tool&&Ed.tool.redo&&(Ed.tool.redo(),Ed.updToolUndo()); acts.append(u,r); }
    const cancel=h('button',{class:'pill ghost',type:'button'},'Cancel'); cancel.onclick=()=>endDeskTool();
    const apply=h('button',{class:'pill',type:'button'},'Apply'); apply.onclick=()=>applyDeskTool();
    acts.append(cancel,apply); host.append(acts);
    try{ await (t.enter&&t.enter(p)); }catch(e){ console.warn(e); toast('Tool error: '+e.message); endDeskTool(); return; }
    fillIcons(host); Ed.updToolUndo(); updateStatus(); Ed.draw();
    t._applied=false;
  }
  function endDeskTool(silent){
    const t=Ed.tool;
    if(t&&!t._applied&&t._revert) t._revert();
    Ed.tool=null; t&&t.exit&&t.exit(); Ed.display=null; Ed.hint('');
    const host=$('#deskOpts'); if(host){ host.hidden=true; host.innerHTML=''; }
    maskEdit=false; markRail(''); Ed.ptrs.clear(); updateStatus(); if(!silent) Ed.draw();
  }
  async function applyDeskTool(){
    const t=Ed.tool; if(!t) return;
    let op=null;
    await withBusy('Applying…', async()=>{ op=await t.apply(); });
    if(op===false) return;
    t._applied=true;
    endDeskTool();
    if(op){
      if(typeof op==='object' && op.desk==='pixels'){ /* already painted; history pushed by the tool */ renderLayers(); }
      else if(typeof op==='object' && op.desk==='layer'){ /* layer created */ }
      else { pushDoc('tool'); Ed.commit(op); syncLayerSizes(); }
    }
    updateStatus();
  }

  function renderLayers(){
    const list=$('#layerList'); if(!list||!isDesktop()) return;
    list.innerHTML='';
    const cnt=$('#lyCount'); if(cnt) cnt.textContent = layers.length===1 ? '1 layer' : layers.length+' layers';
    // top of list = top of stack (reverse)
    for(let i=layers.length-1;i>=0;i--){
      const L=layers[i], row=h('div',{class:'ly-row'+(i===active?' sel':''),draggable:'true','data-i':i,tabindex:'0',role:'listitem','aria-current':i===active?'true':'false'});
      const eye=h('button',{class:'ly-eye'+(L.visible?'':' off'),type:'button',title:L.visible?'Hide':'Show','aria-label':L.visible?'Hide layer':'Show layer',html:icon('eye')});
      eye.onclick=ev=>{ ev.stopPropagation(); L.visible=!L.visible; pushDoc('visibility'); renderLayers(); Ed.draw(); };
      const thumb=h('canvas',{class:'ly-thumb',width:40,height:40});
      try{ const tx=thumb.getContext('2d'); checker(tx,0,0,40,40,6); const img=layerImage(L,false); const s=Math.min(40/img.width,40/img.height); tx.drawImage(img,(40-img.width*s)/2,(40-img.height*s)/2,img.width*s,img.height*s); }catch(e){}
      const name=h('span',{class:'ly-name'}, L.name+(L.maskPrev?'  [mask]':''));
      row.append(eye, thumb, name);
      row.onclick=()=>{ active=i; maskEdit=false; renderLayers(); updateStatus(); };
      row.addEventListener('dragstart',ev=>{ ev.dataTransfer.setData('text/plain', String(i)); ev.dataTransfer.effectAllowed='move'; });
      row.addEventListener('dragover',ev=>{ ev.preventDefault(); row.classList.add('dragover'); });
      row.addEventListener('dragleave',()=>row.classList.remove('dragover'));
      row.addEventListener('drop',ev=>{ ev.preventDefault(); row.classList.remove('dragover'); const from=+ev.dataTransfer.getData('text/plain'); const to=i; if(from===to) return; const [m]=layers.splice(from,1); layers.splice(to,0,m); active=to; pushDoc('reorder'); renderLayers(); Ed.draw(); });
      list.append(row);
    }
    const op=$('#lyOp'), out=$('#lyOpOut');
    if(op&&cur()){ op.value=Math.round(cur().opacity*100); if(out) out.textContent=op.value+'%'; }
  }

  function addLayer(name, fromCanvas){
    const [fw,fh]=Ed.outDims(); const pw=Ed.cur.width, ph=Ed.cur.height;
    const L={ id:id(), name:name||('Layer '+(layers.length)), visible:true, opacity:1, isBg:false,
      paintPrev:cnv(pw,ph), paintFull:cnv(fw,fh),
      maskPrev:null, maskFull:null, maskOn:true, maskInv:false };
    if(fromCanvas){
      L.paintPrev.getContext('2d').drawImage(fromCanvas,0,0,pw,ph);
      L.paintFull.getContext('2d').drawImage(fromCanvas,0,0,fw,fh);
    }
    layers.push(L); active=layers.length-1; pushDoc('add layer'); renderLayers(); Ed.draw(); updateStatus();
    return L;
  }

  /* ---------- shortcuts ---------- */
  const KEYS=[
    ['⌘/Ctrl+Z','Undo'],['⌘/Ctrl+Shift+Z','Redo'],['[  ]','Brush size'],['Shift+[  ]','Brush hardness'],
    ['Space-drag','Pan'],['+ / −  or  ⌘/Ctrl + −','Zoom'],['0','Fit'],
    ['S','Clone Stamp'],['J','Healing Brush'],['B','Brush'],['E','Eraser'],['C','Crop'],['L','Lasso / Cutout'],['V','Move (pan)'],
    ['X','Swap black/white (mask)'],['\\','Toggle mask view'],['⌘/Ctrl+S','Save / export'],['?','This list'],
  ];
  function showKeys(){
    const body=$('#keysBody'); if(!body) return;
    body.innerHTML='';
    KEYS.forEach(([k,v])=> body.append(h('div',{class:'keys-row'}, h('kbd',{},k), h('span',{},v))));
    $('#keysSheet').classList.add('on');
  }
  function isTyping(el){ return el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA'||el.isContentEditable); }
  function findTool(id){ return [...TOOLS.filter(t=>!t.mobileOnly), DeskCloneTool, HealTool, EraserTool, MaskBrushTool].find(t=>t.id===id); }
  function setBrush(attr, fn){
    const t=Ed.tool; if(!t) return;
    if(attr==='size' && t.size!=null){ t.size=fn(t.size); Ed.hint('Size '+Math.round(t.size)); Ed.draw(); }
    if(attr==='hard' && t.hard!=null){ t.hard=fn(t.hard); Ed.hint('Hardness '+Math.round(t.hard)); Ed.draw(); }
  }
  function onKey(e){
    if(!isDesktop()||!document.querySelector('#editor.on')) return;
    if(isTyping(e.target)) return;
    const cmd=e.metaKey||e.ctrlKey;
    const k=e.key;
    if(k===' ' ){ space=true; e.preventDefault(); return; }
    if(k==='Alt'){ altDown=true; return; }
    if(k==='?' || (k==='/'&&e.shiftKey)){ e.preventDefault(); showKeys(); return; }
    if(cmd && k.toLowerCase()==='s'){ e.preventDefault(); (async()=>{ if(Ed.tool) await applyDeskTool(); Ed.save(); })(); return; }
    if(cmd && k.toLowerCase()==='z'){ e.preventDefault(); if(e.shiftKey) redo(); else undo(); return; }
    if(k==='['){ e.preventDefault(); e.shiftKey? setBrush('hard',v=>clamp(v-10,0,100)) : setBrush('size',v=>clamp(v-4,2,400)); return; }
    if(k===']'){ e.preventDefault(); e.shiftKey? setBrush('hard',v=>clamp(v+10,0,100)) : setBrush('size',v=>clamp(v+4,2,400)); return; }
    if(k==='+'||k==='='|| (cmd&&k==='=')){ e.preventDefault(); Ed.view.z=clamp((Ed.view.z||1)*1.25,1,16); Ed.draw(); updateStatus(); return; }
    if(k==='-'||k==='_'|| (cmd&&k==='-')){ e.preventDefault(); Ed.view.z=clamp((Ed.view.z||1)/1.25,1,16); if(Ed.view.z===1){Ed.view.px=Ed.view.py=0;} Ed.draw(); updateStatus(); return; }
    if(k==='0'){ e.preventDefault(); Ed.view={z:1,px:0,py:0}; Ed.draw(); updateStatus(); return; }
    if(k==='x'||k==='X'){ e.preventDefault(); const t=fg; fg=bg; bg=t; Ed.hint('Foreground '+(fg==='#000000'?'black':'white')); if(Ed.tool&&Ed.tool.id==='maskbrush'&&Ed.tool.syncSw) Ed.tool.syncSw(); return; }
    if(k==='\\'){ e.preventDefault(); maskView=!maskView; Ed.draw(); updateStatus(); return; }
    if(cmd) return;
    const map={s:'clone',j:'heal',b:'draw',e:'eraser',c:'crop',l:'cutout',v:null};
    if(k.toLowerCase() in map){
      e.preventDefault();
      const id=map[k.toLowerCase()];
      if(!id){ endDeskTool(true); Ed.hint('Move: drag with Space, or scroll to zoom'); markRail(''); return; }
      const T=findTool(id); if(T) startDeskTool(T), markRail(T.id);
    }
  }
  function onKeyUp(e){ if(e.key===' ') space=false; if(e.key==='Alt') altDown=false; }
  window.addEventListener('blur',()=>{ altDown=false; space=false; });

  /* ---------- init / hooks ---------- */
  function hookDraw(){
    const _draw=Ed.drawNow.bind(Ed);
    Ed.drawNow=function(){
      if(!isDesktop()||!layers.length) return _draw();
      const x=Ed.ctx; if(!x) return; x.setTransform(1,0,0,1,0,0); x.fillStyle='#0a0a0c'; x.fillRect(0,0,Ed.canvas.width,Ed.canvas.height);
      if(!Ed.cur) return; x.setTransform(Ed.dpr,0,0,Ed.dpr,0,0);
      const R=Ed.rect(); const t=Ed.tool;
      if(Ed.compare&&!t){ const o=Ed.srcPrev, R0=Ed.rect(o); checker(x,R0.x,R0.y,R0.w,R0.h); x.drawImage(o,R0.x,R0.y,R0.w,R0.h); return; }
      if(t&&t.undo) Ed.updToolUndo();
      if(t&&t.paint){ t.paint(x,R); }
      else {
        const img=maskView&&cur()&&cur().maskPrev ? (cur().maskInv?invertMask(cur().maskPrev):cur().maskPrev) : composite(false);
        checker(x,R.x,R.y,R.w,R.h); x.imageSmoothingQuality='high'; x.drawImage(img,R.x,R.y,R.w,R.h);
        if(maskView&&cur()&&cur().maskPrev){ /* already drew mask */ }
        else if(cur()&&cur().maskPrev&&cur().maskOn){ /* ruby overlay optional when editing mask */ }
      }
      // the photo as a sheet on the workspace mat: a hairline frame so the
      // image reads as a document instead of floating in black space.
      x.strokeStyle='rgba(242,242,245,0.28)'; x.lineWidth=1;
      x.strokeRect(R.x+0.5, R.y+0.5, R.w-1, R.h-1);
      t&&t.overlay&&t.overlay(x,R);
      const zc=$('#edZoom'); if(Ed.view.z!==1){ zc.style.display='block'; zc.textContent=Math.round(Ed.view.z*100)+'%'; } else zc.style.display='none';
      updateStatus();
    };
    const _save=Ed.save.bind(Ed);
    Ed.save=async function(){
      if(!isDesktop()||!layers.length) return _save();
      await withBusy('Rendering full resolution…', async()=>{
        syncLayerSizes();
        const c=composite(true);
        const alpha=hasAlpha(c);
        await Exporter.open(c,{alpha});
        Ed.savedOps=Ed.ops(); savedAt=gen;
      });
    };
    const _refresh=Ed.refresh.bind(Ed);
    Ed.refresh=function(){ _refresh(); if(isDesktop()){ syncLayerSizes(); renderLayers(); updateStatus(); } };
  }

  function zoomStep(f){ Ed.view.z=clamp((Ed.view.z||1)*f,1,16); if(Ed.view.z===1){ Ed.view.px=Ed.view.py=0; } Ed.draw(); updateStatus(); }
  function zoomFit(){ Ed.view={z:1,px:0,py:0}; Ed.draw(); updateStatus(); }
  function zoom100(){ Ed.view={z:1,px:0,py:0}; Ed.draw(); updateStatus(); }
  function zoomCycle(){ const z=Ed.view.z||1; if(z===1){ Ed.view.z=2; } else if(z<2.5){ Ed.view.z=1; Ed.view.px=Ed.view.py=0; } else { Ed.view={z:1,px:0,py:0}; } Ed.draw(); updateStatus(); }
  async function refreshHome(){
    if(!isDesktop()) return;
    const box=$('#dhStickers'), meta=$('#dhStickMeta'); if(!box) return;
    box.innerHTML='';
    let recs=[]; try{ recs=await StickerDB.all(); }catch(e){ recs=[]; }
    const show=recs.slice(0,8);
    for(const r of show){
      const url=URL.createObjectURL(r.blob);
      const b=h('button',{type:'button','aria-label':'Open My Stickers'},h('img',{src:url,alt:''}));
      b.onclick=()=>{ if(typeof showStickers==='function') showStickers(); };
      box.append(b);
    }
    if(meta) meta.textContent = recs.length
      ? `${recs.length} sticker${recs.length===1?'':'s'} saved — tap one to open My Stickers.`
      : 'No stickers yet. Cut one out with Cutout, then Save sticker.';
  }

  function init(){
    if(inited) return; inited=true;
    hookDraw();
    $('#edUndo').onclick=()=>undo();
    $('#edRedo').onclick=()=>redo();
    const dzF=$('#dzFit'); if(dzF) dzF.onclick=zoomFit;
    const dzO=$('#dzOut'); if(dzO) dzO.onclick=()=>zoomStep(1/1.25);
    const dzI=$('#dzIn'); if(dzI) dzI.onclick=()=>zoomStep(1.25);
    const dzP=$('#dzPct'); if(dzP) dzP.onclick=zoomCycle;
    const dz1=$('#dz100'); if(dz1) dz1.onclick=zoom100;
    refreshHome();
    const sh=$('#btnShortcuts'); if(sh) sh.onclick=showKeys;
    const kc=$('#keysClose'); if(kc) kc.onclick=()=>$('#keysSheet').classList.remove('on');
    $('#lyAdd')&&($('#lyAdd').onclick=()=>{ if(!Ed.cur) return; addLayer(); });
    $('#lyPhoto')&&($('#lyPhoto').onclick=async()=>{ if(!Ed.cur) return; const f=(await pickFiles('#fileOne'))[0]; if(!f) return; const cap=loadCap(); const c=await loadImageFile(f, cap.maxSide, cap.maxArea); addLayer('Photo', c); });
    $('#lyDup')&&($('#lyDup').onclick=()=>{ if(!cur()) return; const s=snapshotLayer(cur()); s.id=id(); s.name=cur().name+' copy'; s.isBg=false; layers.splice(active+1,0,restoreLayer(s)); active++; pushDoc('duplicate'); renderLayers(); Ed.draw(); });
    $('#lyDel')&&($('#lyDel').onclick=async()=>{ if(!cur()) return; if(layers.length===1){ toast('The last layer cannot be deleted'); return; } if(!(await ask('Delete this layer?','This can be undone.','Delete','Keep'))) return; layers.splice(active,1); active=Math.min(active,layers.length-1); pushDoc('delete'); renderLayers(); Ed.draw(); });
    $('#lyFlat')&&($('#lyFlat').onclick=async()=>{ if(layers.length<2) return; if(!(await ask('Flatten all layers?','This can be undone.','Flatten','Cancel'))) return; const flat=composite(true), prev=composite(false); const L=layers[0]; L.paintFull=cnv(flat.width,flat.height); L.paintFull.getContext('2d').drawImage(flat,0,0); L.paintPrev=cnv(prev.width,prev.height); L.paintPrev.getContext('2d').drawImage(prev,0,0); L.maskFull=L.maskPrev=null; L.maskOn=true; L.maskInv=false; L.isBg=true; L.name='Background'; L.opacity=1; L.visible=true; /* bake into src so ops stay consistent */ Ed.srcFull=flat; Ed.srcPrev=prev; Ed.docs=[[]]; Ed.di=0; Ed.cache={ops:[],canvas:Ed.srcPrev}; Ed.cur=Ed.srcPrev; layers=[L]; active=0; pushDoc('flatten'); renderLayers(); Ed.refresh(); });
    $('#lyMask')&&($('#lyMask').onclick=()=>{ const L=cur(); if(!L) return; if(L.maskPrev){ toast('This layer already has a mask'); return; } const [fw,fh]=Ed.outDims(); L.maskPrev=whiteMask(Ed.cur.width,Ed.cur.height); L.maskFull=whiteMask(fw,fh); L.maskOn=true; L.maskInv=false; pushDoc('add mask'); renderLayers(); Ed.draw(); });
    $('#lyMaskOn')&&($('#lyMaskOn').onclick=()=>{ const L=cur(); if(!L||!L.maskPrev) return; L.maskOn=!L.maskOn; pushDoc('mask on/off'); $('#lyMaskOn').setAttribute('aria-pressed', L.maskOn?'true':'false'); $('#lyMaskOn').textContent=L.maskOn?'Mask on':'Mask off'; Ed.draw(); });
    $('#lyMaskInv')&&($('#lyMaskInv').onclick=()=>{ const L=cur(); if(!L||!L.maskPrev) return; L.maskInv=!L.maskInv; pushDoc('invert mask'); Ed.draw(); renderLayers(); });
    $('#lyMaskView')&&($('#lyMaskView').onclick=()=>{ maskView=!maskView; $('#lyMaskView').setAttribute('aria-pressed', maskView?'true':'false'); Ed.draw(); });
    $('#lyOp')&&($('#lyOp').oninput=()=>{ const L=cur(); if(!L) return; L.opacity=$('#lyOp').value/100; if($('#lyOpOut')) $('#lyOpOut').textContent=$('#lyOp').value+'%'; Ed.draw(); });
    $('#lyOp')&&($('#lyOp').onchange=()=>{ if(cur()) pushDoc('opacity'); });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    // space-drag / always-on wheel zoom on the stage
    const st=$('#edStage');
    st.addEventListener('wheel', e=>{
      if(!isDesktop()||!document.querySelector('#editor.on')) return;
      if(Ed.tool&&Ed.tool.zoomable) return; // existing tool handler already zooms
      e.preventDefault();
      const r=st.getBoundingClientRect(); const c={x:e.clientX-r.left,y:e.clientY-r.top};
      const ip=Ed.toImg(c); Ed.view.z=clamp(Ed.view.z*Math.exp(-e.deltaY*0.0015),1,16);
      if(Ed.view.z===1){ Ed.view.px=Ed.view.py=0; } else { const R=Ed.rect(); Ed.view.px=c.x-(R.x+ip.x*R.s); Ed.view.py=c.y-(R.y+ip.y*R.s); }
      Ed.draw(); updateStatus();
    },{passive:false});
    let panS=null;
    st.addEventListener('pointerdown', e=>{
      if(!isDesktop()) return;
      if(!(space || e.button===1)) return;
      panS={x:e.clientX,y:e.clientY,px:Ed.view.px,py:Ed.view.py};
      st.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation();
    }, true);
    window.addEventListener('pointermove', e=>{
      if(!panS) return;
      Ed.view.px=panS.px+e.clientX-panS.x; Ed.view.py=panS.py+e.clientY-panS.y; Ed.draw();
    });
    window.addEventListener('pointerup', ()=>{ panS=null; });
    renderRail();
    window.__snap={
      isDesktop, loadCap, detectMaxCanvas,
      dims:()=>({origW:Ed.srcFull&&(Ed.srcFull.origW||Ed.srcFull.width), origH:Ed.srcFull&&(Ed.srcFull.origH||Ed.srcFull.height), workW:Ed.srcFull&&Ed.srcFull.width, workH:Ed.srcFull&&Ed.srcFull.height, out:Ed.srcFull&&Ed.outDims(), previewW:Ed.srcPrev&&Ed.srcPrev.width, previewH:Ed.srcPrev&&Ed.srcPrev.height}),
      layers:()=>layers.map((L,i)=>({i, id:L.id, name:L.name, visible:L.visible, opacity:L.opacity, isBg:L.isBg, hasMask:!!L.maskPrev, maskOn:L.maskOn, active:i===active})),
      active:()=>active, composite, updateStatus, maskView:()=>maskView, fg:()=>fg, bg:()=>bg,
    };
  }

  return { init, onOpen, updateStatus, startDeskTool, endDeskTool, composite, addLayer, layers:()=>layers, active:()=>active, setActive:i=>{active=i; renderLayers();}, pushDoc, undo, redo, isMaskEdit:()=>maskEdit, getFg:()=>fg, getBg:()=>bg, setFg:v=>fg=v, setBg:v=>bg=v, maskView:()=>maskView, belowComposite, scale, renderLayers, remapGeometry, alt:()=>altDown, refreshHome };
})();

/* ---------- brush mask ---------- */
function deskBrushMask(r, hard){
  const d=Math.max(2, Math.ceil(r*2)+2), c=cnv(d,d), x=c.getContext('2d');
  const g=x.createRadialGradient(d/2,d/2,0,d/2,d/2,r);
  const h=clamp(hard,0,0.96);
  g.addColorStop(0,'rgba(255,255,255,1)');
  g.addColorStop(h,'rgba(255,255,255,1)');
  g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g; x.beginPath(); x.arc(d/2,d/2,r,0,7); x.fill();
  return c;
}
function stampClone(dst, src, dx, dy, sx, sy, r, hard, opac){
  const d=Math.max(2,Math.ceil(r*2)+2), tmp=cnv(d,d), tx=tmp.getContext('2d');
  tx.drawImage(src, sx-r, sy-r, d, d, 0, 0, d, d);
  tx.globalCompositeOperation='destination-in'; tx.drawImage(deskBrushMask(r,hard),0,0);
  const x=dst.getContext('2d'); x.save(); x.globalAlpha=opac; x.drawImage(tmp, dx-r, dy-r); x.restore();
}
function healStamp(dst, src, dx, dy, sx, sy, r, hard, opac){
  const d=Math.max(2,Math.ceil(r*2)+2);
  const srcT=cnv(d,d), dstT=cnv(d,d);
  srcT.getContext('2d').drawImage(src, sx-r, sy-r, d, d, 0, 0, d, d);
  dstT.getContext('2d').drawImage(dst, dx-r, dy-r, d, d, 0, 0, d, d);
  const sxctx=srcT.getContext('2d',{willReadFrequently:true});
  const dxctx=dstT.getContext('2d',{willReadFrequently:true});
  const sData=sxctx.getImageData(0,0,d,d), dData=dxctx.getImageData(0,0,d,d);
  const mask=deskBrushMask(r,hard).getContext('2d',{willReadFrequently:true}).getImageData(0,0,d,d).data;
  // mean/std luminance in the brushed area
  let ns=0, nd=0, sumS=0, sumD=0, sumS2=0, sumD2=0;
  for(let i=0;i<mask.length;i+=4){
    const a=mask[i]/255; if(a<0.02) continue;
    const Ls=0.299*sData.data[i]+0.587*sData.data[i+1]+0.114*sData.data[i+2];
    const Ld=0.299*dData.data[i]+0.587*dData.data[i+1]+0.114*dData.data[i+2];
    sumS+=Ls; sumS2+=Ls*Ls; ns++; sumD+=Ld; sumD2+=Ld*Ld; nd++;
  }
  const meanS=ns?sumS/ns:0, meanD=nd?sumD/nd:0;
  const stdS=Math.sqrt(Math.max(0,(ns?sumS2/ns:0)-meanS*meanS)), stdD=Math.sqrt(Math.max(0,(nd?sumD2/nd:0)-meanD*meanD));
  const gain=stdS>1e-3?(stdD/stdS):1;
  for(let i=0;i<sData.data.length;i+=4){
    const a=mask[i]/255; if(a<0.001) continue;
    let r=sData.data[i], g=sData.data[i+1], b=sData.data[i+2];
    const Ls=0.299*r+0.587*g+0.114*b;
    const Lh=(Ls-meanS)*gain+meanD;
    const shift=Lh-Ls;
    sData.data[i]=clamp(r+shift,0,255); sData.data[i+1]=clamp(g+shift,0,255); sData.data[i+2]=clamp(b+shift,0,255);
  }
  sxctx.putImageData(sData,0,0);
  sxctx.globalCompositeOperation='destination-in'; sxctx.drawImage(deskBrushMask(r,hard),0,0);
  const x=dst.getContext('2d'); x.save(); x.globalAlpha=opac; x.drawImage(srcT, dx-r, dy-r); x.restore();
}

const DeskCloneTool=Object.assign({ id:'clone', name:'Clone Stamp', icon:'clone', undo:true, zoomable:true, hoverCursor:true,
  canUndo(){ return [this.hist.length>0, this.redo.length>0]; },
  enter(p){
    this.size=40; this.hard=80; this.opac=100; this.aligned=true; this.sample='current';
    this.src=null; this.off=null; this.hist=[]; this.redo=[]; this.stroking=false;
    this.L=Desk.layers()[Desk.active()];
    const L0=this.L; this._enter={prev:cloneC(L0.paintPrev), full:cloneC(L0.paintFull)};
    this._revert=()=>{ const L=Desk.layers()[Desk.active()]; if(!L||!this._enter) return; L.paintPrev=cloneC(this._enter.prev); L.paintFull=cloneC(this._enter.full); };
    p.append(
      slider('Size',2,200,this.size,v=>this.size=v),
      slider('Hardness',0,100,this.hard,v=>this.hard=v,null,v=>v+'%'),
      slider('Opacity',5,100,this.opac,v=>this.opac=v,null,v=>v+'%'),
      h('div',{class:'row'}, chip('Aligned',{sel:true,onclick:e=>{ this.aligned=!this.aligned; e.currentTarget.classList.toggle('sel',this.aligned); }}), chip('Set source',{onclick:e=>{ this.pickSrc=true; Ed.hint('Click the image to set the source point'); e.currentTarget.classList.add('sel'); }})),
      h('div',{class:'seg'}),
      h('div',{class:'meta'},'Alt/Option-click to set the source point. Aligned is on by default.')
    );
    const seg=p.querySelector('.seg');
    [['current','Current'],['below','Below']].forEach(([m,n],i)=>{ const b=h('button',{class:i===0?'sel':'','data-s':m},'Sample: '+n); b.onclick=()=>{ selectIn(seg,b); this.sample=m; }; seg.append(b); });
    Ed.hint('Alt/Option-click to set the source point');
  },
  sampleSrc(){ return this.sample==='below'?Desk.belowComposite(false):Desk.composite(false); },
  beginStroke(){},
  down(p){
    if(p.alt || (window.Desk&&Desk.alt()) || this.pickSrc){ const ip=Ed.toImg(p); this.src={x:ip.x,y:ip.y}; this.off=null; this.pickSrc=false; Ed.hint('Source set'); Ed.draw(); return; }
    if(!this.src){ Ed.hint('Alt/Option-click to set the source point'); return; }
    const ip=Ed.toImg(p);
    if(this.aligned){ if(!this.off) this.off={x:ip.x-this.src.x, y:ip.y-this.src.y}; }
    else { this.off={x:ip.x-this.src.x, y:ip.y-this.src.y}; }
    this._snap(); this.stroking=true; this._last=null; this._stamp(ip); Ed.draw();
  },
  move(p){ if(!this.stroking){ Ed.hover=p; Ed.draw(); return; } this._stamp(Ed.toImg(p)); Ed.draw(); },
  up(){ this.stroking=false; this._last=null; if(!this.aligned) this.off=null; Ed.updToolUndo(); },
  _snap(){ const L=Desk.layers()[Desk.active()]; if(!L) return; this.hist.push({prev:cloneC(L.paintPrev), full:cloneC(L.paintFull)}); this.redo=[];
    this._sampPrev=this.sampleSrc();
    try{ this._sampFull=this.sample==='below'?Desk.belowComposite(true):Desk.composite(true); }
    catch(e){ this._sampFull=null; }
  },
  _restore(s){ const L=Desk.layers()[Desk.active()]; if(!L||!s) return; L.paintPrev=cloneC(s.prev); L.paintFull=cloneC(s.full); },
  undo(){ if(!this.hist.length) return; this.redo.push({prev:cloneC(Desk.layers()[Desk.active()].paintPrev), full:cloneC(Desk.layers()[Desk.active()].paintFull)}); this._restore(this.hist.pop()); Ed.draw(); },
  redo(){ if(!this.redo.length) return; this.hist.push({prev:cloneC(Desk.layers()[Desk.active()].paintPrev), full:cloneC(Desk.layers()[Desk.active()].paintFull)}); this._restore(this.redo.pop()); Ed.draw(); },
  _stamp(ip){
    const L=Desk.layers()[Desk.active()]; if(!L) return;
    const src=this.sampleSrc(); const R=Ed.rect(); const r=Math.max(1,this.size/2/R.s);
    const sx=ip.x-(this.off?this.off.x:0), sy=ip.y-(this.off?this.off.y:0);
    const hard=this.hard/100, opac=this.opac/100;
    if(this._last){ // dab along the path
      const dx=ip.x-this._last.x, dy=ip.y-this._last.y, dist=Math.hypot(dx,dy), step=Math.max(1,r*0.35);
      const n=Math.max(1,Math.ceil(dist/step));
      for(let i=1;i<=n;i++){ const t=i/n; this._dab(L,src, this._last.x+dx*t, this._last.y+dy*t, this._last.sx+ (sx-this._last.sx)*t, this._last.sy+(sy-this._last.sy)*t, r, hard, opac); }
    } else this._dab(L,src, ip.x, ip.y, sx, sy, r, hard, opac);
    this._last={x:ip.x,y:ip.y,sx,sy};
  },
  _dab(L,src,x,y,sx,sy,r,hard,opac){
    const sp=this._sampPrev||src;
    stampClone(L.paintPrev, sp, x, y, sx, sy, r, hard, opac);
    const k=Desk.scale();
    if(this._sampFull) stampClone(L.paintFull, this._sampFull, x*k, y*k, sx*k, sy*k, r*k, hard, opac);
    else stampClone(L.paintFull, sp, x*k, y*k, sx, sy, r*k, hard, opac);
  },
  paint(x,R){ const img=Desk.composite(false); checker(x,R.x,R.y,R.w,R.h); x.drawImage(img,R.x,R.y,R.w,R.h); },
  overlay(x,R){
    const fp=this.stroking?this._last&&{x:this._last.x*R.s+R.x,y:this._last.y*R.s+R.y}:Ed.hover;
    if(fp){ const ip=this.stroking?{x:this._last.x,y:this._last.y}:Ed.toImg(fp); const cx=R.x+ip.x*R.s, cy=R.y+ip.y*R.s, rad=Math.max(3,this.size/2);
      x.strokeStyle='#fff'; x.lineWidth=1.5; x.beginPath(); x.arc(cx,cy,rad,0,7); x.stroke();
      x.strokeStyle='#000'; x.lineWidth=1; x.beginPath(); x.arc(cx,cy,rad+1,0,7); x.stroke();
      if(this.src && this.off){ const sx=R.x+(ip.x-(this.off.x))*R.s, sy=R.y+(ip.y-(this.off.y))*R.s;
        x.strokeStyle='#fff'; x.lineWidth=1; x.setLineDash([3,3]); x.beginPath(); x.moveTo(cx,cy); x.lineTo(sx,sy); x.stroke(); x.setLineDash([]);
        x.beginPath(); x.arc(sx,sy,Math.max(3,rad*0.35),0,7); x.stroke(); }
      else if(this.src){ const sx=R.x+this.src.x*R.s, sy=R.y+this.src.y*R.s; x.strokeStyle='#8ab4f8'; x.lineWidth=2; x.beginPath(); x.arc(sx,sy,5,0,7); x.stroke(); x.beginPath(); x.moveTo(sx-8,sy); x.lineTo(sx+8,sy); x.moveTo(sx,sy-8); x.lineTo(sx,sy+8); x.stroke(); }
    }
  },
  apply(){ Desk.pushDoc('clone'); Desk.renderLayers(); return {desk:'pixels'}; },
}, {});

const HealTool=Object.assign({}, DeskCloneTool, { id:'heal', name:'Healing Brush', icon:'heal',
  enter(p){ DeskCloneTool.enter.call(this,p); Ed.hint('Alt/Option-click to set the source, then paint to heal'); const m=p.querySelector('.meta'); if(m) m.textContent='Healing Brush: Alt/Option-click to set the source. Matches brightness and contrast in the brushed area.'; },
  _dab(L,src,x,y,sx,sy,r,hard,opac){
    const sp=this._sampPrev||src;
    healStamp(L.paintPrev, sp, x, y, sx, sy, r, hard, opac);
    const k=Desk.scale();
    if(this._sampFull) healStamp(L.paintFull, this._sampFull, x*k, y*k, sx*k, sy*k, r*k, hard, opac);
    else healStamp(L.paintFull, sp, x*k, y*k, sx, sy, r*k, hard, opac);
  },
  apply(){ Desk.pushDoc('heal'); Desk.renderLayers(); return {desk:'pixels'}; },
});

const EraserTool=Object.assign({ id:'eraser', name:'Eraser', icon:'eraser', undo:true, zoomable:true, hoverCursor:true,
  canUndo(){ return [this.hist.length>0,this.redo.length>0]; },
  enter(p){ this.size=40; this.hard=80; this.opac=100; this.hist=[]; this.redo=[]; this.stroking=false;
    const L0=Desk.layers()[Desk.active()]; this._enter={prev:cloneC(L0.paintPrev), full:cloneC(L0.paintFull)};
    this._revert=()=>{ const L=Desk.layers()[Desk.active()]; if(!L||!this._enter) return; L.paintPrev=cloneC(this._enter.prev); L.paintFull=cloneC(this._enter.full); };
    p.append(slider('Size',2,200,this.size,v=>this.size=v), slider('Hardness',0,100,this.hard,v=>this.hard=v,null,v=>v+'%'), slider('Opacity',5,100,this.opac,v=>this.opac=v,null,v=>v+'%'), h('div',{class:'meta'},'Erases the active layer (or the paint on Background).')); },
  down(p){ this._snap(); this.stroking=true; this._last=null; this._erase(Ed.toImg(p)); Ed.draw(); },
  move(p){ if(!this.stroking){ Ed.hover=p; Ed.draw(); return; } this._erase(Ed.toImg(p)); Ed.draw(); },
  up(){ this.stroking=false; },
  _snap(){ const L=Desk.layers()[Desk.active()]; this.hist.push({prev:cloneC(L.paintPrev), full:cloneC(L.paintFull)}); this.redo=[]; },
  undo(){ const L=Desk.layers()[Desk.active()]; if(!this.hist.length) return; this.redo.push({prev:cloneC(L.paintPrev),full:cloneC(L.paintFull)}); const s=this.hist.pop(); L.paintPrev=cloneC(s.prev); L.paintFull=cloneC(s.full); Ed.draw(); },
  redo(){ const L=Desk.layers()[Desk.active()]; if(!this.redo.length) return; this.hist.push({prev:cloneC(L.paintPrev),full:cloneC(L.paintFull)}); const s=this.redo.pop(); L.paintPrev=cloneC(s.prev); L.paintFull=cloneC(s.full); Ed.draw(); },
  _erase(ip){
    const L=Desk.layers()[Desk.active()]; if(!L) return; const R=Ed.rect(); const r=Math.max(1,this.size/2/R.s);
    const pts=this._last?[this._last,ip]:[ip,ip];
    const n=Math.max(1,Math.ceil(Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y)/Math.max(1,r*0.35)));
    for(let i=0;i<=n;i++){ const t=i/n, x=pts[0].x+(pts[1].x-pts[0].x)*t, y=pts[0].y+(pts[1].y-pts[0].y)*t;
      this._dab(L.paintPrev,x,y,r); this._dab(L.paintFull,x*Desk.scale(),y*Desk.scale(),r*Desk.scale()); }
    this._last=ip;
  },
  _dab(c,x,y,r){ const ctx=c.getContext('2d'); ctx.save(); ctx.globalAlpha=this.opac/100; ctx.globalCompositeOperation='destination-out'; ctx.drawImage(deskBrushMask(r,this.hard/100), x-Math.ceil(r)-1, y-Math.ceil(r)-1); ctx.restore(); },
  paint(x,R){ const img=Desk.composite(false); checker(x,R.x,R.y,R.w,R.h); x.drawImage(img,R.x,R.y,R.w,R.h); },
  overlay(x,R){ const fp=Ed.hover; if(!fp) return; const ip=Ed.toImg(fp), cx=R.x+ip.x*R.s, cy=R.y+ip.y*R.s, rad=Math.max(3,this.size/2); x.strokeStyle='#fff'; x.lineWidth=1.5; x.beginPath(); x.arc(cx,cy,rad,0,7); x.stroke(); },
  apply(){ Desk.pushDoc('eraser'); Desk.renderLayers(); return {desk:'pixels'}; },
}, {});

const MaskBrushTool=Object.assign({ id:'maskbrush', name:'Paint Mask', icon:'mask', undo:true, zoomable:true, hoverCursor:true,
  canUndo(){ return [this.hist.length>0,this.redo.length>0]; },
  enter(p){
    const L=Desk.layers()[Desk.active()]; if(!L||!L.maskPrev){ toast('Add a layer mask first'); return; }
    this.size=40; this.hard=80; this.opac=100; this.hist=[]; this.redo=[]; this.color=Desk.getFg();
    const L0=L; this._enter={prev:cloneC(L0.maskPrev), full:cloneC(L0.maskFull)};
    this._revert=()=>{ const M=Desk.layers()[Desk.active()]; if(!M||!this._enter) return; M.maskPrev=cloneC(this._enter.prev); M.maskFull=cloneC(this._enter.full); };
    const sw=h('div',{class:'row'}); this.sw=sw;
    const bBlk=chip('Black (hide)',{sel:this.color==='#000000',onclick:()=>{ Desk.setFg('#000000'); this.color='#000000'; this.syncSw(); }});
    const bWht=chip('White (reveal)',{sel:this.color==='#ffffff',onclick:()=>{ Desk.setFg('#ffffff'); this.color='#ffffff'; this.syncSw(); }});
    const bGry=chip('Gray 50%',{sel:this.color==='#808080',onclick:()=>{ Desk.setFg('#808080'); this.color='#808080'; this.syncSw(); }});
    sw.append(bBlk,bWht,bGry); this._chips=[bBlk,bWht,bGry];
    p.append(sw, slider('Size',2,200,this.size,v=>this.size=v), slider('Hardness',0,100,this.hard,v=>this.hard=v,null,v=>v+'%'), slider('Opacity',5,100,this.opac,v=>this.opac=v,null,v=>v+'%'), h('div',{class:'meta'},'X swaps black and white. \\ toggles mask view.'));
  },
  syncSw(){ this.color=Desk.getFg(); if(!this._chips) return; this._chips.forEach((c,i)=>c.classList.toggle('sel',[ '#000000','#ffffff','#808080' ][i]===this.color)); },
  down(p){ this._snap(); this.stroking=true; this._last=null; this._paint(Ed.toImg(p)); Ed.draw(); },
  move(p){ if(!this.stroking){ Ed.hover=p; Ed.draw(); return; } this._paint(Ed.toImg(p)); Ed.draw(); },
  up(){ this.stroking=false; },
  _snap(){ const L=Desk.layers()[Desk.active()]; this.hist.push({prev:cloneC(L.maskPrev), full:cloneC(L.maskFull)}); this.redo=[]; },
  undo(){ const L=Desk.layers()[Desk.active()]; if(!this.hist.length) return; this.redo.push({prev:cloneC(L.maskPrev),full:cloneC(L.maskFull)}); const s=this.hist.pop(); L.maskPrev=cloneC(s.prev); L.maskFull=cloneC(s.full); Ed.draw(); },
  redo(){ const L=Desk.layers()[Desk.active()]; if(!this.redo.length) return; this.hist.push({prev:cloneC(L.maskPrev),full:cloneC(L.maskFull)}); const s=this.redo.pop(); L.maskPrev=cloneC(s.prev); L.maskFull=cloneC(s.full); Ed.draw(); },
  _paint(ip){
    const L=Desk.layers()[Desk.active()]; if(!L||!L.maskPrev) return; const R=Ed.rect(); const r=Math.max(1,this.size/2/R.s);
    const from=this._last||ip; const n=Math.max(1,Math.ceil(Math.hypot(ip.x-from.x,ip.y-from.y)/Math.max(1,r*0.35)));
    for(let i=0;i<=n;i++){ const t=i/n, x=from.x+(ip.x-from.x)*t, y=from.y+(ip.y-from.y)*t;
      this._dab(L.maskPrev,x,y,r); this._dab(L.maskFull,x*Desk.scale(),y*Desk.scale(),r*Desk.scale()); }
    this._last=ip;
  },
  _dab(c,x,y,r){ const ctx=c.getContext('2d'); ctx.save(); ctx.globalAlpha=this.opac/100; ctx.drawImage(tintMask(deskBrushMask(r,this.hard/100), this.color), x-Math.ceil(r)-1, y-Math.ceil(r)-1); ctx.restore(); },
  paint(x,R){ const img=Desk.composite(false); checker(x,R.x,R.y,R.w,R.h); x.drawImage(img,R.x,R.y,R.w,R.h);
    if(Desk.maskView()){ const L=Desk.layers()[Desk.active()]; if(L&&L.maskPrev){ x.globalAlpha=.85; x.drawImage(L.maskPrev,R.x,R.y,R.w,R.h); x.globalAlpha=1; } } },
  overlay(x,R){ const fp=Ed.hover; if(!fp) return; const ip=Ed.toImg(fp), cx=R.x+ip.x*R.s, cy=R.y+ip.y*R.s, rad=Math.max(3,this.size/2); x.strokeStyle='#fff'; x.lineWidth=1.5; x.beginPath(); x.arc(cx,cy,rad,0,7); x.stroke(); },
  apply(){ Desk.pushDoc('mask paint'); Desk.renderLayers(); return {desk:'pixels'}; },
}, {});
function tintMask(mask, color){
  const c=cnv(mask.width,mask.height), x=c.getContext('2d');
  x.fillStyle=color; x.fillRect(0,0,c.width,c.height);
  x.globalCompositeOperation='destination-in'; x.drawImage(mask,0,0); return c;
}

window.Desk=Desk;
