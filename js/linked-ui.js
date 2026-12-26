'use strict';

I18n.add({
  '关联副本…':'Linked copies…','关联副本':'Linked copies','建立关联':'Link copies','解除关联':'Unlink',
  '关联片段':'Linked clips','已关联':'Linked','选择片段后建立关联副本':'Select clips to create linked copies',
  '移动保留关联，裁剪后独立':'Moving keeps the link. Trimming unlinks the clip.',
  '向内裁剪会解除此片段的关联':'Trimming unlinks this clip.',
  '已解除关联，片段内容保留':'Unlinked. Clip content preserved.',
  '所选片段已独立，其他副本保留':'Selected clips unlinked. Other copies preserved.',
  '关联冲突已解除，各处编辑均已保留':'Conflicting copies unlinked. All edits preserved.',
  '录制触及的片段已独立，其他副本保留':'Clips changed during recording are now independent.',
  '片段内容已关联，可撤销':'Copies linked. Undo available.',
  '请先在片段内配对踏板的按下与抬起':'Keep each pedal press and release inside the same clip.',
  '同步音符和控制事件。轨道音色、混音和名称各自独立。':'Notes and MIDI events stay in sync. Presets, mix and names stay independent.',
  '普通复制保持独立。裁剪、拆分或在片段内录制会解除对应关联。':'Ordinary copies are independent. Trimming, splitting or recording into a clip unlinks it.',
  '从此轨开始':'First destination track','目标起拍':'Start beat','关联次数':'Copies','接在选区后':'After selection',
  '移到末尾':'At end','原片段':'Original','关联预览':'Linked copy preview','放置范围':'Destination',
  '原片段或目标已改变，请重新选择':'Source or destination changed. Select the clips again.',
  '在片段视图选中一个或多个片段，点底部链形按钮或选「关联副本」。确认目标轨、起拍与次数后，修改任何一份的音符和控制事件都会同步。普通复制保持独立。裁剪、拆分或录制命中的片段会独立，点「解除关联」也能只保留当前内容。':
    'Select clips in the arranger and press the chain button or choose Linked copies. Set the track, start and count. Editing notes or MIDI events in any copy updates its siblings. Ordinary copies stay independent. Trimming, splitting or recording into a clip unlinks it. Unlink keeps the current content.'
});
const LinkedUI=(()=>{
  const text=I18n.t;
  actionIcons.set('关联副本…','chain');actionIcons.set('解除关联','unchain');
  const path=typeof Path2D==='undefined'?null:new Path2D(icons.chain);
  function symbol(c,x,y,color){
    if(!path)return;
    c.save();c.translate(x,y);c.scale(.57,.57);c.lineWidth=2.6;c.strokeStyle=color;
    c.lineCap='round';c.lineJoin='round';c.stroke(path);c.restore();
  }
  function open(rows,picked,run){
    if(!picked.length || s.recording)return;
    const units=[...picked],snapshot=s.last,first=units[0];
    const range=Clips.bounds(units),span=Clips.duration(range);
    const tracks=[...rows.keys()],index=new Map(tracks.map((t,i)=>[t,i]));
    let lo=Infinity,hi=0;
    for(const u of units){lo=Math.min(lo,index.get(u.t));hi=Math.max(hi,index.get(u.t));}
    const linked=units.some(u=>u.mark?.link);
    modal('关联副本','<form id="linkedClips">'+
      '<div class="linkIntro"><b translate="no">'+esc(units.length===1?displayMarker(first.name):text(units.length+' 个片段'))+'</b>'+
      '<small>'+formatted(range.start)+' → '+formatted(range.end)+'</small></div>'+
      '<canvas id="linkPlan" aria-label="关联预览"></canvas>'+
      '<div class="linkFields"><label>从此轨开始<select id="linkTrack"></select></label>'+
      '<label>目标起拍<input type="number" min="0" step="any" required id="linkStart"></label>'+
      '<label>关联次数<input type="number" min="1" max="64" step="1" required id="linkCount" value="1"></label></div>'+
      '<div class="linkPlaces"><button type="button" id="linkAfter">接在选区后</button><button type="button" id="linkEnd">移到末尾</button>'+
      '<output id="linkExtent" aria-label="放置范围"></output></div>'+
      '<p role="status" id="linkInfo"></p><small>普通复制保持独立。裁剪、拆分或在片段内录制会解除对应关联。</small>'+
      '<div class="buttons">'+(linked?'<button type="button" id="linkOff">'+icon('unchain')+'解除关联</button>':'')+
      '<span class="spacer"></span><button id="linkCancel" type="button">取消</button>'+
      '<button id="linkApply" class="primary">'+icon('chain')+'建立关联</button></div></form>',true);
    const form=$('linkedClips'),track=$('linkTrack'),start=$('linkStart'),count=$('linkCount');
    const canvas=$('linkPlan'),info=$('linkInfo'),apply=$('linkApply');
    form.style.setProperty('--source',first.t.color);
    for(let i=0;i+hi-lo<tracks.length;i++){
      const o=new Option((i+1)+' · '+displayTrackName(tracks[i]),String(i-lo));o.translate=false;track.add(o);
    }
    track.value='0';start.value=range.end;
    const options=()=>({offset:+track.value,to:start.valueAsNumber,count:count.valueAsNumber,allTracks:s.p.tracks});
    function draw(valid){
      const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
      if(!w||!h)return;
      const width=Math.round(w*dpr),height=Math.round(h*dpr);
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      const c=canvas.getContext('2d');
      c.setTransform(width/w,0,0,height/h,0,0);c.clearRect(0,0,w,h);
      const opt=options(),to=Number.isFinite(opt.to)?Math.max(0,opt.to):range.end;
      const n=Math.max(1,Math.min(Math.floor(opt.count)||1,64));
      const first=Math.min(to,range.start),last=Math.max(range.end,to+n*span);
      const l=68,r=w-12,scale=(r-l)/(last-first);
      const x=b=>l+scale*(b-first);
      c.font='11px system-ui';c.textBaseline='middle';c.fillStyle='#b6b9c9';
      c.fillText(text('原片段'),11,23,52);c.fillText(text('关联副本'),11,61,52);
      c.fillStyle='#ffffff0e';c.fillRect(l,9,r-l,28);c.fillRect(l,47,r-l,28);
      for(let i=0;i<=4;i++){c.fillStyle='#ffffff0a';c.fillRect(l+(r-l)*i/4,6,1,h-12);}
      const segment=(u,shift,y,t)=>{
        const a=x(u.start+shift),b=x(u.end+shift),room=Math.max(.6,b-a-1.5);
        const color=!valid && y>40?'#ff987f':t.color;
        c.fillStyle=color+'38';c.fillRect(a,y,room,28);
        c.fillStyle=color;c.fillRect(a,y,Math.min(room,2),28);
        if(room<7)return;
        let seen=0;
        for(const note of u.notes){
          if(seen++>100)break;
          const left=Math.max(a,x(note.startTime+shift)),right=Math.min(b-1,x(note.endTime+shift));
          c.fillRect(left,y+5+(127-note.midiNote)%20,Math.max(1,right-left),1.6);
        }
      };
      const preview=units.slice(0,Math.min(32,Math.ceil(96/n)));
      for(const u of preview){
        segment(u,0,9,u.t);
        for(let i=0;i<n;i++)segment(u,to-range.start+span*i,47,tracks[index.get(u.t)+opt.offset]);
      }
      if(valid){
        c.strokeStyle='#b4b9d280';c.beginPath();c.moveTo(x(range.start),37);c.lineTo(x(to),47);c.stroke();
      }
    }
    function update(){
      let valid=false;
      try{
        if(s.last!==snapshot || s.recording)throw Error('原片段或目标已改变，请重新选择');
        const plan=ClipLinks.plan(rows,units,options());
        $('linkExtent').textContent=formatted(plan.to)+' → '+formatted(plan.until);
        info.textContent=text('同步音符和控制事件。轨道音色、混音和名称各自独立。');
        valid=true;
      }catch(error){info.textContent=text(error.message);$('linkExtent').textContent='';}
      apply.disabled=!valid;info.classList.toggle('linkWarning',!valid);
      draw(valid);return valid;
    }
    form.oninput=update;track.onchange=()=>{update();Motion.reveal(canvas,2);};
    $('linkAfter').onclick=()=>{start.value=range.end;update();Motion.reveal(canvas,2);};
    $('linkEnd').onclick=()=>{
      let at=range.end;
      for(const u of units)for(const existing of rows.get(tracks[index.get(u.t)+(+track.value)]))at=Math.max(at,existing.end);
      start.value=at;update();Motion.reveal(canvas,2);
    };
    $('linkCancel').onclick=()=>dialog.close();
    if(linked)$('linkOff').onclick=()=>{
      if(s.last!==snapshot || s.recording){update();return;}
      if(run('unlink',{},units))dialog.close();
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(update() && run('link',options(),units))dialog.close();
    };
    const observer=new ResizeObserver(()=>draw(!apply.disabled));
    observer.observe(canvas);disposeModal(form,()=>observer.disconnect());
    update();Motion.reveal(canvas,2);
  }
  return {open,symbol};
})();
