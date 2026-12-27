'use strict';

// Build an index only when the palette opens. Names, shortcut overrides and
// eligibility come from the same registry the keyboard dispatcher uses.
const PaletteSearch=(()=>{
  const common={
    play:['play','bf zt bfzt bofang zanting','播放 暂停 继续 回放 transport play pause start resume'],
    stop:['stop','tz tzbw tingzhi','停止 归位 stop rewind'],
    home:['home','kt hdkt guiling','开头 起点 归零 回到起点 复位 rewind beginning start home'],
    record:['record','ly lz lyjs luyin luzhi','录音 录制 结束录音 record recording capture finish'],
    loop:['loop','xh xhhf xunhuan','循环 重放 ab loop repeat cycle playback'],
    metronome:['click','jpq jiepaiqi','节拍器 打拍 节拍 click metronome'],
    panic:['panic','jy sfsy syqx','紧急静音 全部抬键 卡音 停止发声 panic silence all notes off'],
    undo:['undo','cx chexiao','撤回 撤消 上一步 undo back'],
    redo:['redo','cz chongzuo','重做 恢复上一步 redo'],
    selectAll:['select','qx xzqb quanxuan','全选 所有音符 select all'],
    copy:['copy','fz fuzhi','拷贝 复制 copy clipboard'],
    cut:['split','jq jianqie','剪切 剪下 cut clipboard'],
    paste:['paste','zt zhantie','粘贴 黏贴 paste clipboard'],
    duplicate:['copy','cf fz cfss chongfu','重复 复制一份 连续复制 duplicate repeat'],
    cycle:['loop','xhxq xqxh hfxq','循环选区 循环所选 loop selection clips range'],
    delete:['bin','sc sssc shanchu','删除 移除 清除 delete erase remove'],
    open:['open','dk dkwj dr daoru dakai','开文件 导入 载入 打开工程 midi mid json sf2 sf3 open load import'],
    save:['save','bc bcgc baocun','保存 下载 导出工程 json save project download'],
    localSave:['archive','bcbd bdbb bcbdbb bb','本地保存 快照 历史版本 project version snapshot save local'],
    shelf:['archive','gck bdgck','本地项目 工程库 草稿 历史 projects library history drafts'],
    portable:['archive','bxgcb gcb dabao','打包 工程包 便携工程 项目包 zip portable bundle package'],
    midi:['midi','dcmidi mididc dcsz','导出midi 导出mid 输出midi 标准midi 输出 设置 smf midi export settings'],
    bounce:['wave','dcyp dcwav yinpin','导出音频 导出声音 渲染 分轨音频 导出分轨 wav zip bounce stems render audio export'],
    arrange:['edit','bj bjst bq bianqu','编曲 卷帘 编辑视图 arrange arrangement compose editor piano roll'],
    perform:['piano','yz yzst yanzou','演奏 演出 专注 瀑布 流动 performance perform live waterfall'],
    mixer:['mixer','hyt hunyintai hy','混音 混音器 混音台 调音台 推子 音轨音量 mix mixer faders'],
    console:['velocity','kzt xgq kongzhitai','控制台 效果器 混响 合唱 延迟 音量 effects reverb chorus delay console rack volume'],
    expand:['expand','qp qpbj quanping','全屏 放大编辑 expand fullscreen full screen'],
    fit:['fit','sygc syfw sy sj','适应工程 缩放全曲 全览 zoom fit overview'],
    shortcuts:['keyboard','kjj zdykjj kuaijiejian','快捷键 键位 按键 改键 自定义 绑定 热键 shortcuts keys hotkeys bindings remap'],
    help:['help','bz sysm bangzhu','帮助 使用说明 教程 用户指南 help guide tutorial manual']
  };
  const fold=s=>String(s??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'')
    .replace(/⌘/g,' ctrl ').replace(/⌥/g,' alt ').replace(/⇧/g,' shift ').replace(/[^\p{Letter}\p{Number}]+/gu,' ').trim();
  const squish=s=>fold(s).replace(/\s+/g,'');
  const tokens=s=>fold(s).split(/\s+/u).filter(Boolean);
  const clean=data=>Array.isArray(data)?data.join(' '):data||'';
  function index(actions){
    return actions.filter(a=>a.id!=='palette').map((a,ordinal)=>{
      const [glyph,initials='',search='']=common[a.id]||[];
      const labels=[a.label,a.original,a.english].filter(Boolean);
      const words=tokens(labels.join(' ')),full=labels.map(squish);
      const hints=clean(a.search)+' '+search;
      const keys=[squish(a.shortcut)];
      if(keys[0].includes('ctrl'))for(const m of ['mod','cmd','command','control'])keys.push(keys[0].replace('ctrl',m));
      const first=tokens(initials+' '+clean(a.initials));
      for(const label of labels){
        const parts=tokens(label);
        if(parts.length>1&&parts.every(w=>/^[a-z]+$/.test(w)))first.push(parts.map(v=>v[0]).join(''));
      }
      return {...a,icon:a.icon||glyph||'list',ordinal,
        fields:{full,words,hints:tokens(hints),initials:first,keys,group:[a.group,a.originalGroup,a.englishGroup].filter(Boolean).map(squish),
          id:squish(a.id)}};
    });
  }
  function strength(f,q){
    if(f.full.includes(q))return 1200;
    if(f.keys.includes(q))return 1160;
    if(f.initials.includes(q))return 1120;
    if(f.words.includes(q))return 1090;
    // "片段" is both a section keyword and the view name. Prefer the
    // command whose visible label starts with it, including in English.
    if(f.hints.includes(q))return f.full.some(s=>s.startsWith(q))?1080:1040;
    if(f.id===q)return 1030;
    if(f.full.some(s=>s.startsWith(q)))return 950;
    if(f.words.some(s=>s.startsWith(q)))return 875;
    if(f.full.some(s=>s.includes(q)))return 810;
    if(f.hints.some(s=>s.startsWith(q)))return 770;
    if(f.initials.some(s=>s.startsWith(q)))return 745;
    if(q.length>1&&f.hints.some(s=>s.includes(q)))return 690;
    if(f.id.includes(q))return 560;
    if(f.group.some(s=>s.includes(q)))return 410;
    return 0;
  }
  function search(records,input,recent=[]){
    const text=String(input).slice(0,128);
    const pieces=tokens(text),joined=pieces.join('');
    if(!joined&&text.trim())return [];
    if(!joined)return records.slice().sort((a,b)=>{
      const ai=recent.indexOf(a.id),bi=recent.indexOf(b.id);
      return (ai<0?999:ai)-(bi<0?999:bi)||Number(b.enabled)-Number(a.enabled)||a.ordinal-b.ordinal;
    });
    const hits=[];
    for(const item of records){
      let value=strength(item.fields,joined);
      if(pieces.length>1){
        let sum=0;
        for(const q of pieces){
          const rank=strength(item.fields,q);
          if(!rank){sum=0;break;}
          sum+=rank;
        }
        if(sum)value=Math.max(value,sum/pieces.length-32);
      }
      if(!value)continue;
      hits.push({item,value:value+(item.enabled?25:0)+(recent.includes(item.id)?9:0)});
    }
    return hits.sort((a,b)=>b.value-a.value||a.item.ordinal-b.item.ordinal).map(x=>x.item);
  }
  function next(rows,at,step=1){
    if(!rows.length)return -1;
    const direction=step<0?-1:1;
    let index=at<0?(direction>0?-1:0):at;
    for(let i=0;i<rows.length;i++){
      index=(index+direction+rows.length)%rows.length;
      if(rows[index].enabled)return index;
    }
    return -1;
  }
  return {index,search,next,fold};
})();
if(typeof module!=='undefined')module.exports=PaletteSearch;
