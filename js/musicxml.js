'use strict';

// MusicXML 4.0. No external DTD, entity, image or hyperlink is followed.
// Parse the same bounded XML subset in the standalone page and the Node tests.
const MusicXML = (() => {
  const local=typeof module!=='undefined';
  const P=local?require('./project'):Project,E=P.events,N=local?require('./notation'):Notation;
  const A=local?require('./audio-file'):AudioFile;
  const limit=32*1024*1024,eps=1e-7;
  const clip=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const fail=(zh,en)=>{throw Error('MusicXML · '+(!local && I18n.lang==='en'?en:zh));};
  const invalid=()=>fail('文件格式有误','Invalid document');
  const tooLarge=()=>fail('乐谱过大','Score too large');
  const clean=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'');
  const encode=s=>clean(s).replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[t]);
  const decode=s=>s.replace(/&(?:#x([a-fA-F0-9]+);|#(\d+);|(lt|gt|amp|quot|apos);|)/g,(raw,hex,num,key)=>{
    if(key)return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[key];
    const cp=hex?parseInt(hex,16):+num;
    if(!Number.isInteger(cp)||cp<1||cp>1114111||cp>=55296&&cp<=57343)invalid();
    return String.fromCodePoint(cp);
  });
  function parseXml(xml){
    if(typeof xml!=='string')invalid();
    if(xml.length>limit)tooLarge();
    const doc={children:[],text:''},stack=[doc];
    let i=0,count=0;
    const attr=/\s+([\w.:_-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
    const term=/\s*(\/?)>/y;
    const skip=(word,begin)=>{
      const end=xml.indexOf(word,i+begin);
      if(end<0)invalid();
      const content=xml.slice(i+begin,end);
      i=end+word.length;
      return content;
    };
    while(i<xml.length){
      const parent=stack.at(-1);
      if(xml[i]!=='<'){
        const end=xml.indexOf('<',i),value=xml.slice(i,end<0?xml.length:end);
        if(value.trim())parent.text+=decode(value);
        i+=value.length;continue;
      }
      if(xml.startsWith('<?',i)){skip('?>',2);continue;}
      if(xml.startsWith('<!--',i)){skip('-->',4);continue;}
      if(xml.startsWith('<![CDATA[',i)){parent.text+=skip(']]>',9);continue;}
      if(xml.startsWith('<!DOCTYPE',i)){
        if(stack.length!==1||doc.children.length||skip('>',9).includes('['))invalid();
        continue;
      }
      if(xml.startsWith('</',i)){
        if(stack.length<2 || skip('>',2).trim()!==stack.pop().name)invalid();
        continue;
      }
      const name=/^[\w.:-]+/.exec(xml.slice(i+1,i+257))?.[0];
      if(!name)invalid();
      i+=name.length+1;
      const node={name,tag:name.split(':').at(-1),attr:Object.create(null),text:'',children:[]};
      for(;;){
        attr.lastIndex=i;const a=attr.exec(xml);
        if(!a)break;
        if(a[1] in node.attr)invalid();
        node.attr[a[1]]=decode(a[2]??a[3]);i=attr.lastIndex;
      }
      term.lastIndex=i;const last=term.exec(xml);
      if(!last)invalid();
      i=term.lastIndex;
      parent.children.push(node);
      if(!last[1])stack.push(node);
      if(++count>600000||stack.length>80)tooLarge();
    }
    if(stack.length!==1||doc.children.length!==1||doc.text.trim())invalid();
    return doc.children[0];
  }
  const all=(el,name)=>el?.children.filter(c=>c.tag===name)||[];
  const one=(el,name)=>el?.children.find(c=>c.tag===name);
  const value=(el,name,fallback='')=>one(el,name)?.text.trim()||fallback;
  const num=(el,name,fallback=0)=>{
    const raw=value(el,name);if(!raw)return fallback;
    const v=Number(raw);if(!Number.isFinite(v))invalid();return v;
  };
  const decimal=v=>Math.round(v*1e6)/1e6;
  const media='application/vnd.recordare.musicxml';
  const header='<?xml version="1.0" encoding="UTF-8"?>\n';
  function archive(xml){
    const files=[['mimetype',media],['META-INF/container.xml',header+'<container><rootfiles><rootfile full-path="score.musicxml" media-type="'+media+'+xml"/></rootfiles></container>'],['score.musicxml',xml]];
    return new Blob([A.zip(files.map(([name,source])=>{
      const bytes=new TextEncoder().encode(source);
      return {name,blob:new Blob([bytes]),crc:A.checksum(bytes)};
    }))],{type:media});
  }
  function decodeBytes(bytes){
    if(bytes.length>limit)tooLarge();
    const encoding=bytes[0]===0xff && bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe && bytes[1]===0xff?'utf-16be':'utf-8';
    return new TextDecoder(encoding,{fatal:true}).decode(bytes);
  }
  async function unpack(bytes){
    // Read only META-INF/container.xml and its first rootfile, never extract to disk.
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
    const u16=o=>o<0||o+2>bytes.length?invalid():view.getUint16(o,true);
    const u32=o=>o<0||o+4>bytes.length?invalid():view.getUint32(o,true);
    let tail=bytes.length-22;
    while(tail>=Math.max(0,bytes.length-65557) && u32(tail)!==0x06054b50)tail--;
    if(tail<0||u32(tail)!==0x06054b50||u16(tail+4)||u16(tail+6))invalid();
    const count=u16(tail+10),index=new Map();
    if(count>4096)tooLarge();
    let at=u32(tail+16);
    for(let j=0;j<count;j++){
      if(u32(at)!==0x02014b50)invalid();
      const n=u16(at+28),name=decodeBytes(bytes.subarray(at+46,at+46+n));
      index.set(name,at);
      at+=46+n+u16(at+30)+u16(at+32);
    }
    async function extract(name,max){
      if(!index.has(name))invalid();
      const pos=index.get(name),size=u32(pos+24),packed=u32(pos+20),method=u16(pos+10),start=u32(pos+42);
      if(size>max)tooLarge();
      if(u16(pos+8)&1 || u32(start)!==0x04034b50 || ![0,8].includes(method))invalid();
      const data=start+30+u16(start+26)+u16(start+28);
      if(data+packed>bytes.length)invalid();
      const raw=bytes.subarray(data,data+packed);
      let result=raw;
      if(method===8){
        let ds;
        try{ds=new DecompressionStream('deflate-raw');}catch{fail('此浏览器请打开解压后的 XML','Open the extracted XML in this browser');}
        const stream=new Blob([raw]).stream().pipeThrough(ds).getReader();
        result=new Uint8Array(size);
        let length=0;
        for(;;){
          const {done,value}=await stream.read();if(done)break;
          if(length+value.length>size){await stream.cancel();invalid();}
          result.set(value,length);length+=value.length;
        }
        if(length!==size)invalid();
      }
      if(result.length!==size||A.checksum(result)!==u32(pos+16))invalid();
      return decodeBytes(result);
    }
    const manifest=parseXml(await extract('META-INF/container.xml',65536));
    const path=one(one(manifest,'rootfiles'),'rootfile')?.attr['full-path'];
    if(!path||/^(?:[\\/]|[a-z]+:)|(?:^|[\\/])\.\.(?:[\\/]|$)/i.test(path))invalid();
    return extract(path,limit);
  }
  async function open(file,title){
    if(file.size>limit)tooLarge();
    const bytes=new Uint8Array(await file.arrayBuffer());
    return read(bytes[0]===80&&bytes[1]===75?await unpack(bytes):decodeBytes(bytes),title);
  }

  const kinds={
    major:'',minor:'m',augmented:'aug',diminished:'dim',dominant:'7','major-seventh':'maj7','minor-seventh':'m7',
    'diminished-seventh':'dim7','half-diminished':'m7b5','major-minor':'mMaj7','major-sixth':'6','minor-sixth':'m6',
    'dominant-ninth':'9','major-ninth':'maj9','minor-ninth':'m9','dominant-11th':'11','minor-11th':'m11',
    'dominant-13th':'13','major-13th':'maj13','minor-13th':'m13','suspended-second':'sus2','suspended-fourth':'sus4',power:'5'
  };
  function harmony(el){
    const part=name=>{
      const data=one(el,name),s=value(data,name+'-step'),a=num(data,name+'-alter');
      return /^[A-G]$/.test(s)?s+(a===-1?'b':a===1?'#':''):'';
    };
    const root=part('root'),kind=value(el,'kind'),bass=part('bass');
    if(kind==='none')return 'N.C.';
    const suffix=kinds[kind]??one(el,'kind')?.attr.text;
    return root && typeof suffix==='string'?root+suffix+(bass?'/'+bass:''):'';
  }
  const dynamic={pppp:16,ppp:25,pp:36,p:48,mp:64,mf:78,f:90,ff:104,fff:116,ffff:127};
  const vel=v=>clip(Math.round(Number(v)*.9),0,127);
  function program(m,fallback='0:0'){
    const [b,p]=fallback.split(':').map(Number),channel=num(m,'midi-channel')-1;
    const unpitched=num(m,'midi-unpitched')-1;
    const bank=unpitched>=0||channel===9?128:clip(num(m,'midi-bank',b+1)-1,0,16383);
    return {patch:bank+':'+clip(num(m,'midi-program',p+1)-1,0,127),channel:channel<0?null:channel,unpitched};
  }
  function switchProgram(st,patch,beat,explicit=false){
    // Directions with an offset and backup/forward can appear out of time
    // order. Resolve program changes after all voices have been read.
    if(explicit || !st.programs.has(beat))st.programs.set(beat,patch);
    if(explicit)st.patch=patch;
  }
  function emitProgram(st,patch,beat){
    const [bank,pg]=patch.split(':').map(Number);
    st.t.events.push({type:'cc',beat,number:0,value:bank>>7},{type:'cc',beat,number:32,value:bank&127},
      {type:'program',beat,value:pg});
  }
  // Note and grace timing is expressed in divisions, not seconds. Resolve it
  // only after joining ties. The written cursors and other voices stay put.
  function noteTiming(st,el,n,grace,chord,tie){
    const divisions=(attr,key)=>{
      const v=Number(attr[key]??0)/st.div;
      if(!Number.isFinite(v)||Math.abs(v)>1e7)invalid();
      return v;
    };
    const percent=key=>{
      const v=Number(grace.attr[key]??0);
      if(!Number.isFinite(v)||v<0)invalid();
      return Math.min(v,100)/100;
    };
    if(grace){
      const extra=divisions(grace.attr,'make-time');
      if(extra<0)invalid();
      st.graces.set(n,{extra,chord,prev:percent('steal-time-previous'),next:percent('steal-time-following')});
    }
    if(el.attr.attack!=null||el.attr.release!=null){
      const delta=st.offsets.get(n)||{attack:0,release:0};
      if(!tie.has('stop')&&!tie.has('continue')&&el.attr.attack!=null)
        delta.attack=divisions(el.attr,'attack');
      if(!tie.has('start')&&!tie.has('continue')&&el.attr.release!=null)
        delta.release=divisions(el.attr,'release');
      st.offsets.set(n,delta);
    }
  }
  function performGrace(st){
    if(!st.graces.size)return;
    const lanes=new Map();
    // Treat a chord of grace notes as one gesture. Separate consecutive
    // ornaments in the same voice so that they don't become a chord.
    for(const n of st.t.notes){
      const id=n.notation.voice+'|'+n.notation.staff;
      if(!lanes.has(id))lanes.set(id,[]);
      lanes.get(id).push(n);
    }
    for(const notes of lanes.values()){
      notes.sort((a,b)=>a.startTime-b.startTime);
      let previous;
      for(let i=0;i<notes.length;){
        const n=notes[i],anchor=n.startTime;
        if(!st.graces.has(n)){previous=n;i++;continue;}
        const groups=[];
        while(i<notes.length && notes[i].startTime===anchor && st.graces.has(notes[i])){
          const note=notes[i++],hint=st.graces.get(note);
          if(!hint.chord||!groups.length)groups.push({...hint,notes:[]});
          groups.at(-1).notes.push(note);
        }
        const next=notes[i],following=next&&!st.graces.has(next)&&Math.abs(next.startTime-anchor)<eps;
        const before=previous?Math.max(0,Math.min(anchor,previous.endTime)-previous.startTime):0;
        const after=following?next.endTime-anchor:0;
        let left=0,right=0;
        for(const g of groups){
          const a=g.prev*before,b=g.next*after;
          g.length=g.extra||a+b||.125;
          // Grace notes with a gap already written after them live inside
          // that gap. No extra shift of later measures is needed.
          if(!g.extra&&a+b){left+=a;right+=b;}
          else if(following&&!g.extra&&anchor>0)left+=g.length;
          else right+=g.length;
        }
        const written=left+right;
        left=Math.min(left,anchor,previous?Math.max(0,anchor-previous.startTime-1e-5):anchor);
        right=Math.min(right,following?Math.max(0,after-1e-5):Infinity);
        if(left+right<=eps)right=following?after/3:written;
        const scale=(left+right)/written;
        let at=anchor-left;
        if(previous&&left>0&&previous.endTime>at)previous.endTime=at;
        for(const g of groups){
          const end=at+g.length*scale;
          for(const note of g.notes){note.startTime=at;note.endTime=end;}
          at=end;
        }
        if(following&&right>0){
          for(let j=i;j<notes.length&&notes[j].startTime===anchor&&!st.graces.has(notes[j]);j++){
            const m=notes[j];
            m.startTime=Math.min(at,m.endTime-1e-6);
          }
        }
      }
    }
  }
  function performTiming(st){
    performGrace(st);
    for(const [n,{attack,release}] of st.offsets){
      const start=Math.max(0,n.startTime+attack),end=n.endTime+release;
      if(end<=start||end>1e7)invalid();
      n.startTime=start;n.endTime=end;
    }
    st.t.notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
  }
  function read(xml,title=''){
    const root=parseXml(xml),timewise=root.tag==='score-timewise';
    if(!timewise && root.tag!=='score-partwise')fail('需要分谱或分小节格式的乐谱','Expected a partwise or timewise score');
    const p=P.create(),message=new Set(),melody=all(root,'measure');
    const warn=(zh,en)=>message.add(!local && I18n.lang==='en'?en:zh);
    p.title=value(one(root,'work'),'work-title')||value(root,'movement-title')||title||p.title;
    p.tracks=[];
    const catalog=new Map(all(one(root,'part-list'),'score-part').map(a=>[a.attr.id,a]));
    const parts=new Map();
    if(timewise){
      for(const [index,bar] of melody.entries())for(const el of all(bar,'part')){
        const id=el.attr.id;
        if(!parts.has(id))parts.set(id,[]);
        parts.get(id)[index]={...el,attr:bar.attr};
      }
    }else for(const el of all(root,'part'))parts.set(el.attr.id,all(el,'measure'));
    if(!parts.size)invalid();
    if(parts.size>512)tooLarge();
    const states=[];
    let count=0;
    for(const [id,bars] of parts){
      const desc=catalog.get(id),instruments=new Map(all(desc,'midi-instrument').map(m=>[m.attr.id,program(m)]));
      const first=instruments.values().next().value||program(null);
      const t=P.track(first.patch,p.tracks.length,{name:value(desc,'part-name').slice(0,64),channel:first.channel});
      p.tracks.push(t);
      states.push({t,bars,instruments,patch:t.patch,velocity:90,div:1,shift:0,ties:new Map(),programs:new Map(),graces:new Map(),offsets:new Map()});
      count=Math.max(count,bars.length);
    }
    if(!count)invalid();
    if(count*states.length>160000)tooLarge();
    let start=0,time={beatsPerMeasure:4,denominator:4},ppq=480;
    const keys=new Map(),meters=new Map(),tempos=new Map(),chords=new Map();
    for(let index=0;index<count;index++){
      let longest=0,implicit=false;
      for(const st of states){
        const bar=st.bars[index],t=st.t;
        if(!bar)continue;
        implicit ||= bar.attr.implicit==='yes';
        let cursor=0,last=0;
        for(const el of bar.children){
          const tag=el.tag,where=start+cursor;
          if(tag==='attributes'){
            st.div=num(el,'divisions',st.div);
            if(st.div<=0||st.div>1e8)invalid();
            if(index===0&&Number.isInteger(st.div)&&st.div<=32767)ppq=st.div;
            const tr=one(el,'transpose');
            if(tr)st.shift=num(tr,'chromatic')+12*num(tr,'octave-change');
            const tm=one(el,'time');
            if(tm&&!one(tm,'senza-misura')){
              const sums=all(tm,'beats'),units=all(tm,'beat-type').map(v=>Number(v.text));
              const denominator=Math.max(...units);
              const beatsPerMeasure=sums.reduce((a,b,j)=>a+b.text.split('+').reduce((v,e)=>v+Number(e),0)*denominator/units[j],0);
              if(Number.isInteger(beatsPerMeasure)&&beatsPerMeasure>0&&beatsPerMeasure<=255&&[1,2,4,8,16,32,64,128].includes(denominator)){
                time={beatsPerMeasure,denominator};meters.set(where,time);
              }else warn('复杂拍号按前一拍号读取','Unsupported meter kept at previous value');
            }
            const k=one(el,'key');
            if(k&&one(k,'fifths')&&!keys.has(where)){
              const minor=value(k,'mode')==='minor'?1:0;
              let f=clip(Math.round(num(k,'fifths')),-7,7);
              if(st.shift%12){
                const options=E.signatures[minor].map((_,i)=>i-7).filter(n=>((n-f)*7-st.shift)%12===0);
                f=options.sort((a,b)=>Math.abs(a)-Math.abs(b))[0]??f;
              }
              keys.set(where,E.signatures[minor][f+7]);
            }
            if(num(el,'staves')>2)warn('每轨最多显示两行谱表','At most two staves shown per track');
            if(index===0 && all(el,'clef').length){
              const clefs=[];
              for(const clef of all(el,'clef')){
                const n=Number(clef.attr.number)||1;
                if(n<1||n>2||!Number.isInteger(n))continue;
                const sign=value(clef,'sign');
                clefs[n-1]=['G','F','C','percussion'].includes(sign)?sign:'G';
              }
              if(clefs.length)t.clefs=clefs.length===2?[clefs[0]||'G',clefs[1]]:clefs;
            }
          }else if(tag==='backup'||tag==='forward'){
            const d=num(el,'duration')/st.div;
            if(!(d>0))invalid();
            cursor+=tag==='backup'?-d:d;
            if(cursor<-eps)fail('小节中的回退超出起点','Backup crosses a measure boundary');
            cursor=Math.max(cursor,0);
          }else if(tag==='direction'||tag==='sound'){
            const sound=tag==='sound'?el:one(el,'sound');
            const at=Math.max(0,where+num(sound,'offset',num(el,'offset'))/st.div);
            const direction=one(el,'direction-type'),met=one(direction,'metronome');
            let bpm=Number(sound?.attr.tempo);
            if(!bpm&&met){
              const i=N.types.indexOf(value(met,'beat-unit'));
              if(i>=0)bpm=parseFloat(value(met,'per-minute'))*4/2**i*(2-1/2**all(met,'beat-unit-dot').length);
            }
            if(bpm>0&&!tempos.has(at))tempos.set(at,clip(bpm,3.58,6000));
            const level=dynamic[one(direction,'dynamics')?.children[0]?.tag];
            if(sound?.attr.dynamics!=null)st.velocity=vel(sound.attr.dynamics);
            else if(level!=null)st.velocity=level;
            for(const m of all(sound,'midi-instrument')){
              const patch=program(m,st.patch);
              if(m.attr.id)st.instruments.set(m.attr.id,patch);
              switchProgram(st,patch.patch,at,true);
            }
          }else if(tag==='harmony'){
            const symbol=harmony(el);
            if(symbol)chords.set(Math.max(0,where+num(el,'offset')/st.div),symbol);
          }else if(tag==='barline'){
            if(one(el,'repeat'))warn('反复段按谱面顺序读取','Repeats read once, in written order');
          }else if(tag==='note'){
            const grace=one(el,'grace'),chord=!!one(el,'chord');
            const d=grace?0:num(el,'duration')/st.div;
            if(!grace&&!(d>0))invalid();
            const offset=chord?last:cursor;
            if(!chord){last=cursor;cursor+=d;}
            longest=Math.max(longest,offset+d);
            if(one(el,'rest'))continue;
            const pos=one(el,'pitch'),unpitched=one(el,'unpitched'),inst=st.instruments.get(one(el,'instrument')?.attr.id);
            const begin=start+offset,end=begin+(grace?.125:d);
            const voice=value(el,'voice','1').slice(0,24),staff=clip(num(el,'staff',1),1,2);
            const q={voice,staff};
            let midiNote;
            if(pos){
              const spelling={step:value(pos,'step'),octave:num(pos,'octave'),alter:num(pos,'alter')};
              if(!/^[A-G]$/.test(spelling.step)||!Number.isInteger(spelling.octave))invalid();
              midiNote=N.pitch(spelling)+st.shift;
              if(!Number.isInteger(midiNote))warn('微分音就近取半音','Microtones rounded to semitones');
              if(!st.shift&&Number.isInteger(midiNote)&&Math.abs(spelling.alter)<=2)Object.assign(q,spelling);

            }else if(unpitched){
              const display={step:value(unpitched,'display-step','C'),octave:num(unpitched,'display-octave',4)};
              midiNote=inst?.unpitched>=0?inst.unpitched:N.drumPitch(N.degree(display));
              if(!t.patch.startsWith('128:')){
                t.patch='128:0';st.patch=t.patch;t.instrument='sampledPercussion';t.channel=9;t.color=P.colorFor(t.patch);
              }
            }else invalid();
            if(midiNote<0||midiNote>127)warn('超出 MIDI 音域的音移至边界','Pitches limited to the MIDI range');
            midiNote=clip(Math.round(midiNote),0,127);
            if(grace)q.grace=true;
            const tm=one(el,'time-modification'),type=value(el,'type'),dots=all(el,'dot').length;
            if(type)q.type=type;
            if(dots)q.dots=Math.min(3,dots);
            if(tm){q.actual=num(tm,'actual-notes');q.normal=num(tm,'normal-notes');}
            if(one(el,'accidental')?.attr.cautionary==='yes')q.courtesy=true;
            const signs=all(el,'notations').flatMap(a=>a.children);
            for(const mark of signs){
              if(mark.tag==='slur'){
                if(mark.attr.type==='start')q.slurStart=true;
                if(mark.attr.type==='stop')q.slurStop=true;
              }
              if(mark.tag==='fermata')q.fermata=true;
              if(mark.tag==='articulations')for(const name of ['staccato','tenuto','accent'])if(one(mark,name))q[name]=true;
            }
            const tie=new Set([...all(el,'tie'),...signs.filter(x=>x.tag==='tied')].map(o=>o.attr.type));
            const key=voice+'|'+staff+'|'+midiNote;
            let n=tie.has('stop')||tie.has('continue')?st.ties.get(key):null;
            if(n&&Math.abs(n.endTime-begin)<eps){
              n.endTime=end;
              if(q.slurStop)n.notation.slurStop=true;
            }else{
              if(pos&&inst)switchProgram(st,inst.patch,begin);
              n={startTime:begin,endTime:end,midiNote,velocity:el.attr.dynamics==null?st.velocity:vel(el.attr.dynamics),notation:q};
              t.notes.push(n);
            }
            noteTiming(st,el,n,grace,chord,tie);
            if(el.attr['end-dynamics']!=null)n.release=vel(el.attr['end-dynamics']);
            if(tie.has('start')||tie.has('continue'))st.ties.set(key,n);
            else st.ties.delete(key);
          }
          longest=Math.max(longest,cursor);
        }
      }
      const expected=time.beatsPerMeasure*4/time.denominator;
      if(implicit && longest>0 && longest<expected-eps){
        start+=longest;
        // A same-signature point closes the pickup without shifting notes.
        meters.set(start,time);
      }else start+=Math.max(expected,longest);
      if(start>1e7)tooLarge();
    }
    p.ppq=ppq;
    for(const [beat,m] of meters)if(beat>0)p.meters.push({beat,...m});else Object.assign(p,m);
    for(const [beat,bpm] of tempos)if(beat>0)p.tempos.push({beat,bpm});else p.bpm=bpm;
    for(const [beat,key] of keys)E.setKey(p,key,beat);
    for(const st of states)performTiming(st);
    for(const st of states){
      let last=st.t.patch;
      for(const [at,patch] of [...st.programs].sort((a,b)=>a[0]-b[0])){
        if(patch!==last)emitProgram(st,patch,at);
        last=patch;
      }
    }
    const result=P.parse(p);
    if(chords.size){
      const list=[...chords].sort((a,b)=>a[0]-b[0]),marks=[];
      for(const [i,[at,symbol]] of list.entries()){
        const end=list[i+1]?.[0]??start;
        if(end-at<1/480 || symbol.length>40)continue;
        try{
          if(typeof ChordTrack!=='undefined')ChordTrack.describe(symbol);
          marks.push({start:at,end,symbol,manual:true});
        }catch{warn('已跳过不支持的和弦标记','Skipped an unsupported chord symbol');}
      }
      if(marks.length)result.chords=marks;
    }
    return {project:result,warnings:[...message]};
  }

  function harmonyXml(symbol,offset){
    const match=/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(symbol);
    const part=(name,s)=>'<'+name+'><'+name+'-step>'+s[0]+'</'+name+'-step>'+
      (s[1]?'<'+name+'-alter>'+(s[1]==='#'?1:-1)+'</'+name+'-alter>':'')+'</'+name+'>';
    const inner=match?part('root',match[1])+'<kind text="'+encode(match[2])+'">'+
      (Object.keys(kinds).find(k=>kinds[k]===match[2])||'other')+'</kind>'+(match[3]?part('bass',match[3]):''):
      '<root><root-step text="">C</root-step></root><kind text="N.C.">none</kind>';
    return '<harmony>'+inner+(offset?'<offset>'+offset+'</offset>':'')+'</harmony>';
  }
  const keyXml=key=>'<key><fifths>'+N.fifths(key)+'</fifths><mode>'+(key.endsWith('m')?'minor':'major')+'</mode></key>';
  const pitchXml=(pos,drums)=>{
    const {step,alter,octave}=pos;
    return drums?'<unpitched><display-step>'+step+'</display-step><display-octave>'+octave+'</display-octave></unpitched>':
      '<pitch><step>'+step+'</step>'+(alter?'<alter>'+alter+'</alter>':'')+'<octave>'+octave+'</octave></pitch>';
  };
  const signs=['flat-flat','flat','natural','sharp','double-sharp'];
  const percent=value=>decimal(value*100/90);
  const ties=(tag,entry)=>['stop','start'].filter((v,i)=>i?entry?.to:entry?.from).map(type=>'<'+tag+' type="'+type+'"/>').join('');
  function markTuplets(items){
    let i=0;
    while(i<items.length){
      const t=items[i];
      if(!t.actual){i++;continue;}
      let end=i+1;
      while(end<items.length && end-i<t.actual && items[end].actual===t.actual && items[end].normal===t.normal && items[end].type===t.type)end++;
      if(end-i>1){t.first=true;items[end-1].last=true;}
      i=end;
    }
  }
  function noteXml(line,item,entry,chord,ctx){
    const n=entry?.n,q=n?.notation||{},part=ctx.id(n),drums=ctx.drums;
    const gate=ctx.tick(item.beat+item.duration)-ctx.tick(item.beat);
    let xml=n?'<note dynamics="'+percent(n.velocity)+'"'+(n.release!=null?' end-dynamics="'+percent(n.release)+'"':'')+'>':'<note>';
    if(item.grace)xml+='<grace make-time="'+decimal(ctx.tick(E.keyUp(n)-n.startTime))+'"/>';
    if(chord)xml+='<chord/>';
    if(n){
      const pos=entry.pos;
      xml+=pitchXml(ctx.low?{...pos,octave:pos.octave+1}:pos,drums);
    }else xml+=item.whole?'<rest measure="yes"/>':'<rest/>';
    if(!item.grace)xml+='<duration>'+decimal(Math.max(1e-6,gate))+'</duration>';
    xml+=ties('tie',entry);
    if(n)xml+='<instrument id="'+part+'"/>';
    xml+='<voice>'+encode(line.voice)+'</voice>';
    if(item.type&&!item.approximate)xml+='<type>'+item.type+'</type>'+'<dot/>'.repeat(item.dots||0);
    if(entry?.acc!=null)xml+='<accidental'+(q.courtesy?' cautionary="yes"':'')+'>'+signs[entry.acc+2]+'</accidental>';
    if(item.actual)xml+='<time-modification><actual-notes>'+item.actual+'</actual-notes><normal-notes>'+item.normal+'</normal-notes></time-modification>';
    if(ctx.multi)xml+='<staff>'+line.staff+'</staff>';
    let marks=ties('tied',entry);
    if(q.slurStop&&!entry.to)marks+='<slur type="stop"/>';
    if(q.slurStart&&!entry.from)marks+='<slur type="start"/>';
    if(!chord&&item.first)marks+='<tuplet type="start"/>';
    if(!chord&&item.last)marks+='<tuplet type="stop"/>';
    const arts=['accent','staccato','tenuto'].filter(v=>q[v]&&!entry.from).map(v=>'<'+v+'/>').join('');
    if(arts)marks+='<articulations>'+arts+'</articulations>';
    if(q.fermata&&!entry.to)marks+='<fermata/>';
    if(marks)xml+='<notations>'+marks+'</notations>';
    return xml+'</note>';
  }
  function instrumentXml(inst,channel){
    const [bank,program]=inst.patch.split(':').map(Number);
    return '<midi-instrument id="'+inst.id+'"><midi-channel>'+channel+'</midi-channel><midi-bank>'+
      (clip(bank,0,16383)+1)+'</midi-bank><midi-program>'+(clip(program,0,127)+1)+'</midi-program>'+
      (inst.note!=null?'<midi-unpitched>'+(inst.note+1)+'</midi-unpitched>':'')+'</midi-instrument>';
  }
  function write(project,selection=project.tracks){
    if(!selection.length)invalid();
    const clock=P.clock(project);
    let end=0,total=0;
    for(const t of selection){
      for(const n of t.notes)if(!n.muted){end=Math.max(end,N.release(n));total++;}
      for(const e of t.events)if(e.type==='program')end=Math.max(end,e.beat+1/480);
    }
    end=Math.max(end,project.chords?.at(-1)?.end||0,project.midiEnd||0);
    const bars=N.bars(clock,0,end);
    if(total>120000||bars.length*selection.length>160000)tooLarge();
    const declarations=[],parts=[],div=10080;
    const tick=beat=>decimal(beat*div);
    const harmonies=[];
    for(const [i,c] of (project.chords||[]).entries()){
      harmonies.push({beat:c.start,symbol:c.symbol});
      if(c.end+eps<(project.chords[i+1]?.start??bars.at(-1).end))harmonies.push({beat:c.end,symbol:'N.C.'});
    }
    const changes=(list,bar)=>{
      let k=E.upper(list,bar.start-eps);const out=[];
      while(k<list.length&&list[k].beat<bar.end-eps)out.push(list[k++]);
      return out;
    };
    let size=0;
    for(const [index,t] of selection.entries()){
      const id='P'+(index+1),clefs=N.clefs(t),drums=E.kit(t);
      const notes=t.notes.filter(n=>!n.muted),multi=clefs.length>1;
      const channel=drums?10:t.channel!=null && t.channel!==9?t.channel+1:(index%15+(index%15>=9?2:1));
      const name=encode(t.name||('Track '+(index+1)));
      const instruments=new Map();
      function instrument(patch,note){
        if(!t.fontId && (t.midiSource!=null||t.midiGroup!=null)){
          const [bank,pg]=patch.split(':').map(Number);
          // The notation projection has no per-key XG effect sampler.
          // Keep a playable GM percussion part; SMF and UMP retain the bank.
          if(drums && bank>>7===126)patch='128:0';
          else if(bank===128 || [120,121,127].includes(bank>>7))patch=(drums?'128:':'0:')+pg;
        }
        const key=patch+'|'+note;
        if(!instruments.has(key))instruments.set(key,{id:id+'-I'+(instruments.size+1),patch,note});
        return instruments.get(key);
      }
      const programs=[];
      if(drums)for(const n of notes)instrument(t.patch,n.midiNote);
      if(!drums||!notes.length)instrument(t.patch);
      if(!drums){
        const state=E.state();
        for(const e of t.events){
          E.apply(state,e);
          if(e.type==='program')programs.push({beat:e.beat,inst:instrument(state.bank+':'+state.program)});
        }
      }
      const list=[...instruments.values()];
      const low=!drums&&notes.some(n=>n.midiNote<12);
      if(low && notes.some(n=>n.midiNote>=120))fail('请将极高与极低音分轨','Split extreme pitches into separate tracks');
      const ctx={tick,multi,drums,low,id:n=>{
        if(!n)return '';
        if(drums)return instrument(t.patch,n.midiNote).id;
        return (programs[E.upper(programs,n.startTime)-1]?.inst||list[0]).id;
      }};
      declarations.push('<score-part id="'+id+'"><part-name>'+name+'</part-name>'+
        list.map(a=>'<score-instrument id="'+a.id+'"><instrument-name>'+name+(a.note!=null?' '+a.note:'')+'</instrument-name></score-instrument>').join('')+
        list.map(a=>instrumentXml(a,channel)).join('')+'</score-part>');
      const result=N.measures(t,clock,bars,notes,clefs);
      let previous;
      parts.push('<part id="'+id+'">');
      for(const bar of result){
        const {meter,start,key}=bar;
        let xml='<measure number="'+bar.bar+'"'+(bar.end-bar.start<meter.bar-eps?' implicit="yes"':'')+'>';
        let attrs=!previous?'<divisions>'+div+'</divisions>':'';
        if(key!==previous?.key)attrs+=keyXml(key);
        if(previous?.meter!==meter)attrs+='<time><beats>'+(meter.beatsPerMeasure||4)+'</beats><beat-type>'+meter.denominator+'</beat-type></time>';
        if(!previous){
          if(multi)attrs+='<staves>'+clefs.length+'</staves>';
          for(const [i,c] of clefs.entries()){
            attrs+='<clef'+(multi?' number="'+(i+1)+'"':'')+'><sign>'+c+'</sign>'+
              (c==='percussion'?'':'<line>'+({F:4,G:2,C:3})[c]+'</line>')+'</clef>';
          }
          if(low)attrs+='<transpose><chromatic>0</chromatic><octave-change>-1</octave-change></transpose>';
        }
        if(attrs)xml+='<attributes>'+attrs+'</attributes>';
        // Place key changes at their original measure offsets without moving the first voice.
        for(const event of changes(clock.keys,bar))if(event.beat>start+eps){
          const d='<duration>'+tick(event.beat-start)+'</duration>';
          xml+='<forward>'+d+'</forward><attributes>'+keyXml(event.key)+'</attributes><backup>'+d+'</backup>';
        }
        if(!index){
          for(const event of changes(clock.tempos,bar)){
            const bpm=decimal(event.bpm),offset=tick(event.beat-start);
            xml+='<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+bpm+
              '</per-minute></metronome></direction-type>'+(offset?'<offset>'+offset+'</offset>':'')+'<sound tempo="'+bpm+'"/></direction>';
          }
          for(const c of changes(harmonies,bar))xml+=harmonyXml(c.symbol,tick(c.beat-start));
        }
        for(const {beat,inst} of changes(programs,bar)){
          const offset=tick(beat-start);
          xml+='<sound>'+instrumentXml(inst,channel)+(offset?'<offset>'+offset+'</offset>':'')+'</sound>';
        }
        for(const [i,line] of bar.lanes.entries()){
          if(i)xml+='<backup><duration>'+decimal(tick(bar.end)-tick(start))+'</duration></backup>';
          markTuplets(line.items);
          for(const item of line.items){
            if(!item.entries)xml+=noteXml(line,item,null,false,ctx);
            else for(const [j,e] of item.entries.entries())xml+=noteXml(line,item,e,j>0,ctx);
          }
        }
        xml+='</measure>';
        size+=xml.length;
        if(size>limit-65536)tooLarge();
        parts.push(xml);previous=bar;
      }
      parts.push('</part>');
    }
    return header+'<score-partwise version="4.0"><work><work-title>'+encode(project.title)+'</work-title></work>\n'+
      '<part-list>'+declarations.join('\n')+'</part-list>\n'+parts.join('\n')+'\n</score-partwise>';
  }
  return {read,write,open,archive,media};
})();
if(typeof module!=='undefined')module.exports=MusicXML;
