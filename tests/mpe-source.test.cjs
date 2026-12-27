'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
global.Project=require('../js/project');
const M=require('../js/midi'),X=require('../js/expression'),E=Project.events;
const {smf,scan}=require('./smf-wire.cjs');
const read=bytes=>M.read(bytes.buffer||bytes,'test').project;
const save=p=>Project.parse(JSON.parse(Project.json(p)));
function fixture({format=1,upper=false,ch=upper?14:1,manager=true,port=0}={}){
  const ctrl=upper?15:0,cc=176+ctrl,k=176+ch;
  const route=port?[[0,255,33,1,port]]:[];
  const setup=[...route,[0,cc,101,0],[0,cc,100,6],[0,cc,6,Math.abs(ctrl-ch)],...(manager?
    [[0,cc,101,127],[0,cc,100,127],[1,cc,11,82],[9,cc,64,127],[22,cc,64,0]]:[])];
  const solo=[...route,[0,192+ch,5],[3,224+ch,0,65],[4,144+ch,60,80],
    [8,224+ch,0,95],[9,208+ch,55],[10,k,74,120],[14,128+ch,60,26],
    [17,224+ch,0,64],[23,k,74,77],[28,144+ch,63,95],[40,128+ch,63,7]];
  const conductor=[[0,255,3,3,75,101,121],[0,255,127,2,23,63],[60,255,47,0]];
  const rows=format?[conductor,setup,solo]:[[...conductor,...setup,...solo].sort((a,b)=>a[0]-b[0])];
  return new Uint8Array(smf(rows));
}
const first=p=>p.tracks.find(t=>t.notes.length).notes[0];
const values=bytes=>scan(bytes).map(e=>[e.track,e.tick,e.status,e.meta,...e.data]);
for(const format of [0,1])for(const upper of [false,true])for(const manager of [false,true]){
  test('原生 MPE 保持设置与空闲弯音 · SMF '+format+' · '+(upper?'上':'下')+'区 · 管理轨 '+manager,()=>{
    for(const ch of [upper?14:1,9])for(const port of [0,6]){
      const src=fixture({format,upper,ch,manager,port});
      let p=save(read(src));
      const source=JSON.stringify(p);
      assert(first(p).expression);
      const plan=M.exchange(p);
      assert.deepEqual(M.write(plan.project,format),src);
      assert.equal(JSON.stringify(p),source);
      for(let i=0;i<3;i++){
        const bytes=M.write(p,format);
        assert.deepEqual(bytes,src);
        p=read(bytes);
      }
      const n=first(p);n.velocity=99;n.release=41;n.midiNote=65;
      const expected=values(src);
      for(const e of expected){
        if(e[2]===144+ch&&e[4]===60){e[4]=65;e[5]=99;}
        if(e[2]===128+ch&&e[4]===60){e[4]=65;e[5]=41;}
      }
      assert.deepEqual(values(M.write(save(p),format)),expected);
      assert.deepEqual(values(M.write(M.exchange(p).project,format)),expected);
    }
  });
}
test('MPE 原控制点修改只改变被选中的消息，保留手势两端的复位',()=>{
  const src=fixture(),p=save(read(src));
  const n=first(p),point=n.expression.points.find(x=>x.type==='bend'&&x.at>0);
  point.value=X.up(7090,14);
  const out=M.write(p,1),expected=values(src);
  const e=expected.find(e=>e[1]===8&&e[2]===225);e[4]=7090&127;e[5]=7090>>7;
  assert.deepEqual(values(out),expected);
  assert.deepEqual(M.write(save(read(out)),1),out);
});
test('新增表达或移动音符必须采用编辑后的轨迹，重新导出不能堆积空轨',()=>{
  const src=fixture({upper:true}),p=read(src);
  const n=first(p);n.startTime+=1/96;
  n.expression.points.push({type:'cc',number:74,at:.95,value:X.up(39)});
  const out=M.write(p,1),back=read(out);
  assert.equal(first(back).startTime,5/96);
  assert.ok(first(back).expression.points.some(x=>x.number===74&&x.value>>>25===39));
  assert.deepEqual(M.write(save(back),1),out);
});
test('改普通控制器与添加新音后绝不回滚到原件',()=>{
  const p=read(fixture()),m=p.tracks.find(t=>t.channel===0);
  m.events.find(e=>e.number===11).value=37;
  const b=read(M.write(p));
  const t=b.tracks.find(t=>t.notes.length);
  const l=E.compile(b).lanes.get(t);
  const n=first(b);
  assert.ok(t.events.some(e=>e.number===11&&e.value===37)||n.expression.points.some(x=>x.number===11&&x.value>>>25===37)||l.at(n.startTime).cc[11]===37);
  t.notes.push({midiNote:79,startTime:1,endTime:1.5,velocity:100});
  assert.ok(read(M.write(b)).tracks.some(t=>t.notes.some(n=>n.midiNote===79)));
});

test('连续移动再导出恢复隐藏的管理轨及原分区，不额外分配空轨',()=>{
  for(const upper of [false,true])for(const manager of [false,true]){
    const src=fixture({format:1,upper,manager,port:2});
    let p=read(src);
    for(let i=0;i<3;i++){
      first(p).startTime+=1/96;
      const out=i%2?M.write(M.exchange(p).project,1):M.write(p,1);
      assert.equal(new DataView(out.buffer).getUint16(10),3);
      p=save(read(out));
      const row=p.tracks.find(t=>t.notes.length);
      assert.equal(row.midiPort,2);
      assert.equal(row.mpe.manager,upper?15:0);
      assert.equal(row.patch,'0:5');
      assert.equal(Math.round(first(p).startTime*96),5+i);
    }
  }
});
test('相同频道不同端口的逐音表情各自占用本端口的分区，具名设备不折成端口 0',()=>{
  const p=Project.create();
  p.tracks=[{midiPort:1},{midiPort:256,midiDevice:'Desk B'}].map((fields,i)=>Project.track('0:'+(14+i),i,{
    ...fields,channel:2,name:'Port '+i,notes:[{midiNote:61,startTime:0,endTime:.5,velocity:78+i,
      expression:{range:12,points:[{at:.25,type:'bend',value:X.up(8000+i*600,14)}]}}]}));
  const plan=M.expressionPlan(p);
  assert.equal(plan.managers.size,2);
  assert.throws(()=>M.write(p,0),/端口/);
  for(const out of [M.write(p),M.write(M.exchange(p).project)]){
    const q=read(out);
    for(const [i,t] of p.tracks.entries()){
      const v=q.tracks.find(a=>a.midiPort===t.midiPort&&a.notes.length);
      assert.equal(v.midiDevice,t.midiDevice);
      assert.equal(v.patch,t.patch);
      assert.equal(v.notes[0].expression.points.find(x=>x.at===.25&&x.type==='bend').value>>>18,8000+i*600);
    }
    assert.deepEqual(M.write(q),out);
  }
});
