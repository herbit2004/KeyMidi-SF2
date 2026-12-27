'use strict';

// Inputs are MIDI note numbers, not a spectral guess. Retain the lowest
// pitch as bass; ignore duplicated octave doublings for chord detection.
const Harmony=(()=>{
  const E=typeof module!=='undefined'?require('./events'):MidiEvents;
  const cache=new Map();
  const midiName=(pitch,key='C')=>Tonal.Midi.midiToNoteName(pitch,{sharps:/^(G|D|A|E|B|F#|C#|Em|Bm|F#m|C#m|G#m|D#m|A#m)$/.test(key)});
  const pretty=s=>s.replace(/^([A-G][#b]?)M(?=\/|$)/,'$1');
  function identify(notes,key='C'){
    const pitches=[...new Set(notes)].sort((a,b)=>a-b);
    const unique=[],seen=new Set();
    for(const pitch of pitches){
      if(!seen.has(pitch%12)){seen.add(pitch%12);unique.push(pitch);}
    }
    const names=unique.map(n=>midiName(n,key));
    if(unique.length<3)return {kind:unique.length===0?'empty':unique.length===1?'note':'partial',names,items:[]};
    const id=names.join(' ');
    if(cache.has(id))return cache.get(id);
    const items=Tonal.Chord.detect(names).map(symbol=>{
      const chord=Tonal.Chord.get(symbol);
      return {symbol:pretty(symbol), tonic:chord.tonic, type:chord.type, notes:chord.notes,inversion:(chord.rootDegree||1)-1,
        incomplete:/no[35]|omit/i.test(symbol), uncommon:!chord.type || chord.type==='minor augmented'};
    });
    items.sort((a,b)=>Number(a.uncommon)-Number(b.uncommon));
    const kind=!items.length?'unknown':items.every(i=>i.incomplete)?'partial':
      items.filter(i=>!i.uncommon).length>1 || items.every(i=>i.uncommon)?'ambiguous':'match';
    const answer={kind,names,items};
    if(cache.size>=256)cache.delete(cache.keys().next().value);
    cache.set(id,answer);
    return answer;
  }
  function description(item){
    const names={'major':'大三和弦','minor':'小三和弦','diminished':'减三和弦','augmented':'增三和弦',
      'major seventh':'大七和弦','minor seventh':'小七和弦','dominant seventh':'属七和弦','sixth':'大六和弦',
      'diminished seventh':'减七和弦','half-diminished':'半减七和弦','suspended second':'挂二和弦','suspended fourth':'挂四和弦'};
    const inversion=['','第一转位','第二转位','第三转位'][item.inversion];
    return [names[item.type] || item.type,inversion].filter(Boolean).join(' · ');
  }
  function sources(live,playing,selected,owners){
    const pitched=t=>t && !E.kit(t) && t.level>0;
    const held=[],down=[],play=[],sel=[];
    // Keep note editing and keyboard highlights in input coordinates, while
    // the suggestion panel names the pitch after each strip's semitone shift.
    const pitch=(t,n)=>n+(t.transpose||0);
    for(const k of live)if(pitched(k.track)) (k.held?held:down).push(k.soundingPitch??pitch(k.track,k.pitch));
    for(const e of playing)if(pitched(e.t))play.push(e.soundingPitch??pitch(e.t,e.n.midiNote));
    let first=0,last=Infinity;
    for(const n of selected){
      const t=owners.get(n);
      if(!pitched(t) || n.muted || n.velocity===0)continue;
      const value=pitch(t,n.midiNote);
      if(value<0 || value>127)continue;
      first=Math.max(first,n.startTime);
      last=Math.min(last,n.endTime);
      sel.push(value);
    }
    const disjoint=sel.length>1 && last<=first;
    return {down,held,play,sel:disjoint?[]:sel,disjoint};
  }
  function analyze(src,key){
    const cases=[];
    const add=(label,notes)=>{if(notes.length)cases.push({label,...identify(notes,key)});};
    if(src.held.length){
      const together=[...src.down,...src.held];
      if(new Set(src.down.map(n=>n%12)).size>=3){
        add('演奏',src.down);
        add('含延音',together);
      }else{
        add('含延音',together);
        add('按键',src.down);
      }
    }else add('演奏',src.down);
    add('回放',src.play);
    add('选区',src.sel);
    if(src.disjoint)cases.push({label:'选区',kind:'disjoint',items:[],names:[]});
    return cases;
  }
  function headline(info){
    if(!info)return '—';
    const {items,kind,names}=info;
    if(kind==='disjoint')return '未同时发声';
    if(kind==='partial')return items.length===1?items[0].symbol.replace(/no5/,'(省5)')+' ?':'音不全';
    if(kind==='note')return names[0];
    if(kind==='unknown')return '待确认';
    if(kind==='ambiguous')return items.length>1?items.slice(0,2).map(i=>i.symbol).join(' · '):items[0].symbol+' ?';
    return items[0]?.symbol || '—';
  }
  // Suggestions are diatonic options, not prediction scores. Only make a
  // context-dependent choice for a complete, unambiguous chord in this key.
  function optionsFor(key,info){
    const minor=key.endsWith('m');
    const scale=minor?Tonal.Key.minorKey(key.slice(0,-1)).natural:Tonal.Key.majorKey(key);
    if(!scale.triads.length)return {contextual:false,options:[]};
    const chosen=info?.kind==='match'?info.items[0]:null;
    const chromas=scale.scale.map(n=>Tonal.Note.chroma(n));
    const fits=chosen && chosen.notes.every(n=>chromas.includes(Tonal.Note.chroma(n)));
    const degree=fits?chromas.indexOf(Tonal.Note.chroma(chosen.tonic)):-1;
    const majorMoves=[[3,5,1],[4,6,3],[5,3,1],[4,0,1],[0,5,3],[1,3,4],[0,2,5]];
    const minorMoves=[[3,5,6],[4,0,3],[5,6,3],[4,0,6],[0,5,3],[6,3,2],[0,2,5]];
    const steps=degree<0?[0,3,4]:(minor?minorMoves:majorMoves)[degree];
    const options=Array.from(steps,i=>{
      const name=scale.triads[i];
      const pcs=Array.from(Tonal.Chord.get(name).notes,n=>Tonal.Note.chroma(n));
      let root=60+pcs[0];if(root>65)root-=12;
      return {name,pitches:pcs.map(pc=>root+(pc-pcs[0]+12)%12)};
    });
    return {contextual:degree>=0,options};
  }
  function inputNotes(voicing,track){
    const shift=E.kit(track)?0:track.transpose||0;
    return voicing.pitches.map(n=>n-shift);
  }
  return {identify,analyze,headline,description,optionsFor,sources,midiName,inputNotes};
})();
if(typeof module!=='undefined')module.exports=Harmony;
