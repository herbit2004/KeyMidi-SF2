'use strict';

// W.C. Handy, The "St. Louis Blues", Pace & Handy, Memphis, 1914.
// Plate The St. L. B. 4, vocal staff pp. 2–5. The printed 2/4 is
// augmented to 4/4, one printed sixteenth per eighth here. All parts
// other than that line are a new arrangement for TimGM6mb.
const title='St. Louis Blues',bars=80;
const form=[
  [1,'背拍引子'],[5,'次中音主题'],[17,'弱音小号'],[29,'哈巴涅拉'],
  [37,'小调对答'],[45,'布鲁斯副歌'],[57,'吉他独奏'],[69,'双管再现'],[77,'终止句']
];
const at=(bar,beat=0)=>(bar-1)*4+beat;
const snap=b=>Math.round(b*480)/480;
const latin=b=>b>=29 && b<45;
const lift=b=>b<5?-6:b<17?-3:b<29?1:b<37?-5:b<45?-2:b<57?2:b<65?0:5;
// A pair of eighths occupies 288 + 192 ticks. The habanera is straight.
const start=(bar,e)=>at(bar,e/2+(!latin(bar) && e%2===1?.1:0));
function note(t,time,k,length,v){
  const n={midiNote:k,velocity:v,startTime:snap(time),endTime:snap(time+length)};
  t.notes.push(n);
  return n;
}
function put(t,number,beat,value){
  t.events.push(number===null?{type:'bend',beat:snap(beat),value}:{type:'cc',beat:snap(beat),number,value});
}
function curve(t,cc,points){
  let previous;
  for(let j=0;j<points.length;j++){
    const [a,lo]=points[j-1]||points[0],[b,hi]=points[j];
    const count=Math.max(1,Math.ceil((b-a)*(cc===null?38:6)));
    for(let i=1;i<=count;i++){
      const value=Math.round(lo+(hi-lo)*i/count);
      if(value!==previous)put(t,cc,a+(b-a)*i/count,value);
      previous=value;
    }
  }
}
const slides={
  catch:[[0,-1200],[.09,-390],[.19,0]],
  slur:[[0,-4250],[.14,-1580],[.24,116],[.34,0]],
  lip:[[0,-700],[.17,180],[.28,0]],
  third:[[0,0],[.25,1050],[.58,1320],[.81,250],[.91,0]],
  drop:[[0,0],[.62,0],[.8,-495],[.94,-2380],[.99,-4700],[1,0]],
  push:[[0,0],[.12,290],[.29,4560],[.47,4060],[.95,4096],[1,0]],
  bend:[[0,0],[.13,630],[.29,6690],[.36,8191],[.55,8140],[.97,8191],[1,0]],
  return:[[0,8191],[.26,8100],[.43,6450],[.62,800],[.72,0]],
  curl:[[0,0],[.18,480],[.39,4300],[.53,3860],[.77,100],[.84,0]]
};
function soloNote(t,time,pitch,dur,v,art){
  const n=note(t,time,pitch,dur,v),x=r=>n.startTime+r*(n.endTime-n.startTime);
  if(slides[art])curve(t,null,slides[art].map(([r,y])=>[x(r),y]));
  if(dur>=1.2 && art || art==='vib'){
    curve(t,1,[[x(.29),0],[x(.57),22],[x(.78),34],[x(.94),16],[x(1),0]]);
  }
  if(dur>2.2){
    // Delay vibrato until the pitch has settled. Let the air run out
    // through the answering riff, with a little renewed pressure midway.
    curve(t,11,[[x(0),111],[x(.12),124],[x(.37),114],[x(.55),118],
      [x(.79),99],[x(.93),81],[x(.985),65]]);
    put(t,11,x(1),117);
  }
}
// Offsets and spans in eighths. The second entry may be a two-string grip.
function play(t,b,notes,lag=0){
  for(const [e,pitch,span,v,art,gap=.055] of notes){
    const time=start(b,e)+lag/480,d=start(b,e+span)-start(b,e)-gap;
    if(Array.isArray(pitch))note(t,time,pitch[0],d,v-6);
    soloNote(t,time,Array.isArray(pitch)?pitch[1]:pitch,d,v,art);
  }
}

// Two twelve-bar strains. The two downbeats start with a written A♯
// grace note. Pitch wheel scoops keep the attack attached to its note.
function verse(t,b,second){
  play(t,b,[[0,71,1,96,'slur'],[1,74,1,101],[2,71,1,89],[3,67,second?2:5,93,'vib',.11]]);
  if(second)play(t,b,[[5,67,3,86,'lip',.29]]);
  play(t,b+1,[[1,63,1,76,'catch'],[2,64,1,84],[3,67,1,90],[4,70,1,99,'third'],[5,69,3,89,'vib',.13]]);
  play(t,b+2,[[0,67,14,second?96:100,'lip',second?.69:.45]]);
  play(t,b+4,[[1,64,1,84],[2,67,1,90,'lip'],[3,69,second?2:5,98,'catch',.09]]);
  if(second)play(t,b+4,[[5,69,3,91,'vib',.27]]);
  play(t,b+5,[[1,second?63:64,1,79],[2,second?64:67,1,84],[3,second?67:69,1,91],
    [4,70,1,102,'third'],[5,69,3,93,'vib',.17]]);
  play(t,b+6,[[0,67,14,second?93:97,'vib',.55]]);
  play(t,b+8,[[0,66,1,96,'catch'],[1,69,1,104],[2,66,1,90],[3,62,second?5:1,91,'lip']]);
  if(!second)play(t,b+8,[[4,62,4,85,'vib',.38]]);
  play(t,b+9,[[2,70,1,97,'third'],[3,70,1,88],[4,70,1,94],[5,69,3,90,'catch',.19]]);
  play(t,b+10,[[0,67,second?12:14,99,'lip',.54]]);
}
function habanera({sax,mute}){
  play(sax,28,[[5,74,1,78,'catch'],[6,74,1,86],[7,74,1,92]]);
  play(sax,29,[[0,74,1,101],[1,74,7,96,'vib',.29]]);
  play(sax,30,[[1,72,1,81],[2,72,1,86],[3,73,1,91],[4,74,1,98],[5,70,3,87,'lip',.12]]);
  play(sax,31,[[0,69,13,94,'vib',.37]]);
  play(mute,32,[[5,72,1,80,'catch'],[6,72,1,86],[7,72,1,91]]);
  play(mute,33,[[0,72,1,98],[1,72,7,93,'lip',.39]]);
  play(mute,34,[[2,72,1,82],[3,73,1,89],[4,74,1,100],[5,69,3,90,'vib',.16]]);
  play(mute,35,[[0,67,12,91,'catch',.41]]);
  play(sax,36,[[6,74,1,84],[7,74,1,92]]);
  play(sax,37,[[0,74,1,101,'lip'],[1,74,7,95,'vib',.38]]);
  play(sax,38,[[1,72,2,87,'catch'],[3,73,1,93],[4,74,1,104],[5,70,3,95,'lip',.18]]);
  play(sax,39,[[0,69,12,94,'vib',.43]]);
  play(mute,40,[[6,72,1,87],[7,72,1,92]]);
  play(mute,41,[[0,72,1,101],[1,72,2,91],[3,72,5,94,'vib',.33]]);
  play(mute,42,[[2,72,1,90],[3,73,1,94],[4,74,1,102],[5,69,3,90,'lip',.16]]);
  play(mute,43,[[0,67,4,87,'catch'],[4,69,4,96,'vib']]);
  play(mute,44,[[0,74,6,101,'lip',.44]]);
}
// The last eighth of each line is tied into the next bar. The two
// endings have different releases on the page, retained on the return.
function chorus(t,b,last){
  const v=last?4:0;
  for(const j of [-1,3,7])play(t,b+j,[[6,70,1,82+v,'lip'],[7,71,1,91+v]]);
  play(t,b,[[0,67,2,99+v,'catch'],[2,70,1,82],[3,71,1,94],[4,67,2,101,'lip'],[6,70,1,85],[7,71,1,94]]);
  play(t,b+1,[[0,67,2,96+v],[2,70,1,83],[3,71,1,96],[4,67,1,90],[5,70,1,83],[6,71,1,99],[7,67,13,97+v,'vib',.4]]);
  play(t,b+4,[[0,69,2,101+v,'lip'],[2,67,1,88],[3,64,1,81],[4,67,2,95],[6,69,1,86],[7,70,1,91,'third']]);
  play(t,b+5,[[0,69,2,97+v],[2,67,1,89],[3,64,1,82],[4,67,1,94],[5,70,1,86],[6,71,1,96],[7,67,13,99,'vib',.34]]);
  play(t,b+8,[[0,74,2,107+v,'catch'],[2,70,1,89],[3,71,1,98],[4,62,1,90],[5,70,1,85],[6,71,1,99],[7,60,2,92,'lip']]);
  play(t,b+9,[[1,70,1,88],[2,71,1,99],[3,62,2,92],[5,70,1,89],[6,71,1,101],[7,67,last?15:9,102,'vib',last?.22:.46]]);
}

const voicings={
  G: [52,57,59,62], G9:[53,57,59,62], Gb:[53,59,64,70], G13:[53,57,59,64],
  Gm:[52,58,62,67], Gm9:[53,57,58,62], Gm7:[53,58,62,65],
  C:[52,58,62,67], C13:[52,57,58,62], Ed:[51,55,58,62],
  D:[54,60,64,69], D13:[54,59,60,64], Dm:[53,57,60,64],
  Db:[54,60,63,69], Ds:[55,60,62,69], E:[56,62,67,71],
  Am:[55,59,60,64], A7:[55,59,61,64], Bm:[54,57,62,66],
  dim:[52,55,58,61], Gend:[47,52,57,62,67]
};
// "/" marks the change on beat 3. Gb and Db are the altered dominants.
const changes=[
  'Gm C Ed Db',
  'G Gb G Dm/G9 C13 C G Bm/E D13 C G/E Am/D',
  'G Gb G Dm/G13 C13 C G G9 D13 C G D/Db',
  'Gm Gm9 Db D Db D Gm Gm9 Gm7 Gm9 Ds D Db D Gm/A7 D',
  'G G9 G Dm/G13 C13 C G Bm/E D13 D13 G Am/D',
  'G9 C13 G Dm/G13 C dim G/E Am/D D13 C G/E Am/Db',
  'G G9 G Dm/G13 C13 C G Bm/E D13 D13 G/C Gend'
].join(' ').split(' ').map(bar=>bar.split('/'));
const chord=(b,e)=>voicings[changes[b-1][e>=4 && changes[b-1].length>1?1:0]];
const sixteenth=(b,s)=>start(b,Math.floor(s/2))+(s%2?latin(b)?.25:s%4===1?.30:.2:0);

// The plucked bass and kick share a set of accents. A negative touch
// is finger alone. Length is the fraction of space left until the next
// pluck. Different approach pitches are written for each destination.
const grooves={
  a:[[0,96,.75],[6,83,.77],[9,-68,.64],[10,92,.83],[14,-74,.72]],
  b:[[0,94,.88],[5,-48,.58],[6,86,.78],[8,92,.71],[11,-72,.61],[14,79,.82]],
  c:[[0,96,.82],[3,-74,.68],[6,85,.69],[10,90,.77],[13,-63,.72],[14,-78,.82]],
  d:[[0,96,.69],[4,-81,.86],[8,92,.87],[12,-84,.81]],
  e:[[0,94,.82],[6,83,.77],[8,94,.82],[12,-79,.73],[14,84,.7]],
  f:[[0,96,.73],[6,80,.72],[8,95,.88],[11,-66,.69],[12,-78,.86],[14,79,.82],[15,-73,.74]],
  g:[[0,94,.9],[6,-79,.74],[8,91,.88],[12,-80,.78]],
  h:[[0,95,.91],[6,-77,.82],[8,91,.76],[11,-61,.69],[12,-82,.82],[14,70,.67]],
  i:[[0,93,.75],[6,79,.73],[8,96,.76]],
  j:[[0,96,.88],[6,-72,.62],[10,88,.78],[14,-73,.74]],
  k:[[0,97,.88],[4,-83,.81],[7,-48,.51],[8,93,.83],[12,-84,.69],[14,-74,.87]],
  l:[[0,94,.86],[4,-81,.78],[8,97,.79],[12,-80,.83],[14,-72,.78]],
  stop:[[0,101,.21]], hold:[[0,96,.94]]
};
const bassChart=[
  'j 31 38 41 43','g 36 43 40 38','e 39 46 43 41 39','i 38 45 38',
  'a 31 38 42 43 30','c 31 41 46 38 35 30','j 31 38 43 37','e 38 45 31 35 37',
  'b 36 36 43 46 45 37','a 36 43 42 40 32','d 31 35 38 37','f 35 42 40 40 43 42 39',
  'a 38 45 39 38 37','j 36 46 43 33','e 31 38 40 42 43','f 33 40 38 45 44 37 32',
  'c 31 38 43 38 36 35','b 31 31 38 41 40 38','k 31 35 35 38 40 41','e 38 45 31 33 35',
  'a 36 43 47 48 37','c 36 43 46 45 40 32','d 31 35 38 40','k 31 38 38 41 43 39',
  'b 38 38 45 50 45 37','a 36 43 45 46 32','l 31 38 41 40 39','i 38 45 38',
  'g 31 38 43 38','h 31 38 43 41 39 38','g 38 45 42 45','h 38 45 48 46 45 39',
  'g 38 45 42 45','g 38 45 48 42','g 31 38 43 38','h 31 38 46 45 43 30',
  'g 31 38 46 38','h 31 38 43 41 39 38','g 38 45 43 45','h 38 45 42 43 45 39',
  'g 38 45 48 45','h 38 45 42 45 48 42','e 31 38 33 40 37','stop 38',
  'b 31 31 38 43 41 30','a 31 38 40 41 35','k 31 35 35 38 40 39','f 38 45 31 38 35 33 35',
  'c 36 43 46 40 38 37','a 36 43 47 48 32','k 31 35 38 43 42 36','e 35 42 40 43 39',
  'a 38 45 47 48 39','j 38 45 42 32','e 31 38 43 40 34','i 33 40 38',
  'a 31 38 40 41 35','b 36 36 43 46 45 32','d 31 35 40 39','e 38 45 31 33 35',
  'k 36 40 40 43 45 38','d 37 40 43 46','e 31 38 40 43 34','f 33 40 38 45 48 45 39',
  'b 38 38 45 42 45 37','c 36 43 48 46 38 32','e 31 38 40 38 34','i 33 40 38',
  'c 31 38 43 38 35 30','a 31 38 40 41 32','k 31 35 41 43 40 39','e 38 45 31 33 35',
  'a 36 43 47 48 37','b 36 36 43 46 45 32','l 31 35 38 40 36','f 35 42 40 43 44 42 39',
  'k 38 42 45 50 48 45','l 38 45 48 42 32','e 31 38 36 35 32','hold 31'
];
function bassAndKick(b,bass,kit){
  const [g,...keys]=bassChart[b-1].split(' '),hits=grooves[g];
  hits.forEach(([s,v,gate],i)=>{
    const begin=sixteenth(b,s),end=sixteenth(b,hits[i+1]?.[0]??16);
    const lag=[5,8,2,4,7][(b+i)%5]/480;
    const slide=(b===7 || b===38 || b===54 || b===63 || b===76) && i===2;
    soloNote(bass,begin+lag,Number(keys[i]),(end-begin)*gate,Math.abs(v)+lift(b),slide?'catch':null);
    if(v>0)note(kit,begin,36,.17,v+lift(b)+(s===0?2:-2)-(b>=17 && b<29?4:0));
  });
}

const fills={
  4:[[5,37,69],[6,43,74],[7,41,82]],8:[[7,38,45],[7.5,38,57]],
  12:[[5,50,69],[6,47,65],[7,45,77],[7.5,41,68]],
  16:[[4,38,77],[4.5,38,48],[5,47,76],[6,45,80],[7,43,83],[7.5,41,79]],
  20:[[6,37,72],[7,37,67]],24:[[5,38,43],[6,38,85],[7,45,72]],
  28:[[4,38,89],[4.5,38,45],[5,38,73],[5.5,38,54],[6,43,78],[7,41,84]],
  32:[[5,64,57],[7,63,58]],36:[[4.5,64,52],[5,63,62],[6,64,67],[7,62,54]],
  40:[[5,63,67],[6,64,69],[7,63,55]],43:[[5,48,69],[6,45,76],[7,43,81]],
  44:[[5,38,54],[5.5,38,62],[6,38,79],[7,38,92]],
  48:[[6,38,86],[7,37,61]],52:[[5,38,61],[6,50,77],[7,45,72]],
  56:[[4,38,101],[5,45,82],[6,43,76],[7,41,86]],
  60:[[6,38,89],[7,38,55]],64:[[5,38,69],[6,50,74],[6.5,47,71],[7,45,80],[7.5,43,77]],
  68:[[4,38,101],[4.5,38,51],[5,38,80],[6,45,84],[7,43,90]],
  72:[[5,50,73],[6,47,75],[7,45,83]],76:[[5,38,54],[6,38,102],[7,43,81]],
  79:[[4,38,82],[5,50,68],[6,45,76],[7,41,80]]
};
function drums(b,t){
  const hit=(e,k,v,lag=0,d=.115)=>note(t,start(b,e)+lag/480,k,d,v+lift(b));
  if([1,5,17,29,37,44,45,57,65,69,77,80].includes(b))hit(0,49,b===80?76:65,2,1.55);
  if(b===80){hit(0,37,63,8);return;}
  const cutoff=fills[b]?.[0][0]??8;
  if(latin(b)){
    if(b<44){
      // One bar of 3–3–2 against the dotted habanera bass, then the
      // answering two. No swing delay on the hands or on the congas.
      for(const e of b%2?[0,3,6]:[2,4])if(e<cutoff)hit(e,37,e===3?74:64,7);
      for(const e of [2,6])if(e<cutoff)hit(e,44,54,2);
      for(const e of b%2?[2,4,7]:[1,3,6])if(e<cutoff)hit(e,e<4?64:63,e===4?63:51,5);
      for(const e of [0,1,2,3,4,5,6,7])if(e<cutoff)hit(e,70,e%2?34:44,1);
    }
  }else{
    const ride=b>=45 && b<57 || b>=61 && b<79;
    const hat=b>=17 && b<29 || b>=57;
    for(let e=0;e<cutoff;e++){
      if(b<3 && e%2)continue;
      if(e===7 && (b%4===3 || b===18 || b===58)){
        hit(e,46,68,0,.37);continue;
      }
      const touch=[57,41,69,45,54,40,73,51][e]+(b*3+e)%6-3;
      if(ride && e%2===1 && (e===1 || e===5))continue;
      hit(e,ride?51:42,touch,1+e%3,ride?.31:.1);
    }
    for(const e of [2,6]){
      if(e>=cutoff || b===1 && e===2)continue;
      hit(e,hat || b>=45?38:37,e===2?88:94,11+b%4);
      if(ride)hit(e,44,49,6);
    }
    if(b>=5 && cutoff>4){
      if(b%3!==2)hit(3.5,38,36,5,.09);
      if(b%3 && cutoff>5)hit(5,38,44,6,.09);
      if(b%4===2 && cutoff===8)hit(7.5,38,42,6,.08);
      if(b>=69 && cutoff===8)hit(6,54,54,9,.27);
    }
  }
  for(const [e,k,v] of fills[b]||[])hit(e,k,v,5,.13);
}


// The Rhodes leaves the offbeat of two free for the palm-muted strings.
// Long chords get a little pedal, and the right hand rolls from the bottom.
const chordRhythms=[
  [[0,2.7,71],[5,1.6,64]],[[1,2.4,69],[4,1.5,67],[7,.72,60]],
  [[0,1.3,68],[3,.76,63],[4,2.9,71]],[[0,3.3,66],[4,1.7,74],[6,.6,58]],
  [[1,1.3,69],[3,2.2,64],[6,1.5,71]],[[0,4.7,72],[6,1.4,66]],
  [[0,2.55,73],[4,2.9,69]],[[0,1.5,71],[3,.65,62],[5,2,67]],
  [[0,5.2,67],[6,1.4,64]],[[0,1.7,69],[3,.77,66],[4,1.37,71],[6,1,61]],
  [[0,1.3,69],[3,1.4,65],[6,1,67]],[[0,1.7,72]],[[0,4.6,69]]
];
const patterns=[
  8,0,5,11, 0,4,1,2,7,1,5,3,1,4,2,6, 7,0,4,3,5,7,1,4,0,1,5,6,
  8,10,8,10,9,10,8,10,8,9,8,10,9,10,6,11,
  7,4,1,6,0,7,5,3,1,4,2,11, 5,1,7,2,4,1,6,3,0,4,2,11,
  0,4,5,6,1,7,4,3,5,4,6,12
];
const chanks=[
  [[1,74],[3,64],[5.5,51],[7,70]],[[.5,46],[3,71],[5,67],[6.5,51]],
  [[1.5,57],[3,72],[5,60]],[[1,68],[2.5,48],[5,72],[7,66]]
];
const stops=new Set([4,12,16,24,28,44,52,56,64,68,76,79]);
function comp(b,keys,rhythm){
  const pattern=patterns[b-1];
  for(const [e,length,accent] of chordRhythms[pattern]){
    const time=start(b,e)+.01,roll=b===80?19:pattern===8?9:4;
    const pitches=chord(b,e);
    pitches.forEach((k,i)=>{
      const delay=i*roll/480;
      note(keys,time+delay,k,length/2-delay,accent+lift(b)+[-4,-6,-2,1,3][i]);
    });
    if(length>=4.6){
      put(keys,64,time+.2,92);
      put(keys,64,at(b,b===80?3.96:2.91),0);
    }
  }
  if([1,4,8,11,15,23,27,44,47,51,55,59,63,71,75,79,80].includes(b))return;
  const strikes=latin(b)?b%2?[[1,65],[3,72],[6,68]]:[[2,69],[4,72],[7,61]]:chanks[(b+pattern)%4];
  for(const [e,v] of strikes){
    if(stops.has(b) && e>=4 || b===56 || b===68)continue;
    const time=start(b,e)-.009,grip=chord(b,e);
    // Drop the seventh out of some grips and let the high ghost
    // attacks through as a single string rather than a whole chord.
    const notes=e%1?[grip[3]]:e%4===3?[grip[0]+12,grip[2]]:[grip[1],grip[3]];
    notes.forEach((k,i)=>note(rhythm,time+i*.009,k,.112+(v-50)/260,v+lift(b)-i*4));
  }
}
function organ(t){
  const beds=[
    [1,3,4,[58,62,67],72],[3,0,6,[55,62,67],63],
    [7,2,5,[59,62,69],65],[11,0,5,[55,59,64],69],[14,1,5,[58,62,69],70],
    [17,1,5,[59,64,69],64],[19,1,6,[55,59,64],69],[21,0,6,[58,64,69],70],
    [23,2,5,[59,62,69],66],[25,1,5,[60,64,66],71],[27,0,7,[59,62,67],71],
    [29,0,6,[58,62,67],72],[30,0,5,[57,62,65],65],[33,2,5,[54,60,63],67],
    [35,2,5,[58,62,67],68],[37,0,6,[58,62,65],71],[39,1,6,[60,62,67],69],
    [41,2,4,[54,60,63],66],[43,0,3,[58,62,67],69],[43,4,3,[55,61,64],72],
    [45,1,5,[59,62,67],72],[47,3,4,[59,64,69],71],[49,1,6,[58,62,67],67],
    [51,0,6,[55,59,64],69],[53,1,5,[54,60,64],68],[55,1,6,[59,62,69],75],
    [58,0,7,[58,64,67],69],[60,4,3,[59,64,65],68],[61,0,6,[58,62,67],73],
    [62,0,6,[58,61,67],65],[65,0,6,[54,60,64],71],[66,1,6,[58,62,67],75],
    [69,0,6,[59,64,69],72],[70,0,5,[57,59,65],70],[73,1,6,[58,64,69],75],
    [75,2,5,[55,59,64],71],[77,0,6,[54,60,64],74],[78,1,5,[54,60,64],76],
    [79,4,3,[58,62,67],70],[80,0,7.7,[59,62,69],76]
  ];
  for(const [b,e,span,keys,v] of beds){
    const time=at(b,e/2),d=span/2;
    keys.forEach((key,i)=>note(t,time+.008*i,key,d-i*.008,v-i*3));
    curve(t,11,[[time,77],[time+d*.38,112],[time+d*.66,118],[time+d,b===80?29:78]]);
  }
}
function responses({sax,mute,guitar,keys}){
  // Four bars of call and response before the first vocal entry.
  play(guitar,1,[[0,62,1,89,'slur'],[1,65,1,86],[2,67,3,98,'third'],[6,62,1,76],[7,60,1,79]],6);
  play(guitar,2,[[0,58,2,88,'lip'],[3,55,2,83],[5,57,1,76],[6,58,2,87,'push']],6);
  play(sax,3,[[1,67,2,84,'catch'],[3,70,1,87],[4,74,3,92,'vib']],5);
  play(mute,4,[[0,69,2,88,'lip'],[3,66,1,76],[4,62,2,86,'drop']],7);
  // A guitar or the other horn takes the space left under each held G.
  play(guitar,7,[[4,59,1,80],[5,62,1,85],[6,64,1,88],[7,65,1,89,'third']],6);
  play(guitar,8,[[0,64,2,87],[3,62,1,81],[4,59,2,85],[7,55,1,72]],5);
  play(mute,11,[[5,74,2,81,'catch'],[7,76,1,84]],8);
  play(mute,12,[[0,77,2,88,'vib'],[3,76,1,79],[4,74,2,86,'drop']],8);
  play(guitar,15,[[4,64,1,78],[5,67,1,84],[6,69,2,93,'bend']],5);
  play(guitar,16,[[0,69,2,87,'return'],[2,67,1,83],[3,64,1,76],[4,62,3,91,'vib']],5);
  play(sax,19,[[4,55,2,79,'catch'],[6,59,1,85],[7,62,1,87]],6);
  play(sax,20,[[0,65,2,90],[3,64,1,80],[4,62,1,81],[5,59,2,78,'drop']],6);
  play(guitar,23,[[5,74,1,83],[6,76,2,89,'push']],7);
  play(guitar,24,[[0,77,1,90],[1,76,1,84],[2,74,1,83],[3,71,1,76],[4,67,3,86,'vib']],7);
  play(keys,27,[[2,71,1,62],[3,74,1,68],[4,76,2,74],[6,74,1,62],[7,71,1,59]],6);
  play(guitar,31,[[4,54,1,75],[5,57,1,80],[6,60,2,84]],4);
  play(guitar,32,[[0,62,3,89,'vib'],[3,66,1,78]],4);
  play(sax,35,[[4,58,3,83,'lip'],[7,57,1,79]],7);
  play(sax,36,[[0,55,3,82,'vib'],[3,62,1,85],[4,67,1,91,'catch']],7);
  play(mute,39,[[4,72,2,79,'lip'],[6,74,2,82]],6);
  play(mute,40,[[0,78,2,88,'catch'],[3,76,1,82],[4,74,1,75]],6);
  play(guitar,43,[[0,55,1,78],[1,58,1,81],[2,62,2,86],[4,64,1,82],[5,67,1,86],[6,69,2,91,'vib']],7);
  play(guitar,44,[[0,[62,66],3,94]],4);
  play(mute,47,[[2,74,2,85,'catch'],[5,76,1,80],[6,77,2,91,'lip']],8);
  play(mute,48,[[0,76,2,86],[2,74,1,81],[3,71,2,85,'drop']],8);
  play(guitar,51,[[3,59,1,83],[4,62,1,88],[5,64,1,92],[6,67,2,94,'curl']],5);
  play(guitar,52,[[0,66,1,84],[1,62,1,79],[2,59,2,86],[4,56,1,82,'lip']],5);
  play(mute,55,[[1,71,2,81,'lip'],[4,74,1,87],[5,76,1,91],[6,79,2,93,'vib']],7);
  play(mute,56,[[0,76,2,80],[3,74,1,79],[4,69,1,89,'drop']],7);
  // Keep the guitar chorus open. The horns play a two-bar answer
  // in sixths, then return underneath the last phrase of the solo.
  for(const [t,a,b,c] of [[sax,62,64,67],[mute,71,72,76]]){
    play(t,60,[[4,a,1,81],[5,b,1,78],[6,a,1,83]],6);
    play(t,61,[[1,b,1,84],[3,c,2,86,'vib']],6);
  }
  play(sax,66,[[1,58,2,81,'lip'],[4,60,1,89],[5,62,2,87]],7);
  play(mute,66,[[1,67,2,76],[4,69,1,82],[5,70,2,84,'third']],9);
  // A second, lower line gives the high muted return a darker colour.
  play(sax,69,[[0,59,2,88,'catch'],[3,62,1,78],[4,59,2,85],[7,62,1,79]],7);
  play(sax,70,[[0,59,2,84],[3,62,1,79],[4,59,1,87],[6,62,1,82],[7,59,5,86,'vib']],7);
  play(guitar,71,[[4,74,1,86],[5,76,1,88],[6,77,2,91,'push']],6);
  play(guitar,72,[[0,77,1,86],[1,76,1,82],[2,74,1,79],[3,71,1,77],[4,67,1,84]],5);
  play(sax,73,[[0,60,2,87],[2,58,1,84],[3,55,1,82],[4,58,2,85],[7,60,1,77]],7);
  play(sax,74,[[0,60,2,89],[2,58,1,84],[3,55,1,82],[4,58,1,87],[6,62,1,89],[7,59,5,90,'vib']],7);
  play(guitar,75,[[4,62,1,86],[5,64,1,89],[6,67,2,93,'curl']],6);
  play(guitar,76,[[0,69,1,88],[1,67,1,84],[2,66,2,88],[4,64,1,86]],6);
  play(sax,77,[[0,66,2,93,'catch'],[3,62,1,87],[4,54,1,91],[6,62,1,89],[7,54,2,85]],7);
  play(sax,78,[[2,62,1,89],[3,54,2,84],[6,62,1,92],[7,55,8,97,'vib']],7);
  play(guitar,79,[[0,59,1,79],[1,62,1,85],[2,64,2,91,'vib'],[4,67,1,85],[5,69,1,87],[6,70,2,94,'push']],5);
  play(sax,80,[[0,59,7.5,85,'vib']],7);
  play(guitar,80,[[0,[71,76],6,88,'vib']],6);
}


function guitarChorus(g){
  const riff=(b,notes)=>play(g,b,notes,6);
  // A short low-register question, a triplet run, then a second answer
  // an octave higher. The pre-bent string actually releases over C13.
  riff(57,[[0,55,2,98,'slur'],[3,58,1,82,'third'],[4,59,1,93],[5,62,1,88],[6,65,2,102,'bend']]);
  riff(58,[[0,65,2,95,'return'],[2,64,1,89],[3,60,1,82],[4,58,2,89,'third'],[7,55,1,77]]);
  riff(59,[[0,55,2,99,'slur'],[2,58,2/3,81],[8/3,59,2/3,87],[10/3,62,2/3,90],
    [4,64,1,96],[5,67,1,91],[6,69,2,102,'curl']]);
  riff(60,[[0,[65,69],1,92],[1,[64,67],1,82],[2,[62,65],2,97]]);
  riff(61,[[5,67,1,92,'catch'],[6,69,1,85],[7,70,1,99,'third']]);
  riff(62,[[0,73,2,103,'lip'],[2,70,1,90],[3,67,1,84],[4,64,1,88],[5,61,1,79],[6,58,2,97,'vib']]);
  riff(63,[[0,59,1,94,'slur'],[1,62,1,89],[2,67,1,98],[3,69,1,93],[4,71,2,102,'lip'],[6,74,1,96],[7,76,1,99]]);
  riff(64,[[0,79,3,107,'bend'],[3,79,1,89],[4,78,1,94],[5,76,1,89],[6,74,2,99,'vib']]);
  riff(65,[[0,69,1,86],[1,72,1,91],[2,74,2,106,'bend'],[4,74,2,94,'return'],[6,72,1,91],[7,69,1,86]]);
  riff(66,[[0,67,1,97,'catch'],[3,64,1,87],[6,62,2,93,'curl']]);
  riff(67,[[0,[59,67],2,101],[2,[62,69],1,89],[3,[64,71],1,97],[4,74,1,103],
    [5,71,1,96],[6,68,1,91],[7,64,1,86]]);
  riff(68,[[0,60,1,91],[1,59,1,85],[2,57,1,81],[3,55,1,78],[4,54,1,97,'drop']]);
  curve(g,11,[[at(57),119],[at(58),126],[at(60),118],[at(61,2),109],[at(63),118],
    [at(64),127],[at(66),119],[at(67),125],[at(68,2),113],[at(68,3),127]]);
}

function create(Project){
  const p=Project.create(),end=at(bars+1);
  p.bpm=99;p.title=title;p.key='G';
  p.tempos=[[5,102],[13,103],[17,104],[25,105],[28,101],[29,98],[37,100],
    [43,97],[44,90],[44.5,94],[44.75,102],[45,106],[53,107],[57,108],[65,110],
    [69,108],[77,106],[79,98],[79.5,93],[79.75,89],[80,79]]
    .map(([b,bpm])=>({beat:at(b),bpm}));
  Project.events.setKey(p,'Gm',at(29));
  Project.events.setKey(p,'G',at(45));
  p.sections=form.map(([b,name],i)=>({name,start:at(b),end:at(form[i+1]?.[0]??bars+1)}));
  p.tracks=[];
  function add(name,patch,channel,level,volume,pan,roomSend,release,brightness=0,attack=0,extras={}){
    const t=Project.track(patch,p.tracks.length,{name,channel,level,pan,roomSend,...extras});
    if(release)t.tone={attack,release,brightness,resonance:0};
    put(t,7,0,volume);p.tracks.push(t);
    return t;
  }
  const band={
    sax:add('次中音萨克斯','0:66',0,.99,110,-.12,.35,136,-11,7),
    mute:add('弱音小号','0:59',1,.97,109,.18,.34,124,-6,6,{color:'#91dcef'}),
    guitar:add('爵士吉他','0:26',2,.92,99,.09,.29,139,-1,1,{echoSend:.10,chorusSend:.12}),
    keys:add('电钢琴','0:4',3,.78,92,-.40,.20,0,0,0,{chorusSend:.18}),
    bass:add('指弹贝斯','0:33',4,.79,96,0,.04,94,-4),
    kit:add('标准鼓组','128:0',9,.86,105,0,.11),
    rhythm:add('闷音吉他','0:28',5,.73,90,.53,.14,74,-2),
    organ:add('拉杆风琴','0:16',6,.75,94,.31,.29,170,-3,16,{color:'#b5d575',chorusSend:.20})
  };
  const {sax,mute,guitar,keys,bass,kit,rhythm}=band;
  verse(sax,5,false);verse(mute,17,true);habanera(band);
  // Keep the lower mute sample audible before the brighter F5 entry.
  for(const n of mute.notes)if(n.midiNote>=70 && n.midiNote<=76)n.velocity=Math.min(127,n.velocity+4);
  chorus(sax,45,false);chorus(mute,69,true);
  guitarChorus(guitar);responses(band);organ(band.organ);
  for(let b=1;b<=bars;b++){
    bassAndKick(b,bass,kit);drums(b,kit);comp(b,keys,rhythm);
  }
  for(const [t,moves] of [
    [guitar,[[4,99,91],[28,91,87],[44,87,96],[56,96,108],[64,108,112],[68,112,95],[79,95,99]]],
    [keys,[[4,92,87],[28,87,96],[44,96,88],[56,88,83],[68,83,91],[79,91,98]]],
    [mute,[[4,109,98],[16,98,115],[28,115,108],[44,108,98],[68,98,113]]],
    [sax,[[16,110,100],[28,100,111],[44,111,114],[56,114,98],[68,98,104]]]
  ])for(const [b,from,to] of moves)curve(t,7,[[at(b),from],[at(b,3.75),to]]);
  // The final bass pedal sets the exact song length. Keep the MIDI
  // control resets inside the last clip when exported and reimported.
  bass.notes.at(-1).endTime=end;
  for(const t of [bass,guitar,keys])curve(t,11,[[end-2.1,119],[end-1,101],[end-.44,62],[end-.06,23]]);
  for(const t of p.tracks){
    if(t.events.some(e=>e.number===11))put(t,11,end-1/p.ppq,127);
    t.notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
    t.events.sort(Project.events.compare);
    t.clips=p.sections.filter(c=>t.notes.some(n=>n.startTime>=c.start && n.startTime<c.end)
      || t.events.some(e=>e.beat>=c.start && e.beat<c.end)).map(c=>({...c}));
  }
  Project.events.compile(p);
  return p;
}

module.exports={title,create};
