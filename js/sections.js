'use strict';

// Sections and clips are named windows into the real tracks. They never
// replace the user's flat note/event arrays or create linked hidden takes.
const Sections=(()=>{
  const links=typeof module!=='undefined'?require('./clip-links'):ClipLinks;
  const keys=typeof module!=='undefined'?require('./key-pressure'):KeyPressure;
  const list=(p,t)=>t?t.clips:p.sections;
  const tracks=(p,t)=>t?[t]:p.tracks;
  const inside=(clip,b)=>b>=clip.start-1e-8 && b<clip.end-1e-8;
  const duration=c=>c.end-c.start;
  const title=(name,idx)=>String(name||'片段').slice(0,50)+' '+(idx+1);
  function validate(c){
    if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end>1e7 || duration(c)<1/480)
      throw Error('区间需要有效的起点和终点');
  }
  function count(p,t,clip){
    let n=0;
    for(const track of tracks(p,t))for(const note of track.notes)if(inside(clip,note.startTime))n++;
    return n;
  }
  function transfer(p,t,clip,{to,copies=1,move=false,controls=true,session}){
    validate(clip);
    if(move)copies=1;
    if(!Number.isInteger(copies)||copies<1||copies>64||!Number.isFinite(to)||to<0 || to+duration(clip)*copies>1e7)
      throw Error('起拍应为非负数，重复次数应在 1–64 之间');
    const target=list(p,t);
    const windows=Array.from({length:copies},(_,i)=>({
      start:to+duration(clip)*i,end:to+duration(clip)*(i+1)
    }));
    // A section may be merged into existing material. Only repair joins
    // between these copies and their source, never a bystander's pedal.
    const seams=[];
    if(controls&&!move){
      for(const [i,w] of windows.entries())if(i||Math.abs(w.start-clip.end)<1e-8)
        seams.push({start:w.start,end:w.start});
      if(Math.abs(windows.at(-1).end-clip.start)<1e-8)seams.push({start:clip.start,end:clip.start});
    }
    const selected=[],changes=[],placed=[];
    // The same note may own a prefix on a different MTrk, before the
    // section, or on its final release. Project each such event once per
    // destination, never once per receiver of a shared poly-pressure point.
    const source=tracks(p,t),extra=new Set(),follow=new Set(),shared=new Set();
    const bound=move||controls?(session?keys.bindings(p,session.pressureState):keys.bindings(p)):null;
    const keyed=bound?.size&&count(p,t,clip);
    const takes=(owner,n)=>(!t||t===owner)&&inside(clip,n.startTime);
    const edges=new Map(),images=new Map();
    if(keyed)for(const [e,b] of bound){
      if(b.n){
        if(!takes(b.t,b.n))continue;
        edges.set(e,b);
        if(!images.has(b.n))images.set(b.n,[]);
        // Moving the window should not move a controller drawn before A
        // if it can still reach the same note. A copy needs a new packet.
        if(move&&e.beat<clip.start-1e-8)continue;
        if(controls)images.set(e,[]);
      }else{
        if(!b.rows.some(x=>takes(x.t,x.note)))continue;
        if(b.rows.some(x=>!takes(x.t,x.note)))shared.add(e);
      }
      follow.add(e);
      if(controls&&t&&b.owner!==t)extra.add(b.owner);
    }
    let total=0;
    const affected=extra.size?[...source,...extra]:source;
    for(const track of affected){
      const borrowed=extra.has(track);
      const notes=borrowed?[]:track.notes.filter(n=>inside(clip,n.startTime));
      const events=controls?track.events.filter(e=>{
        if(keyed&&bound.has(e))return follow.has(e);
        return !borrowed&&(inside(clip,e.beat)||
          (Math.abs(e.beat-clip.end)<1e-8 && e.type==='cc' && [64,66,67].includes(e.number) && e.value<64));
      }):[];
      total+=(notes.length+events.length)*copies;
      if(total>250000)throw Error('一次处理的事件过多，请分段编排');
      const moved=new Set(move?[...notes,...events.filter(e=>!shared.has(e))]:[]);
      const newNotes=track.notes.filter(n=>!moved.has(n)),newEvents=track.events.filter(e=>!moved.has(e));
      const firstNote=newNotes.length,firstEvent=newEvents.length;
      for(const {start} of windows){
        const d=start-clip.start;
        // Move the original tick-local order with the keys and pedals.
        for(const n of notes){
          const note=links.note(n,d,p);
          if(note.endTime>1e7)throw Error('片段超出工程时间范围');
          newNotes.push(note);selected.push(note);
          images.get(n)?.push(note);
        }
        for(const e of events){
          if(!d&&(!move||shared.has(e))&&bound?.get(e)?.rows)continue;
          const point=links.event(e,d,p);
          newEvents.push(point);
          images.get(e)?.push(point);
        }
      }
      if(seams.length&&(notes.length||events.length))placed.push([{...track,
        notes:notes.concat(newNotes.slice(firstNote)),events:events.concat(newEvents.slice(firstEvent))},seams]);
      changes.push({track,notes:newNotes,events:newEvents});
    }
    // This editor merges into existing material. Keep such edits local.
    if(move)links.isolate(affected,clip.start,clip.end);
    links.isolate(affected,to,to+duration(clip)*copies);
    links.prune(p.tracks);
    // Only mutate after validating every target.
    if(placed.length)links.placedOrder(placed);
    for(const {track,notes,events} of changes){
      track.notes=notes;track.events=events.sort((a,b)=>a.beat-b.beat);
    }
    if(edges.size){
      // Track iteration order need not match wire order. Use the original
      // prefix sequence for each copy after seam repairs and validation.
      const packets=[];
      for(const [e,b] of edges)for(const [i,n] of images.get(b.n).entries())
        packets.push({t:b.owner,e:images.get(e)?.[i]||e,n,off:b.off});
      keys.reattach(p,packets);
    }
    if(move){
      clip.end=to+duration(clip);clip.start=to;
      if(!target.includes(clip))target.push(clip);
    }else{
      if(!target.includes(clip))target.push({...clip});
      for(const [i,window] of windows.entries())target.push({...window,name:title(clip.name,i+1)});
    }
    target.sort((a,b)=>a.start-b.start);
    return selected;
  }
  function draw(r){
    const {s,ctx:c}=r;
    if(!s.p.sections?.length && !s.current.clips?.length)return;
    c.save();c.beginPath();c.rect(r.gutter,0,r.w-r.gutter,r.band);c.clip();
    c.font='10px system-ui';c.textAlign='left';
    const labelled=new Set();
    for(const t of [null,s.current]){
      for(const a of list(s.p,t)){
        const x=r.x(a.start),x2=r.x(a.end);
        if(x>r.w || x2<=r.gutter)continue;
        c.fillStyle=t?t.color:'#b8adff';
        c.fillRect(x,t?0:r.band-2,x2-x,2);
        if(!(s.p.range || r.down?.range) && x2-x>44 && !labelled.has(a.start)){
          const label=TimelineFollow.fitCaption(c,displayMarker(a.name),x2-x-10);
          if(label)c.fillText(label,x+5,r.band/2);
          labelled.add(a.start);
        }
      }
    }
    c.restore();
  }
  // Navigation is a read-only projection. Keep MIDI markers available even
  // after adding a first native section. A cue or a lyric is not a section.
  function passages(p,length){
    const byBeat=new Map();
    for(const m of p.markers||[]){
      if(m.type!==6 || !m.text.trim() || byBeat.has(m.beat))continue;
      byBeat.set(m.beat,{name:m.text,start:m.beat});
    }
    for(const c of p.sections||[])byBeat.set(c.start,{...c});
    const entries=[...byBeat.values()].sort((a,b)=>a.start-b.start);
    for(let i=0;i<entries.length;i++){
      const c=entries[i],next=entries[i+1]?.start;
      c.end=Math.min(c.end??next??Math.max(length,c.start),next??Infinity);
    }
    return entries;
  }
  function locate(beat){
    if(s.recording || roll.down)return;
    const range=s.p.range;
    if(s.loop && range && (beat<range.start || beat>=range.end)){
      s.loop=false;
      toast('已暂停区间循环，保留 A–B 范围');
    }
    s.seek(beat);
    roll.auto=false;roll.left=Math.max(0,beat-.4);roll.draw();
    Arrangement.follow(beat,true);
  }
  function open(focus=null,focusTrack=null){
    if(s.recording||roll.down)return;
    const p=s.p;
    const selection=Edits.bounds(s.selected);
    const base=s.clock.locate(s.beat).start;
    const from=p.range || selection || {start:base,end:base+s.clock.meter(base).bar};
    const entries=[];
    for(const t of [null,...p.tracks])for(const c of list(p,t))entries.push({t,c});
    entries.sort((a,b)=>a.c.start-b.c.start);
    const current=focus || {name:(p.range?'循环':selection?'选区':'段落')+' '+(entries.length+1),start:from.start,end:from.end};
    modal('段落与片段','<div id="sectionShelf"></div>'+
      '<div id="sectionLine" title="拖动区间设置目标起拍，按 Alt 暂时跳过吸附"><i></i><b></b></div>'+
      '<div class="sectionForm">'+
      '<label>范围<select id="clipScope"></select></label><label>名称<input id="clipName" maxlength="56"></label>'+
      '<label>起拍<input type="number" min="0" step="any" id="clipStart"></label>'+
      '<label>终点<input type="number" min="0" step="any" id="clipEnd"></label></div>'+
      '<div class="clipTools row"><button id="clipSave" class="outlined"></button><button id="clipSeek">定位</button><button id="clipLoop">循环</button>'+
      '<button id="clipSelect">选择音符</button><span class="spacer"></span><button id="clipDrop">移除标记</button></div>'+
      '<hr><div class="sectionForm"><label>目标起拍<input type="number" min="0" step="any" id="clipTo"></label>'+
      '<label>复制次数<input id="clipCount" type="number" min="1" max="64" value="1"></label></div>'+
      '<label class="copyCC"><input id="clipCC" type="checkbox" checked> 同时处理控制曲线和换音色事件</label>'+
      '<p class="clipHelp">拖动上方色块选择目标拍。按起音归属片段，复制或移动时与目标音符合并。速度、拍号和其他标记保留在原位。</p>'+
      '<div class="buttons"><output id="clipInfo"></output><span class="spacer"></span>'+
      '<button id="clipMove">移动一次</button><button id="clipCopy" class="primary">复制</button></div>',true);
    dialog.classList.add('sectionEditor');
    const shelf=$('sectionShelf'),scope=$('clipScope'),line=$('sectionLine');
    const choose=document.createElement('button');
    choose.textContent=p.range?'＋ A–B':selection?'＋ 选区':'＋ 当前小节';
    choose.onclick=()=>open();active(choose,!focus);shelf.append(choose);
    for(const {t,c} of entries){
      const name=t?displayTrackName(t):I18n.t('全部音轨');
      const b=document.createElement('button');b.translate=false;b.textContent=displayMarker(c.name);
      b.title=name+' · '+formatted(c.start)+'–'+formatted(c.end);
      const label=document.createElement('small');label.textContent=name;b.append(label);
      b.onclick=()=>open(c,t);active(b,c===focus);shelf.append(b);
    }
    scope.add(new Option('全部音轨 · 段落',''));
    for(const [i,t] of p.tracks.entries()){
      const option=new Option((i+1)+' · '+displayTrackName(t),i);
      option.translate=false;scope.add(option);
    }
    scope.value=focusTrack?String(p.tracks.indexOf(focusTrack)):'';
    scope.disabled=!!focus;
    $('clipStart').value=current.start;$('clipEnd').value=current.end;$('clipTo').value=current.end;
    $('clipName').value=current.name;$('clipDrop').hidden=!focus;
    $('clipSave').textContent=focus?'更新标记':'保存标记';
    const t=()=>scope.value===''?null:p.tracks[+scope.value];
    const values=()=>({name:$('clipName').value.trim()||'片段',start:$('clipStart').valueAsNumber,end:$('clipEnd').valueAsNumber});
    const to=()=>$('clipTo').valueAsNumber;
    let extent=1,drag;
    const info=$('clipInfo');
    const warn=err=>{info.textContent=err.message;info.classList.add('warn');};
    function update(){
      const c=values();
      try{validate(c);}catch(err){warn(err);return;}
      info.textContent=count(p,t(),c)+' 音 · '+formatted(duration(c))+' 拍';info.classList.remove('warn');
      if(!drag)extent=Math.max(s.length,c.end,(to()||0)+duration(c),8)+s.clock.meter(c.end).bar;
      for(const [i,b] of [c.start,to()].entries()){
        const el=line.children[i];el.style.left=100*b/extent+'%';el.style.width=100*duration(c)/extent+'%';
        el.textContent=formatted(b);
      }
    }
    for(const el of $$('.sectionForm input, .sectionForm select'))el.oninput=update;
    line.onpointerdown=e=>{
      if(e.button!==0)return;
      if(e.isTrusted)line.setPointerCapture(e.pointerId);
      const bounds=line.getBoundingClientRect();
      const pos=(e.clientX-bounds.left)*extent/bounds.width;
      drag={offset:e.target===line?duration(values())/2:pos-(e.target===line.lastElementChild?to():values().start),bounds};
      line.onpointermove(e);
    };
    line.onpointermove=e=>{
      if(!drag)return;
      let pos=(e.clientX-drag.bounds.left)*extent/drag.bounds.width-drag.offset;
      if(!e.altKey)pos=Math.round(pos/s.step)*s.step;
      $('clipTo').value=formatted(bound(pos,0,extent-duration(values())));update();
    };
    line.onpointerup=line.onlostpointercapture=line.onpointercancel=()=>{drag=null;update();};
    function withClip(fn){
      return ()=>{
        const c=values();
        try{validate(c);fn(c,t());}catch(err){warn(err);}
      };
    }
    $('clipSave').onclick=withClip((c,track)=>{
      const clips=list(p,track);
      const saved=focus||c;
      if(focus){
        if(focus.link && (focus.start!==c.start || focus.end!==c.end))delete focus.link;
        Object.assign(focus,c);
      }else clips.push(saved);
      clips.sort((a,b)=>a.start-b.start);s.commit();open(saved,track);
    });
    $('clipDrop').onclick=()=>{
      const clips=list(p,focusTrack),i=clips.indexOf(focus);
      if(i>=0)clips.splice(i,1);
      s.commit();open();
    };
    function jump(c,track){
      dialog.close();if(track)s.choose(p.tracks.indexOf(track));
      locate(c.start);
    }
    $('clipSeek').onclick=withClip(jump);
    $('clipLoop').onclick=withClip((c,track)=>{s.setRange(c.start,c.end);jump(c,track);if(!s.running)s.start();});
    $('clipSelect').onclick=withClip((c,track)=>{
      jump(c,track);
      s.selected=new Set(tracks(p,track).filter(tr=>tr.visible).flatMap(tr=>tr.notes.filter(n=>inside(c,n.startTime))));
      s.change('selection');
    });
    for(const move of [false,true])$(move?'clipMove':'clipCopy').onclick=withClip((c,track)=>{
      const edited=focus && (focus.start!==c.start||focus.end!==c.end||focus.name!==c.name);
      if(edited)throw Error('请先更新标记');
      const at=to(),copies=$('clipCount').valueAsNumber;
      const notes=transfer(p,track,focus||c,{to:at,copies,move,controls:$('clipCC').checked,session:s});
      if(track)s.choose(p.tracks.indexOf(track));
      s.selected=new Set(notes);s.commit();dialog.close();
      roll.left=Math.max(0,at-.5);roll.auto=false;roll.draw();
      toast((move?'移动':'复制')+'完成 · '+notes.length+' 个音符，可撤销');
    });
    update();
    shelf.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'center'});
  }
  return {open,transfer,draw,inside,count,passages,locate};
})();
if(typeof module!=='undefined')module.exports=Sections;
