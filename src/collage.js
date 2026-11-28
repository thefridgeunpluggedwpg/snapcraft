'use strict';
/* ================= Collage ================= */
function Lrows(spec){ const r=[]; const H=1/spec.length; spec.forEach((n,j)=>{ for(let i=0;i<n;i++) r.push({x:i/n,y:j*H,w:1/n,h:H}); }); return r; }
function Lcols(spec){ return Lrows(spec).map(c=>({x:c.y,y:c.x,w:c.h,h:c.w})); }
function LbigL(n){ const r=[{x:0,y:0,w:.6,h:1}]; for(let i=0;i<n-1;i++) r.push({x:.6,y:i/(n-1),w:.4,h:1/(n-1)}); return r; }
function LbigT(n){ return LbigL(n).map(c=>({x:c.y,y:c.x,w:c.h,h:c.w})); }
function Lpoly(polys){ return polys.map(P=>{ const xs=P.map(q=>q[0]), ys=P.map(q=>q[1]); const x=Math.min(...xs), y=Math.min(...ys); return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y,poly:P}; }); }
const DIAG={
 2:[Lpoly([[[0,0],[.6,0],[.4,1],[0,1]],[[.6,0],[1,0],[1,1],[.4,1]]]), Lpoly([[[0,0],[1,0],[1,.4],[0,.6]],[[0,.6],[1,.4],[1,1],[0,1]]])],
 3:[Lpoly([[[0,0],[.4,0],[.27,1],[0,1]],[[.4,0],[.73,0],[.6,1],[.27,1]],[[.73,0],[1,0],[1,1],[.6,1]]]), Lpoly([[[0,0],[1,0],[1,.35],[0,.65]],[[0,.65],[.55,.485],[.45,1],[0,1]],[[.55,.485],[1,.35],[1,1],[.45,1]]])],
 4:[Lpoly([[[0,0],[.55,0],[.5,.5],[0,.55]],[[.55,0],[1,0],[1,.45],[.5,.5]],[[0,.55],[.5,.5],[.45,1],[0,1]],[[.5,.5],[1,.45],[1,1],[.45,1]]]), Lpoly([[[0,0],[1,0],[.5,.5]],[[1,0],[1,1],[.5,.5]],[[1,1],[0,1],[.5,.5]],[[0,1],[0,0],[.5,.5]]])],
 5:[Lpoly([[[.5,.15],[.85,.5],[.5,.85],[.15,.5]],[[0,0],[.5,0],[.5,.15],[.15,.5],[0,.5]],[[.5,0],[1,0],[1,.5],[.85,.5],[.5,.15]],[[1,.5],[1,1],[.5,1],[.5,.85],[.85,.5]],[[0,.5],[.15,.5],[.5,.85],[.5,1],[0,1]]])],
};
const LAYOUTS={
 2:[Lcols([1,1]),Lrows([1,1]),[{x:0,y:0,w:.64,h:1},{x:.64,y:0,w:.36,h:1}],[{x:0,y:0,w:1,h:.64},{x:0,y:.64,w:1,h:.36}]],
 3:[Lcols([1,1,1]),Lrows([1,1,1]),LbigL(3),LbigT(3),Lrows([1,2]),Lrows([2,1])],
 4:[Lrows([2,2]),LbigL(4),LbigT(4),Lcols([1,1,1,1]),Lrows([1,3]),Lrows([3,1])],
 5:[Lrows([2,3]),Lrows([3,2]),LbigL(5),LbigT(5),Lcols([2,3]),Lrows([1,2,2])],
 6:[Lrows([3,3]),Lrows([2,2,2]),LbigL(6),LbigT(6),Lrows([1,2,3])],
 7:[Lrows([3,4]),Lrows([2,3,2]),LbigL(7),Lrows([4,3]),Lrows([1,3,3])],
 8:[Lrows([4,4]),Lrows([2,2,2,2]),Lrows([3,2,3]),LbigT(8)],
 9:[Lrows([3,3,3]),Lrows([4,1,4]),Lrows([2,3,4]),LbigL(9)],
};
for(const k in DIAG) LAYOUTS[k].push(...DIAG[k]);
LAYOUTS[6].push(Lcols([2,4]),Lcols([1,2,3]));
LAYOUTS[8].push(Lrows([3,3,2]),Lcols([2,3,3]));
const Co={ photos:[], li:0, ratio:1, gap:12, pad:16, radius:0, bg:'#ffffff', tf:[], sel:-1, tab:'layout', ptrs:new Map() };
Co.cells=()=>(LAYOUTS[Co.photos.length]||LAYOUTS[2])[Co.li]||LAYOUTS[2][0];
Co.init=function(){
  Co.canvas=$('#coView'); Co.ctx=Co.canvas.getContext('2d'); Co.stage=$('#coStage'); new ResizeObserver(()=>Co.resize()).observe(Co.stage);
  const tabs=[['layout','Layout','layout'],['ratio','Ratio','ratio'],['border','Border','border'],['bg','Background','bg'],['photos','Photos','photo']];
  const strip=$('#coStrip'); tabs.forEach(([k,n,ic])=>{ const b=h('button',{class:'tool'+(k==='layout'?' sel':''),'data-tab':k,html:icon(ic)+'<span>'+n+'</span>'}); b.onclick=()=>{ selectIn(strip,b); Co.tab=k; Co.panel(); }; strip.append(b); });
  $('#coBack').onclick=async()=>{ if(!Co.dirty||await ask('Leave the collage?','Your collage hasn’t been saved.','Leave','Stay')) App.show('home'); };
  $('#coSave').onclick=()=>withBusy('Rendering collage…',async()=>{ await Exporter.open(Co.renderFull(),{base:'collage'}); Co.dirty=false; });
  $('#coNext').onclick=()=>withBusy('Opening in editor…',async()=>{ const c=Co.renderFull(); Ed.open(c); Ed.backTo='collage'; });
  $('#coPanel').addEventListener('click',()=>Co.dirty=true); $('#coPanel').addEventListener('input',()=>Co.dirty=true);
  Co.stage.addEventListener('wheel',e=>{ e.preventDefault(); const r=Co.stage.getBoundingClientRect(); const i=Co.hit({x:e.clientX-r.left,y:e.clientY-r.top}); if(i<0) return; Co.sel=i; Co.tf[i].z=clamp(Co.tf[i].z*Math.exp(-e.deltaY*0.0015),1,6); Co.dirty=true; Co.draw(); },{passive:false});
  const st=Co.stage; const P=e=>{ const r=st.getBoundingClientRect(); return {id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top}; };
  st.addEventListener('pointerdown',e=>{ if(e.pointerType==='mouse'&&e.button!==0) return; if(e.isPrimary!==false) Co.ptrs.clear(); try{ st.setPointerCapture(e.pointerId); }catch(_){} Co.dirty=true; const p=P(e); Co.ptrs.set(p.id,p); Co.down(p); e.preventDefault(); });
  st.addEventListener('pointermove',e=>{ if(!Co.ptrs.has(e.pointerId)) return; const p=P(e); Co.ptrs.set(p.id,p); Co.move(p); });
  const up=e=>{ Co.ptrs.delete(e.pointerId); if(Co.ptrs.size<2) Co.pz=null; if(!Co.ptrs.size) Co.drag=null; };
  st.addEventListener('pointerup',up); st.addEventListener('pointercancel',up);
};
Co.start=async function(files){
  files=files.slice(0,9); if(files.length<2){ toast('Pick at least 2 photos'); return false; }
  await withBusy('Loading photos…',async()=>{ Co.photos=[]; for(const f of files){ const full=await loadImageFile(f,2048); Co.photos.push({full,prev:scaledCopy(full,900)}); } });
  if(Co.photos.length<2) return false;
  Co.li=0; Co.dirty=true; Co.tf=Co.photos.map(()=>({z:1,u:0,v:0})); Co.sel=-1; Co.tab='layout'; selectIn($('#coStrip'),$('#coStrip [data-tab=layout]')); App.show('collage'); Co.panel(); Co.resize(); return true;
};
Co.resize=function(){ const r=Co.stage.getBoundingClientRect(); Co.dpr=Math.min(3,devicePixelRatio||1); Co.sw=r.width; Co.sh=r.height; Co.canvas.width=r.width*Co.dpr; Co.canvas.height=r.height*Co.dpr; Co.draw(); };
Co.frame=function(){ const pad=14; let w=Co.sw-2*pad, hh=w/Co.ratio; if(hh>Co.sh-2*pad){ hh=Co.sh-2*pad; w=hh*Co.ratio; } return {x:(Co.sw-w)/2,y:(Co.sh-hh)/2,w,h:hh}; };
Co.cellRects=function(W,H){ const k=Math.min(W,H)/1000; const p=Co.pad*k, g=Co.gap*k; const iw=W-2*p, ih=H-2*p;
  return Co.cells().map(c=>{ if(c.poly){ const P=c.poly.map(q=>[p+q[0]*iw,p+q[1]*ih]); const xs=P.map(q=>q[0]),ys=P.map(q=>q[1]); const x0=Math.min(...xs),y0=Math.min(...ys); return {x:x0,y:y0,w:Math.max(...xs)-x0,h:Math.max(...ys)-y0,poly:P,g}; }
    let x0=p+c.x*iw, y0=p+c.y*ih, x1=p+(c.x+c.w)*iw, y1=p+(c.y+c.h)*ih; if(c.x>0.001) x0+=g/2; if(c.y>0.001) y0+=g/2; if(c.x+c.w<0.999) x1-=g/2; if(c.y+c.h<0.999) y1-=g/2; return {x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)}; }); };
function polyPath(x,P){ x.beginPath(); P.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1])); x.closePath(); }
function cellPath(x,r,rad){ if(r.poly) polyPath(x,r.poly); else rrect(x,r.x,r.y,r.w,r.h,rad); }
function rrect(x,X,Y,W,H,r){ W=Math.max(0,W); H=Math.max(0,H); r=Math.max(0,Math.min(r,W/2,H/2)); x.beginPath(); if(x.roundRect) x.roundRect(X,Y,W,H,r); else x.rect(X,Y,W,H); }
Co.placement=function(i,img,r){ const t=Co.tf[i]; const k=Math.max(r.w/img.width,r.h/img.height)*t.z; const sw=img.width*k, sh=img.height*k;
  const mu=(sw-r.w)/2/sw, mv=(sh-r.h)/2/sh; t.u=clamp(t.u,-mu,mu); t.v=clamp(t.v,-mv,mv); return {x:r.x+r.w/2+t.u*sw-sw/2,y:r.y+r.h/2+t.v*sh-sh/2,w:sw,h:sh}; };
Co.render=function(x,W,H,prev){ x.fillStyle=Co.bg; x.fillRect(0,0,W,H); const rs=Co.cellRects(W,H); const k=Math.min(W,H)/1000;
  rs.forEach((r,i)=>{ const ph=Co.photos[i]; if(!ph) return; const img=prev?ph.prev:ph.full; const pl=Co.placement(i,img,r); x.save(); cellPath(x,r,Co.radius*k); x.clip(); x.imageSmoothingQuality='high'; x.drawImage(img,pl.x,pl.y,pl.w,pl.h); x.restore(); });
  // polygon cells: draw the spacing as background-coloured seams (rounded joins soften corners)
  rs.forEach(r=>{ if(!r.poly||r.g<=0&&Co.radius<=0) return; x.save(); polyPath(x,r.poly); x.strokeStyle=Co.bg; x.lineJoin='round'; x.lineWidth=Math.max(r.g,0)+Co.radius*k*0.25; x.stroke(); x.restore(); });
  return rs; };
Co.renderFull=function(){ const L=4096; const W=Co.ratio>=1?L:Math.round(L*Co.ratio), H=Co.ratio>=1?Math.round(L/Co.ratio):L; const c=cnv(W,H); Co.render(c.getContext('2d'),W,H,false); return c; };
Co.draw=function(){ if(Co.raf) return; Co.raf=requestAnimationFrame(()=>{ Co.raf=0; const x=Co.ctx; x.setTransform(1,0,0,1,0,0); x.fillStyle='#0a0a0c'; x.fillRect(0,0,Co.canvas.width,Co.canvas.height); if(!Co.photos.length) return;
  const F=Co.frame(); x.setTransform(Co.dpr,0,0,Co.dpr,Co.dpr*F.x,Co.dpr*F.y); const rs=Co.render(x,F.w,F.h,true); Co.rs=rs;
  if(Co.sel>=0&&rs[Co.sel]){ const r=rs[Co.sel]; x.strokeStyle='#d64dff'; x.lineWidth=3; if(r.poly){ polyPath(x,r.poly); } else rrect(x,r.x+1.5,r.y+1.5,r.w-3,r.h-3,Co.radius*Math.min(F.w,F.h)/1000); x.stroke(); } }); };
Co.hit=function(p){ const F=Co.frame(); const q={x:p.x-F.x,y:p.y-F.y}; const inPoly=(P)=>{ let c=false; for(let i=0,j=P.length-1;i<P.length;j=i++){ const [xi,yi]=P[i],[xj,yj]=P[j]; if(((yi>q.y)!==(yj>q.y))&&(q.x<(xj-xi)*(q.y-yi)/(yj-yi)+xi)) c=!c; } return c; };
  return (Co.rs||[]).findIndex(r=>r.poly?inPoly(r.poly):(q.x>=r.x&&q.x<=r.x+r.w&&q.y>=r.y&&q.y<=r.y+r.h)); };
Co.down=function(p){
  if(Co.ptrs.size===2&&Co.sel>=0){ const [a,b]=[...Co.ptrs.values()]; Co.pz={d:Math.hypot(b.x-a.x,b.y-a.y)||1,z:Co.tf[Co.sel].z,c:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},u:Co.tf[Co.sel].u,v:Co.tf[Co.sel].v}; Co.drag=null; return; }
  const i=Co.hit(p); if(i<0){ Co.sel=-1; Co.draw(); if(Co.tab==='photos') Co.panel(); return; }
  if(Co.sel!==i){ Co.sel=i; if(Co.tab==='photos') Co.panel(); } Co.drag={x:p.x,y:p.y,u:Co.tf[i].u,v:Co.tf[i].v}; Co.draw(); };
Co.move=function(p){ const i=Co.sel; if(i<0) return; const r=Co.rs[i]; const img=Co.photos[i].prev;
  if(Co.pz&&Co.ptrs.size>=2){ const [a,b]=[...Co.ptrs.values()]; const d=Math.hypot(b.x-a.x,b.y-a.y)||1; const c={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    const t=Co.tf[i]; t.z=clamp(Co.pz.z*d/Co.pz.d,1,6); const k=Math.max(r.w/img.width,r.h/img.height)*t.z; t.u=Co.pz.u+(c.x-Co.pz.c.x)/(img.width*k); t.v=Co.pz.v+(c.y-Co.pz.c.y)/(img.height*k); Co.draw(); return; }
  if(!Co.drag) return; const t=Co.tf[i]; const k=Math.max(r.w/img.width,r.h/img.height)*t.z; t.u=Co.drag.u+(p.x-Co.drag.x)/(img.width*k); t.v=Co.drag.v+(p.y-Co.drag.y)/(img.height*k); Co.draw(); };
Co.panel=function(){ const p=$('#coPanel'); p.innerHTML='';
  if(Co.tab==='layout'){ const row=h('div',{class:'thumbs'}); (LAYOUTS[Co.photos.length]||[]).forEach((L,i)=>{ const c=cnv(112,112),x=c.getContext('2d'); x.fillStyle='#2a2a33'; x.fillRect(0,0,112,112);
      L.forEach(r=>{ x.fillStyle='#d64dff'; x.globalAlpha=.85; if(r.poly){ polyPath(x,r.poly.map(q=>[8+q[0]*96,8+q[1]*96])); x.fill(); x.globalAlpha=1; x.strokeStyle='#2a2a33'; x.lineWidth=4; x.lineJoin='round'; x.stroke(); } else x.fillRect(8+r.x*96+3,8+r.y*96+3,r.w*96-6,r.h*96-6); }); const t=h('button',{type:'button',class:'th'+(i===Co.li?' sel':''),'data-layout':i,'aria-label':'Layout '+(i+1)}); t.append(c,h('span',{},(L[0].poly?'Shape ':'Grid ')+(i+1))); t.onclick=()=>{ selectIn(row,t); Co.li=i; Co.draw(); }; row.append(t); }); p.append(row); }
  if(Co.tab==='ratio'){ const row=h('div',{class:'row scroll'}); [['1:1',1],['4:5',.8],['9:16',9/16],['3:4',.75],['16:9',16/9],['4:3',4/3]].forEach(([n,r])=>{ const c=chip(n,{sel:Math.abs(Co.ratio-r)<1e-3,onclick:()=>{ selectIn(row,c); Co.ratio=r; Co.draw(); }}); row.append(c); }); p.append(row); }
  if(Co.tab==='border'){ p.append(slider('Spacing',0,60,Co.gap,v=>{ Co.gap=v; Co.draw(); }), slider('Border',0,80,Co.pad,v=>{ Co.pad=v; Co.draw(); }), slider('Corners',0,120,Co.radius,v=>{ Co.radius=v; Co.draw(); })); }
  if(Co.tab==='bg'){ p.append(swatchRow(Co.bg,c=>{ Co.bg=c; Co.draw(); })); }
  if(Co.tab==='photos'){ const row=h('div',{class:'thumbs'}); Co.photos.forEach((ph,i)=>{ const c=cnv(112,112); drawCover(c.getContext('2d'),ph.prev,0,0,112,112); const t=h('div',{class:'th'+(i===Co.sel?' sel':'')}); t.append(c,h('span',{},'#'+(i+1))); t.onclick=()=>{ Co.sel=i; Co.panel(); Co.draw(); }; row.append(t); });
    const addT=h('div',{class:'th'},h('div',{class:'box',style:'display:grid;place-items:center',html:icon('plus','width="30" height="30"')}),h('span',{},'Add')); addT.onclick=()=>Co.add(); if(Co.photos.length<9) row.append(addT);
    const s=Co.sel; p.append(row, h('div',{class:'row scroll'}, chip('Replace',{icon:'photo',onclick:()=>Co.replace()}), chip('Swap →',{icon:'swap',onclick:()=>Co.swap()}), chip('Reset zoom',{icon:'zoomfit',onclick:()=>{ if(s>=0){ Co.tf[s]={z:1,u:0,v:0}; Co.draw(); } }}), chip('Remove',{icon:'trash',onclick:()=>Co.remove()})),
      h('div',{class:'meta'},s>=0?'Drag to move the photo in its cell · pinch to zoom':'Tap a cell to select it')); }
  fillIcons(p); };
Co.add=async function(){ const fs=await pickFiles('#fileMany'); if(!fs.length) return; await withBusy('Loading…',async()=>{ for(const f of fs){ if(Co.photos.length>=9) break; const full=await loadImageFile(f,2048); Co.photos.push({full,prev:scaledCopy(full,900)}); Co.tf.push({z:1,u:0,v:0}); } Co.li=0; }); Co.panel(); Co.draw(); };
Co.replace=async function(){ const s=Co.sel; if(s<0) return toast('Tap a cell first'); const f=(await pickFiles('#fileOne'))[0]; if(!f) return; await withBusy('Loading…',async()=>{ const full=await loadImageFile(f,2048); Co.photos[s]={full,prev:scaledCopy(full,900)}; Co.tf[s]={z:1,u:0,v:0}; }); Co.panel(); Co.draw(); };
Co.swap=function(){ const s=Co.sel; if(s<0) return toast('Tap a cell first'); const n=(s+1)%Co.photos.length; [Co.photos[s],Co.photos[n]]=[Co.photos[n],Co.photos[s]]; [Co.tf[s],Co.tf[n]]=[Co.tf[n],Co.tf[s]]; Co.sel=n; Co.panel(); Co.draw(); };
Co.remove=function(){ const s=Co.sel; if(s<0) return toast('Tap a cell first'); if(Co.photos.length<=2) return toast('A collage needs at least 2 photos'); Co.photos.splice(s,1); Co.tf.splice(s,1); Co.sel=-1; Co.li=0; Co.panel(); Co.draw(); };
