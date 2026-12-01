'use strict';
/* ================= App shell ================= */
const App={ show(id){ document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('on',s.id===id)); if(id==='editor') Ed.resize(); if(id==='collage') Co.resize(); if(id==='home'&&window.Desk&&Desk.refreshHome) Desk.refreshHome(); } };
async function openForEdit(sel){ const f=(await pickFiles(sel))[0]; if(!f) return; await withBusy('Opening photo…',async()=>{
    const cap=loadCap(); const c=await loadImageFile(f, cap.maxSide, cap.maxArea);
    Ed.open(c);
    if(c.origW!==c.width||c.origH!==c.height){
      if(isDesktop()){ if(window.Desk&&Desk.updateStatus) Desk.updateStatus(); toast(`Original ${c.origW}×${c.origH} px · working ${c.width}×${c.height} px (browser limit)`); }
      else toast(`Large photo scaled to ${c.width}×${c.height}`);
    }
  }); }
async function showStickers(){ const L=$('#stList'); L.innerHTML=''; const recs=await StickerDB.all(); if(!recs.length) L.append(h('div',{class:'empty',style:'grid-column:1/-1'},'No stickers yet.'));
  for(const r of recs){ const b=h('button',{},h('img',{src:URL.createObjectURL(r.blob)})); let t; b.onpointerdown=()=>{ t=setTimeout(async()=>{ if(await ask('Delete this sticker?','','Delete','Keep')){ await StickerDB.del(r.id); showStickers(); } },650); }; b.onpointerup=b.onpointerleave=()=>clearTimeout(t); L.append(b); }
  $('#stSheet').classList.add('on'); }
window.addEventListener('DOMContentLoaded',()=>{
  syncDesktopClass(); window.addEventListener('resize', syncDesktopClass);
  fillIcons(); Exporter.init(); Ed.init(); Co.init();
  if(window.Desk) Desk.init();
  $('#hEdit').onclick=()=>openForEdit('#fileOne'); $('#hCam').onclick=()=>openForEdit('#fileCam');
  $('#hCollage').onclick=async()=>{ const fs=await pickFiles('#fileMany'); if(fs.length) await Co.start(fs); };
  $('#hStick').onclick=showStickers; $('#stClose').onclick=()=>$('#stSheet').classList.remove('on');
  $('#hFull').onclick=()=>{ const d=document.documentElement; if(document.fullscreenElement) document.exitFullscreen(); else (d.requestFullscreen||d.webkitRequestFullscreen||(()=>toast('Full screen not supported'))).call(d); };
  setupInstall();
  setupUpdates();
  document.addEventListener('gesturestart',e=>e.preventDefault());
  window.addEventListener('beforeunload',e=>{ if(Ed.di>0&&document.querySelector('#editor.on')){ e.preventDefault(); e.returnValue=''; } });
});

/* Update flow: the old code registered the worker fire-and-forget, so a new
   version could install in the background while the running page kept showing
   the old shell forever (and Android often resumes the app instead of a fresh
   launch). Now: when a new worker finishes installing, show a "New version
   available — Reload" banner; check for updates whenever the app becomes
   visible, regains focus, and every 30 minutes. Reload is user-tapped only,
   so it never throws away unsaved edits — the existing beforeunload guard
   still asks first if the editor is dirty. */
function setupUpdates(){
  if(!('serviceWorker' in navigator)) return;
  let shown=false;
  const showBar=()=>{ if(shown) return; shown=true; const b=$('#updBar'); if(b) b.classList.remove('hidden'); };
  const rb=$('#updReload');
  if(rb) rb.onclick=()=>{ window.location.reload(); };
  navigator.serviceWorker.register('./sw.js').then(reg=>{
    const check=()=>reg.update().catch(()=>{});
    reg.addEventListener('updatefound',()=>{
      const nw=reg.installing; if(!nw) return;
      nw.addEventListener('statechange',()=>{
        if(nw.state==='installed' && navigator.serviceWorker.controller) showBar();
      });
    });
    document.addEventListener('visibilitychange',()=>{ if(!document.hidden) check(); });
    window.addEventListener('focus',check);
    setInterval(check, 30*60*1000);
  }).catch(()=>{});
}

function isStandalone(){ return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone===true; }
function isIos(){ const ua=navigator.userAgent||''; return (/iPad|iPhone|iPod/.test(ua) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)) && !window.MSStream; }
function setupInstall(){
  const btn=$('#hInstall'), sheet=$('#instSheet');
  if(!btn) return;
  if(isStandalone()){ btn.classList.add('hidden'); return; }
  let deferred=null;
  window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); deferred=e; btn.classList.remove('hidden'); });
  window.addEventListener('appinstalled',()=>{ deferred=null; btn.classList.add('hidden'); if(sheet) sheet.classList.remove('on'); toast('PhotoPixel is installed'); });
  if(isIos()) btn.classList.remove('hidden');
  btn.onclick=async()=>{
    if(deferred){ deferred.prompt(); const {outcome}=await deferred.userChoice; if(outcome==='accepted') btn.classList.add('hidden'); deferred=null; return; }
    if(isIos() && sheet) sheet.classList.add('on');
    else toast('Use your browser’s Install or Add to Home Screen menu');
  };
  const close=$('#instClose'); if(close) close.onclick=()=>sheet&&sheet.classList.remove('on');
}
