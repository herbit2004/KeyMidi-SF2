'use strict';

// A two-person room. The host arbitrates simultaneous revisions. A guest
// never overwrites unacknowledged edits or resolves a conflict by timestamp.
const SyncLink=(()=>{
  const S=typeof module!=='undefined'?require('./sync-core'):SyncCore;
  const check=(v,code='invalid')=>{if(!v)throw Error(code);};
  const protocol='keymidi.sync.v1',chunkLength=3600,maxPayload=S.maxBytes*2+4096;
  function code(){return S.token().slice(0,20).toUpperCase();}
  function normalizeCode(value){
    const normalized=String(value).replace(/[\s-]/g,'').toUpperCase();
    check(/^[0-9A-F]{20}$/.test(normalized),'code');
    return normalized;
  }
  class Replica{
    constructor(host,send,apply,notice=()=>{}){
      this.host=host;this.send=send;this.apply=apply;this.notice=notice;
      this.head=null;this.known=new Map();this.pending=null;this.waiting=false;
      this.total=0;this.cost=new Map();
    }
    remember(r){
      if(this.known.has(r.id))return;
      const n=JSON.stringify(r.score).length;
      this.known.set(r.id,r);this.cost.set(r.id,n);this.total+=n;
      for(const [id] of this.known){
        if(this.known.size<=100&&this.total<32*1024*1024)break;
        if(id===r.id||id===this.head?.id||id===this.pending?.remote.id||id===this.pending?.base.id)continue;
        this.known.delete(id);this.total-=this.cost.get(id);this.cost.delete(id);
      }
    }
    start(score){
      check(this.host&&!this.head);
      this.head=S.revision(score);this.remember(this.head);
      this.send({kind:'score',revision:this.head});
    }
    post(score,extraParent=null){
      const previous=this.head;
      const next=S.revision(score,previous.project,extraParent?[previous.id,extraParent]:[previous.id]);
      this.head=next;this.remember(next);
      this.send(S.delta(previous,next));
      return next;
    }
    publish(score){
      check(this.head,'base');
      if(S.equal(this.head.score,score))return false;
      this.post(score);
      if(this.pending)this.findConflicts();
      return true;
    }
    adopt(next){
      this.head=next;this.remember(next);
      this.waiting=false;this.pending=null;
      this.apply(next.score);this.notice('synced');
    }
    findConflicts(){
      const {base,remote}=this.pending;
      const result=S.merge(base.score,this.head.score,remote.score);
      if(result.conflicts.length){
        this.pending.conflicts=result.conflicts;
        this.send({kind:'hold',id:remote.id});
        this.notice('conflict');
      }else{
        this.pending=null;
        this.adopt(this.post(result.score,remote.id));
      }
    }
    resolve(choices){
      check(this.host&&this.pending,'stale');
      const {base,remote}=this.pending;
      const result=S.merge(base.score,this.head.score,remote.score,choices);
      check(!result.conflicts.length,'unresolved');
      this.pending=null;
      this.adopt(this.post(result.score,remote.id));
    }
    receive(message){
      if(message.kind==='score'){
        check(!this.host&&!this.head);
        this.adopt(S.validate(message.revision));return;
      }
      check(this.head,'base');
      if(message.kind==='hold'){
        check(!this.host&&S.isId(message.id));
        this.waiting=true;this.notice('waiting');return;
      }
      check(message.kind==='edit'&&Array.isArray(message.parents));
      check(!this.host||message.parents.length===1);
      const parent=this.known.get(message.parent);
      check(parent,'base');
      const incoming=S.patched(parent,message);
      if(this.known.has(incoming.id)){
        check(S.equal(this.known.get(incoming.id),incoming),'duplicate');return;
      }
      this.remember(incoming);
      if(incoming.parents.includes(this.head.id)){
        this.adopt(incoming);return;
      }
      if(!this.host){
        // The authoritative peer must also have received our branch. Wait
        // for a descendant that includes it before replacing this copy.
        this.waiting=true;this.notice('waiting');return;
      }
      const previous=this.pending;
      if(previous)check(previous.remote.id===parent.id,'base');
      this.pending={base:previous?.base||parent,remote:incoming,conflicts:[]};
      this.findConflicts();
    }
  }
  // Only a random invitation and two ephemeral endpoints participate. Peers
  // receive no score metadata until both have explicitly confirmed the pair.
  class Pair{
    constructor(host,write,handlers={}){
      this.host=host;this.write=write;this.handlers=handlers;
      this.self=S.token();this.peer=null;this.challenge='';this.mine=false;this.theirs=false;
      this.ready=false;this.closed=false;this.inbox=null;this.sequence=0;this.received=0;
      this.outbox=[];this.sending=false;this.bytes=0;
    }
    envelope(type,fields={}){
      return JSON.stringify({v:1,type,from:this.self,to:this.peer,...fields});
    }
    async pump(){
      if(this.sending)return;
      this.sending=true;
      try{
        while(this.outbox.length&&!this.closed){
          const message=this.outbox.shift();
          this.bytes-=message.length;await this.write(message);
        }
      }catch{this.close('connection',false);}
      finally{this.sending=false;}
    }
    queue(type,fields){
      check(!this.closed,'closed');
      const text=this.envelope(type,fields);
      this.bytes+=text.length;
      if(this.bytes>maxPayload*2){this.close('size');throw Error('size');}
      this.outbox.push(text);this.pump();
    }
    start(){if(!this.host)this.queue('knock');}
    confirm(){
      check(this.peer&&this.challenge&&!this.closed,'pair');
      if(this.mine)return;
      this.mine=true;this.queue('ok',{challenge:this.challenge});
      this.advance();
    }
    advance(){
      if(!this.ready&&this.mine&&this.theirs){
        this.ready=true;this.handlers.ready?.();
      }else this.handlers.state?.();
    }
    send(value){
      check(this.ready&&!this.closed,'pair');
      const data=JSON.stringify(value);
      check(data.length<=maxPayload,'size');
      const count=Math.ceil(data.length/chunkLength),seq=++this.sequence;
      for(let i=0;i<count;i++)this.queue('part',{seq,i,count,data:data.slice(i*chunkLength,(i+1)*chunkLength)});
    }
    receive(text){
      if(this.closed)return;
      try{
        const m=S.parse(text,32*1024);
        if(!m||m.v!==1||!S.isId(m.from)||m.from===this.self)return;
        if(this.peer&&m.from!==this.peer)return;
        if(m.type==='knock'&&this.host&&!this.peer){
          check(m.to==null);this.peer=m.from;this.challenge=S.token().slice(0,8).toUpperCase();
          this.queue('welcome',{challenge:this.challenge});
          this.handlers.state?.();return;
        }
        if(m.to!==this.self)return;
        if(m.type==='welcome'&&!this.host&&!this.peer){
          check(typeof m.challenge==='string'&&/^[A-F0-9]{8}$/.test(m.challenge));
          this.peer=m.from;this.challenge=m.challenge;
          this.handlers.state?.();return;
        }
        if(!this.peer||m.from!==this.peer)return;
        if(m.type==='bye'){this.close('peer',false);return;}
        if(m.type==='ok'){
          check(m.challenge===this.challenge&&!this.theirs);
          this.theirs=true;this.advance();return;
        }
        check(this.ready&&m.type==='part','pair');
        check(Number.isInteger(m.seq)&&m.seq===this.received+1);
        check(Number.isInteger(m.count)&&m.count>0&&m.count<=Math.ceil(maxPayload/chunkLength));
        check(typeof m.data==='string'&&m.data.length<=chunkLength);
        if(!this.inbox)this.inbox={parts:[],count:m.count};
        const batch=this.inbox;
        check(m.count===batch.count&&m.i===batch.parts.length);
        batch.parts.push(m.data);
        if(batch.parts.length===batch.count){
          this.inbox=null;this.received=m.seq;
          const data=S.parse(batch.parts.join(''),maxPayload);
          check(['score','edit','hold'].includes(data?.kind));
          this.handlers.data?.(data);
        }
      }catch(error){this.close(error.message==='size'?'size':'invalid');}
    }
    close(reason='closed',notify=true){
      if(this.closed)return;
      this.closed=true;this.ready=false;this.outbox=[];this.inbox=null;this.bytes=0;
      if(notify&&this.peer){
        try{Promise.resolve(this.write(this.envelope('bye'))).catch(()=>{});}catch{}
      }
      this.handlers.close?.(reason);
    }
  }
  function sameBrowser(invitation,host,handlers,Channel=globalThis.BroadcastChannel){
    check(typeof Channel==='function','unsupported');
    const transport=new Channel(protocol+'.'+normalizeCode(invitation));
    const pair=new Pair(host,text=>transport.postMessage(text),{...handlers,close:why=>{
      transport.onmessage=transport.onmessageerror=null;transport.close();handlers.close?.(why);
    }});
    transport.onmessage=e=>pair.receive(e.data);
    transport.onmessageerror=()=>pair.close('connection');
    pair.start();return pair;
  }
  // No discovery or signalling service. The user manually transfers one
  // offer and one answer. SDP is accepted only for a single data channel.
  function description(text,role){
    const item=S.parse(text,64*1024),sdp=item?.sdp;
    check(item?.protocol===protocol&&item.type===role&&typeof sdp==='string','signal');
    check(!/\0|\r(?!\n)/.test(sdp),'signal');
    const lines=sdp.split(/\r?\n/),media=lines.filter(l=>l.startsWith('m='));
    check(lines[0]==='v=0'&&media.length===1&&/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(media[0]),'signal');
    check(lines.some(l=>/^a=fingerprint:sha-(256|384|512) [0-9a-f:]+$/i.test(l)),'signal');
    check(lines.some(l=>l.startsWith('a=ice-ufrag:'))&&lines.some(l=>l.startsWith('a=ice-pwd:')),'signal');
    const candidates=lines.filter(l=>l.startsWith('a=candidate:'));
    check(candidates.every(l=>/\styp host(?:\s|$)/.test(l)),'signal');
    // Signalling is one-shot. Empty candidate lists cannot be completed by
    // trickle ICE and should never be offered as usable invitations.
    check(candidates.length,'noHost');
    return {type:role,sdp};
  }
  class Direct{
    constructor(host,handlers,Connection=globalThis.RTCPeerConnection){
      check(typeof Connection==='function','unsupported');
      this.host=host;this.handlers=handlers;this.closed=false;this.pair=null;
      const pc=this.pc=new Connection({iceServers:[],bundlePolicy:'max-bundle'});
      const state=()=>{
        if(this.closed)return;
        const {connectionState:link,iceConnectionState:ice}=pc;
        if(link==='failed'||ice==='failed')return this.close(this.pair?.ready?'connection':'noRoute');
        if(link==='closed'||ice==='closed')return this.close('connection');
        if(!this.pair?.ready)return;
        // A transient interruption can recover on the existing transport.
        // No ICE restart, polling, service lookup or alternate route.
        if(link==='disconnected'||ice==='disconnected'){
          if(this.interruption==null){
            this.interruption=setTimeout(()=>this.close('connection'),20000);
            this.handlers.interrupted?.(true);
          }
        }else if(this.interruption!=null && (link==='connected'||ice==='connected'||ice==='completed')){
          clearTimeout(this.interruption);this.interruption=null;
          this.handlers.interrupted?.(false);
        }
      };
      pc.onconnectionstatechange=pc.oniceconnectionstatechange=state;
      pc.ontrack=()=>this.close('signal');
      pc.ondatachannel=e=>{
        if(host||this.channel){e.channel.close();return;}
        this.attach(e.channel);
      };
      if(host)this.attach(pc.createDataChannel(protocol,{ordered:true,protocol}));
    }
    attach(channel){
      if(this.closed||channel.label!==protocol||channel.protocol!==protocol||!channel.ordered){
        channel.close();this.close('signal');return;
      }
      this.channel=channel;
      channel.bufferedAmountLowThreshold=65536;
      const opened=channel.onopen=()=>{
        if(this.closed||this.pair)return;
        this.pair=new Pair(this.host,text=>this.write(text),{...this.handlers,close:why=>this.close(why)});
        this.handlers.connect?.(this.pair);
        this.pair.start();
      };
      channel.onerror=channel.onclose=()=>this.close(this.pair?.ready?'connection':'noRoute');
      channel.onmessage=e=>this.pair?.receive(e.data);
      // Some engines dispatch datachannel with an already-open channel.
      // Queue once so all handlers are installed before either endpoint knocks.
      if(channel.readyState==='open')queueMicrotask(opened);
    }
    async write(text){
      const channel=this.channel;
      check(!this.closed&&channel.readyState==='open','connection');
      if(channel.bufferedAmount>256*1024)await new Promise((resolve,reject)=>{
        const done=ok=>{
          clearTimeout(timer);channel.removeEventListener('bufferedamountlow',next);channel.removeEventListener('close',cancel);
          ok?resolve():reject(Error('connection'));
        };
        const next=()=>done(true),cancel=()=>done(false),timer=setTimeout(cancel,12000);
        channel.addEventListener('bufferedamountlow',next);channel.addEventListener('close',cancel);
      });
      check(!this.closed&&channel.readyState==='open','connection');
      channel.send(text);
    }
    async local(remote){
      const pc=this.pc;
      if(!this.host)await pc.setRemoteDescription(description(remote,'offer'));
      check(!this.closed,'closed');
      const draft=this.host?await pc.createOffer():await pc.createAnswer();
      check(!this.closed,'closed');
      await pc.setLocalDescription(draft);
      if(pc.iceGatheringState!=='complete')await new Promise((resolve,reject)=>{
        const done=()=>{
          if(pc.iceGatheringState!=='complete')return;
          cleanup();resolve();
        };
        const cleanup=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',done);this.cancel=null;};
        const fail=()=>{cleanup();reject(Error(this.closed?'closed':'noRoute'));};
        const timer=setTimeout(fail,12000);
        this.cancel=fail;pc.addEventListener('icegatheringstatechange',done);done();
      });
      check(!this.closed,'closed');
      const {type,sdp}=pc.localDescription;
      const result=JSON.stringify({protocol,type,sdp});
      description(result,type);
      return result;
    }
    async answer(text){
      check(this.host&&!this.closed&&!this.pc.remoteDescription,'signal');
      await this.pc.setRemoteDescription(description(text,'answer'));
    }
    close(why='closed'){
      if(this.closed)return;
      this.pair?.close(why);
      if(this.closed)return;
      this.closed=true;this.cancel?.();clearTimeout(this.interruption);this.interruption=null;
      this.channel?.close();this.pc.close();
      this.handlers.close?.(why);
    }
  }
  return {Replica,Pair,code,normalizeCode,sameBrowser,protocol,description,Direct};
})();
if(typeof module!=='undefined')module.exports=SyncLink;
