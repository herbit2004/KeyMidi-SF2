'use strict';

I18n.add({'插入或删除小节…':'Insert or delete bars…','所有音轨':'All tracks'});
actionIcons.set('插入或删除小节…','clips');
const BarEditor=(()=>{
  function open(beat=s.beat){
    if(s.recording)return toast('请先结束录制');
    const msg=(zh,en)=>I18n.lang==='en'?en:zh;
    const source=s.p,rev=s.last,clock=Project.clock(source);
    const index=b=>clock.locate(b).bar;
    const bar=index(beat);
    const input=(id,label,n,max)=>'<label>'+label+'<input type="number" id="'+id+'" min="1" max="'+max+'" step="1" value="'+n+'" required></label>';
    modal(msg('全局小节','Edit bars'),
      '<form id="barEditor"><div class="barSwitch" role="group" aria-label="'+msg('编辑方式','Edit mode')+'">'+
      '<button type="button" id="barInsert">'+msg('插入空小节','Insert bars')+'</button><button type="button" id="barDelete">'+msg('删除小节','Delete bars')+'</button></div>'+
      '<div class="barInputs">'+input('barStart',msg('起始小节','First bar'),bar,1e7)+input('barCount',msg('小节数','Bar count'),1,4096)+'</div>'+
      '<div class="row barPresets"><button type="button" id="barHere">'+msg('当前小节','Current bar')+'</button>'+
      '<button type="button" id="barRange"'+(source.range?'':' disabled')+'>'+msg('按 A–B 取整','Enclose A–B')+'</button></div>'+
      '<div id="barPreview"><div aria-hidden="true"><i></i><i></i><i></i></div><output id="barOutcome" aria-live="polite"></output>'+
      '<small id="barSummary"></small></div>'+
      '<label id="barHoldLabel"><input type="checkbox" id="barHold">'+msg('让跨过插入点的长音持续','Sustain notes across the gap')+'</label>'+
      '<p id="barHint"></p><div class="buttons"><button type="button" id="barEnclose" hidden>'+msg('包含完整消息','Enclose SysEx')+'</button>'+
      '<button type="button" id="barCancel">'+msg('取消','Cancel')+'</button><button id="barApply" class="primary"></button></div></form>');
    const form=$('barEditor'),submit=$('barApply');
    let action='insert';
    const options=()=>({action,bar:$('barStart').valueAsNumber,count:$('barCount').valueAsNumber,hold:$('barHold').checked});
    function render(){
      const insert=action==='insert',prev=$('barPreview'),enclose=$('barEnclose');
      enclose.hidden=true;enclose.onclick=null;
      form.classList.toggle('deleting',!insert);
      for(const [name,yes] of [['barInsert',insert],['barDelete',!insert]])active($(name),yes);
      submit.textContent=msg(insert?'插入':'删除',insert?'Insert':'Delete');
      $('barHoldLabel').hidden=!insert;
      $('barHint').textContent=msg('全部音轨、控制器、变速变拍和段落会一起移动。可一次撤销。','Moves all tracks, controllers, tempo, meter and sections together. Undo in one step.')+
        (source.reference?msg(' 参考录音不裁切。',' Reference audio stays intact.'):'');
      try{
        const d=GlobalTime.plan(source,options());
        let count=0,cross=0;
        for(const t of source.tracks)for(const n of t.notes){
          if(n.startTime<d.start){if(n.endTime>d.start)cross++;}
          else if(insert || n.startTime<d.end)count++;
        }
        const ms=insert?(d.end-d.start)*60/clock.tempo(d.start).bpm:clock.seconds(d.end)-clock.seconds(d.start);
        $('barOutcome').textContent=msg('第 '+d.bar+' 小节','Bar '+d.bar)+(d.count===1?'':' – '+(d.bar+d.count-1))+'　'+(insert?'+':'−')+formatted(ms)+' s';
        $('barSummary').textContent=msg(source.tracks.length+' 轨 · '+(insert?'后移 ':'移除 ')+count+' 音 · 跨界 '+cross+' 音',
          source.tracks.length+' tracks · '+count+' notes '+(insert?'shifted':'removed')+' · '+cross+' crossing');
        prev.style.setProperty('--bar-size',Math.min(.54,.18+Math.log2(d.count)*.055));
        submit.disabled=false;
      }catch(e){
        $('barOutcome').textContent=e.message;$('barSummary').textContent='';submit.disabled=true;
        if(e.enclose){
          $('barOutcome').textContent=msg('不完整的 SysEx','Partial SysEx');
          $('barHint').textContent=e.message;
          enclose.hidden=false;
          enclose.onclick=()=>{
            $('barStart').value=e.enclose.bar;$('barCount').value=e.enclose.count;
            render();Motion.reveal?.(prev,2);submit.focus({preventScroll:true});
          };
        }
      }
    }
    function mode(next){
      if(action===next)return;
      action=next;render();Motion.reveal($('barPreview'),3);
    }
    $('barInsert').onclick=()=>mode('insert');
    $('barDelete').onclick=()=>mode('delete');
    $('barCancel').onclick=()=>dialog.close();
    $('barRange').onclick=()=>{
      if(!source.range)return;
      const first=index(source.range.start);
      $('barStart').value=first;$('barCount').value=index(source.range.end-1e-6)-first+1;
      render();
    };
    $('barHere').onclick=()=>{$('barStart').value=index(s.beat);render();};
    form.oninput=render;
    form.onsubmit=e=>{
      e.preventDefault();
      if(s.p!==source || s.last!==rev)return toast('工程已变化，请重试');
      try{
        const o=options();
        GlobalTime.apply(s,o);
        dialog.close();
        roll.follow(s.position);Arrangement.follow(s.position,true);
        toast(msg('已'+(o.action==='insert'?'插入':'删除')+o.count+' 小节',(o.action==='insert'?'Inserted ':'Deleted ')+o.count+' bar'+(o.count===1?'':'s')));
      }catch(e){toast(e.message);}
    };
    render();
  }
  return {open};
})();
