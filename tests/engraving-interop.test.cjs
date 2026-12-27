'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const P=global.Project=require('../js/project'),E=P.events,M=global.Midi=require('../js/midi');
const X=require('../js/musicxml'),L=require('../js/lyrics'),T=require('../js/global-time');
const part=(s,i=1)=>'<part id="P'+i+'">'+s+'</part>';
const bar=(i,s,extra='')=>'<measure number="'+i+'"'+extra+'>'+s+'</measure>';
const pitch=(step='D',oct=4)=>'<pitch><step>'+step+'</step><octave>'+oct+'</octave></pitch>';
const note=(step,beats,tail='',prefix='',attr='')=>'<note'+attr+'>'+prefix+pitch(step)+'<duration>'+beats+'</duration>'+tail+'</note>';
const rest=beats=>'<note><rest measure="yes"/><duration>'+beats+'</duration></note>';
const voice=(id,staff=1)=>'<voice>'+id+'</voice><staff>'+staff+'</staff>';
const verse=(text,n=1,pass='',suffix='',extra='')=>'<lyric number="'+n+'"'+(pass?' time-only="'+pass+'"':'')+extra+'>'+
  (text?'<text>'+text+'</text>':'')+suffix+'</lyric>';
const extend=type=>'<extend type="'+type+'"/>';
const transpose=(n,staff)=>'<transpose'+(staff?' number="'+staff+'"':'')+'><chromatic>'+n+'</chromatic></transpose>';
const attrs=s=>'<attributes>'+s+'</attributes>';
const key=(f,minor=false)=>'<key><fifths>'+f+'</fifths><mode>'+(minor?'minor':'major')+'</mode></key>';
const meter=(n=2,d=4)=>'<time><beats>'+n+'</beats><beat-type>'+d+'</beat-type></time>';
const div=n=>'<divisions>'+n+'</divisions>';
const repeat='<barline location="left"><repeat direction="forward"/></barline>';
const back='<barline location="right"><repeat direction="backward"/></barline>';
const plain=attrs(div(1)+meter());
const words=p=>L.get(p).map(e=>[Math.round(e.beat*1e6)/1e6,L.decode(e)]);
const restore=p=>P.parse(JSON.parse(JSON.stringify(p)));
const midi=(p,f)=>M.read(M.write(p,f).buffer,'Test').project;
const saved=(p,tracks)=>validate(X.write(p,tracks));
const read=(...parts)=>X.read(document(...parts)).project;
const xr=p=>X.read(saved(p)).project;
// Optional, offline schema check. Default unit tests have no external requirements.
function validate(xml){
  if(process.env.SCORE_SCHEMA){
    const out=require('node:child_process').spawnSync('xmllint',['--nonet','--noout','--schema',process.env.SCORE_SCHEMA,'-'],
      {input:xml,encoding:'utf8'});
    assert.equal(out.status,0,out.stderr);
  }
  return xml;
}
function document(...bars){
  const list=bars.map((_,i)=>'<score-part id="P'+(i+1)+'"><part-name>Part '+(i+1)+'</part-name></score-part>').join('');
  return validate('<score-partwise version="4.0"><part-list>'+list+'</part-list>'+bars.map((b,i)=>part(b,i+1)).join('')+'</score-partwise>');
}
const duo=attrs(div(2)+key(2)+meter()+'<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef>'+
  '<clef number="2"><sign>F</sign><line>4</line></clef>'+transpose(-2,1)+transpose(0,2));
const repeatSong=bar(1,repeat+duo+
  note('D',2,voice('soprano')+verse('甲',1,1)+verse('乙',1,2)+verse('Verse &amp; 2',2,'','<end-line/>',' name="Next"'))+
  note('E',2,voice('soprano')+'<lyric number="2"><syllabic>end</syllabic><text> line </text><end-paragraph/></lyric>')+
  '<backup><duration>4</duration></backup>'+note('C',4,voice('bass',2)+verse('低声部'))+back)+bar(2,rest(4));
test('Lyric lines use the performed repeat pass and stay on their staff after an edit, JSON, MXL and SMF',async()=>{
  const p=read(repeatSong),t=p.tracks[0];
  const lines=[[0,'甲'],[0,'Verse & 2'],[0,'低声部'],[1,' line '],[2,'乙'],[2,'Verse & 2'],[2,'低声部'],[3,' line ']];
  assert.deepEqual(words(p),lines);
  assert.equal(L.groups(p)[0].text,'甲 / Verse & 2 / 低声部');
  const modified=t.notes.find(n=>n.notation.voice==='soprano');modified.midiNote+=1;modified.velocity=107;
  const x=L.get(p)[4];L.edit(p,x,x.beat,'乙<&"');
  lines[4][1]='乙<&"';
  const q=restore(p),snap=JSON.stringify(q),xml=saved(q);
  assert.equal(JSON.stringify(q),snap);
  assert.match(xml,/<voice>bass<\/voice>[^]*?<staff>2<\/staff><lyric number="1"><text>低声部/);
  assert.match(xml,/<lyric number="2" name="Next"><text>Verse &amp; 2<\/text><end-line\/>/);
  assert.match(xml,/<syllabic>end<\/syllabic><text> line <\/text><end-paragraph\/>/);
  for(const r of [q,X.read(xml).project,(await X.open(X.archive(xml))).project,midi(q,0),midi(q,1)]){
    assert.deepEqual(words(r),lines);
    assert.equal(E.compile(r).end,6);
    assert.ok(r.tracks.some(t=>t.notes.some(n=>n.velocity===107&&n.midiNote===61)));
  }
  const after=X.read(xml).project;
  assert.equal(L.get(after)[2].xmlLyric.voice,'bass');
  assert.equal(L.get(after)[2].xmlLyric.staff,2);
  assert.equal(L.get(after)[4].xmlLyric.number,'1');
});

test('Melismas span multiple notes and bars. Insertion and deletion retime each extension without phantom FF 05 events',()=>{
  const line=value=>voice('lead')+value;
  const p=read(bar(1,plain+note('D',1,line(verse('延',1,'',extend('start'))))+
    note('E',1,line(verse('',1,'',extend('continue')))))+
    bar(2,note('F',1,line(verse('',1,'',extend('stop'))))+note('F',1,line(verse('止')))));
  function check(p,spans,b){
    const xml=saved(p);
    assert.equal((xml.match(/<extend /g)||[]).length,3);
    assert.match(xml,/<extend type="start"\/>.*<extend type="continue"\/>[^]*<extend type="stop"\/>/);
    for(const r of [p,restore(p),X.read(xml).project]){
      assert.deepEqual(words(r),[[0,'延'],[b,'止']]);
      assert.deepEqual(L.get(r)[0].xmlLyric.extend,spans);
    }
    assert.deepEqual(words(midi(p,1)),[[0,'延'],[b,'止']]);
  }
  const edit=(p,action)=>T.edit(p,T.plan(p,{action,bar:2,count:1})).project;
  check(p,[1,2],3);
  const inserted=edit(p,'insert');check(inserted,[1,4],5);
  check(edit(inserted,'delete'),[1,2],3);
  L.remove(inserted,L.get(inserted)[0]);
  assert.doesNotMatch(saved(inserted),/<extend/);
});

test('Unattached, moved and rest lyrics retain their exact beats as escaped text. Ordinary directions stay separate',()=>{
  const p=read(bar(1,plain+'<direction><direction-type><words>Instructions</words></direction-type></direction>'+
    note('A',1,verse('Moved'))+'<note><rest/><duration>1</duration>'+verse('Rest')+'</note>'));
  L.edit(p,L.get(p)[0],.625,'a<&\r\nb');
  const expected=[[.625,'a<&\r\nb'],[1,'Rest']];
  const xml=saved(p);
  assert.match(xml,/<words>a&lt;&amp;&#13;\nb<\/words>/);
  assert.equal((xml.match(/id="keymidi-lyric-/g)||[]).length,2);
  assert.doesNotMatch(xml,/<lyric /);
  for(const r of [p,xr(p),xr(xr(p)),midi(p,0),midi(p,1)])assert.deepEqual(words(r),expected);
  const m=P.create();m.tracks[0].notes.push({midiNote:62,startTime:0,endTime:2,velocity:80});
  L.edit(m,null,0,'New');L.edit(m,null,2.25,'After');
  const n=xr(m);assert.deepEqual(words(n),[[0,'New'],[2.25,'After']]);assert.equal(n.midiEnd,2.25);
});

test('A part export excludes another part’s lyrics. Supplied MIDI lyric bytes stay untouched in the source',()=>{
  const a=bar(1,plain+note('D',2,verse('Upper'))),b=bar(1,plain+note('E',2,verse('Lower')));
  const p=read(a,b),original=JSON.stringify(p);
  const check=(p,index,expected)=>assert.deepEqual(words(X.read(saved(p,[p.tracks[index]])).project),[[0,expected]]);
  check(p,0,'Upper');check(p,1,'Lower');
  const q=midi(p,1);
  check(q,0,'Upper');check(q,1,'Lower');
  assert.equal(JSON.stringify(p),original);
  assert.equal(new Set(L.get(q).map(e=>e.source)).size,2);
  const legacy=P.create();
  legacy.tracks[0].notes=[{startTime:0,endTime:1,midiNote:60,velocity:90}];
  legacy.meta=[{type:5,beat:0,data:[0xc4,0xe3],midiEncoding:'gb18030'}];
  assert.deepEqual(words(xr(legacy)),[[0,'你']]);
  assert.deepEqual(legacy.meta[0].data,[0xc4,0xe3]);
});

test('Grace borrowing, attacks, tied bar crossings and repeated syllables use sounding time',()=>{
  const p=read(bar(1,attrs(div(4)+meter())+
    '<note><grace steal-time-following="25"/>'+pitch('C')+'<voice>1</voice></note>'+
    note('D',4,'<voice>1</voice>'+verse('Grace'))+note('E',4,'<tie type="start"/>'+verse('Attack'),'',' attack="1"'))+
    bar(2,note('E',4,'<tie type="stop"/>')+note('G',4,verse('End'))));
  for(const r of [p,restore(p),xr(p),midi(p,0)])assert.deepEqual(words(r),[[.25,'Grace'],[1.25,'Attack'],[3,'End']]);
  assert.equal((saved(p).match(/<text>Attack/g)||[]).length,1);
  const x=X.read(document(bar(1,plain+note('D',1,'<lyric><text>One</text><elision>‿</elision><text>Two</text></lyric>')+
    note('E',1,'<lyric><humming/></lyric>'))));
  assert.deepEqual(words(x.project),[[0,'One‿Two']]);assert.equal(x.warnings.length,1);
});


test('A transposition-only change reuses the written key and restores the correct part and staff at the repeat',()=>{
  const first=attrs(div(1)+key(2)+meter()+transpose(-2));
  const p=read(bar(1,first+note('D',2))+
    bar(2,repeat+note('D',2))+bar(3,attrs(transpose(0))+note('D',2)+back)+
    bar(4,attrs(transpose(-2))+note('D',2)));
  for(const r of [p,restore(p),xr(p),midi(p,0),midi(p,1)]){
    const clock=P.clock(r);
    assert.deepEqual([0,2,4,6,8,10].map(b=>clock.signature(b).key),['C','C','D','C','D','C']);
    assert.deepEqual(r.tracks.flatMap(t=>t.notes.map(n=>n.midiNote)),[60,60,62,60,62,60]);
  }
  const minor=read(bar(1,attrs(div(1)+key(2,true)+meter()+transpose(-2))+note('D',2))+
    bar(2,attrs(transpose(0))+note('D',2))+bar(3,attrs(transpose(-12))+note('D',2)));
  assert.deepEqual(P.clock(minor).keys.map(k=>k.key),['Am','Bm']);
  const part1=bar(1,first+note('D',2))+bar(2,attrs(transpose(0))+note('D',2));
  const part2=bar(1,plain+note('D',2))+bar(2,attrs(key(-1))+note('D',2));
  assert.equal(P.clock(read(part1,part2)).signature(2).key,'F');
  const single=read(bar(1,duo+note('D',4,voice(1)))+bar(2,attrs(transpose(-7,2))+note('D',4,voice(1))));
  assert.deepEqual(P.clock(single).keys.map(k=>k.key),['C']);
});

test('Explicit terminal rests survive SMF, MXL, full or partial measures and selected-track EOTs',async()=>{
  const p=read(bar(1,plain+note('A',2))+bar(2,rest(2))+bar(3,rest(2)));
  assert.equal((saved(p).match(/<measure /g)||[]).length,3);
  for(const r of [p,restore(p),xr(p),midi(p,0),midi(p,1),(await X.open(X.archive(saved(p)))).project]){
    assert.equal(E.compile(r).end,6);
    assert.equal(r.tracks[0].notes.length,1);
    assert.equal(E.keyUp(r.tracks[0].notes[0]),2);
  }
  const short=read(bar(1,attrs(div(2)+meter(3))+note('D',6))+
    bar(2,'<forward><duration>3</duration></forward>',' implicit="yes"'));
  for(const r of [short,xr(short),xr(xr(short)),midi(short,1)]){
    assert.equal(E.compile(r).end,4.5);
    assert.equal(r.meters.length,0);
  }
  const separate=read(bar(1,plain+note('D',2)),bar(1,plain+note('E',2)));
  separate.tracks[0].midiEnd=5.25;separate.tracks[1].midiEnd=3.75;
  for(const t of separate.tracks){
    const q=X.read(saved(separate,[t])).project;
    assert.equal(q.midiEnd,t.midiEnd);
  }
  assert.equal(xr(separate).midiEnd,5.25);
  const empty=read(bar(1,plain+rest(2))+bar(2,rest(2)));
  assert.equal(xr(empty).midiEnd,4);
  const immediate=read(bar(1,plain+note('D',1)));
  assert.equal(E.compile(xr(immediate)).end,1,'A short file must not acquire synthetic trailing silence');
});

test('Shared leaves preserve independent attributes, unusual XML namespaces and unshared lyric whitespace',()=>{
  const p=read(bar(1,plain+note('D',1,verse(' ',1)+verse('One',2))+note('D',1,verse('Two',1)+verse(' ',2))));
  assert.deepEqual(words(xr(p)),[[0,' '],[0,'One'],[1,'Two'],[1,' ']]);
  const base=bar(1,plain+note('D',1,'','',' dynamics="70"')+note('D',1,'','',' dynamics="100"'));
  const xml=document(base).replace('<score-partwise ','<score-partwise xmlns:m="urn:m" ')
    .replaceAll('<duration>1</duration>','<m:duration>1</m:duration>');
  assert.deepEqual(X.read(xml).project.tracks[0].notes.map(n=>n.velocity),[63,90]);
  assert.throws(()=>X.read('<a>'.repeat(90)+'</a>'.repeat(90)),/MusicXML/);
});

if(process.env.SCORE_LARGE)test('An exported 75,000-note staff opens within the normal document limit and remains editable',()=>{
  const p=P.create(),t=p.tracks[0];
  t.notes=Array.from({length:75000},(_,i)=>({midiNote:60,startTime:i/4,endTime:(i+1)/4,velocity:83}));
  const xml=X.write(p);
  assert.ok(xml.length<32*1024*1024);
  const q=X.read(xml).project,notes=q.tracks[0].notes;
  assert.equal(notes.length,75000);
  assert.ok(notes.every((n,i)=>n.startTime===i/4&&n.endTime===(i+1)/4&&n.midiNote===60&&n.velocity===83));
  notes.at(-1).velocity=110;
  assert.equal(notes.at(-2).velocity,83);
  assert.equal(t.notes.at(-1).velocity,83);
});


test('Timewise import and a deleted vocal onset never move a syllable to a different voice',()=>{
  const doc=validate('<score-timewise version="4.0"><part-list><score-part id="P"><part-name>Test</part-name></score-part></part-list>'+
    bar(1,'<part id="P">'+duo+note('E',4,voice('upper')+verse('Hold'))+
      '<backup><duration>4</duration></backup>'+note('C',4,voice('lower',2)+verse('Stay'))+'</part>')+'</score-timewise>');
  const p=X.read(doc).project;
  p.tracks[0].notes=p.tracks[0].notes.filter(n=>n.notation.voice!=='upper');
  const xml=saved(p);
  assert.match(xml,/<words>Hold<\/words>/);
  assert.match(xml,/<voice>lower<\/voice>[^]*?<lyric number="1"><text>Stay/);
  assert.equal((xml.match(/<lyric /g)||[]).length,1);
  const q=X.read(xml).project;
  assert.deepEqual(words(q),[[0,'Hold'],[0,'Stay']]);
  assert.equal(L.get(q)[0].xmlLyric.voice,'upper');
});

test('Oversized syllables warn once, preserving the remaining lyrics and all note timing',()=>{
  const long=verse('a'.repeat(65537));
  const {project:p,warnings}=X.read(document(bar(1,plain+note('A',1,long)+note('F',1,verse('ok')))));
  assert.equal(warnings.length,1);
  assert.deepEqual(words(p),[[1,'ok']]);
  assert.equal(p.tracks[0].notes.length,2);
});


test('SMF channel prefixes and port numbers keep lyrics attached to the intended part in full and partial exports',()=>{
  const p=P.create();
  p.tracks=[0,1].map(channel=>P.track('0:'+channel,channel,{channel,name:'Track '+channel,
    notes:[{midiNote:60+channel,startTime:0,endTime:2,velocity:82}]}));
  p.meta=[{beat:0,type:5,data:[88],midiPrefix:1}];
  for(const format of [0,1]){
    const q=midi(p,format);
    assert.deepEqual(words(X.read(saved(q,[q.tracks[0]])).project),[]);
    assert.deepEqual(words(X.read(saved(q,[q.tracks[1]])).project),[[0,'X']]);
    const r=xr(q);
    assert.equal(r.tracks[1].midiSource,L.get(r)[0].source);
  }
  const q=restore(p);q.tracks[0].channel=1;q.tracks[1].midiPort=7;q.meta[0].midiPort=7;
  assert.deepEqual(words(X.read(saved(q,[q.tracks[0]])).project),[]);
  assert.deepEqual(words(X.read(saved(q,[q.tracks[1]])).project),[[0,'X']]);
});
