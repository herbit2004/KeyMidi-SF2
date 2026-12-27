'use strict';

// SoundFont controller operators. Evaluate from the original generator values
// for each time point so repeated CC and pressure messages never accumulate.
const SFMod=(()=>{
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const neutral={cc:{},poly:{},pressure:0,bend:0,range:2};
  const ccDefaults={7:127,10:64,11:127,71:64,74:64};
  const defaults=[
    [0x502,48,960],[0x102,8,-2400,0xc02],[13,6,50],[129,6,50],
    [0x587,48,960],[0x28a,17,500],[0x58b,48,960],[219,16,200],[221,15,200],
    [0x20e,59,12700,16]
  ].map(([src,dest,value,aux=0])=>({src,dest,value,aux,shape:0}));
  // §8.4.2 in SF2.04 has no velocity switch. Older banks use both
  // switch directions to cancel this default. Keep the legacy response
  // unless the bank opts out, without discarding custom nonzero layers.
  const modern=defaults.map(m=>m.dest===8?{...m,aux:0}:m);
  const cancelsCutoff=m=>m.src===0x102 && m.dest===8 && !m.shape && !m.value &&
    (m.aux===0 || m.aux===0xc02 || m.aux===0xd02);
  const cache=new WeakMap();
  const id=m=>[m.src,m.dest,m.aux,m.shape].join('/');
  function rules(region){
    if(cache.has(region))return cache.get(region);
    const basis=region.sf24?modern:defaults;
    const suppress=region.imod?.some(cancelsCutoff);
    const instrument=new Map(basis.filter(m=>!suppress || m.dest!==8).map(m=>[id(m),m]));
    for(const m of region.imod||[])instrument.set(id(m),m);
    const declared=[...instrument.values(),...region.pmod||[]];
    const result=declared.filter(m=>m.value && m.dest<60 && (m.shape===0 || m.shape===2));
    // Keep polyphonic touch expressive where the instrument did not provide
    // a mapping for it. This is the editor's MIDI monitoring convention.
    if(!declared.some(m=>(m.src&255)===10 || (m.aux&255)===10))result.push({src:10,dest:6,value:50,aux:0,shape:0});
    cache.set(region,result);
    return result;
  }
  function curve(v,type){
    if(v<=0)return 0;
    if(v>=1)return 1;
    switch(type){
      case 0:return v;
      case 1:return Math.min(1,-5/12*Math.log10(1-v));
      case 2:return Math.max(0,1+5/12*Math.log10(v));
      case 3:return v>=.5?1:0;
      default:return 0;
    }
  }
  // Bank addresses and Data Entry select discrete parameters. For a
  // continuous CC, use full resolution only while an LSB is present.
  const paired=(cc,k)=>k>0&&k<32&&k!==6&&cc[k+32]!=null;
  function ccUnit(cc,k){
    const high=cc[k]??ccDefaults[k]??0;
    return paired(cc,k)?(high*128+cc[k+32])/16383:high/127;
  }
  function source(code,s,key,velocity,raw,link){
    if(!code)return 1;
    const index=code&127,bi=!!(code&512),negative=!!(code&256),type=code>>>10;
    if(type>3)return 0;
    let value,max=127;
    if(code&128){
      value=s.cc[index]??ccDefaults[index]??0;
      if(paired(s.cc,index)){value=value*128+s.cc[index+32];max=16383;}
    }
    else switch(index){
      case 2:
        if(typeof velocity==='object'){value=velocity.value;max=velocity.max;}
        else value=velocity;
        break;
      case 3:value=key;break;
      case 10:value=s.poly[raw]||0;break;
      case 13:value=s.pressure;break;
      case 14:max=16383;value=s.bend+8192;break;
      case 16:
        // Keep the fractional cent field of a 127.xx-semitone RPN 0
        // in the linear SoundFont pitch-wheel sensitivity operator.
        if(code===16 && s.range>127)return Math.min(127.99,s.range)/127;
        value=s.range;break;
      case 127:value=link();break;
      default:return 0;
    }
    if(!Number.isFinite(value))return 0;
    value=clamp(value,0,max);
    if(bi){
      const x=(value-(max+1)/2)/((max+1)/2);
      const y=type===3?(x>=0?1:-1):Math.sign(x)*curve(Math.abs(x),type);
      return negative?-y:y;
    }
    return curve(negative?1-value/max:value/max,type);
  }
  function evaluate(region,s=neutral,key,velocity,raw=key){
    const amounts=new Float64Array(60);
    function output(m,depth=0){
      if(depth>32 || (m.shape!==0 && m.shape!==2))return 0;
      let sum;
      const link=()=>{
        if(sum==null)sum=(m.inputs||[]).reduce((v,input)=>v+output(input,depth+1),0);
        return sum;
      };
      const a=source(m.src,s,key,velocity,raw,link);
      if(!a)return 0;
      const value=a*source(m.aux,s,key,velocity,raw,link)*m.value;
      return m.shape===2?Math.abs(value):value;
    }
    for(const m of rules(region))amounts[m.dest]+=output(m);
    return amounts;
  }
  const timing={7:'modPitch',11:'modCutoff',21:'lfoDelay',23:'vibDelay',
    25:'modDelay',26:'modAttack',27:'modHold',28:'modDecay',30:'modRelease',
    31:'modKeyHold',32:'modKeyDecay',33:'delay',34:'attack',35:'hold',36:'decay',
    38:'release',39:'keyHold',40:'keyDecay',56:'scale'};
  function prepare(r,values){
    const adjusted={...r};
    for(const [n,name] of Object.entries(timing))if(values[n])adjusted[name]+=values[n];
    adjusted.modSustain=clamp(r.modSustain-values[29]/1000,0,1);
    adjusted.sustain=clamp(r.sustain*10**(-values[37]/200),.00001,1);
    adjusted.lfoHz*=2**(values[22]/1200);adjusted.vibHz*=2**(values[24]/1200);
    const off=values[0]+32768*values[4],end=values[1]+32768*values[12];
    const lo=r.sample.data?0:r.sample.start,hi=r.sample.data?.length??r.sample.end;
    if(off)adjusted.start=clamp(Math.round(r.start+off),lo,r.end-1);
    if(end)adjusted.end=clamp(Math.round(r.end+end),adjusted.start+1,hi);
    adjusted.ls=Math.round(r.ls+values[2]+32768*values[45]);
    adjusted.le=Math.round(r.le+values[3]+32768*values[50]);
    if(adjusted.ls<adjusted.start || adjusted.le>adjusted.end || adjusted.le<=adjusted.ls)adjusted.mode=0;
    return adjusted;
  }
  return {rules,evaluate,prepare,source,ccUnit,curve,neutral};
})();
if(typeof module!=='undefined')module.exports=SFMod;
