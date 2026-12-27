'use strict';
// Frédéric Chopin, Étude in A minor, op. 25 no. 11.
// Breitkopf & Härtel, Leipzig, 1879. See docs/winter-wind.md for decisions.
const notation=require('./winter-wind-score');
const title='Winter Wind';
const at=(m,pulse=0)=>(m-1)*4+pulse/6;
const form=[
  [1,'Lento'],[5,'Allegro con brio'],[9,'Marcato'],[13,'Risoluto'],
  [17,'Arpeggi'],[23,'In E'],[27,'Ottave'],[31,'In C'],[35,'Crescendo'],
  [41,'Mano sinistra'],[45,'Legato'],[49,'Marcato II'],[53,'Accenti'],
  [57,'Pedale di Mi'],[61,'Fortissimo'],[65,'Piano'],[69,'Ripresa'],
  [73,'Marcato III'],[77,'Risoluto II'],[81,'Stretto'],[85,'Crescendo II'],
  [89,'Coda'],[92,'Marcatissimo'],[95,'Scala finale']
];
// One row per bar, quarter-note tempo followed by melodic weight. The
// metronome in the engraving counts half notes. Allegro begins at 2 × 69.
// Hold the fermatas in the clock, without rewriting the rests or the ties.
const bars=[
  // 1–4, p and pp. Two different answers to the repeated E.
  [54,57,59,55, 57,52,60,61],[51,48,40,32, 55,47,51,46],
  [53,57,59,53, 48,44,50,54],[48,44,36,31, 48,43,49,42],
  // 5–12. Let the descents press forward, open out each return leap.
  [138,139,142,140, 106,96,99,106],[138,141,140,137, 99,91,98,92],
  [136,140,142,139, 99,90,91,94],[137,133,128,134, 87,83,79,86],
  [133,136,140,134, 96,96,98,99],[135,139,142,136, 99,97,96,102],
  [137,139,134,131, 101,100,104,99],[133,137,125,113, 102,100,109,95],
  // 13–22. Colour the C in the second statement and broaden the rolls.
  [137,141,144,141, 105,96,101,107],[140,143,141,138, 102,94,100,95],
  [136,140,142,137, 100,92,91,92],[136,138,133,130, 87,81,88,98],
  [132,135,130,136, 100,98,105,104],[134,137,130,135, 102,100,106,105],
  [136,139,142,136, 102,104,108,100],[137,141,138,135, 99,97,98,103],
  [134,138,141,137, 100,102,99,95],[136,132,136,140, 94,93,96,105],
  // 23–30. The low E answers the rise from bar 22.
  [138,142,145,141, 109,98,103,109],[140,143,141,139, 102,95,102,96],
  [138,142,144,138, 99,91,91,92],[136,133,129,134, 86,81,79,86],
  [134,139,141,135, 98,101,98,102],[134,139,142,136, 100,98,101,104],
  [137,140,135,132, 102,102,106,103],[136,139,126,116, 104,101,110,94],
  // 31–40. Step down into the bass, then let the triplets lead.
  [137,140,142,140, 107,97,102,108],[139,141,139,137, 101,95,102,96],
  [136,139,141,137, 99,90,90,92],[136,133,130,134, 86,81,80,90],
  [133,137,133,136, 96,99,97,103],[134,139,134,137, 98,101,100,105],
  [137,139,142,137, 100,104,106,103],[138,142,140,138, 104,102,105,107],
  [137,142,140,134, 106,105,108,110],[131,135,139,143, 100,93,91,96],
  // 41–48. Reverse the balance as the left hand takes the running voice.
  [137,140,142,140, 103,96,100,107],[138,141,137,132, 99,94,101,94],
  [136,141,143,140, 105,97,102,109],[139,142,137,131, 102,96,103,95],
  [136,141,140,137, 103,99,100,106],[135,138,134,130, 101,94,101,93],
  [136,140,142,137, 106,98,103,109],[134,138,131,125, 103,98,105,95],
  // 49–60. Emphasise the octave replies and place the four rolled chords.
  [135,139,141,136, 105,102,108,102],[134,139,141,136, 105,99,102,106],
  [135,140,142,137, 108,105,110,103],[133,137,139,133, 106,100,104,107],
  [132,130,128,125, 104,107,108,109],[128,126,124,120, 109,111,113,114],
  [134,141,137,135, 106,103,107,101],[136,142,139,134, 109,104,110,104],
  [136,141,140,136, 103,100,107,99],[136,142,141,135, 107,100,109,101],
  [135,137,139,140, 102,101,105,111],[139,142,138,131, 108,104,112,107],
  // 61–68. Leave both notated gaps intact before the two quiet calls.
  [135,142,146,143, 111,109,112,115],[139,135,124,113, 109,106,116,94],
  [136,143,147,144, 112,110,114,116],[138,133,119,99, 111,108,118,77],
  [119,115,121,116, 59,49,55,45],[127,132,136,138, 60,63,66,69],
  [137,141,143,145, 71,75,78,84],[144,147,140,130, 87,95,103,109],
  // 69–80. Keep the return more forward, with a distinct final descent.
  [139,143,145,141, 110,99,105,110],[141,144,142,139, 104,97,106,99],
  [138,143,144,141, 103,93,94,96],[139,136,130,136, 91,85,81,91],
  [135,139,142,136, 100,101,102,105],[137,141,144,138, 102,100,103,107],
  [138,142,136,132, 106,104,109,103],[134,137,124,114, 108,104,113,99],
  [138,143,146,142, 111,101,105,111],[141,145,142,140, 104,96,105,99],
  [139,143,144,140, 105,95,97,101],[139,135,132,136, 97,92,94,99],
  // 81–88. Ascending third-page gestures return with repeated notes.
  [136,140,136,138, 102,105,107,108],[137,141,131,136, 106,108,112,109],
  [138,142,143,137, 110,113,115,118],[135,139,132,120, 113,108,116,89],
  [133,138,141,143, 62,67,73,78],[142,145,146,140, 82,91,101,109],
  [137,142,145,141, 109,108,110,105],[138,133,121,115, 106,105,112,116],
  // 89–96. Diminuendo, accented bass triplets, then the closing chords.
  [134,138,141,140, 115,111,113,111],[138,137,136,132, 112,115,110,104],
  [134,136,131,123, 100,95,90,87],[123,125,119,110, 112,114,115,117],
  [108,105,100,91, 117,115,118,119],[82,78,70,61, 117,112,121,112],
  [76,85,98,106, 121,83,96,113],[72,78,83,85, 116,96,85,75]
];
function conduct(p){
  if(bars.length!==96)throw Error('Missing tempo row');
  p.sections=form.map(([m,name],i)=>({start:at(m),end:at(form[i+1]?.[0]??97),name}));
  p.markers=p.sections.map(s=>({beat:s.start,type:6,text:s.name}));
  for(const track of p.tracks)track.clips=p.sections.map(s=>({...s}));
  let last;
  const tempo=(beat,bpm)=>{
    if(!last)p.bpm=bpm;
    else if(bpm!==last)p.tempos.push({beat,bpm});
    last=bpm;
  };
  // A small release of weight after a beat. Runs keep the written grid,
  // including the 3:4 and 6:4 subdivisions in the coda.
  const reset=new Set([3,5,13,23,31,41,49,55,61,63,65,69,77,85,87,89,92,95,96]);
  for(let m=1;m<=96;m++){
    const row=bars[m-1];
    for(let i=0;i<4;i++){
      const first=row[i],next=i<3?row[i+1]:m===96||reset.has(m+1)?first:bars[m][0];
      const mid=Math.round((first+next)/2);
      const point=at(m)+i;
      tempo(point,first);
      if(m===2&&i===3)tempo(point+.5,26);
      else if(m===4&&i===3)tempo(point+.5,25);
      else if(m===95&&i===3){tempo(point+.5,104);tempo(point+.75,88);}
      else if(m>=5&&m<93&&i<3)tempo(point+.5,mid+(i===0||i===2?2:1));
      else if(next!==first)tempo(point+.5,mid);
    }
  }
}

// Only chords with a vertical wavy line in the print are rolled. Milliseconds
// denote the total bottom-to-top span, not an added delay per chord tone.
const rolls=new Map([
  ['17/12',52],['18/12',56],['22/6',45],['40/0',47],['48/12',44],
  ['53/6',41],['53/12',46],['53/18',48],['54/0',46],['54/6',49],
  ['54/18',44],['82/12',57]
]);
const twoHands=new Set([61,62,63,64,65,66,67,68,87,88,93,94,95,96]);
const swap=m=>m>=41&&m<=44;
const clamp=(lo,hi,n)=>Math.max(lo,Math.min(hi,n));
function weight(m,pulse){
  const row=bars[m-1],q=Math.floor(pulse/6);
  const base=row[q+4],next=q===3?base:row[q+5];
  return base+(next-base)*(pulse/6-q);
}
// Five weight points for each long cascade, independent from the accents
// of the other hand. The semitone line carries through each pair of beats.
// The thumb lands quietly underneath it. Give the fourth bar room to turn.
const sweep=new Map();
for(const [m,shape] of [
  [5,[[1,-3,-7,-4,-8],[0,-4,-3,-8,-10],[-2,-6,-5,-9,-10],[-6,-10,-9,-5,0]]],
  [13,[[1,-4,-6,-3,-7],[0,-5,-4,-7,-9],[-2,-5,-4,-8,-9],[-5,-9,-8,-3,3]]],
  [23,[[2,-3,-5,-3,-8],[0,-4,-2,-7,-10],[-2,-6,-5,-8,-10],[-6,-10,-8,-4,0]]],
  [31,[[1,-4,-6,-4,-8],[-1,-5,-3,-7,-10],[-2,-6,-5,-9,-11],[-7,-10,-9,-5,1]]],
  [41,[[0,-5,-7,-4,-9],[-1,-6,-4,-8,-11],[0,-4,-6,-3,-8],[-1,-5,-4,-8,-10]]],
  [79,[[-2,-5,-5,-8,-11],[-6,-9,-7,-3,3]]]
])shape.forEach((row,i)=>sweep.set(m+i,row));
function touch(e,k,index){
  const {hand,m,at:x,d,accent,keys}=e;
  const upper=index===keys.length-1,bass=index===0,r=hand==='R',b=x%6;
  const melody=swap(m)?r:!r,unison=twoHands.has(m);
  const lead=melody&&!unison,run=d===1;
  const marked=accent?4:0;
  const w=weight(m,x);
  let v=w;
  if(m<=4){
    // The opening is sung on a single string of E's. Keep the middle
    // voices of the pp answer below the previously unaccompanied line.
    v+=(r?upper?0:-12:-13)+(b===4.5?4:0);
    if(m===4&&x===12&&k!==64)v-=9;
  }else if(m===95&&x>0){
    const i=Math.round((x-6)*28/18);
    v=77+35*(i/27)**.84+[4,-1,1,-3,2,-1,1][i%7]+(r?0:-4);
  }else if(m===65){
    v+=[0,-7,-3,-5][Math.floor((x%12)/2)]-(r?0:5);
  }else if(run){
    // Accented upper strand and answering thumb in the chromatic descent.
    // The ascending spans instead articulate their fourth and terminal notes.
    const reprise=m>=69&&m<=78?m-64:m;
    const shape=sweep.get(reprise),falling=shape||[89,90,91,92].includes(m);
    const alternating=[45,46,47,48,61,62,63,64,66,67,85,86].includes(m);
    const group=shape?[6,-5,2,-6,1,-4,3,-6,0,-5,-1,-7]:
      falling?[7,-5,3,-7,1,-5]:
      alternating?[6,-5,2,-6,5,-4,2,-7,6,-5,1,-6]:[4,-5,0,3,-3,1];
    const contour=group[x%group.length];
    let gap=lead?9:unison?(r?12:15):21;
    if(m===85||m===86)gap=r?16:6;
    if(m===66||m===67||m===68)gap=r?9:10;
    if(m===87||m===88)gap=r?11:15;
    v+=contour-gap;
    if(!lead&&!unison&&[9,10,11,12,17,18,19,20,21,22,27,28,29,30,35,36,37,38,39,40,49,50,51,52,55,56,57,58,81,82].includes(reprise)){
      v+=5*Math.sin(Math.PI*x/24)-2;
    }
    if(shape){
      const q=Math.floor(x/6),a=shape[q],b=shape[q+1],u=x/6-q;
      v+=a+(b-a)*u-3-(swap(m)?2:0);
      // Briefly yield the texture to each dotted entrance, without
      // interrupting the inner subdivision or disturbing either hand.
      if([5,7,13,15,23,25,31,33,41,43,79].includes(reprise)){
        if(x>=6&&x<=8)v-=2;
        if(x>=17)v-=4;
      }
    }else if(!unison&&!lead&&m<89){
      v-=3;
      if(m===53||m===54)v-=2;
      if([40,46,48].includes(m)&&x>=12)v+=3;
    }
    if(k>=92)v-=Math.min(5,(k-91)*.52);
    if(k<52)v-=3;
    if(m===68&&x>=12)v+=3;
    if([40,46,48].includes(m)&&x>=12)v+=6;
  }else{
    if(!lead&&!unison)v-=6;
    if(!upper)v-=bass?(keys.length===2?7:10):15;
    if(x===10.5)v-=6;
    if(d===2)v+=(b===0?1:b===2?-7:-4);
    if(d===1.5&&m>=89&&m<=91)v+=b===0?0:b===3?-10:-18;
    if(k<42&&keys.length===1)v-=3;
    if(e.short&&m===92)v+=3;
    if([12,30,76].includes(m)&&r&&x===12)v+=5;
    if(m===96)v-=r?0:5;
    if((m===59||m===60)&&k===40)v-=12;
    if(m===57&&k===52)v-=13;
    if(m===11||m===75){
      if(x===6&&k<64)v-=8;
      if(x===12&&k===69)v-=5;
    }
    if(m===20&&x===12&&k!==62)v-=9;
    if(m===21&&x===6&&k!==59)v-=8;
  }
  return clamp(26,122,Math.round(v+marked));
}
function gate(e,k,i){
  const {hand,m,at:x,d,short,accent}=e;
  const top=i===e.keys.length-1;
  if(m<=4)return m===2&&x===12?.82:m===4&&x>=12?.86:x===6?.83:x===10.5?.76:.96;
  if(m===95)return x===0?.205:.97;
  if(m===96)return .46;
  if(m===92&&hand==='L')return .67;
  if(m===59&&d===48||m===79&&d===24||m===46&&d===18||m===57&&d===24)return .99;
  if((m===62||m===64)&&x>=11)return short?.53:.74;
  if(short)return d>=6?.44:.65;
  if(d===1){
    const cascade=sweep.has(m>=69&&m<=78?m-64:m);
    const main=cascade?.92:twoHands.has(m)?1:.96;
    return main*[1.04,.87,1.01,.88,.97,.93][x%6];
  }
  if(m===65)return .83;
  if(d===1.5)return m>=89&&m<=91?.79:.73;
  if(d===2||d===3)return .91;
  if(d===4.5)return .86;
  if(d>=12)return top?.95:.9;
  if(k<43)return accent?.87:.73;
  return top?.96:.88;
}
function perform(p,Project){
  const c=Project.clock(p),tick=p.ppq;
  const move=(point,ms)=>Math.round(c.beat(c.seconds(point)+ms/1000)*tick)/tick;
  const voices=[];
  for(const e of notation()){
    const start=at(e.m,e.at);
    const spread=e.hand==='L'?(rolls.get(e.m+'/'+e.at)||0):0;
    for(const [i,midiNote] of e.keys.entries()){
      const offset=spread*i/Math.max(1,e.keys.length-1);
      const velocity=touch(e,midiNote,i);
      const fraction=gate(e,midiNote,i);
      const startTime=move(start,offset);
      const endTime=move(start+e.d*fraction/6,offset*.3);
      const release=clamp(23,97,Math.round(velocity*.37+17+(1-fraction)*42));
      const note={midiNote,startTime,endTime,velocity,release};
      p.tracks[e.hand==='R'?0:1].notes.push(note);
      voices.push(note);
    }
  }
  // One physical keyboard, even where the edition sustains a note into
  // its rearticulation by the other hand. The damper has its own events.
  const key=new Map();
  const compare=(a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote;
  for(const n of voices.sort(compare)){
    const old=key.get(n.midiNote);
    if(old){
      const gap=old.startTime<at(5)?47:n.startTime>=at(95)?18:21;
      old.endTime=Math.min(old.endTime,move(n.startTime,-gap));
      if(old.endTime<=old.startTime)throw Error('Key collision at '+n.startTime);
    }
    key.set(n.midiNote,n);
  }
  for(const t of p.tracks)t.notes.sort(compare);
}

// The marked * is a release, not a new pedal. Break long chromatic
// washes at register and harmony changes. Catch a few bass notes with
// CC66, letting the right-hand semitones clear on both channels.
const damper={
  5:[0,6,6,11.5,12,17.4],7:[0,6,6,12,12,18],9:[0,11.7],10:[0,11.7],
  11:[0,10.5,12,24],12:[0,9,10,16.5],13:[0,6,6,11.5,12,17.4],15:[0,6,6,12,12,18],
  17:[0,11.5,12,18,18,24],18:[0,11.5,12,18,18,24],19:[0,12,12,24],20:[0,12],
  21:[0,6,6,12,12,18,18,24],22:[0,12,12,18,18,24],
  23:[0,6,6,11.5,12,17.4],25:[0,6,6,12,12,18],
  27:[0,11.6,12,18,18,24],28:[0,11.6,12,18,18,24],29:[0,11,12,18,18,24],30:[0,9,10,16.5],
  31:[0,6,6,11.5,12,17.4],33:[0,6,6,12,12,18],35:[0,11,12,18,18,24],36:[0,11,12,18,18,24],
  37:[0,12,12,18,18,24],38:[0,11,12,18,18,24],39:[0,11,12,18,18,24],40:[0,6],
  45:[0,11,12,18,18,24],46:[0,11,12,18,18,24],47:[0,11,12,18,18,24],48:[0,11,12,22],
  49:[0,6,6,15],51:[0,6,6,15],53:[6,12,12,18,18,24],
  54:[0,6,6,12,12,18,18,24],55:[0,6,6,12,12,16.5],56:[0,6,6,12,12,16.5],
  57:[0,11,12,18,18,24],58:[0,11,12,18,18,24],
  77:[0,6,6,11.5,12,17.4],79:[0,6,6,12,12,18],
  81:[0,11,12,18,18,24],82:[0,11,12,18,18,24],
  83:[0,6,6,12,12,18,18,24],84:[0,6,6,12,12,24],85:[0,12,12,24],
  86:[0,12,12,18,18,24],87:[0,12,12,18,18,24],
  89:[0,6,6,12,12,18],90:[0,6,6,12,12,18],91:[0,6,6,12,12,18,18,24],
  93:[0,6,6,18,18,24],94:[0,12,12,24],95:[0,6,21,24]
};
for(const m of [5,7,9,10,11,12])damper[m+64]=damper[m];
// MIDI controllers are independent of the editable faders. The first two
// columns after the bar are hammer brightness, the last the reverb send.
const shade=[
  [1,56,51,49],[3,51,48,47],[5,56,57,31],[7,55,54,29],[9,58,56,35],
  [13,58,57,32],[15,56,53,29],[17,60,57,37],[20,57,56,34],[23,58,57,32],
  [25,56,53,27],[27,59,56,32],[31,57,57,31],[33,56,52,28],[35,59,56,33],
  [38,57,55,36],[41,61,49,26],[43,61,50,27],[45,57,56,34],[49,57,57,37],
  [53,57,56,32],[55,58,57,33],[57,59,57,29],[59,56,56,25],
  [61,56,53,27],[63,57,54,28],[65,50,48,47],[66,53,50,38],[67,55,51,31],
  [68,58,54,30],[69,58,58,34],[71,56,54,31],[73,59,57,35],[77,58,58,34],
  [79,56,54,29],[81,58,56,30],[83,55,58,33],[85,50,53,39],[86,53,56,36],
  [87,57,55,32],[89,57,56,30],[90,57,55,28],[91,55,53,26],[92,54,56,24],
  [93,57,53,36],[95,59,54,39],[96,60,56,45]
];
function automate(p,Project){
  const tick=p.ppq,c=Project.clock(p);
  const move=(point,ms)=>Math.round(c.beat(c.seconds(point)+ms/1000)*tick)/tick;
  for(const [i,t] of p.tracks.entries()){
    const prev=new Map();
    const cc=(number,value,beat=0)=>{
      if(prev.get(number)===value)return;
      t.events.push({type:'cc',beat,number,value});
      prev.set(number,value);
    };
    cc(7,i?121:119);
    cc(10,i?61:66);
    for(const [m,r,l,room] of shade){
      cc(74,i?l:r,at(m));
      cc(91,room,at(m));
    }
    for(const [m,value] of [[1,127],[5,0],[65,127],[67,0]])cc(67,value,at(m));
    // A real hammer strike cannot swell. Use restrained expression at
    // phrase boundaries and leave local accents to the attack velocities.
    for(let m=1;m<=96;m++){
      for(const x of [0,12]){
        const lead=swap(m)?!i:!!i;
        const val=114+(lead?3:0)+Math.round((weight(m,x)-100)*.19);
        let trim=twoHands.has(m)?4:0;
        if(m<5)trim=-4;
        if(!lead&&sweep.has(m>=69&&m<=78?m-64:m))trim+=2;
        if(m===85||m===86)trim=i?0:3;
        if(m>=89&&m<=94)trim=i?5:3;
        cc(11,clamp(95,122,val-trim),at(m,x));
      }
    }
    for(const [bar,points] of Object.entries(damper)){
      const m=+bar;
      for(let j=0;j<points.length;j+=2){
        const a=points[j],b=points[j+1];
        cc(64,127,move(at(m,a),m===95?39:48));
        cc(64,0,move(at(m,b),m===95?-19:-30));
      }
    }
    if(i===1)for(const m of [5,7,13,15,23,25,31,33,49,51,69,71,77,79,83,85]){
      cc(66,127,move(at(m),35));
      cc(66,0,move(at(m,m===49||m===51?12:m===85?24:18),-47));
    }
    t.events.sort(Project.events.compare);
  }
}
function create(Project){
  // 1680 PPQ represents sextuplets, dotted notes and the 28-note run
  // exactly, while admitting a fine grid for releases and pedal offsets.
  const p={...Project.create(),title,key:'Am',ppq:1680,midiEnd:at(97),tracks:[
    Project.track('0:0',0,{name:'钢琴右手',channel:0,color:'#ae9cfa',level:1.10,roomSend:.19}),
    Project.track('0:0',1,{name:'钢琴左手',channel:1,color:'#67c6db',level:1.12,roomSend:.17})
  ]};
  conduct(p);
  perform(p,Project);
  automate(p,Project);
  Project.events.compile(p);
  return p;
}
module.exports={title,create,at};
