'use strict';

// Same classic script on Pages and in the standalone editor. All executable
// sources are fixed at build time. Files only ever cross as File/data.
const DocumentIO=(()=>{
  const modules=['events','key-pressure','expression','takes','clip-links','track-folders','techniques',
    'smf-ports','smf-extra','project','smf-document','smf-tuning','mpe-source','midi','midi2',
    'audio-file','midi-region','midi-export','reference-audio','chords','lyrics','notation','musicxml'];
  const sources=['assets/tonal.min.js',...modules.map(name=>'js/'+name+'.js')];

  async function processFile({file,ext,title}){
    if(ext==='json'){
      const raw=JSON.parse(await file.text());
      return {project:Project.parse(raw,title),fx:raw.fx};
    }
    if(ext==='xml'||ext==='musicxml'||ext==='mxl')return MusicXML.open(file,title);
    if(ext==='midi2')return Midi2.read(await file.arrayBuffer(),title);
    if(file.size>SmfExtra.maxOriginal&&SmfExtra.riff(new DataView(await file.slice(0,4).arrayBuffer())))
      throw Error(SmfExtra.tooLarge);
    const result=Midi.read(await file.arrayBuffer(),title);
    const source=result.project.smf?.sequence||result.project.midiFile;
    if(ext==='kar'&&source&&!source.container){
      source.container='kar';
      if(source.format===1)Midi.routeKar(result.project);
    }
    return result;
  }
  function scoreBlob(project,tracks,ext){
    const xml=MusicXML.write(project,tracks);
    return ext==='mxl'?MusicXML.archive(xml):new Blob([xml],{type:MusicXML.media+'+xml'});
  }
  if(typeof document==='undefined'){
    if(typeof MusicXML==='undefined'){
      const version=location.search;
      importScripts(...sources.map(src=>'../'+src+(src.startsWith('js/')?version:'')));
    }
    let prepared;
    self.onmessage=async ({data})=>{
      if(data.lang)self.I18n={lang:data.lang};
      try{
        if(data.midi){
          prepared=MidiExport.unpack(data.midi);
          postMessage({review:prepared.view});
        }else if(data.midiWrite){
          // Encode the exact projection the user reviewed, once. The UI can
          // supply ZIP captions, never a different format or consent flag.
          const job=prepared;
          prepared=null;
          const progress=(part,total)=>postMessage({part,total});
          postMessage({blob:job.write(data.labels,progress),notice:job.notice});
        }else if(data.file){
          // This is the JSON-safe project model used by undo and by save.
          // A single string avoids a main-thread structured clone per note.
          const result=await processFile(data);
          postMessage({result:JSON.stringify(result)});
        }else{
          const project=JSON.parse(data.score);
          postMessage({blob:scoreBlob(project,data.selection.map(i=>project.tracks[i]),data.ext)});
        }
      }catch(err){postMessage({error:err.message||String(err)});}
    };
    postMessage({ready:true});
    return;
  }

  const entry=document.currentScript;
  const tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const inline=entry.src?null:new Map([...document.scripts].filter(node=>node.dataset.kmSource)
    .map(node=>[node.dataset.kmSource,node]));
  function background(data,signal,midi){
    if(signal.aborted||typeof Worker==='undefined')return Promise.resolve(null);
    return new Promise((resolve,reject)=>{
      let worker,url,timeout,started=false;
      function end(value,error){
        clearTimeout(timeout);
        signal.removeEventListener('abort',cancel);
        worker?.terminate();
        if(url)URL.revokeObjectURL(url);
        if(error)reject(error);else resolve(value);
      }
      const cancel=()=>end(null);
      const failed=()=>end(null,started?Error(tr('文件处理意外中断','File processing was interrupted')):null);
      try{
        if(inline){
          const body=[...sources.map(src=>inline.get(src).textContent),entry.textContent];
          url=URL.createObjectURL(new Blob([body.join('\n;\n')],{type:'text/javascript'}));
        }
        worker=new Worker(url||entry.src);
        // Restrictive CSP, missing worker support or a cold offline cache
        // can prevent a start. Never retry a parse failure on the UI thread.
        timeout=setTimeout(failed,12000);
        signal.addEventListener('abort',cancel,{once:true});
        worker.onerror=e=>{e.preventDefault();failed();};
        worker.onmessageerror=failed;
        worker.onmessage=({data:reply})=>{
          if(signal.aborted)return;
          if(reply.ready){
            clearTimeout(timeout);
            try{worker.postMessage({...data,lang:I18n.lang});started=true;}
            catch{end(null);}
          }else if(reply.error)end(null,Error(reply.error));
          else if(reply.review){
            try{
              midi.ready(reply.review,labels=>{
                if(!signal.aborted)worker.postMessage({midiWrite:true,labels});
              });
              if(!reply.review.allowed)end({});
            }catch(error){end(null,error);}
          }else if(reply.part)midi.progress(reply.part,reply.total);
          else end(reply);
        };
      }catch{end(null);}
    });
  }

  let current;
  const cancel=()=>{
    if(!current||current.signal.aborted)return false;
    current.abort();return true;
  };
  window.addEventListener('pagehide',cancel);
  function notice(file,stop){
    const root=document.createElement('div');
    root.className='documentJob';
    root.innerHTML='<div role="status"><strong></strong><small translate="no"></small></div><button type="button"></button>';
    root.querySelector('strong').textContent=tr('正在读取工程…','Opening project…');
    root.querySelector('small').textContent=file.name;
    const button=root.querySelector('button');
    button.onkeydown=e=>{if(['Enter','Space','Tab'].includes(e.code))e.stopPropagation();};
    button.textContent=tr('取消','Cancel');button.onclick=stop;
    const delay=setTimeout(()=>{(dialog.open?dialog:document.body).append(root);},140);
    return ()=>{
      clearTimeout(delay);
      if(!root.isConnected)return;
      root.inert=true;
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)return root.remove();
      root.classList.add('leaving');
      setTimeout(()=>root.remove(),170);
    };
  }
  async function read(file,apply){
    cancel();
    const controller=current=new AbortController(),{signal}=controller;
    const base=s.p,revision=s.last,owner=dialog.open?dialog.firstElementChild:null;
    const valid=()=>!signal.aborted&&s.p===base&&s.last===revision&&!s.recording&&!roll.down&&
      (dialog.open?dialog.firstElementChild:null)===owner;
    const ext=file.name.split('.').pop().toLowerCase(),title=file.name.replace(/\.[^.]*$/,'');
    const large=ext==='mxl'||file.size>=({xml:262144,musicxml:262144,json:393216}[ext]||49152);
    let applying=false;
    const hide=large?notice(file,()=>controller.abort()):()=>{};
    try{
      const data={file,ext,title};
      const result=large?await background(data,signal):null;
      if(signal.aborted)return;
      if(!result&&large)await new Promise(done=>setTimeout(done,0));
      if(signal.aborted)return;
      const project=result?JSON.parse(result.result):await processFile(data);
      if(valid()){
        applying=true;
        return await apply(project,valid);
      }
      if(!signal.aborted)toast(tr('当前编辑已保留，请重新打开文件','Your edits were kept. Open the file again.'));
    }catch(err){if(applying||valid())throw err;}
    finally{
      hide();
      if(current===controller)current=null;
    }
  }
  async function exportScore(project,tracks,ext,signal){
    const {midiFile,...score}=project;
    const data={score:JSON.stringify(score),selection:tracks.map(t=>project.tracks.indexOf(t)),ext};
    const response=await background(data,signal);
    if(signal.aborted)return;
    return response?.blob||scoreBlob(project,tracks,ext);
  }
  async function exportMidi(midi,controller,ready,progress){
    cancel();
    current=controller;
    const {signal}=controller;
    try{
      const response=await background({midi},signal,{ready,progress});
      if(signal.aborted||response)return response;
      // Missing worker support or blocked startup. Keep the same projection
      // and loss checks, yielding before each synchronous fallback stage.
      await new Promise(done=>setTimeout(done,0));
      if(signal.aborted)return;
      const job=MidiExport.unpack(midi);
      const labels=await new Promise(resolve=>{
        signal.addEventListener('abort',()=>resolve(null),{once:true});
        ready(job.view,resolve);
        if(!job.view.allowed)resolve(null);
      });
      if(signal.aborted||!job.view.allowed)return;
      await new Promise(done=>setTimeout(done,0));
      if(!signal.aborted)return {blob:job.write(labels,progress),notice:job.notice};
    }finally{
      if(current===controller)current=null;
    }
  }
  return {read,cancel,exportScore,scoreBlob,exportMidi};
})();
