'use strict';

I18n.add({'和弦轨…':'Chord track…','分析 · 伴奏':'Analysis · backing','和弦轨选项':'Chord track options',
  '展开和弦轨':'Show chord track','收起和弦轨':'Hide chord track','和弦标记':'Chord markers',
  '和弦标记数据有误':'Invalid chord markers','和弦伴奏参数有误':'Invalid accompaniment settings',
  '分析和弦…':'Analyze chords…','编辑和弦…':'Edit chord…','插入和弦…':'Add chord…','写入伴奏…':'Add backing…',
  '标出和弦内外音':'Show chord tones','含转位与延伸音':'Inversions & extensions','钢琴 · 贝斯':'Piano · bass','整曲 · 选段':'Song · region',
  '标记与伴奏':'Chords & backing','显示和弦轨':'Show chord track','隐藏和弦轨':'Hide chord track','和弦轨':'Chord track'});
for(const [label,name] of [['和弦轨…','piano'],['分析和弦…','search'],['编辑和弦…','pencil'],['插入和弦…','plus'],
  ['写入伴奏…','note'],['标出和弦内外音','velocity'],['显示和弦轨','eye'],['隐藏和弦轨','hide']])actionIcons.set(label,name);

const ChordLane=(()=>{
  const C=ChordTrack,tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const rail=$('chordRail'),reveal=$('chordReveal'),marks=$('chordMarks'),options=$('chordOptions'),needle=$('chordNeedle');
  const bars=()=>s.p.chords||empty,empty=[];
  let shading=true,held=null,revision=null,layout='',current=null,items=new Map(),oldDocument;
  const covered=()=>held?.preview||bars();
  const pos=beat=>{
    const a=s.clock.locate(beat);
    return a.bar+'.'+a.part+(a.tick?'.'+a.tick:'');
  };
  const tag=c=>c.symbol+(c.uncertain&&c.symbol!=='?'?' ?':'');
  const caption=c=>{
    const d=C.describe(c.symbol);
    return [tag(c),d.notes.join(' '),c.candidates?.filter(t=>t!==c.symbol).join(' / '),
      pos(c.start)+' → '+pos(c.end)].filter(Boolean).join(' · ');
  };
  function reason(e){
    return ({
      time:tr('请检查起点与时长。','Check the start and duration.'),
      long:tr('范围过长，请选分段或较低分析密度。','Use a shorter region or wider analysis intervals.'),
      symbol:tr('请输入和弦名，如 Dm7、Cmaj9/E 或 N.C.','Use a symbol such as Dm7, Cmaj9/E or N.C.'),
      style:tr('请检查伴奏参数。','Check accompaniment settings.'),
      empty:tr('未找到已确认的和弦。','No confirmed chords found.'),
      changed:tr('已保留手工修改，请写入新轨。','Hand edits preserved. Use a new track.'),
      record:tr('请先停止录制。','Stop recording first.'),
      overlap:tr('标记的时间有重叠。','The markers overlap.')
    })[e.message]||tr('无法处理这段和弦。','Unable to process these chords.');
  }
  function show(value=true){
    if(roll.down||held)return;
    Motion.inset($('rollSurface'),rail,()=>{
      rail.hidden=!value;
      reveal.setAttribute('aria-expanded',String(value));
      reveal.title=I18n.t(value?'收起和弦轨':'展开和弦轨');
      $('rollPane').classList.toggle('chordOpen',value);
      revision=null;layout='';current=null;
      roll.resize();
    });
  }
  function change(next,links){
    const result=C.change(s,next,links);
    if(result.skipped.length)toast(result.skipped.length+tr(' 轨已手工修改，保留原音符并解除联动。',' edited parts preserved and unlinked.'));
    revision=null;if(rail.hidden)show();else roll.draw();
    return result;
  }
  function menuAt(anchor,beat=s.beat){
    if(s.recording||roll.down||held)return;
    const row=C.at(bars(),beat);
    popup(anchor,[
      '标记与伴奏',
      ...(row?[['编辑和弦…',()=>openEdit(row),tag(row)]]:[]),
      ['插入和弦…',()=>openEdit(null,beat),pos(beat)],
      ['分析和弦…',()=>openScan(),'整曲 · 选段'],
      ['写入伴奏…',()=>openBacking(),'钢琴 · 贝斯',!bars().length],
      null,['标出和弦内外音',()=>{shading=!shading;show();},shading?'✓':''],
      [rail.hidden?'显示和弦轨':'隐藏和弦轨',()=>show(rail.hidden)]
    ]);
  }
  function hint({n,t},beat){
    if(rail.hidden||!shading||C.drums(t))return '';
    const row=C.at(covered(),beat);
    if(!row)return '';
    const d=C.describe(row.symbol);
    return d.silent?'':' · '+tag(row)+' · '+(d.pcs.has(Project.pitch(t,n.midiNote)%12)?tr('和弦音','Chord tone'):tr('和弦外音','Non-chord tone'));
  }
  function highlight(rows,roll){
    const c=roll.ctx;
    c.save();c.beginPath();c.rect(roll.gutter,roll.ruler,roll.w-roll.gutter,roll.height);c.clip();
    for(const {t,n,y,row} of roll.notes){
      if(C.drums(t)||n.muted||!n.velocity||row<4)continue;
      const from=Math.max(n.startTime,roll.left),to=Math.min(Project.events.keyUp(n),roll.left+roll.visible);
      const pitch=Project.pitch(t,n.midiNote);
      if(pitch<0||pitch>127)continue;
      for(let i=Math.max(0,Project.events.upper(rows,from,'start')-1);i<rows.length&&rows[i].start<to;i++){
        const marker=rows[i];
        if(marker.end<=from)continue;
        const d=C.describe(marker.symbol);
        if(d.silent)continue;
        const inside=d.pcs.has(pitch%12);
        const x=roll.x(Math.max(from,marker.start)),right=roll.x(Math.min(marker.end,to));
        c.fillStyle=inside?'#79ffcd':'#ffaf78';
        c.fillRect(x+1.5,y+row-3,Math.max(2,right-x-3.5),Math.min(2,row/4));
      }
    }
    c.restore();
  }
  function overlay(view){
    if(!rail.hidden && shading && covered().length)highlight(covered(),view);
  }
  function paint(){
    if(reveal.style.width!==roll.gutter+'px')reveal.style.width=roll.gutter+'px';
    if(oldDocument!==s.documentRef){
      oldDocument=s.documentRef;
      if(held)held=null;
    }
    const key=[roll.ppb,roll.gutter,roll.left,roll.w,I18n.lang,s.recording,held?.preview?1:0].join('/');
    if(rail.hidden)return;
    const rows=covered();
    if(revision===rows&&layout===key)return;
    revision=rows;layout=key;
    const g=roll.gutter;
    rail.style.setProperty('--cg',g+'px');
    options.disabled=s.recording;
    const keep=new Map(),frag=document.createDocumentFragment();
    const begin=Math.max(0,Project.events.upper(rows,roll.left,'start')-1);
    let lastX=-Infinity;
    for(let i=begin;i<rows.length;i++){
      const row=rows[i];
      if(row.start>roll.left+roll.visible)break;
      if(row.end<=roll.left)continue;
      const x=roll.x(row.start)-g,z=Math.min(roll.w-g,roll.x(row.end)-g),left=Math.max(0,x);
      if(z<=0||left<lastX+1.5&&z-left<1.5)continue;
      lastX=left;
      let b=items.get(i);
      if(!b){
        b=document.createElement('button');b.className='chordMark';b.dataset.index=i;
        b.innerHTML='<b></b><small></small>';frag.append(b);
      }
      const d=C.describe(row.symbol),text=tag(row);
      b.style.width=Math.max(1,z-left-1)+'px';b.style.transform='translateX('+left+'px)';
      b.style.setProperty('--root',d.silent?'#979ba9':Project.colors[d.root%Project.colors.length]);
      b.classList.toggle('uncertain',!!row.uncertain);
      b.classList.toggle('manual',!!row.manual);
      b.classList.toggle('held',held?.i===i);
      if(b.firstElementChild.textContent!==text)b.firstElementChild.textContent=text;
      const notes=z-left>90?d.notes.join(' '):'';
      if(b.lastElementChild.textContent!==notes)b.lastElementChild.textContent=notes;
      const title=caption(row);
      if(b.title!==title){b.title=title;b.setAttribute('aria-label',title);}
      b.disabled=s.recording;
      keep.set(i,b);
    }
    for(const [i,b] of items)if(!keep.has(i))b.remove();
    items=keep;marks.append(frag);
    marks.classList.toggle('blank',!rows.length);
    marks.dataset.prompt=tr('点此分析或添加和弦','Analyze or add chords here');
    current=null;
  }
  function follow(beat,x){
    if(rail.hidden)return;
    needle.hidden=x<roll.gutter||x>roll.w;
    needle.style.transform='translateX('+x+'px)';
    const rows=covered(),index=Project.events.upper(rows,beat,'start')-1;
    const pick=rows[index]?.end>beat?index:-1;
    if(current===pick)return;
    current=pick;
    for(const [i,b] of items)b.classList.toggle('current',i===pick);
  }
  function locate(e){
    const r=marks.getBoundingClientRect();
    return roll.left+(e.clientX-r.left)*(roll.w-roll.gutter)/(Math.max(1,r.width)*roll.ppb);
  }
  function edge(c,at,touch){
    const threshold=Math.min(touch?12:7,(c.end-c.start)*roll.ppb*.24);
    return Math.abs(at-c.start)*roll.ppb<threshold?'start':Math.abs(at-c.end)*roll.ppb<threshold?'end':'move';
  }
  function drag(e){
    if(!held){
      const mark=e.target.closest('.chordMark'),row=bars()[+mark?.dataset.index];
      if(row)mark.style.cursor=edge(row,locate(e),false)==='move'?'grab':'ew-resize';
      return;
    }
    if(e.pointerId!==held.id||held.rows!==bars())return;
    if(Math.abs(e.clientX-held.x)<3&&!held.preview)return;
    const anchor=held.edge==='end'?held.row.end:held.row.start,raw=anchor+locate(e)-held.beat;
    const aligned=e.altKey?raw:s.snap?s.quantize(raw,true):Math.round(raw*s.p.ppq)/s.p.ppq;
    held.preview=C.drag(held.rows,held.row,held.edge,aligned-anchor,s.p.ppq);
    roll.draw();
  }
  function release(e,cancel=false){
    if(!held||e&&e.pointerId!==held.id)return;
    const d=held;held=null;
    if(!cancel&&d.rows===bars()&&!s.recording&&!dialog.open){
      if(!d.preview){openEdit(d.row);return;}
      if(d.preview!==d.rows)try{change(d.preview);}catch(err){toast(reason(err));}
    }
    revision=null;roll.draw();
  }
  marks.onpointerdown=e=>{
    if(held||e.button!==0||s.recording||roll.down)return;
    Motion.settleForEditing();
    const b=e.target.closest('.chordMark'),beat=locate(e);
    if(!b){
      e.stopPropagation();
      if(!bars().length)menuAt(e,Math.max(0,beat));
      else openEdit(null,Math.max(0,beat));
      return;
    }
    const i=+b.dataset.index,row=bars()[i];
    if(!row)return;
    held={i,row,rows:bars(),id:e.pointerId,x:e.clientX,beat,edge:edge(row,beat,e.pointerType==='touch')};
    if(e.isTrusted)marks.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  marks.onpointermove=drag;
  marks.onpointerup=e=>release(e);
  marks.onpointercancel=marks.onlostpointercapture=e=>release(e,true);
  marks.onclick=e=>{
    const b=e.target.closest('.chordMark');
    if(e.detail===0&&b&&!held&&!s.recording&&!dialog.open)openEdit(bars()[+b.dataset.index]);
  };
  marks.oncontextmenu=e=>{e.preventDefault();menuAt(e,locate(e));};
  marks.addEventListener('wheel',e=>{
    e.preventDefault();if(held)return;
    if(e.ctrlKey||e.metaKey)roll.zoom(1.1**-Math.sign(e.deltaY),false,{x:roll.x(locate(e))});
    else{roll.left+=(e.deltaX||e.deltaY)/roll.ppb;roll.auto=false;roll.draw();}
  },{passive:false});
  reveal.onclick=()=>show(rail.hidden);
  options.onclick=()=>menuAt(options);
  options.oncontextmenu=reveal.oncontextmenu=e=>{e.preventDefault();menuAt(e);};
  for(const el of [rail,reveal])el.onkeydown=e=>{
    if(['Tab','Enter','Space','ArrowLeft','ArrowRight','ArrowDown'].includes(e.code))e.stopPropagation();
    if(e.code==='ArrowDown'){
      e.preventDefault();menuAt(e.target);menu.querySelector('button:enabled')?.focus();return;
    }
    if(!['ArrowLeft','ArrowRight'].includes(e.code)||!e.target.matches('.chordMark'))return;
    e.preventDefault();
    const i=+e.target.dataset.index,row=bars()[i],direction=e.code==='ArrowRight'?1:-1;
    if(e.shiftKey&&!s.recording){
      const step=s.snap?s.step:s.clock.meter(row.start).unit/4;
      try{change(C.drag(bars(),row,'end',step*direction,s.p.ppq));}catch(err){toast(reason(err));}
    }else{
      const next=i+direction;
      if(!bars()[next])return;
      if(!items.has(next)){roll.left=Math.max(0,bars()[next].start-.1*roll.visible);roll.draw();}
      items.get(next)?.focus({preventScroll:true});
    }
  };
  window.addEventListener('blur',()=>release(null,true));
  window.addEventListener('keydown',e=>{
    if(!held)return;
    if(e.code==='Escape'){e.preventDefault();e.stopPropagation();release(null,true);}
    else if(e.metaKey||e.ctrlKey||['Delete','Enter','Home'].includes(e.code)){e.preventDefault();e.stopPropagation();}
  },true);

  const select=(id,rows)=>'<select id="ct'+id+'">'+rows.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select>';
  const field=(label,body)=>'<label><span>'+label+'</span>'+body+'</label>';
  const number=(id,v,min,max,step='any')=>'<input id="ct'+id+'" type="number" value="'+v+'" min="'+min+'" max="'+max+'" step="'+step+'" required>';
  const box=(id,label,on)=>'<label class="ctCheck"><input id="ct'+id+'" type="checkbox" '+(on?'checked':'')+'>'+label+'</label>';
  const el=key=>$('ct'+key);
  const links=()=>s.p.tracks.filter(t=>t.chordPart);
  const wanted=()=>new Set($$('#ctLinks input:checked').map(b=>s.p.tracks[+b.value]));
  function linkControls(){
    if(!links().length)return '';
    return '<div id="ctLinks"><b>'+tr('联动伴奏','Update backing')+'</b>'+links().map(t=>{
      const i=s.p.tracks.indexOf(t);
      return '<label class="ctCheck" style="--part:'+t.color+'"><input type="checkbox" value="'+i+'" '+(t.chordPart.linked?'checked':'')+'>'+
        '<span translate="no">'+esc((i+1)+' · '+displayTrackName(t))+'</span></label>';
    }).join('')+'</div>';
  }
  function tools(title,body,applyText,remove=false){
    const doc=s.p;
    modal(title,'<section id="ctBody">'+body+'<small id="ctStatus" role="status"></small></section>'+
      '<div id="ctFoot" class="buttons"><button id="ctPlay"></button>'+
      (remove?'<button id="ctRemove" title="'+tr('删除标记','Delete marker')+'">'+icon('bin')+'</button>':'')+
      '<span class="spacer"></span><button id="ctCancel">'+tr('取消','Cancel')+'</button><button id="ctOK" class="primary">'+applyText+'</button></div>',true);
    dialog.classList.add('chordDialog');
    const bodyEl=el('Body'),play=el('Play'),save=el('OK'),status=el('Status');
    let stop,rows=[];
    const reset=()=>{stop=null;play.innerHTML=icon('play')+tr('试听','Preview');};
    const clear=()=>{stop?.();reset();};
    reset();play.disabled=true;
    function message(text='',error=false){
      status.textContent=text;status.classList.toggle('warn',!!error);save.disabled=!!error;
    }
    function listen(notes,t){
      clear();rows=notes.map(n=>({n,t}));play.disabled=!notes.length;
    }
    play.onclick=()=>{
      if(stop)return stop();
      if(!rows.length)return;
      const span=Creative.span(rows);
      stop=auditionRows(rows,span.start,span.end,false,null,reset);
      play.innerHTML=icon('stop')+tr('停止','Stop');
    };
    function run(action){
      if(doc!==s.p||s.recording||!dialog.open||!bodyEl.isConnected)return;
      clear();
      try{action();dialog.close();}
      catch(e){message(reason(e),true);}
    }
    el('Cancel').onclick=()=>dialog.close();
    disposeModal(bodyEl,clear);
    return {body:bodyEl,play,save,listen,run,clear,message};
  }
  function showTones(host,row){
    const d=C.describe(row.symbol),outside=new Set(),labels=[];
    if(!d.silent){
      for(const t of s.p.tracks){
        if(C.drums(t)||t.chordPart||!t.visible)continue;
        for(const n of s.visibleNotes(t,row.start,row.end)){
          if(n.startTime>=row.end||Project.events.keyUp(n)<=row.start||n.muted||n.velocity<=0)continue;
          const pitch=Project.pitch(t,n.midiNote);
          if(pitch>=0&&pitch<=127&&!d.pcs.has(pitch%12))outside.add(pitch%12);
        }
      }
      for(const pc of outside)labels.push(Harmony.midiName(60+pc,s.clock.signature(row.start).key).replace(/-?\d+$/,''));
    }
    const extra=d.inversion>0?tr('转位 ','Inversion ')+d.inversion:d.inversion<0?tr('指定低音','Slash bass'):'';
    host.innerHTML='<div class="ctTone"><b>'+esc(tag(row))+'</b><small>'+esc(extra)+'</small></div><div class="ctToneNames">'+
      '<span>'+tr('和弦音','Chord tones')+' <b>'+esc(d.notes.join(' ')||'—')+'</b></span><span>'+tr('外音','Outside')+
      ' <b>'+esc(labels.join(' ')||'—')+'</b></span></div>';
  }
  function openEdit(row=null,beat=s.beat){
    if(s.recording||roll.down)return;
    const old=bars(),at=Math.max(0,s.snap?s.quantize(beat,true):Math.round(beat*s.p.ppq)/s.p.ppq);
    const candidates=row?.candidates||[];
    const next=old.find(c=>c.start>at||c.end>at);
    const start=row?.start??at;
    const duration=row?row.end-row.start:Math.min(next?(next.start>at?next.start:next.end)-at:Infinity,s.clock.meter(at).bar);
    const symbol=row?.symbol||Harmony.identify([...s.selected].slice(0,128)
      .filter(n=>{const t=s.owners.get(n);return t&&!C.drums(t)&&n.startTime<=at&&n.endTime>at;})
      .map(n=>Project.pitch(s.owners.get(n),n.midiNote)),s.key).items[0]?.symbol||s.key;
    const body='<div class="ctFields">'+field(tr('和弦名','Symbol'),'<input id="ctSymbol" value="'+esc(symbol)+'" maxlength="40" spellcheck="false" autocomplete="off" placeholder="Cmaj9/E">')+
      field(tr('低音 / 转位','Bass / inversion'),select('Bass',[]))+
      field(tr('起点','Start')+' · ♩',number('Start',start,0,1e7))+
      field(tr('持续','Length')+' · ♩',number('Length',duration,1e-8,1e7))+'</div>'+
      '<div class="ctStrip" id="ctChoices"></div><div id="ctTones"></div>'+linkControls();
    const ui=tools(row?tr('编辑和弦','Edit chord'):tr('插入和弦','Add chord'),body,tr('应用','Apply'),!!row);
    const input=el('Symbol'),bass=el('Bass');
    const timeline=[...candidates,...['','m','7','m7','maj7','add9','maj9','sus4'].map(q=>s.key.replace(/m$/,'')+q),'N.C.'];
    for(const name of new Set(timeline)){
      const b=document.createElement('button');b.type='button';b.textContent=name;b.classList.toggle('choice',candidates.includes(name));
      b.onclick=()=>{input.value=name;update();};el('Choices').append(b);
    }
    let proposed=null;
    function update(){
      proposed=null;ui.listen([]);
      try{
        const desc=C.describe(input.value),start=+el('Start').value,end=start+(+el('Length').value);
        if(ui.body.querySelector('input:invalid')||end>1e7||end<=start)throw Error('time');
        const nextNotes=desc.silent?[]:[...new Set([desc.tonic,...desc.notes,desc.bass])];
        bass.replaceChildren();
        for(const name of nextNotes)bass.add(new Option(name,name));
        bass.disabled=desc.silent;bass.value=desc.bass||'';
        const c={start,end,symbol:desc.symbol};
        if(candidates.length)c.candidates=candidates;
        proposed=C.edit(old,row,c);
        for(const b of el('Choices').children)active(b,b.textContent===desc.symbol);
        showTones(el('Tones'),c);
        const part=C.makePart(s.p,{style:'piano'},[{...c,end:Math.min(end,start+2)}]);ui.listen(part.notes,part);
        const touching=old.filter(o=>o!==row&&o.start<end-1e-8&&o.end>start+1e-8).length;
        ui.message(touching?tr('会裁剪覆盖范围内的其他标记 · ','Other markers trimmed in this span · ')+touching:
          (pos(start)+' → '+pos(end)+'   ·   '+tr('支持转位、延伸音和 N.C.','Slash bass, extensions and N.C. supported')));
      }catch(e){
        bass.disabled=true;el('Tones').replaceChildren();ui.message(reason(e),true);
      }
    }
    bass.onchange=()=>{
      const d=C.describe(input.value);input.value=d.stem+(bass.value===d.tonic?'':'/'+bass.value);update();
    };
    for(const a of [input,el('Start'),el('Length')])a.oninput=update;
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!ui.save.disabled)ui.save.click();};
    ui.save.onclick=()=>{if(proposed)ui.run(()=>change(proposed,wanted()));};
    if(row)el('Remove').onclick=()=>ui.run(()=>change(C.edit(old,row,null),wanted()));
    update();input.focus({preventScroll:true});input.select();
  }
  function openScan(){
    if(s.recording||roll.down)return;
    const p=s.p,selection=new Set([...s.selected].filter(n=>!C.drums(s.owners.get(n))&&!s.owners.get(n).chordPart));
    const selected=Edits.bounds(selection),choices=[['all',tr('整曲','Whole song')]];
    if(p.range)choices.push(['loop','A–B']);
    if(selected)choices.push(['selection',tr('所选音符','Selected notes')],['interval',tr('选区时间','Selection span')]);
    const tracks=[['all',tr('全部旋律轨','All pitched tracks')],['heard',tr('可听旋律轨','Audible tracks')]];
    for(const [i,t] of p.tracks.entries())if(!C.drums(t)&&!t.chordPart)tracks.push([i,(i+1)+' · '+displayTrackName(t)]);
    const modes=[['auto',tr('自动','Auto')],['bar',tr('每小节','Bar')],['half',tr('半小节','Half bar')],['beat',tr('每拍','Beat')]];
    const ui=tools(tr('分析和弦','Analyze chords'),'<div class="ctFields three">'+field(tr('范围','Range'),select('Range',choices))+
      field(tr('来源','Source'),select('Source',tracks))+field(tr('分析步长','Interval'),select('Mode',modes))+'</div>'+
      '<div class="ctScanHeader row">'+box('Protect',tr('保留手工标记','Keep manual markers'),true)+'<span class="spacer"></span>'+
      '<output id="ctCount"></output></div><div id="ctResults"></div><div class="ctPager row">'+
      '<button id="ctPrev" title="'+tr('上一页','Previous page')+'">‹</button><span id="ctPage"></span>'+
      '<button id="ctNext" title="'+tr('下一页','Next page')+'">›</button></div>'+linkControls(),tr('写入标记','Write markers'));
    let proposed,found=[],bounds,page=0;
    const size=5;
    if(selected)el('Range').value='selection';
    else if(p.range)el('Range').value='loop';
    function display(){
      const results=el('Results'),last=Math.max(0,Math.ceil(found.length/size)-1);
      page=bound(page,0,last);
      el('Prev').disabled=!page;el('Next').disabled=page===last;
      el('Page').textContent=(page+1)+' / '+(last+1);
      results.replaceChildren();
      for(const row of found.slice(page*size,page*size+size)){
        const div=document.createElement('div');
        div.className='ctResult';
        div.innerHTML='<span>'+pos(row.start)+' → '+pos(row.end)+'</span><b>'+esc(tag(row))+'</b>';
        if(row.uncertain)div.classList.add('uncertain');
        const action=document.createElement('select');
        action.setAttribute('aria-label',tr('确认解读','Confirm interpretation')+' '+pos(row.start));
        action.add(new Option(row.manual?tr('已确认','Confirmed'):row.uncertain?tr('待确认','Review'):tr('自动','Auto'),''));
        for(const name of row.candidates||[row.symbol])if(name!=='?')action.add(new Option(name,name));
        action.add(new Option('N.C.','N.C.'));
        action.onchange=()=>{
          if(action.value){row.symbol=action.value;delete row.uncertain;row.manual=true;refresh();}
        };
        div.append(action);results.append(div);
      }
      if(!found.length)results.textContent=tr('此范围内没有可分析的旋律音符。','No pitched notes in this range.');
    }
    function refresh(){
      ui.listen([]);proposed=null;display();
      el('Count').textContent=found.length+tr(' 段',' spans')+' · '+found.filter(c=>c.uncertain).length+' ?';
      if(!found.length){ui.message(tr('请调整轨道或选段。','Change the source or region.'),true);return;}
      try{
        const next=C.replace(p.chords||[],bounds.start,bounds.end,found,el('Protect').checked);
        if(next.length){
          const subset=next.filter(c=>c.end>bounds.start&&c.start<bounds.end).map(c=>({...c,start:Math.max(c.start,bounds.start),end:Math.min(c.end,bounds.end)}));
          const part=C.makePart(p,{style:'piano'},subset);ui.listen(part.notes,part);
        }
        proposed=next;
        ui.message(tr('跳过鼓组和生成轨。问号保留候选，试听仅含已确认与明确的和弦。','Drums and generated parts are skipped. Review ? candidates. Preview skips uncertain chords.'));
      }catch(e){ui.message(reason(e),true);}
    }
    function scan(){
      const range=el('Range').value,src=el('Source').value;
      el('Source').disabled=range==='selection';
      bounds=range==='loop'?p.range:range==='all'?{start:0,end:Math.max(s.length,1/480)}:selected;
      const o={...bounds,mode:el('Mode').value};
      if(range==='selection')o.selected=selection;
      else if(src==='heard')o.tracks=new Set(p.tracks.filter(t=>s.audible(t)));
      else if(src!=='all')o.tracks=new Set([p.tracks[+src]]);
      page=0;found=[];proposed=null;
      try{found=C.analyze(p,o);refresh();}
      catch(e){ui.listen([]);display();ui.message(reason(e),true);}
    }
    el('Prev').onclick=()=>{page--;display();Motion.reveal?.(el('Results'));};
    el('Next').onclick=()=>{page++;display();Motion.reveal?.(el('Results'));};
    for(const id of ['Range','Source','Mode'])el(id).onchange=()=>{scan();Motion.reveal?.(el('Results'));};
    el('Protect').onchange=refresh;
    ui.save.onclick=()=>{if(proposed)ui.run(()=>change(proposed,wanted()));};
    scan();
  }

  function openBacking(){
    if(s.recording||roll.down)return;
    const styles=[['piano',tr('钢琴 · 柱式','Piano · blocks')],['broken',tr('钢琴 · 分解','Piano · broken')],['offbeat',tr('电钢琴 · 后半拍','Rhodes · offbeats')],
      ['bass',tr('贝斯 · 根音与五度','Bass · roots & fifths')],['moving',tr('贝斯 · 连接音','Bass · approach')],['pad',tr('弦乐 · 长音','Strings · sustain')]];
    const targets=[['new',tr('新建伴奏轨','New backing track')]];
    for(const t of links()){
      const i=s.p.tracks.indexOf(t);
      if(C.pristine(s.p,t))targets.push([i,(i+1)+' · '+displayTrackName(t)]);
    }
    const ui=tools(tr('写入伴奏','Add backing'),'<div class="ctFields two">'+
      field(tr('伴奏型','Pattern'),select('Style',styles))+field(tr('写入目标','Destination'),select('Target',targets))+'</div>'+
      '<canvas id="ctPlot" aria-label="'+tr('和弦与伴奏预览','Chord and backing preview')+'"></canvas>'+
      '<div class="ctFields three">'+field(tr('力度','Velocity'),number('Velocity',78,1,127,1))+
      field(tr('发音长度','Gate')+' %',number('Gate',88,20,100,1))+field(tr('八度','Octave'),select('Octave',[[0,'0'],[-1,'−1'],[1,'+1']]))+'</div>'+
      '<div class="ctSettings">'+box('Link',tr('随和弦轨联动','Follow chord edits'),false)+
      box('Maybe',tr('采用待确认首选','Use first candidates'),false)+'</div>',tr('写入音符','Write notes'));
    const canvas=el('Plot');
    let part=null,target=null;
    function draw(){
      const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,devicePixelRatio||1);
      if(!w||!h)return;
      canvas.width=w*r;canvas.height=h*r;
      const c=canvas.getContext('2d');c.scale(r,r);
      if(!part?.notes.length)return;
      const notes=part.notes,start=notes[0].startTime,end=Math.min(bars().at(-1).end,start+Math.max(4,4*s.clock.meter(start).bar));
      const scale=(w-24)/Math.max(.01,end-start),px=beat=>12+(beat-start)*scale;
      let lo=128,hi=0;
      for(const n of notes){
        if(n.startTime>=end)break;
        lo=Math.min(lo,n.midiNote);hi=Math.max(hi,n.midiNote);
      }
      const row=Math.min(10,(h-44)/(hi-lo+1)),y=30+(h-40-row*(hi-lo+1))/2;
      c.textBaseline='middle';c.font='600 12px ui-monospace,monospace';
      for(const item of bars()){
        if(item.end<=start)continue;if(item.start>=end)break;
        const a=px(item.start),b=px(item.end);
        c.fillStyle='#ffffff17';c.fillRect(a,0,1,h);
        c.fillStyle=item.uncertain?'#ffc996':'#e7e2ff';
        if(b-a>=21)c.fillText(tag(item),a+6,14,b-a-10);
      }
      c.fillStyle=part.color;
      for(const n of notes){
        if(n.startTime>=end)break;
        c.globalAlpha=.45+n.velocity/255;
        c.fillRect(px(n.startTime),y+(hi-n.midiNote)*row,Math.max(1,Math.min(end-n.startTime,n.endTime-n.startTime)*scale-1),Math.max(1.5,row-.7));
      }
    }
    function compute(){
      ui.listen([]);part=null;
      try{
        if(ui.body.querySelector('input:invalid'))throw Error('style');
        const o={style:el('Style').value,velocity:+el('Velocity').value,gate:+el('Gate').value,octave:+el('Octave').value,
          linked:el('Link').checked,includeUncertain:el('Maybe').checked};
        part=C.makePart(s.p,o);
        if(!part.notes.length)throw Error('empty');
        if(target)part={...target,notes:part.notes,chordPart:part.chordPart};
        else part.name=tr('伴奏 · ','Backing · ')+styles.find(([name])=>name===o.style)[1];
        ui.listen(part.notes,part);
        ui.message(part.notes.length+tr(' 音',' notes')+' · '+
          (target?tr('替换此伴奏轨音符，保留音色。','Replaces the generated notes, keeping the target sound.'):
            tr('仅新建一轨。试听与写入使用相同音符。','Adds one track. The preview uses the notes to be written.')));
      }catch(e){ui.message(reason(e),true);}
      draw();
    }
    el('Target').onchange=()=>{
      target=el('Target').value==='new'?null:s.p.tracks[+el('Target').value];
      if(target){
        const o=target.chordPart;
        el('Style').value=o.style;el('Velocity').value=o.velocity;el('Gate').value=o.gate;
        el('Octave').value=o.octave;el('Link').checked=o.linked;el('Maybe').checked=o.includeUncertain;
      }
      compute();Motion.reveal?.(canvas);
    };
    for(const k of ['Style','Velocity','Gate','Octave','Link','Maybe'])el(k).oninput=compute;
    ui.save.onclick=()=>{
      if(!part||ui.save.disabled)return;
      ui.run(()=>{C.write(s,part,target);show();roll.focusTrack(s.current);});
    };
    const observer=new ResizeObserver(draw);observer.observe(canvas);
    disposeModal(canvas,()=>observer.disconnect());
    compute();
  }
  return {paint,overlay,follow,hint,show,menuAt,openEdit,openScan,openBacking,get visible(){return !rail.hidden;}};
})();
roll.chordLane=ChordLane;
roll.draw();
