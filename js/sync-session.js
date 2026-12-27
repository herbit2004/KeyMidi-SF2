'use strict';

// Swap the editing workspace, never the user's document, draft identifier or
// undo chain. Returning from collaboration restores the exact previous objects.
const SyncSession=(()=>{
  const S=typeof module!=='undefined'?require('./sync-core'):SyncCore;
  const fields=['p','documentRef','undoList','redoList','last','lastGroup','lastChange','clipboard',
    'selected','active','position','loop','recordMode','capture','controls','linkState','practiceRate','practiceClock'];
  return class SyncSession{
    constructor(session){
      this.s=session;this.prior=null;this.ref={syncBranch:true};this.applying=false;
    }
    get current(){return !!this.prior&&this.s.documentRef===this.ref;}
    open(score){
      const s=this.s;
      if(this.prior||s.recording)throw Error('busy');
      this.applying=true;
      try{
        s.stop(false);s.allOff();
        this.prior=Object.fromEntries(fields.map(k=>[k,s[k]]));
        s.undoList=[];s.redoList=[];s.selected=new Set();s.clipboard=[];s.controls=new Map();
        s.load(score,this.ref);
        s.undoList.length=0;s.redoList.length=0;s.last=s.snapshot();s.lastGroup='';
      }catch(e){this.restore();throw e;}
      finally{this.applying=false;}
    }
    read(){
      if(!this.current)throw Error('closed');
      const score=S.capture(this.s.p,true);
      // Newly drawn objects have just received their stable identities.
      const next=this.s.snapshot();
      if(next.data!==this.s.last.data)this.s.last=next;
      return score;
    }
    apply(score){
      if(!this.current)throw Error('closed');
      const s=this.s;
      if(s.recording||s.live.size||s.running)throw Error('busy');
      const chosen=new Set([...s.selected].map(n=>n._km).filter(Boolean)),active=s.current?._km;
      this.applying=true;
      try{
        s.p=S.localize(score,s.p);
        s.active=Math.max(0,s.p.tracks.findIndex(t=>t._km===active));
        s.selected=new Set(s.p.tracks.flatMap(t=>t.notes.filter(n=>chosen.has(n._km))));
        s.controls.clear();
        if(!s.p.range)s.loop=false;
        s.commit();
      }finally{this.applying=false;}
    }
    restore(){
      if(!this.prior)return;
      const s=this.s;
      this.applying=true;
      try{
        s.stop(false);s.allOff();
        for(const k of fields)s[k]=this.prior[k];
        // End any step entry or temporary performance capture enabled
        // in the copy. Its events must not follow us into the original.
        s.recordTools?.document(s.documentRef);
        this.prior=null;s.refresh();s.change('init');
      }finally{this.applying=false;}
    }
  };
})();
if(typeof module!=='undefined')module.exports=SyncSession;
