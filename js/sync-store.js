'use strict';

// A folder contains immutable, self-contained snapshots. A filename is an
// index entry. Listing never opens unrelated files or recurses into folders.
const SyncStore=(()=>{
  const S=typeof module!=='undefined'?require('./sync-core'):SyncCore;
  const pattern=/^KeyMidi1-([a-f0-9]{24})-(\d{1,16})-([a-f0-9]{24})(?:-([a-f0-9]{24}))?(?:-([a-f0-9]{24}))?\.kmsync\.json$/;
  const filename=r=>['KeyMidi1',r.project,String(r.created),r.id,...r.parents].join('-')+'.kmsync.json';
  function entry(name){
    const match=pattern.exec(name);
    if(!match)return null;
    const [,project,time,id,a,b]=match,created=Number(time),parents=[a,b].filter(Boolean);
    if(!Number.isSafeInteger(created)||created<=0||created>8640000000000000||parents.includes(id)||a&&a===b)return null;
    return {project,created,id,parents};
  }
  async function readFile(file){
    if(!file || file.size>S.maxBytes)throw Error('size');
    return S.decode(await file.text(),true);
  }
  class Folder {
    constructor(handle){
      this.directory=handle;
      this.writer=null;
      this.known=new Set();
      this.pending=false;
    }
    check(){if(!this.directory)throw Error('closed');}
    async list(id){
      this.check();
      const result=[];
      for await(const handle of this.directory.values()){
        this.check();
        if(handle.kind!=='file')continue;
        const item=entry(handle.name);
        if(item&&(!id||item.project===id)){
          // A cancelled createWritable may leave a zero-length placeholder.
          // It never becomes a parent or hides the previous valid snapshot.
          if(!this.known.has(handle.name)){
            if(!(await handle.getFile()).size)continue;
            this.check();this.known.add(handle.name);
          }
          result.push(item);
        }
      }
      this.check();
      return result.sort((a,b)=>b.created-a.created||a.id.localeCompare(b.id));
    }
    async read(row){
      this.check();
      const name=filename(row);
      if(!entry(name))throw Error('invalid');
      const handle=await this.directory.getFileHandle(name);
      this.check();
      const file=await handle.getFile();
      this.check();
      const r=await readFile(file);
      this.check();
      if(filename(r)!==name)throw Error('identity');
      return r;
    }
    async append(r){
      this.check();
      if(this.pending)throw Error('busy');
      const clean=S.validate(r),name=filename(clean),text=S.encode(clean);
      this.pending=true;
      try{
        // Never open an existing name for writing. Random revision IDs mean
        // two independent writers naturally create two distinct heads.
        try{await this.directory.getFileHandle(name);throw Error('exists');}
        catch(e){if(e.name!=='NotFoundError')throw e;}
        this.check();
        const handle=await this.directory.getFileHandle(name,{create:true});
        this.check();
        if((await handle.getFile()).size)throw Error('exists');
        this.check();
        const stream=await handle.createWritable({mode:'exclusive'});
        this.writer=stream;
        try{
          this.check();
          if((await handle.getFile()).size)throw Error('exists');
          this.check();await stream.write(text);
          this.check();await stream.close();
        }catch(error){
          try{await stream.abort();}catch{}
          throw error;
        }finally{this.writer=null;}
        this.check();
        return clean;
      }finally{this.pending=false;}
    }
    close(){
      this.directory=null;this.known.clear();
      if(this.writer){
        try{this.writer.abort().catch(()=>{});}catch{}
      }
    }
  }
  // A locally edited snapshot is recorded before attempting reconciliation.
  // A crash or a simultaneous remote commit leaves both branches readable.
  class Branch {
    constructor(folder,revision){
      this.folder=folder;
      this.head=revision;
      this.pending=null;
      this.busy=false;
      this.closed=false;
    }
    check(){if(this.closed)throw Error('closed');}
    static async start(folder,score){
      const root=await folder.append(S.revision(score));
      return new Branch(folder,root);
    }
    async save(score,parents){
      const next=S.revision(score,this.head.project,parents);
      const result=await this.folder.append(next);
      this.check();this.head=result;return result;
    }
    // Both windows may have seen the same two divergent tips before
    // either user resolved them. A resolution only supersedes this review
    // when one unambiguous tip contains both of its original parents.
    async resolution(){
      this.check();
      const rows=await this.folder.list(this.head.project);
      this.check();
      const {remote}=this.pending;
      if(!rows.some(r=>r.id===this.head.id)||!rows.some(r=>r.id===remote.id))throw Error('missing');
      const complete=S.heads(rows).filter(t=>S.common(rows,t,this.head)?.id===this.head.id&&
        S.common(rows,t,remote)?.id===remote.id);
      if(complete.length!==1)return null;
      const settled=await this.folder.read(complete[0]);
      this.check();this.head=settled;this.pending=null;
      return settled;
    }
    async checkResolution(local){
      this.check();
      if(this.busy||!this.pending||!S.equal(local,this.head.score))return null;
      this.busy=true;
      try{return await this.resolution();}
      finally{this.busy=false;}
    }
    async resolve(local,choices){
      this.check();
      if(!this.pending||this.busy)throw Error('busy');
      if(!S.equal(local,this.head.score))throw Error('stale');
      const {remote,base}=this.pending;
      this.busy=true;this.followed=false;
      try{
        const settled=await this.resolution();
        if(settled){this.followed=true;return settled;}
        const result=S.merge(base?.score,this.head.score,remote.score,choices);
        if(result.conflicts.length)throw Error('unresolved');
        await this.save(result.score,[this.head.id,remote.id]);
        this.pending=null;
        return this.head;
      }finally{this.busy=false;}
    }
    async sync(local){
      this.check();
      if(this.busy)throw Error('busy');
      this.busy=true;
      try{
        if(!S.equal(local,this.head.score)){
          await this.save(local,[this.head.id]);
          this.pending=null;
        }
        const rows=await this.folder.list(this.head.project);
        this.check();
        if(!rows.some(r=>r.id===this.head.id))throw Error('missing');
        const tips=S.heads(rows);
        // A newer descendant can be adopted without a merge or a write.
        if(!tips.some(r=>r.id===this.head.id)){
          const child=tips.find(t=>S.common(rows,t,this.head)?.id===this.head.id);
          if(!child)throw Error('missing');
          const updated=await this.folder.read(child);
          this.check();this.head=updated;
        }
        this.pending=null;
        for(const tip of tips){
          if(tip.id===this.head.id||S.common(rows,tip,this.head)?.id===tip.id)continue;
          const remote=await this.folder.read(tip);
          const matched=S.common(rows,this.head,remote);
          const base=matched?await this.folder.read(matched):null;
          this.check();
          const result=S.merge(base?.score,this.head.score,remote.score);
          if(result.conflicts.length){
            this.pending={base,remote,conflicts:result.conflicts};
            break;
          }
          const merged=await this.save(result.score,[this.head.id,remote.id]);
          rows.push(merged);
        }
        return this.head;
      }finally{this.busy=false;}
    }
    close(){this.closed=true;this.pending=null;this.folder.close();}
  }
  return {filename,entry,readFile,Folder,Branch};
})();
if(typeof module!=='undefined')module.exports=SyncStore;
