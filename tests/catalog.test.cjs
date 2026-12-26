'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
const Midi=global.Midi=require('../js/midi');
const Songbook=require('../js/songbook');
const serialize=require('../tools/score.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,'../songs/'+file),'utf8');
const raw=JSON.parse(read('index.json'));
const {rows,errors}=Songbook.manifest(raw);

test('发布目录与原工程、版本生成器、试听起点、标准 MIDI 一致',async()=>{
  assert.deepEqual(errors,[]);
  assert.equal(Songbook.route(rows,'solo').spot.beat,248);
  assert.equal(Songbook.route(rows,'rhythm').row.title,'I Got Rhythm');
  assert.equal(Songbook.route(rows,'ferry').row.title,'末班渡轮');
  const library=Songbook.shelf(async f=>/\.json$/i.test(f)?JSON.parse(read(f)):new Uint8Array(fs.readFileSync(path.join(__dirname,'../songs/'+f))).buffer);
  for(const row of rows){
    assert.doesNotMatch(row.title,/和弦练习/);
    const {project:p}=await library.copy(row);
    const {notes,length,duration}=Songbook.details(p);
    assert.ok(notes>0 && length>row.cue && duration>0);
    for(const spot of row.spots){
      assert.ok(spot.beat<length,row.title+' '+spot.title);
      if(spot.patch||spot.channel!=null){
        const t=p.tracks[Songbook.spotTrack(p,spot)];
        assert.ok(t,row.title+' '+spot.title);
        if(spot.patch)assert.equal(t.patch,spot.patch);
        if(spot.channel!=null)assert.equal(t.channel,spot.channel);
      }
      if(spot.id)assert.equal(Songbook.route(rows,spot.id).spot,spot);
    }
    if(row.file===row.id+'.json' &&
       ['rhythm','ferry','james','georgia','st-louis','aint','basin','dorma','clair','swan','bells','habanera-jazz','habanera'].includes(row.id)){
      assert.equal(serialize(require('../js/'+row.id)),read(row.file));
    }
    const original=JSON.stringify(p);
    for(const f of [0,1]){
      const q=Midi.read(Midi.write(p,f).buffer,p.title).project;
      assert.equal(Songbook.details(q).notes,notes);
    }
    p.tracks[0].notes.length=0;p.tracks[0].events.length=0;p.title='已修改';
    assert.equal(JSON.stringify((await library.copy(row)).project),original);
  }
});

test('钢琴选段定位到和弦、转调、再现和尾声各自的手与曲线',()=>{
  const {row}=Songbook.route(rows,'clair');
  const {project:p}=Songbook.decode(row,JSON.parse(read(row.file)));
  const clock=Project.clock(p);
  for(const [id,bar,channel,lane] of [
    ['chords',19,0,'tempo'],['bridge',36,1,'velocity'],['reprise',51,1,'velocity'],['coda',70,0,'tempo']
  ]){
    const {row:owner,spot}=Songbook.route(rows,'clair-'+id);
    assert.equal(owner,row);
    assert.equal(clock.locate(spot.beat).bar,bar);
    assert.equal(spot.lane,lane);
    const track=p.tracks[Songbook.spotTrack(p,spot)];
    assert.equal(track.channel,channel);
    if(lane==='velocity'){
      const phrase=track.notes.filter(n=>clock.locate(n.startTime).bar===bar);
      assert.ok(phrase.length>1 && phrase[0].velocity>phrase.at(-1).velocity);
    }else{
      const tail=p.tempos.filter(t=>t.beat>=spot.beat&&t.beat<spot.beat+4.5);
      assert.ok(tail.some((t,i)=>i && t.bpm<tail[i-1].bpm));
    }
  }
});

test('吉他选段按实际小节打开揉弦、自由速度与轮指力度',()=>{
  const {row}=Songbook.route(rows,'dorma');
  const {project:p}=Songbook.decode(row,JSON.parse(read(row.file)));
  const clock=Project.clock(p);
  for(const [id,bar,lane] of [['vibrato',15,'bend'],['finale',29,'tempo'],['tremolo',30,'velocity'],['close',33,'expression']]){
    const {row:owner,spot}=Songbook.route(rows,'dorma-'+id);
    assert.equal(owner,row);
    assert.equal(clock.locate(spot.beat).bar,bar);
    assert.equal(spot.lane,lane);
    const track=p.tracks[Songbook.spotTrack(p,spot)];
    assert.equal(track.channel,0);
    if(lane==='bend')assert.ok(track.events.some(e=>e.type==='bend'&&e.value!==0&&clock.locate(e.beat).bar===bar));
    if(lane==='velocity')assert.ok(track.notes.filter(n=>clock.locate(n.startTime).bar===bar).length>10);
  }
});

test('新曲可独立上架，目录刷新前只读取一次，原生 MIDI 和 JSON 都能打开',async()=>{
  const p=Project.create();p.tracks[0].notes.push({midiNote:64,velocity:83,startTime:0,endTime:1});
  const entry={id:'fresh',file:'fresh.mid',title:'新曲'},files={'index.json':[raw[0]],[raw[0].file]:JSON.parse(read(raw[0].file))};
  let loads=0;
  const api=Songbook.shelf(async key=>{loads++;return files[key];});
  const data=await api.list();
  assert.equal(data.rows.length,1);
  files['index.json']=[...files['index.json'],entry];
  files[entry.file]=Midi.write(p,1).buffer;
  assert.equal((await api.list()).rows.length,1);
  assert.equal(loads,1);
  const latest=await api.list(true);
  const song=Songbook.route(latest.rows,'fresh').row;
  assert.equal(latest.rows.length,2);assert.equal(loads,2);
  const a=await api.copy(song),b=await api.copy(song);
  assert.equal(loads,3);
  assert.equal(b.project.tracks[0].notes[0].midiNote,64);
  a.project.tracks[0].notes.length=0;assert.equal(b.project.tracks[0].notes.length,1);
});
test('启动选择尽量避免重复，保留直达段落，隔离空工程、损坏记录与路径',async()=>{
  assert.equal(Songbook.random([rows[0]],rows[0].id),rows[0]);
  for(const song of rows)for(let i=0;i<20;i++)assert.notEqual(Songbook.random(rows,song.id,()=>i/20),song);
  const bad=['../index.html','https://test.org/a.mid','x.js','index.json','a.midi?x','a%2fb.mid'];
  const manifest=Songbook.manifest([raw[0],...bad.map((file,i)=>({file,id:'bad'+i,title:'x'})),raw[0],{id:'library',title:'x',file:'ok.mid'}]);
  assert.equal(manifest.errors.length,bad.length+2);
  assert.throws(()=>Songbook.manifest([]));
  const source=Songbook.shelf(async()=>Project.create());
  await assert.rejects(source.copy(rows[0]),/没有可试听/);
  await assert.rejects(source.copy({file:bad[0]}),/文件名/);
  let tries=0;
  const flaky=Songbook.shelf(async name=>{if(tries++===0)throw Error('网络错误');return JSON.parse(read(name));});
  await assert.rejects(flaky.copy(rows[0]),/网络错误/);
  assert.ok((await flaky.copy(rows[0])).project.tracks[0]);
});

test('同一个音色的不同声部按通道定位，兼容旧目录和不完整的记录',()=>{
  const tracks=[2,1,0].map(channel=>({channel,patch:'0:0'}));
  const spots=[{channel:0,lane:'pedal'},{channel:1,lane:'soft'},{channel:2,lane:'tempo'},
    {},{channel:4,lane:'bad'},{channel:'1'},{channel:-1},{channel:16}];
  const book=Songbook.manifest([{...raw[0],spots:spots.slice(0,5).map((spot,i)=>({
    title:'段落 '+i,beat:i,patch:'0:0',...spot
  }))}]);
  assert.deepEqual(book.rows[0].spots.map(x=>Songbook.spotTrack({tracks},x)),[2,1,0,0,-1]);
  assert.deepEqual(book.rows[0].spots.map(x=>x.lane),['pedal','soft','tempo',null,null]);
  const cases=Songbook.manifest([{...raw[0],spots:spots.slice(5).map(s=>({...s,title:'位置',beat:0}))}]);
  assert.deepEqual(cases.rows[0].spots.map(x=>x.channel),[null,null,null]);
  assert.equal(Songbook.spotTrack({tracks},{channel:0}),2);
  assert.equal(Songbook.spotTrack({tracks},{beat:1}),-1);
});

test('卡门两个编制的选段链接分别定位到正确的拍号、发声通道和演奏曲线',()=>{
  for(const [id,beats,length] of [['habanera',2,240],['habanera-jazz',4,320]]){
    const {row}=Songbook.route(rows,id);
    const {project:p}=Songbook.decode(row,JSON.parse(read(row.file)));
    assert.equal(Project.bar(p),beats);
    assert.equal(Project.events.compile(p).end,length);
    assert.equal(row.spots.length,8);
    for(const spot of row.spots){
      const track=p.tracks[Songbook.spotTrack(p,spot)];
      const window=beat=>beat>=spot.beat&&beat<spot.beat+beats*4;
      assert.ok(track.notes.some(n=>window(n.startTime)),spot.id);
      const number={pedal:64,expression:11}[spot.lane];
      if(number)assert.ok(track.events.some(e=>window(e.beat)&&e.number===number&&e.value>0),spot.id);
      if(spot.lane==='bend')assert.ok(track.events.some(e=>window(e.beat)&&e.type==='bend'&&e.value),spot.id);
      if(spot.lane==='tempo')assert.ok(p.tempos.some(e=>window(e.beat)),spot.id);
    }
  }
});
