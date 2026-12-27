'use strict';
// Runs only in tests/workflow.html's disposable iframe. Downloads are
// intercepted as in-memory blobs. No file picker, speakers or MIDI ports.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const ok=(v,why)=>{if(!v)throw Error(why);};
  const frame=async()=>{await Motion.settled();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));};
  const choose=(id,value)=>{
    const item=$(id);item.value=value;
    ok(item.value===value,id+' '+value);item.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const en=I18n.lang==='en',message=(zh,english)=>en?english:zh;
  const p=Project.create();p.title='CC7';
  p.tracks=[['Keys <A>',1.76,121],['Keys B',1.61,119],['Bass',1.27,107]].map(([name,level,value],i)=>
    Project.track(i===2?'0:32':'0:0',i,{channel:i,name,level,transpose:i?-1:1,detune:[-2,1,0][i],
      notes:[{startTime:0,endTime:1,midiNote:55+i,velocity:94,release:35}],
      events:[{beat:0,type:'cc',number:7,value}]}));
  loadProject(p);s.loop=false;await frame();
  const before=JSON.stringify(s.p);
  const output=async()=>{
    const old=HTMLAnchorElement.prototype.click;
    let url;
    try{
      HTMLAnchorElement.prototype.click=function(){url=this.href;};
      ok(!$('smfSave').disabled,'Cannot save '+$('smfStatus').textContent);
      $('smfSave').click();
    }finally{HTMLAnchorElement.prototype.click=old;}
    ok(url?.startsWith('blob:'),'Missing download');
    const bytes=await(await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);await frame();
    return bytes;
  };
  function parse(bytes,include=true){
    const p=Midi.read(bytes,'test').project;
    return p.tracks.sort((a,b)=>a.channel-b.channel).map(t=>{
      const n=t.notes[0];
      const st=Project.events.compile(p,false).lanes.get(t).at(0,n.onOrder);
      ok(Math.abs(st.fine-(include?[-2,1,0][t.channel]:0))<.00611,'Tuning '+st.fine);
      ok(n.velocity===94&&n.release===35&&n.startTime===0&&n.endTime===1,'Note data');
      return [t.events.find(e=>e.type==='cc'&&e.number===7)?.value,n.midiNote];
    });
  }
  function zip(bytes){
    const v=new DataView(bytes),list=[];
    let i=0;
    while(v.getUint32(i,true)===0x04034b50){
      const n=v.getUint32(i+18,true),start=i+30+v.getUint16(i+26,true)+v.getUint16(i+28,true);
      const entry=bytes.slice(start,start+n);
      ok(AudioFile.checksum(new Uint8Array(entry))===v.getUint32(i+14,true),'Bad ZIP CRC');
      list.push(...parse(entry));i=start+n;
    }
    ok(v.getUint32(i,true)===0x02014b50,'No ZIP directory');
    return list;
  }
  function fits(){
    for(const id of ['smfBody','smfVolume','smfVolumeRows','smfTuning']){
      const el=$(id);
      ok(el.scrollWidth<=el.clientWidth+1,id+' overflow '+el.scrollWidth+'/'+el.clientWidth);
    }
    if(en)ok(!/[\u3400-\u9fff]/u.test($('smfVolume').innerText),'Untranslated '+$('smfVolume').innerText);
  }
  for(const [format,width,keep] of [['0',320,true],['1',390,false],['zip',1280,true]]){
    parent.document.getElementById('subject').style.width=width+'px';await frame();
    MidiRegions.exportDialog();await frame();
    ok($('smfVolume').hidden,'Raw preview changed');
    choose('smfType',format);choose('smfMix','mix');await frame();
    ok(!$('smfTuning').hidden&&$('smfTune').checked&&$('smfTuneRange').textContent.startsWith('-2 … +1'),'Fine tuning omitted');
    ok(!$('smfVolume').hidden&&$('smfBalance').checked,'No automatic balance');
    ok($('smfVolumeGain').textContent.includes('−4.07 dB'),'Common gain '+$('smfVolumeGain').textContent);
    $('smfVolumeWhy').click();await frame();
    ok($('smfVolumeDetails').open,'Details');
    const list=()=>$('smfVolumeRows').textContent;
    ok(list().includes('Keys <A>')&&list().includes('Keys B')&&!list().includes('Bass'),'Affected parts '+list());
    ok(list().includes('161 → 127')&&list().includes('151 → 119'),'Balanced values '+list());
    fits();
    $('smfBalance').click();await frame();fits();
    ok(list().includes('151 → 127')&&$('smfVolumeWhy').textContent.includes('4.07 dB'),'Limit warning');
    if(keep)$('smfBalance').click();
    await frame();fits();
    const bytes=await output(),result=format==='zip'?zip(bytes):parse(bytes);
    ok(JSON.stringify(result)===JSON.stringify(keep?[[127,56],[119,55],[95,56]]:[[127,56],[127,55],[121,56]]),'Written CC7 '+result);
    ok(JSON.stringify(s.p)===before,'Source mutation');
    report(format+' · '+width+' px · '+message(keep?'保留平衡':'逐轨限幅',keep?'Balanced':'Per-part limit')+' · '+result.map(r=>r[0]));
  }
  MidiRegions.exportDialog();await frame();choose('smfMix','mix');choose('smfScope','current');await frame();
  ok($('smfVolumeRows').children.length===1,'Scope ignored');
  $('smfTune').click();await frame();ok(!$('smfTune').checked,'Cannot disable tuning');
  parse(await output(),false);
  MidiRegions.exportDialog();await frame();choose('smfScope','current');
  choose('smfMix','raw');await frame();ok($('smfVolume').hidden&&$('smfTuning').hidden,'Mix leaked into original');
  const raw=parse(await output(),false);
  ok(JSON.stringify(raw)==='[[121,55]]','Raw mutation '+raw);
  ok(JSON.stringify(s.p)===before,'Raw export changed source');
  report(message('写入 −2 / +1 音分，可单独取消。仅当前轨和原始事件保持不变。','Tuning −2 / +1 cents and opt-out. Current track and original events verified.'));
};
