'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=global.Project=require('../js/project'),Book=require('../js/songbook');
const known=require('./catalog-cases.json'),raw=require('../songs/index.json');
const rows=Book.manifest(raw).rows.filter(r=>known[r.id]);
const source=file=>fs.readFileSync(path.join(__dirname,'../js',file+'.js'),'utf8');

// Exercise the same catalog functions as the browser. Only expose their
// private entry points inside this isolated, network-free test context.
function catalog({language='en',previous,copy=async r=>r.id,available=rows,rand=()=>0}={}){
  const document={baseURI:'https://example.test/?lang='+language,documentElement:{}};
  const localStorage={getItem:name=>name==='keymidi.sf2.last-song'?previous:null};
  const Songbook={...Book,list:async()=>({rows:available}),copy,random:(list,last)=>Book.random(list,last,rand)};
  const env=vm.createContext({URL,document,localStorage,Songbook,s:{documentRef:{}},$:()=>null});
  for(const module of ['i18n','en-ui','en-edit','en-library'])vm.runInContext(source(module),env);
  const code=source('catalog');
  return vm.runInContext(code.slice(0,code.indexOf("  $('catalog').title="))+
    '  return {normalize,searchText,matches,prepare};})();\nCatalog;',env);
}
function finder(language){
  const cat=catalog({language});
  const index=rows.map(row=>[row.id,cat.searchText(row)]);
  return q=>index.filter(([,text])=>cat.normalize(q).split(/\s+/).every(word=>cat.matches(text,word))).map(([id])=>id);
}
test('The same brush, sax, brass and woodwind searches match actual sounding programs in either language',()=>{
  // Use the published note onsets, including any mid-song program switches,
  // independently of the tags and of the cue’s default track patch.
  const active=rows.map(row=>{
    const p=P.parse(require('../songs/'+row.file)),lanes=P.events.compile(p,false).lanes;
    const programs=new Set();
    for(const t of p.tracks){
      const lane=lanes.get(t);
      for(const n of t.notes)if(n.velocity&&!n.muted){
        const at=lane.at(n.startTime,n.onOrder);
        programs.add(at.program==null?t.patch:P.events.programKey(t.channel,at,!!t.mpe));
      }
    }
    return {id:row.id,programs};
  });
  for(const lang of ['ch','en']){
    const find=finder(lang);
    for(const [keys,terms] of [
      [['128:40'],['刷鼓','鼓刷','爵士鼓刷','brushes','brushed drums']],
      [['0:11'],['颤音琴','vibes','vibraphone']],
      [['0:56','0:59'],['小号','trumpet']],
      [['0:57'],['长号','trombone']],
      [['0:60'],['圆号','French horn']],
      [['0:65','0:66'],['萨克斯','sax','saxophone']],
      [['0:68'],['双簧管','oboe']],
      [['0:70'],['大管','巴松','巴松管','bassoon']],
      [['0:71'],['单簧管','clarinet']],
      [['0:72'],['短笛','piccolo']],
      [['0:73'],['长笛','flute']],
      [['0:46'],['竖琴','harp']],
      [['0:47'],['定音鼓','timpani']],
      [['0:27'],['清音电吉他','clean electric guitar']]
    ]){
      const expected=active.filter(a=>keys.some(k=>a.programs.has(k))).map(a=>a.id);
      for(const q of terms)assert.deepEqual(find(q),expected,lang+' · '+q);
    }
    assert.deepEqual(find("Ain't misbehavin"),['aint']);
    assert.deepEqual(find('Ｆｒｅｄｅｒｉｃ Chopin'),find('Frédéric Chopin'));
    assert.deepEqual(find('小号 施特劳斯'),['don-juan','don-juan-horns']);
    const {matches}=catalog({language:lang});
    assert.ok(!matches('bassoon solo','bass'));assert.ok(matches('double bass','bass'));
    assert.deepEqual(find('F sharp 船歌'),['barcarolle']);
    assert.deepEqual(find('卡门 1910'),['habanera-jazz']);
    assert.deepEqual(find('Mahler opening excerpt'),['mahler-viii']);
    assert.deepEqual(find('马勒 第二部选段'),['mahler-finale']);
    assert.deepEqual(find('第六弦降至 D'),['clair-guitar']);
    for(const row of rows)assert.ok(find(row.title).includes(row.id),row.id);
  }
});

test('A failed random read tries other songs before repeating, including with only one readable choice',async()=>{
  for(const prev of rows){
    const tried=[];
    const api=catalog({previous:prev.id,copy:async row=>{
      tried.push(row.id);if(tried.length===1)throw Error('unavailable');
      return row.id;
    }});
    const [id,row]=await api.prepare(null,()=>true);
    assert.equal(id,row.id);assert.equal(tried.length,2);
    assert.equal(new Set(tried).size,2);assert.ok(!tried.includes(prev.id));
  }
  const calls=[],previous=rows[0].id;
  const api=catalog({previous,copy:async row=>{
    calls.push(row.id);if(row.id!==previous)throw Error('unavailable');
    return row.id;
  }});
  assert.equal((await api.prepare(null,()=>true))[0],previous);
  assert.equal(calls.at(-1),previous);
  assert.equal(calls.length,rows.length);assert.equal(new Set(calls).size,rows.length);
  calls.length=0;
  await assert.rejects(api.prepare(rows[1].spots[0].id,()=>true),/unavailable/);
  assert.deepEqual(calls,[rows[1].id],'A direct link must not silently open a different score');
  const one=catalog({previous,available:[rows[0]]});
  assert.equal((await one.prepare(null,()=>true))[0],previous);
  let count=0;
  const stale=catalog({copy:async()=>{count++;throw Error('read failed');}});
  assert.equal(await stale.prepare(null,()=>count===0),undefined);assert.equal(count,1);
});

test('The shared cue opens on a controller or a changing velocity already present at that passage',()=>{
  for(const [id,beat,ch,lane] of [
    ['dorma-theme',36,0,'expression'],
    ['clair-guitar-bass',36,2,'expression'],
    ['clair-guitar-ending',292.5,1,'expression'],
    ['the-man-i-love-bridge',144,2,'velocity'],
    ['barcarolle-piu',552,0,'tempo']
  ]){
    const {row,spot}=Book.route(rows,id),p=P.parse(require('../songs/'+row.file)),clock=P.clock(p);
    const lead=p.tracks[Book.spotTrack(p,spot)];
    assert.deepEqual([spot.beat,lead.channel,spot.lane],[beat,ch,lane]);
    const first=b=>b>=beat&&clock.seconds(b)-clock.seconds(beat)<4;
    const attacks=lead.notes.filter(n=>!n.muted&&n.velocity&&first(n.startTime));
    const data=lane==='velocity'?attacks.map(n=>n.velocity):lane==='tempo'?p.tempos.filter(e=>first(e.beat)).map(e=>e.bpm):
      lead.events.filter(e=>e.type==='cc'&&e.number===11&&first(e.beat)).map(e=>e.value);
    assert.ok(attacks.length&&new Set(data).size>1,id+' · '+lane);
  }
});
