'use strict';

// Keep listings and large payloads separate. Version metadata and content,
// as well as each original bank and its label, commit in one transaction.
class ProjectVault {
  constructor(factory,name='keymidi-sf2-local'){
    this.factory=factory;this.name=name;
  }
  static key(){
    return globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  }
  static message(error){
    if(error?.name==='QuotaExceededError')return '本地空间不足，请先保存 JSON';
    if(error?.name==='SecurityError'||error?.name==='InvalidStateError')return '当前浏览器限制本地存储，请保存 JSON';
    return error?.message||'本地存储不可用，请保存 JSON';
  }
  static describe(p,text){
    return {title:p.title,when:Date.now(),bytes:new Blob([text]).size,tracks:p.tracks.length,
      notes:p.tracks.reduce((n,t)=>n+t.notes.length,0)};
  }
  async database(){
    if(this.pending)return this.pending;
    if(!this.factory)throw Error('浏览器未提供本地工程库，请保存 JSON');
    this.pending=new Promise((resolve,reject)=>{
      let abandoned=false;
      const request=this.factory.open(this.name,1);
      request.onupgradeneeded=()=>{
        for(const key of ['works','drafts','bodies','fonts','files'])request.result.createObjectStore(key,{keyPath:'id'});
      };
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>{abandoned=true;reject(Error('请先关闭其他旧版 KeyMidi 页签，再打开工程库'));};
      request.onsuccess=()=>{
        const db=request.result;
        if(abandoned){db.close();return;}
        db.onversionchange=()=>{db.close();this.pending=null;};
        db.onclose=()=>{this.pending=null;};
        resolve(db);
      };
    });
    try{return await this.pending;}catch(e){this.pending=null;throw e;}
  }
  async transact(names,write,run){
    const db=await this.database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(names,write?'readwrite':'readonly');
      const stores=Object.fromEntries(names.map(n=>[n,tx.objectStore(n)]));
      let result,error;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(error||tx.error||Error('操作被浏览器中止，未写入数据'));
      const next=(req,fn)=>{req.onsuccess=()=>{
        try{result=fn(req.result);}catch(err){error=err;tx.abort();}
      };};
      try{run(stores,next);}catch(err){error=err;tx.abort();}
    });
  }
  list(key){
    return this.transact([key],false,(stores,next)=>next(stores[key].getAll(),items=>items.sort((a,b)=>b.when-a.when)));
  }
  get(store,id){
    return this.transact([store],false,(stores,next)=>next(stores[store].get(id),v=>v));
  }
  save(id,info,text,label=''){
    id=id||ProjectVault.key();
    const item={...info,id:ProjectVault.key(),label:String(label||'').slice(0,64)};
    return this.transact(['works','bodies'],true,({works,bodies},next)=>{
      next(works.get(id),work=>{
        const history=work?.history||[];
        history.unshift(item);
        const record={id,...info,history};
        bodies.add({id:item.id,text});
        works.put(record);
        return record;
      });
    });
  }
  archive(id,archived){
    return this.transact(['works'],true,({works},next)=>next(works.get(id),row=>{
      if(!row)throw Error('工程不存在');
      works.put({...row,archived});return row;
    }));
  }
  draft(id,project,info,text){
    return this.transact(['drafts','bodies'],true,({drafts,bodies},next)=>{
      next(drafts.getAll(),rows=>{
        const item={...info,id,project};
        const keep=rows.filter(d=>d.id!==id).sort((a,b)=>b.when-a.when);
        for(const old of keep.slice(7)){drafts.delete(old.id);bodies.delete(old.id);}
        drafts.put(item);bodies.put({id,text});return item;
      });
    });
  }
  async recent(){
    return this.transact(['drafts','bodies'],false,({drafts,bodies},next)=>{
      next(drafts.getAll(),rows=>{
        const first=rows.sort((a,b)=>b.when-a.when)[0];
        if(first)next(bodies.get(first.id),value=>value?{...first,text:value.text}:null);
      });
    });
  }
  storeBank(font,blob){
    const meta={id:font.id,filename:font.filename,bytes:blob.size,when:Date.now(),presets:font.presets.length};
    return this.transact(['fonts','files'],true,({fonts,files},next)=>{
      files.put({id:meta.id,blob});
      next(fonts.put(meta),()=>meta);
    });
  }
  // Commit all explicitly retained media together. Reference recordings
  // are separate from fonts and never included in a project or draft body.
  storeResources(fonts,reference){
    return this.transact(['fonts','files'],true,stores=>{
      const when=Date.now();
      for(const font of fonts){
        const blob=font.sourceFile,id=font.id;
        stores.files.put({id,blob});
        stores.fonts.put({id,when,filename:font.filename,bytes:blob.size,presets:font.presets.length});
      }
      if(reference){
        const {id,name}=reference.descriptor;
        stores.files.put({id,when,filename:name,kind:'audio',blob:reference.file});
      }
    });
  }
  references(){
    const range=IDBKeyRange.bound('ref-','ref-\uffff');
    return this.transact(['files'],false,({files},next)=>next(files.getAll(range),rows=>
      rows.filter(r=>r.kind==='audio').map(({id,when,filename,kind,blob})=>({id,when,filename,kind,bytes:blob.size}))));
  }
  removeBank(id){
    return this.transact(['fonts','files'],true,({fonts,files})=>{fonts.delete(id);files.delete(id);});
  }
  async close(){
    const db=await this.pending;db?.close();this.pending=null;
  }
}
if(typeof module!=='undefined')module.exports=ProjectVault;
