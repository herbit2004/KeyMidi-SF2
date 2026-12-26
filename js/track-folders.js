'use strict';

// The project stays flat. A folder adds a mix stage and a view of the original
// track objects. Folding never edits a project, the audible set or track order.
const TrackFolders=(()=>{
  const valid=id=>typeof id==='string' && /^[a-zA-Z0-9._:-]{1,80}$/.test(id);
  function fresh(used){
    let id;
    do{id='GF-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));}while(used.has(id));
    return id;
  }
  function parse(p,raw,number){
    const ids=new Set();
    if(raw==null)return ids;
    if(!Array.isArray(raw))throw Error('轨道组列表有误');
    if(raw.length)p.folders=raw.map(g=>{
      if(!valid(g?.id)||ids.has(g.id)||typeof g.name!=='string'||!g.name.trim())throw Error('轨道组名称或标识有误');
      ids.add(g.id);
      return {id:g.id,name:g.name.trim().slice(0,48),level:number(g.level??1,0,2,'组音量'),mute:!!g.mute,solo:!!g.solo};
    });
    return ids;
  }
  function setMembers(p,folder,tracks){
    if(!p.folders?.includes(folder))return false;
    const wanted=new Set(tracks);
    for(const t of p.tracks){
      if(wanted.has(t))t.folder=folder.id;
      else if(t.folder===folder.id)delete t.folder;
    }
    return true;
  }
  function create(p,name,tracks=[]){
    if(!name?.trim())return null;
    const id=fresh(new Set(p.folders?.map(g=>g.id)));
    const g={id,name:name.trim().slice(0,48),level:1,mute:false,solo:false};
    (p.folders??=[]).push(g);
    setMembers(p,g,tracks);
    return g;
  }
  function remove(p,folder){
    if(!setMembers(p,folder,[]))return false;
    p.folders.splice(p.folders.indexOf(folder),1);
    if(!p.folders.length)delete p.folders;
    return true;
  }
  // Importing tracks from a second project must never let a reused ID route
  // to a pre-existing folder. Call before appending the incoming tracks.
  function rekey(incoming,existing){
    const used=new Set(existing.folders?.map(g=>g.id)),ids=new Map();
    for(const g of incoming.folders||[]){
      const id=used.has(g.id)?fresh(used):g.id;
      ids.set(g.id,id);g.id=id;used.add(id);
    }
    for(const t of incoming.tracks)if(t.folder){
      if(ids.has(t.folder))t.folder=ids.get(t.folder);
      else delete t.folder;
    }
    return incoming.folders||[];
  }
  function mix(p){
    const byId=new Map(p.folders?.map(g=>[g.id,g]));
    const folder=t=>byId.get(t.folder);
    const level=t=>(t.level??1)*(folder(t)?.level??1);
    const groupSolo=p.tracks.some(t=>t.visible && folder(t)?.solo);
    const eligible=t=>!groupSolo || folder(t)?.solo;
    const solo=p.tracks.some(t=>t.visible && t.solo && eligible(t) && !folder(t)?.mute);
    const audible=t=>!!(t.visible && !t.mute && !folder(t)?.mute && eligible(t) && level(t)>0 && (!solo||t.solo));
    return {folder,level,audible};
  }
  function layout(p,folds=new Set()){
    const rows=[],tracks=[],lines=new Map(),position=new Map(),trackIndex=new Map();
    const byId=new Map(p.folders?.map(g=>[g.id,{folder:g,members:[]}]));
    p.tracks.forEach((t,index)=>{trackIndex.set(t,index);byId.get(t.folder)?.members.push(t);});
    function track(t){
      const line=rows.length;
      lines.set(t,line);position.set(t,tracks.length);
      rows.push({line,t,index:trackIndex.get(t),position:tracks.length});
      tracks.push(t);
    }
    function header(row){
      const {folder,members}=row;
      row.folded=folds.has(folder.id);row.line=rows.length;
      rows.push(row);
      for(const t of members)if(row.folded)lines.set(t,row.line);else track(t);
    }
    for(const t of p.tracks){
      const row=byId.get(t.folder);
      if(!row)track(t);
      else if(t===row.members[0])header(row);
    }
    for(const row of byId.values())if(!row.members.length)header(row);
    return {rows,tracks,lines,position,trackIndex};
  }
  function move(p,t,row,view=layout(p)){
    const origin=p.tracks.indexOf(t);
    if(origin<0||!row||row.t===t)return false;
    const dest=row.folder?.id??row.t?.folder;
    if(row.folder && !p.folders?.includes(row.folder))return false;
    const anchor=row.folder?row.members[0]:row.t;
    if(anchor===t)return false;
    let index=anchor?p.tracks.indexOf(anchor):p.tracks.length;
    if(index<0)return false;
    // On a group header insert before its first child. On a track keep the
    // existing up/down drag semantics, including in a non-contiguous group.
    if(origin<index)index--;
    if(!row.folder && view.lines.get(t)<row.line)index++;
    p.tracks.splice(origin,1);
    p.tracks.splice(index,0,t);
    if(dest)t.folder=dest;else delete t.folder;
    return true;
  }
  return {parse,create,setMembers,remove,rekey,mix,layout,move};
})();
if(typeof module!=='undefined')module.exports=TrackFolders;
