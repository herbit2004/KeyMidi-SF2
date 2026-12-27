'use strict';
// Source scores and the stock SF2 are read only. No music files are written.
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const load=name=>require(path.join(root,'js',name));
const read=name=>fs.readFileSync(path.join(root,name));
const P=global.Project=load('project'),M=global.Midi=load('midi'),E=P.events;
const Session=load('session'),Book=load('songbook'),Region=load('midi-region'),SF=load('sf2'),SFMod=load('sf-mod');
const bound=global.bound=(x,a,b)=>Math.max(a,Math.min(x,b));
const Sampler=vm.runInNewContext(fs.readFileSync(path.join(root,'js/audio.js'),'utf8')+'\nSampler',
  {Project:P,MidiEvents:E,SFMod,bound,clearTimeout,setTimeout,performance,console});
let stock;
function studio(p){
  if(!stock){
    stock=new SF(new Uint8Array(read('assets/TimGM6mb.sf2')).buffer);
    stock.id='builtin';
  }
  const audio=new Sampler();
  audio.font=audio.builtin=stock;audio.banks.set(stock.id,stock);
  return new Session(audio,()=>{},m=>{throw Error(m);},p);
}
async function *libraries(){
  const {rows,errors}=Book.manifest(JSON.parse(read('songs/index.json')));
  if(errors.length)throw Error('Manifest');
  const book=Book.shelf(async f=>/\.json$/i.test(f)?JSON.parse(read('songs/'+f)):new Uint8Array(read('songs/'+f)).buffer);
  for(const row of rows){
    const {project}=await book.copy(row);
    yield {id:row.id,session:studio(project),project};
  }
}

// Decode SMF independently of the editor. No MIDI or audio is saved.
const assert=require('node:assert/strict');
const round=n=>Math.round(n*1e5)/1e5;
const norm=x=>Math.max(0,Math.min(127,Math.round(x)));
const levelDb=x=>20*Math.log10(Math.max(1e-9,x));
function wire(data){
  const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
  assert.equal(b.toString('ascii',0,4),'MThd');
  const fmt=b.readUInt16BE(8),count=b.readUInt16BE(10),ppq=b.readUInt16BE(12);
  assert((fmt===0||fmt===1)&&ppq>0&&ppq<32768);
  const events=[],tempos=[],meters=[];
  let i=8+b.readUInt32BE(4);
  const take=()=>{assert(i<b.length);return b[i++];};
  function vlq(){
    let n=0;
    for(let j=0;j<4;j++){
      const octet=take();n=n*128+(octet&127);
      if(octet<128)return n;
    }
    throw Error('Invalid variable-length quantity');
  }
  for(let tr=0;tr<count;tr++){
    assert.equal(b.toString('ascii',i,i+4),'MTrk');
    const stop=i+8+b.readUInt32BE(i+4);i+=8;
    let status=0,tick=0,eot=false;
    while(i<stop){
      assert(!eot);tick+=vlq();
      if(b[i]>=128)status=take();
      assert(status>=128);
      if(status===255){
        const type=take(),size=vlq();
        if(type===81)tempos.push([tick,b.readUIntBE(i,3)]);
        if(type===88)meters.push([tick,b[i],1<<b[i+1]]);
        if(type===47)eot=true;
        i+=size;status=0;
      }else if(status===240||status===247){const n=vlq();i+=n;status=0;}
      else{
        const command=status>>4,ch=status&15;
        const a=take(),c=command===12||command===13?-1:take();
        assert(a<128&&c<128);
        events.push([tick,ch,command,a,c]);
      }
    }
    assert.equal(i,stop);assert(eot);
  }
  assert.equal(i,b.length);
  return {fmt,ppq,count,events,tempos,meters};
}
function difference(a,b){
  const tally=new Map();
  for(const event of a){const k=event.join('/');tally.set(k,(tally.get(k)||0)+1);}
  for(const event of b){const k=event.join('/');tally.set(k,(tally.get(k)||0)-1);}
  let plus=0,minus=0;
  for(const n of tally.values())if(n>0)minus+=n;else plus-=n;
  return Math.max(plus,minus);
}
const tick=(p,beat)=>Math.round(p.ppq*beat);
function scales(t,level,factor=1){
  const cc=new Map();
  if(level!==1||factor!==1)cc.set(7,[127,v=>v*Math.sqrt(level)*factor]);
  if(t.pan)cc.set(10,[64,v=>v+t.pan*(t.pan<0?64:63)]);
  if(t.roomSend)cc.set(91,[0,v=>v+127*t.roomSend]);
  if(t.chorusSend)cc.set(93,[0,v=>v+127*t.chorusSend]);
  return cc;
}
function expected(s,factor=1){
  const p=s.p,mix=P.folders.mix(p),events=[],channelSet=new Set();
  const tempos=[{beat:0,bpm:p.bpm},...p.tempos].map(e=>[tick(p,e.beat),Math.round(60000000/e.bpm)]);
  const meters=[{...p,beat:0},...p.meters].map(e=>[tick(p,e.beat),e.beatsPerMeasure,e.denominator]);
  const limits={};
  for(const t of p.tracks){
    const ch=t.channel;
    assert(Number.isInteger(ch)&&!channelSet.has(ch),'This audit expects authored stock projects with explicit unique channels');
    channelSet.add(ch);
    assert(!t.mpe&&!t.umpControls?.length&&!t.notes.some(n=>n.expression));
    assert(!t.events.some(e=>e.type==='program'&&e.beat===0));
    const [bank,pc]=t.patch.split(':').map(Number),raw=bank===128&&ch===9?0:bank;
    events.push([0,ch,11,0,raw>>7],[0,ch,11,32,raw&127],[0,ch,12,pc,-1]);
    if(t.detune){
      // Independent expectation for the authored, single-parameter tracks in the shelf.
      const value=Math.round(8192+8192*t.detune/100);
      assert(value>=0&&value<=16383,t.name+' fine tuning range');
      for(const [k,v] of [[101,0],[100,1],[6,value>>7],[38,value&127],[101,127],[100,127]])events.push([0,ch,11,k,v]);
    }
    const cc=scales(t,mix.level(t),factor);
    const control=(at,num,value)=>{
      const v=cc.has(num)?cc.get(num)[1](value):value;
      if(norm(v)!==Math.round(v))limits[num]=(limits[num]||0)+1;
      events.push([at,ch,11,num,norm(v)]);
    };
    for(const [num,[value]] of cc)
      if(!t.events.some(e=>e.type==='cc'&&e.number===num&&e.beat===0))control(0,num,value);
    for(const e of t.events){
      const at=tick(p,e.beat);
      if(e.type==='cc')control(at,e.number,e.value);
      else if(e.type==='program')events.push([at,ch,12,e.value,-1]);
      else if(e.type==='bend')events.push([at,ch,14,(e.value+8192)&127,(e.value+8192)>>7]);
      else throw Error('Unknown event '+e.type);
    }
    for(const n of t.notes){
      if(n.muted||n.velocity<=0)continue;
      const key=n.midiNote+(t.transpose||0),at=tick(p,n.startTime),off=Math.max(at+1,tick(p,E.keyUp(n)));
      assert(key>=0&&key<=127);
      events.push([at,ch,9,key,Math.round(n.velocity)],[off,ch,8,key,n.release||0]);
    }
  }
  return {events,tempos,meters,limits};
}
const ccKeys=[1,6,7,10,11,38,64,66,67,74,91,93,100,101];
const ccDefault={7:127,10:64,11:127,74:64};
function played(s,t,n,key,patch,state,scale){
  const file=s.audio.bankFor(patch,t),preset=file?.index.get(patch);
  const matches=preset&&file.match(preset,key,n.velocity);
  if(!matches?.length)throw Error('Missing preset region for '+t.channel+' / '+patch);
  return matches.map(region=>{
    const k=region.fixedKey>=0?region.fixedKey:key,v=region.fixedVel>=0?region.fixedVel:n.velocity;
    const cb=SFMod.evaluate(region,state,k,v,n.midiNote)[48];
    const amp=cb>=960?0:10**(-Math.max(-120,Math.min(1440,cb))/200)*(state.cc[67]>=64?.68:1);
    return {sample:region.sample.index,amp:amp*scale};
  });
}
function notes(s,factor=1){
  const p=s.p,mix=P.folders.mix(p),rows=[];
  for(const t of p.tracks){
    const lane=s.automation.lanes.get(t);
    const level=mix.level(t);
    const cc=scales(t,level,factor);
    for(const n of t.notes){
      if(n.muted||n.velocity<=0)continue;
      const start=n.startTime,base=lane.at(start,n.onOrder),pitch=n.midiNote+(t.transpose||0),patch=s.resolve(t,base,pitch);
      const kit=E.kit(t,patch,base.program!=null),ch=t.channel;
      const values={};
      for(const num of ccKeys){
        const value=base.cc[num]??ccDefault[num]??0;
        values[num]=cc.has(num)?norm(cc.get(num)[1](value)):value;
      }
      if(t.detune){
        const value=Math.round(8192+8192*t.detune/100);
        for(const [num,v] of [[6,value>>7],[38,value&127],[100,127],[101,127]])
          if(base.cc[num]==null)values[num]=v;
      }
      const v=base.cc[7]??127,expr=base.cc[11]??127;
      const gain=level*((v/127)*(expr/127)*factor)**2;
      const off=E.keyUp(n),end=lane.soundingEnd(n);
      const voices=played(s,t,n,pitch,patch,base,level*factor*factor);
      rows.push({ch,pitch,patch,kit,voices,velocity:Math.round(n.velocity),release:n.release||0,
        at:tick(p,start),off:Math.max(tick(p,start)+1,tick(p,off)),end:tick(p,end),
        atSec:s.timing.seconds(start),upSec:s.timing.seconds(off),endSec:s.timing.seconds(end),
        values,bend:base.bend,range:base.range,coarse:base.coarse,fine:base.fine,gain,detune:t.detune||0});
    }
  }
  rows.sort((a,b)=>a.ch-b.ch||a.at-b.at||a.pitch-b.pitch||a.velocity-b.velocity||a.off-b.off||a.release-b.release);
  return rows;
}
function compareNotes(a,b){
  const changes={},maxima={},errors={},counts={};
  let head=0,extra=0;
  const deviation=(k,delta)=>{maxima[k]=Math.max(maxima[k]||0,Math.abs(delta));};
  const plus=k=>changes[k]=(changes[k]||0)+1;
  const key=x=>[x.ch,x.at,x.pitch,x.velocity].join('/');
  const map=new Map();
  for(const n of b){const k=key(n);if(!map.has(k))map.set(k,[]);map.get(k).push(n);}
  for(const x of a){
    const y=map.get(key(x))?.shift();
    if(!y){head++;continue;}
    const tuneDelta=(x.coarse-y.coarse)*100+x.fine+x.detune-y.fine-y.detune;
    deviation('pitchCents',tuneDelta);
    if(Math.abs(tuneDelta)>.01221)plus('tuning');
    for(const prop of ['patch','kit','off','end','release','bend','range']){
      if(x[prop]!==y[prop])plus(prop);
    }
    for(const k of ccKeys)if(x.values[k]!==y.values[k])plus('cc'+k);
    if(x.voices.length!==y.voices.length||x.voices.some((v,i)=>v.sample!==y.voices[i].sample))plus('regions');
    else for(const [i,v] of x.voices.entries()){
      const other=y.voices[i].amp;
      if(other&&v.amp){
        const db=levelDb(other/v.amp);
        deviation('modulationDb',db);
        if(Math.abs(db)>1)plus('layersOver1dB');
      }else if(other!==v.amp)plus('lostLayer');
    }
    for(const prop of ['off','end'])deviation(prop+'Ticks',x[prop]-y[prop]);
    for(const prop of ['atSec','upSec','endSec'])deviation(prop+'Ms',1000*(x[prop]-y[prop]));
    if(x.gain>0&&y.gain>0){
      const d=levelDb(y.gain/x.gain);
      deviation('volumeDb',d);
      if(Math.abs(d)>1)plus('volumeOver1dB');
      if(Math.abs(d)>3)plus('volumeOver3dB');
      errors[x.ch]=(errors[x.ch]||0)+d;
      counts[x.ch]=(counts[x.ch]||0)+1;
    }else if(x.gain!==y.gain)plus('silenced');
  }
  for(const list of map.values())extra+=list.length;
  const mean=Object.fromEntries(Object.entries(errors).map(([k,v])=>[k,round(v/counts[k])]));
  const gains=Object.values(mean);
  const spread=gains.length?round(Math.max(...gains)-Math.min(...gains)):0;
  for(const k of Object.keys(maxima))maxima[k]=round(maxima[k]);
  return {head,extra,changes,maxima,mean,spread};
}
function laneOrder(a,b){
  const series=events=>{
    const indexed=new Map();
    return events.filter(r=>r[2]>=11).map(r=>{
      const key=r[1]+'/'+r[2]+'/'+(r[2]===11?r[3]:'');
      indexed.set(key,(indexed.get(key)||0)+1);
      return [indexed.get(key),...r];
    });
  };
  return difference(series(a),series(b));
}
async function run({transpose=false,emit,balance=true,verify=true}={}){
  const all=[];
  for await(const {id,project:p,session:s} of libraries()){
    if(transpose){
      p.tracks.forEach((t,i)=>{if(!E.kit(t))t.transpose=i%2?1:-1;});
      s.refresh();
    }
    const before=JSON.stringify(p),projected=M.exchange(Region.scope(p,'all'),{mix:true,balance});
    const buses=P.folders.mix(p);let peak=127;
    if(balance)for(const t of p.tracks){
      const vol=t.events.filter(e=>e.type==='cc'&&e.number===7);
      const earliest=Math.min(...t.notes.filter(n=>!n.muted&&n.velocity).map(n=>n.startTime));
      const max=vol.some(e=>e.beat<=earliest)?Math.max(...vol.map(e=>e.value)):127;
      peak=Math.max(peak,Math.sqrt(buses.level(t))*max);
    }
    const factor=peak>=127.5?127/peak:1;
    if(balance)assert(Math.abs((projected.volume?.factor??1)-factor)<1e-10,id+' unexpected common scale');
    const input=expected(s,factor),a=notes(s,factor);
    if(verify){
      // Inspect the MIDI payload of each ZIP member, never generate files.
      const parts=Region.exportParts(p,{mix:true,balance});
      assert.equal(parts.length,p.tracks.length,id+' ZIP part count');
      for(const part of parts){
        const sub=wire(M.write(part.project,1)),expected=input.events.filter(e=>e[1]===part.source.channel);
        assert.equal(difference(expected,sub.events),0,id+' per-track messages');
        assert.equal(laneOrder(expected,sub.events),0,id+' per-track controller order');
        assert.equal(difference(input.tempos,sub.tempos),0,id+' per-track tempos');
        assert.equal(difference(input.meters,sub.meters),0,id+' per-track meters');
      }
    }
    for(const format of [0,1]){
      if(verify){
        const raw=M.exchange(p,{mix:false,balance});
        assert.deepEqual(M.write(raw.project,format),M.write(p,format),id+' raw bytes');
      }
      const bytes=M.write(projected.project,format),w=wire(bytes);
      assert.equal(w.fmt,format);assert.equal(w.ppq,p.ppq);
      const {project:q,warnings}=M.read(bytes.buffer,id);
      const target=studio(q),b=notes(target);
      const result={id,format,...(balance?{commonDb:round(40*Math.log10(factor))}:{}),tracks:p.tracks.length,parts:q.tracks.length,notes:a.length,events:w.events.length,
        missingWire:difference(input.events,w.events),laneOrder:laneOrder(input.events,w.events),tempos:difference(input.tempos,w.tempos),meters:difference(input.meters,w.meters),
        limits:input.limits,issues:warnings,projected:projected.warnings,...compareNotes(a,b)};
      if(verify){
        for(const key of ['head','extra','missingWire','laneOrder','tempos','meters'])assert.equal(result[key],0,id+' '+key);
        const allowed=new Set(balance?[]:['volumeOver1dB','volumeOver3dB','layersOver1dB']);
        for(const key of Object.keys(result.changes))assert(allowed.has(key),id+' '+key);
        if(balance)assert(result.maxima.modulationDb<=.2,id+' excess residual amplitude error');
      }
      assert.equal(JSON.stringify(p),before,'Source mutation '+id);
      all.push(result);if(emit)emit(result);
    }
  }
  return all;
}
module.exports={wire,expected,notes,compareNotes,run};
if(require.main===module)run({transpose:process.argv.includes('--transpose'),balance:!process.argv.includes('--limit'),verify:!process.argv.includes('--report'),emit:r=>console.log(JSON.stringify(r))}).catch(error=>{console.error(error);process.exitCode=1;});
