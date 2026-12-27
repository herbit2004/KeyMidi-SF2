'use strict';
// Synthetic single-key metadata matrix. Decode physical meta associations
// before checking what the editor chooses to display as the part name.
const test=require('node:test'),assert=require('node:assert/strict');
const {smf,scan}=require('./smf-wire.cjs');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const legacy=[214,208,206,196],instrument=[65];
const meta=(beat,type,body)=>[beat,255,type,body.length,...body];
const eot=tick=>meta(tick,47,[]);
const disk=p=>P.parse(JSON.parse(P.json(p)));
const read=bytes=>M.read(bytes instanceof ArrayBuffer?bytes:bytes.buffer,'Fixture').project;
const save=(p,format)=>M.write(M.exchange(disk(p)).project,format);
const tags=(raw,type)=>scan(raw).filter(e=>e.meta===type);
const enc=s=>[...Buffer.from(s)];

function fixture(ppq,format,bus,ch,scope,v){
  const route=bus===0?[]:bus===4?[meta(0,33,[4])]:[meta(0,9,legacy)];
  const conductor=[meta(0,81,[7,161,32,13]),meta(0,88,[3,3,24,8,21]),meta(16,89,[1,0,61])];
  const part=[meta(0,3,legacy),...route,...(scope?[meta(0,32,[ch])]:[]),meta(0,1,[46]),
    meta(0,4,instrument),meta(0,5,[65]),meta(0,127,[154,197]),meta(0,6,legacy),
    [8,240,2,125,15],[12,247,2,9,247],[16,176|ch,64,127],[24,144|ch,60,v],
    [24,176|ch,7,99],[36,128|ch,60,23],[46,176|ch,64,0],[52,247,1,248],
    meta(60,5,[66]),meta(72,7,legacy),eot(120)];
  return smf(format?[[...conductor,eot(144)],part]:[[...conductor,...part].sort((a,b)=>a[0]-b[0])],{ppq});
}
function routing(file){
  let track,port,channel;
  const kept=[];
  for(const e of scan(file)){
    if(e.track!==track){track=e.track;port=0;channel=undefined;}
    if(e.meta===33)port=e.data[0];
    if(e.meta===9)port=e.data.join('.');
    if(e.meta===32)channel=e.data[0];
    if(e.status<240)channel=undefined;
    // A part description can be added on 1 -> 0. Inspect the original
    // instrument name, text, lyric, cue, private data, transfers and voices.
    if(e.status!==255||[1,5,6,7,127].includes(e.meta)||e.meta===4&&String(e.data)==='65')
      kept.push([e.tick,e.meta??e.status,e.data,port,channel]);
  }
  return kept.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
}

test('720 exact saves and 720 format conversions preserve sequence titles, instruments, channel scopes and bytes',()=>{
  let checked=0;
  for(const ppq of [96,480,0xe728,0xe31e,0xe250,0xe850])for(const f of [0,1])
    for(const bus of [0,4,'GBK'])for(const ch of [0,1,4,12,15])for(const v of [84,97])for(const scoped of [false,true]){
      const source=read(fixture(ppq,f,bus,ch,scoped,84)),original=fixture(ppq,f,bus,ch,scoped,v);
      source.tracks[0].notes[0].velocity=v;
      assert.deepEqual(save(source,f),new Uint8Array(original));
      const out=save(source,1-f),again=read(out);
      const titleBytes=tags(out,3).filter(e=>e.track===0).map(e=>e.data);
      assert.deepEqual(titleBytes,f?[]:[legacy]);
      assert.deepEqual(routing(out),routing(original));
      assert.deepEqual(tags(out,32).map(e=>e.data),scoped?[[ch]]:[]);
      assert.deepEqual(tags(out,4).map(e=>e.data),f?[legacy,instrument]:[instrument]);
      // The original FF 03 in a type 0 file names the sequence. A
      // generated type 1 child may use its own associated instrument.
      assert.equal(again.tracks[0].name,!f&&scoped?'A':'中文');
      assert.equal(again.tracks[0].channel,ch);
      assert.equal(again.tracks[0].notes[0].velocity,v);
      assert.equal(again.smf.sysex.length,3);
      assert.deepEqual(save(again,1-f),out);
      checked++;
    }
  assert.equal(checked,720);
});

test('An untitled merge keeps the track name and the instrument distinct when edited or repeatedly converted',()=>{
  for(const scope of [true,false]){
    let p=read(fixture(96,1,'GBK',1,scope,84));
    for(let i=0;i<3;i++){
      const flat=save(p,0);
      assert.deepEqual(tags(flat,3),[]);
      assert.deepEqual(tags(flat,4).map(e=>e.data),[legacy,instrument]);
      assert.equal(tags(flat,32).length,+scope);
      p=read(flat);assert.equal(p.tracks[0].name,'中文');
      const split=save(p,1);
      assert.deepEqual(tags(split,3).map(e=>[e.track,e.data]),[[1,legacy]]);
      p=read(split);
    }
    const q=read(save(p,0));q.tracks[0].name='New part';
    const edited=save(q,0);
    assert.deepEqual(tags(edited,3),[]);
    assert.deepEqual(tags(edited,4).map(e=>e.data),[enc('New part'),instrument]);
    assert.equal(read(edited).tracks[0].name,'New part');
    assert.deepEqual(tags(edited,9).map(e=>e.data),[legacy]);
  }
});

test('A file title and channel roles never promote an unscoped description over distinct named channels',()=>{
  const original=smf([[meta(0,3,legacy),meta(0,4,[88]),meta(0,32,[0]),meta(0,4,[65]),
    meta(0,32,[1]),meta(0,4,[66]),[0,144,60,90],[2,145,60,80],[3,128,60,0],[4,129,60,0]]]);
  const p=read(original);
  assert.deepEqual(p.tracks.map(t=>t.name),['A','B']);
  assert.deepEqual(save(p,0),new Uint8Array(original));
  p.tracks[1].name='Z';
  const flat=save(p,0);
  assert.deepEqual(tags(flat,3).map(e=>e.data),[legacy]);
  assert.deepEqual(tags(flat,4).map(e=>e.data),[[88],[65],[90]]);
});

test('Numeric and named device declarations at the head stay stable without removing later explicit switches',()=>{
  for(const kind of [9,33]){
    const address=kind===9?legacy:[4];
    const wire=smf([[meta(0,0,[0,9]),meta(0,2,[67])],
      [meta(0,3,legacy),meta(0,kind,address),meta(0,4,[65]),[12,144,60,70],[15,128,60,9]]]);
    let p=read(wire);
    for(let i=0;i<3;i++){
      const flat=save(p,0);
      assert.equal(scan(flat)[0].meta,0);
      assert.deepEqual(tags(flat,kind).map(e=>[e.tick,e.data]),[[0,address]]);
      const split=save(read(flat),1);
      assert.deepEqual(tags(split,kind).map(e=>[e.tick,e.data]),[[0,address],[0,address]]);
      p=read(split);
    }
  }
  const alternating=smf([[meta(0,33,[4]),meta(0,33,[7]),meta(0,33,[4]),[12,144,60,70],[15,128,60,9]],
    [meta(2,33,[4]),[16,145,60,72],[23,129,60,6]]]);
  const packed=save(read(alternating),0);
  assert.deepEqual(tags(packed,33).map(e=>[e.tick,e.data[0]]),[[0,4],[0,7],[0,4],[2,4]]);
});
