'use strict';

// Ranges describe incoming MIDI notes before each channel strip's transpose.
// Drafts can be auditioned and discarded without touching project or history.
const Layers=(()=>{
  function open(initial=s.current){
    if(s.recording)return toast('请先结束录音');
    const font=fontFor(initial.patch,initial)||audio.font;
    if(!font)return toast('音色库尚未就绪');
    const staged=s.p.tracks.map(t=>({t,enabled:!!t.zone,range:{...(t.zone||Project.baseZone)},tone:{...t.tone}}));
    let current=staged.find(d=>d.t===initial)||staged[0],drag=null,stop=null;
    if(!staged.some(d=>d.enabled))current.enabled=true;
    modal('分区与音色','<div id="layerEditor"><div class="row layerSwitch">'+
      '<label><input id="useLayers" type="checkbox"> 启用键盘分区</label><span class="spacer"></span>'+
      '<button id="leftRight">左右分区</button><button id="stackAll">全域叠奏</button></div>'+
      '<p>勾选参与演奏的音轨，拖动色条两端划分音域。重叠区同时发声，录音按轨保存。</p>'+
      '<div class="layerScale"><span>音轨</span><div></div></div><div id="layerRows"></div>'+
      '<div class="row addLayer"><select id="layerPatch" aria-label="新轨音色"></select>'+
      '<button id="layerAdd">'+icon('plus')+'添加音轨</button></div>'+
      '<div class="row layerTitle"><b id="layerTitle" translate="no"></b><span class="spacer"></span>'+
      '<button id="layerListen">'+icon('speaker')+'试听本轨</button><button id="toneReset" title="本轨音色恢复默认">'+icon('reset')+'</button></div>'+
      '<div class="layerGrid"><div class="row"><span>音域</span><select id="layerLow" aria-label="最低音"></select> – <select id="layerHigh" aria-label="最高音"></select></div>'+
      '<div class="row"><span>力度</span><input type="number" min="1" max="127" id="layerMin" aria-label="最小力度"> – <input type="number" min="1" max="127" id="layerMax" aria-label="最大力度"></div></div>'+
      '<div class="layerGrid" id="toneFields"></div><div class="buttons"><small id="layerInfo"></small><span class="spacer"></span>'+
      '<button id="layerCancel">取消</button><button id="layerApply" class="primary">应用</button></div></div>',true);
    const list=$('layerRows'),use=$('useLayers'),options=$('layerPatch');
    use.checked=!!s.p.layers;
    for(const preset of font.presets){
      const name=displayPreset(font,preset.key);
      const option=new Option((font===audio.builtin?I18n.t(name):name)+' · '+preset.key,preset.key);
      option.translate=false;options.add(option);
    }
    if(font.index.has('0:48'))options.value='0:48';
    for(const id of ['layerLow','layerHigh'])for(let n=0;n<128;n++)$(id).add(new Option(Project.noteName(n),n));
    document.querySelector('.layerScale div').innerHTML=Array.from({length:6},(_,i)=>
      '<span style="left:'+((i*24)/128*100)+'%">'+Project.noteName(i*24)+'</span>').join('');
    for(const [key,[name,min,max]] of Object.entries(Project.toneFields)){
      const label=document.createElement('label');
      label.innerHTML='<span>'+name+'</span><input type="range" id="tone-'+key+'" min="'+min+'" max="'+max+'" aria-label="'+name+'"><output></output>';
      $('toneFields').append(label);
      const slider=label.querySelector('input');
      slider.oninput=()=>{current.tone[key]=+slider.value;showTone();};
      slider.ondblclick=()=>{current.tone[key]=0;showTone();};
    }
    function showTone(){
      for(const [key,[,,,unit]] of Object.entries(Project.toneFields)){
        const input=$('tone-'+key),value=current.tone[key]||0;
        input.value=value;input.nextElementSibling.textContent=I18n.t(value?value+unit:'原音');
      }
    }
    function update(){
      const range=current.range;
      $('layerTitle').textContent=displayTrackName(current.t);
      $('layerTitle').style.color=current.t.color;
      for(const k of ['low','high','min','max'])$('layer'+k[0].toUpperCase()+k.slice(1)).value=range[k];
      const n=staged.filter(d=>d.enabled).length;
      const solo=staged.some(d=>d.t.visible && d.t.solo);
      const missing=staged.filter(d=>d.enabled && (!d.t.visible || d.t.mute || d.t.level===0 || (solo && !d.t.solo))).length;
      $('layerInfo').textContent=use.checked?n+' 轨参与'+(missing?'，其中 '+missing+' 轨被静音或隐藏':''):'仅演奏当前音轨';
      $('layerApply').disabled=use.checked && !n;
      for(const d of staged){
        const r=d.range;
        d.check.checked=d.enabled;
        d.row.classList.toggle('focused',d===current);
        d.row.classList.toggle('muted',!d.enabled||!use.checked);
        d.bar.style.left=(100*r.low/128)+'%';d.bar.style.width=(100*(r.high-r.low+1)/128)+'%';
        const text=Project.noteName(r.low)+' – '+Project.noteName(r.high);
        d.bar.firstElementChild.textContent=text;
        d.bar.title=text+' · 力度 '+r.min+'–'+r.max;
      }
    }
    function focus(d){current=d;update();showTone();}
    function row(d){
      const el=d.row=document.createElement('div');el.className='layerRow';
      el.style.setProperty('--part',d.t.color);
      const name=displayTrackName(d.t);
      el.innerHTML='<label class="row" translate="no"><input type="checkbox" aria-label="'+esc(I18n.t('启用')+' '+name)+'"><button title="'+esc(name)+'">'+esc(name)+'</button></label>'+
        '<div class="layerRail"><div class="layerPart"><span></span><i data-edge="low"></i><i data-edge="high"></i></div></div>';
      list.append(el);
      const check=d.check=el.querySelector('input'),rail=el.lastElementChild,bar=d.bar=rail.firstElementChild;
      check.onchange=()=>{d.enabled=check.checked;if(d.enabled)use.checked=true;focus(d);};
      el.querySelector('button').onclick=()=>focus(d);
      const pos=e=>{const r=rail.getBoundingClientRect();return bound(Math.floor(128*(e.clientX-r.left)/r.width),0,127);};
      rail.onpointerdown=e=>{
        if(e.button!==0 || drag)return;
        if(e.isTrusted)rail.setPointerCapture(e.pointerId);
        const n=pos(e),r=d.range;
        drag={id:e.pointerId,low:r.low,high:r.high,enabled:d.enabled,use:use.checked,from:n,
          edge:e.target.dataset.edge || (n<r.low?'low':n>r.high?'high':'move')};
        d.enabled=use.checked=true;focus(d);rail.onpointermove(e);
      };
      rail.onpointermove=e=>{
        if(drag?.id!==e.pointerId || d!==current)return;
        const n=pos(e),r=d.range;
        if(drag.edge==='move'){
          const by=bound(n-drag.from,-drag.low,127-drag.high);
          r.low=drag.low+by;r.high=drag.high+by;
        }else if(drag.edge==='low')r.low=Math.min(r.high,n);
        else r.high=Math.max(r.low,n);
        update();
      };
      rail.onpointerup=e=>{if(drag?.id===e.pointerId)drag=null;};
      rail.onpointercancel=rail.onlostpointercapture=e=>{
        if(drag?.id!==e.pointerId)return;
        d.range.low=drag.low;d.range.high=drag.high;d.enabled=drag.enabled;use.checked=drag.use;drag=null;update();
      };
    }
    for(const d of staged)row(d);
    focus(current);
    use.onchange=update;
    for(const [k,id] of Object.entries({low:'layerLow',high:'layerHigh',min:'layerMin',max:'layerMax'})){
      $(id).onchange=e=>{
        const r=current.range;
        r[k]=bound(Math.round(+e.target.value),['min','max'].includes(k)?1:0,127);
        if(k==='low' && r.low>r.high)r.high=r.low;
        if(k==='high' && r.low>r.high)r.low=r.high;
        if(k==='min' && r.min>r.max)r.max=r.min;
        if(k==='max' && r.min>r.max)r.min=r.max;
        current.enabled=use.checked=true;update();
      };
    }
    function add(patch){
      const t=Project.track(patch,staged.length);bindBank(t,font);
      const d={t,range:{...Project.baseZone},tone:{},enabled:true,new:true};
      staged.push(d);row(d);use.checked=true;
      d.row.scrollIntoView({block:'nearest'});
      return d;
    }
    $('layerAdd').onclick=()=>focus(add(options.value));
    function pair(split){
      current.enabled=true;
      let group=staged.filter(d=>d.enabled);
      if(group.length<2){
        const other=staged.find(d=>d!==current && d.t.patch===(split?'0:33':'0:48'))||
          staged.find(d=>d!==current && !d.t.patch.startsWith('128:'))||
          add(split && font.index.has('0:33')?'0:33':options.value);
        other.enabled=true;group.push(other);
      }
      if(split && group.length>128)return toast('左右分区最多可以划分 128 轨');
      if(split){
        const low=group.find(d=>d!==current && /^0:3[2-9]$/.test(d.t.patch)) || group.find(d=>d!==current);
        group=[low,...group.filter(d=>d!==low)];
      }
      group.forEach((d,i)=>{
        d.range={...Project.baseZone};
        if(split){
          const edge=n=>group.length>100?Math.round(128*n/group.length):Math.round(60+(n-group.length/2)*Math.min(24,110/group.length));
          d.range.low=i?edge(i):0;
          d.range.high=i===group.length-1?127:edge(i+1)-1;
        }
      });
      use.checked=true;update();
    }
    $('leftRight').onclick=()=>pair(true);
    $('stackAll').onclick=()=>pair(false);
    $('toneReset').onclick=()=>{current.tone={};showTone();};
    $('layerListen').onclick=()=>{
      stop?.();
      const r=current.range;
      const track={...current.t,tone:{...current.tone}};
      const pitch=bound(track.patch.startsWith('128:')?38:60,r.low,r.high);
      const velocity=bound(s.velocity,r.min,r.max);
      if(!patchFor(track.patch,track) || !fontFor(track.patch,track).match(patchFor(track.patch,track),Project.pitch(track,pitch),velocity).length)
        return toast('该音区内的试听键没有对应采样');
      const off=audio.play(track,pitch,velocity,undefined,Math.max(.85,(track.tone.attack||0)/1000+.4));
      stop=()=>{off();audio.cutTrack(track);audio.syncMix(s.p.tracks);};
    };
    disposeModal($('layerEditor'),()=>stop?.());
    $('layerCancel').onclick=()=>dialog.close();
    $('layerApply').onclick=()=>{
      stop?.();s.allOff();
      for(const d of staged){
        const t=d.t;
        if(d.new)s.p.tracks.push(t);
        if(d.enabled && (use.checked || t.zone))t.zone={...d.range};else delete t.zone;
        if(Object.values(d.tone).some(Boolean))t.tone={...d.tone};else delete t.tone;
      }
      if(use.checked)s.p.layers=true;else delete s.p.layers;
      s.commit();dialog.close();
    };
  }
  return {open};
})();
