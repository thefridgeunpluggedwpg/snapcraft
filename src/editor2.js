'use strict';
/* ---------- Cutout (manual) ---------- */
function alphaOf(c){ const d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data; const a=new Uint8Array(d.length/4); for(let i=0,j=3;i<a.length;i++,j+=4) a[i]=d[j]; return a; }
function putAlpha(c,a){ const x=c.getContext('2d'); const id=x.createImageData(c.width,c.height); const d=id.data; for(let i=0,j=0;i<a.length;i++,j+=4){ d[j]=d[j+1]=d[j+2]=255; d[j+3]=a[i]; } x.putImageData(id,0,0); }
const CutoutTool=Object.assign({ id:'cutout', name:'Cutout', icon:'cutout', undo:true, zoomable:true, hoverCursor:true,
  canUndo(){ return this.step!=='edit'?[false,false]:[this.hi>0,this.hi<this.hist.length-1]; },
  enter(p){ const W=this.W=Ed.cur.width, H=this.H=Ed.cur.height;
    this.mask=cnv(W,H); const mx=this.mask.getContext('2d'); mx.fillStyle='#fff'; mx.fillRect(0,0,W,H);
    this.base=cnv(W,H); this.workBase=cnv(W,H); this.sc=cnv(W,H); this.subj=cnv(W,H); this.red=cnv(W,H); this.dirty=true;
    this.hist=[alphaOf(this.mask)]; this.hi=0; this.mode='select'; this.selectStarted=false; this.size=46; this.hard=70; this.opac=100; this.lmode='keep'; this.offset=false; this.vmode='overlay'; this.step='edit';
    this.clearPending=false; this.clearedThisStroke=false;
    this.bg={mode:'none',color:'#ffffff',blur:50,img:null}; this.feather=1; this.p=p; this.buildEdit();
    Ed.hint('Paintbrush: paint the subject to keep · Erase to remove · Lasso to outline'); setTimeout(()=>Ed.hint(''),3500);
  },
  buildEdit(){ const p=this.p; p.innerHTML=''; $('#tTitle').textContent='Cutout'; $('#tUndo').classList.remove('hidden'); $('#tRedo').classList.remove('hidden');
    const tools=h('div',{class:'row scroll'});
    const mk=(m,n,ic)=>{ const c=chip(n,{icon:ic,sel:this.mode===m,key:m,onclick:()=>{ selectIn(tools,c); this.mode=m; lrow.classList.toggle('hidden',m!=='lasso'); brushBox.classList.toggle('hidden',m==='lasso'); }}); tools.append(c); };
    mk('select','Paintbrush','brush'); mk('erase','Erase','eraser'); mk('restore','Restore','restore'); mk('lasso','Lasso','lasso');
    tools.append(chip('Invert',{icon:'invert',onclick:()=>this.invert()}), chip('Reset',{icon:'reset',onclick:()=>this.reset()}));
    /* Offset + Preview live in the tools row (not the view row below the
       fold): on desktop they must be reachable without scrolling the panel,
       and they are view toggles, not a second row of their own. */
    tools.append(
      chip('Offset',{icon:'target',sel:this.offset,onclick:e=>{ this.offset=!this.offset; e.currentTarget.classList.toggle('sel',this.offset); }}),
      chip('Preview',{icon:'eye',sel:this.vmode==='preview',onclick:e=>{ this.vmode=this.vmode==='preview'?'overlay':'preview'; e.currentTarget.classList.toggle('sel',this.vmode==='preview'); Ed.draw(); }}));
    const lrow=h('div',{class:'row scroll'+(this.mode==='lasso'?'':' hidden')});
    [['keep','Keep inside'],['add','Add area'],['cut','Cut area']].forEach(([m,n])=>{ const c=chip(n,{sel:this.lmode===m,onclick:()=>{ selectIn(lrow,c); this.lmode=m; }}); lrow.append(c); });
    const brushBox=h('div',{class:this.mode==='lasso'?'hidden':''},
      slider('Size',4,160,this.size,v=>{ this.size=v; this.showSize=true; Ed.draw(); },()=>{ this.showSize=false; Ed.draw(); }),
      slider('Hardness',0,100,this.hard,v=>this.hard=v,null,v=>v+'%'), slider('Opacity',5,100,this.opac,v=>this.opac=v,null,v=>v+'%'));
    const confirmRow=h('div',{class:'row'}, h('button',{class:'chip primary',style:'flex:1;justify-content:center',onclick:()=>this.confirmSelect(),html:icon('check')+'Confirm selection · Export PNG'}));
    p.append(tools,lrow,brushBox,confirmRow,h('div',{class:'meta'},'Paintbrush paints the subject bright red. Erase trims the edges. Confirm exports just the cutout as a transparent PNG.'));
    const vrow=h('div',{class:'row scroll'},
      ...this.zoomChips());
    p.append(vrow); fillIcons(p); Ed.updToolUndo();
  },
  buildBg(){ const p=this.p; p.innerHTML=''; $('#tTitle').textContent='Cutout · Background'; $('#tUndo').classList.add('hidden'); $('#tRedo').classList.add('hidden');
    const row=h('div',{class:'row scroll'}); const set=(m)=>{ this.bg.mode=m; this.upBg(); };
    const cT=chip('Transparent',{sel:this.bg.mode==='none',onclick:()=>{ selectIn(row,cT); selectIn(sw,null); set('none'); }});
    const cB=chip('Blur original',{sel:this.bg.mode==='blur',onclick:()=>{ selectIn(row,cB); selectIn(sw,null); set('blur'); }});
    const cP=chip('Photo…',{icon:'photo',sel:this.bg.mode==='photo',onclick:async()=>{ const f=(await pickFiles('#fileOne'))[0]; if(!f) return; await withBusy('Loading photo…',async()=>{ this.bg.img=await loadImageFile(f,2048); selectIn(row,cP); selectIn(sw,null); set('photo'); }); }});
    row.append(cT,cB,cP);
    const sw=swatchRow(this.bg.mode==='color'?this.bg.color:'',c=>{ this.bg.color=c; selectIn(row,null); set('color'); });
    p.append(row,sw, slider('Bg blur',5,100,this.bg.blur,null,v=>{ this.bg.blur=v; if(this.bg.mode==='blur') this.upBg(); }), slider('Soft edge',0,10,this.feather,null,v=>{ this.feather=v; this.upBg(); }),
      h('div',{class:'row'}, h('button',{class:'chip',style:'flex:1;justify-content:center',onclick:()=>this.saveSticker(),html:icon('sticker')+'Save sticker'}), h('button',{class:'chip primary',style:'flex:1;justify-content:center',onclick:()=>this.exportPng(),html:icon('save')+'Export PNG'})));
    fillIcons(p); this.upBg();
  },
  upBg(){ this.bgPrev=opCutout(Ed.cur,{mask:this.mask,feather:this.feather,bg:this.bg}); Ed.draw(); },
  brushR(){ return this.size/2; },
  pushHist(){ this.hist=this.hist.slice(0,this.hi+1); this.hist.push(alphaOf(this.mask)); if(this.hist.length>25) this.hist.shift(); this.hi=this.hist.length-1; this.dirty=true; Ed.draw(); },
  undo(){ if(this.step!=='edit'||this.hi<=0) return; this.hi--; putAlpha(this.mask,this.hist[this.hi]); this.dirty=true; Ed.draw(); },
  redo(){ if(this.step!=='edit'||this.hi>=this.hist.length-1) return; this.hi++; putAlpha(this.mask,this.hist[this.hi]); this.dirty=true; Ed.draw(); },
  invert(){ const n=cnv(this.W,this.H),x=n.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,this.W,this.H); x.globalCompositeOperation='destination-out'; x.drawImage(this.mask,0,0);
    const mx=this.mask.getContext('2d'); mx.clearRect(0,0,this.W,this.H); mx.drawImage(n,0,0); this.selectStarted=true; this.clearPending=false; this.clearedThisStroke=false; this.pushHist(); },
  reset(){ const mx=this.mask.getContext('2d'); mx.globalCompositeOperation='source-over'; mx.fillStyle='#fff'; mx.fillRect(0,0,this.W,this.H); this.selectStarted=false; this.clearPending=false; this.clearedThisStroke=false; this.pushHist(); },
  maskIsAllWhite(){ const a=alphaOf(this.mask); for(let i=0;i<a.length;i++) if(a[i]<255) return false; return true; },
  clearMask(){ const mx=this.mask.getContext('2d'); mx.clearRect(0,0,this.W,this.H); this.selectStarted=true; this.clearedThisStroke=true; },
  snapWorkBase(){ const wx=this.workBase.getContext('2d'); wx.clearRect(0,0,this.W,this.H); wx.drawImage(this.mask,0,0); },
  beginStroke(bp){ if(this.step!=='edit') return;
    if(this.mode==='lasso'){ this.lasso=[[bp.ix,bp.iy]]; Ed.draw(); return; }
    // Snapshot the PRE-stroke mask first: a pinch (cancelStroke) must restore
    // this, not the mask after the first-stroke clear below. The old code
    // snapshotted after the clear, so a pinch made the clear permanent and
    // the subject vanished into the 32% overlay ghost.
    const bx=this.base.getContext('2d'); bx.clearRect(0,0,this.W,this.H); bx.drawImage(this.mask,0,0);
    this.clearedThisStroke=false; this.clearPending=false;
    if(this.mode==='select'&&!this.selectStarted){
      // Paintbrush starts from a blank selection: if nothing has been
      // kept/removed yet, clear the mask so painting builds the subject
      // from scratch. If the user already erased/restored/inverted, keep
      // that work and paint additively instead. A stroke that starts
      // off-image (zoomed/panned, finger outside the photo) must not clear
      // yet: wait until a point lands inside the image.
      if(this.maskIsAllWhite()){
        if(bp.ix>=0&&bp.ix<this.W&&bp.iy>=0&&bp.iy<this.H) this.clearMask();
        else this.clearPending=true;
      } else this.selectStarted=true;
    }
    this.snapWorkBase();
    this.sx=this.sc.getContext('2d'); this.sx.clearRect(0,0,this.W,this.H); this.pts=[[bp.ix,bp.iy]]; this.rad=(this.size/2)/Ed.rect().s; this.stamp(0); },
  stamp(i){
    if(this.clearPending){ const bp=this.pts[this.pts.length-1];
      if(bp[0]>=0&&bp[0]<this.W&&bp[1]>=0&&bp[1]<this.H){ this.clearMask(); this.snapWorkBase(); this.clearPending=false; } }
    stampStroke(this.sx,this.pts,this.rad,this.hard/100,'#ffffff',i); const mx=this.mask.getContext('2d'); mx.save(); mx.globalCompositeOperation='copy'; mx.drawImage(this.workBase,0,0); mx.globalCompositeOperation=this.mode==='erase'?'destination-out':'source-over'; mx.globalAlpha=this.opac/100; mx.drawImage(this.sc,0,0); mx.restore(); this.dirty=true; Ed.draw(); },
  extendStroke(bp){ if(this.step!=='edit') return; if(this.mode==='lasso'){ this.lasso&&this.lasso.push([bp.ix,bp.iy]); Ed.draw(); return; } if(!this.pts) return; this.pts.push([bp.ix,bp.iy]); this.stamp(this.pts.length-1); },
  cancelStroke(){ if(this.lasso){ this.lasso=null; Ed.draw(); return; } if(this.pts){ const mx=this.mask.getContext('2d'); mx.save(); mx.globalCompositeOperation='copy'; mx.drawImage(this.base,0,0); mx.restore(); this.pts=null;
    // a cancelled first stroke never started the selection: the next stroke
    // clears again, so the user is not stuck painting onto a blank mask.
    if(this.clearedThisStroke) this.selectStarted=false;
    this.clearedThisStroke=false; this.clearPending=false; this.dirty=true; Ed.draw(); } },
  endStroke(){ if(this.lasso){ const L=this.lasso; this.lasso=null; if(L.length<3) return; const mx=this.mask.getContext('2d'); mx.save();
      if(this.lmode==='keep'){ mx.clearRect(0,0,this.W,this.H); mx.globalCompositeOperation='source-over'; } else mx.globalCompositeOperation=this.lmode==='cut'?'destination-out':'source-over';
      mx.fillStyle='#fff'; mx.beginPath(); mx.moveTo(...L[0]); for(const q of L) mx.lineTo(...q); mx.closePath(); mx.fill(); mx.restore();
      if(this.lmode==='keep') this.lmode='add', this.buildEdit(); this.pushHist(); return; }
    if(this.pts){ this.pts=null; this.clearedThisStroke=false; this.clearPending=false; this.pushHist(); } },
  down(p,ps){ this.brushDown(p,ps); }, move(p,ps){ this.brushMove(p,ps); }, up(p,ps,c){ this.brushUp(p,ps,c); },
  paint(x,R){
    if(this.step==='bg'){ checker(x,R.x,R.y,R.w,R.h); x.drawImage(this.bgPrev||Ed.cur,R.x,R.y,R.w,R.h); return; }
    if(this.dirty){
      const s=this.subj.getContext('2d'); s.save(); s.globalCompositeOperation='copy'; s.drawImage(Ed.cur,0,0); s.globalCompositeOperation='destination-in'; s.drawImage(this.mask,0,0); s.restore();
      /* Bright red selection highlight, rebuilt with the subject: solid red
         masked to the selection. The old code drew the whole photo at 0.32
         alpha here instead — a faint wash that greyed the checkerboard and
         pinked the subject without ever reading as a selection. */
      const r=this.red.getContext('2d'); r.save(); r.globalCompositeOperation='copy'; r.fillStyle='#ff2020'; r.fillRect(0,0,this.W,this.H); r.globalCompositeOperation='destination-in'; r.drawImage(this.mask,0,0); r.restore();
      this.dirty=false;
    }
    checker(x,R.x,R.y,R.w,R.h,Math.max(8,12*Ed.view.z/2));
    x.drawImage(this.subj,R.x,R.y,R.w,R.h);
    if(this.vmode==='overlay'){ x.save(); x.globalAlpha=.55; x.drawImage(this.red,R.x,R.y,R.w,R.h); x.restore(); }
  },
  overlay(x,R){ if(this.step!=='edit') return;
    if(this.lasso&&this.lasso.length>1){ x.lineWidth=2.5; x.lineJoin='round'; const path=()=>{ x.beginPath(); this.lasso.forEach((q,i)=>{ const X=R.x+q[0]*R.s,Y=R.y+q[1]*R.s; i?x.lineTo(X,Y):x.moveTo(X,Y); }); };
      path(); x.strokeStyle='#000'; x.stroke(); path(); x.setLineDash([7,5]); x.strokeStyle='#fff'; x.stroke(); x.setLineDash([]); x.fillStyle='rgba(242,242,245,.16)'; x.fill(); }
    if(this.mode!=='lasso') this.brushCursor(x);
    if(this.showSize){ x.strokeStyle='#fff'; x.lineWidth=2; x.beginPath(); x.arc(Ed.sw/2,Ed.sh/2,this.size/2,0,7); x.stroke(); }
    this.loupe(x,R); },
  apply(){ if(this.step==='edit'){ this.step='bg'; Ed.view={z:1,px:0,py:0}; this.buildBg(); return false; }
    return {t:'cutout',mask:cloneC(this.mask),feather:this.feather,bg:{...this.bg}}; },
  cancel(){ if(this.step==='bg'){ this.step='edit'; this.buildEdit(); Ed.draw(); } else Ed.endTool(); },
  subjectCanvas(){ return opCutout(Ed.cur,{mask:this.mask,feather:this.feather,bg:{mode:'none'}}); },
  async saveSticker(){ await withBusy('Saving sticker…',async()=>{ const t=trimAlpha(this.subjectCanvas()); if(!t){ toast('Nothing left to save — restore some of the photo first.'); return; }
    const s=scaledCopy(t,1024); const blob=await new Promise(r=>s.toBlob(r,'image/png')); await StickerDB.add(blob); toast((await StickerDB.persistent())?'Saved to My Stickers ✓':'Saved for this session (storage unavailable)'); }); },
  async exportPng(){ await withBusy('Rendering cutout…',async()=>{ const full=runOps(Ed.srcFull,Ed.ops()); const c=opCutout(full,{mask:this.mask,feather:this.feather,bg:{mode:'none'}}); await Exporter.open(c,{alpha:true,fmt:'png',base:'cutout'}); }); },
  // Paintbrush confirm: keep only what was painted, crop everything else
  // out (trim to the selection's bounding box) and export a transparent PNG.
  async confirmSelect(){ await withBusy('Rendering cutout…',async()=>{ const full=runOps(Ed.srcFull,Ed.ops()); const c=opCutout(full,{mask:this.mask,feather:this.feather,bg:{mode:'none'}}); const t=trimAlpha(c); if(!t){ toast('Paint the subject first — nothing is selected yet.'); return; } await Exporter.open(t,{alpha:true,fmt:'png',base:'cutout'}); }); },
},BrushMixin);

/* ---------- Konva layer tools: Text, Stickers, Add Photo ---------- */
const EMOJI='😀 😂 🥰 😍 😘 😎 🤩 🥳 😜 🤪 😇 🙈 😺 🐶 🐱 🦊 🐻 🐼 🐨 🦄 🐝 🦋 🌸 🌹 🌻 🌈 ☀️ 🌙 ⭐ ✨ ⚡ 🔥 💧 ❄️ 🍕 🍔 🍟 🍩 🍰 🧁 🍓 🍒 🍉 🥑 ☕ 🍹 🍾 🎉 🎈 🎁 🎂 💖 💕 💘 💯 💋 👑 💎 💍 🕶️ 👀 👍 👏 🙌 ✌️ 🤞 💪 🫶 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ⚽ 🏀 🎮 🎧 🎤 🎸 📸 ✈️ 🚗 🏖️ 🏔️ 🌊 🎄 🎃 👻 💀 👽 🤖 💩 🌵 🍀 🦖 🐢 🐠 🐬 🐳'.split(' ');
const LayerBase={
  enterBase(p){ this.p=p; Konva.hitOnDragEnabled=true; Konva.captureTouchEventsEnabled=true;
    const wrap=h('div',{style:'position:absolute;inset:0;z-index:2'}); Ed.stage.append(wrap); this.wrap=wrap;
    this.stage=new Konva.Stage({container:wrap,width:Ed.sw,height:Ed.sh}); this.layer=new Konva.Layer(); this.stage.add(this.layer);
    this.world=new Konva.Group(); this.layer.add(this.world);
    this.tr=new Konva.Transformer({anchorSize:26,anchorCornerRadius:13,anchorStroke:'#f2f2f5',anchorFill:'#f2f2f5',borderStroke:'#f2f2f5',borderDash:[6,4],rotateAnchorOffset:38,
      enabledAnchors:['top-left','top-right','bottom-left','bottom-right'],keepRatio:true,flipEnabled:false,padding:6,rotationSnaps:[0,90,180,270],rotationSnapTolerance:5,ignoreStroke:true});
    this.layer.add(this.tr); this.layout(); this.sel=null;
    const top=n=>{ while(n&&n.getParent()!==this.world) n=n.getParent(); return n; };
    this.stage.on('pointerdown touchstart mousedown',e=>{ const n=top(e.target); if(n) this.select(n); else if(e.target===this.stage||e.target.getParent()!==this.tr) { if(!(e.evt.touches&&e.evt.touches.length>1)) this.select(null); } });
    this.stage.on('dbltap dblclick',e=>{ const n=top(e.target); if(n&&n._item.kind==='text'&&this.editText) this.editText(n); });
    this.stage.on('touchmove',e=>{ const t=e.evt.touches; if(!t||t.length!==2||!this.sel){ this.pz=null; return; } e.evt.preventDefault();
      const d=Math.hypot(t[1].clientX-t[0].clientX,t[1].clientY-t[0].clientY), a=Math.atan2(t[1].clientY-t[0].clientY,t[1].clientX-t[0].clientX); const n=this.sel;
      if(!this.pz){ this.pz={d,a,sx:n.scaleX(),sy:n.scaleY(),r:n.rotation()}; if(n.isDragging()) n.stopDrag(); return; }
      const k=d/this.pz.d; n.scaleX(this.pz.sx*k); n.scaleY(this.pz.sy*k); n.rotation(this.pz.r+(a-this.pz.a)*180/Math.PI); this.tr.forceUpdate(); this.layer.batchDraw(); });
    this.stage.on('touchend touchcancel',()=>{ this.pz=null; });
    // keep image visible below (drawn by Ed canvas)
  },
  layout(){ const R=Ed.rect(); this.stage.size({width:Ed.sw,height:Ed.sh}); this.world.position({x:R.x,y:R.y}); this.world.scale({x:R.w/U,y:R.w/U}); this.layer.batchDraw(); },
  resize(){ this.layout(); },
  hU(){ return U*Ed.cur.height/Ed.cur.width; },
  occupied(self){ // boxes (design units) of live nodes + items applied earlier on the same geometry
    const boxes=this.world.getChildren().filter(n=>n!==self).map(n=>n.getClientRect({relativeTo:this.world}));
    const ops=Ed.ops(); for(let i=ops.length-1;i>=0;i--){ const o=ops[i]; if(['crop','rot','border','fit'].includes(o.t)) break; if(o.t==='items') o.items.forEach(it=>it.box&&boxes.push(it.box)); }
    return boxes; },
  place(n){ const W=U, H=this.hU(); const b0=n.getClientRect({relativeTo:this.world}); const w=b0.width, hh=b0.height; const occ=this.occupied(n);
    const hit=(x,y)=>occ.some(b=>x-w/2<b.x+b.width&&x+w/2>b.x&&y-hh/2<b.y+b.height&&y+hh/2>b.y);
    const cands=[[.5,.5],[.5,.72],[.5,.28],[.28,.5],[.72,.5],[.28,.28],[.72,.28],[.28,.72],[.72,.72],[.5,.88],[.5,.12],[.15,.15],[.85,.15],[.15,.85],[.85,.85]];
    for(const [u,v] of cands){ const x=clamp(u*W,w/2,W-w/2), y=clamp(v*H,hh/2,H-hh/2); if(!hit(x,y)){ n.position({x,y}); return; } }
    const k=this.world.getChildren().length-1; n.position({x:clamp(W/2+k*45,0,W),y:clamp(H/2+k*45,0,H)}); },
  addItem(it){ const fresh=it.x==null; it.x=it.x??U/2; it.y=it.y??this.hU()/2; const n=makeNode(it); n.draggable(true); this.world.add(n); if(fresh) this.place(n); this.select(n); this.layer.batchDraw(); return n; },
  select(n){ this.sel=n; this.tr.nodes(n?[n]:[]); if(n) n.moveToTop(); this.layer.batchDraw(); this.onSelect&&this.onSelect(n); },
  replaceNode(n, it){ syncItemFromNode(n); const z=n.zIndex(); const m=makeNode(it); m.draggable(true); this.world.add(m); m.zIndex(z); n.destroy(); this.select(m); return m; },
  dup(){ if(!this.sel) return; const it={...syncItemFromNode(this.sel)}; it.x=null; it.y=null; this.addItem(it); },
  del(){ if(!this.sel) return; this.sel.destroy(); this.select(null); },
  flip(){ if(!this.sel) return; this.sel.scaleX(-this.sel.scaleX()); this.layer.batchDraw(); },
  commonControls(){ this.opSl=slider('Opacity',5,100,100,v=>{ if(this.sel){ this.sel.opacity(v/100); this.layer.batchDraw(); } },null,v=>v+'%');
    return [h('div',{class:'row scroll'}, ...this.actionChips()), this.opSl]; },
  actionChips(){ return [chip('Duplicate',{icon:'dup',onclick:()=>this.dup()}), chip('Flip',{icon:'flipH',onclick:()=>this.flip()}), chip('Delete',{icon:'trash',onclick:()=>this.del()}), chip('To front',{icon:'layout',onclick:()=>{ this.sel&&this.sel.moveToTop(); this.tr.moveToTop(); this.layer.batchDraw(); }})]; },
  onSelect(n){ this.opSl&&this.opSl.set(n?Math.round(n.opacity()*100):100); this.onSel2&&this.onSel2(n); },
  items(){ return this.world.getChildren().map(n=>({...syncItemFromNode(n),box:n.getClientRect({relativeTo:this.world})})); },
  apply(){ const items=this.items(); return items.length?{t:'items',items}:null; },
  exit(){ this.stage&&this.stage.destroy(); this.wrap&&this.wrap.remove(); },
};
function askText(initial=''){ return new Promise(res=>{ const s=$('#txSheet'), i=$('#txIn'); i.value=initial; s.classList.add('on'); setTimeout(()=>i.focus(),50);
  const done=v=>{ s.classList.remove('on'); $('#txOk').onclick=$('#txCancel').onclick=null; i.blur(); res(v); };
  $('#txOk').onclick=()=>done(i.value.trim()); $('#txCancel').onclick=()=>done(null); }); }
const TextTool=Object.assign({ id:'text', name:'Text', icon:'text',
  async enter(p){ this.enterBase(p); this.tab='font';
    const acts=h('div',{class:'row scroll'}, chip('Add',{icon:'plus',onclick:()=>this.newText()}), chip('Edit',{icon:'text',onclick:()=>this.sel&&this.editText(this.sel)}),
      chip('Align',{key:'align',onclick:()=>{ const a=['center','left','right']; const cur=this.sel&&this.sel._item.align||'center'; this.setProp({align:a[(a.indexOf(cur)+1)%3]}); }}),
      chip('Shadow',{key:'shadow',onclick:()=>this.setProp({shadow:!(this.sel&&this.sel._item.shadow)})}), ...this.actionChips());
    const seg=h('div',{class:'seg',role:'tablist'}); this.body=h('div',{class:'tbody'});
    [['font','Font'],['fill','Color'],['stroke','Outline'],['bg','Highlight'],['opacity','Opacity']].forEach(([m,n])=>{ const b=h('button',{class:m==='font'?'sel':'',role:'tab','data-tab':m},n); b.onclick=()=>{ selectIn(seg,b); this.tab=m; this.showTab(); }; seg.append(b); });
    p.append(seg,this.body,acts); this.showTab();
    this.onSel2=()=>{ if(!this._quiet) this.showTab(); };
    await this.newText();
  },
  showTab(){ const B=this.body; if(!B) return; B.innerHTML=''; const it=this.sel&&this.sel._item; const m=this.tab;
    if(m==='font'){ const fonts=h('div',{class:'row scroll'}); FONTS.forEach((F,i)=>{ const c=h('button',{class:'chip'+((it?it.font:0)===i?' sel':''),style:`font-family:${F.f};font-weight:${/\d|bold/.test(F.s)?F.s.replace('italic ',''):'normal'};font-style:${F.s.includes('italic')?'italic':'normal'}`},F.n); c.onclick=()=>{ selectIn(fonts,c); this.setProp({font:i}); }; fonts.append(c); }); B.append(fonts); }
    if(m==='fill') B.append(swatchRow(it?it.fill:'#ffffff',c=>this.setProp({fill:c})));
    if(m==='stroke'){ const w=it?it.strokeW||0:0; B.append(swatchRow(w>0?it.stroke:'none',c=>{ if(c==='none') this.setProp({strokeW:0}); else this.setProp({stroke:c,strokeW:Math.max(this.sel&&this.sel._item.strokeW||0,6)}); this.stSl&&this.stSl.set(this.sel?this.sel._item.strokeW:0); },{none:true}));
      this.stSl=slider('Width',0,30,w,v=>this.setProp({strokeW:v},true)); B.append(this.stSl); }
    if(m==='bg') B.append(swatchRow(it&&it.bg||'none',c=>this.setProp({bg:c}),{none:true}));
    if(m==='opacity'){ this.opSl=slider('Opacity',5,100,it?Math.round((it.opacity??1)*100):100,v=>{ if(this.sel){ this.sel.opacity(v/100); this.sel._item.opacity=v/100; this.layer.batchDraw(); } },null,v=>v+'%'); B.append(this.opSl); }
    fillIcons(B);
  },
  async newText(){ const t=await askText(''); if(!t) return; const prev=this.sel&&this.sel._item; this.addItem({kind:'text',text:t,font:prev?prev.font:0,fill:prev?prev.fill:'#ffffff',stroke:'#000000',strokeW:0,align:'center',bg:'none',opacity:1,shadow:true}); },
  async editText(n){ const t=await askText(n._item.text); if(t==null) return; if(!t){ this.select(n); this.del(); return; } n._item.text=t; this.replaceNode(n,n._item); },
  setProp(o,keepTab){ if(!this.sel) return toast('Tap a text first'); const it=syncItemFromNode(this.sel); Object.assign(it,o); this._quiet=keepTab; this.replaceNode(this.sel,it); this._quiet=false; },
},LayerBase);
const StickerTool=Object.assign({ id:'sticker', name:'Stickers', icon:'sticker',
  async enter(p){ this.enterBase(p);
    const seg=h('div',{class:'seg'}); const area=h('div',{style:'margin:8px 0;max-height:26vh;overflow-y:auto'});
    const showEmoji=()=>{ area.innerHTML=''; const g=h('div',{class:'grid'}); EMOJI.forEach(e=>g.append(h('button',{onclick:()=>this.addItem({kind:'emoji',ch:e,opacity:1})},e))); area.append(g); };
    const showMine=async()=>{ area.innerHTML=''; const recs=await StickerDB.all(); if(!recs.length){ area.append(h('div',{class:'empty'},'No saved stickers yet. Use Cutout → Save sticker.')); return; }
      const g=h('div',{class:'grid'}); for(const r of recs){ const url=URL.createObjectURL(r.blob); const b=h('button',{'data-sticker':r.id},h('img',{src:url})); b.onclick=async()=>{ const c=await blobToCanvas(r.blob); const w=420, hh=w*c.height/c.width; this.addItem({kind:'img',img:c,w,h:hh,opacity:1}); }; g.append(b); } area.append(g); };
    [['e','Emoji',showEmoji],['m','My Stickers',showMine]].forEach(([k,n,f],i)=>{ const b=h('button',{class:i?'':'sel','data-k':k},n); b.onclick=()=>{ selectIn(seg,b); f(); }; seg.append(b); });
    p.append(seg,area,...this.commonControls()); showEmoji();
  },
},LayerBase);
const PhotoTool=Object.assign({ id:'addphoto', name:'Add Photo', icon:'addphoto',
  async enter(p){ this.enterBase(p);
    p.append(h('div',{class:'row scroll'},chip('Add photo',{icon:'plus',onclick:()=>this.pick()})),...this.commonControls(),h('div',{class:'meta'},'Lower the opacity to blend photos together.'));
    await this.pick(); },
  async pick(){ const f=(await pickFiles('#fileOne'))[0]; if(!f) return; await withBusy('Loading photo…',async()=>{ const c=await loadImageFile(f,2048); const w=560, hh=w*c.height/c.width; this.addItem({kind:'img',img:c,w,h:hh,opacity:1}); }); },
},LayerBase);
const TOOLS=[CropTool,RotateTool,FxTool,AdjustTool,CutoutTool,TextTool,StickerTool,PhotoTool,DrawTool,CloneTool,BorderTool,FitTool];
