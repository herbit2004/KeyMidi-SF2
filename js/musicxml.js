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
    // Scores repeat the same short, read-only leaves (step, octave,
    // duration...) thousands of times. Share only leaves with no attributes.
    // Bound both the number of distinct objects and the total parsed work.
    const blank=Object.freeze(Object.create(null)),empty=Object.freeze([]),leaves=new Map();
    let i=0,count=0,objects=0;
    function close(parent,node){
      if(node.attr===blank&&node.children===empty&&node.text.length<=32&&node.name.length<=32){
        const key=node.name+'|'+node.text,cached=leaves.get(key);
        if(cached){parent.children[parent.children.length-1]=cached;return;}
        if(leaves.size<4096)leaves.set(key,node);
      }
      if(++objects>600000)tooLarge();
    }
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
        if(value.trim()||parent.tag==='text'||parent.tag==='words')parent.text+=decode(value);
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
        close(stack.at(-1),parent);
        continue;
      }
      const name=/^[\w.:-]+/.exec(xml.slice(i+1,i+257))?.[0];
      if(!name)invalid();
      i+=name.length+1;
      const node={name,tag:name.slice(name.lastIndexOf(':')+1),attr:blank,text:'',children:empty};
      for(;;){
        attr.lastIndex=i;const a=attr.exec(xml);
        if(!a)break;
        if(node.attr===blank)node.attr=Object.create(null);
        if(a[1] in node.attr)invalid();
        node.attr[a[1]]=decode(a[2]??a[3]);i=attr.lastIndex;
      }
      term.lastIndex=i;const last=term.exec(xml);
      if(!last)invalid();
      i=term.lastIndex;
      if(parent.children===empty)parent.children=[];
      parent.children.push(node);
      if(!last[1])stack.push(node);else close(parent,node);
      if(++count>2000000||stack.length>80)tooLarge();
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
  function harmony(el,shift,key){
    const part=name=>{
      const data=one(el,name),step=value(data,name+'-step'),alter=num(data,name+'-alter');
      if(!/^[A-G]$/.test(step))return '';
      const pitch=shift%12?N.spell(N.pitch({step,alter,octave:4})+Math.round(shift),key):{step,alter};
      return pitch.step+(pitch.alter===-1?'b':pitch.alter===1?'#':'');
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
    if(explicit||st.restored===beat||!st.programs.has(beat)){
      st.programs.set(beat,patch);
      if(beat>=st.programAt){st.programAt=beat;st.heard=patch;}
      if(st.restored===beat)st.restored=undefined;
    }
    if(explicit)st.patch=patch;
  }
  function applyPrograms(st,list){
    // A sound can update an existing ID later in this measure. A note
    // referring to that ID before the offset must still hear its old patch.
    list.sort((a,b)=>a.beat-b.beat||Number(!!b.m)-Number(!!a.m));
    for(const {beat,id,m} of list){
      const inst=st.instruments.get(id);
      if(m){
        const next=program(m,inst?.patch||st.patch);
        if(id)st.instruments.set(id,next);
        switchProgram(st,next.patch,beat,true);
      }else if(inst)switchProgram(st,inst.patch,beat);
    }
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
      if(n.muted)continue;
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
  const pedalNames=new Map([[64,'damper-pedal'],[66,'sostenuto-pedal'],[67,'soft-pedal']]);
  const pedalCC=new Map([...pedalNames].map(([k,name])=>[name,k]));
  const asPercent=v=>decimal(v*100/127);
  function percentCC(v){
    const amount=v==='yes'?100:v==='no'?0:Number(v);
    if(!Number.isFinite(amount))invalid();
    return Math.round(clip(amount,0,100)*127/100);
  }
  function control(st,beat,number,value){
    const event={beat,type:'cc',number,value};
    st.t.events.push(event);
    if(beat>=(st.controls.get(number)?.beat??-1))st.controls.set(number,event);
  }
  function mixer(st,inst,beat){
    if(one(inst,'volume'))control(st,beat,7,percentCC(num(inst,'volume')));
    if(one(inst,'pan')){
      const angle=clip(num(inst,'pan'),-180,180);
      const front=Math.abs(angle)<=90?angle:Math.sign(angle)*180-angle;
      control(st,beat,10,64+Math.round(front*(front<0?64:63)/90));
    }
  }
  function pedals(st,marks,sound,at,written){
    const explicit=new Set();
    for(const [name,cc] of pedalCC)if(sound?.attr[name]!=null){
      const value=percentCC(sound.attr[name]);
      explicit.add(cc);
      if(value&&cc===64&&marks.some(x=>x.attr.type==='change'))control(st,at,cc,0);
      control(st,at,cc,value);
    }
    // The sound attributes are authoritative. In their absence follow
    // the notated pedal line, including a lift and retake at the same beat.
    for(const el of marks){
      const id=el.attr.number||'1',type=el.attr.type;
      if(type==='start'||type==='sostenuto')st.lines.set(id,type==='sostenuto'?66:64);
      const cc=st.lines.get(id)||64;
      if(type==='stop')st.lines.delete(id);
      if(explicit.has(cc))continue;
      if(type==='stop'||type==='change')control(st,written,cc,0);
      if(type==='start'||type==='sostenuto'||type==='change')control(st,written,cc,127);
    }
  }
  function applyLevels(st,levels,pending){
    // Document order can jump back across other voices. Resolve marks
    // by musical position, then by the original order at an equal onset.
    levels.sort((a,b)=>a.beat-b.beat);
    pending.sort((a,b)=>a.startTime-b.startTime);
    let i=0;
    const advance=beat=>{
      while(i<levels.length&&levels[i].beat<=beat+eps){
        const row=levels[i++];
        st.levels.set(row.key,{value:row.value,seq:++st.sequence});
      }
    };
    for(const n of pending){
      advance(n.startTime);
      const {voice,staff}=n.notation;
      let best;
      for(const key of ['0|',staff+'|','0|'+voice,staff+'|'+voice]){
        const row=st.levels.get(key);
        if(row&&(!best||row.seq>best.seq))best=row;
      }
      if(best)n.velocity=best.value;
    }
    advance(Infinity);
  }
  // A single measure route keeps partwise and timewise staves together.
  // Expand bounded, non-nested repeats and numbered endings. Ambiguous
  // or excessive directives retain written order with an explicit warning.
  function route(states,count,warn){
    const written=()=>Array.from({length:count},(_,index)=>({index,pass:1}));
    const fallback=()=>{
      warn('复杂或过长的反复按谱面顺序读取一次','Complex or excessive repeats read once in written order');
      return written();
    };
    const flags=Array.from({length:count},()=>({cost:0}));
    let any=false;
    for(const st of states)for(const [i,bar] of st.bars.entries())if(bar){
      for(const line of all(bar,'barline')){
        const repeat=one(line,'repeat'),ending=one(line,'ending');
        if(!repeat&&!ending)continue;
        any=true;
        if(line.attr.location==='middle')return fallback();
        const left=line.attr.location==='left';
        const begin=i+(left?0:1),end=i-(left?1:0);
        if(repeat){
          if(repeat.attr.direction==='forward'){
            if(!flags[begin])return fallback();
            flags[begin].open=true;
          }else if(repeat.attr.direction==='backward'){
            const passes=Number(repeat.attr.times??2);
            if(!flags[end]||!Number.isInteger(passes)||passes<1||passes>16||
              flags[end].turn&&flags[end].turn!==passes)return fallback();
            flags[end].turn=passes;
          }else return fallback();
        }
        if(ending){
          if(ending.attr.type==='start'){
            const numbers=String(ending.attr.number||'').split(',').map(Number);
            if(!flags[begin]||!numbers.every(n=>Number.isInteger(n)&&n>0&&n<=16))return fallback();
            const mark=flags[begin];
            if(mark.numbers&&mark.numbers.join()!==numbers.join())return fallback();
            mark.numbers=numbers;
          }else if(flags[end])flags[end].stop=true;
          else return fallback();
        }
      }
    }
    if(!any)return written();
    // Budget entire subtrees and repeated state copies, including the
    // case of a large instrument catalogue and many tiny repeat blocks.
    function size(el,seen){
      if(el.tag==='direction')seen.add('d'+value(el,'staff')+'|'+value(el,'voice'));
      if(el.tag==='midi-instrument')seen.add('m'+el.attr.id);
      if(el.tag==='pedal'||el.tag==='transpose')seen.add(el.tag+el.attr.number);
      let n=1;
      for(const child of el.children)n+=size(child,seen);
      return n;
    }
    let snapshot=0,copies=0;
    for(const st of states){
      const seen=new Set();
      for(const [i,bar] of st.bars.entries())if(bar)flags[i].cost+=size(bar,seen);
      snapshot+=8+st.instruments.size+seen.size;
    }
    const out=[];
    let open=-1,from=0,ending=-1,cost=0;
    function push(index,pass=1){
      cost+=flags[index].cost;
      if(cost>600000||(out.length+1)*states.length>160000)return false;
      out.push({index,pass});
      return true;
    }
    for(let i=0;i<count;i++){
      const mark=flags[i];
      if(mark.open){if(open>=0)return fallback();open=i;}
      if(mark.numbers){if(ending>=0)return fallback();ending=i;}
      if(mark.stop&&ending<0)return fallback();
      if(!mark.turn)continue;
      const start=open<0?from:open,stop=ending<0?i+1:ending;
      if(start>=stop)return fallback();
      for(let k=from;k<start;k++)if(!push(k))return fallback();
      let passes=mark.turn,last=i;
      const alternatives=new Map();
      if(ending>=0){
        // A first ending can be shared by passes 1,2. Subsequent
        // contiguous endings are played only on their named pass.
        let k=ending;
        while(k<count&&flags[k].numbers){
          let end=k;
          while(end+1<count&&!flags[end].stop&&!flags[end].turn&&!flags[end+1].numbers&&!flags[end+1].open)end++;
          if(k===ending&&end!==i)return fallback();
          for(const n of flags[k].numbers){
            if(alternatives.has(n))return fallback();
            alternatives.set(n,{start:k,end});
          }
          last=end;k=end+1;
        }
        if(!alternatives.has(1))return fallback();
        passes=Math.max(2,...alternatives.keys());
        for(let n=1;n<passes;n++)if(!alternatives.has(n))return fallback();
      }
      copies+=snapshot*passes;
      if(copies>2000000)return fallback();
      for(let pass=1;pass<=passes;pass++){
        for(let k=start;k<stop;k++){
          if(!push(k,pass))return fallback();
          if(k===start)out.at(-1).turn=pass;
        }
        const tail=alternatives.get(pass);
        if(tail)for(let k=tail.start;k<=tail.end;k++)if(!push(k,pass))return fallback();
      }
      i=last;from=last+1;open=ending=-1;
    }
    if(open>=0||ending>=0)return fallback();
    for(let k=from;k<count;k++)if(!push(k))return fallback();
    return out;
  }
  const activePass=(el,pass)=>!el?.attr['time-only']||el.attr['time-only'].split(',').some(n=>Number(n)===pass);
  // Lyrics use the editor's FF 05 stream. Resolve onsets after grace and
  // attack offsets, and keep extension points out of the text timeline.
  const directionLyric=/^keymidi-lyric-\d+$/;
  function readLyrics(warn){
    const pending=[],encoder=new TextEncoder();
    const place=(beat,n)=>n&&Math.abs(n.startTime-beat)<eps?n:{startTime:beat};
    const simplified=()=>warn('部分歌词排版已简化为文字','Some lyric formatting was reduced to text');
    let bytes=0;
    function add(st,text,anchor,xmlLyric){
      if(!text)return;
      const data=text.length<=65536&&pending.length<100000&&bytes<4194304?encoder.encode(text):null;
      if(!data||data.length>65536||bytes+data.length>4194304){
        warn('已略过超长或过多的歌词','Excess lyrics or oversized syllables were skipped');
        return;
      }
      bytes+=data.length;
      st.t.midiSource=st.source;
      const row={anchor,extensions:[],event:{type:5,source:st.source,data:[...data],xmlLyric}};
      pending.push(row);
      return row;
    }
    function note(st,el,n,beat,pass){
      const staff=clip(num(el,'staff',1),1,2),voice=value(el,'voice','1').slice(0,24);
      const anchor=place(beat,n);
      st.verses??=new Map();
      for(const [i,l] of all(el,'lyric').entries()){
        if(!activePass(l,pass))continue;
        const number=(l.attr.number||String(i+1)).slice(0,64),name=l.attr.name?.slice(0,64);
        const id=JSON.stringify([staff,voice,number]);
        const extend=one(l,'extend'),type=extend?.attr.type;
        const words=l.children.filter(o=>o.tag==='text'||o.tag==='elision');
        const text=words.map(o=>o.text).join('');
        if(!text){
          const prior=st.verses.get(id);
          if(extend&&prior){
            prior.extensions.push(anchor);
            if(type==='stop')st.verses.delete(id);
          }else simplified();
          continue;
        }
        if(words.length>1)simplified();
        const hint={staff,voice,number};
        if(name)hint.name=name;
        if(n)hint.pitch=n.midiNote;
        if(one(l,'syllabic'))hint.syllabic=value(l,'syllabic');
        if(one(l,'end-line'))hint.endLine=true;
        if(one(l,'end-paragraph'))hint.endParagraph=true;
        if(extend)hint.extend=[];
        const row=add(st,text,anchor,hint);
        st.verses.delete(id);
        if(row&&extend&&type!=='stop')st.verses.set(id,row);
      }
    }
    function direction(st,el,marks,beat){
      if(!directionLyric.test(el.attr.id||''))return;
      const words=marks.find(o=>o.tag==='words');
      if(!words)return;
      const hint={};
      if(one(el,'voice'))hint.voice=value(el,'voice').slice(0,24);
      if(one(el,'staff'))hint.staff=clip(num(el,'staff'),1,2);
      add(st,words.text,place(beat),hint);
    }
    function finish(p){
      if(!pending.length)return;
      p.meta??=[];
      for(const {anchor,extensions,event} of pending){
        event.beat=anchor.startTime;
        for(const point of extensions){
          const span=point.startTime-event.beat;
          if(span>eps)event.xmlLyric.extend.push(span);
        }
        p.meta.push(event);
      }
      p.meta.sort(E.compare);
    }
    return {note,direction,finish};
  }
  function remember(st){
    return {div:st.div,shift:st.shift,shifts:new Map(st.shifts),writtenKey:st.writtenKey,patch:st.patch,instruments:new Map(st.instruments),
      heard:st.heard,levels:new Map(st.levels),lines:new Map(st.lines),controls:new Map(st.controls)};
  }
  function rewind(st,saved,beat){
    st.div=saved.div;st.shift=saved.shift;st.shifts=new Map(saved.shifts);st.writtenKey=saved.writtenKey;
    st.patch=saved.patch;st.instruments=new Map(saved.instruments);
    st.verses?.clear();
    st.levels=new Map(saved.levels);st.lines=new Map(saved.lines);
    if(st.heard!==saved.heard){
      st.programs.set(beat,saved.heard);st.heard=saved.heard;
      st.programAt=st.restored=beat;
    }
    for(const [k,last] of st.controls){
      const v=saved.controls.get(k)?.value??(k===7?127:k===10?64:0);
      if(v!==last.value)control(st,beat,k,v);
    }
  }
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const lcm=(a,b)=>a/gcd(a,b)*b;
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
    const states=[],lyrics=readLyrics(warn);
    let count=0;
    for(const [id,bars] of parts){
      const desc=catalog.get(id),instruments=new Map(all(desc,'midi-instrument').map(m=>[m.attr.id,program(m)]));
      const first=instruments.values().next().value||program(null);
      const t=P.track(first.patch,p.tracks.length,{name:value(desc,'part-name').slice(0,64),channel:first.channel});
      p.tracks.push(t);
      const st={t,bars,source:states.length+1,instruments,patch:t.patch,div:1,shift:0,shifts:new Map(),lines:new Map(),levels:new Map(),
        sequence:0,heard:t.patch,programAt:-1,controls:new Map(),ties:new Map(),programs:new Map(),graces:new Map(),offsets:new Map()};
      mixer(st,one(desc,'midi-instrument'),0);
      states.push(st);
      count=Math.max(count,bars.length);
    }
    if(!count)invalid();
    if(count*states.length>160000)tooLarge();
    // All measures and parts share one SMF timebase. A one-division
    // introduction must not quantize later tuplets or another staff.
    let start=0,time={beatsPerMeasure:4,denominator:4},grid=1,inexact=false;
    const include=division=>{
      const next=Number.isInteger(division)?lcm(grid,division):Infinity;
      if(next<=32767)grid=next;else inexact=true;
    };
    // Six successive third-beats should coincide with a pedal at beat 2.
    // Remove floating-point drift only on the source grid. Keep deliberate
    // off-grid timing, including decimal divisions and performance offsets.
    const align=beat=>{
      const exact=Math.round(beat*grid)/grid;
      return Math.abs(exact-beat)<1e-9?exact:beat;
    };
    const keys=new Map(),meters=new Map(),tempos=new Map(),chords=new Map();
    const path=route(states,count,warn),inferred=new Set();
    let saved,tempo=p.bpm,tempoBeat=-1,key=p.key,keyBeat=-1,keyOwner,remaining=path.length,writtenEnd=0;
    for(const {index,pass,turn} of path){
      remaining--;
      let longest=0,implicit=false,resetTempo=false,resetKey=false;
      if(turn===1)saved={time,tempo,key,keyOwner,parts:states.map(remember)};
      if(turn>1){
        if(time.beatsPerMeasure!==saved.time.beatsPerMeasure||time.denominator!==saved.time.denominator){
          time=saved.time;meters.set(start,time);
        }
        if(tempo!==saved.tempo){tempo=saved.tempo;tempoBeat=start;tempos.set(start,tempo);resetTempo=true;}
        keyOwner=saved.keyOwner;
        if(key!==saved.key){key=saved.key;keyBeat=start;keys.set(start,key);resetKey=true;}
        states.forEach((st,n)=>rewind(st,saved.parts[n],start));
      }
      for(const st of states){
        const bar=st.bars[index],t=st.t;
        if(!bar)continue;
        implicit ||= bar.attr.implicit==='yes';
        let cursor=0,last=0;
        const levels=[],pending=[],programs=[];
        for(const el of bar.children){
          const tag=el.tag,where=align(start+cursor);
          if(tag==='attributes'){
            st.div=num(el,'divisions',st.div);
            if(st.div<=0||st.div>1e8)invalid();
            if(one(el,'divisions'))include(st.div);
            const previousShift=st.shifts.get(st.writtenKey?.staff)??st.shift;
            for(const tr of all(el,'transpose')){
              const shift=num(tr,'chromatic')+12*num(tr,'octave-change');
              if(tr.attr.number)st.shifts.set(Number(tr.attr.number),shift);
              else{st.shift=shift;st.shifts.clear();}
            }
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
            // Instrument changes can reuse the preceding written key.
            // Follow the part that supplied the concert key. An explicit
            // signature in any part takes priority at the same beat.
            if(k)st.writtenKey=one(k,'fifths')?{minor:value(k,'mode')==='minor'?1:0,
              fifths:clip(Math.round(num(k,'fifths')),-7,7),staff:Number(k.attr.number)||1}:null;
            const shift=st.shifts.get(st.writtenKey?.staff)??st.shift;
            const derived=!k&&keyOwner===st&&(shift-previousShift)%12!==0;
            if(st.writtenKey&&(k||derived)&&(!keys.has(where)||resetKey&&where===start||k&&inferred.has(where))){
              const {minor}=st.writtenKey;
              let f=st.writtenKey.fifths;
              if(shift%12){
                const options=E.signatures[minor].map((_,i)=>i-7).filter(n=>((n-f)*7-shift)%12===0);
                f=options.sort((a,b)=>Math.abs(a)-Math.abs(b))[0]??f;
              }
              const signature=E.signatures[minor][f+7];
              keys.set(where,signature);
              if(derived)inferred.add(where);else inferred.delete(where);
              if(where>=keyBeat){key=signature;keyBeat=where;keyOwner=st;}
              if(where===start)resetKey=false;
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
            cursor=align(Math.max(cursor,0));
          }else if(tag==='direction'||tag==='sound'){
            const sound=tag==='sound'?el:one(el,'sound');
            if(!activePass(sound,pass))continue;
            if(sound&&['dacapo','dalsegno','tocoda','fine'].some(k=>sound.attr[k]))
              warn('跳转记号未展开','Playback jumps were not expanded');
            const offset=num(el,'offset'),written=align(Math.max(0,where+offset/st.div));
            const audible=one(el,'offset')?.attr.sound==='yes'?offset:0;
            const at=align(Math.max(0,where+num(sound,'offset',audible)/st.div));
            const marks=all(el,'direction-type').flatMap(d=>d.children);
            lyrics.direction(st,el,marks,written);
            const met=marks.find(e=>e.tag==='metronome');
            let bpm=Number(sound?.attr.tempo);
            if(!bpm&&met){
              const i=N.types.indexOf(value(met,'beat-unit'));
              if(i>=0)bpm=parseFloat(value(met,'per-minute'))*4/2**i*(2-1/2**all(met,'beat-unit-dot').length);
            }
            const tempoAt=sound?.attr.tempo!=null?at:written;
            if(bpm>0&&(!tempos.has(tempoAt)||resetTempo&&tempoAt===start)){
              const next=clip(bpm,3.58,6000);
              tempos.set(tempoAt,next);
              if(tempoAt>=tempoBeat){tempo=next;tempoBeat=tempoAt;}
              if(tempoAt===start)resetTempo=false;
            }
            const level=dynamic[marks.find(e=>e.tag==='dynamics')?.children[0]?.tag];
            if(sound?.attr.dynamics!=null||level!=null){
              const explicit=sound?.attr.dynamics!=null;
              levels.push({beat:explicit?at:written,key:num(el,'staff')+'|'+value(el,'voice').slice(0,24),
                value:explicit?vel(sound.attr.dynamics):level});
            }
            pedals(st,marks.filter(e=>e.tag==='pedal'),sound,at,written);
            for(const m of all(sound,'midi-instrument')){
              mixer(st,m,at);
              if(!one(m,'midi-program')&&!one(m,'midi-bank')&&!one(m,'midi-unpitched'))continue;
              programs.push({beat:at,id:m.attr.id,m});
            }
          }else if(tag==='harmony'){
            const shift=st.shifts.get(num(el,'staff',1))??st.shift;
            const symbol=harmony(el,shift,key);
            if(symbol)chords.set(align(Math.max(0,where+num(el,'offset')/st.div)),symbol);
          }else if(tag==='note'){
            const grace=one(el,'grace'),chord=!!one(el,'chord');
            const d=grace?0:num(el,'duration')/st.div;
            if(!grace&&!(d>0))invalid();
            const offset=chord?last:cursor;
            if(!chord){last=cursor;cursor=align(cursor+d);}
            longest=Math.max(longest,align(offset+d));
            if(!activePass(el,pass))continue;
            if(one(el,'rest')){
              if(one(el,'lyric'))lyrics.note(st,el,null,align(start+offset),pass);
              continue;
            }
            const pos=one(el,'pitch'),unpitched=one(el,'unpitched'),id=one(el,'instrument')?.attr.id;
            const begin=align(start+offset),end=align(begin+(grace?.125:d));
            const voice=value(el,'voice','1').slice(0,24),staff=clip(num(el,'staff',1),1,2);
            const q={voice,staff},shift=st.shifts.get(num(el,'staff',1))??st.shift;
            const cue=!!one(el,'cue');
            let midiNote;
            if(pos){
              const spelling={step:value(pos,'step'),octave:num(pos,'octave'),alter:num(pos,'alter')};
              if(!/^[A-G]$/.test(spelling.step)||!Number.isInteger(spelling.octave))invalid();
              midiNote=N.pitch(spelling)+shift;
              if(!Number.isInteger(midiNote))warn('微分音就近取半音','Microtones rounded to semitones');
              if(!shift&&Number.isInteger(midiNote)&&Math.abs(spelling.alter)<=2)Object.assign(q,spelling);

            }else if(unpitched){
              const display={step:value(unpitched,'display-step','C'),octave:num(unpitched,'display-octave',4)};
              const inst=st.instruments.get(id);
              midiNote=inst?.unpitched>=0?inst.unpitched:N.drumPitch(N.degree(display));
              if(!cue&&!t.patch.startsWith('128:')){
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
            const played=all(el,'tie');
            const ties=played.length?played:signs.filter(x=>x.tag==='tied');
            const tie=new Set(ties.filter(o=>activePass(o,pass)).map(o=>o.attr.type));
            const key=voice+'|'+staff+'|'+midiNote,other=voice+'|'+(3-staff)+'|'+midiNote;
            const join=tie.has('stop')||tie.has('continue');
            let n=join?st.ties.get(key):null;
            if(join&&(!n||Math.abs(n.endTime-begin)>=eps)){
              const alt=st.ties.get(other);
              if(alt&&Math.abs(alt.endTime-begin)<eps){n=alt;st.ties.delete(other);}
            }
            if(n&&Math.abs(n.endTime-begin)<eps){
              n.endTime=end;
              if(q.slurStop)n.notation.slurStop=true;
            }else{
              if(pos&&id&&!cue)programs.push({beat:begin,id});
              n={startTime:begin,endTime:end,midiNote,velocity:el.attr.dynamics==null?90:vel(el.attr.dynamics),notation:q};
              if(cue)n.muted=true;
              if(el.attr.dynamics==null)pending.push(n);
              t.notes.push(n);
            }
            if(!cue&&one(el,'lyric'))lyrics.note(st,el,n,begin,pass);
            noteTiming(st,el,n,grace,chord,tie);
            if(el.attr['end-dynamics']!=null)n.release=vel(el.attr['end-dynamics']);
            if(tie.has('start')||tie.has('continue'))st.ties.set(key,n);
            else st.ties.delete(key);
          }
          longest=Math.max(longest,cursor);
        }
        applyPrograms(st,programs);
        applyLevels(st,levels,pending);
      }
      const expected=time.beatsPerMeasure*4/time.denominator;
      // The last explicit rest/forward or an empty measure still takes
      // written time. A short final measure needs no extra meter event.
      writtenEnd=align(start+(longest||expected));
      if(implicit && longest>0 && longest<expected-eps){
        start=align(start+longest);
        // A same-signature point closes the pickup without shifting notes.
        if(remaining)meters.set(start,time);
      }else start=align(start+Math.max(expected,longest));
      if(start>1e7)tooLarge();
    }
    const standard=lcm(grid,480);
    p.ppq=inexact?Math.floor(32767/grid)*grid:standard<=32767?standard:grid;
    if(inexact)warn('部分时值将按 MIDI 精度取整','Some times require MIDI rounding');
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
    lyrics.finish(p);
    let lastPlayed=0;
    for(const {t} of states){
      for(const n of t.notes)lastPlayed=Math.max(lastPlayed,n.endTime);
      for(const e of t.events)lastPlayed=Math.max(lastPlayed,e.beat);
    }
    if(writtenEnd>lastPlayed+eps)p.midiEnd=writtenEnd;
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
    if(n&&!entry.from&&ctx.lyrics?.has(n))xml+=ctx.lyrics.get(n).join('');
    return xml+'</note>';
  }
  function instrumentXml(inst,channel){
    const [bank,program]=inst.patch.split(':').map(Number);
    return '<midi-instrument id="'+inst.id+'">'+(channel?'<midi-channel>'+channel+'</midi-channel>':'')+'<midi-bank>'+
      (clip(bank,0,16383)+1)+'</midi-bank><midi-program>'+(clip(program,0,127)+1)+'</midi-program>'+
      (inst.note!=null?'<midi-unpitched>'+(inst.note+1)+'</midi-unpitched>':'')+'</midi-instrument>';
  }
  const writtenControl=e=>e.type==='cc'&&(pedalNames.has(e.number)||e.number===7||e.number===10);
  function controlsXml(events,bar,ctx,lines,list,programs){
    let xml='';
    for(const e of events){
      const {beat,number:k,value:v}=e,offset=ctx.tick(beat-bar.start);
      const name=pedalNames.get(k);
      const at=offset?'<offset>'+offset+'</offset>':'';
      if(name){
        const value=v===0?'no':v===127?'yes':asPercent(v);
        const attr=' '+name+'="'+value+'"';
        if(k!==67&&lines.has(k)!==(v>=64)){
          if(v>=64)lines.add(k);else lines.delete(k);
          const type=v<64?'stop':k===66?'sostenuto':'start';
          xml+='<direction placement="below"><direction-type><pedal type="'+type+'" line="yes" number="'+
            (k===66?2:1)+'"/></direction-type>'+(offset?'<offset sound="yes">'+offset+'</offset>':'')+
            '<sound'+attr+'/></direction>';
        }else xml+='<sound'+attr+'>'+at+'</sound>';
      }else{
        const inst=programs[E.upper(programs,beat)-1]?.inst||list[0];
        const mix=k===7?'<volume>'+asPercent(v)+'</volume>':
          '<pan>'+decimal((v-64)*90/(v<64?64:63))+'</pan>';
        xml+='<sound><midi-instrument id="'+inst.id+'">'+mix+'</midi-instrument>'+at+'</sound>';
      }
    }
    return xml;
  }
  // Hidden source tracks can own the only program or pedal stream for
  // a selected part. Transfer each omitted event just once per channel.
  function scoreEvents(project,selection){
    const tracks=new Set(selection),owners=new Map(),extra=new Map();
    for(const t of selection)if(t.channel!=null&&!owners.has(E.channelKey(t)))owners.set(E.channelKey(t),t);
    for(const t of project.tracks){
      if(tracks.has(t)||t.channel==null)continue;
      const target=owners.get(E.channelKey(t));
      if(!target)continue;
      for(const e of t.events)if(writtenControl(e)||e.type==='program'||(e.type==='cc'&&(e.number===0||e.number===32||e.number===121))){
        if(!extra.has(target))extra.set(target,[]);
        extra.get(target).push(e);
      }
    }
    const out=new Map(selection.map(t=>[t,extra.has(t)?t.events.concat(extra.get(t)).sort(E.compare):t.events]));
    // A Reset All Controllers on a different part still lifts these
    // pedals. Project only its sounding effect, leaving CC7/10 intact.
    const reset=e=>e.type==='cc'&&e.number===121;
    if(!selection.some(t=>out.get(t).some(reset)))return out;
    const groups=new Map(),lifts=new Map();
    for(const [t,events] of out){
      const key=E.channelKey(t);
      if(!groups.has(key))groups.set(key,[]);
      for(const e of events)if(reset(e)||e.type==='cc'&&pedalNames.has(e.number))groups.get(key).push(e);
    }
    for(const events of groups.values()){
      const down=new Set();
      for(const e of events.sort(E.compare)){
        if(reset(e)){
          if(down.size)lifts.set(e,[...down].map(number=>({...e,number,value:0})));
          down.clear();
        }else if(e.value)down.add(e.number);
        else down.delete(e.number);
      }
    }
    for(const [t,events] of out)if(events.some(reset))out.set(t,events.flatMap(e=>lifts.get(e)||e));
    return out;
  }
  // Project lyric edits into MusicXML without altering FF 05 text, source
  // ownership or timing. Unattached text uses a standard direction at its
  // own offset, with a private ID prefix for lossless timestamp recovery.
  function writeLyrics(project,selection){
    if(!project.meta?.length)return;
    const lyrics=local?require('./lyrics'):MidiLyrics;
    const rows=lyrics.get(project).sort(E.compare);
    if(!rows.length)return;
    const heads=new Map(),marks=new Map(),sources=new Map(),anchors=new Map();
    // MIDI lyric associations may name a source, port, channel prefix
    // or a combination of them. Keep a global lyric available to any part.
    const route=e=>[e.source,e.midiPort??(e.midiPrefix!=null?0:null),e.midiPrefix].join('|');
    const tracks=selection.slice().sort((a,b)=>Number(E.kit(a))-Number(E.kit(b)));
    const stamp=beat=>Math.round(beat*1e6);
    const scope=(source,q)=>JSON.stringify([source,q?.staff||1,q?.voice||'1']);
    const needed=new Set(),scoped=new Map();
    for(const e of rows){
      const id=route(e);
      scoped.set(id,scoped.get(id)||!!e.xmlLyric?.voice);
      needed.add(stamp(e.beat));
      for(const span of e.xmlLyric?.extend||[])needed.add(stamp(e.beat+span));
    }
    const keep=(key,hit)=>{if(!anchors.has(key))anchors.set(key,hit);};
    for(const t of tracks){
      const routes=[];
      for(const s of t.midiSource==null?[null]:[null,t.midiSource])
        for(const p of [null,t.midiPort||0])for(const c of t.channel==null?[null]:[null,t.channel]){
          const id=[s,p,c].join('|');
          if(!scoped.has(id))continue;
          if(!sources.has(id))sources.set(id,t);
          routes.push(id);
        }
      if(!routes.length)continue;
      for(const n of t.notes)if(!n.muted&&needed.has(stamp(n.startTime))){
        const key=stamp(n.startTime)+'/',hit={t,n};
        for(const id of routes){
          keep(key+id,hit);
          if(!scoped.get(id))continue;
          const lane=key+scope(id,n.notation);
          keep(lane,hit);keep(lane+'/'+n.midiNote,hit);
        }
      }
    }
    const text=s=>encode(s).replace(/\r/g,'&#13;');
    let count=0,end=0;
    const attach=(n,xml)=>{
      if(!heads.has(n))heads.set(n,[]);
      heads.get(n).push(xml);
    };
    for(const e of rows){
      const source=route(e),home=sources.get(source),x=e.xmlLyric||{};
      if(!home&&selection.length<project.tracks.length)continue;
      const body=text(lyrics.body(e));
      if(!body)continue;
      end=Math.max(end,e.beat);
      const base=stamp(e.beat)+'/'+source;
      const lane='/'+scope(source,x);
      // A deleted vocal onset may coincide with another voice. Keep
      // that syllable at its own timestamp instead of moving it between parts.
      const hit=home&&x.voice?anchors.get(stamp(e.beat)+lane+'/'+x.pitch)||anchors.get(stamp(e.beat)+lane):anchors.get(base);
      if(!hit){
        const t=home||tracks[0];
        if(!marks.has(t))marks.set(t,[]);
        marks.get(t).push({beat:e.beat,body,id:++count,voice:x.voice,staff:x.staff});
        continue;
      }
      const {t,n}=hit;
      const number=x.number||String((heads.get(n)?.length||0)+1);
      const prefix='<lyric number="'+encode(number)+'"'+(x.name?' name="'+encode(x.name)+'"':'')+'>';
      let xml=prefix+(x.syllabic?'<syllabic>'+encode(x.syllabic)+'</syllabic>':'')+'<text>'+body+'</text>';
      if(x.extend){
        const points=[];
        for(const span of x.extend){
          const target=anchors.get(stamp(e.beat+span)+lane);
          if(target?.t===t&&target.n!==n&&target.n!==points.at(-1))points.push(target.n);
        }
        xml+=points.length?'<extend type="start"/>':'<extend/>';
        for(const point of points)attach(point,prefix+'<extend type="'+(point===points.at(-1)?'stop':'continue')+'"/></lyric>');
      }
      if(x.endLine)xml+='<end-line/>';
      if(x.endParagraph)xml+='<end-paragraph/>';
      attach(n,xml+'</lyric>');
    }
    return {heads,marks,end};
  }
  function lyricDirection(e,offset,multi){
    return '<direction placement="below" id="keymidi-lyric-'+e.id+'"><direction-type><words>'+
      e.body+'</words></direction-type>'+(offset?'<offset>'+offset+'</offset>':'')+
      (e.voice?'<voice>'+encode(e.voice)+'</voice>':'')+(multi&&e.staff?'<staff>'+e.staff+'</staff>':'')+'</direction>';
  }
  function write(project,selection=project.tracks){
    if(!selection.length)invalid();
    const clock=P.clock(project),events=scoreEvents(project,selection);
    const lyrics=writeLyrics(project,selection);
    let end=lyrics?.end||0,total=0;
    for(const t of selection){
      if(t.midiEnd!=null)end=Math.max(end,t.midiEnd);
      for(const n of t.notes)if(!n.muted){end=Math.max(end,N.release(n));total++;}
      for(const e of events.get(t)){
        if(e.type==='program')end=Math.max(end,e.beat+1/480);
        if(writtenControl(e))end=Math.max(end,e.beat);
      }
    }
    end=Math.max(end,project.chords?.at(-1)?.end||0,project.midiEnd||0);
    const bars=N.bars(clock,0,end);
    // Keep the actual ending, including partial EOT rests, on exchange.
    if(end>bars.at(-1).start+eps&&end<bars.at(-1).end-eps)bars.at(-1).end=end;
    if(total>120000||bars.length*selection.length>160000)tooLarge();
    const source=project.ppq||480;
    // Reserve explicit melodic channels first. If more than 15 are
    // needed leave the optional channel unset, avoiding false sharing.
    const reserved=new Set(selection.map(t=>t.channel));
    const free=Array.from({length:16},(_,i)=>i).filter(i=>i!==9&&!reserved.has(i));
    const declarations=[],parts=[],div=Math.max(1,Math.floor(10080/source))*source;
    const tick=beat=>decimal(beat*div);
    const harmonies=[];
    for(const [i,c] of (project.chords||[]).entries()){
      harmonies.push({beat:c.start,symbol:c.symbol});
      if(c.end+eps<(project.chords[i+1]?.start??bars.at(-1).end))harmonies.push({beat:c.end,symbol:'N.C.'});
    }
    const changes=(list,bar,includeEnd=false)=>{
      let k=E.upper(list,bar.start-eps);const out=[];
      while(k<list.length&&list[k].beat<bar.end+(includeEnd?eps:-eps))out.push(list[k++]);
      return out;
    };
    let size=0;
    for(const [index,t] of selection.entries()){
      const id='P'+(index+1),clefs=N.clefs(t),drums=E.kit(t);
      const notes=t.notes.filter(n=>!n.muted),multi=clefs.length>1;
      const ch=drums?9:t.channel!=null&&t.channel!==9?t.channel:free.shift();
      const channel=ch==null?null:ch+1;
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
      const programs=[],mix=events.get(t).filter(writtenControl).sort(E.compare),lines=new Set();
      if(drums)for(const n of notes)instrument(t.patch,n.midiNote);
      if(!drums||!notes.length)instrument(t.patch);
      if(!drums){
        const state=E.state();
        for(const e of events.get(t)){
          E.apply(state,e);
          if(e.type==='program')programs.push({beat:e.beat,inst:instrument(state.bank+':'+state.program)});
        }
      }
      const list=[...instruments.values()];
      const low=!drums&&notes.some(n=>n.midiNote<12);
      if(low && notes.some(n=>n.midiNote>=120))fail('请将极高与极低音分轨','Split extreme pitches into separate tracks');
      const words=lyrics?.marks.get(t);
      const ctx={tick,multi,drums,low,lyrics:lyrics?.heads,id:n=>{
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
              '</per-minute></metronome></direction-type>'+(offset?'<offset sound="yes">'+offset+'</offset>':'')+'<sound tempo="'+bpm+'"/></direction>';
          }
          for(const c of changes(harmonies,bar))xml+=harmonyXml(c.symbol,tick(c.beat-start));
        }
        for(const {beat,inst} of changes(programs,bar)){
          const offset=tick(beat-start);
          xml+='<sound>'+instrumentXml(inst,channel)+(offset?'<offset>'+offset+'</offset>':'')+'</sound>';
        }
        if(words)for(const e of changes(words,bar,bar===result.at(-1)))xml+=lyricDirection(e,tick(e.beat-start),multi);
        xml+=controlsXml(changes(mix,bar,bar===result.at(-1)),bar,ctx,lines,list,programs);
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
    const xml=header+'<score-partwise version="4.0"><work><work-title>'+encode(project.title)+'</work-title></work>\n'+
      '<part-list>'+declarations.join('\n')+'</part-list>\n'+parts.join('\n')+'\n</score-partwise>';
    // Byte limits apply to non-ASCII lyrics and part names as well. Leave
    // enough space for the uncompressed MXL container on a later reopen.
    if(xml.length>(limit-4096)/3&&new TextEncoder().encode(xml).length>limit-4096)tooLarge();
    return xml;
  }
  return {read,write,open,archive,media};
})();
if(typeof module!=='undefined')module.exports=MusicXML;
