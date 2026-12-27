'use strict';

const Project = (() => {
  const folders=typeof module!=='undefined'?require('./track-folders'):TrackFolders;
  const links=typeof module!=='undefined'?require('./clip-links'):ClipLinks;
  const takes=typeof module!=='undefined'?require('./takes'):TakeBank;
  const express=typeof module!=='undefined'?require('./expression'):typeof MPE==='undefined'?null:MPE;
  const events=typeof module!=='undefined'?require('./events'):MidiEvents;
  // Stable KEYS-MIDI ids. Program numbers are zero based, also for drums.
  const library = [
    // The old hue identifies an instrument across projects. Lift darker
    // colors to keep the velocity shading legible on the charcoal canvas.
    ["sampledPiano","采样钢琴","三角钢琴","0:0","#73a6ff"],
    ["sampledOldPiano","采样老钢琴","老式钢琴","0:3","#b6b7c2"],
    ["sampledRhodes","采样Rhodes","Rhodes电钢琴","0:4","#bd98ff"],
    ["sampledYamahaDX7","采样DX7","DX7电钢琴","0:5","#64d18d"],
    ["sampledGuitar","采样吉他","钢弦吉他","0:25","#ff8853"],
    ["sampledGuitar2","采样吉他2","爵士吉他","0:26","#efa78b"],
    ["sampledMutedGuitar","采样闷音电吉他","闷音吉他","0:28","#c89460"],
    ["sampledNylonGuitar","采样尼龙吉他","尼龙吉他","0:24","#d78548"],
    ["sampledCleanElectricGuitar","采样清音电吉他","清音电吉他","0:27","#90ee90"],
    ["sampledBass","采样贝斯","指弹贝斯","0:33","#55daba"],
    ["sampledString","采样弦乐","弦乐合奏","0:48","#acd971"],
    ["sampledTrumpet","采样小号","小号","0:56","#b7d1e0"],
    ["sampledClarinet","采样单簧管","单簧管","0:71","#4fd9d3"],
    ["sampledXylophone","采样木琴","木琴","0:13","#f0e68c"],
    ["sampledHarp","采样竖琴","竖琴","0:46","#e1bfe4"],
    ["sampledSacphone","采样萨克斯风","次中音萨克斯","0:66","#ffae42"],
    ["sampledPercussion","采样打击乐","标准鼓组","128:0","#ff797d"],
    ["piano","合成钢琴","明亮钢琴","0:1","#62c8ff"],
    ["guitar","合成吉他","泛音吉他","0:31","#efd23e"],
    ["electricGuitar","合成电吉他","过载电吉他","0:29","#ff68af"],
    ["acousticBass","合成贝斯","原声贝斯","0:32","#81acc5"],
    ["uprightBass","合成低音提琴","低音提琴","0:43","#cf904b"]
  ].map(([id,old,name,patch,color])=>({id,old,name,patch,color}));
  const legacy = new Map(library.map(i=>[i.id,i]));
  const alias = key => library.find(i=>i.patch === key);
  const keys = [
    'Tab 1 q 2 w e 4 r 5 t 6 y u 8 i 9 o p - [ = ] Backspace \\ z s x d c v g b h n j m , l . ; /',
    'z s x d c v g b h n j m , l . ; / Tab 1 q 2 w 3 e r 5 t 6 y u 8 i 9 o 0 p [ = ] Backspace \\'
  ].map(s=>s.split(' '));
  const colors = ['#62c8ff','#68e2b3','#ffb476','#bc9cff','#f084a4','#c9df6b','#ff8b7f','#f2d166'];
  const noteName = n => ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][n%12]+(Math.floor(n/12)-1);
  const colorFor=(patch,index=0)=>alias(patch)?.color ?? colors[index%colors.length];
  // These values belong to the local sampler. They do not overwrite MIDI CCs.
  const mix={
    level:['音量',0,2,1,'%',100],pan:['声像',-1,1,0,'',100],
    transpose:['移调',-36,36,0,' 半音',1],detune:['微调',-100,100,0,' 音分',1],
    echoSend:['延迟',0,1,0,'%',100],roomSend:['混响',0,1,0,'%',100],chorusSend:['合唱',0,1,0,'%',100]
  };
  const mixDefaults=Object.fromEntries(Object.entries(mix).map(([k,d])=>[k,d[3]]));
  const pitch=(t,n)=>n+(t.transpose||0);
  const toneFields={
    attack:['起音延迟',0,1500,' ms'],release:['释放时间',0,5000,' ms'],
    brightness:['滤波亮度',-72,24,' 半音'],resonance:['共振',0,12,' dB']
  };
  const baseZone={low:0,high:127,min:1,max:127};
  const keyLayers=p=>p.layers?p.tracks.filter(t=>t.zone):[];
  function accepts(zone,pitch,velocity){
    return pitch>=zone.low && pitch<=zone.high && velocity>=zone.min && velocity<=zone.max;
  }
  function track(patch,index,extra={}) {
    return {instrument:alias(patch)?.id ?? 'sf2:'+patch, patch, name:'', notes:[], color:colorFor(patch,index),
      mute:false, solo:false, visible:true, ...mixDefaults, channel:null, events:[], clips:[], ...extra};
  }
  function create() {
    const p={title:'未命名工程', bpm:120, beatsPerMeasure:4, denominator:4, key:'C',
      ppq:480,tempos:[],meters:[],markers:[],sections:[],tracks:[track('0:0',0)]};
    return p;
  }
  function parse(obj,title) {
    const number=(v,lo,hi,label,integer=false)=>{
      if(!Number.isFinite(v) || v<lo || v>hi || (integer && !Number.isInteger(v))) throw Error('工程数据有误 · '+label);
      return v;
    };
    if(!Array.isArray(obj?.tracks)) throw Error('需要包含 tracks 的 KeyMidi 工程');
    const p=create();
    if(obj.midi2!=null)p.midi2=express.parseClip(obj.midi2,number);
    p.title=String(obj.title || title || p.title).slice(0,80);
    if(obj.midiEnd!=null)p.midiEnd=number(obj.midiEnd,0,1e7,'MIDI 尾拍');
    p.bpm=number(obj.bpm ?? 120, 3.58,6000,'BPM');
    Object.assign(p,events.normalize(obj,number,true));
    p.beatsPerMeasure=number(obj.beatsPerMeasure ?? 4, 0,255,'拍号',true);
    p.denominator=[1,2,4,8,16,32,64,128].includes(obj.denominator)?obj.denominator:4;
    if(typeof obj.key==='string' && /^[A-G][#b]?m?$/.test(obj.key))p.key=obj.key;
    p.font=String(obj.font || '');
    if(obj.reference!=null){
      const refs=typeof module!=='undefined'?require('./reference-audio').ReferenceAudio:ReferenceAudio;
      p.reference=refs.parse(obj.reference);
    }
    if(obj.midiFile!=null){
      const extra=typeof module!=='undefined'?require('./smf-extra'):SmfExtra;
      p.midiFile=extra.archive(obj.midiFile);
    }
    if(obj.smf!=null){
      const extra=typeof module!=='undefined'?require('./smf-extra'):SmfExtra;
      p.smf=extra.parse(obj.smf,number,parse);
    }
    if(Array.isArray(obj.meta))p.meta=obj.meta.map(e=>{
      if(!Number.isInteger(e.type)||e.type<0||e.type>127||[3,6,7,47,81,88].includes(e.type)||
        !Array.isArray(e.data)||e.data.length>65536)throw Error('扩展元数据有误');
      const entry={beat:number(e.beat,0,1e7,'元数据位置'),type:e.type,data:e.data.map(v=>number(v,0,255,'元数据',true))};
      if(e.source!=null)entry.source=number(e.source,0,65534,'元数据音轨',true);
      if(e.midiPort!=null||e.midiPrefix!=null){
        const ports=typeof module!=='undefined'?require('./smf-ports'):SmfPorts;
        Object.assign(entry,e.midiPrefix!=null?ports.association(e,number):ports.parse(e,number));
      }
      if((e.type===5||e.type===1)&&e.midiEncoding!=null)Object.assign(entry,(typeof module!=='undefined'?require('./smf-extra'):SmfExtra).textFields(e,true));
      if(e.type===5&&e.xmlLyric&&typeof e.xmlLyric==='object'){
        const x=e.xmlLyric,hint={};
        if(x.voice)hint.voice=String(x.voice).slice(0,24);
        if(x.staff!=null)hint.staff=number(x.staff,1,2,'谱表',true);
        if(x.pitch!=null)hint.pitch=number(x.pitch,0,127,'音高',true);
        if(x.number&&/^[\p{L}\p{M}\p{N}_.:\u00b7-]+$/u.test(x.number))hint.number=String(x.number).slice(0,64);
        if(x.name)hint.name=String(x.name).slice(0,64);
        if(['single','begin','middle','end'].includes(x.syllabic))hint.syllabic=x.syllabic;
        if(x.endLine)hint.endLine=true;
        if(x.endParagraph)hint.endParagraph=true;
        if(Array.isArray(x.extend))hint.extend=x.extend.map(v=>number(v,0,1e7,'歌词延长线'));
        entry.xmlLyric=hint;
      }
      return entry;
    });
    // Legacy imports can carry an initial FF 59 event and a placeholder C.
    // The last valid signature at beat zero is the one MIDI export preserves.
    for(const m of p.meta||[])if(m.beat===0)p.key=events.signature(m)||p.key;
    const segments=(values,linked=false)=>{
      if(values==null)return [];
      if(!Array.isArray(values))throw Error('片段列表有误');
      return values.map(item=>{
        const start=number(item.start,0,1e7,'片段起点');
        const end=number(item.end,start+1/480,1e7,'片段终点');
        const clip={start,end,name:String(item.name||'片段').slice(0,56)};
        if(linked && links.valid(item.link))clip.link=item.link;
        return clip;
      });
    };
    p.sections=segments(obj.sections);
    const chordEngine=()=>typeof module!=='undefined'?require('./chords'):ChordTrack;
    if(obj.chords!=null){
      try{p.chords=chordEngine().parse(obj.chords);}
      catch{throw Error('和弦标记数据有误');}
    }
    const tech=()=>typeof module!=='undefined'?require('./techniques'):Technique;
    try{
      if(obj.velocityProfiles!=null)p.velocityProfiles=tech().profiles(obj.velocityProfiles);
      if(obj.articulations!=null)p.articulations=tech().presets(obj.articulations);
    }catch{throw Error('演奏预设数据有误');}
    if(obj.range){
      const start=number(obj.range.start,0,1e7,'循环起点'),end=number(obj.range.end,start,1e7,'循环终点');
      if(end-start>=1/16)p.range={start,end};
    }
    const folderIds=folders.parse(p,obj.folders,number);
    if(obj.tracks.length) p.tracks=obj.tracks.map((t,i)=>{
      if(!Array.isArray(t.notes) || typeof t.instrument!=='string') throw Error('第 '+(i+1)+' 轨格式错误');
      const id=t.instrument;
      const patch=t.patch ?? legacy.get(id)?.patch ?? (id==='percussion'?'128:0':'0:0');
      if (typeof patch!=='string' || !/^\d{1,5}:\d{1,5}$/.test(patch)) throw Error('音色编号错误');
      const tr=track(patch,i,{instrument:id,name:String(t.name || '').slice(0,64),
        visible:t.visible!==false, mute:!!t.mute,solo:!!t.solo});
      if(t.midiText!=null)Object.assign(tr,(typeof module!=='undefined'?require('./smf-extra'):SmfExtra).textFields(t));
      for(const [k,[label,lo,hi,def,,factor]] of Object.entries(mix))
        tr[k]=number(t[k]??def,lo,hi,label,factor===1);
      if(t.folder!=null){
        if(!folderIds.has(t.folder))throw Error('找不到对应的轨道组');
        tr.folder=t.folder;
      }
      if(t.fontId){
        if(typeof t.fontId!=='string'|| !/^[a-zA-Z0-9._:-]{1,100}$/.test(t.fontId))throw Error('音色库标识有误');
        tr.fontId=t.fontId;
        tr.fontName=String(t.fontName||'').slice(0,255);
      }
      if(t.zone!=null){
        const low=number(t.zone.low,0,127,'分区低音',true),min=number(t.zone.min,1,127,'分区最小力度',true);
        tr.zone={low,high:number(t.zone.high,low,127,'分区高音',true),min,max:number(t.zone.max,min,127,'分区最大力度',true)};
      }
      if(t.tone!=null){
        tr.tone={};
        for(const [key,[label,lo,hi]] of Object.entries(toneFields))
          tr.tone[key]=number(t.tone[key]??0,lo,hi,label,true);
      }
      if(t.midiPort!=null){
        const ports=typeof module!=='undefined'?require('./smf-ports'):SmfPorts;
        Object.assign(tr,ports.parse(t,number));
      }
      if(t.midiSource!=null)tr.midiSource=number(t.midiSource,0,65534,'MIDI 原轨号',true);
      if(t.midiEnd!=null)tr.midiEnd=number(t.midiEnd,0,1e7,'MIDI 轨尾');
      tr.clips=segments(t.clips,true);
      if(t.velocityCurve!=null){
        try{tr.velocityCurve=tech().curve(t.velocityCurve);}catch{throw Error('力度响应曲线有误');}
      }
      if(t.chordPart!=null){
        try{if(!t.chordPart.style)throw Error();tr.chordPart=chordEngine().settings(t.chordPart);}
        catch{throw Error('和弦伴奏参数有误');}
      }
      if(t.clefs!=null){
        if(!Array.isArray(t.clefs)||!t.clefs.length||t.clefs.length>2||t.clefs.some(c=>!['G','F','C','percussion'].includes(c)))
          throw Error('谱号有误');
        tr.clefs=t.clefs.slice();
      }
      Object.assign(tr,events.normalize(t,number));
      if(t.midiGroup!=null||t.mpe!=null||t.umpControls!=null)Object.assign(tr,express.parseTrack(t,number));
      if(t.independentDrum&&events.kit(tr))tr.independentDrum=true;
      if (/^#[0-9a-f]{6}$/i.test(t.color)) tr.color=t.color;
      const parseNote=n=>{
        const midiNote=number(n.midiNote,0,127,'音高',true);
        const startTime=number(n.startTime,0,1e7,'起拍');
        const endTime=number(n.endTime ?? startTime+.25,startTime,1e7,'结束拍');
        const extras=n.midi2!=null||n.expression!=null?express.parseNote(n,number):{};
        if(n.stroke!=null){
          try{extras.stroke=tech().stroke(n.stroke);}catch{throw Error('鼓点设置有误');}
        }
        if(n.notation!=null){
          const q=n.notation,out={};
          if(q.voice!=null)out.voice=String(q.voice).slice(0,24);
          if(q.staff!=null)out.staff=number(q.staff,1,2,'谱表',true);
          if(q.step && /^[CDEFGAB]$/.test(q.step)){
            out.step=q.step;out.octave=number(q.octave,-1,10,'谱面八度',true);
            out.alter=number(q.alter??0,-2,2,'临时记号',true);
          }
          if(['whole','half','quarter','eighth','16th','32nd','64th','128th','256th'].includes(q.type))out.type=q.type;
          if(q.dots)out.dots=number(q.dots,1,3,'附点',true);
          if(q.actual && q.normal){
            out.actual=number(q.actual,1,256,'连音',true);
            out.normal=number(q.normal,1,256,'连音',true);
          }
          for(const flag of ['courtesy','grace','slurStart','slurStop','staccato','accent','tenuto','fermata'])if(q[flag])out[flag]=true;
          if(Object.keys(out).length)extras.notation=out;
        }
        if(n.onOrder!=null)extras.onOrder=events.parseOrder(n.onOrder,number);
        if(n.zeroTick!=null)extras.zeroTick=number(n.zeroTick,0,100,'同刻抬键');
        if(n.zeroOn===true&&!n.release)extras.zeroOn=true;
        if(events.isModeRelease(n.offMode))extras.offMode=n.offMode;
        if(n.offSource!=null)extras.offSource=number(n.offSource,0,65534,'抬键音轨',true);
        if(n.offOrder!=null)extras.offOrder=events.parseOrder(n.offOrder,number);
        if(n.tail)extras.tail=number(n.tail,0,endTime-startTime,'踏板时长');
        if(n.choke)extras.choke=true;
        if(n.release!=null)extras.release=number(n.release,0,127,'抬键力度',true);
        return {midiNote,startTime,...extras,...(n.muted?{muted:true}:{}),endTime:endTime>startTime?endTime:startTime+1/480,
          velocity:number(n.velocity??100,0,127,'力度')};
      };
      tr.notes=t.notes.map(parseNote);
      if(t.takes!=null)tr.takes=takes.parse(t.takes,number,parseNote,events);
      return tr;
    });
    if(obj.layers && p.tracks.some(t=>t.zone))p.layers=true;
    events.compile(p);
    links.sync(p);
    return p;
  }
  // The legacy played flag belongs on every saved note, including unused
  // takes and edited SMF 2 sequences. Prepare only those paths, so a save
  // no longer runs a JS replacer for every field of every event and point.
  const resetPlayed=n=>({...n,played:false});
  function forSave(p){
    const tracks=p.tracks.map(t=>{
      const copy={...t,notes:t.notes.map(resetPlayed)};
      if(t.takes?.length)copy.takes=t.takes.map(take=>({...take,
        versions:take.versions.map(v=>({...v,notes:v.notes.map(resetPlayed)}))}));
      return copy;
    });
    const result={...p,tracks},sequence=p.smf?.sequence;
    if(sequence?.edits?.length){
      const edits=sequence.edits.map(e=>({...e,project:forSave(e.project)}));
      result.smf={...p.smf,sequence:{...sequence,edits}};
    }
    return result;
  }
  function json(p,font,fx,indent=2) {
    return JSON.stringify(forSave({...p,font,fx,timestamp:new Date().toISOString()}),null,indent);
  }
  const unit=p=>4/p.denominator;
  const bar=p=>(p.beatsPerMeasure||4)*unit(p);
  const clock=events.clock;
  return {clock,events,folders,toneFields,baseZone,keyLayers,accepts,mix,mixDefaults,pitch,library,alias,legacy,keys,colors,colorFor,noteName,create,track,parse,json,unit,bar};
})();
if(typeof module!=='undefined') module.exports=Project;
