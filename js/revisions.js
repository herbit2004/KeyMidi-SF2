'use strict';

I18n.add({
  '颜色':'Color','效果器':'Effects','对比':'Compare','版本对比':'Compare versions','返回历史':'Back to history','对比起点':'Compare from',
  '对比终点':'Compare to','对调版本':'Swap versions','当前编辑':'Current edits','查看更改':'Review changes',
  '没有内容差异':'No changes','音符变动':'Note changes','新增音符':'Added notes','移除音符':'Removed notes',
  '修改音符':'Edited notes','控制事件变动':'Event changes','工程设置':'Project settings','音轨顺序':'Track order',
  '新增轨道':'Track added','移除轨道':'Track removed','轨道设置':'Track settings','工程元数据':'Project metadata',
  '变化示例':'Examples','起拍 / 时值 / 力度':'Beat / duration / velocity','从左侧版本到右侧版本。仅查看，不改动工程。':'Left to right. Viewing does not change your project.',
  '参考音轨':'Reference audio','拍号变化':'Meter changes','速度变化':'Tempo changes','工程名称':'Project name',
  '起始拍号':'Initial meter','拍号分母':'Beat unit','速度与拍号':'Tempo and meter','分层与分区':'Layers and splits',
  '音色库文件':'SoundFont file','音色库标识':'SoundFont ID','片段范围':'Clip ranges','分区范围':'Zone range',
  '录音版本':'Takes','音色细节':'Tone settings','段落列表':'Sections','标记列表':'Markers','曲尾':'End beat',
  '回放移调':'Playback transpose','独奏状态':'Solo','可见状态':'Visibility','静音状态':'Muted','事件数据':'Event data',
  '其他设置':'Other settings','原始轨道':'Source track','点击间隔':'Click interval','正在比对…':'Comparing…',
  '值已更新':'Value updated','选择两个版本查看变化':'Choose two versions to compare.'
});
const Revisions=(()=>{
  const t=I18n.t,en=()=>I18n.lang==='en';
  const labels={
    title:'工程名称',bpm:'BPM',tempos:'速度变化',beatsPerMeasure:'起始拍号',denominator:'拍号分母',key:'调号',
    ppq:'PPQ',meters:'拍号变化',markers:'标记列表',range:'A–B',sections:'段落列表',meta:'工程元数据',
    font:'音色库文件',fx:'效果器',layers:'分层与分区',reference:'参考音轨',smf:'SMF',midiEnd:'曲尾',
    order:'音轨顺序',patch:'Bank / Program',name:'名称',mute:'静音状态',solo:'独奏状态',visible:'可见状态',
    channel:'MIDI CH',fontId:'音色库标识',fontName:'音色库文件',zone:'分区范围',clips:'片段范围',
    takes:'录音版本',midiSource:'原始轨道',tone:'音色细节',color:'颜色',instrument:'音色',
    level:'音量',pan:'声像',transpose:'回放移调',detune:'微调',echoSend:'延迟',roomSend:'混响',chorusSend:'合唱',clickClocks:'点击间隔'
  };
  const value=(v,key)=>{
    if(v==null || v==='')return '—';
    if(typeof v==='boolean')return t(v?'开':'关');
    if(typeof v==='number')return formatted(key==='channel'?v+1:v);
    if(typeof v==='string')return key==='fontId'?v.slice(-10):v;
    if(Array.isArray(v))return String(v.length);
    if(key==='range')return formatted(v.start)+'–'+formatted(v.end);
    if(key==='reference')return v.name+' · '+formatted(v.offset)+' s';
    return '';
  };
  function settings(changes){
    return changes.map(({key,before,after})=>{
      const a=value(before,key),b=value(after,key);
      const raw=key==='name'||key==='title'||key==='fontName'||key==='font'||key==='reference';
      let info=a!==b && a && b?esc(a)+' <i>→</i> '+esc(b):'';
      if(!info && after && before && typeof after==='object' && !Array.isArray(after) && !Array.isArray(before)){
        const changed=Object.keys({...before,...after}).filter(k=>before[k]!==after[k] && typeof (after[k]??before[k])!=='object').slice(0,4);
        info=changed.map(k=>esc(k)+' '+esc(value(before[k],k))+' → '+esc(value(after[k],k))).join(' · ');
      }
      return '<div class="revisionField"><span>'+esc(t(labels[key]||'其他设置'))+'</span><b'+(raw?' translate="no"':'')+'>'+
        (info||t('值已更新'))+'</b></div>';
    }).join('');
  }
  const badge=(value,cls,label,symbol='')=>'<span class="rev'+cls+'" title="'+esc(t(label))+'">'+symbol+value+'</span>';
  const totals=d=>badge(d.added,'Add','新增音符','+')+badge(d.removed,'Remove','移除音符','−')+badge(d.changed,'Edit','修改音符','~');
  function samples(delta,events=false){
    if(!delta.samples.length)return '';
    const name=n=>!n?'—':events?
      (n.type==='cc'?'CC'+n.number:n.type)+' @'+formatted(n.beat)+' · '+n.value:
      Project.noteName(n.midiNote)+' · '+[n.startTime,n.endTime-n.startTime,n.velocity].map(formatted).join('/')+
      (n.muted?' ×':'')+(n.tail?' +'+formatted(n.tail):'');
    return '<div class="revisionSamples"><small>'+t(events?'事件数据':'起拍 / 时值 / 力度')+'</small>'+
      delta.samples.map(({before,after})=>'<div><span>'+esc(name(before))+'</span><i>→</i><span>'+esc(name(after))+'</span></div>').join('')+'</div>';
  }
  function track(r){
    const label=r.name || t(Project.alias(r.patch)?.name||r.patch);
    const state=r.i<0?t('新增轨道'):r.j<0?t('移除轨道'):'';
    const count=RevisionDiff.count(r.events);
    const numbers=RevisionDiff.count(r.notes)?totals(r.notes):count?badge(count,'Edit','控制事件变动','CC '):'';
    return '<details class="revisionTrack" style="--tone:'+esc(r.color)+'"><summary>'+
      '<b '+(r.name?'translate="no" ':'')+'title="'+esc(label)+'">'+(1+(r.j<0?r.i:r.j))+' · '+esc(label)+'</b>'+
      '<small>'+state+'</small>'+numbers+icon('down')+'</summary>'+
      settings(r.changes)+(count?'<div class="revisionField"><span>'+t('控制事件变动')+'</span><b>'+count+'</b></div>':'')+
      samples(r.notes)+samples(r.events,true)+'</details>';
  }
  function open(work,selected,back){
    modal('版本对比','<div id="comparePane"><div class="revisionPick">'+
      '<select id="compareFrom" aria-label="对比起点"></select><button id="swapCompare" title="对调版本">'+icon('arrow')+'</button>'+
      '<select id="compareTo" aria-label="对比终点"></select></div><div id="compareTotals" aria-live="polite"></div>'+
      '<div id="compareRows" tabindex="0" aria-label="查看更改"></div>'+
      '<div class="revisionFoot"><button id="backToHistory">‹ <span>返回历史</span></button>'+
      '<small>从左侧版本到右侧版本。仅查看，不改动工程。</small></div></div>',true);
    const from=$('compareFrom'),to=$('compareTo'),rows=$('compareRows'),summary=$('compareTotals');
    let ticket=0;
    for(const select of [from,to]){
      select.add(new Option(t('当前编辑'),''));
      work.history.forEach((item,i)=>{
        const n=work.history.length-i;
        const option=new Option((en()?'v'+n:'第 '+n+' 版')+' · '+(item.label||new Date(item.when).toLocaleString(I18n.lang)),item.id);
        option.translate=false;select.add(option);
      });
    }
    from.value=selected.id;
    $('backToHistory').onclick=back;
    const read=async key=>{
      const text=key?(await LocalProjects.db.get('bodies',key))?.text:projectData(true);
      if(!text)throw Error('版本内容不存在');
      const source=JSON.parse(text);
      return {...Project.parse(source),fx:source.fx};
    };
    async function render(){
      const id=++ticket,current=()=>rows.isConnected && dialog.open && ticket===id;
      try{
        rows.setAttribute('aria-busy','true');summary.textContent=t('正在比对…');
        const [a,b]=await Promise.all([read(from.value),read(to.value)]);
        if(!current())return;
        const diff=RevisionDiff.compare(a,b);
        summary.innerHTML='<b>'+t('音符变动')+'</b>'+totals(diff.totals)+'<small>'+t('控制事件变动')+' '+diff.totals.events+'</small>';
        rows.innerHTML=(diff.project.length?'<section><strong>'+t('工程设置')+'</strong>'+settings(diff.project)+'</section>':'')+
          diff.tracks.map(track).join('')||'<p class="shelfEmpty">'+t('没有内容差异')+'</p>';
        rows.scrollTop=0;Motion.reveal?.(rows);
      }catch(err){if(current()){rows.replaceChildren();summary.textContent=t(ProjectVault.message(err));}}
      finally{if(current())rows.removeAttribute('aria-busy');}
    }
    $('swapCompare').onclick=()=>{[from.value,to.value]=[to.value,from.value];render();};
    from.onchange=to.onchange=render;
    render();
  }
  return {open};
})();
