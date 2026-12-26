'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=global.Project=require('../js/project');
const Ink=require('../js/note-ink');
const E=P.events;
const Songbook=require('../js/songbook');
const cc=(beat,number,value)=>({type:'cc',number,value,beat});
const bend=(beat,value)=>({type:'bend',value,beat});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const note=(startTime=0,endTime=4)=>({startTime,endTime,midiNote:60,velocity:100});
test('音形 · 共用通道、RPN、复音触后、音量表情、重置和缓存更新',()=>{
  const n=note();
  const events=[cc(0,101,0),cc(0,100,0),cc(0,6,12),cc(0,38,25),bend(.5,4096),
    cc(1,11,63),cc(1.25,7,89),{type:'poly',number:65,value:127,beat:1.4},{type:'poly',number:60,value:88,beat:1.6},
    cc(2,10,60),cc(2.6,121,0),bend(4,-8192)];
  const p=P.create();
  p.tracks=[P.track('0:0',0,{channel:5,notes:[n]}),P.track('0:1',1,{channel:5,events})];
  const source=JSON.stringify(p),lane=E.compile(p).lanes.get(p.tracks[0]),row=Ink.read(lane,n);
  const k=at=>row.points.find(p=>p.beat===at);
  near(k(.5).bend,6.125);near(k(1).gain,63/127);near(k(1.25).gain,63*89/(127*127));
  assert.equal(k(1.4),undefined);near(k(1.6).accent,88/127);
  assert.equal(row.bent,true);assert.equal(row.changing,true);
  assert.equal(row.points.at(-1).bend,0);assert.equal(k(2),undefined);
  assert.equal(Ink.read(lane,n),row);
  const pan=Ink.read(lane,n,{type:'cc',number:10});
  assert.equal(pan.points.find(p=>p.beat===2).value,60);
  assert.equal(JSON.stringify(p),source);
  n.startTime=1.45;assert.equal(Ink.read(lane,n).points[0].bend,6.125);
  n.midiNote=65;near(Ink.read(lane,n).accent,1);
  events[4].value=0;assert.equal(Ink.read(E.compile(p).lanes.get(p.tracks[0]),n).bent,false);
});
test('音形 · 不同速度、从中段定位、踏板松键及三种阅读方向',()=>{
  const n=note(),p=P.create();p.bpm=120;p.tempos=[{beat:2,bpm:60}];
  const clock=P.clock(p),row=Ink.read(E.lane([bend(1,4000),bend(2,0),bend(3,-7620)]),n);
  const roll=Ink.project(row,b=>b*50,200,185),flow=Ink.project(row,b=>clock.seconds(b)*100,300,270);
  near(roll.find(x=>x.bend<0).u,150);near(flow.find(x=>x.bend<0).u,200);
  assert.ok(roll.at(-1).r<roll[0].r && flow.at(-1).r<flow[0].r);
  const resume=Ink.project(row,b=>(clock.seconds(b)-.75)*100,225,195);
  near(resume[0].bend,roll.find(p=>p.bend>0).bend);
  near(resume.find(x=>x.bend<0).u,125);
  for(const axis of [-1,0,1]){
    const log=[],ctx={save(){},restore(){},beginPath(){},closePath(){},stroke(){},quadraticCurveTo(){},
      moveTo(x,y){log.push([x,y]);},lineTo(x,y){log.push([x,y]);}};
    Ink.path(ctx,flow,axis,40,120,16,3);
    log.length=0;
    Ink.lines(ctx,row,flow,axis,40,120,16,1);
    const [x,y]=log.findLast(([x,y])=>(axis?(y-120)*axis:x-40)===50);
    assert.ok(axis?x>40:y<120);
  }
});
test('音形 · 力度递增、极长控制器数据与实时弯音可见历史有上限',()=>{
  for(let i=1;i<127;i++)assert.ok(Ink.weight(i+1)>Ink.weight(i) && Ink.opacity(i+1)>=Ink.opacity(i));
  const row=Ink.series(),st=E.state();
  for(let i=0;i<5000;i++){st.bend=i;Ink.observe(row,st,60,i/100,8);}
  assert.ok(row.points.length<=512);near(row.points.at(-1).bend,4999*2/8192);
  const dense=E.lane(Array.from({length:60000},(_,i)=>cc(i/100,11,i%128)));
  assert.ok(Ink.read(dense,note(0,600)).points.length<=97);
});
test('音形 · 全部曲库投影为有限坐标，并且绘制不改动工程',()=>{
  const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../songs',name)));
  const {rows}=Songbook.manifest(read('index.json'));
  assert.ok(rows.length>=13);
  for(const row of rows){
    const {project:p}=Songbook.decode(row,read(row.file));
    const lanes=E.compile(p).lanes;
    const before=JSON.stringify(p);
    for(const t of p.tracks)for(const n of t.notes){
      const ink=Ink.read(lanes.get(t),n);
      assert.ok(ink.points.length && ink.points.length<=161);
      const projected=Ink.project(ink,b=>(b-n.startTime)*80,(n.endTime-n.startTime)*80,(E.keyUp(n)-n.startTime)*80);
      assert.ok(projected.every((p,i)=>Number.isFinite(p.bend+p.r+p.u) && (!i || p.u>=projected[i-1].u)));
    }
    assert.equal(JSON.stringify(p),before);
  }
});

test('音形 · 单音弯音与压力仅影响当前键，共用轨道的声部保持不变',()=>{
  const a=note(),b={...note(),midiNote:64};
  a.expression={range:12,points:[
    {at:.25,type:'bend',value:3221225472},
    {at:.4,type:'pressure',value:4294967295},
    {at:.5,type:'cc',number:11,value:0},
    {at:.7,type:'manage',value:1}]};
  const lane=E.lane([bend(0,2048)]),row=Ink.read(lane,a);
  assert.equal(row.bent,true);near(row.points[1].bend,6.5);
  near(Ink.read(lane,b).points[0].bend,.5);
  near(Ink.at(lane,a,1.8).noteCents,600);
  near(row.accent,1);near(row.points[3].gain,0);
  near(row.points.at(-1).bend,.5);near(row.points.at(-1).gain,1);
  const quiet=E.lane([]);
  assert.ok(Ink.active(quiet,a));assert.ok(!Ink.active(quiet,b));
  const c={...note(),midi2:{attributeType:3,attribute:60*512+256}};
  near(Ink.read(quiet,c).points[0].bend,.5);
  assert.equal(Ink.read(lane,a),row);
  a.expression={range:2,points:a.expression.points.slice()};
  near(Ink.read(lane,a).points[1].bend,1.5);
});
