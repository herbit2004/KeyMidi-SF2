'use strict';
// C. Saint-Saëns, Le Cygne, No. 13 from Le Carnaval des animaux.
// Composer's version for cello and one piano, Paris, Durand & Schoenewerk,
// [1887], plate D.S. 3767, public domain. BnF bpt6k1182776s, IMSLP #526291.
// https://gallica.bnf.fr/ark:/12148/bpt6k1182776s
// PDF p. 3: separate part in tenor clef. PDF pp. 7–9: score pp. 1–3.
// Manual transcription in sounding pitch. Timing, bowing detail, pedal
// and section names belong to this performance. No recording or MIDI input.
const title='Le Cygne';
const beat=(bar,q=0)=>6*(bar-1)+q;
const form=[
  [1,'Adagio'],[6,'主题回应'],[10,'高音回旋'],[14,'渐强与回落'],
  [18,'主题再现'],[21,'长弓渐强'],[24,'Diminuendo'],[26,'A tempo']
];
function key(name){
  const [,note,acc,octave]=/^([A-G])([b#]?)([1-7])$/.exec(name);
  return 12*(1+Number(octave))+'C D EF G A B'.indexOf(note)+({b:-1,'':0,'#':1})[acc];
}

// Adagio, 6/4. The two groups of three quarters often share one long arc.
// At 8 the ascent gathers pace almost to the top. At 21 the whole note
// swells against the bass moving G, F, E. Wait for the exposed cello
// at Lento before returning in the treble at the printed a tempo.
const pulse={
  1:[0,51, 1.5,64, 3.75,70, 5.5,60],
  2:[0,56, 1.75,68, 2.75,63, 4.25,72],
  3:[0,65, 1.75,70, 2.75,60, 4.5,68],
  4:[0,62, 2,69, 3.75,79, 4.75,74, 5.75,55],
  5:[0,52, 1.5,62, 3.75,70, 5.5,62],
  6:[0,61, 1.75,72, 3,65, 4.75,69],
  7:[0,59, 1,65, 2.5,68, 3.25,60, 5,70],
  8:[0,65, 1.5,69, 3.5,81, 4.75,76, 5.75,54],
  9:[0,49, 1.75,62, 3.75,70, 5.25,62],
  10:[0,55, 1.75,68, 3,62, 4.75,73],
  11:[0,64, 1.75,70, 2.75,55, 4.75,65],
  12:[0,59, 2.25,72, 3,66, 4.5,69, 5.75,61],
  13:[0,58, 1.75,67, 2.75,57, 4.25,65, 5.5,62],
  14:[0,61, 2,72, 3,66, 4.75,76, 5.75,63],
  15:[0,57, 1.5,65, 3.5,61, 5.5,68],
  16:[0,67, 2.25,78, 3,68, 4.5,76, 5.75,59],
  17:[0,53, 1.75,65, 2.75,55, 4,62, 5.75,47],
  18:[0,50, 1.75,63, 3,58, 4.75,68],
  19:[0,63, 1.75,67, 2.75,57, 4.5,65],
  20:[0,61, 1.75,68, 3.5,75, 4.5,80, 5.75,55],
  21:[0,51, 2,66, 3,62, 4.75,72, 5.75,57],
  22:[0,52, 1.75,68, 3,63, 4.75,70],
  23:[0,65, 2,69, 2.75,60, 4.75,69, 5.75,54],
  24:[0,49, 1.5,63, 2.75,53, 3.25,47, 4.5,58, 5.75,50],
  25:[0,49, 1,55, 2,48, 2.75,38, 3,35, 4,45, 5.5,34],
  26:[0,54, 1,61, 2.75,71, 4.5,72, 5.5,66],
  27:[0,64, 1.5,70, 2.75,64, 4,52, 5.25,43, 5.75,35],
  28:[0,34, 1.25,48, 3,62]
};
function conductor(p){
  p.sections=form.map(([bar,name],i)=>({name,start:beat(bar),end:beat(form[i+1]?.[0]??29)}));
  for(const t of p.tracks)t.clips=p.sections.map(s=>({...s}));
  const points=[];
  for(const [bar,pairs] of Object.entries(pulse)){
    for(let i=0;i<pairs.length;i+=2)points.push([beat(bar,pairs[i]),60/pairs[i+1]]);
  }
  let last;
  for(const [i,[at,a]] of points.entries()){
    const [end,b]=points[i+1]??[beat(29),a];
    // Interpolate the time taken, so every sixteenth has a defined place
    // in the exported tempo map. Retain just the changes of whole BPM.
    for(let t=at;t<end;t+=.25){
      const u=(t+.125-at)/(end-at);
      const bpm=Math.round(60/(a+(b-a)*u*u*(3-2*u)));
      if(!last)p.bpm=bpm;
      else if(bpm!==last)p.tempos.push({beat:t,bpm});
      last=bpm;
    }
  }
}
function timing(p,Project){
  const c=Project.clock(p),tick=x=>Math.round(x*p.ppq)/p.ppq;
  const shift=(q,ms)=>tick(c.beat(c.seconds(q)+ms/1000));
  function control(t,at,number,value){
    const e={beat:tick(at),value:Math.round(value)};
    t.events.push(number==='bend'?{...e,type:'bend'}:{...e,type:'cc',number});
  }
  return {c,shift,control,tick};
}

// Separate cello part, read against the cue line above the piano. The
// fourth line is middle C. Durations count quarters, including tied notes.
// Each row gives bar, offset, notes, velocity, placement in milliseconds,
// peak expression, vibrato depth (CC1), intonation at entry in cents.
// A slash separates bows. Its next note can breathe without subdividing
// the held pitches in bars 3, 5, 7, 9, 11, 13, 19 or 26–27.
function solo(){
  const line=[];
  function add(bar,at,text,v,ms,energy,vibrato,approach){
    let bow=true,i=0;
    for(const token of text.split(' ')){
      if(token==='/'){bow=true;continue;}
      const [pitch,value=1]=token.split(':'),d=Number(value);
      line.push({bar,at:beat(bar,at),d,pitch:key(pitch),bow,
        v:v[i],ms:ms[i],energy:energy[i],vibrato:vibrato[i],approach:approach[i]});
      i++;at+=d;bow=false;
    }
    for(const a of [v,ms,energy,vibrato,approach])if(a.length!==i)throw Error('Cello, bar '+bar);
  }
  // p. 1. One bow per three descending quarters. The second statement
  // starts nearer the beat and opens towards A-sharp, then C-sharp.
  add(2,0,'G4 F#4 B3 / E4 D4 G3',
    [74,71,69,76,73,68],[68,5,-31,34,-9,-36],[94,91,86,99,92,84],[18,12,7,20,14,5],[-9,5,12,-16,6,15]);
  add(3,0,'A3:2.5 B3:.5 / C4:2',[71,69,73],[21,-35,32],[95,90,98],[19,6,23],[-6,-6,-8]);
  add(4,0,'E3:2 / F#3:.5 G3:.5 A3:.5 B3:.5 C4:.5 D4:.5 E4:.5 F#4:.5',
    [69,66,67,68,71,72,74,74,75],[41,27,5,-17,-33,-40,-32,-10,16],
    [89,83,85,88,90,94,96,98,97],[10,3,4,6,6,8,10,13,11],[-10,-5,-3,-4,-5,-4,-8,-7,-5]);
  add(5,0,'B4:3.5',[79],[59],[105],[25],[-28]);
  add(6,0,'G4 F#4 B3 / E4 D4 G3',
    [76,73,70,77,75,71],[28,-21,-36,9,-16,-24],[99,94,90,101,100,94],[20,16,10,23,18,13],[-10,4,13,-12,5,11]);
  add(7,0,'A#3:2.5 B3:.5 / C#4:3',[75,72,76],[35,-18,19],[103,95,104],[24,7,27],[-9,-6,-9]);
  add(8,0,'F#3:1.5 / G#3:.5 A#3:.5 B3:.5 C#4:.5 D4:.5 E4:.5 F#4:.5 G#4:.5 A#4:.5',
    [72,68,69,70,72,73,74,76,79,78],[20,28,9,-12,-22,-35,-40,-28,-5,22],
    [93,90,93,94,96,97,99,103,108,106],[15,4,6,7,8,9,9,12,14,12],[-7,-8,-4,-5,-7,-4,-7,-9,-6,-5]);
  // p. 2. The descending thirds and their more distant answer. The
  // alteration in 12 holds for both Fs. Restore F-sharp only in bar 15.
  add(9,0,'D5:3.5',[84],[63],[109],[30],[-24]);
  add(10,0,'D5 B4 G4 / E4 F#4 G4',
    [82,76,74,72,74,76],[49,7,-37,16,-6,-29],[104,102,95,93,97,101],[21,17,14,12,15,21],[-11,10,8,7,-8,-6]);
  add(11,0,'D4:2.5 E4:.5 / F#4:2',[73,72,76],[12,-26,47],[96,93,100],[20,6,22],[8,-5,-7]);
  add(12,0,'C5 A4 F4 / D4 E4 F4',
    [78,75,73,70,72,74],[27,-14,-28,38,15,-6],[102,96,91,89,94,97],[22,18,12,10,12,18],[-14,9,12,9,-4,-6]);
  add(13,0,'C4:2.5 D4:.5 / E4:2',[70,68,71],[32,-23,40],[93,88,94],[17,4,17],[10,-8,-10]);
  add(14,0,'E4 A3 B3 / C4:2 D4:.5 E4:.5',
    [71,69,72,75,76,77],[20,-3,-29,18,-40,-5],[90,87,95,102,104,105],[14,9,13,21,11,13],[-10,10,-8,-9,-8,-4]);
  add(15,0,'F#4:3 E4:2',[79,71],[37,-12],[106,91],[24,15],[-13,5]);
  add(16,0,'E4 A3 B3 / C#4:2 D4:.5 E4:.5',
    [73,72,74,78,80,81],[0,-26,-43,0,-28,8],[94,92,98,107,108,111],[16,12,16,25,12,14],[-6,14,-7,-11,-4,-8]);
  add(17,0,'F4:3 F#4:3',[82,74],[63,33],[111,94],[28,18],[-10,-14]);
  add(18,0,'G4 F#4 B3 / E4 D4 G3',
    [71,69,66,73,70,67],[81,28,-15,56,8,-24],[89,84,80,94,88,79],[15,12,5,18,11,4],[-12,6,15,-17,5,11]);
  // p. 3. This time B4 takes the entire bar. At 25 there is no tie
  // between the two Es. The last G sounds through the following barline.
  add(19,0,'A3:2.5 B3:.5 / C4:2',[69,68,72],[28,-45,20],[90,88,94],[14,5,18],[-7,-8,-10]);
  add(20,0,'E3:2 / F#3:.5 G3:.5 A3:.5 B3:.5 C4:.5 D4:.5 E4:.5 F#4:.5',
    [68,67,68,69,72,73,75,76,76],[12,9,-6,-28,-38,-37,-23,8,21],
    [88,84,85,89,91,94,97,101,102],[10,3,5,7,7,9,11,14,13],[-8,-6,-4,-4,-7,-6,-8,-10,-6]);
  add(21,0,'B4:6',[80],[52],[119],[33],[-34]);
  add(22,0,'B4 A4 E4 / G4 F#4 C4',
    [84,81,77,82,77,73],[48,4,-29,24,-9,-34],[115,108,101,108,103,95],[27,23,17,22,16,14],[-8,7,15,-18,7,13]);
  add(23,0,'E4 D4 G3 / A3 B3 G3',
    [75,71,69,71,76,79],[24,-3,-25,16,-21,-14],[98,94,90,97,104,108],[17,14,9,14,17,20],[-9,4,13,-10,-7,8]);
  add(24,0,'B3:3 / C4 D4 B3',[81,74,71,69],[78,43,-6,-27],[109,97,92,86],[26,13,10,8],[-19,-8,-5,9]);
  add(25,0,'E4:3 / E4 F#4 D4',[72,70,69,66],[30,26,-22,25],[91,87,84,76],[16,15,13,8],[-15,-5,-7,11]);
  add(26,0,'G4:9.5',[67],[38],[84],[17],[-18]);
  return line;
}

// No layered strings. Shape one stopped string with bow speed (CC11),
// tone (CC74), and a delayed, changing vibrato (CC1) above the sample's
// own 5.17 Hz, ten-cent modulation. The wheel is reserved for the left
// hand's approach and release. Its range is a standard two semitones.
function bowing(t,{c,tick,shift,control}){
  const line=solo();
  const cc=(b,n,v)=>control(t,b,n,v);
  for(const [number,value] of [[7,112],[10,60],[91,45],[74,54],[11,75],[1,0],
    [101,0],[100,0],[6,2],[38,0],[101,127],[100,127]])cc(0,number,value);
  for(const a of line)a.on=shift(a.at,a.ms);
  for(const [i,a] of line.entries()){
    const {bar,v,pitch,energy:e,vibrato:w,on}=a,b=line[i+1];
    const joined=b&&Math.abs(b.at-a.at-a.d)<1e-6;
    const legato=joined&&!b.bow;
    const breathing=legato?4:bar===25?99:bar===21?86:bar===24?79:51;
    const end=joined?shift(b.on,-breathing):shift(a.at+a.d,-22);
    const startSec=c.seconds(on),span=c.seconds(end)-startSec;
    const time=x=>tick(c.beat(startSec+x*span));
    t.notes.push({midiNote:pitch,startTime:on,endTime:end,velocity:v,
      release:legato?31:b?.bow&&joined?49:23});
    // Round each change to the exported PPQ grid. Only write distinct
    // points, with smaller steps where a player takes the weight off.
    function curve(number,points,slew,interval){
      let previous;
      for(const [i,[at,v]] of points.entries()){
        const [last,start]=points[i-1]||[at,v];
        const n=Math.max(1,Math.ceil(Math.abs(v-start)/slew),Math.ceil((at-last)*span/interval));
        for(let k=1;k<=n;k++){
          const u=k/n,value=start+(v-start)*u;
          const quant=Math.round(number==='bend'?value*8192/200:value);
          if(previous!==quant)cc(time(last+u*(at-last)),number,quant);
          previous=quant;
        }
      }
    }
    const long=span>1.6,short=span<.64;
    const attack=a.bow?long?e-20:e-15:e-6;
    const exit=legato?Math.min(e-3,b.energy-5):joined?e-16:e-33;
    const crest=short?.38:long?.45:a.bow?.42:.31;
    let expression=[[0,attack],[crest*.44,attack+(e-attack)*.61],[crest,e],
      [.69,legato?e-1:e-4],[.91,exit+3],[1,exit]];
    let vibrato=[[0,a.bow?0:w*.18],[long?.14:.21,w*.38],[crest,w],[.75,w*.82],[1,legato?w*.46:0]];
    let colour=Math.round(59+(e-93)*.3+(pitch<60?1:0)-(pitch>=74?4:0));
    if(bar===21){
      expression=[[0,84],[.14,95],[.31,93],[.47,100],[.66,112],[.86,119],[.956,116],[1,101]];
      vibrato=[[0,2],[.11,21],[.31,15],[.48,22],[.81,33],[.94,27],[1,6]];
    }else if(bar===26){
      expression=[[0,56],[.06,76],[.18,84],[.37,74],[.45,70],[.56,77],[.74,66],[.9,54],[1,29]];
      vibrato=[[0,0],[.07,9],[.24,17],[.41,11],[.61,13],[.88,6],[1,0]];
    }else if(bar===15||bar===17){
      expression=[[0,attack],[a.bow?.13:.2,e],[.42,e-4],[.79,e-11],[1,exit]];
      vibrato=[[0,1],[.2,w],[.56,w*.8],[.88,w*.38],[1,legato?6:0]];
    }
    curve(11,expression,2,.125);
    // TimGM already has a built-in 5.17 Hz oscillation. Keep the additional
    // CC1 light and let the finger vary in speed, independently of the bow.
    curve(1,vibrato.map(([x,v])=>[x,v*.43]),3,.18);
    curve(74,[[0,colour-7],[crest,colour-2],[.78,colour-5],[1,colour-(legato?6:10)]],2,.28);
    const transition=legato?Math.max(-9,Math.min(10,(b.pitch-pitch)*2)):-4;
    const lean=Math.min(.26,(Math.abs(a.approach)>20?.145:.09)/span);
    const aim=pitch>67?-3:bar===8||bar===20?0:-2;
    const pitchLine=[[0,a.approach],[lean*.48,a.approach*.43],[lean,aim],[.48,aim+2],[.86,aim],[1,transition]];
    if(bar===26)pitchLine.splice(3,3,[.23,0],[.45,-4],[.63,0],[.85,-3],[1,-9]);
    if(span<.70){
      curve('bend',pitchLine,4,.33);
    }else{
      // Preserve the approach, then ease into vibrato. A retreat on the
      // long final note lets the remaining energy disappear into the piano.
      const sample=(line,x)=>{
        let j=1;
        while(j+1<line.length&&x>line[j][0])j++;
        const [a,v]=line[j-1],[b,w]=line[j];
        return v+(w-v)*(x-a)/(b-a);
      };
      const count=Math.ceil(span/.024);
      const rate=4.67+Math.cos(i*2.09)*.28;
      let phase=0;
      for(let k=0;k<=count;k++){
        const x=k/count,sec=x*span;
        const rateNow=rate+.63*x+.18*Math.cos(sec*4.7);
        phase+=Math.PI*2*rateNow*span/count;
        const fade=Math.min(1,Math.max(0,sec-.12)/.24,(span-sec)/.18);
        const width=sample(vibrato,x)*.68*fade;
        const cents=sample(pitchLine,x)+width*Math.sin(phase);
        cc(time(x),'bend',Math.round(cents*8192/200));
      }
    }
    if(!joined){
      cc(shift(end,35),'bend',0);
      cc(shift(end,35),1,0);
    }
  }
}

// Piano score. Store the right hand in groups of four sixteenths and the
// left in groups of six eighths. Spell the chromatic notes as engraved.
function keyboard(){
  const right=[],left=[];
  function put(hand,bar,q,pitches,d){
    for(const name of pitches.split('+'))hand.push({bar,q,d,pitch:key(name)});
  }
  function run(hand,bar,q,step,notes){
    for(const name of notes.split(' ')){
      put(hand,bar,q,name,step);q+=step;
    }
  }
  // The broken sixth in the left hand usually comes back through its
  // middle note. Spell out the exceptions, including the bass at 17.
  function bar(n,r1,l1,r2=r1,l2=l1){
    for(const [i,r,l] of [[0,r1,l1],[3,r2,l2]]){
      const notes=r.split(' '),bass=l.split(' ');
      if(notes.length!==4&&notes.length!==12||bass.length!==3&&bass.length!==6)
        throw Error('Piano, bar '+n);
      run(right,n,i,.25,notes.length===4?[r,r,r].join(' '):r);
      const [a,b,c]=bass;
      run(left,n,i,.5,bass.length===3?[a,b,c,b,a,b].join(' '):l);
    }
  }
  // p. 1
  const opening='B3 D4 B4 G4',answer='C4 E4 C5 A4',rise='C4 F#4 C5 A4';
  for(const i of [1,2,5,6,18])bar(i,opening,'G2 D3 G3');
  for(const i of [3,19])bar(i,answer,'G2 E3 A3');
  for(const i of [4,20])bar(i,answer,'G2 E3 A3',rise,'G2 D3 A3');
  bar(7,'C#4 E4 C#5 A#4','G2 E3 A#3','C#4 E4 C#5 A#4','F#2 E3 A#3');
  bar(8,'B3 D4 B4 F#4','F#2 D3 F#3','A#3 E4 A#4 F#4','F#2 C#3 F#3');
  // p. 2. In 10 both octaves of C-sharp sound against B-flat in
  // the bass. The C on the first ledger line is natural again in 11.
  bar(9,'D4 F#4 B4 F#4','B2 F#3 B3');
  bar(10,'D4 G4 D5 B4','B2 D3 B3','C#4 E4 C#5 G4','Bb2 D3 Bb3');
  bar(11,'C4 D4 C5 G4','A2 D3 A3','C4 D4 C5 F#4','D2 D3 A3');
  bar(12,'C4 F4 C5 A4','A2 C3 A3','B3 D4 B4 F4','Ab2 C3 Ab3');
  bar(13,'Bb3 C4 Bb4 F4','G2 C3 G3','Bb3 C4 Bb4 E4','C2 C3 G3');
  bar(14,'A3 E4 A4 E4 A3 E4 A4 E4 A3 B3 A4 D4','F2 A2 F3','A3 C4 A4 E4','E2 A2 E3');
  bar(15,'A3 D4 A4 F#4','D2 A2 D3','A3 C4 A4 E4','E2 A2 E3');
  bar(16,'A3 B3 A4 D4','F2 A2 F3','A3 C#4 A4 E4','E2 A2 E3');
  bar(17,'A3 D4 A4 F4 B3 D4 A4 F4 C4 D4 A4 F4','D2 A2 D3',
    'C4 D4 A4 F#4 C4 D4 B4 F#4 C4 D4 C5 F#4','C3 C2 B2 B1 A2 A1');
  // p. 3
  bar(21,'B3 D4 B4 F4 B3 D4 B4 F4 B3 D4 B4 A4','G2 D3 G3 D3 F2 B2',
    'D4 G#4 D5 B4','E2 B2 G#3');
  bar(22,answer,'A2 E3 A3',rise,'A2 F#3 A3');
  run(right,23,0,.25,[opening,opening,opening].join(' '));
  run(left,23,0,.5,'B2 D3 G3 D3 B2 D3');
  put(right,23,3,'A3+C4+G4',3);put(left,23,3,'E2+E3',3);
  // The small D2 is a grace before the first eighth, not a second
  // sounding octave throughout the arpeggio. Keep it inside this clip.
  put(left,24,0,'D2',.09);
  run(left,24,0,.5,'D3 G3 B3 G3 D4 B3');
  run(right,24,0,.25,'B3 D4 B4 G4 D4 G4 D5 B4 G4 B4 G5 D5');
  put(left,25,0,'D2+D3',1);
  run(right,25,0,.25,'B3 E4 B4 G4 E4 G4 E5 B4 G4 B4 G5 E5');
  put(left,25,3,'D4',.5); // M.G. on the upper staff
  put(right,25,3,'A4+C5',.5);
  // A quarter rest, then four groups under 8va. The fifth group returns
  // to written pitch. The lower staff changes back to bass in bar 27.
  run(right,26,1,.25,'E6 G6 E7 B6 D6 G6 D7 B6 B5 E6 B6 G6 B5 D6 B6 G6 E5 G5 E6 B5');
  run(left,26,1,.5,'B5 E5 B5 D5 E5 B4 D5 B4 B4 E4');
  run(right,27,0,.25,'D5 G5 D6 B5 B4 E5 B5 G5 B4 D5 B5 G5 E4 G4 E5 B4 D4 G4 D5 B4 B3 D4 B4 G4');
  run(left,27,0,.5,'B4 D4 E4 B3 D4 B3 B3 E3 B3 D3 G3 D3');
  put(right,28,0,'B3',.5);put(left,28,0,'G2',.5);
  return [right,left].map(hand=>hand.sort((a,b)=>a.bar-b.bar||a.q-b.q||a.pitch-b.pitch));
}

// Shape the inner voice in groups that cross the beat. Each row places
// six right-hand crests, the two bass notes and the hand's movement with
// respect to the pulse (milliseconds at quarters 0, 1.5, 3, 4.5, 6).
const touch={
  1:[[44,47,49,48,43,40],[47,40],[27,9,-12,4,25]],
  2:[[38,39,36,41,39,35],[40,36],[17,-10,13,1,-12]],
  3:[[40,43,44,42,39,38],[42,37],[-7,-14,13,19,-6]],
  4:[[39,38,40,43,46,48],[40,44],[11,15,-6,-23,5]],
  5:[[46,43,39,38,42,40],[47,36],[15,-9,-15,11,4]],
  6:[[40,43,40,44,42,41],[41,39],[8,-14,-4,5,-11]],
  7:[[44,42,40,45,46,42],[43,45],[-5,-10,7,-4,-9]],
  8:[[44,42,45,47,50,48],[42,47],[7,9,-6,-20,15]],
  9:[[49,45,42,40,43,46],[50,39],[21,-4,7,12,-4]],
  10:[[45,42,40,44,42,41],[46,44],[14,6,-7,-12,9]],
  11:[[42,41,44,40,39,41],[43,41],[13,-12,7,15,5]],
  12:[[44,41,39,42,38,37],[43,42],[8,-10,3,-5,4]],
  13:[[39,40,38,37,35,36],[40,37],[4,-8,16,9,-7]],
  14:[[38,40,43,44,46,49],[39,45],[8,12,-5,-16,6]],
  15:[[47,45,41,39,38,37],[47,39],[11,-3,-11,6,9]],
  16:[[40,43,45,47,49,51],[42,47],[5,-5,-11,-21,8]],
  17:[[49,47,45,41,38,33],[50,41],[15,1,16,-8,28]],
  18:[[35,34,33,38,36,32],[36,34],[24,5,9,11,-4]],
  19:[[36,38,39,36,34,36],[39,35],[6,-5,15,8,-8]],
  20:[[37,36,39,42,45,47],[38,41],[8,14,-5,-19,11]],
  21:[[43,46,48,51,53,55],[45,51],[20,-6,2,-18,5]],
  22:[[51,48,44,47,44,41],[50,45],[15,1,-11,2,-15]],
  23:[[45,40,36,35],[43,39],[5,-5,12,-2,8]],
  24:[[47,43,38],[42],[56,14,20,0,0]],
  25:[[40,38,36,34],[40,37],[19,-9,21,0,0]],
  26:[[0,39,38,37,36,38],[0,37],[0,6,-8,-12,2]],
  27:[[39,37,34,36,34,31],[38,36],[7,-13,6,23,37]],
  28:[[31],[34],[28,0,0,0,0]]
};
function fingers(t,notes,{c,shift},right){
  const keys=new Map();
  for(const {bar,q,d,pitch} of notes){
    const [sing,bass,drift]=touch[bar];
    const m=beat(bar,q),i=Math.floor(q),j=Math.floor(q/1.5),u=q/1.5-j;
    const arc=drift[j]+(drift[j+1]-drift[j])*u;
    const pos=(q*4)%4,k=(q*2)%6;
    const prev=sing[Math.max(0,i-1)],now=sing[i],next=sing[i+1]??now;
    const top=pos===2,low=k===0;
    const ascent=next>prev;
    let v,ms,gate;
    if(right){
      const focus=bar<=22&&[3,4,7,8,10,14,17,19,20,21,22].includes(bar);
      // A little more bow room at the top of the arc. Sometimes the
      // moving fourth sixteenth is the more important voice.
      const shade=focus&&i>=2&&i<=4?[6,9,2,0]:[5,9,0,6];
      v=now-shade[pos]-(top?3:0)+(pos===0?Math.round((prev-now)*.42):0);
      ms=arc+(ascent?[3,0,-4,-9]:[-4,-7,3,10])[pos];
      gate=top?.96:pos===0?.82:ascent?.71:.78;
    }else{
      const peak=bass[q<3?0:1];
      v=peak+3-[0,8,4,10,6,11][k]+Math.round((now-sing[q<3?0:3])*.42);
      ms=low?(q===0?0:arc*.5-4):arc*.42+[-2,6,11,-6,-10,-2][k];
      gate=low?.88:k===2?.78:k===4?.73:.82;
    }
    if(bar===23&&q===3){
      [v,ms]=({40:[38,0],52:[33,22],57:[31,29],60:[29,34],67:[35,43]})[pitch];gate=.94;
    }
    if(bar===24&&q===0){
      if(right)[v,ms]=[41,62];
      else [v,ms]=pitch===38?[35,0]:[44,53];
    }
    if(bar===25){
      if(q===0&&!right)[v,ms]=pitch===38?[40,0]:[35,19];
      if(q===3)[v,ms]=({62:[36,0],69:[31,15],72:[34,23]})[pitch];
    }
    if(bar===26&&!right&&q<3)v=({1:36,1.5:33,2:35,2.5:32})[q];
    if(bar>=26&&bar<28&&right){
      v=now-[2,5,1,6][pos];
      if(pitch>=92)v-=3;
    }
    if(bar===28){v=right?31:34;ms=right?28:0;}
    const on=Math.max(beat(bar),shift(m,ms));
    const end=shift(on,d*gate*60000/c.tempo(m).bpm);
    const last=keys.get(pitch);
    if(last)last.endTime=Math.min(last.endTime,shift(on,-34));
    const n={midiNote:pitch,startTime:on,endTime:end,velocity:v,release:Math.round(19+v*.39+(1-gate)*32)};
    t.notes.push(n);keys.set(pitch,n);
  }
  t.notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
}
function dampers(t,{control,shift},right){
  const cc=(b,n,v)=>control(t,b,n,v);
  cc(0,7,121);cc(0,10,right?71:65);cc(0,91,41);
  for(const [bar,expression,colour] of [
    [1,119,58],[2,111,54],[4,114,56],[5,115,56],[6,112,55],[8,116,57],
    [9,118,59],[10,114,56],[12,112,55],[14,111,55],[16,115,57],[18,108,53],
    [20,112,55],[21,117,57],[22,119,59],[23,113,56],[24,114,55],[25,111,54],
    [26,109,53],[27,110,55],[28,104,54]
  ]){
    cc(beat(bar),11,expression);cc(beat(bar),74,colour-(right?0:3));
  }
  // The same pedal serves both hands. Lift just before the new harmony
  // but catch a sustained bass on a quieter change within the bar.
  const sections=new Set(form.map(([bar])=>bar));
  const extra={14:[2,3],17:[3,4,5],21:[2,3],23:[3],24:[],25:[],26:[3,5],27:[1,3,4,5],28:[]};
  for(let bar=1;bar<=28;bar++){
    for(const q of extra[bar]??[3]){
      const at=beat(bar,q);
      cc(shift(at,[1,2,3,5,6,9,18,19].includes(bar)?18:-18),64,0);
      cc(shift(at,68),64,127);
    }
    const m=beat(bar);
    if(bar!==1)cc(shift(m,sections.has(bar)?-48:-22),64,0);
    cc(shift(m,bar===26?910:bar===24?33:52),64,127);
  }
  cc(beat(28,2.75),64,0);
}
function create(Project){
  const p={...Project.create(),title,key:'G',beatsPerMeasure:6,denominator:4,
    clickClocks:72,midiEnd:beat(29),tracks:[
      Project.track('0:42',0,{name:'大提琴',channel:0,color:'#eda772',level:1.18,
        roomSend:.26,tone:{attack:38,release:335,brightness:-1,resonance:0}}),
      Project.track('0:0',1,{name:'钢琴右手',channel:1,color:'#aca9ff',level:1.53,roomSend:.24}),
      Project.track('0:0',2,{name:'钢琴左手',channel:2,color:'#6acfc2',level:1.46,roomSend:.24})
    ]};
  conductor(p);
  const map=timing(p,Project);
  bowing(p.tracks[0],map);
  for(const [i,notes] of keyboard().entries()){
    fingers(p.tracks[i+1],notes,map,i===0);
    dampers(p.tracks[i+1],map,i===0);
  }
  for(const t of p.tracks)t.events.sort(Project.events.compare);
  Project.events.compile(p);
  return p;
}
module.exports={title,create};
