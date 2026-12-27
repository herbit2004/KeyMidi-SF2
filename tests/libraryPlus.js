'use strict';

window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const cases=await (await fetch('tests/catalog-cases.json')).json(),ids=Object.keys(cases);
  const list=await Songbook.list();
  assert(!list.errors.length && ids.length===list.rows.length && ids.every(id=>list.rows.some(r=>r.id===id)),'内置目录不完整');
  assert(audio.builtin && audio.builtin.major===2 && audio.builtin.index.size===136,'内置 TimGM6mb 未就绪');
  assert(typeof testDBName==='string' && testDBName.startsWith('keymidi-qa-') && testDB,'隔离的浏览器测试库不可用');
  // The workflow fixture disables application storage. Use only its random,
  // dedicated test database and delete it after both success and failure.
  const db=new ProjectVault(testDB,testDBName);
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  let count=0,tracks=0,frames=0;
  const patches=new Set();
  const preferred={rhythm:'128:',clair:'0:0',swan:'0:42',dorma:'0:24'};
  const json=p=>JSON.stringify(p);
  async function render(id){
    // One short, strong attack per project. Prefer different instruments.
    // No additional pitches or musical material are generated here.
    const pool=[];
    for(const t of s.p.tracks)if(s.audible(t)){
      const preferredPatch=preferred[id]?.endsWith(':')?t.patch.startsWith(preferred[id]):t.patch===preferred[id];
      const n=t.notes.find(n=>!n.muted && n.velocity>=48 && n.endTime-n.startTime>.055 && n.endTime-n.startTime<4);
      if(n)pool.push({t,n,score:(preferredPatch?4:0)+(patches.has(t.patch)?0:1)});
    }
    pool.sort((a,b)=>b.score-a.score);
    assert(pool.length,id+' · 无可用渲染片段');
    const {t,n}=pool[0];s.selected=new Set([n]);
    const options={scope:'selection',rate:44100,bits:32,tail:.2,fx:false,normalize:false};
    const plan=Bounce.plan(s,options),job=plan.jobs[0];
    assert(plan.jobs.length===1 && job.rows.length===1 && job.rows[0].n===n && job.rows[0].t===t,id+' · 选区路由错误');
    assert(!plan.missing.length && plan.builtin===audio.builtin,id+' · 内置音色匹配失败');
    const {buffer,silent:unmatched}=await Bounce.render(plan,job,()=>{});
    const sec=s.timing.seconds(n.endTime)-s.timing.seconds(n.startTime)+options.tail;
    const expected=Math.ceil(options.rate*sec-1e-7);
    assert(!unmatched && buffer.numberOfChannels===2 && buffer.sampleRate===options.rate &&
      buffer.length===plan.frames && buffer.length-plan.crop===expected && plan.output===expected,
      id+' · 渲染帧长、通道或分区异常');
    const wav=new DataView(await (await Bounce.run(plan)).blob.arrayBuffer());
    assert(wav.byteLength===56+8*expected && wav.getUint32(52,true)===8*expected,id+' · WAV 帧数');
    let energy=0,peak=0,active=0;
    for(let c=0;c<buffer.numberOfChannels;c++){
      const samples=buffer.getChannelData(c).subarray(plan.crop);
      let maxDiff=0;
      for(let i=0;i<samples.length;i++){
        const sample=wav.getFloat32(56+(i*2+c)*4,true);
        maxDiff=Math.max(maxDiff,Math.abs(sample-samples[i]));
        const m=Math.abs(sample);
        peak=Math.max(peak,m);energy+=sample*sample;
        if(m>1e-6)active++;
      }
      assert(maxDiff<1e-5,id+' · 选区 WAV 与处理块裁切不一致，差值 '+maxDiff);
    }
    const rms=Math.sqrt(energy/(2*expected));
    assert(Number.isFinite(peak) && Number.isFinite(rms) && peak>1e-5 && rms>1e-6 && active>128,id+' · 未得到有效的音频信号');
    s.selected.clear();patches.add(t.patch);frames+=expected;
  }
  try{
    const test=await db.database();
    assert(test.name===testDBName && !(await db.list('works')).length,'工程库未隔离');
    for(const id of ids){
      const row=list.rows.find(x=>x.id===id),data=await Songbook.copy(row);
      const p=data.project,source=json(p),info=Songbook.details(p);
      assert(json([p.tracks.length,info.notes,info.events,p.ppq])===json(cases[id]),id+' · 工程数据与基准不一致');
      assert(await Catalog.load(id),id+' · 载入曲库工程');await frame();
      assert(json(s.p)===source && s.owners.size===info.notes && $('tracks').children.length===s.trackView.rows.length && $('tracks').querySelectorAll('.track[data-index]').length===p.tracks.length,id+' · 音轨或音符未载入');
      if(I18n.lang==='en'){
        const captions=[displayTitle(),...s.p.tracks.map(displayTrackName),...(s.p.folders||[]).map(displayFolderName),
          ...s.p.sections.map(m=>displayMarker(m.name)),...s.p.markers.map(m=>displayMarker(m.text)),
          ...document.querySelectorAll('#tracks .trackName,#tracks .folderTrack span')].map(el=>el.textContent??el);
        const missing=captions.filter(name=>/[\u3400-\u9fff]/.test(name));
        assert(!missing.length,id+' · 未翻译的原版标签 '+missing.slice(0,6).join(','));
      }
      const before=s.snapshot().data;
      const reference=Project.json(s.p,s.p.font,data.fx,0);
      const first=await db.save(null,ProjectVault.describe(s.p,reference),reference,'原始版本');
      const n=s.current.notes.find(n=>n.velocity>0&&!n.muted);
      assert(n,id+' · 当前轨无音符');
      s.selected=new Set([n]);s.setVelocity(n.velocity===127?126:n.velocity+1);
      await frame();
      const edited=s.snapshot().data;
      assert(edited!==before,id+' · 改动力度未入历史');
      const secondBody=Project.json(s.p,s.p.font,data.fx,0);
      const next=await db.save(first.id,ProjectVault.describe(s.p,secondBody),secondBody,'改动力度');
      assert(next.history.length===2 && next.history[1].id===first.history[0].id,id+' · 版本归属错误');
      for(const [i,snapshot] of [edited,before].entries()){
        const record=await db.get('bodies',next.history[i].id);
        assert(record && json(Project.parse(JSON.parse(record.text)))===snapshot,id+' · 版本内容不一致');
      }
      $('undo').click();await frame();assert(s.snapshot().data===before,id+' · 撤销失败');
      $('redo').click();await frame();assert(s.snapshot().data===edited,id+' · 重做失败');
      $('undo').click();await frame();
      await render(id);
      assert(s.snapshot().data===before && json((await Songbook.copy(row)).project)===source,id+' · 演奏或渲染改写工程');
      count+=info.notes;tracks+=p.tracks.length;
      if((ids.indexOf(id)+1)%4===0)report('已校验 '+(ids.indexOf(id)+1)+' 个工程 · 双版本回读、撤销重做及非静音 SF2 抽检');
    }
    assert((await db.list('works')).length===ids.length,'存在版本串写');
    const sum=i=>Object.values(cases).reduce((n,row)=>n+row[i],0);
    assert(tracks===sum(0) && count===sum(1) && patches.size>=4,'内置素材覆盖不完整');
    report(ids.length+' 个工程 · '+tracks+' 轨 · '+count+' 个音符 · '+(ids.length*2)+' 个隔离快照逐个回读');
    report('每曲抽检 1 个实际音符 · '+patches.size+' 个内置音色 · '+frames+' 帧双声道 44.1 kHz · 无输出文件');
  }finally{
    if(s.running)s.stop();s.allOff();
    clearTimeout(draftTimer);savedDraft=true;
    await db.close();
    await new Promise((resolve,reject)=>{
      const task=testDB.deleteDatabase(testDBName);
      task.onsuccess=resolve;task.onerror=()=>reject(task.error);task.onblocked=()=>reject(Error('隔离库被占用'));
    });
  }
};
