'use strict';

I18n.add({'五线谱…':'Staff notation…','五线谱':'Staff notation','收起五线谱':'Close staff notation','导出 MusicXML…':'Export MusicXML…',
  '请选择音色、参考音频、JSON、MIDI、MusicXML 或工程 ZIP':'Choose a SoundFont, reference audio, JSON, MIDI, MusicXML or project ZIP file',
  '谱号与音轨':'Clef & track','跳至小节…':'Go to measure…','显示五线谱':'Show staff notation','谱面编辑':'Edit score',
  '编辑谱面音符…':'Edit note…','插入谱面音符…':'Add note…','连结同音':'Tie matching pitches','乐句连线':'Slur selected notes',
  '解除连线':'Remove slurs','谱号…':'Clef…','选择谱表音轨…':'Score track…','放大谱面':'Expand score','恢复分栏':'Split view',
  '输入时值…':'Note value…','自动选谱号':'Automatic clef','高音谱表':'Treble','低音谱表':'Bass','大谱表':'Grand staff',
  '中音谱表':'Alto','乐谱文件':'Score file','打开 MusicXML…':'Open MusicXML…','谱面操作':'Score options',
  '当前音符':'Current note','记谱信息':'Notation','删除音符':'Delete note','谱号有误':'Invalid clef'});
for(const label of ['五线谱…','收起五线谱','谱号…','输入时值…','乐句连线','解除连线','自动选谱号','高音谱表','低音谱表','大谱表','中音谱表'])actionIcons.set(label,'note');
for(const [label,id] of [['导出 MusicXML…','save'],['打开 MusicXML…','open'],['编辑谱面音符…','pencil'],['插入谱面音符…','plus'],
  ['连结同音','join'],['选择谱表音轨…','parts'],['放大谱面','expand'],['恢复分栏','collapse'],['跳至小节…','cue'],['删除音符','bin']])
  actionIcons.set(label,id);

const ScoreEditor=(()=>{
  const N=Notation,R=ScoreRender,tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const pane=$('rollPane'),panel=$('staffPanel'),view=$('staffViewport'),svg=$('staffSvg'),cursor=$('staffCursor');
  const control=id=>$('staff'+id);
  const dt=1e-7,clip=(v,a,b)=>Math.max(a,Math.min(b,v)),round=v=>Math.round(v*1e6)/1e6;
  const values=[[4,'1/1'],[3,'1/2·'],[2,'1/2'],[1.5,'1/4·'],[1,'1/4'],[2/3,'1/4 T'],[.75,'1/8·'],[.5,'1/8'],
    [1/3,'1/8 T'],[.375,'1/16·'],[.25,'1/16'],[1/6,'1/16 T'],[.125,'1/32'],[1/12,'1/32 T'],[.0625,'1/64']];
  let readable=true,draw=false,value=.5,full=false,origin=0,page=null,revision=null,track,selected,priorLeft=0,priorBeat=0;
  let previousLanguage,held,observer,source,prevCount=0,prevOwner,handling=false,cachedTrack,clefRevision,signs;
  const today=()=>s.selected.values().next().value;
  const within=beat=>page&&beat>=page.spans[0].start-dt&&beat<page.spans.at(-1).end-dt;
  const canEdit=()=>!s.recording&&track?.visible&&!roll.down;
  const label=(el,text)=>{el.title=text;el.setAttribute('aria-label',text);};
  const caption=(beat=s.beat)=>{
    const pos=s.clock.locate(beat);
    return pos.bar+'.'+pos.part+(pos.tick?'.'+pos.tick:'');
  };
  const nearest=beat=>{
    const unit=values.find(([v])=>Math.abs(v-value)<dt)?.[1].endsWith('T')?value:Math.min(value,.25);
    const bar=N.barAt(s.clock,beat);
    return Math.min(bar.end,bar.start+Math.max(0,Math.round((beat-bar.start)/unit))*unit);
  };
  function labels(){
    previousLanguage=I18n.lang;
    panel.setAttribute('aria-label',tr('五线谱','Staff notation'));
    label(view,tr('点音符定位，双击编辑。方向键移调或移位，空白双击写入。','Select to locate. Double-click to edit or add. Arrow keys transpose or move.'));
    const text={
      Prev:tr('前一页','Previous page'),Next:tr('后一页','Next page'),Bar:tr('跳至小节','Go to measure'),Track:tr('切换谱表音轨','Choose score track'),
      Draw:tr('画笔 · 轻点空白写入','Pencil · tap to add'),Value:tr('输入时值 · T 为三连音','Note value · T for triplet'),
      Edit:tr('编辑选中音符','Edit selected note'),Full:I18n.t(full?'恢复分栏':'放大谱面'),More:I18n.t('谱面操作'),Close:I18n.t('收起五线谱')
    };
    for(const [key,str] of Object.entries(text))label(control(key),str);
    control('Full').innerHTML=icon(full?'collapse':'expand');
    control('Value').textContent=values.find(([v])=>v===value)?.[1]||'1/8';
    active(control('Draw'),draw);panel.classList.toggle('pencil',draw);
  }
  function show(on=true){
    if(roll.down)return;
    if(on && Arrangement.visible())Arrangement.open(false);
    if(on && !$('stage').hidden)Stage.mode(false);
    cancel();
    const surface=$('staffSurface');
    Motion.inset(surface,panel,()=>{
      panel.hidden=!on;surface.inert=false;
      pane.classList.toggle('staffOn',on);
      if(on||!full)panel.classList.remove('staffSolo');
      full=false;
      revision=page=track=source=null;
      if(on){
        selected=today();priorBeat=s.beat;priorLeft=roll.left;
        origin=N.barAt(s.clock,selected?.startTime??s.beat).start;
        labels();
        observer??=new ResizeObserver(()=>{if(!panel.hidden&&!held)paint();});
        observer.observe(view);
      }else{
        observer?.disconnect();draw=false;control('Readout').hidden=true;
      }
      roll.resize();
    });
    if(on){sync();view.focus({preventScroll:true});}
    else if(panel.contains(document.activeElement))$('editNotes').focus({preventScroll:true});
  }
  function expand(){
    const surface=$('staffSurface');
    Motion.inset(surface,panel,()=>{
      panel.classList.toggle('staffSolo',full=!full);
      surface.inert=full;
      labels();paint();
    });
  }
  function sync(){
    if(panel.hidden||held||handling||Arrangement.visible())return;
    if(previousLanguage!==I18n.lang){labels();revision=null;}
    const n=today(),count=s.selected.size,owner=s.owners.get(n);
    const chosen=owner&&count===1?owner:s.current;
    const changed=source!==s.p,selection=n!==selected||count!==prevCount||prevOwner!==owner;
    const different=chosen!==track||source!==s.p;
    const shift=Math.abs(roll.left-priorLeft)>.0001;
    const target=n && selection?n.startTime:s.beat;
    priorLeft=roll.left;prevCount=count;prevOwner=owner;selected=n;
    control('Edit').disabled=count!==1||!chosen?.visible||s.recording;
    control('Draw').disabled=control('More').disabled=control('Track').disabled=control('Bar').disabled=s.recording;
    let refresh=different||!page||revision!==s.last;
    if(changed||selection&&n&&!within(target)){
      origin=N.barAt(s.clock,target).start;refresh=true;
    }else if(shift&&!s.running&&!roll.down&&page&&(roll.left>page.spans.at(-1).end||roll.left+roll.visible<origin)){
      origin=N.barAt(s.clock,roll.left).start;refresh=true;
    }
    source=s.p;track=chosen;
    if(refresh)paint();
    else if(selection||!s.running){
      const name=displayTrackName(track);
      if(control('Track').textContent!==name)control('Track').textContent=name;
      for(const element of svg.querySelectorAll('[data-note]')){
        const hit=page.nodes[element.dataset.note],on=String(s.selected.has(hit.n));
        if(element.getAttribute('aria-selected')!==on)element.setAttribute('aria-selected',on);
      }
    }
    if(selection&&n&&page)reveal(n.startTime);
  }
  function paint(){
    if(panel.hidden||!track||!view.clientWidth||!view.clientHeight||held||!s.p.tracks.includes(track))return;
    revision=s.last;
    panel.style.setProperty('--staff',track.color);
    control('Track').textContent=displayTrackName(track);
    control('Track').title=displayTrackName(track)+' · '+I18n.t('选择谱表音轨…');
    const width=view.clientWidth,height=view.clientHeight,clock=s.clock,bars=[];
    const len=clip(Math.floor(width/260),1,4);
    for(let i=0;i<len;i++)bars.push(N.barAt(clock,bars.at(-1)?.end??origin));
    const end=bars.at(-1).end;
    origin=bars[0].start;
    const raw=s.visibleNotes(track,origin,end).filter(n=>n.startTime<end&&N.release(n)>origin);
    const tooDense=raw.length>1200;
    if(cachedTrack!==track||clefRevision!==s.timeline){
      signs=N.clefs(track);cachedTrack=track;clefRevision=s.timeline;
    }
    const rows=s.p.chords||[],chords=[];
    let idx=Project.events.upper(rows,origin-dt,'start');
    while(idx<rows.length&&rows[idx].start<end)chords.push(rows[idx++]);
    page=R.render({bars,track,clock,notes:tooDense?raw.slice(0,1200):raw,width,height,clefs:signs,selected:s.selected,chords,readable});
    svg.setAttribute('width',Math.ceil(page.width));svg.setAttribute('height',Math.ceil(page.height));
    svg.innerHTML=page.html;
    cursor.style.height=page.height+'px';
    control('Prev').disabled=origin<=dt||s.recording;
    control('Next').disabled=origin>=1e7-4096||s.recording;
    control('Bar').textContent=bars[0].bar+(len>1?'–'+bars.at(-1).bar:'');
    control('Readout').hidden=!tooDense;
    if(tooDense)control('Readout').textContent=tr('密集片段 · 仅显示前 1200 个音符','Dense passage · first 1,200 notes shown');
    needle(s.beat);
  }
  function reveal(beat){
    if(!page)return;
    const x=R.xAt(page,beat);
    if(x<view.scrollLeft+16||x>view.scrollLeft+view.clientWidth-24)view.scrollLeft=Math.max(0,x-view.clientWidth*.35);
  }
  function needle(beat){
    cursor.hidden=!within(beat);
    if(!cursor.hidden)cursor.style.transform='translateX('+R.xAt(page,beat)+'px)';
  }
  function follow(beat){
    if(panel.hidden||!page||held||Arrangement.visible()||!$('stage').hidden)return;
    if(!within(beat)&&(s.running||Math.abs(beat-priorBeat)>dt)){
      origin=N.barAt(s.clock,beat).start;
      paint();view.scrollLeft=0;
    }
    priorBeat=beat;
    needle(beat);if(s.running)reveal(beat);
  }
  function locate(beat,n=null,add=false){
    if(!s.canJump(beat))return;
    handling=true;
    if(n){
      if(track!==s.current)s.choose(s.p.tracks.indexOf(track),false);
      if(add&&s.selected.has(n))s.selected.delete(n);
      else{if(!add)s.selected.clear();s.selected.add(n);}
      if(roll.parts?.on)roll.parts.focus(track);
      else{
        roll.updatePitches();
        const y=roll.y(n.midiNote);
        if(y<roll.ruler+3||y>roll.h-roll.laneHeight-3){
          roll.auto=false;
          if(!roll.pitches||roll.pitchIndex[n.midiNote]>=0)roll.center=roll.pitches?roll.pitchIndex[n.midiNote]:n.midiNote;
        }
      }
    }else if(!add)s.selected.clear();
    s.seek(beat,{jump:true});
    if(beat<roll.left||beat>roll.left+roll.visible-.05){roll.auto=false;roll.left=Math.max(0,beat-roll.visible*.2);}
    if(!within(beat)){origin=N.barAt(s.clock,beat).start;revision=null;}
    handling=false;
    s.change('selection');roll.draw();reveal(beat);
  }
  function navigate(dir){
    if(!page||s.recording)return;
    let start=page.spans.at(-1).end;
    if(dir<0){
      start=origin;
      for(let i=0;i<page.spans.length;i++)start=N.barAt(s.clock,Math.max(0,start-.0001)).start;
    }
    if(!s.canJump(start))return;
    origin=start;revision=null;view.scrollLeft=0;locate(start);Motion.reveal?.(svg);
  }
  function jump(){
    if(s.recording)return;
    ask(I18n.t('跳至小节…'),'<label>'+tr('小节','Measure')+'<input name="bar" required type="number" min="1" max="1000000" value="'+s.clock.locate(origin).bar+'"></label>',
      tr('定位','Go'),data=>{
        const number=+data.get('bar'),meter=s.clock.meters.filter(m=>m.first<=number).at(-1);
        const beat=meter.beat+(number-meter.first)*meter.bar;
        if(beat<=1e7)locate(beat);
      });
  }
  function valuesMenu(el){
    popup(el,values.map(([v,text])=>[text,()=>{value=v;labels();},value===v?'✓':text.endsWith('T')?tr('三连音','Triplet'):'']));
  }
  function tracksMenu(el){
    popup(el,s.p.tracks.map((t,i)=>[(i+1)+' · '+displayTrackName(t),()=>{s.choose(i);roll.focusTrack(t);},t===track?'✓':'',!t.visible]));
  }
  function clefsMenu(el){
    popup(el,[['自动选谱号',null],['高音谱表',['G']],['低音谱表',['F']],['中音谱表',['C']],['大谱表',['G','F']]].map(([name,flags])=>
      [name,()=>{if(flags)track.clefs=flags;else delete track.clefs;s.commit();},String(track.clefs||'')===String(flags||'')?'✓':'']));
  }
  const own=()=>[...s.selected].filter(n=>s.owners.get(n)===track).sort((a,b)=>a.startTime-b.startTime);
  function phrase(notes){
    const clear=notes.some(n=>n.notation?.slurStart||n.notation?.slurStop);
    for(const n of notes){
      const q={...n.notation};delete q.slurStart;delete q.slurStop;
      if(!clear){if(n===notes[0])q.slurStart=true;if(n===notes.at(-1))q.slurStop=true;}
      if(Object.keys(q).length)n.notation=q;else delete n.notation;
    }
    s.commit();
  }
  function tie(notes){
    Edits.glue(s,notes);
  }
  function menuAt(el,hit=null){
    if(s.recording)return;
    const notes=own(),editable=canEdit();
    const canTie=notes.length>1&&notes.every((n,i)=>!i||n.midiNote===notes[0].midiNote&&Math.abs(n.startTime-N.release(notes[i-1]))<1e-6);
    const slur=notes.some(n=>n.notation?.slurStart||n.notation?.slurStop);
    popup(el,[
      '谱面编辑',
      ['编辑谱面音符…',()=>edit(notes[0]),notes.length===1?Project.noteName(notes[0].midiNote):'',notes.length!==1||!editable],
      ['插入谱面音符…',()=>edit(null,hit),'',!editable],
      ['输入时值…',()=>valuesMenu(el),control('Value').textContent],
      ['连结同音',()=>tie(notes),'',!canTie||!editable],
      [slur?'解除连线':'乐句连线',()=>phrase(notes),'',!editable||!slur&&(notes.length<2||notes[0].startTime===notes.at(-1).startTime)],
      ['删除音符',()=>{s.selected=new Set(notes);s.remove();},'Delete',!editable||!notes.length],
      '谱号与音轨',['选择谱表音轨…',()=>tracksMenu(el)],
      [tr('简化短休止','Simplify short rests'),()=>{readable=!readable;paint();Motion.reveal(svg,2);},readable?'✓':''],
      ['谱号…',()=>clefsMenu(el),'',Project.events.kit(track)],
      ['跳至小节…',jump], [full?'恢复分栏':'放大谱面',expand],
      '乐谱文件',['打开 MusicXML…',()=>$('open').click()],['导出 MusicXML…',exportDialog]
    ]);
  }

  const option=(v,text,is=false)=>'<option value="'+esc(String(v))+'"'+(is?' selected':'')+'>'+esc(text)+'</option>';
  const field=(label,body)=>'<label>'+label+body+'</label>';
  const number=(id,v,min,max,step=1)=>'<input id="staff'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'" required>';
  function form(title,inside,action,remove=false){
    modal(title,'<form id="staffForm"><div id="staffFields">'+inside+'<output id="staffError" role="status"></output></div>'+
      '<div id="staffFoot" class="buttons">'+(remove?'<button id="staffRemove" type="button" title="'+tr('删除','Delete')+'">'+icon('bin')+'</button>':'')+
      '<span class="spacer"></span><button type="button" id="staffCancel">'+tr('取消','Cancel')+'</button>'+
      '<button class="primary" id="staffApply">'+action+'</button></div></form>');
    dialog.classList.add('staffDialog');dialog.style.setProperty('--staff',(track||s.current).color);
    control('Cancel').onclick=()=>dialog.close();
    control('Form').onsubmit=e=>e.preventDefault();
    return control('Form');
  }
  function draft(hit){
    const start=nearest(hit?.beat??s.beat),staff=hit?.staff||1;
    let pitch=60;
    if(Project.events.kit(track))pitch=N.drumPitch(hit?.degree??28);
    else if(hit)pitch=N.pitch(N.letter(hit.degree,s.clock.signature(start).key));
    return {midiNote:clip(pitch,0,127),startTime:start,endTime:start+value,velocity:s.velocity,notation:{staff}};
  }
  function edit(note=null,hit=null){
    if(!canEdit())return;
    const n=note||draft(hit),q=n.notation||{},duration=N.release(n)-n.startTime;
    const rhythm=values.map(([v,text])=>option(v,text,Math.abs(duration-v)<dt)).join('');
    const clefs=N.clefs(track),drums=clefs[0]==='percussion';
    const choices=[['staccato',tr('断奏','Staccato')],['accent',tr('重音','Accent')],['tenuto',tr('保持','Tenuto')],['fermata',tr('延长','Fermata')]];
    const formEl=form(tr(note?'编辑谱面音符':'插入谱面音符',note?'Edit score note':'Add score note'),
      '<div class="staffSub"><b id="staffPitchName"></b><span translate="no">'+esc(displayTrackName(track))+'</span></div>'+
      '<div class="staffFormGrid">'+
      field(tr('音高 · MIDI','Pitch · MIDI'),number('Pitch',n.midiNote,0,127))+
      field(tr('力度','Velocity'),number('Velocity',n.velocity,0,127))+
      field(tr('起点 · 拍','Start · beats'),number('Start',round(n.startTime),0,1e7,'any'))+
      field(tr('时长 · 拍','Length · beats'),number('Duration',round(duration),.000001,1e7,'any'))+
      field(tr('时值','Note value'),'<select id="staffRhythm">'+option('',tr('自由时值','Custom'))+rhythm+'</select>')+
      field(tr('声部','Voice'),'<input id="staffVoice" maxlength="24" value="'+esc(q.voice||'')+'" placeholder="'+tr('自动','Auto')+'">')+
      (drums?'':field(tr('临时记号','Spelling'),'<select id="staffSpelling"></select>'))+
      field(tr('谱表','Staff'),'<select id="staffStaff">'+clefs.map((clef,i)=>option(i+1,(i+1)+' · '+clef,N.staffFor(n,clefs)===i+1)).join('')+'</select>')+
      '</div><div class="staffMarks">'+choices.map(([id,name])=>'<label><input type="checkbox" id="staff_'+id+'"'+(q[id]?' checked':'')+'>'+name+'</label>').join('')+'</div>',
      tr(note?'应用':'插入',note?'Apply':'Add'),!!note);
    function refresh(){
      const midi=+control('Pitch').value,start=+control('Start').value;
      if(!control('Pitch').validity.valid||!control('Start').validity.valid)return;
      const key=s.clock.signature(start).key;
      control('PitchName').textContent=Project.noteName(midi)+' · '+caption(start);
      if(drums)return;
      const automatic=N.spell(midi,key),auto=automatic.step+['♭','', '♯'][automatic.alter+1]+automatic.octave;
      const out=[option('',tr('自动','Auto')+' · '+auto)];
      for(let i=N.degree(automatic)-2;i<=N.degree(automatic)+2;i++){
        const pos=N.letter(i,key,0),diff=midi-N.pitch(pos);
        if(Math.abs(diff)>2)continue;
        const name=pos.step+['♭♭','♭','♮','♯','♯♯'][diff+2]+pos.octave;
        out.push(option(i,name,!!q.step&&N.pitch(q)===midi&&N.degree(q)===i));
      }
      control('Spelling').innerHTML=out.join('');
    }
    refresh();
    control('Start').oninput=control('Pitch').oninput=refresh;
    control('Rhythm').onchange=()=>{if(control('Rhythm').value)control('Duration').value=round(+control('Rhythm').value);};
    control('Duration').oninput=()=>control('Rhythm').value='';
    if(note)control('Remove').onclick=()=>{dialog.close();s.selected=new Set([n]);s.remove();};
    formEl.onsubmit=e=>{
      e.preventDefault();
      const start=+control('Start').value,midi=+control('Pitch').value,velocity=+control('Velocity').value;
      const exact=+control('Rhythm').value;
      const d=exact||(+control('Duration').value===round(duration)?duration:+control('Duration').value);
      const at=start===round(n.startTime)?n.startTime:start;
      if(at+d>1e7||!s.p.tracks.includes(track)||s.recording)return;
      const meta={...q,staff:+control('Staff').value};
      const id=control('Voice').value.trim();if(id)meta.voice=id;else delete meta.voice;
      for(const key of ['step','alter','octave','courtesy'])delete meta[key];
      if(!drums&&control('Spelling').value!==''){
        const spelling=N.letter(+control('Spelling').value,'C',0);
        spelling.alter=midi-N.pitch(spelling);Object.assign(meta,spelling,{courtesy:true});
      }
      if(Math.abs(d-duration)>dt)for(const k of ['type','dots','actual','normal','grace'])delete meta[k];
      for(const [key] of choices)if(control('_'+key).checked)meta[key]=true;else delete meta[key];
      const lengthChanged=d!==duration||at!==n.startTime;
      Object.assign(n,{midiNote:midi,velocity,startTime:at,notation:meta});
      if(lengthChanged){n.endTime=at+d;delete n.tail;delete n.choke;delete n.onOrder;delete n.offOrder;}
      if(!note)track.notes.push(n);
      dialog.close();save(n);
    };
  }
  function exportDialog(){
    if(s.recording)return;
    const t=track&&s.p.tracks.includes(track)?track:s.current;
    const formEl=form(tr('导出 MusicXML','Export MusicXML'),
      '<div class="staffSub"><b>MusicXML 4.0</b><span translate="no">'+esc(displayTitle())+'</span></div>'+
      '<div class="staffFormGrid">'+
      field(tr('范围','Scope'),'<select id="staffRange">'+option('all',tr('全部音轨','All tracks'))+option('visible',tr('可见音轨','Visible tracks'))+option('track',tr('当前音轨','Current track'))+'</select>')+
      field(tr('文件','File'),'<select id="staffFormat">'+option('musicxml','.musicxml')+option('mxl','.mxl · ZIP')+'</select>')+
      '</div><small id="staffSummary"></small><p>'+tr('导出记谱与 MIDI 音色，不含音色采样、混音或静音音符。','Includes notation and MIDI programs. Excludes samples, mix settings and muted notes.')+'</p>'+
      (MidiLyrics.get(s.p).length?'<p>'+tr('歌词按起音对齐。其余按原拍位写为谱面文字。','Lyrics attach to matching notes. Other lyrics appear as text at their original beats.')+'</p>':''),tr('导出','Export'));
    const selectedTracks=()=>control('Range').value==='track'?[t]:control('Range').value==='visible'?s.p.tracks.filter(x=>x.visible):s.p.tracks;
    function summary(){
      const list=selectedTracks();
      const total=list.reduce((a,x)=>a+x.notes.filter(n=>!n.muted).length,0);
      control('Apply').disabled=!list.length;
      control('Summary').textContent=list.length+tr(' 轨 · ',' tracks · ')+total+tr(' 个音符',' notes');
    }
    summary();control('Range').onchange=summary;
    formEl.onsubmit=async e=>{
      e.preventDefault();
      if(formEl.hasAttribute('aria-busy'))return;
      const tracks=selectedTracks(),ext=control('Format').value,project=s.p,revision=s.last;
      const large=project.tracks.reduce((count,t)=>count+t.notes.length+(t.events?.length||0),0)>=4096;
      const job=new AbortController(),cancel=()=>job.abort();
      const alive=()=>dialog.open&&formEl.isConnected&&!job.signal.aborted;
      let observer;
      try{
        let blob;
        if(large){
          formEl.setAttribute('aria-busy','true');
          for(const name of ['Apply','Range','Format'])control(name).disabled=true;
          // A previous modal's queued close event can arrive later.
          observer=new MutationObserver(()=>{if(!alive())cancel();});
          observer.observe(dialog,{childList:true,attributes:true,attributeFilter:['open']});
          control('Cancel').onclick=()=>{cancel();dialog.close();};
          control('Error').textContent='';
          control('Summary').textContent=tr('正在生成乐谱…','Preparing score…');
          blob=await DocumentIO.exportScore(project,tracks,ext,job.signal);
          if(!alive())return;
          if(s.last!==revision||s.p!==project)throw Error(tr('内容已更改，请重新导出','Score changed. Export again.'));
        }else blob=DocumentIO.scoreBlob(project,tracks,ext);
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);
        link.download=s.p.title.replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        dialog.close();
      }catch(err){if(alive())control('Error').textContent=err.message;}
      finally{
        observer?.disconnect();
        if(large&&alive()){
          formEl.removeAttribute('aria-busy');
          control('Format').disabled=control('Range').disabled=false;
          summary();
        }
      }
    };
  }
  function save(n,group=''){
    if(track!==s.current)s.choose(s.p.tracks.indexOf(track),false);
    s.selected=new Set([n]);s.commit(group);locate(n.startTime,n);
  }
  function shift(n,beat,midi,group=''){
    const start=clip(beat,0,1e7-(n.endTime-n.startTime)),pitch=clip(midi,0,127);
    if(start===n.startTime&&pitch===n.midiNote)return;
    const delta=start-n.startTime;
    if(delta){n.startTime=start;n.endTime+=delta;delete n.onOrder;delete n.offOrder;}
    if(pitch!==n.midiNote&&n.notation){
      const meta={...n.notation};for(const k of ['step','alter','octave','courtesy'])delete meta[k];
      n.notation=meta;
    }
    n.midiNote=pitch;save(n,group);
  }

  const point=e=>{
    const rect=svg.getBoundingClientRect();
    return R.at(page,e.clientX-rect.left,e.clientY-rect.top);
  };
  function closest(e){
    const target=e.target.closest('[data-note]');
    if(target)return target;
    const r=svg.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    let best=e.pointerType==='touch'?14:8,hit;
    for(const [id,n] of page.nodes.entries()){
      const d=Math.hypot(n.x*page.scale-x,n.y*page.scale-y);
      if(d<best){best=d;hit=id;}
    }
    return hit==null?null:svg.querySelector('[data-note="'+hit+'"]');
  }
  function cancel(){
    if(!held)return;
    held.target?.removeAttribute('style');
    if(svg.hasPointerCapture(held.id))svg.releasePointerCapture(held.id);
    held=null;control('Readout').hidden=true;
  }
  svg.onpointerdown=e=>{
    if(!page||held||!canEdit()||e.button!==0)return;
    view.focus({preventScroll:true});
    const target=closest(e),info=page.nodes[target?.dataset.note],hit=point(e);
    held={id:e.pointerId,x:e.clientX,y:e.clientY,target,info,hit,page,track,rev:s.last,
      add:e.shiftKey||e.ctrlKey||e.metaKey,beat:info?.n.startTime,pitch:info?.n.midiNote};
    if(target||draw)e.preventDefault();
    try{svg.setPointerCapture(e.pointerId);}catch{}
  };
  svg.onpointermove=e=>{
    if(!held||e.pointerId!==held.id)return;
    const current=held,dx=e.clientX-current.x,dy=e.clientY-current.y;
    if(!current.dragged&&Math.hypot(dx,dy)<4)return;
    current.dragged=true;
    if(!current.info)return;
    e.preventDefault();
    const {n,entry}=current.info,at=point(e);
    const d=-Math.round(dy/(4*page.scale)),degree=entry.degree+d;
    const beat=Math.abs(dx)<4?n.startTime:Math.max(0,n.startTime+nearest(at.beat)-nearest(current.hit.beat));
    const key=s.clock.signature(beat).key;
    current.pitch=clip(!d?n.midiNote:e.altKey?n.midiNote+d:Project.events.kit(track)?N.drumPitch(degree):N.pitch(N.letter(degree,key)),0,127);
    current.beat=beat;
    current.target.style.transform='translate('+(current.info.x+dx/page.scale)+'px,'+(current.info.y+dy/page.scale)+'px)';
    control('Readout').hidden=false;
    control('Readout').textContent=Project.noteName(current.pitch)+' · '+caption(beat);
  };
  svg.onpointercancel=svg.onlostpointercapture=e=>{if(held?.id===e.pointerId)cancel();};
  svg.onpointerup=e=>{
    if(!held||e.pointerId!==held.id)return;
    const item=held;cancel();
    if(!canEdit()||item.track!==track||item.rev!==s.last)return;
    if(item.dragged){
      if(item.info)shift(item.info.n,item.beat,item.pitch);
    }else if(item.info)locate(item.info.n.startTime,item.info.n,item.add);
    else if(draw){
      const n=draft(item.hit);track.notes.push(n);save(n);
    }else locate(nearest(item.hit.beat),null,item.add);
  };
  svg.ondblclick=e=>{
    if(!canEdit()||draw||!page)return;
    const target=closest(e),info=page.nodes[target?.dataset.note];
    if(info)edit(info.n);
    else{const n=draft(point(e));track.notes.push(n);save(n);}
  };
  svg.oncontextmenu=e=>{
    e.preventDefault();
    if(!canEdit()||!page)return;
    const info=page.nodes[closest(e)?.dataset.note],hit=point(e);
    cancel();
    if(info&&!s.selected.has(info.n))locate(info.n.startTime,info.n);
    menuAt(e,hit);
  };
  panel.onkeydown=e=>{
    if(e.code==='Escape'){
      e.stopPropagation();e.preventDefault();
      if(held)cancel();else if(draw){draw=false;labels();}else if(full)expand();else show(false);
      return;
    }
    if(e.target.closest('button') && ['Enter','Space'].includes(e.code)){e.stopPropagation();return;}
    if(e.target!==view||!canEdit()||e.metaKey||e.ctrlKey)return;
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Delete','Backspace','Enter','Insert'].includes(e.code))return;
    e.preventDefault();e.stopPropagation();
    const n=today(),dir=['ArrowUp','ArrowRight','PageDown'].includes(e.code)?1:-1;
    if(e.code.startsWith('Page'))return navigate(dir);
    if(e.code==='Insert')return edit();
    if(s.selected.size!==1||!n){
      if(e.code==='Enter')edit();else if(e.code.startsWith('Arrow'))locate(Math.max(0,s.beat+dir*value));
      return;
    }
    if(e.code==='Delete'||e.code==='Backspace')s.remove();
    else if(e.code==='Enter')edit(n);
    else if(e.code==='ArrowUp'||e.code==='ArrowDown')shift(n,n.startTime,n.midiNote+dir*(e.shiftKey?12:1),'staffPitch');
    else shift(n,n.startTime+dir*(e.shiftKey?value:Math.min(value,.25)),n.midiNote,'staffStart');
  };
  control('Track').onclick=()=>tracksMenu(control('Track'));
  control('Prev').onclick=()=>navigate(-1);control('Next').onclick=()=>navigate(1);
  control('Bar').onclick=jump;
  control('Draw').onclick=()=>{draw=!draw;labels();view.focus({preventScroll:true});};
  control('Value').onclick=()=>valuesMenu(control('Value'));
  control('Edit').onclick=()=>edit(today());
  control('Full').onclick=expand;
  control('More').onclick=()=>menuAt(control('More'));
  control('Close').onclick=()=>show(false);
  window.addEventListener('blur',cancel);
  return {show,follow,sync,edit,exportDialog,get visible(){return !panel.hidden;},get page(){return page;}};
})();
roll.scoreEditor=ScoreEditor;
