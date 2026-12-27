'use strict';

// Pure document and merge operations. An identity belongs to a working copy,
// never to the user's original project, bank, file handle or browser account.
const SyncCore=(()=>{
  const P=typeof module!=='undefined'?require('./project'):Project;
  const schema='keymidi.sync.1',maxBytes=8*1024*1024;
  const lists=new Set(['tracks','notes','events','clips','tempos','markers','meters','sections',
    'folders','chords','velocityProfiles','articulations','umpControls','points']);
  const ID=/^[a-f0-9]{24}$/;
  const isId=v=>typeof v==='string'&&ID.test(v);
  const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const size=text=>new TextEncoder().encode(text).length;
  const assert=(ok,code='invalid')=>{if(!ok)throw Error(code);};
  const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
  function token(){
    const bytes=new Uint8Array(12);
    globalThis.crypto.getRandomValues(bytes);
    return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  function parse(text,max=maxBytes){
    assert(typeof text==='string'&&text.length<=max&&size(text)<=max,'size');
    const result=JSON.parse(text);
    const walk=(x,d)=>{
      if(x==null||typeof x!=='object')return;
      assert(d<32);
      for(const key of Object.keys(x)){
        assert(key!=='__proto__'&&key!=='constructor'&&key!=='prototype');
        walk(x[key],d+1);
      }
    };
    walk(result,0);
    return result;
  }
  function equal(a,b){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
  }
  const privateFields={
    markers:['midiText','midiTextAt','midiEncoding','midiPrefix','midiDevice','midiPort'],
    tracks:['midiText','midiEncoding'],tempos:['midiTempoTail','midiTempoTailAt'],meters:['midiMeterTail','midiMeterTailAt']
  };
  const builtin=profile=>profile?.fontId==='builtin';
  const byPoint=(a,b)=>a.at-b.at||(a.after||0)-(b.after||0);
  function clean(p){
    // Opaque SysEx, embedded SMF 2 sequences, reference tracks and unmapped
    // UMP words can contain device data or filenames. Strip before parsing.
    assert(object(p)&&Array.isArray(p.tracks)&&p.tracks.length>0);
    const input={...p,tracks:p.tracks.map(t=>{
      const row={...t};
      delete row.fontId;delete row.fontName;delete row.midiText;delete row.midiEncoding;
      if(row.midiDevice)row.midiDevice='Port '+(row.midiPort+1);
      return row;
    })};
    for(const field of ['markers','tempos','meters']){
      const keys=privateFields[field];
      if(field!=='markers')for(const key of keys)delete input[key];
      if(Array.isArray(p[field]))input[field]=p[field].map(row=>{
        const item={...row};
        for(const key of keys)delete item[key];
        return item;
      });
    }
    delete input.font;delete input.reference;delete input.midiFile;
    // An instrument velocity preset also carries a local bank fingerprint.
    // Share built-in presets and explicit track curves, never these bindings.
    if(Array.isArray(input.velocityProfiles)){
      input.velocityProfiles=input.velocityProfiles.filter(builtin);
      if(!input.velocityProfiles.length && p.velocityProfiles.length)delete input.velocityProfiles;
    }
    if(input.smf?.division)input.smf={division:input.smf.division};
    else delete input.smf;
    if(input.midi2)input.midi2={...input.midi2,extra:[]};
    if(input.meta)input.meta=input.meta.filter(m=>m.type===89&&m.data?.length>=2).map(({beat,type,data})=>({beat,type,data:data.slice(0,2)}));
    const score=P.parse(input);
    delete score.font;delete score.reference;
    // JSON serialization also drops undefined optional values in old projects.
    return copy(score);
  }
  function capture(project,mutate=false,strict=false,merging=false){
    const result=clean(project);
    const prefix=token().slice(0,16),seen=new Set();
    let count=0;
    function assign(source,target,field){
      if(!target||typeof target!=='object')return;
      if(Array.isArray(target)){
        let rows=Array.isArray(source)?source:[];
        if(lists.has(field)&&target.length&&target.every(object)){
          if(['events','markers','tempos','meters','umpControls'].includes(field))rows=rows.slice().sort(P.events.compare);
          if(field==='points')rows=rows.slice().sort(byPoint);
          if(field==='velocityProfiles')rows=rows.filter(builtin);
          if(strict)assert(rows.length===target.length,'identity');
          for(let i=0;i<target.length;i++){
            const row=rows[i],item=target[i];
            let key=row?._km;
            if(!isId(key)||seen.has(key)){
              // A local duplicate operation gets a fresh identity. A merge
              // cannot invent one to hide two competing destinations.
              assert(!strict && !(merging && seen.has(key)),'identity');
              do{key=prefix+(++count).toString(16).padStart(8,'0');}while(seen.has(key));
              if(mutate&&object(row))row._km=key;
            }
            item._km=key;seen.add(key);
            assign(row,item,'');
          }
        }else{
          // Nested take banks and custom chord parts stay under Project.parse.
          for(let i=0;i<target.length;i++)if(object(target[i]))assign(rows[i],target[i],'');
        }
      }else{
        for(const [k,v] of Object.entries(target))if(v&&typeof v==='object')assign(source?.[k],v,k);
      }
    }
    assign(project,result,'');
    if(strict)assert(equal(result,project),'schema');
    const raw=JSON.stringify(result);
    assert(raw.length<=maxBytes-2048&&size(raw)<=maxBytes-2048,'size');
    return result;
  }
  // Reattach only local resources of the same working document. A guest
  // never inherits references or bank assignments from a different document.
  function localize(score,prior){
    const current=copy(score);
    if(!prior)return current;
    for(const [field,keys] of Object.entries(privateFields)){
      if(field==='tempos'||field==='meters')for(const key of keys)if(prior[key]!=null)current[key]=prior[key];
      const local=new Map((prior[field]||[]).filter(t=>isId(t._km)&&keys.some(k=>t[k]!=null)).map(t=>[t._km,t]));
      for(const row of current[field]||[]){
        const old=local.get(row._km);
        if(old)for(const key of keys)if(old[key]!=null)row[key]=old[key];
      }
    }
    const localProfiles=prior.velocityProfiles?.filter(v=>!builtin(v));
    if(localProfiles?.length)current.velocityProfiles=[...current.velocityProfiles||[],...copy(localProfiles)];
    const old=new Map(prior.tracks.map(t=>[t._km,t])),names=new Map();
    for(const t of prior.tracks)if(t.midiPort>=256 && t.midiDevice){
      if(!names.has(t.midiPort))names.set(t.midiPort,t.midiDevice);
      else if(names.get(t.midiPort)!==t.midiDevice)names.set(t.midiPort,null);
    }
    for(const t of current.tracks){
      const earlier=old.get(t._km);
      if(earlier?.midiDevice&&t.midiPort===earlier.midiPort)t.midiDevice=earlier.midiDevice;
      else if(names.get(t.midiPort))t.midiDevice=names.get(t.midiPort);
      if(earlier&&earlier.patch===t.patch)for(const k of ['fontId','fontName'])if(earlier[k]!=null)t[k]=earlier[k];
    }
    for(const k of ['reference','font'])if(prior[k]!=null)current[k]=copy(prior[k]);
    // The MIDI archive contains scalars and an immutable base64 string.
    // Reuse that string instead of round-tripping up to 16 MiB per edit.
    if(prior.midiFile)current.midiFile={...prior.midiFile};
    if(prior.midi2?.extra?.length&&current.midi2)current.midi2.extra=copy(prior.midi2.extra);
    if(prior.smf){
      for(const k of ['sysex','sequence','orphanOffs'])if(prior.smf[k]!=null)(current.smf??={})[k]=copy(prior.smf[k]);
    }
    if(prior.meta?.length){
      // A key-signature message has no sync identity. Preserve local
      // extension bytes by occurrence at this beat, never by remote bytes.
      const groups=new Map();
      for(const e of prior.meta)if(e.type===89&&e.data.length>=2){
        if(!groups.has(e.beat))groups.set(e.beat,{next:0,events:[]});
        groups.get(e.beat).events.push(e);
      }
      for(const e of current.meta||[])if(e.type===89&&groups.has(e.beat)){
        const group=groups.get(e.beat),src=group.events[group.next++];
        if(!src)continue;
        if(src.data.length>2)e.data=e.data.concat(src.data.slice(2));
        for(const k of ['source','midiPort','midiDevice','midiPrefix'])if(src[k]!=null)e[k]=src[k];
      }
      const local=prior.meta.filter(e=>e.type!==89||e.data.length<2);
      if(local.length)current.meta=(current.meta||[]).concat(copy(local)).sort(P.events.compare);
    }
    return current;
  }
  const identityArray=v=>Array.isArray(v)&&v.every(x=>object(x)&&isId(x._km));
  function settleRows(score,base,local,incoming,kept,conflict){
    let tracks=score.tracks;
    if(!tracks)return score;
    // A move across tracks appears as removal plus insertion. Choosing
    // the edit at the old location rejects the other side's insertion.
    if(kept.size)tracks=tracks.map(t=>{
      let row=t;
      for(const k of ['notes','events','clips','umpControls']){
        if(!t[k]?.some(x=>kept.has(x._km) && kept.get(x._km)!==t._km))continue;
        if(row===t)row={...t};
        row[k]=t[k].filter(x=>!kept.has(x._km)||kept.get(x._km)===t._km);
      }
      return row;
    });
    const result=tracks===score.tracks?score:{...score,tracks};
    if(!base || !tracks.some(t=>t.events.length || t.umpControls?.length))return result;
    // Two curve gestures can both place a brand new point on one channel,
    // even on different source tracks. Never let MTrk order decide which
    // value survives. Existing wire ties and ordered packet runs are intact.
    const existing=new Set(),added=new Map();
    function visit(p,side){
      for(const t of p.tracks)for(const key of ['events','umpControls'])for(const e of t[key]||[]){
        if(!side)existing.add(e._km);
        else if(!existing.has(e._km))added.set(e._km,(added.get(e._km)||0)|side);
      }
    }
    visit(base,0);visit(local,1);
    if(!added.size)return result;
    visit(incoming,2);
    const points=new Map(),drop=new Set();
    for(const t of tracks){
      const bus=t.channel==null?t._km:P.events.channelKey(t);
      for(const key of ['events','umpControls'])for(const e of t[key]||[]){
        const branch=added.get(e._km);
        if(!branch || branch===3 || P.events.orderAt(e.midiOrder,e.beat))continue;
        // Selectors, relative increments, program/bank sequences and channel
        // modes are commands. Two identical messages may mean two actions.
        if(e.status>=4 || e.type==='program' || e.type==='cc' &&
            (e.number>=120 || [0,6,32,38,96,97,98,99,100,101].includes(e.number)))continue;
        const route=[bus,e.beat,e.type,e.number,e.status,e.bank,e.index].join('/');
        const slot=points.get(route)||{};
        if(slot[branch])slot.multiple=true;
        slot[branch]={owner:t._km,key,e};points.set(route,slot);
      }
    }
    for(const {1:a,2:b,multiple} of points.values()){
      if(!a || !b || multiple)continue;
      const same=a.e.value===b.e.value && a.e.midi2===b.e.midi2;
      const keep=same?a.e:conflict(['tracks',a.owner,a.key,a.e._km,'$point'],undefined,a.e,b.e);
      drop.add(keep===a.e?b.e._km:a.e._km);
    }
    if(!drop.size)return result;
    return {...result,tracks:tracks.map(t=>{
      const row={...t};
      for(const k of ['events','umpControls'])if(t[k])row[k]=t[k].filter(e=>!drop.has(e._km));
      return row;
    })};
  }
  function merge(base,local,incoming,choices={}){
    const conflicts=[],kept=new Map();
    function conflict(path,a,b,c){
      const id=path.join('/');
      const decision=choices[id];
      if(decision!=='local'&&decision!=='incoming')conflicts.push({id,path,base:a,local:b,incoming:c});
      const chosen=decision==='incoming'?c:b;
      if(chosen && a?._km && (!b||!c) && path[0]==='tracks' && path.length===4)kept.set(a._km,path[1]);
      return chosen;
    }
    function combine(a,b,c,path){
      if(equal(b,c)||equal(a,c))return b;
      if(equal(a,b))return c;
      if(object(a)&&object(b)&&object(c)){
        const out={};
        for(const k of new Set([...Object.keys(a),...Object.keys(b),...Object.keys(c)])){
          const result=combine(a[k],b[k],c[k],path.concat(k));
          if(result!==undefined)out[k]=result;
        }
        return out;
      }
      if((identityArray(a)||a==null)&&identityArray(b)&&identityArray(c)&&lists.has(path.at(-1))){
        const maps=[a||[],b,c].map(items=>new Map(items.map(e=>[e._km,e])));
        const ids=[...new Set(maps.flatMap(m=>[...m.keys()]))];
        const merged=new Map();
        for(const id of ids){
          const value=combine(maps[0].get(id),maps[1].get(id),maps[2].get(id),path.concat(id));
          if(value!==undefined)merged.set(id,value);
        }
        // A reorder on one side commutes with additions on either side.
        const common=maps.map(m=>[...m.keys()].filter(k=>maps.every(x=>x.has(k))));
        const ordered=['tracks','folders','clips','sections'].includes(path.at(-1));
        let side=1;
        if(ordered&&!equal(common[0],common[2])){
          if(equal(common[0],common[1]))side=2;
          else if(!equal(common[1],common[2]))side=conflict(path.concat('$order'),...common)===common[2]?2:1;
        }
        const sequence=[...new Set([...maps[side].keys(),...maps[3-side].keys(),...ids])];
        const rows=sequence.filter(k=>merged.has(k)).map(k=>merged.get(k));
        if(['events','markers','tempos','meters','umpControls'].includes(path.at(-1)))rows.sort(P.events.compare);
        if(path.at(-1)==='points')rows.sort(byPoint);
        return rows;
      }
      return conflict(path,a,b,c);
    }
    let result=combine(base,local,incoming,[]);
    try{
      // Colliding tempo positions and invalid cross-field combinations are
      // conflicts too. The canonical parser must not discard either edit.
      result=settleRows(result,base,local,incoming,kept,conflict);
      const valid=capture(result,false,false,true);
      if(['tempos','meters'].some(k=>result[k]?.length!==valid[k]?.length))throw Error('timeline');
      result=valid;
    }catch{
      conflicts.length=0;
      result=conflict(['$document'],base,local,incoming);
    }
    return {score:result,conflicts};
  }
  function revision(score,project=token(),parents=[]){
    assert(isId(project)&&parents.length<=2&&parents.every(isId));
    return {schema,project,id:token(),parents:[...new Set(parents)],created:Date.now(),score};
  }
  function validate(r){
    assert(object(r)&&r.schema===schema&&isId(r.project)&&isId(r.id),'schema');
    assert(Array.isArray(r.parents)&&r.parents.length<=2&&r.parents.every(k=>isId(k)&&k!==r.id)&&new Set(r.parents).size===r.parents.length);
    assert(Number.isSafeInteger(r.created)&&r.created>0&&r.created<=8640000000000000);
    return {schema,project:r.project,id:r.id,parents:r.parents.slice(),created:r.created,score:capture(r.score,false,true)};
  }
  function decode(text,legacyFile=false){
    const r=parse(text),profiles=r?.score?.velocityProfiles;
    // Older on-disk snapshots could contain an external instrument ID.
    // It cannot be rebound safely. Discard only that obsolete private
    // mapping before normal strict validation. Peer packets remain strict.
    if(legacyFile===true && Array.isArray(profiles)){
      const allowed=profiles.filter(v=>builtin(v)||typeof v?.fontId!=='string'||!v.fontId);
      if(allowed.length!==profiles.length){
        if(allowed.length)r.score.velocityProfiles=allowed;
        else delete r.score.velocityProfiles;
      }
    }
    return validate(r);
  }
  function encode(r){
    const text=JSON.stringify(r);
    assert(size(text)<=maxBytes,'size');
    return text;
  }
  function heads(rows){
    const byId=new Map(),used=new Set();
    for(const r of rows){
      assert(!byId.has(r.id)||equal(byId.get(r.id),r),'duplicate');
      byId.set(r.id,r);for(const p of r.parents)used.add(p);
    }
    const result=[...byId.values()].filter(r=>!used.has(r.id)).sort((a,b)=>b.created-a.created||a.id.localeCompare(b.id));
    assert(!rows.length||result.length,'cycle');
    return result;
  }
  function common(rows,a,b){
    const byId=new Map(rows.map(x=>[x.id,x]));
    function ancestors(id){
      const depth=new Map([[id,0]]),queue=[id];
      for(let i=0;i<queue.length;i++){
        const r=byId.get(queue[i]);
        for(const p of r?.parents||[])if(!depth.has(p)){depth.set(p,depth.get(r.id)+1);queue.push(p);}
      }
      return depth;
    }
    const left=ancestors(a.id),right=ancestors(b.id);
    let best=null,d=Infinity;
    for(const [id,n] of left){
      const steps=n+(right.get(id)??Infinity);
      if(steps<d&&byId.has(id)){best=byId.get(id);d=steps;}
    }
    return best;
  }
  // Delta payloads splice immutable JSON strings only. A peer cannot address
  // an object path, call a function, or merge an unchecked object by key.
  function delta(parent,r){
    assert(parent.project===r.project&&r.parents.includes(parent.id));
    const left=JSON.stringify(parent.score),right=JSON.stringify(r.score);
    let i=0,j=0;
    const length=Math.min(left.length,right.length);
    while(i<length&&left.charCodeAt(i)===right.charCodeAt(i))i++;
    while(j<length-i&&left.charCodeAt(left.length-j-1)===right.charCodeAt(right.length-j-1))j++;
    return {kind:'edit',parent:parent.id,id:r.id,parents:r.parents,created:r.created,start:i,
      remove:left.length-i-j,insert:right.slice(i,right.length-j)};
  }
  function patched(parent,m){
    assert(m.kind==='edit'&&m.parent===parent.id&&m.parents?.includes(parent.id),'base');
    const source=JSON.stringify(parent.score);
    assert(Number.isInteger(m.start)&&m.start>=0&&Number.isInteger(m.remove)&&m.remove>=0&&m.start+m.remove<=source.length);
    assert(typeof m.insert==='string'&&m.insert.length+source.length-m.remove<=maxBytes,'size');
    const body=source.slice(0,m.start)+m.insert+source.slice(m.start+m.remove);
    return validate({schema,project:parent.project,id:m.id,created:m.created,parents:m.parents,score:parse(body)});
  }
  function describe(score){
    let notes=0,events=0;
    for(const t of score.tracks){notes+=t.notes.length;events+=t.events.length;}
    return {title:score.title,tracks:score.tracks.length,notes,events};
  }
  return {schema,maxBytes,token,isId,copy,parse,size,equal,capture,localize,merge,revision,validate,decode,encode,heads,common,delta,patched,describe};
})();
if(typeof module!=='undefined')module.exports=SyncCore;
