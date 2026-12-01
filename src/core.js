'use strict';
/* ================= PhotoPixel core ================= */
const MAXD = 4096;           // export / full-res cap (long side)
const PREV = 1920;           // working preview cap
function isDesktop(){
  try{ return window.matchMedia('(pointer: fine) and (min-width: 900px)').matches; }
  catch(e){ return false; }
}
function syncDesktopClass(){
  const on=isDesktop();
  document.documentElement.classList.toggle('desktop', on);
  document.documentElement.classList.toggle('mobile', !on);
  return on;
}
let _canvasCap=null;
function _canvasWorks(w,h){
  try{
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    if(c.width!==w||c.height!==h) return false;
    const x=c.getContext('2d'); if(!x) return false;
    x.fillStyle='#123456'; x.fillRect(w-1,h-1,1,1);
    const p=x.getImageData(w-1,h-1,1,1).data;
    return p[0]===0x12 && p[1]===0x34 && p[2]===0x56;
  }catch(e){ return false; }
}
function detectMaxCanvas(){
  if(_canvasCap) return _canvasCap;
  let maxSide=0;
  for(const s of [32767,16384,8192,4096,2048]){ if(_canvasWorks(s,1)&&_canvasWorks(1,s)){ maxSide=s; break; } }
  if(!maxSide) maxSide=4096;
  let maxArea=0, best='';
  const tryWH=(w,h)=>{
    if(w<1||h<1||w>maxSide||h>maxSide) return false;
    if(!_canvasWorks(w,h)) return false;
    const a=w*h; if(a>maxArea){ maxArea=a; best=w+'×'+h; } return true;
  };
  if(!tryWH(16384,16384)) tryWH(8192,8192);
  tryWH(4096,4096);
  if(maxSide>16384){ tryWH(maxSide, Math.min(maxSide, Math.floor((maxArea||1)/maxSide))); }
  if(!maxArea) maxArea=Math.min(maxSide*maxSide, 4096*4096);
  // leave a little headroom so a preview and one extra buffer can exist
  const workArea=Math.floor(maxArea*0.9);
  _canvasCap={maxSide, maxArea, workArea, best};
  return _canvasCap;
}
function loadCap(){
  if(!isDesktop()) return {maxSide:MAXD, maxArea:Infinity, workArea:Infinity, maxSideName:MAXD};
  const m=detectMaxCanvas();
  return {maxSide:m.maxSide, maxArea:m.workArea, workArea:m.workArea, detectedArea:m.maxArea, best:m.best, maxSideName:m.maxSide};
}
function printSizeIn(w,h,dpi=300){ return {dpi, wIn:w/dpi, hIn:h/dpi, label:`${(w/dpi).toFixed(2)} × ${(h/dpi).toFixed(2)} in at ${dpi} DPI`}; }
const U = 1000;              // overlay design units = image width
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

/* ---------- icons (original line icons) ---------- */
const IC = {
 back:'<path d="M15 5l-7 7 7 7"/>', x:'<path d="M6 6l12 12M18 6L6 18"/>', check:'<path d="M5 12.5l4.5 4.5L19 7"/>',
 undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>',
 redo:'<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 000 11H13"/>',
 save:'<path d="M12 4v11M7 10.5l5 5 5-5M5 19h14"/>', share:'<circle cx="17" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="18.5" r="2.5"/><path d="M8.3 10.8l6.5-3.9M8.3 13.2l6.5 3.9"/>',
 photo:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.6"/>',
 camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
 collage:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M12 11h9"/>',
 sticker:'<path d="M5 4h10l4 4v10a2 2 0 01-2 2H6a2 2 0 01-2-2V5z"/><path d="M15 4v4h4"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0"/><circle cx="9.5" cy="10.5" r=".8"/><circle cx="14.5" cy="10.5" r=".8"/>',
 full:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
 install:'<path d="M12 3v11"/><path d="M8 10l4 4 4-4"/><path d="M5 18h14"/>',
 clone:'<circle cx="8.5" cy="8.5" r="3.2"/><circle cx="15.5" cy="15.5" r="3.2"/><path d="M11 11l2.6 2.6"/>',
 heal:'<path d="M8 5h3v3h3v3h-3v3H8v-3H5V8h3z"/><path d="M16 14l3 3"/><path d="M15 18h5"/>',
 layer:'<path d="M12 3l9 4.5-9 4.5L3 7.5z"/><path d="M4 12.5L12 16l8-3.5"/><path d="M4 16.5L12 20l8-3.5"/>',
 mask:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 16l16-8" fill="none"/>',
 keys:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 15h.01M11 15h2M16 15h1"/>',
 crop:'<path d="M7 3v14h14"/><path d="M3 7h14v14"/>', rotate:'<path d="M20 12a8 8 0 11-3-6.2"/><path d="M20 4v5h-5"/>',
 flipH:'<path d="M12 3v18"/><path d="M9 7L4 17h5zM15 7l5 10h-5z"/>', flipV:'<path d="M3 12h18"/><path d="M7 9L17 4v5zM7 15l10 5v-5z"/>',
 rotL:'<path d="M4 12a8 8 0 103-6.2"/><path d="M4 4v5h5"/>', rotR:'<path d="M20 12a8 8 0 11-3-6.2"/><path d="M20 4v5h-5"/>',
 fx:'<circle cx="9" cy="10" r="5.5"/><circle cx="15" cy="10" r="5.5"/><circle cx="12" cy="15" r="5.5"/>',
 adjust:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
 cutout:'<path d="M6 4a3 3 0 100 6 3 3 0 000-6zM6 14a3 3 0 100 6 3 3 0 000-6z"/><path d="M8.5 8.5L20 18M8.5 15.5L20 6"/>',
 text:'<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', brush:'<path d="M18.5 3.5l2 2-9 9-2.5.5.5-2.5z"/><path d="M8.5 15.5c-2 0-3.5 1.5-3.5 3.5 0 .6-.5 1-1 1 1.4 1 4 .8 5.6-.8 1-1 1-2.6-1.1-3.7z"/>',
 border:'<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="10" height="10"/>',
 fit:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 3v18M16 3v18" stroke-dasharray="2 2"/>',
 addphoto:'<rect x="3" y="6" width="13" height="13" rx="2"/><path d="M19 3v6M16 6h6"/><path d="M3 16l4-4 3 3 2-2 4 4"/>',
 eraser:'<path d="M14 4l6 6-9 9H6l-3-3z"/><path d="M9 9l6 6M11 19h9"/>', restore:'<path d="M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z"/>',
 lasso:'<path d="M5 9c0-3 3.5-5 7.5-5S20 6 20 9s-3.5 5-7.5 5c-1.3 0-2.5-.2-3.5-.6"/><path d="M8 13c-2 0-3 1.2-3 2.5S6.5 18 8 18s2-1 1.5-2.5S8 13 8 13zM8 18c0 1.5 1 2.5 2.5 3"/>',
 invert:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 010 16z" fill="currentColor"/>', eye:'<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 reset:'<path d="M4 12a8 8 0 108-8H8"/><path d="M10 1L7 4l3 3"/>', trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
 dup:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
 layout:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h18M10 10v11"/>', ratio:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 16h6"/>',
 bg:'<path d="M12 3a9 9 0 100 18c1 0 1.5-.7 1.5-1.5 0-1.5-1-1.6-1-3 0-1 .8-1.5 1.8-1.5H17a4 4 0 004-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
 magic:'<path d="M4 20L16 8M14 4v3M19 9h3M18 4l-2 2M12 2v0"/><path d="M17.5 13.5l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5L15.5 15.5l1.5-.5z"/>',
 swap:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>', zoomfit:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M8 11h6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>', compare:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18"/><path d="M12 5h7a2 2 0 012 2v10a2 2 0 01-2 2h-7z" fill="currentColor" opacity=".45"/>', target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
};
const icon = (n, extra='') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${IC[n]||''}</svg>`;
function fillIcons(root=document){ root.querySelectorAll('[data-i]').forEach(e=>{ if(!e.firstChild) e.innerHTML=icon(e.dataset.i); }); }

/* ---------- small UI helpers ---------- */
let toastT; function toast(msg, ms=2200){ const t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('on'),ms); }
let busyN=0; function busy(on, msg){ busyN=Math.max(0,busyN+(on?1:-1)); $('#busyMsg').textContent=msg||'Working…'; $('#busy').classList.toggle('on',busyN>0); }
async function withBusy(msg, fn){ busy(true,msg); await nextFrame(); await nextFrame(); try{ return await fn(); } catch(e){ console.warn(e); toast('Oops: '+(e&&e.message||e)); } finally{ busy(false); } }
function h(tag, attrs={}, ...kids){ const e=document.createElement(tag); for(const k in attrs){ const v=attrs[k]; if(k==='class') e.className=v; else if(k==='html') e.innerHTML=v; else if(k.startsWith('on')) e.addEventListener(k.slice(2),v); else if(k==='style') e.style.cssText=v; else if(v!==false&&v!=null) e.setAttribute(k,v===true?'':v); } for(const c of kids) if(c!=null) e.append(c); return e; }
function chip(label, opts={}){ return h('button',{class:'chip'+(opts.sel?' sel':''),onclick:opts.onclick,'data-k':opts.key||label,html:(opts.icon?icon(opts.icon):'')+'<span>'+label+'</span>'}); }
function selectIn(container, el){ container.querySelectorAll('.sel').forEach(x=>x.classList.remove('sel')); el&&el.classList.add('sel'); }
/* The visible bar is inset by half a thumb on each side (app.css: the
   gradient's transparent caps are thumb/2), so the bar spans exactly the
   thumb-centre travel. --p is the grip position in px: thumb/2 + value% *
   (track - thumb). At 0/100% the grip lands exactly on the bar's ends.
   The thumb size comes from the same --thumb var the CSS uses (22px base,
   20px in the portrait panel), so the fill math can never disagree with the
   rendered thumb again — the v5/v8 bug was a hardcoded 22 in the JS while
   the panel thumb was 20, and a fill measured against the full input width,
   which left the grip ~4% short of the track end at 100% (thumb read as
   sitting at ~92-94%). --p needs the laid-out width, so repaint after
   append (rAF + 60ms backstop, for engines without ResizeObserver) and on
   resize/rotate. */
function slider(label, min, max, val, oninput, onchange, fmt=v=>v){
  const out=h('output',{},String(fmt(val))); const inp=h('input',{type:'range',min,max,step:1,value:val});
  const paint=()=>{ const w=inp.clientWidth||0; if(w<=0) return;
    let T=22; try{ T=parseFloat(getComputedStyle(inp).getPropertyValue('--thumb'))||22; }catch(e){}
    const f=(inp.value-min)/(max-min);
    inp.style.setProperty('--p',(T/2+f*(w-T))+'px'); };
  paint();
  if(typeof requestAnimationFrame!=='undefined') requestAnimationFrame(paint);
  setTimeout(paint,60);
  inp.addEventListener('input',()=>{ paint(); out.textContent=fmt(+inp.value); oninput&&oninput(+inp.value); });
  inp.addEventListener('change',()=>{ onchange&&onchange(+inp.value); });
  // the track width changes on rotate / panel open: repaint so --p stays true
  if(typeof ResizeObserver!=='undefined'){ try{ new ResizeObserver(()=>paint()).observe(inp); }catch(e){} }
  const w=h('div',{class:'sl'},h('label',{},label),inp,out);
  w.set=v=>{ inp.value=v; paint(); out.textContent=fmt(+v); }; w.input=inp; return w;
}
const SWATCHES=['#ffffff','#000000','#ff3b30','#ff9500','#ffcc00','#34c759','#00c7be','#007aff','#a2845e','#8e8e93','#b5ead7','#1c1c1e'];
function swatchRow(cur, onpick, {none=false, extra=[]}={}){
  const r=h('div',{class:'row scroll'});
  const add=(c)=>{ const b=h('button',{class:'sw'+(c==='none'?' none':'')+(c===cur?' sel':''),style:c==='none'?'':'background:'+c,'aria-label':c}); b.onclick=()=>{ selectIn(r,b); onpick(c); }; r.append(b); };
  if(none) add('none'); [...extra,...SWATCHES].forEach(add);
  const pick=h('input',{type:'color',value:/^#/.test(cur)?cur:'#f2f2f5',style:'width:40px;height:40px;border:0;background:none;flex:none;padding:0'}); pick.oninput=()=>{ selectIn(r,null); onpick(pick.value); };
  r.append(pick); return r;
}

function ask(title, msg='', yes='OK', no='Cancel'){ return new Promise(res=>{ const S=$('#askSheet'); $('#askT').textContent=title; $('#askM').textContent=msg; $('#askYes').textContent=yes; $('#askNo').textContent=no; S.classList.add('on');
  const done=v=>{ S.classList.remove('on'); $('#askYes').onclick=$('#askNo').onclick=S.onclick=null; res(v); };
  $('#askYes').onclick=()=>done(true); $('#askNo').onclick=()=>done(false); S.onclick=e=>{ if(e.target===S) done(false); }; setTimeout(()=>$('#askYes').focus(),30); }); }
/* ---------- canvas helpers ---------- */
function cnv(w,h){ const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w)); c.height=Math.max(1,Math.round(h)); return c; }
function ctx2(c){ return c.getContext('2d',{willReadFrequently:false}); }
function scaledCopy(src, maxSide){ const w=src.width,h=src.height, k=Math.min(1,maxSide/Math.max(w,h)); const c=cnv(w*k,h*k); const x=c.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(src,0,0,c.width,c.height); return c; }
function cloneC(src){ const c=cnv(src.width,src.height); c.getContext('2d').drawImage(src,0,0); return c; }
// high quality downscale by halving steps
function hqScale(src, w, h){
  let cur=src, cw=src.width, ch=src.height;
  while(cw/2>w*1.05 && ch/2>h*1.05){ const n=cnv(cw/2,ch/2); const x=n.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(cur,0,0,n.width,n.height); cur=n; cw=n.width; ch=n.height; }
  const o=cnv(w,h); const x=o.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(cur,0,0,o.width,o.height); return o;
}
async function loadImageFile(file, maxSide=MAXD, maxArea=Infinity){
  let bmp=null;
  try{ bmp=await createImageBitmap(file,{imageOrientation:'from-image'}); }catch(e){ bmp=null; }
  if(!bmp){ // fallback: <img> (browsers apply EXIF orientation by default)
    const url=URL.createObjectURL(file);
    try{ bmp=await new Promise((res,rej)=>{ const im=new Image(); im.onload=()=>res(im); im.onerror=()=>rej(new Error('Could not read this image (HEIC? try JPG)')); im.src=url; }); await (bmp.decode?bmp.decode().catch(()=>{}):0); }
    finally{ setTimeout(()=>URL.revokeObjectURL(url),5000); }
  }
  const w=bmp.width||bmp.naturalWidth, hh=bmp.height||bmp.naturalHeight;
  let k=Math.min(1, maxSide/Math.max(w,hh));
  if(isFinite(maxArea) && w*hh*k*k>maxArea) k=Math.sqrt(maxArea/(w*hh));
  const out = k<1 ? hqScale(bmp, Math.max(1,Math.round(w*k)), Math.max(1,Math.round(hh*k))) : (()=>{ const c=cnv(w,hh); c.getContext('2d').drawImage(bmp,0,0); return c; })();
  if(bmp.close) bmp.close();
  out.origW=w; out.origH=hh; out.scaledFromOrig=k<1; return out;
}
function pickFiles(which){ // returns Promise<File[]>
  return new Promise(res=>{ const inp=$(which); inp.value=''; const done=()=>{ inp.onchange=null; res([...inp.files]); }; inp.onchange=done; inp.click(); });
}
const hasCtxFilter = (()=>{ try{ const x=cnv(2,2).getContext('2d'); x.filter='blur(1px)'; return x.filter==='blur(1px)'; }catch(e){ return false; } })();
// edge-safe gaussian-ish blur, r in px
function blurCanvas(src, r){
  r=Math.max(0,r); if(r<0.3) return cloneC(src);
  const w=src.width,h=src.height;
  if(hasCtxFilter){
    const p=Math.ceil(r*2.5); const pad=cnv(w+2*p,h+2*p); const x=pad.getContext('2d');
    x.drawImage(src,p,p);
    x.drawImage(src,0,0,1,h,0,p,p,h); x.drawImage(src,w-1,0,1,h,p+w,p,p,h);
    x.drawImage(src,0,0,w,1,p,0,w,p); x.drawImage(src,0,h-1,w,1,p,p+h,w,p);
    x.drawImage(src,0,0,1,1,0,0,p,p); x.drawImage(src,w-1,0,1,1,p+w,0,p,p); x.drawImage(src,0,h-1,1,1,0,p+h,p,p); x.drawImage(src,w-1,h-1,1,1,p+w,p+h,p,p);
    const o=cnv(w,h); const ox=o.getContext('2d'); ox.filter=`blur(${r}px)`; ox.drawImage(pad,-p,-p); ox.filter='none'; return o;
  }
  // fallback: downscale / upscale
  const k=Math.max(1,r/2); const s=cnv(w/k,h/k); s.getContext('2d').drawImage(src,0,0,s.width,s.height);
  const o=cnv(w,h); const ox=o.getContext('2d'); ox.imageSmoothingQuality='high'; ox.drawImage(s,0,0,w,h); return o;
}
function checker(ctx, x, y, w, h, s=12){
  ctx.save(); ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip(); ctx.fillStyle='#d9d9d9'; ctx.fillRect(x,y,w,h); ctx.fillStyle='#f4f4f4';
  for(let j=0;j*s<h;j++) for(let i=(j&1);i*s<w;i+=2) ctx.fillRect(x+i*s,y+j*s,s,s); ctx.restore();
}
function drawCover(ctx, img, x, y, w, h){ const k=Math.max(w/img.width,h/img.height); const iw=img.width*k, ih=img.height*k; ctx.drawImage(img, x+(w-iw)/2, y+(h-ih)/2, iw, ih); }

/* ---------- pixel ops: filters & adjust ---------- */
function pixelMap(src, fn){ // fn(d) mutates RGBA array in place
  const c=cloneC(src); const x=c.getContext('2d',{willReadFrequently:true}); const id=x.getImageData(0,0,c.width,c.height); fn(id.data, c.width, c.height); x.putImageData(id,0,0); return c;
}
function mixCanvas(a, b, t){ if(t>=0.999) return b; const c=cloneC(a); const x=c.getContext('2d'); x.globalAlpha=t; x.drawImage(b,0,0); return c; }
function vignette(c, amt){ // amt -1..1 (negative = white)
  if(!amt) return c; const x=c.getContext('2d'); const w=c.width,h=c.height; const r=Math.hypot(w,h)/2;
  const g=x.createRadialGradient(w/2,h/2,r*0.35,w/2,h/2,r); const col=amt>0?'0,0,0':'255,255,255';
  g.addColorStop(0,`rgba(${col},0)`); g.addColorStop(1,`rgba(${col},${Math.abs(amt)*0.85})`);
  x.save(); x.globalCompositeOperation='source-atop'; x.fillStyle=g; x.fillRect(0,0,w,h); x.restore(); return c;
}
const lum=(r,g,b)=>0.299*r+0.587*g+0.114*b;
function curveLUT(pts){ // pts [[x,y],...] 0..255 -> Uint8 LUT, linear interp
  const L=new Uint8ClampedArray(256); for(let i=0;i<256;i++){ let k=0; while(k<pts.length-2&&i>pts[k+1][0]) k++; const [x0,y0]=pts[k],[x1,y1]=pts[k+1]; L[i]=y0+(y1-y0)*clamp((i-x0)/(x1-x0||1),0,1); } return L;
}
const FILTERS=[
 {id:'none',name:'Original'},
 {id:'vivid',name:'Vivid',px:(d)=>{ for(let i=0;i<d.length;i+=4){ const r=d[i],g=d[i+1],b=d[i+2],l=lum(r,g,b); d[i]=l+(r-l)*1.45; d[i+1]=l+(g-l)*1.45; d[i+2]=l+(b-l)*1.45; d[i]=(d[i]-128)*1.08+128; d[i+1]=(d[i+1]-128)*1.08+128; d[i+2]=(d[i+2]-128)*1.08+128; } }},
 {id:'noir',name:'Noir',px:(d)=>{ for(let i=0;i<d.length;i+=4){ let l=lum(d[i],d[i+1],d[i+2]); l=(l-128)*1.3+128; d[i]=d[i+1]=d[i+2]=l; } }},
 {id:'mono',name:'B&W',px:(d)=>{ for(let i=0;i<d.length;i+=4){ const l=lum(d[i],d[i+1],d[i+2]); d[i]=d[i+1]=d[i+2]=l; } }},
 {id:'vintage',name:'Vintage',px:(d)=>{ for(let i=0;i<d.length;i+=4){ const r=d[i],g=d[i+1],b=d[i+2]; d[i]=(r*.393+g*.769+b*.189)*0.9+20; d[i+1]=(r*.349+g*.686+b*.168)*0.9+14; d[i+2]=(r*.272+g*.534+b*.131)*0.9+10; } }, post:c=>vignette(c,.45)},
 {id:'sunset',name:'Sunset',px:(d)=>{ for(let i=0;i<d.length;i+=4){ d[i]=d[i]*1.1+18; d[i+1]=d[i+1]*1.02+6; d[i+2]=d[i+2]*.85; } }},
 {id:'arctic',name:'Arctic',px:(d)=>{ for(let i=0;i<d.length;i+=4){ const l=lum(d[i],d[i+1],d[i+2]); d[i]=(l+(d[i]-l)*.8)*.92; d[i+1]=(l+(d[i+1]-l)*.8)*1.0+6; d[i+2]=(l+(d[i+2]-l)*.8)*1.08+22; } }},
 {id:'matte',name:'Matte',lut:[[0,42],[128,132],[255,228]],px:(d,w,h,f)=>{ for(let i=0;i<d.length;i+=4){ const l=lum(d[i],d[i+1],d[i+2]); d[i]=l+(d[i]-l)*.8; d[i+1]=l+(d[i+1]-l)*.8; d[i+2]=l+(d[i+2]-l)*.8; } }},
 {id:'drama',name:'Drama',px:(d)=>{ for(let i=0;i<d.length;i+=4){ for(let k=0;k<3;k++){ const v=d[i+k]/255; d[i+k]=255*(v<.5?2*v*v:1-2*(1-v)*(1-v)); } const l=lum(d[i],d[i+1],d[i+2]); d[i]=l+(d[i]-l)*.7; d[i+1]=l+(d[i+1]-l)*.7; d[i+2]=l+(d[i+2]-l)*.7; } }, post:c=>vignette(c,.35)},
 {id:'lomo',name:'Lomo',px:(d)=>{ for(let i=0;i<d.length;i+=4){ const l=lum(d[i],d[i+1],d[i+2]); for(let k=0;k<3;k++){ let v=l+(d[i+k]-l)*1.35; v=(v-128)*1.2+128; d[i+k]=v; } } }, post:c=>vignette(c,.7)},
 {id:'cinema',name:'Cinema',px:(d)=>{ for(let i=0;i<d.length;i+=4){ const l=lum(d[i],d[i+1],d[i+2])/255; const t=l<.5?1-l*2:0, o=l>.5?(l-.5)*2:0; d[i]=d[i]-22*t+28*o; d[i+1]=d[i+1]+8*t+8*o; d[i+2]=d[i+2]+26*t-24*o; } }},
 {id:'retro',name:'Retro',px:(d)=>{ const R=curveLUT([[0,30],[90,80],[180,200],[255,240]]),G=curveLUT([[0,10],[128,135],[255,235]]),B=curveLUT([[0,60],[128,110],[255,180]]); for(let i=0;i<d.length;i+=4){ d[i]=R[d[i]]; d[i+1]=G[d[i+1]]; d[i+2]=B[d[i+2]]; } }},
 {id:'pop',name:'Pop',px:(d)=>{ for(let i=0;i<d.length;i+=4){ const l=lum(d[i],d[i+1],d[i+2]); for(let k=0;k<3;k++){ let v=l+(d[i+k]-l)*1.8; d[i+k]=(v-128)*1.15+136; } } }},
 {id:'dreamy',name:'Dreamy',post:c=>{ const b=blurCanvas(c,Math.max(2,Math.min(c.width,c.height)*0.012)); const x=c.getContext('2d'); x.save(); x.globalCompositeOperation='screen'; x.globalAlpha=.55; x.drawImage(b,0,0); x.restore(); return c; }},
];
function applyFilter(src, id, amt){
  const f=FILTERS.find(f=>f.id===id); if(!f||f.id==='none'||amt<=0) return src;
  let out=src;
  if(f.px||f.lut) out=pixelMap(src,(d,w,h)=>{ if(f.px) f.px(d,w,h); if(f.lut){ const L=curveLUT(f.lut); for(let i=0;i<d.length;i+=4){ d[i]=L[d[i]]; d[i+1]=L[d[i+1]]; d[i+2]=L[d[i+2]]; } } });
  else out=cloneC(src);
  if(f.post) out=f.post(out);
  return mixCanvas(src,out,amt);
}
const ADJ=[
 {k:'bright',n:'Brightness'},{k:'contrast',n:'Contrast'},{k:'sat',n:'Saturation'},{k:'warm',n:'Warmth'},{k:'tint',n:'Tint'},
 {k:'hl',n:'Highlights'},{k:'sh',n:'Shadows'},{k:'fade',n:'Fade',min:0},{k:'sharp',n:'Sharpen',min:0},{k:'blur',n:'Blur',min:0},{k:'vig',n:'Vignette'},
];
function applyAdjust(src, a){
  const any=k=>a[k]&&a[k]!==0; let c=src;
  const lv=(a.lo!=null&&a.hi!=null&&(a.lo>0||a.hi<255));
  if(lv||['bright','contrast','sat','warm','tint','hl','sh','fade'].some(any)){ const lo=a.lo||0, ls=255/Math.max(1,(a.hi??255)-lo);
    const br=(a.bright||0)*1.1, ct=1+(a.contrast||0)/100*(a.contrast>0?0.9:0.7), st=1+(a.sat||0)/100, wm=(a.warm||0)*0.35, tn=(a.tint||0)*0.3, hl=(a.hl||0)/100, sh=(a.sh||0)/100, fd=(a.fade||0)/100;
    c=pixelMap(src,(d)=>{ for(let i=0;i<d.length;i+=4){
      let r=d[i],g=d[i+1],b=d[i+2];
      if(lv){ r=(r-lo)*ls; g=(g-lo)*ls; b=(b-lo)*ls; }
      r+=br; g+=br; b+=br;
      r=(r-128)*ct+128; g=(g-128)*ct+128; b=(b-128)*ct+128;
      const l=lum(r,g,b); r=l+(r-l)*st; g=l+(g-l)*st; b=l+(b-l)*st;
      r+=wm; b-=wm; g-=tn; r+=tn*.4; b+=tn*.4;
      if(hl||sh){ const L=clamp(lum(r,g,b)/255,0,1); const dv=(hl*L*L - 0)*90 + sh*(1-L)*(1-L)*90; r+=dv; g+=dv; b+=dv; }
      if(fd){ r=r*(1-fd*.35)+fd*55; g=g*(1-fd*.35)+fd*55; b=b*(1-fd*.35)+fd*55; }
      d[i]=r; d[i+1]=g; d[i+2]=b; } });
  }
  const md=Math.min(c.width,c.height);
  if(any('sharp')){ const bl=blurCanvas(c, Math.max(1,md*0.0025)); const amt=a.sharp/100*1.6;
    const x=c===src?null:0; c = c===src?cloneC(c):c;
    const cx=c.getContext('2d',{willReadFrequently:true}); const A=cx.getImageData(0,0,c.width,c.height), B=bl.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height); const d=A.data,e=B.data;
    for(let i=0;i<d.length;i+=4){ d[i]+= (d[i]-e[i])*amt; d[i+1]+=(d[i+1]-e[i+1])*amt; d[i+2]+=(d[i+2]-e[i+2])*amt; } cx.putImageData(A,0,0); }
  if(any('blur')) c=blurCanvas(c, md*0.02*a.blur/100);
  if(any('vig')){ c = c===src?cloneC(c):c; vignette(c, a.vig/100); }
  return c;
}

function autoLevels(c){ // 0.5% / 99.5% luminance percentiles
  const s=scaledCopy(c,300); const d=s.getContext('2d',{willReadFrequently:true}).getImageData(0,0,s.width,s.height).data; const H=new Uint32Array(256); let n=0;
  for(let i=0;i<d.length;i+=4){ if(d[i+3]<128) continue; H[Math.round(lum(d[i],d[i+1],d[i+2]))]++; n++; }
  let acc=0, lo=0, hi=255; for(let i=0;i<256;i++){ acc+=H[i]; if(acc>n*0.005){ lo=i; break; } } acc=0; for(let i=255;i>=0;i--){ acc+=H[i]; if(acc>n*0.005){ hi=i; break; } }
  if(hi-lo<40){ lo=0; hi=255; } return {lo:Math.min(lo,80),hi:Math.max(hi,175)};
}
/* ---------- brush strokes (shared by Draw & Cutout) ---------- */
// stroke: {pts:[[x,y],..] normalized, size (rel. width), hard 0..1, color, opacity, mode:'paint'|'erase'}
function stampStroke(ctx, pts, rad, hard, color, from=0){
  // pts in px. draws segments from index `from`
  if(hard>=0.98){
    ctx.strokeStyle=color; ctx.fillStyle=color; ctx.lineWidth=rad*2; ctx.lineCap='round'; ctx.lineJoin='round';
    if(pts.length===1||from===0){ ctx.beginPath(); ctx.arc(pts[0][0],pts[0][1],rad,0,7); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(...pts[Math.max(0,from-1)]); for(let i=Math.max(1,from);i<pts.length;i++) ctx.lineTo(...pts[i]); ctx.stroke(); return;
  }
  const step=Math.max(1,rad*0.15);
  const dab=(x,y)=>{ const g=ctx.createRadialGradient(x,y,rad*hard,x,y,rad); g.addColorStop(0,color); g.addColorStop(1,color.replace(/^#(..)(..)(..)$/,(m,a,b,c)=>`rgba(${parseInt(a,16)},${parseInt(b,16)},${parseInt(c,16)},0)`)); ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,rad,0,7); ctx.fill(); };
  if(from===0) dab(...pts[0]);
  for(let i=Math.max(1,from);i<pts.length;i++){ const [x0,y0]=pts[i-1],[x1,y1]=pts[i]; const L=Math.hypot(x1-x0,y1-y0); const n=Math.floor(L/step); for(let k=1;k<=n;k++) dab(x0+(x1-x0)*k/n, y0+(y1-y0)*k/n); }
}
function renderStrokesLayer(strokes, W, H){
  const layer=cnv(W,H), lx=layer.getContext('2d'); const sc=cnv(W,H), sx=sc.getContext('2d');
  for(const s of strokes){ sx.clearRect(0,0,W,H); const pts=s.pts.map(p=>[p[0]*W,p[1]*H]); stampStroke(sx,pts,Math.max(0.5,s.size*W/2),s.hard,s.mode==='erase'?'#ffffff':s.color);
    lx.save(); lx.globalAlpha=s.opacity; lx.globalCompositeOperation=s.mode==='erase'?'destination-out':'source-over'; lx.drawImage(sc,0,0); lx.restore(); }
  return layer;
}

/* ---------- overlay items rendered with Konva ---------- */
const FONTS=[
 {n:'Classic',f:'Roboto, Arial, sans-serif',s:'bold'},{n:'Heavy',f:'"Arial Black", Roboto, sans-serif',s:'900'},{n:'Serif',f:'"Noto Serif", Georgia, serif',s:'bold'},
 {n:'Script',f:'"Dancing Script", "Brush Script MT", cursive',s:'bold'},{n:'Casual',f:'"Coming Soon", "Comic Sans MS", cursive',s:'normal'},{n:'Mono',f:'"Cutive Mono", "Courier New", monospace',s:'bold'},
 {n:'Condensed',f:'"Roboto Condensed", "Arial Narrow", sans-serif-condensed, sans-serif',s:'bold'},{n:'Thin',f:'Roboto, sans-serif',s:'300'},{n:'Italic',f:'"Noto Serif", Georgia, serif',s:'italic bold'},{n:'Caps',f:'"Carrois Gothic SC", Impact, sans-serif',s:'bold'},
];
function makeNode(it){
  let n;
  if(it.kind==='text'){
    const F=FONTS[it.font||0];
    n=new Konva.Label({});
    n.add(new Konva.Tag({fill:it.bg&&it.bg!=='none'?it.bg:'rgba(0,0,0,0)',cornerRadius:14}));
    n.add(new Konva.Text({text:it.text,fontFamily:F.f,fontStyle:F.s,fontSize:70,fill:it.fill,stroke:it.strokeW>0?it.stroke:null,strokeWidth:it.strokeW||0,fillAfterStrokeEnabled:true,lineJoin:'round',align:it.align||'center',padding:it.bg&&it.bg!=='none'?18:6,lineHeight:1.15,shadowEnabled:!!it.shadow,shadowColor:'#000',shadowBlur:10,shadowOpacity:.6,shadowOffset:{x:3,y:3}}));
  } else if(it.kind==='emoji'){
    n=new Konva.Text({text:it.ch,fontSize:160,fontFamily:'"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif',padding:4});
  } else {
    n=new Konva.Image({image:it.img,width:it.w,height:it.h});
  }
  n.offsetX(n.width()/2); n.offsetY(n.height()/2);
  n.setAttrs({x:it.x,y:it.y,rotation:it.rot||0,scaleX:(it.sx||1)*(it.flip?-1:1),scaleY:it.sy||1,opacity:it.opacity==null?1:it.opacity});
  n._item=it; return n;
}
function syncItemFromNode(n){ const it=n._item; it.x=n.x(); it.y=n.y(); it.rot=n.rotation(); it.sx=Math.abs(n.scaleX()); it.sy=n.scaleY(); it.flip=n.scaleX()<0; it.opacity=n.opacity(); return it; }
function renderItems(items, W, H){ // offscreen Konva render at W x H
  const prevPR=Konva.pixelRatio; Konva.pixelRatio=1;
  const div=document.createElement('div');
  const st=new Konva.Stage({container:div,width:W,height:H}); const ly=new Konva.Layer({listening:false}); st.add(ly);
  const g=new Konva.Group({scaleX:W/U,scaleY:W/U}); ly.add(g); items.forEach(it=>g.add(makeNode(it)));
  const c=cnv(W,H); ly.draw(); c.getContext('2d').drawImage(ly.getCanvas()._canvas,0,0,W,H);
  st.destroy(); Konva.pixelRatio=prevPR; return c;
}

/* ---------- operation pipeline ---------- */
function opCrop(c, r){ const x=Math.round(r.x*c.width), y=Math.round(r.y*c.height), w=Math.max(1,Math.round(r.w*c.width)), hh=Math.max(1,Math.round(r.h*c.height)); const o=cnv(w,hh); o.getContext('2d').drawImage(c,x,y,w,hh,0,0,w,hh); return o; }
function opRotate(c, o){
  const q=((o.q||0)%4+4)%4, ang=(o.angle||0)*Math.PI/180; const sw=q%2?c.height:c.width, sh=q%2?c.width:c.height;
  // straighten: rotate and zoom to fill (no empty corners)
  const cos=Math.abs(Math.cos(ang)), sin=Math.abs(Math.sin(ang)); const zoom=ang?Math.max((sw*cos+sh*sin)/sw,(sw*sin+sh*cos)/sh):1;
  const out=cnv(sw,sh); const x=out.getContext('2d'); x.imageSmoothingQuality='high';
  x.translate(sw/2,sh/2); x.rotate(ang); x.scale(zoom,zoom); x.rotate(q*Math.PI/2); x.scale(o.fh?-1:1,o.fv?-1:1); x.drawImage(c,-c.width/2,-c.height/2); return out;
}
function limitDims(w,h){
  const cap=loadCap();
  let k=Math.min(1, cap.maxSide/Math.max(w,h));
  if(isFinite(cap.maxArea) && w*h*k*k>cap.maxArea) k=Math.sqrt(cap.maxArea/(w*h));
  return [Math.max(1,Math.round(w*k)), Math.max(1,Math.round(h*k)), k];
}
function opBorder(c, o){ const b=Math.round(o.size*Math.min(c.width,c.height)); const [W,H,k]=limitDims(c.width+2*b,c.height+2*b); const out=cnv(W,H); const x=out.getContext('2d'); x.fillStyle=o.color; x.fillRect(0,0,W,H); x.drawImage(c,b*k,b*k,c.width*k,c.height*k); return out; }
function opFit(c, o){
  const r=o.ratio; let W=c.width,H=c.height; if(W/H>r) H=W/r; else W=H*r; const pad=1+(o.pad||0); W*=pad; H*=pad;
  const [w2,h2,k]=limitDims(W,H); const out=cnv(w2,h2); const x=out.getContext('2d');
  if(o.bg==='blur'){ const small=scaledCopy(c,600); const b=blurCanvas(small, 18*(o.blur||50)/50); drawCover(x,b,0,0,w2,h2); x.fillStyle='rgba(0,0,0,.12)'; x.fillRect(0,0,w2,h2); }
  else { x.fillStyle=o.color||'#fff'; x.fillRect(0,0,w2,h2); }
  const iw=c.width*k/pad*pad, ih=c.height*k; const s=Math.min(w2/pad/c.width,h2/pad/c.height); x.imageSmoothingQuality='high'; x.drawImage(c,(w2-c.width*s)/2,(h2-c.height*s)/2,c.width*s,c.height*s); return out;
}
function maskTo(c, mask, feather){ let m=mask; if(m.width!==c.width||m.height!==c.height){ m=cnv(c.width,c.height); const x=m.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(mask,0,0,c.width,c.height); }
  if(feather>0) m=blurCanvas(m, feather*Math.min(c.width,c.height)*0.006); return m; }
function opCutout(c, o){
  const m=maskTo(c,o.mask,o.feather||0); const subj=cloneC(c); const sx=subj.getContext('2d'); sx.globalCompositeOperation='destination-in'; sx.drawImage(m,0,0);
  const bg=o.bg||{mode:'none'}; if(bg.mode==='none') return subj;
  const out=cnv(c.width,c.height); const x=out.getContext('2d');
  if(bg.mode==='color'){ x.fillStyle=bg.color; x.fillRect(0,0,out.width,out.height); }
  else if(bg.mode==='blur'){ x.drawImage(blurCanvas(c, Math.min(c.width,c.height)*0.03*(bg.blur||50)/50),0,0); }
  else if(bg.mode==='photo'&&bg.img){ drawCover(x,bg.img,0,0,out.width,out.height); }
  x.drawImage(subj,0,0); return out;
}
function applyOp(c, op){
  switch(op.t){
    case 'crop': return opCrop(c,op);
    case 'rot': return opRotate(c,op);
    case 'filter': return applyFilter(c,op.id,op.amt);
    case 'adjust': return applyAdjust(c,op.a);
    case 'draw': { const o=cloneC(c); o.getContext('2d').drawImage(renderStrokesLayer(op.strokes,c.width,c.height),0,0); return o; }
    case 'clone': return renderCloneLayer(c, op.strokes, c.width, c.height);
    case 'items': { const o=cloneC(c); o.getContext('2d').drawImage(renderItems(op.items,c.width,c.height),0,0); return o; }
    case 'border': return opBorder(c,op);
    case 'fit': return opFit(c,op);
    case 'cutout': return opCutout(c,op);
  }
  return c;
}
function simDims(w,h,ops){ // output size of runOps without rendering
  for(const o of ops){
    if(o.t==='crop'){ w=Math.max(1,Math.round(o.w*w)); h=Math.max(1,Math.round(o.h*h)); }
    else if(o.t==='rot'){ if(((o.q||0)%4+4)%2) [w,h]=[h,w]; }
    else if(o.t==='border'){ const b=Math.round(o.size*Math.min(w,h)); [w,h]=limitDims(w+2*b,h+2*b); }
    else if(o.t==='fit'){ let W=w,H=h; if(W/H>o.ratio) H=W/o.ratio; else W=H*o.ratio; const pad=1+(o.pad||0); [w,h]=limitDims(W*pad,H*pad); }
  } return [w,h]; }
function runOps(src, ops){ let c=src; for(const op of ops) c=applyOp(c,op); return c; }

/* ---------- geometry remap: a crop/rotate must not flatten layers ----------
   When a crop or rotate is committed after items/draw/cutout/clone ops, those
   layer ops are rewritten into the new (cropped/rotated) coordinate space and
   moved after the geometry ops, so they stay separate editable layers instead
   of being baked into pixels. Non-layer ops keep their order and are untouched.
   Design units are square (U = image width); a point's width-fraction is
   x/U and its height-fraction is y/(U*H/W). Lengths scale by len (the
   design-length factor: W/W2, times opRotate's zoom for rotations). */
const LAYER_OPS = ['items','draw','cutout','clone'];
function geomMap(op, W, H){
  // One geometry op, in fractions of the CURRENT image (W x H).
  // point: fraction -> fraction. vec: a fraction offset (dx,dy) -> fraction offset.
  // len: design-length factor. phi/fh/fv: the rotation state for item angles.
  if(op.t==='crop'){
    const outW=Math.max(1,Math.round(op.w*W)), outH=Math.max(1,Math.round(op.h*H));
    return { point:(fx,fy)=>[(fx-op.x)/op.w,(fy-op.y)/op.h], vec:(dx,dy)=>[dx/op.w,dy/op.h],
      outW, outH, len:1/op.w, phi:0, fh:false, fv:false };
  }
  // rot: replicate opRotate exactly (same sw/sh, zoom, flip order)
  const q=((op.q||0)%4+4)%4, ang=(op.angle||0)*Math.PI/180;
  const sw=q%2?H:W, sh=q%2?W:H;
  const cos=Math.abs(Math.cos(ang)), sin=Math.abs(Math.sin(ang));
  const zoom=ang?Math.max((sw*cos+sh*sin)/sw,(sw*sin+sh*cos)/sh):1;
  const fh=!!op.fh, fv=!!op.fv;
  // linear part A = Ra(ang) * S(zoom) * R(q*90) * F, about the centre
  const th=q*Math.PI/2, c=Math.cos(th), s=Math.sin(th), ca=Math.cos(ang), sa=Math.sin(ang);
  const fx=fh?-1:1, fy=fv?-1:1;
  let a00=c*fx, a01=-s*fy, a10=s*fx, a11=c*fy;
  a00*=zoom; a01*=zoom; a10*=zoom; a11*=zoom;
  const b00=ca*a00-sa*a10, b01=ca*a01-sa*a11, b10=sa*a00+ca*a10, b11=sa*a01+ca*a11;
  return {
    point:(fx2,fy2)=>{ const px=fx2*W-W/2, py=fy2*H-H/2;
      return [(b00*px+b01*py+sw/2)/sw, (b10*px+b11*py+sh/2)/sh]; },
    vec:(dx,dy)=>{ const vx=dx*W, vy=dy*H;
      return [(b00*vx+b01*vy)/sw, (b10*vx+b11*vy)/sh]; },
    outW:sw, outH:sh, len:zoom*W/sw, phi:(op.angle||0)+q*90, fh, fv };
}
function remapOpsForGeometry(ops, geom, preW, preH){
  const layers=[], rest=[];
  for(const o of ops){ (LAYER_OPS.includes(o.t)?layers:rest).push(o); }
  if(!layers.length) return [...ops, ...geom];
  let W=preW, H=preH, s=1, c=0, flip=false;
  const maps=[];
  for(const g of geom){
    const m=geomMap(g, W, H); maps.push(m); W=m.outW; H=m.outH;
    const phi=m.phi||0;
    if(m.fh&&m.fv){ c+=phi+180; }
    else if(m.fh){ s=-s; c=phi-c; flip=!flip; }
    else if(m.fv){ s=-s; c=phi-180-c; flip=!flip; }
    else { c+=phi; }
  }
  const W2=W, H2=H;
  const mapPt=(fx,fy)=>{ let x=fx, y=fy; for(const m of maps){ [x,y]=m.point(x,y); } return [x,y]; };
  const mapVec=(dx,dy)=>{ let x=dx, y=dy; for(const m of maps){ [x,y]=m.vec(x,y); } return [x,y]; };
  const lenScale=maps.reduce((k,m)=>k*m.len,1);
  const rotOf=(rot)=>{ let r=s*(rot||0)+c; r=((r%360)+360)%360; return r>180?r-360:r; };
  const mapItem=(it)=>{
    const [fx2,fy2]=mapPt(it.x/U, it.y*preW/(U*preH));
    const n={...it};
    n.x=fx2*U; n.y=fy2*(U*H2/W2);
    n.rot=rotOf(it.rot); n.flip=flip?!it.flip:it.flip;
    if(it.kind==='img'){ n.w=it.w*lenScale; n.h=it.h*lenScale; }
    else { n.sx=(it.sx||1)*lenScale; n.sy=(it.sy||1)*lenScale; }
    delete n.box; return n;
  };
  const mapStroke=(st)=>{
    const n={...st};
    n.pts=st.pts.map(([fx,fy])=>mapPt(fx,fy));
    n.size=st.size*lenScale; return n;
  };
  const mapCutout=(o)=>{
    let m=o.mask;
    for(const g of geom){ m = g.t==='crop' ? opCrop(m,g) : opRotate(m,g); }
    return {...o, mask:m};
  };
  const mapClone=(o)=>{
    const n={...o};
    n.strokes=o.strokes.map(st=>{
      const m2={...st};
      m2.pts=st.pts.map(([fx,fy])=>mapPt(fx,fy));
      const [dx,dy]=mapVec(st.dx||0, st.dy||0); m2.dx=dx; m2.dy=dy;
      m2.size=st.size*lenScale; return m2;
    });
    return n;
  };
  const mapped=layers.map(o=>{
    if(o.t==='items') return {t:'items', items:o.items.map(mapItem)};
    if(o.t==='draw') return {t:'draw', strokes:o.strokes.map(mapStroke)};
    if(o.t==='cutout') return mapCutout(o);
    if(o.t==='clone') return mapClone(o);
    return o;
  });
  return [...rest, ...geom, ...mapped];
}

/* ---------- clone strokes: {pts:[[fx,fy],..], dx,dy (dest-src fractions), size, hard, opacity} ---------- */
function renderCloneLayer(base, strokes, W, H){
  // Each stroke samples the image as it stands (earlier strokes included),
  // shifted by the stroke's offset so the source lands under the brush.
  let out=cloneC(base);
  const sc=cnv(W,H);
  for(const s of strokes){
    const sx=sc.getContext('2d'); sx.clearRect(0,0,W,H);
    const pts=s.pts.map(p=>[p[0]*W,p[1]*H]);
    stampStroke(sx,pts,Math.max(0.5,s.size*W/2),s.hard,'#ffffff');
    const sh=cnv(W,H), shx=sh.getContext('2d');
    shx.drawImage(out, (s.dx||0)*W, (s.dy||0)*H);
    shx.globalCompositeOperation='destination-in'; shx.drawImage(sc,0,0);
    const ox=out.getContext('2d'); ox.save(); ox.globalAlpha=s.opacity==null?1:s.opacity; ox.drawImage(sh,0,0); ox.restore();
  }
  return out;
}

/* ---------- sticker store (IndexedDB, falls back to memory) ---------- */
const StickerDB=(()=>{
  let dbp=null, mem=[];
  function open(){ if(dbp) return dbp; dbp=new Promise((res)=>{ try{ const r=indexedDB.open('snapcraft',1); r.onupgradeneeded=()=>r.result.createObjectStore('stickers',{keyPath:'id'}); r.onsuccess=()=>res(r.result); r.onerror=()=>res(null); }catch(e){ res(null); } }); return dbp; }
  const tx=(db,mode)=>db.transaction('stickers',mode).objectStore('stickers');
  return {
    async add(blob){ const rec={id:Date.now()+'-'+Math.random().toString(36).slice(2,7),blob,created:Date.now()}; const db=await open(); if(!db){ mem.push(rec); return rec; }
      await new Promise((res,rej)=>{ const q=tx(db,'readwrite').put(rec); q.onsuccess=res; q.onerror=()=>{ mem.push(rec); res(); }; }); return rec; },
    async all(){ const db=await open(); if(!db) return mem.slice(); return await new Promise(res=>{ const q=tx(db,'readonly').getAll(); q.onsuccess=()=>res(q.result.concat(mem).sort((a,b)=>b.created-a.created)); q.onerror=()=>res(mem.slice()); }); },
    async del(id){ mem=mem.filter(r=>r.id!==id); const db=await open(); if(db) await new Promise(res=>{ const q=tx(db,'readwrite').delete(id); q.onsuccess=res; q.onerror=res; }); },
    persistent: async()=>!!(await open()),
  };
})();
async function blobToCanvas(blob){
  // createImageBitmap is Safari 15+. On older Safari fall back to an <img>
  // over an object URL so photos still load on an ancient Mac.
  if(typeof createImageBitmap==='function'){
    try{ const b=await createImageBitmap(blob); const c=cnv(b.width,b.height); c.getContext('2d').drawImage(b,0,0); b.close&&b.close(); return c; }catch(e){ /* fall through to <img> */ }
  }
  const url=URL.createObjectURL(blob);
  try{
    const img=await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error('Could not read that photo')); i.src=url; });
    const c=cnv(img.naturalWidth,img.naturalHeight); c.getContext('2d').drawImage(img,0,0); return c;
  } finally { URL.revokeObjectURL(url); }
}
function trimAlpha(c){ // crop to non-transparent bbox
  const x=c.getContext('2d',{willReadFrequently:true}); const d=x.getImageData(0,0,c.width,c.height).data; let x0=c.width,y0=c.height,x1=-1,y1=-1;
  for(let y=0;y<c.height;y++) for(let xx=0;xx<c.width;xx++){ if(d[(y*c.width+xx)*4+3]>8){ if(xx<x0)x0=xx; if(xx>x1)x1=xx; if(y<y0)y0=y; if(y>y1)y1=y; } }
  if(x1<0) return null; const o=cnv(x1-x0+1,y1-y0+1); o.getContext('2d').drawImage(c,-x0,-y0); return o;
}

/* ---------- export sheet ---------- */
const Exporter=(()=>{
  let canvas=null, orig=null, fmt='jpg', url=null, blob=null, base='photopixel', q=0.93;
  // High-res export (desktop): Original / 2× / 4×. The working canvas tops out
  // at 2048px on the long edge, so 4× is real for smaller photos and is capped
  // at a 4K long edge / ~16.7 MP so a big export cannot OOM the tab — that cap
  // is what keeps this safe on old hardware. Mobile has no size picker and
  // always exports at Original (1×).
  let scaleReq=1, scaleCapped=false, scaleFellBack=false;
  const MAX_EDGE=4096, MAX_MP=16.7;
  function effScale(c,req){
    let s=req; const le=Math.max(c.width,c.height);
    if(le*s>MAX_EDGE) s=MAX_EDGE/le;
    const maxS=Math.sqrt(MAX_MP/(c.width*c.height/1e6));
    if(s>maxS) s=maxS;
    return Math.max(1,Math.floor(s*100)/100);
  }
  function applyScale(){
    scaleFellBack=false;
    const s=effScale(orig,scaleReq); scaleCapped=s<scaleReq;
    if(s>1){ const sc=cnv(Math.round(orig.width*s),Math.round(orig.height*s)); const x=sc.getContext('2d'); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; x.drawImage(orig,0,0,sc.width,sc.height); canvas=sc; }
    else canvas=orig;
  }
  async function safeEncode(){
    try{ await encode(); }
    catch(e){
      // canvas.toBlob returns null (or throws) when the device cannot encode
      // a canvas that big — old Safari included. Fall back to Original (1×)
      // and say so, instead of failing the export.
      if(scaleReq>1){ scaleReq=1; const b1=$('#exSize [data-s="1"]'); if(b1) selectIn($('#exSize'),b1); applyScale(); scaleFellBack=true; await encode(); toast('That size was too big for this device — exported at original size.'); }
      else throw e;
    }
  }
  const stamp=()=>{ const d=new Date(),p=n=>String(n).padStart(2,'0'); return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  async function encode(){
    if(url) URL.revokeObjectURL(url);
    let src=canvas; if(fmt==='jpg'){ src=cnv(canvas.width,canvas.height); const x=src.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,src.width,src.height); x.drawImage(canvas,0,0); }
    blob=await new Promise(r=>src.toBlob(r, fmt==='jpg'?'image/jpeg':'image/png', q));
    if(!blob) throw new Error('Export failed (image too large for this device?)');
    url=URL.createObjectURL(blob); const name=`${base}-${stamp()}.${fmt}`;
    const a=$('#exDl'); a.href=url; a.download=name; a.dataset.name=name; $('#exPrev').src=url;
    const mb=blob.size/1048576; $('#exMeta').textContent=`${canvas.width} × ${canvas.height} px · file size ${mb>=1?mb.toFixed(2)+' MB':Math.round(blob.size/1024)+' KB'} · ${fmt.toUpperCase()}${fmt==='jpg'?' · quality '+({0.6:'Low',0.8:'Medium',0.93:'High'}[q]):''}`;
    const n=$('#exSizeNote');
    if(n) n.textContent = scaleFellBack
      ? 'That size was too big for this device — exported at original size.'
      : scaleCapped
      ? `Exporting ${canvas.width} × ${canvas.height} px — capped at 4K long edge (4096 px) so the export stays safe on this device.`
      : (scaleReq>1 ? `Exporting ${canvas.width} × ${canvas.height} px (${scaleReq}×).` : `Export size: full working resolution (${canvas.width} × ${canvas.height} px). 2× and 4× upscale for print and big screens.`);
    window.__lastExport={w:canvas.width,h:canvas.height,type:blob.type,size:blob.size,name,q}; $('#exQ').classList.toggle('hidden',fmt!=='jpg');
  }
  function init(){
    $('#exFmt').querySelectorAll('button').forEach(b=>b.onclick=()=>{ selectIn($('#exFmt'),b); fmt=b.dataset.f; withBusy('Encoding…',safeEncode); });
    $('#exQ').querySelectorAll('button').forEach(b=>b.onclick=()=>{ selectIn($('#exQ'),b); q=+b.dataset.q; withBusy('Encoding…',safeEncode); });
    const sz=$('#exSize'); if(sz) sz.querySelectorAll('button').forEach(b=>b.onclick=()=>{ selectIn(sz,b); scaleReq=+b.dataset.s; withBusy('Encoding…',async()=>{ applyScale(); await safeEncode(); }); });
    $('#exClose').onclick=()=>{ $('#exSheet').classList.remove('on'); };
    $('#exShare').onclick=async()=>{ try{ const f=new File([blob],$('#exDl').dataset.name,{type:blob.type}); if(navigator.canShare&&navigator.canShare({files:[f]})) await navigator.share({files:[f],title:'PhotoPixel'}); else toast('Sharing isn’t available here — use Download.'); }catch(e){ if(e.name!=='AbortError') toast('Share failed: '+e.message); } };
  }
  async function open(c, opts={}){ orig=c; canvas=c; opts.onDone=opts.onDone||null; base=opts.base||'photopixel'; fmt=opts.fmt||(opts.alpha?'png':'jpg'); selectIn($('#exFmt'),$(`#exFmt [data-f=${fmt}]`)); if(opts.scale) scaleReq=opts.scale; applyScale(); await safeEncode(); $('#exSheet').classList.add('on'); }
  return {init,open};
})();
