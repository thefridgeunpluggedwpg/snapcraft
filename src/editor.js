'use strict';
/* ================= Editor ================= */
const Ed={ srcFull:null, srcPrev:null, docs:[[]], di:0, cache:{ops:[],canvas:null}, cur:null, display:null, tool:null,
  view:{z:1,px:0,py:0}, canvas:null, ctx:null, dpr:1, sw:0, sh:0, ptrs:new Map(), raf:0 };
Ed.ops=()=>Ed.docs[Ed.di];
Ed.dirty=()=>Ed.savedOps!==Ed.ops();
Ed.init=function(){
  Ed.canvas=$('#edView'); Ed.ctx=Ed.canvas.getContext('2d'); Ed.stage=$('#edStage');
  new ResizeObserver(()=>Ed.resize()).observe(Ed.stage);
  const st=Ed.stage;
  const P=e=>{ const r=st.getBoundingClientRect(); return {id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top,type:e.pointerType||'mouse',t:performance.now(),alt:e.altKey,shift:e.shiftKey,ctrl:e.ctrlKey,meta:e.metaKey,buttons:e.buttons}; };
  const foreign=e=>e.target&&e.target.closest&&e.target.closest('.konvajs-content,.cropper-container,.zoomchip,button');
  st.addEventListener('pointerdown',e=>{ if(foreign(e)||(e.pointerType==='mouse'&&e.button!==0)) return;
    if(e.isPrimary!==false) Ed.ptrs.clear();            // a primary pointer means no other pointer is really down -> drop stale ones
    try{ st.setPointerCapture(e.pointerId); }catch(_){}
    const p=P(e); Ed.ptrs.set(p.id,p); Ed.hover=null; Ed.tool&&Ed.tool.down&&Ed.tool.down(p,Ed.ptrs); e.preventDefault(); });
  window.addEventListener('pointermove',e=>{ if(!Ed.ptrs.has(e.pointerId)){ if(e.pointerType==='mouse'&&Ed.tool&&Ed.tool.hoverCursor&&e.target.closest&&e.target.closest('#edStage')){ Ed.hover=P(e); Ed.draw(); } return; }
    const p=P(e); Ed.ptrs.set(p.id,p); Ed.tool&&Ed.tool.move&&Ed.tool.move(p,Ed.ptrs); e.preventDefault(); },{passive:false});
  const up=e=>{ if(!Ed.ptrs.has(e.pointerId)) return; const p=P(e); Ed.ptrs.delete(p.id); Ed.tool&&Ed.tool.up&&Ed.tool.up(p,Ed.ptrs,e.type==='pointercancel'); };
  window.addEventListener('pointerup',up); window.addEventListener('pointercancel',up);
  st.addEventListener('dragstart',e=>e.preventDefault()); st.addEventListener('contextmenu',e=>{ if(Ed.tool) e.preventDefault(); });
  st.addEventListener('pointerleave',()=>{ if(Ed.hover){ Ed.hover=null; Ed.draw(); } });
  st.addEventListener('wheel',e=>{ if(!Ed.tool||!Ed.tool.zoomable) return; e.preventDefault(); const r=st.getBoundingClientRect(); const c={x:e.clientX-r.left,y:e.clientY-r.top};
    const ip=Ed.toImg(c); Ed.view.z=clamp(Ed.view.z*Math.exp(-e.deltaY*0.0015),1,12); if(Ed.view.z===1){ Ed.view.px=Ed.view.py=0; } else { Ed.view.px=0; Ed.view.py=0; const R=Ed.rect(); Ed.view.px=c.x-(R.x+ip.x*R.s); Ed.view.py=c.y-(R.y+ip.y*R.s); } Ed.draw(); },{passive:false});
  // hold-to-compare
  const cmp=$('#edCompare'); const on=e=>{ e.preventDefault(); Ed.compare=true; cmp.classList.add('sel'); Ed.hint('Before'); Ed.drawNow(); }; const off=()=>{ if(!Ed.compare) return; Ed.compare=false; cmp.classList.remove('sel'); Ed.hint(''); Ed.drawNow(); };
  cmp.addEventListener('pointerdown',on); ['pointerup','pointercancel','pointerleave'].forEach(t=>cmp.addEventListener(t,off)); cmp.addEventListener('contextmenu',e=>e.preventDefault());
  $('#edUndo').onclick=()=>{ if(Ed.di>0){ Ed.di--; Ed.refresh(); } };
  $('#edRedo').onclick=()=>{ if(Ed.di<Ed.docs.length-1){ Ed.di++; Ed.refresh(); } };
  $('#edBack').onclick=async()=>{ if(Ed.dirty() && !(await ask('Leave the editor?','Your unsaved edits will be lost.','Leave','Keep editing'))) return; App.show(Ed.backTo||'home'); };
  $('#edSave').onclick=()=>Ed.save();
  $('#tCancel').onclick=()=>Ed.tool&&(Ed.tool.cancel?Ed.tool.cancel():Ed.endTool());
  $('#tApply').onclick=()=>Ed.tool&&Ed.applyTool();
  $('#tUndo').onclick=()=>Ed.tool&&Ed.tool.undo&&Ed.tool.undo();
  $('#tRedo').onclick=()=>Ed.tool&&Ed.tool.redo&&Ed.tool.redo();
  const strip=$('#edStrip');
  for(const T of TOOLS){ const b=h('button',{class:'tool','data-tool':T.id,html:icon(T.icon)+'<span>'+T.name+'</span>'}); b.onclick=()=>Ed.startTool(T); strip.append(b); }
};
Ed.open=function(full){ Ed.backTo='home';
  Ed.srcFull=full; Ed.srcPrev=full.width>PREV||full.height>PREV?scaledCopy(full,PREV):full;
  Ed.docs=[[]]; Ed.di=0; Ed.savedOps=Ed.docs[0]; Ed.cache={ops:[],canvas:Ed.srcPrev}; Ed.cur=Ed.srcPrev; Ed.display=null; Ed.view={z:1,px:0,py:0};
  if(window.Desk) Desk.onOpen(full);
  App.show('editor'); Ed.endTool(true); Ed.refresh();
};
Ed.commit=function(op){
  const batch=Array.isArray(op)?op:[op];
  const geom=batch.filter(o=>o.t==='crop'||o.t==='rot');
  let base=Ed.ops();
  if(geom.length && base.length){
    // a crop/rotate must not bake the layers into pixels: rewrite the layer
    // ops into the new frame (they stay separate, editable layers) and crop
    // the desktop layer canvases the same way, before the refresh.
    const [preW,preH]=[Ed.cur.width,Ed.cur.height];
    base=remapOpsForGeometry(base, geom, preW, preH);
    if(window.Desk&&Desk.remapGeometry) Desk.remapGeometry(geom);
  }
  Ed.docs=Ed.docs.slice(0,Ed.di+1); Ed.docs.push([...base,...batch]); Ed.di++; if(Ed.docs.length>40){ /* keep memory bounded */ } Ed.refresh(); };
Ed.refresh=function(){
  const ops=Ed.ops(); const c=Ed.cache; let start=0, base=Ed.srcPrev;
  if(c.ops.length<=ops.length && c.ops.every((o,i)=>o===ops[i])){ start=c.ops.length; base=c.canvas; }
  let out=base; for(let i=start;i<ops.length;i++) out=applyOp(out,ops[i]);
  Ed.cache={ops:ops.slice(),canvas:out}; Ed.cur=out;
  $('#edUndo').disabled=Ed.di===0; $('#edRedo').disabled=Ed.di>=Ed.docs.length-1;
  const [ow,oh]=Ed.outDims(); $('#editor .title').textContent=`${ow}×${oh}`; $('#editor .title').dataset.dims=ow+'x'+oh;
  if(window.Desk&&Desk.updateStatus) Desk.updateStatus();
  Ed.draw();
};
Ed.outDims=function(){ return simDims(Ed.srcFull.width,Ed.srcFull.height,Ed.ops()); };
Ed.resize=function(){ const r=Ed.stage.getBoundingClientRect(); Ed.dpr=Math.min(3,window.devicePixelRatio||1); Ed.sw=r.width; Ed.sh=r.height; Ed.canvas.width=Math.round(r.width*Ed.dpr); Ed.canvas.height=Math.round(r.height*Ed.dpr); Ed.tool&&Ed.tool.resize&&Ed.tool.resize(); Ed.draw(); };
Ed.rect=function(img){ img=img||Ed.cur; if(!img) return {x:0,y:0,w:1,h:1,s:1}; const pad=14; const s0=Math.min((Ed.sw-2*pad)/img.width,(Ed.sh-2*pad)/img.height); const s=s0*Ed.view.z; const w=img.width*s,hh=img.height*s; return {x:(Ed.sw-w)/2+Ed.view.px,y:(Ed.sh-hh)/2+Ed.view.py,w,h:hh,s,s0}; };
Ed.toImg=(p,R=Ed.rect())=>({x:(p.x-R.x)/R.s,y:(p.y-R.y)/R.s});
Ed.draw=function(){ if(Ed.raf) return; Ed.raf=requestAnimationFrame(()=>{ Ed.raf=0; Ed.drawNow(); }); };
Ed.drawNow=function(){
  const x=Ed.ctx; if(!x) return; x.setTransform(1,0,0,1,0,0); x.fillStyle='#0a0a0c'; x.fillRect(0,0,Ed.canvas.width,Ed.canvas.height);
  if(!Ed.cur) return; x.setTransform(Ed.dpr,0,0,Ed.dpr,0,0);
  const R=Ed.rect(); const t=Ed.tool;
  if(Ed.compare&&!t){ const o=Ed.srcPrev, R0=Ed.rect(o); checker(x,R0.x,R0.y,R0.w,R0.h); x.drawImage(o,R0.x,R0.y,R0.w,R0.h); return; }
  if(t&&t.undo) Ed.updToolUndo();
  if(t&&t.paint){ t.paint(x,R); }
  else { checker(x,R.x,R.y,R.w,R.h); x.imageSmoothingQuality='high'; x.drawImage(Ed.display||Ed.cur,R.x,R.y,R.w,R.h); }
  t&&t.overlay&&t.overlay(x,R);
  const zc=$('#edZoom'); if(Ed.view.z!==1){ zc.style.display='block'; zc.textContent=Math.round(Ed.view.z*100)+'%'; } else zc.style.display='none';
};
Ed.hint=(s)=>{ const e=$('#edHint'); e.textContent=s||''; e.style.display=s?'block':'none'; };
Ed.startTool=async function(T){
  if(!Ed.cur) return; const t=Object.assign(Object.create(T),{});
  if(Ed.tool) Ed.endTool(true); // switching tools discards the old tool first: its exit() clears its overlay (crop frame, Konva stage), otherwise it stays drawn on the photo with no way to dismiss it from the new tool's bar
  Ed.tool=t; Ed.display=null;
  $('#edTop').classList.add('hidden'); $('#toolTop').classList.remove('hidden'); $('#tTitle').textContent=T.name;
  $('#tUndo').classList.toggle('hidden',!T.undo); $('#tRedo').classList.toggle('hidden',!T.undo);
  $('#edStrip').classList.add('hidden'); const p=$('#edPanel'); p.innerHTML=''; p.classList.add('on');
  try{ await (t.enter&&t.enter(p)); }catch(e){ console.warn(e); toast('Tool error: '+e.message); Ed.endTool(); return; }
  fillIcons(p); Ed.updToolUndo(); Ed.draw();
};
Ed.updToolUndo=function(){ const t=Ed.tool; if(!t||!t.undo) return; const [u,r]=t.canUndo?t.canUndo():[true,true]; $('#tUndo').disabled=!u; $('#tRedo').disabled=!r; };
Ed.endTool=function(silent){
  const t=Ed.tool; Ed.tool=null; t&&t.exit&&t.exit(); Ed.display=null; Ed.hint(''); Ed.view={z:1,px:0,py:0};
  $('#edTop').classList.remove('hidden'); $('#toolTop').classList.add('hidden'); $('#edStrip').classList.remove('hidden'); const p=$('#edPanel'); p.classList.remove('on'); p.innerHTML='';
  Ed.ptrs.clear(); if(!silent) Ed.draw();
};
Ed.applyTool=async function(){ const t=Ed.tool; let op=null;
  await withBusy('Applying…',async()=>{ op=await t.apply(); });
  if(op===false) return; // tool wants to stay open (multi-step)
  Ed.endTool(); if(op) Ed.commit(op); };
Ed.save=async function(){ if(!Ed.srcFull) return;
  await withBusy('Rendering full resolution…',async()=>{ const ops=Ed.ops(); const c=runOps(Ed.srcFull,ops); const alpha=ops.some(o=>o.t==='cutout'&&o.bg&&o.bg.mode==='none');
    await Exporter.open(c,{alpha}); Ed.savedOps=ops; }); };
/* generic two-finger view zoom/pan for paint tools */
function pinchStart(ptrs){ const [a,b]=[...ptrs.values()]; return {a:{...a},b:{...b},v:{...Ed.view}}; }
function pinchMove(ps, ptrs){ const [a,b]=[...ptrs.values()]; if(!a||!b) return;
  const d0=Math.hypot(ps.b.x-ps.a.x,ps.b.y-ps.a.y)||1, d1=Math.hypot(b.x-a.x,b.y-a.y)||1; const z=clamp(ps.v.z*d1/d0,1,12);
  const c0={x:(ps.a.x+ps.b.x)/2,y:(ps.a.y+ps.b.y)/2}, c1={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  // keep the image point under the initial centroid under the new centroid
  Ed.view={...ps.v}; const R0=Ed.rect(); const ip=Ed.toImg(c0,R0);
  Ed.view.z=z; Ed.view.px=0; Ed.view.py=0; const R1=Ed.rect(); Ed.view.px=c1.x-(R1.x+ip.x*R1.s); Ed.view.py=c1.y-(R1.y+ip.y*R1.s); Ed.draw(); }

/* ---------------- tools ---------------- */
const CropTool={ id:'crop', name:'Crop', icon:'crop',
  async enter(p){ this.angle=0;
    const blob=await new Promise(r=>Ed.cur.toBlob(r,'image/png')); this.url=URL.createObjectURL(blob);
    const wrap=h('div',{style:'position:absolute;inset:0;background:#0a0a0c;z-index:2;padding:14px'}); const img=h('img',{src:this.url,style:'display:block;max-width:100%'}); wrap.append(img); Ed.stage.append(wrap); this.wrap=wrap;
    await new Promise(r=>{ img.onload=r; if(img.complete) r(); });
    this.cropper=new Cropper(img,{viewMode:1,autoCropArea:1,background:false,guides:true,center:true,movable:false,zoomable:true,rotatable:false,scalable:false,toggleDragModeOnDblclick:false,dragMode:'none',minCropBoxWidth:30,minCropBoxHeight:30,
      cropstart:()=>this._onCropStart(), crop:()=>this._onCrop(), cropend:()=>this._onCropEnd()});
    /* Remember the fit ratio from when Crop opened — Fit restores exactly this. */
    const cv0=this.cropper.getCanvasData();
    this._fitRatio=cv0&&cv0.naturalWidth?cv0.width/cv0.naturalWidth:1;
    /* Zoom in ONCE on open so the crop area is close up from the start. */
    this._openZoomT=setTimeout(()=>this.zoomToCropBox(),60);
    const rats=[['Free',NaN],['Original',Ed.cur.width/Ed.cur.height],['IG Post 1:1',1],['IG Portrait 4:5',4/5],['Story / TikTok 9:16',9/16],['FB Cover',820/312],['YouTube 16:9',16/9],['3:4',3/4],['4:3',4/3]];
    const row=h('div',{class:'row scroll'}); rats.forEach(([n,r],i)=>{ const c=chip(n,{sel:i===0,onclick:()=>{ selectIn(row,c); this.cropper.setAspectRatio(r); }}); row.append(c); }); p.append(row);
    this._ratioRow=row; /* Fit needs to mark the Original chip (see fitFullPhoto) */
    const fitRow=h('div',{class:'row'});
    fitRow.append(chip('Fit full photo',{icon:'fit',onclick:()=>this.fitFullPhoto()}));
    p.append(fitRow);
    let pend=null;
    p.append(slider('Straighten',-45,45,0,v=>{ this.angle=v; clearTimeout(pend); pend=setTimeout(()=>this.straighten(),120); },null,v=>v+'°'));
    p.append(h('div',{class:'meta'},'Drag the corners or edges · drag inside to move · zooms in once on open · Fit shows the full photo'));
  },
  /* Crop zoom — zoom in ONCE and then hold still. The v6 behaviour re-zoomed
     on every drag change (debounced crop event + cropend), so the view kept
     jumping under the owner's finger while dragging — worse than no zoom.
     Now:
     - _onCrop (during a drag) does nothing: the view never moves while a
       handle/edge is being dragged or the box is being moved.
     - _onCropStart records the box at drag start; _onCropEnd re-zooms only
       if the box changed a lot: size changed by more than 25%, or the box
       moved mostly out of view (less than half of it visible).
     - fitFullPhoto() is the way back: aspect to the photo's own, crop box to
       the fit-size full photo FIRST (so Cropper's viewMode-1 min-canvas
       clamp cannot undo the zoom), then zoom out to the fit ratio from when
       Crop opened, so he is never stuck zoomed in.
     Cropper fires a `crop` event for our own zoomTo too, so _zooming guards
     the loop, and _onCropEnd ignores a release that our own zoom caused. */
  _onCrop(){ /* hold still during a drag — never re-zoom under a drag */ clearTimeout(this._cropZoomT); },
  _onCropStart(){ const cp=this.cropper; this._dragBox=cp?{...cp.getCropBoxData()}:null; },
  _onCropEnd(){ clearTimeout(this._cropZoomT); if(this._zooming) return;
    const cp=this.cropper, start=this._dragBox; this._dragBox=null;
    if(!cp||!start||!start.width) return;
    const box=cp.getCropBoxData(); if(!box||!box.width) return;
    const sizeCh=Math.max(Math.abs(box.width/start.width-1), Math.abs(box.height/start.height-1));
    const cont=cp.getContainerData();
    let outOfView=false;
    if(cont){ const ox=Math.max(0,Math.min(box.left+box.width,cont.width)-Math.max(box.left,0));
      const oy=Math.max(0,Math.min(box.top+box.height,cont.height)-Math.max(box.top,0));
      outOfView=(ox*oy)<0.5*box.width*box.height; }
    if(sizeCh>0.25||outOfView) this.zoomToCropBox();
  },
  /* Fit full photo — the way back. Two things conspired to break it in v8:
     (a) Cropper (viewMode 1) clamps the canvas to no SMALLER than the crop
     box (limitCanvas derives minCanvasWidth/Height from the box, re-derived
     after every box render). Zooming out while the old zoomed-in box — often
     taller/wider than the fit canvas — was still in place was silently
     undone by renderCanvas, so the view stayed zoomed in after Fit.
     (b) Fit never touched the crop box or the aspect at all, so a Free/9:16
     box could not be the full photo even if the zoom had applied.
     Fix order matters, and it is this order:
     1. aspect back to the photo's own (Original) — a narrow aspect can never
        hold the full photo. Original stays aspect-only; Fit is aspect + box
        + zoom-out, and marks the Original chip so the row stays honest.
     2. shrink the crop box to the fit-size full photo FIRST. That re-derives
        the min canvas to the fit size, so the zoom in step 3 is no longer
        clamped. (The box may itself be clamped by stale limits if the canvas
        was panned far — harmless: any shrink lowers the min canvas, and
        step 4 re-asserts the exact box after the zoom.)
     3. zoom the view back out to the fit ratio.
     4. assert the exact fit box once more, now that the zoom has refreshed
        the box limits.
     The fit ratio is the open-time capture when sane, else recomputed live
     from the container — so a stale capture (or a straighten that changed
     the image size) can never zoom to the natural size instead of the fit. */
  fitFullPhoto(){
    const cp=this.cropper; if(!cp||this._zooming) return;
    const cont=cp.getContainerData(), cv=cp.getCanvasData();
    if(!cont||!cv||!cv.naturalWidth) return;
    const liveFit=Math.min(cont.width/cv.naturalWidth, cont.height/cv.naturalHeight);
    const target=(this._fitRatio>0&&this._fitRatio<=liveFit*1.02)?this._fitRatio:liveFit;
    const fitW=cv.naturalWidth*target, fitH=cv.naturalHeight*target;
    const box={left:(cont.width-fitW)/2, top:(cont.height-fitH)/2, width:fitW, height:fitH};
    const native=cv.naturalWidth/cv.naturalHeight;
    cp.setAspectRatio(native);
    if(this._ratioRow){ const oc=this._ratioRow.querySelector('[data-k="Original"]'); if(oc) selectIn(this._ratioRow,oc); }
    cp.setCropBoxData(box);
    const cur=cv.width/cv.naturalWidth;
    if(cur>target*1.03){
      this._zooming=true;
      cp.zoomTo(target,{x:cont.width/2, y:cont.height/2});
      setTimeout(()=>{ this._zooming=false; },400);
    }
    cp.setCropBoxData(box);
  },
  zoomToCropBox(){
    const cp=this.cropper; if(!cp||this._zooming) return;
    const cont=cp.getContainerData(), box=cp.getCropBoxData(), cv=cp.getCanvasData();
    if(!cont||!cont.width||!box||!box.width||!cv||!cv.naturalWidth) return;
    const fill=0.9; /* crop box should fill ~90% of the limiting container side */
    const cur=Math.min(box.width/cont.width, box.height/cont.height);
    if(cur>=fill) return; /* already close up — never zoom out */
    const curRatio=cv.width/cv.naturalWidth;
    const target=Math.min(curRatio*(fill/cur), 12); /* cap the zoom */
    if(target<=curRatio*1.03) return; /* negligible change — avoid jitter */
    this._zooming=true;
    cp.zoomTo(target,{x:box.left+box.width/2, y:box.top+box.height/2});
    setTimeout(()=>{ this._zooming=false; },400);
  },
  async straighten(){ const c=this.angle?opRotate(Ed.cur,{q:0,angle:this.angle}):Ed.cur; const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9)); const old=this.url; this.url=URL.createObjectURL(blob); this.cropper.replace(this.url,true); setTimeout(()=>URL.revokeObjectURL(old),1000); },
  apply(){ const d=this.cropper.getData(true); const iw=Ed.cur.width, ih=Ed.cur.height; const r={x:clamp(d.x/iw,0,1),y:clamp(d.y/ih,0,1),w:clamp(d.width/iw,0,1),h:clamp(d.height/ih,0,1)};
    const ops=[]; if(this.angle) ops.push({t:'rot',q:0,fh:false,fv:false,angle:this.angle});
    if(!(r.x<0.001&&r.y<0.001&&r.w>0.999&&r.h>0.999)) ops.push({t:'crop',...r}); return ops.length?ops:null; },
  exit(){ clearTimeout(this._cropZoomT); clearTimeout(this._openZoomT); this._zooming=false; this._dragBox=null; this.cropper&&this.cropper.destroy(); this.wrap&&this.wrap.remove(); URL.revokeObjectURL(this.url); },
};
const RotateTool={ id:'rotate', name:'Rotate', icon:'rotate',
  enter(p){ this.s={q:0,fh:false,fv:false,angle:0}; const upd=()=>{ Ed.display=opRotate(Ed.cur,this.s); Ed.draw(); };
    this.disp=()=>this.s.q%2?null:Ed.display;
    const row=h('div',{class:'row scroll'},
      chip('Left',{icon:'rotL',onclick:()=>{ this.s.q=(this.s.q+3)%4; upd(); }}), chip('Right',{icon:'rotR',onclick:()=>{ this.s.q=(this.s.q+1)%4; upd(); }}),
      chip('Flip ↔',{icon:'flipH',onclick:()=>{ this.s.q%2?this.s.fv=!this.s.fv:this.s.fh=!this.s.fh; upd(); }}), chip('Flip ↕',{icon:'flipV',onclick:()=>{ this.s.q%2?this.s.fh=!this.s.fh:this.s.fv=!this.s.fv; upd(); }}));
    let pend=0; p.append(row, slider('Straighten',-45,45,0,v=>{ this.s.angle=v; this.grid=true; if(!pend){ pend=requestAnimationFrame(()=>{ pend=0; upd(); }); } },()=>{ this.grid=false; Ed.draw(); },v=>v+'°'));
  },
  paint(x,R){ const d=Ed.display||Ed.cur; const R2=Ed.rect(d); checker(x,R2.x,R2.y,R2.w,R2.h); x.drawImage(d,R2.x,R2.y,R2.w,R2.h);
    if(this.grid){ x.strokeStyle='rgba(255,255,255,.5)'; x.lineWidth=1; for(let i=1;i<6;i++){ x.beginPath(); x.moveTo(R2.x+R2.w*i/6,R2.y); x.lineTo(R2.x+R2.w*i/6,R2.y+R2.h); x.moveTo(R2.x,R2.y+R2.h*i/6); x.lineTo(R2.x+R2.w,R2.y+R2.h*i/6); x.stroke(); } } },
  apply(){ const s=this.s; if(!s.q&&!s.fh&&!s.fv&&!s.angle) return null; return {t:'rot',...s}; },
};
const FxTool={ id:'fx', name:'Effects', icon:'fx',
  enter(p){ this.id='none'; this.amt=100; this.cache={};
    const thumbSrc=(()=>{ const s=Math.min(Ed.cur.width,Ed.cur.height); const c=cnv(140,140); c.getContext('2d').drawImage(Ed.cur,(Ed.cur.width-s)/2,(Ed.cur.height-s)/2,s,s,0,0,140,140); return c; })();
    const row=h('div',{class:'thumbs'});
    FILTERS.forEach(f=>{ const tc=applyFilter(thumbSrc,f.id,1); const t=h('button',{type:'button',class:'th'+(f.id==='none'?' sel':''),'data-f':f.id,'aria-label':'Filter '+f.name,'aria-pressed':f.id==='none'?'true':'false'}); const cc=tc===thumbSrc?cloneC(thumbSrc):tc; cc.setAttribute('aria-hidden','true'); t.append(cc, h('span',{},f.name)); t.onclick=()=>{ selectIn(row,t); row.querySelectorAll('.th').forEach(x=>x.setAttribute('aria-pressed',x===t?'true':'false')); this.pick(f.id); }; row.append(t); });
    this.sl=slider('Intensity',0,100,100,v=>{ this.amt=v; this.mix(); }); p.append(row,this.sl);
  },
  pick(id){ this.id=id; if(id==='none'){ Ed.display=null; Ed.draw(); return; } if(!this.cache[id]) this.cache[id]=applyFilter(Ed.cur,id,1); this.mix(); },
  mix(){ if(this.id==='none') return; Ed.display=mixCanvas(Ed.cur,this.cache[this.id],this.amt/100); Ed.draw(); },
  apply(){ return this.id==='none'||!this.amt?null:{t:'filter',id:this.id,amt:this.amt/100}; },
};
const AdjustTool={ id:'adjust', name:'Adjust', icon:'adjust',
  enter(p){ this.a={}; this.k='bright'; this.proxy=scaledCopy(Ed.cur,700);
    const row=h('div',{class:'row scroll'}); const chips={};
    ADJ.forEach((A,i)=>{ const c=chip(A.n,{sel:i===0,onclick:()=>{ selectIn(row,c); this.k=A.k; this.sl.querySelector('label').textContent=A.n; this.sl.input.min=A.min===0?0:-100; this.sl.set(this.a[A.k]||0); }}); chips[A.k]=c; row.append(c); });
    let pend=0;
    this.sl=slider('Brightness',-100,100,0,v=>{ this.a[this.k]=v; chips[this.k].classList.toggle('dot',!!v); if(!pend) pend=requestAnimationFrame(()=>{ pend=0; Ed.display=applyAdjust(this.proxy,this.a); Ed.draw(); }); },
      ()=>{ Ed.display=applyAdjust(Ed.cur,this.a); Ed.draw(); });
    const setAll=(a)=>{ this.a=a; Object.entries(chips).forEach(([k,c])=>c.classList.toggle('dot',!!a[k])); this.sl.set(this.a[this.k]||0); Ed.display=Object.keys(a).length?applyAdjust(Ed.cur,this.a):null; Ed.draw(); };
    const pre=h('div',{class:'row scroll'},
      chip('Auto',{icon:'magic',key:'auto',onclick:()=>{ selectIn(pre,pre.querySelector('[data-k=auto]')); setAll({...autoLevels(this.proxy),sat:8}); }}),
      chip('B&W',{key:'bw',onclick:()=>{ selectIn(pre,pre.querySelector('[data-k=bw]')); setAll({sat:-100,contrast:18,sharp:15}); }}),
      chip('Pop',{key:'pop',onclick:()=>{ selectIn(pre,pre.querySelector('[data-k=pop]')); setAll({sat:35,contrast:20,sharp:25,vig:15}); }}),
      chip('Warm',{key:'warm',onclick:()=>{ selectIn(pre,pre.querySelector('[data-k=warm]')); setAll({warm:35,sat:10,hl:-10}); }}),
      chip('Cool',{key:'cool',onclick:()=>{ selectIn(pre,pre.querySelector('[data-k=cool]')); setAll({warm:-35,tint:5}); }}),
      chip('Reset',{icon:'reset',key:'reset',onclick:()=>{ selectIn(pre,null); setAll({}); }}));
    p.append(pre,row,this.sl);
  },
  apply(){ const a={...this.a}; return Object.entries(a).some(([k,v])=>v&&!(k==='lo'&&v===0)&&!(k==='hi'&&v===255))?{t:'adjust',a}:null; },
};
const BorderTool={ id:'border', name:'Border', icon:'border',
  enter(p){ this.s={size:.04,color:'#ffffff'}; const upd=()=>{ Ed.display=this.s.size>0?opBorder(Ed.cur,this.s):null; Ed.draw(); }; upd();
    p.append(slider('Size',0,30,4,v=>{ this.s.size=v/100; upd(); }), swatchRow('#ffffff',c=>{ this.s.color=c; upd(); })); },
  paint(x,R){ const d=Ed.display||Ed.cur; const R2=Ed.rect(d); x.drawImage(d,R2.x,R2.y,R2.w,R2.h); },
  apply(){ return this.s.size>0?{t:'border',...this.s}:null; },
};
const FitTool={ id:'fit', name:'Fit', icon:'fit',
  enter(p){ this.s={ratio:1,bg:'blur',blur:50,color:'#ffffff',pad:0}; const upd=()=>{ Ed.display=opFit(Ed.cur,this.s); Ed.draw(); }; upd();
    const rr=h('div',{class:'row scroll'}); [['1:1',1],['4:5',.8],['9:16',9/16],['16:9',16/9],['3:4',.75]].forEach(([n,r],i)=>{ const c=chip(n,{sel:!i,onclick:()=>{ selectIn(rr,c); this.s.ratio=r; upd(); }}); rr.append(c); });
    const sw=swatchRow('',c=>{ this.s.bg='color'; this.s.color=c; selectIn(bb,null); upd(); });
    const bb=h('div',{class:'row'}); const bc=chip('Blur background',{sel:true,onclick:()=>{ this.s.bg='blur'; selectIn(bb,bc); selectIn(sw,null); upd(); }}); bb.append(bc);
    p.append(rr,bb,sw,slider('Blur',5,100,50,v=>{ this.s.blur=v; if(this.s.bg==='blur') upd(); }),slider('Padding',0,40,0,v=>{ this.s.pad=v/100; upd(); },null,v=>v+'%')); },
  paint(x,R){ const d=Ed.display||Ed.cur; const R2=Ed.rect(d); x.drawImage(d,R2.x,R2.y,R2.w,R2.h); },
  apply(){ return {t:'fit',...this.s}; },
};
/* ---------- brush tools (Draw, Cutout) share pointer logic ---------- */
const BrushMixin={
  brushDown(p,ptrs){ if(this.panMode&&ptrs.size===1){ this.panS={x:p.x,y:p.y,px:Ed.view.px,py:Ed.view.py}; return; }
    if(ptrs.size>=2){ this.panS=null; this.cancelStroke(); this.pz=pinchStart(ptrs); this.stroking=false; return; }
    if(this.pz) return; this.stroking=true; this.fp=p; this.beginStroke(this.brushPt(p)); },
  brushMove(p,ptrs){ if(this.panS&&!this.pz){ Ed.view.px=this.panS.px+p.x-this.panS.x; Ed.view.py=this.panS.py+p.y-this.panS.y; Ed.draw(); return; }
    if(this.pz){ if(ptrs.size>=2) pinchMove(this.pz,ptrs); return; } if(!this.stroking) return; this.fp=p; this.extendStroke(this.brushPt(p)); },
  brushUp(p,ptrs,cancel){ if(this.panS){ if(!ptrs.size) this.panS=null; return; }
    if(this.pz){ if(ptrs.size===0) this.pz=null; return; } if(this.stroking){ this.stroking=false; this.fp=null; this.endStroke(); Ed.draw(); } },  // pointercancel (e.g. browser took the gesture) keeps what was painted
  brushPt(p){ const off=this.offset&&p.type!=='mouse'?{x:0,y:-70}:{x:0,y:0}; const q={x:p.x+off.x,y:p.y+off.y}; const ip=Ed.toImg(q); return {sx:q.x,sy:q.y,ix:ip.x,iy:ip.y}; },
  loupe(x,R){ if(!this.stroking||!this.fp||this.fp.type==='mouse') return;
    // Picsart-style magnifier box: a close-up of the brush area, following
    // the finger while you work. Samples the screen (so it shows the mask /
    // strokes as they really are) at 2.5x; the view zoom is already in the
    // screen, so zoomed-in work shows a true close-up.
    const bp=this.brushPt(this.fp); const MAG=2.5, BW=176, BH=124;
    const top = bp.sy < BH+48; // brush near the top: put the box at the bottom
    const L={x:(Ed.sw-BW)/2, y: top ? Ed.sh-BH-12 : 12};
    const lc=this._lc||(this._lc=cnv(1,1)); lc.width=Math.round(BW*Ed.dpr); lc.height=Math.round(BH*Ed.dpr);
    const lx=lc.getContext('2d');
    const sw=BW/MAG, sh=BH/MAG;
    lx.drawImage(Ed.canvas,(bp.sx-sw/2)*Ed.dpr,(bp.sy-sh/2)*Ed.dpr,sw*Ed.dpr,sh*Ed.dpr,0,0,lc.width,lc.height);
    const rr=(a,b,w,h,r)=>{ a.beginPath(); a.moveTo(b+r,h); a.arcTo(b+w,h,b+w,h+r,r); a.arcTo(b+w,h+r,b,h+r,r); a.arcTo(b,h+r,b,h,r,r); a.arcTo(b,h,b+w,h,r); a.closePath(); };
    x.save(); rr(x,L.x,L.y,BW,BH,14); x.clip();
    x.fillStyle='#000'; x.fillRect(L.x,L.y,BW,BH);
    x.drawImage(lc,L.x,L.y,BW,BH);
    // brush-size ring + crosshair at the centre of the close-up
    const r=this.brushR?this.brushR()*MAG:4;
    x.strokeStyle='#fff'; x.lineWidth=2; x.beginPath(); x.arc(L.x+BW/2,L.y+BH/2,Math.max(3,r),0,7); x.stroke();
    x.strokeStyle='#ffffff88'; x.lineWidth=1; x.beginPath(); x.moveTo(L.x+BW/2-6,L.y+BH/2); x.lineTo(L.x+BW/2+6,L.y+BH/2); x.moveTo(L.x+BW/2,L.y+BH/2-6); x.lineTo(L.x+BW/2,L.y+BH/2+6); x.stroke();
    x.restore();
    rr(x,L.x,L.y,BW,BH,14); x.strokeStyle='#f2f2f5'; x.lineWidth=2; x.stroke();
    x.fillStyle='#f2f2f5'; x.font='600 11px "Atkinson Hyperlegible Mono",monospace'; x.textAlign='right';
    x.fillText('×'+(MAG*Ed.view.z).toFixed(1), L.x+BW-8, L.y+BH-8);
  },
  panChip(){ return chip('Move view',{icon:'swap',key:'pan',onclick:e=>{ this.panMode=!this.panMode; e.currentTarget.classList.toggle('sel',this.panMode); }}); },
  zoomChips(){ return [chip('Zoom +',{icon:'plus',onclick:()=>{ Ed.view.z=clamp(Ed.view.z*1.5,1,12); Ed.draw(); }}), this.panChip(), chip('Fit view',{icon:'zoomfit',onclick:()=>{ Ed.view={z:1,px:0,py:0}; Ed.draw(); }})]; },
  brushCursor(x){ if(this.panMode) return; const fp=this.stroking?this.fp:Ed.hover; if(!fp) return; const bp=this.brushPt(fp); x.strokeStyle='#fff'; x.lineWidth=1.5; x.setLineDash([4,3]); x.beginPath(); x.arc(bp.sx,bp.sy,Math.max(3,this.brushR?this.brushR():4),0,7); x.stroke(); x.setLineDash([]);
    if(this.offset&&fp.type!=='mouse'){ x.strokeStyle='#ffffff88'; x.beginPath(); x.moveTo(fp.x,fp.y); x.lineTo(bp.sx,bp.sy); x.stroke(); } },
};
const DrawTool=Object.assign({ id:'draw', name:'Draw', icon:'brush', undo:true, zoomable:true, hoverCursor:true,
  canUndo(){ return [this.strokes.length>0,this.redoS.length>0]; },
  enter(p){ this.strokes=[]; this.redoS=[]; this.mode='paint'; this.color='#f2f2f5'; this.size=18; this.opac=100; this.hard=100; this.offset=false;
    this.W=Ed.cur.width; this.H=Ed.cur.height; this.layer=cnv(this.W,this.H); this.sc=cnv(this.W,this.H);
    const seg=h('div',{class:'seg'}); [['paint','Brush'],['erase','Eraser']].forEach(([m,n])=>{ const b=h('button',{class:m==='paint'?'sel':''},n); b.onclick=()=>{ selectIn(seg,b); this.mode=m; }; seg.append(b); });
    p.append(seg, swatchRow(this.color,c=>{ this.color=c; this.mode='paint'; selectIn(seg,seg.firstChild); }),
      slider('Size',2,120,this.size,v=>this.size=v), slider('Opacity',5,100,100,v=>this.opac=v,null,v=>v+'%'), slider('Hardness',0,100,100,v=>this.hard=v,null,v=>v+'%'),
      h('div',{class:'row scroll'}, chip('Offset',{icon:'target',onclick:e=>{ this.offset=!this.offset; e.currentTarget.classList.toggle('sel',this.offset); }}), ...this.zoomChips()),
      h('div',{class:'meta'},'One finger draws · two fingers (or mouse wheel) zoom'));
  },
  brushR(){ return this.size/2; },
  beginStroke(bp){ const R=Ed.rect(); this.st={pts:[[bp.ix/this.W,bp.iy/this.H]],size:this.size/R.s/this.W,hard:this.hard/100,color:this.color,opacity:this.opac/100,mode:this.mode};
    this.sx=this.sc.getContext('2d'); this.sx.clearRect(0,0,this.W,this.H); this.stampFrom(0); Ed.draw(); },
  stampFrom(i){ const pts=this.st.pts.map(q=>[q[0]*this.W,q[1]*this.H]); stampStroke(this.sx,pts,Math.max(.5,this.st.size*this.W/2),this.st.hard,this.st.mode==='erase'?'#ffffff':this.st.color,i); },
  extendStroke(bp){ this.st.pts.push([bp.ix/this.W,bp.iy/this.H]); this.stampFrom(this.st.pts.length-1); Ed.draw(); },
  cancelStroke(){ this.st=null; this.stroking=false; this.sc.getContext('2d').clearRect(0,0,this.W,this.H); Ed.draw(); },
  endStroke(){ if(!this.st) return; this.strokes.push(this.st); this.redoS=[]; this.bake(this.st); this.st=null; this.sc.getContext('2d').clearRect(0,0,this.W,this.H); },
  bake(s){ const lx=this.layer.getContext('2d'); lx.save(); lx.globalAlpha=s.opacity; lx.globalCompositeOperation=s.mode==='erase'?'destination-out':'source-over'; lx.drawImage(this.sc,0,0); lx.restore(); },
  rebuild(){ this.layer=renderStrokesLayer(this.strokes,this.W,this.H); Ed.draw(); },
  undo(){ if(this.strokes.length){ this.redoS.push(this.strokes.pop()); this.rebuild(); } }, redo(){ if(this.redoS.length){ this.strokes.push(this.redoS.pop()); this.rebuild(); } },
  down(p,ps){ this.brushDown(p,ps); }, move(p,ps){ this.brushMove(p,ps); }, up(p,ps,c){ this.brushUp(p,ps,c); },
  paint(x,R){ checker(x,R.x,R.y,R.w,R.h); x.drawImage(Ed.cur,R.x,R.y,R.w,R.h);
    if(this.st&&this.st.mode==='erase'){ const t=cloneC(this.layer),tx=t.getContext('2d'); tx.globalAlpha=this.st.opacity; tx.globalCompositeOperation='destination-out'; tx.drawImage(this.sc,0,0); x.drawImage(t,R.x,R.y,R.w,R.h); }
    else { x.drawImage(this.layer,R.x,R.y,R.w,R.h); if(this.st){ x.globalAlpha=this.st.opacity; x.drawImage(this.sc,R.x,R.y,R.w,R.h); x.globalAlpha=1; } } },
  overlay(x,R){ this.brushCursor(x); this.loupe(x,R); },
  apply(){ return this.strokes.length?{t:'draw',strokes:this.strokes.slice()}:null; },
},BrushMixin);

/* ---------- Clone stamp (mobile): tap to set the source, tap elsewhere to paint it ---------- */
const CloneTool=Object.assign({ id:'clone', name:'Clone', icon:'clone', undo:true, zoomable:true, hoverCursor:true, mobileOnly:true,
  canUndo(){ return [this.strokes.length>0,this.redoS.length>0]; },
  enter(p){ this.strokes=[]; this.redoS=[]; this.src=null; this.pickSrc=false; this.size=40; this.hard=80; this.opac=100; this.offset=false;
    this.W=Ed.cur.width; this.H=Ed.cur.height; this.layer=cnv(this.W,this.H); this.sc=cnv(this.W,this.H); this.tmp=cnv(this.W,this.H);
    const setBtn=chip('Set source',{icon:'target',sel:true,onclick:()=>{ this.src=null; this.pickSrc=true; selectIn(p,setBtn); Ed.hint('Tap the photo to set the source point'); Ed.draw(); }});
    p.append(h('div',{class:'row scroll'}, setBtn),
      slider('Size',2,200,this.size,v=>this.size=v), slider('Hardness',0,100,this.hard,v=>this.hard=v,null,v=>v+'%'), slider('Opacity',5,100,this.opac,v=>this.opac=v,null,v=>v+'%'),
      h('div',{class:'row scroll'}, ...this.zoomChips()),
      h('div',{class:'meta'},'Tap the photo to set the source, then drag somewhere else to paint the clone. Tap Set source to pick a new spot.'));
    Ed.hint('Tap the photo to set the source point');
  },
  brushR(){ return this.size/2; },
  // the source follows the brush while a stroke runs (aligned clone)
  srcAt(){ if(this.st&&this.pts){ const q=this.pts[this.pts.length-1]; return {ix:q[0]-this.st.dx*this.W, iy:q[1]-this.st.dy*this.H}; } return this.src; },
  down(p,ps){ if(!this.src||this.pickSrc){ this.src=this.brushPt(p); this.pickSrc=false; Ed.hint('Source set — drag somewhere else to paint the clone'); Ed.draw(); return; } this.brushDown(p,ps); },
  move(p,ps){ this.brushMove(p,ps); }, up(p,ps,c){ this.brushUp(p,ps,c); },
  beginStroke(bp){ if(!this.src) return; const R=Ed.rect();
    this.st={pts:[[bp.ix/this.W,bp.iy/this.H]], dx:(bp.ix-this.src.ix)/this.W, dy:(bp.iy-this.src.iy)/this.H,
      size:this.size/R.s/this.W, hard:this.hard/100, opacity:this.opac/100, mode:'paint'};
    this._base=this.baseImage(); // the image as it stands (earlier strokes included); fixed for this stroke
    this.sx=this.sc.getContext('2d'); this.sx.clearRect(0,0,this.W,this.H); this.stampFrom(0); Ed.draw(); },
  stampFrom(i){ const pts=this.st.pts.map(q=>[q[0]*this.W,q[1]*this.H]); stampStroke(this.sx,pts,Math.max(.5,this.st.size*this.W/2),this.st.hard,'#ffffff',i); },
  extendStroke(bp){ this.st.pts.push([bp.ix/this.W,bp.iy/this.H]); this.stampFrom(this.st.pts.length-1); Ed.draw(); },
  cancelStroke(){ this.st=null; this.stroking=false; this.sc.getContext('2d').clearRect(0,0,this.W,this.H); Ed.draw(); },
  endStroke(){ if(!this.st) return; this.strokes.push(this.st); this.redoS=[]; this.bake(this.st,this.sc); this.st=null; this.sc.getContext('2d').clearRect(0,0,this.W,this.H); },
  baseImage(){ const c=cnv(this.W,this.H); const x=c.getContext('2d'); x.drawImage(Ed.cur,0,0); x.drawImage(this.layer,0,0); return c; },
  bake(s, dab){ // one stroke's pixels: the image as it stands, shifted by the stroke offset, masked by the dab shape
    const base=this.baseImage();
    const sh=cnv(this.W,this.H), shx=sh.getContext('2d');
    shx.drawImage(base, s.dx*this.W, s.dy*this.H);
    shx.globalCompositeOperation='destination-in'; shx.drawImage(dab,0,0);
    const lx=this.layer.getContext('2d'); lx.save(); lx.globalAlpha=s.opacity; lx.drawImage(sh,0,0); lx.restore(); },
  rebuild(){ this.layer=cnv(this.W,this.H); const dab=cnv(this.W,this.H);
    for(const s of this.strokes){ const dx=dab.getContext('2d'); dx.clearRect(0,0,this.W,this.H);
      const pts=s.pts.map(q=>[q[0]*this.W,q[1]*this.H]);
      stampStroke(dx,pts,Math.max(.5,s.size*this.W/2),s.hard,'#ffffff');
      this.bake(s,dab); }
    Ed.draw(); },
  undo(){ if(this.strokes.length){ this.redoS.push(this.strokes.pop()); this.rebuild(); } }, redo(){ if(this.redoS.length){ this.strokes.push(this.redoS.pop()); this.rebuild(); } },
  paint(x,R){ checker(x,R.x,R.y,R.w,R.h); x.drawImage(Ed.cur,R.x,R.y,R.w,R.h);
    x.drawImage(this.layer,R.x,R.y,R.w,R.h);
    if(this.st){ // in-progress stroke: the image as it stands, shifted, masked by the dab shape
      const tx=this.tmp.getContext('2d'); tx.save(); tx.globalCompositeOperation='copy'; tx.drawImage(this._base, this.st.dx*this.W, this.st.dy*this.H); tx.globalCompositeOperation='destination-in'; tx.drawImage(this.sc,0,0); tx.restore();
      x.save(); x.globalAlpha=this.st.opacity; x.drawImage(this.tmp,R.x,R.y,R.w,R.h); x.restore(); } },
  overlay(x,R){ this.brushCursor(x);
    const s=this.srcAt();
    if(s){ const sx=R.x+s.ix*R.s, sy=R.y+s.iy*R.s;
      x.strokeStyle='#fff'; x.lineWidth=2; x.beginPath(); x.arc(sx,sy,6,0,7); x.stroke();
      x.beginPath(); x.moveTo(sx-10,sy); x.lineTo(sx+10,sy); x.moveTo(sx,sy-10); x.lineTo(sx,sy+10); x.stroke();
      const fp=this.stroking?this.fp:Ed.hover;
      if(fp){ const bp=this.brushPt(fp); x.strokeStyle='#ffffff88'; x.setLineDash([4,3]); x.beginPath(); x.moveTo(bp.sx,bp.sy); x.lineTo(sx,sy); x.stroke(); x.setLineDash([]); } }
    this.loupe(x,R); },
  apply(){ return this.strokes.length?{t:'clone',strokes:this.strokes.slice()}:null; },
},BrushMixin);
