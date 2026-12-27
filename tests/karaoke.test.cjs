'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),M=global.Midi=require('../js/midi');
const K=require('../js/lyrics'),S=require('../js/smf-extra'),X=require('../js/musicxml'),Session=require('../js/session');
const {smf,scan}=require('./smf-wire.cjs');
const meta=(t,s,k=1)=>{const data=Buffer.from(s);return [t,255,k,data.length,...data];};
const head=[meta(0,'@KMIDI KARAOKE FILE'),meta(0,'@V0100'),meta(0,'@Iinfo')];
const tags=[meta(0,'@LENGL'),meta(0,'@Ttest')];
const phrase=[meta(0,'/A'),meta(96,'\\B')];
const probe=[[0,144,60,81],meta(96,'note'),[192,128,60,64]];
const read=bytes=>M.read(bytes,'Probe').project;
const fixture=(rows=phrase,prefix=[])=>smf([head,[...tags,...prefix,...rows],probe]);
const round=p=>P.parse(JSON.parse(P.json(p,'',{},0)));
const view=p=>K.get(p).map(e=>[e.type,e.beat,K.body(e)]);
const letters=[[1,0,'A'],[1,1,'B']];
test('Soft Karaoke · raw tags are retained but excluded from the lyrics lane and MusicXML',()=>{
  const bytes=fixture(),p=round(read(bytes));
  assert.deepEqual(view(p),letters);
  assert.deepEqual(K.groups(p).map(r=>r.text),['A','B']);
  const xml=X.write(p);
  assert.deepEqual(view(X.read(xml,'Probe').project),[[5,0,'A'],[5,1,'B']]);
  assert.ok(!xml.includes('@Ttest'));
  assert.deepEqual(M.write(p,1),new Uint8Array(bytes));
});
test('Soft Karaoke · ignore ordinary SMF annotations, @ labels and unmarked text-only files',()=>{
  for(const tracks of [[tags,phrase,probe],[[...tags,...phrase],probe],[head,[meta(1,'note')],probe]]){
    const bytes=smf(tracks),p=read(bytes);
    assert.equal(K.get(p).length,0);
    assert.equal(K.convert(p),false);
    assert.deepEqual(M.write(p,1),new Uint8Array(bytes));
  }
  const p=read(smf([[...tags,...phrase],probe]));
  p.midiFile.container='kar';
  assert.deepEqual(view(round(p)),letters);
});
test('Soft Karaoke · guard the delimiter and time in a file without a language declaration',()=>{
  const p=read(smf([head,[meta(0,'/A'),meta(96,'B')],probe]));
  const [a,b]=K.get(p);
  assert.deepEqual(view(p),letters);
  assert.throws(()=>K.edit(p,a,0,'A'),/FF 05/);
  assert.throws(()=>K.edit(p,b,0,'B'),/FF 05/);
  assert.throws(()=>K.remove(p,a),/FF 05/);
  assert.deepEqual(view(p),letters);
  K.edit(p,b,2,'\\D');
  K.remove(p,a);
  assert.deepEqual(view(p),[[1,2,'D']]);
  K.remove(p,K.get(p)[0]);
  assert.equal(K.edit(p,null,0,'Z').type,5);
});
test('Soft Karaoke · re-time and convert legacy text without transcoding its bytes',()=>{
  const original=fixture([meta(0,[47,0xc4,0xe3]),meta(96,[92])]);
  const p=read(original);S.setEncoding(p,'gb18030');
  assert.equal(S.legacyText(p).length,1);
  const e=K.get(round(p))[0];
  assert.equal(K.body(e),'你');assert.equal(e.midiEncoding,'gb18030');
  const changed=K.edit(p,K.get(p)[0],.25,K.decode(e));
  assert.deepEqual(changed.data,[47,196,227]);
  const before=M.write(round(p),1);
  assert.deepEqual(scan(before).filter(r=>r.meta===1&&r.tick===24).map(r=>r.data),[[47,196,227]]);
  assert.ok(K.convert(p));assert.equal(K.convert(p),false);
  const after=M.write(round(p),1);
  assert.deepEqual(scan(after).filter(r=>r.meta===5).map(r=>[r.track,r.tick,r.data]),[[1,24,[13]],[1,24,[196,227]],[1,96,[10]]]);
  assert.deepEqual(M.original(round(p)),new Uint8Array(original));
  assert.equal(K.get(round(p))[1].midiEncoding,'gb18030');
  assert.equal(S.karWords(read(after.buffer)).size,0);
});
test('Soft Karaoke · new syllables follow the existing source, port and channel prefix',()=>{
  const p=read(fixture(phrase,[[0,255,33,1,7],[0,255,32,1,0]]));
  const k=K.edit(p,null,.5,'C');
  assert.deepEqual([k.type,k.source,k.midiPort,k.midiPrefix],[1,1,7,0]);
  assert.throws(()=>K.edit(p,k,.5,'@Iheader'),/@/);
  for(const convert of [false,true]){
    if(convert)K.convert(p);
    const q=read(M.write(round(p),1).buffer),entry=K.get(q).find(e=>K.body(e)==='C');
    assert.deepEqual([entry.type,entry.source,entry.midiPort,entry.midiPrefix],[convert?5:1,1,7,0]);
  }
});
test('Soft Karaoke · non-note files leave room to follow the last timed word',()=>{
  const p=read(smf([head,[...tags,...phrase]]));
  const session=new Session({silence(){}},()=>{},()=>{},p);
  assert.ok(session.length>1);
});
test('Mixed FF 01/05 · append on the same route without reordering the new word',()=>{
  const p=read(fixture([meta(0,'/A'),meta(0,'B',5)]));
  const entry=K.edit(p,null,0,'C');
  assert.equal(entry.type,5);assert.equal(entry.source,1);
  assert.deepEqual(view(read(M.write(round(p),1).buffer)),[[1,0,'A'],[5,0,'B'],[5,0,'C']]);
});
