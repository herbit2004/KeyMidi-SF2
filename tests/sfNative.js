'use strict';
// Each embedded waveform has 60 ms of generated sine and a 46-frame guard.
// No recording or third-party bank is embedded in these probes.
function nativeFixture({minor=4,samples=[{}],zones=[{id:0}],global,
    presets=[{program:0}],low=false}={}){
  const word=n=>[n&255,n>>>8&255],dword=n=>[...word(n),...word(n>>>16)];
  const row=(...values)=>values.flatMap(word);
  const text=(s,n=s.length)=>Array.from(s.padEnd(n,'\0'),c=>c.charCodeAt(0));
  const chunk=(id,data)=>[...text(id),...dword(data.length),...data,...(data.length%2?[0]:[])];
  const group=(id,...chunks)=>chunk('LIST',[...text(id),...chunks.flat()]);
  const headers=[],pcm=[],bits=[];
  for(const [i,s] of samples.entries()){
    const start=pcm.length/2,size=960;
    headers.push(...text('sample-'+i,20),...dword(start),...dword(start+(s.size??size)),
      ...dword(start+(s.ls??160)),...dword(start+(s.le??640)),...dword(s.rate??16000),
      s.root??60,(s.cents||0)&255,...row(s.link||0,s.type??1));
    for(let j=0;j<size+46;j++){
      const n=j<size?Math.round(2400000*Math.sin(2*Math.PI*(s.hz||200)*j/16000)):0;
      pcm.push(...word(n>>8));bits.push(n&255);
    }
  }
  const sdta=group('sdta',chunk('smpl',pcm),low?chunk('sm24',low===true?bits:[...bits,0,0]):[]);
  function table(prefix,rows,hasGlobal=false){
    const bags=[],gens=[],mods=[],target=prefix==='p'?41:53;
    const bag=()=>bags.push(...row(gens.length/4,mods.length/10));
    for(const [i,z] of rows.entries()){
      bag();
      for(const [n,v] of z.gen||[])gens.push(...row(n,v));
      if(!hasGlobal || i)gens.push(...row(target,z.id||0));
      for(const [src,dest,val,aux=0,shape=0] of z.mod||[])mods.push(...row(src,dest,val,aux,shape));
    }
    bag();
    return [chunk(prefix+'bag',bags),chunk(prefix+'mod',[...mods,...row(0,0,0,0,0)]),
      chunk(prefix+'gen',[...gens,...row(0,0)])];
  }
  const inst=global?[global,...zones]:zones;
  const phdr=(name,program,bank,bag)=>[...text(name,20),...row(program,bank,bag),...Array(12).fill(0)];
  const info=group('INFO',chunk('ifil',row(2,minor)),chunk('isng',text('EMU8000\0')),chunk('INAM',text('Native probe\0\0')));
  const pdta=group('pdta',
    chunk('phdr',[...presets.flatMap((p,i)=>phdr('probe'+i,p.program||0,p.bank||0,i)),...phdr('EOP',0,0,presets.length)]),
    ...table('p',presets),
    chunk('inst',[...text('sine',20),...word(0),...text('EOI',20),...word(inst.length)]),
    ...table('i',inst,!!global),chunk('shdr',[...headers,...text('EOS',46)]));
  return new Uint8Array(chunk('RIFF',[...text('sfbk'),...info,...sdta,...pdta])).buffer;
}
function stereoProbe(){
  return {
    samples:[{type:4,link:1,root:72,cents:-33},{type:2,link:0}],
    zones:[
      {id:0,gen:[[5,-5],[17,-500],[46,48],[51,-1],[54,1]],mod:[[148,51,-12]]},
      {id:1,gen:[[5,16],[17,500],[54,1]],mod:[[148,51,12]]}
    ]
  };
}
if(typeof module!=='undefined')module.exports={nativeFixture,stereoProbe};
else{
  window.addEventListener('load',()=>{
    const check=()=>ready?parent.loaded():setTimeout(check,40);check();
  });
  window.workflow=async report=>{
    const assert=(condition,message)=>{if(!condition)throw Error(message);};
    const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
    const rate=32000;
    async function render(font,expression,duration=.5,velocity=127){
      const ctx=new OfflineAudioContext(2,rate*.64,rate);
      const engine=new Sampler(()=>ctx);
      engine.font=font;engine.ctx=ctx;engine.effects=false;
      // Inspect the sampler signal before any reverb or master limiting.
      engine.buses=[ctx.createGain(),ctx.createGain()];
      for(const bus of engine.buses)bus.connect(ctx.destination);
      engine.play({patch:'0:0'},60,velocity,0,duration,true,undefined,expression);
      return ctx.startRendering();
    }
    const peak=(v,start,end)=>v.subarray(Math.round(rate*start),Math.round(rate*end))
      .reduce((p,x)=>Math.max(p,Math.abs(x)),0);
    const cc={type:'cc',number:20,value:127,beat:.18};
    const expression={initial:Project.events.state(),changes:[{event:cc,offset:.18}]};
    const upload=async(bytes,name)=>{
      await importBanks([new File([bytes],name+'.sf2')]);await paint();
    };
    await upload(nativeFixture(stereoProbe()),'Stereo');
    const bank=audio.font;
    assert(dialog.open && !$('bankIssues') && bank.presets[0].regions.length===2,'有效双声道音色导入');
    dialog.close();await paint();
    const wave=await render(bank,expression);
    const left=wave.getChannelData(0),right=wave.getChannelData(1);
    let error=0;
    for(let i=0;i<left.length;i++)error=Math.max(error,Math.abs(left[i]-right[i]));
    const crossings=(v,a,b)=>{
      let count=0;
      for(let i=rate*a;i<rate*b;i++)if(v[i-1]<=0 && v[i]>0)count++;
      return count/(b-a);
    };
    const first=crossings(right,.04,.14),last=crossings(right,.31,.46);
    assert(peak(right,.25,.45)>.02 && error<1e-5 && Math.abs(first-200)<16 && Math.abs(last-400)<16,
      '立体声联动 '+error+' / '+first+' / '+last);
    report('Stereo · '+wave.length+' frames · Δ '+error.toExponential(2)+' · '+Math.round(first)+' → '+Math.round(last)+' Hz');
    const loop=new SoundFont(nativeFixture({zones:[{gen:[[38,-1200],[54,3]]}]}));
    const held=(await render(loop)).getChannelData(0);
    const glide=KeyVoice.expression(null,{velocity:127},{n:{midiNote:60,startTime:0},from:48,time:.32},b=>b,.5);
    const sliding=(await render(loop,glide)).getChannelData(0);
    const early=crossings(sliding,.02,.1),late=crossings(sliding,.36,.46);
    assert(early>=100&&early<=130&&Math.abs(late-200)<11,'Glide frequency '+early+' → '+late);
    const strength=async low=>{
      const env=KeyVoice.expression(null,{velocity:37},{low},t=>t,.5);
      return peak((await render(loop,env,.5,37)).getChannelData(0),.08,.25);
    };
    const ratio=(await strength(127))/(await strength(0));
    assert(ratio>1.03&&ratio<1.09,'CC88 velocity ratio '+ratio);
    report('Portamento · '+Math.round(early)+' → '+Math.round(late)+' Hz · CC88 ×'+ratio.toFixed(4));
    const cut=(await render(loop,{initial:Project.events.state(),changes:[],cut:.375})).getChannelData(0);
    assert(peak(held,.43,.49)>.03 && peak(held,.505,.52)>.01 && peak(held,.57,.63)<1e-5,'松键播放尾段');
    assert(peak(cut,.27,.36)>.03 && peak(cut,.4,.6)<1e-5,'提前切音改变了之前的循环');
    report('Loop → release / cut · '+held.length+' frames · before cut '+peak(cut,.27,.36).toFixed(4));
    // TimGM MusicBox cancels the legacy cutoff modulator. The after-attack
    // waveform should differ only by velocity gain for the same sample.
    const live=audio.builtin,preset=live.index.get('0:10'),key=60;
    const play=async velocity=>{
      const ctx=new OfflineAudioContext(2,rate*.18,rate),engine=new Sampler(()=>ctx);
      engine.font=live;engine.ctx=ctx;engine.effects=false;engine.buses=[ctx.destination,ctx.destination];
      engine.play({patch:preset.key},key,velocity,0,.15,true);
      return (await ctx.startRendering()).getChannelData(0);
    };
    const low=await play(63),high=await play(64);
    const a=peak(low,.01,.11),b=peak(high,.01,.11);
    let timError=0;
    for(let j=320;j<3520;j++)timError=Math.max(timError,Math.abs(low[j]/a-high[j]/b));
    assert(a>1e-6 && b>a && timError<1e-4,'TimGM 63/64 '+timError+' / '+a+' / '+b);
    report('TimGM MusicBox · normalized Δ '+timError.toExponential(2));
    const partial=nativeFixture({samples:[{type:4,link:1,le:1200},{type:0x8002}],
      zones:[{gen:[[54,1]]},{id:1}]});
    await upload(partial,'Partial');
    const banner=$('bankIssues')?.textContent||'';
    for(const item of I18n.lang==='en'?['External ROM','Invalid loops','Broken stereo']:['外部 ROM','无效循环','立体声链接']){
      assert(banner.includes(item),'部分分区提示 '+item+' / '+banner);
    }
    const previous=audio.font;
    await upload(nativeFixture({samples:[{type:0x8001}]}),'ROM');
    assert(audio.font===previous && $('regionInfo').textContent.includes(I18n.lang==='en'?'External ROM':'外部 ROM'),
      '拒绝无内嵌样本音色 '+$('regionInfo').textContent);
    report('Worker parse, partial mapping, failed import preserved previous bank · '+banner);
  };
}
