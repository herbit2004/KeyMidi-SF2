'use strict';

// Thomas Waller & Harry Brooks, Ain’t Misbehavin’, Mills Music, Inc.,
// New York, 1929. Vocal staff pp. 3–5 of the Connie's Hot Chocolates
// score (Levy 155/004a). Both printed endings are played. The verse is
// placed between choruses and the second A pair becomes a guitar feature.
const score=require('../tools/phrasing.cjs');
const title='Ain’t Misbehavin’';
const form=[
  [1,'次中音主题'],[9,'单簧管接句'],[17,'双管桥段'],[25,'主题回转'],
  [33,'吉他主歌'],[41,'主歌应答'],[49,'吉他独奏'],[57,'颤音琴对答'],
  [65,'桥段再现'],[73,'尾声']
];
const tempos=[[5,102],[9,104],[17,106],[21,108],[24,104],[25,102],[31,100],[32,104],
  [33,110],[37,112],[41,113],[45,115],[48,111],[49,114],[53,116],[57,118],[61,119],
  [64,115],[65,110],[69,112],[72,105],[73,103],[77,101],[78,98],[79,92],[79,86,8],[80,77]];
const swing=b=>b<17?55:b<33?51:b<49?44:b<65?41:b<73?47:56;
const step=(b,e)=>e*2+(e%2===1?swing(b)/120:0);
const lift=b=>b<9?-3:b<17?0:b<25?4:b<33?1:b<41?-5:b<49?-2:b<57?2:b<65?5:b<73?4:0;

// The melody uses eighth positions. A tied pitch only has one attack,
// even over the long first cadence. Pitch bend is confined to that note.
function tune({note,envelope},{sax,reed,lead}){
  function sing(t,b,entries){
    for(const [e,k,span,v,art,gap] of entries){
      const x=step(b,e),d=step(b,e+span)-x-(gap??(span>=3?.68:.21));
      note(t,b,x,k,d,v+lift(b),art);
      if(span>=4){
        envelope(t,11,b,[[x,111],[x+d*.19,124],[x+d*.47,115],[x+d*.6,118],
          [x+d*.87,94],[x+d*.98,76],[x+d+.04,117]]);
      }
    }
  }
  function head(t,b,endPitch,endSpan){
    const last=b===73;
    const hook=[[1,63,1,85,'lip'],[2,65,1,89],[3,63,1,84],[4,70,1,99,'scoop'],[5,70,3,95,'sing']];
    sing(t,b,hook);
    sing(t,b+1,[[1,65,1,84],[2,67,1,91],[3,65,1,83],[4,72,4,99,'lip']]);
    sing(t,b+2,[[1,70,1,85],[2,72,1,91],[3,70,1,84],[4,75,1,101,'scoop'],[5,75,2,96],[7,74,1,86]]);
    // In the last A on p. 5, the G♭ is short and F takes the beat.
    sing(t,b+3,[[0,77,1,104,'lip'],[1,75,1,91],[2,72,1,89],[3,67,2,85],
      [5,66,last?1:2,88,'curl'],[last?6:7,65,last?2:1,81]]);
    sing(t,b+4,[[1,63,1,87],[2,65,1,94],[3,63,1,86],[4,70,1,101,'lip'],[5,70,3,97,'sing']]);
    sing(t,b+5,[[1,65,1,85],[2,67,1,93],[3,65,1,86],[4,72,1,101,'lip'],[5,72,2,94],[7,70,1,88]]);
    sing(t,b+6,[[0,endPitch,endSpan,100,'sing',last?.35:.87]]);
  }
  function bridge(t,u,b){
    for(let i=0;i<4;i++){
      const k=i===3?76:75;
      sing(t,b+i,[[2,k,1,98+i,'lip'],[3,72,1,85],[4,k,1,93+i],[5,72,3,90+i,i%2?'fall':'sing']]);
    }
    sing(u,b+4,[[2,77,2,97,'scoop'],[4,77,2,101],[6,77,2,104]]);
    sing(u,b+5,[[0,77,2,105],[2,75,2,96],[4,74,2,92],[6,72,2,88]]);
    sing(u,b+6,[[0,70,4,96,'lip'],[4,72,4,102,'sing']]);
    sing(u,b+7,[[0,67,4,92,'scoop'],[4,65,4,88,'sing']]);
  }
  head(sax,1,67,16);head(reed,9,63,14);bridge(sax,reed,17);
  head(sax,25,75,8);
  // Moderato verse on pp. 3–4. The repeated B naturals are deliberate.
  for(const [b,t] of [[33,lead],[41,reed]]){
    for(const i of [0,2]){
      sing(t,b+i,[[0,67,1,91,'lip'],[1,70,2,95],[3,67,1,82],[4,71,2,97],[6,71,2,88]]);
      sing(t,b+i+1,[[0,71,8,i?92:98,'sing',1.15]]);
    }
  }
  sing(lead,37,[[0,67,1,86],[1,70,2,96,'curl'],[3,67,1,84],[4,71,2,97],[6,67,2,87]]);
  sing(lead,38,[[0,74,1,101,'fret'],[1,72,2,94],[3,67,5,91,'sing']]);
  sing(lead,39,[[0,67,1,87],[1,72,2,99],[3,67,1,85],[4,72,2,96],[6,72,2,94]]);
  sing(lead,40,[[0,72,8,99,'lip']]);
  sing(reed,45,[[0,70,1,91],[1,75,2,101,'lip'],[3,70,1,90],[4,75,2,97],[6,75,2,94]]);
  sing(reed,46,[[0,75,1,99],[1,72,2,93],[3,72,5,94,'sing']]);
  sing(reed,47,[[0,74,1,94],[1,71,2,89],[3,67,1,81],[4,64,2,84],[6,71,2,94]]);
  sing(reed,48,[[0,67,4,92,'fall']]);
  bridge(reed,sax,65);head(sax,73,75,14);
}

// Lower and upper voices are voiced independently of the walking bass.
// Split symbols change on beat three. The verse shifts the dominant
// beneath a repeated B, then opens into C minor for the second half.
const shapes={
  Eb:[50,55,58,65], E6:[51,55,60,65], E7:[49,55,60,65], Ed:[52,55,58,61],
  Fm:[51,56,60,67], F:[51,57,60,67], Fd:[54,57,60,63],
  Gm:[53,58,62,69], G:[53,59,62,67], Galt:[53,59,63,68],
  Ab:[55,60,63,70], Ab6:[53,60,63,68], Abm:[54,59,63,68], A7:[55,61,64,70],
  B:[50,56,60,65], Bs:[51,56,60,65], B13:[50,56,60,67],
  Cm:[51,55,58,62], C:[52,58,62,67], Cb9:[52,58,61,67],
  E9:[50,56,59,66], Ebm:[54,58,63,65], Ab7:[54,60,63,70],
  Db:[53,59,63,68], Fin:[51,55,60,65,70]
};
const first='E6/Ed Fm/Fd Eb/Cb9 Fm/Abm Ab/Abm F/B';
const passage='Cm Ab7 F C F Fm/B Gm/C Fm/B13';
const chart=[
  first,'E6/C Fm/B13', first,'E6/Cm Fm/Galt',passage,first,'E6/Cb9 Fm/B',
  'Eb/G E9 Ebm/G E9 Ebm/G Cm F/B Cm/B',
  'Eb/G E9 Ebm/G E9 Ab Fm G/E9 Cm/B',
  'E6/Ed Fm/Fd Gm/C Fm/B Ab/Abm F/B E6/Cb9 Fm/B',
  'Eb/Ed Fm/Fd Eb/C Fm/B Ab/Db Gm/C Fm/B E6/Galt',
  passage,first,'E6/Abm Fin'
].join(' ').split(' ').map(bar=>bar.split('/'));
const chord=(b,e)=>shapes[chart[b-1][e>=4 && chart[b-1].length>1?1:0]];

// Each row contains four plucks. The letter controls the push, space
// and weight of the line, with optional pickups between these pitches.
const walking=[
  'b 39 46 40 34','a 29 36 30 34','c 31 34 36 30','b 29 36 32 31',
  'd 32 39 44 38','a 29 36 34 38','c 39 43 36 35','f 29 36 34 38',
  'c 39 43 40 34','b 29 36 30 37','a 31 38 36 30','e 29 36 32 39',
  'b 32 39 44 30','c 29 33 34 38','d 39 46 36 35','a 29 36 31 35',
  'a 36 43 39 33','b 32 39 42 30','c 29 33 36 35','b 36 43 40 30',
  'e 29 36 39 33','c 29 32 34 32','a 31 38 36 30','f 29 36 34 38',
  'b 39 46 40 34','d 29 36 30 34','a 31 38 36 30','c 29 36 32 31',
  'e 32 39 44 30','b 29 36 34 38','d 39 43 36 35','f 29 36 34 38',
  'a 39 46 31 35','g 40 35 32 38','b 39 46 31 35','e 40 35 32 38',
  'c 39 42 31 35','a 36 43 39 30','b 29 36 34 35','f 36 43 34 38',
  'b 39 46 31 35','c 40 44 47 38','a 39 46 31 35','e 40 35 32 33',
  'd 32 39 44 30','b 29 36 32 30','c 31 35 40 35','f 36 43 34 38',
  'c 39 43 40 34','b 29 36 30 34','a 31 38 36 30','c 29 32 34 31',
  'b 32 39 44 30','e 29 36 34 38','c 39 43 36 30','f 29 36 34 38',
  'e 39 46 40 34','c 29 32 30 34','b 31 38 36 30','c 29 36 34 33',
  'd 32 39 37 32','c 31 34 36 30','b 29 36 34 38','f 39 46 31 35',
  'c 36 39 43 33','b 32 39 42 30','e 29 36 39 35','a 36 43 40 30',
  'c 29 33 36 33','e 29 36 34 32','b 31 38 36 30','f 29 36 34 38',
  'a 39 46 40 34','b 29 36 30 34','c 31 38 36 30','a 29 36 32 39',
  'd 32 39 44 30','b 29 36 34 38','a 39 46 32 38','h 39 46 39'
];
const bassFigures={
  a:[[0,94,.82],[3,79,.72],[4,90,.84],[6,78,.77]],
  b:[[0,96,.79],[2,75,.63],[4,93,.84],[7,71,.76]],
  c:[[0,96,.85],[2,81,.79],[4,89,.88],[6,82,.82]],
  d:[[0,94,.77],[3,82,.84],[4,90,.76],[7,76,.77]],
  e:[[0,94,.69],[2,79,.75],[4,93,.83],[6,76,.7]],
  f:[[0,97,.67],[2,77,.72],[4,91,.76],[6,82,.77]],
  g:[[0,92,.88],[3,82,.69],[5,85,.74],[7,75,.82]],
  h:[[0,92,.93],[4,79,.72],[6,95,.31]]
};
const extra={
  4:[6,35],6:[7,37],8:[7,37],13:[1,36],16:[7,34],20:[5,38],
  22:[7,33],24:[7,37],27:[7,31],30:[6,36],32:[7,40],36:[5,39],
  40:[7,37],44:[5,35],48:[7,37],50:[6,37],52:[7,32],54:[7,37],
  56:[7,37],58:[7,35],60:[7,31],62:[7,31],64:[7,34],68:[7,31],
  71:[6,33],72:[7,37],75:[7,31],78:[6,36]
};
function plucks({note},b,bass,kit){
  const [g,...pitches]=walking[b-1].split(' ');
  const notes=bassFigures[g].map(([e,v,gate],i)=>[e,Number(pitches[i]),v,gate]);
  if(extra[b])notes.push([...extra[b],69,.74]);
  notes.sort((a,b)=>a[0]-b[0]);
  notes.forEach(([e,k,v,gate],i)=>{
    const x=step(b,e),d=step(b,notes[i+1]?.[0]??8)-x;
    const slide=i===0 && [7,18,25,42,53,61,73].includes(b);
    note(bass,b,x,k,d*gate,v+lift(b),slide?'lip':null,[4,7,5,9,6][(b+i)%5]);
    if(e===0 || e===4 && b!==1 && b!==80 || e===6 && (b%4===0 || b===55)){
      note(kit,b,x,36,.69,(e===0?86:e===4?78:67)+lift(b));
    }
  });
}

const brushFills={
  4:[[7,38,57],[7.5,38,66]],8:[[5,38,58],[6,38,85],[7,37,62]],
  12:[[6,38,82],[7,38,58]],16:[[4,38,76],[5,38,57],[6,45,71],[7,43,77]],
  20:[[5,38,62],[6,37,76],[7,38,71]],24:[[4,38,79],[4.5,38,46],[5,38,68],[6,45,72],[7,43,75]],
  28:[[6,38,77],[7,37,65]],32:[[4,38,82],[5,37,68],[6,38,86]],
  36:[[6,38,74],[7,38,60]],40:[[5,38,55],[6,38,82],[7,45,69]],
  44:[[6,37,67],[7,38,58]],48:[[4,38,83],[5,38,67],[6,45,75],[7,43,80]],
  52:[[6,38,86],[7,38,64]],56:[[5,38,61],[6,45,77],[7,47,81]],
  60:[[5,38,53],[6,38,87],[7,37,69]],64:[[4,38,94],[5,48,76],[6,45,78],[7,43,86]],
  68:[[5,38,74],[6,37,71],[7,38,86]],72:[[4,38,79],[5,45,71],[6,43,78]],
  76:[[6,38,85],[7,38,61]],79:[[4,38,74],[5,45,69],[6,43,67]]
};
function brushes({note},b,t){
  function hit(e,k,d,v,lag=4){
    note(t,b,step(b,e),k,d,lift(b)+v,null,lag);
  }
  if([1,9,17,25,33,41,49,57,65,73,80].includes(b))hit(0,49,5,b===80?69:52);
  if(b===80){hit(6,37,.48,67,0);return;}
  const limit=brushFills[b]?.[0][0]??8;
  const ride=b>=17 && b<25 || b>=49 && b<73;
  // Rest the hand that played the closed hat for the guitar verse.
  // The wire stays on the head through each backbeat. Lift it for the
  // fill into the answering line so both hands are available again.
  const circle=b>=33 && b<=40;
  if(circle){
    const [a,z]=[[61,65],[59,62],[62,68],[64,57],[60,58],[58,64],[62,66],[61,56]][b-33];
    hit(0,40,8,a,0);
    if(limit>=6)hit(4,40,(limit-4)*2,z,0);
  }
  for(let e=0;!circle && e<limit;e++){
    if(b<=2 && e%2 || ride && e%4===1)continue;
    if(e===7 && b%4===3)hit(7,46,1.2,61);
    else hit(e,ride?51:42,ride?1.31:.5,[56,38,64,48,52,41,68,44][e]+b%5,3+e%3);
  }
  for(const e of [2,6])if(e<limit){
    hit(e,38,1.06,e===2?82:88,12+b%4);
    if(ride||circle)hit(e,44,.59,49);
    else if(b%4===3 && e===6)hit(e,37,.5,59,9);
  }
  if(b>2 && limit>3){
    if(b%3!==1)hit(3.5,38,.37,47,4);
    if(b%3===1 && limit>5)hit(5,38,.47,49,7);
    if(b%4===2 && limit===8)hit(7.5,38,.43,41);
  }
  for(const [e,k,v] of brushFills[b]||[])hit(e,k,.45,v);
}

const pianoRhythms=[
  [[0,1.48,74],[3,.74,62],[4,3.2,70]],[[1,2,70],[4,1.58,71],[7,.58,63]],
  [[0,3.45,69],[4,2,71],[7,.54,61]],[[0,2.1,71],[5,1.87,66]],
  [[0,2.16,72],[4,3.1,71]],[[0,1.52,71],[3,.59,65],[5,2.22,69]],
  [[0,3.2,73],[4,3.45,70]],[[0,2.6,72],[4,1.23,76]],
  [[0,5.1,69],[6,1.2,71]],[[0,1.65,74],[2,1.35,63],[4,2.5,72]],
  [[0,3.2,67],[4,1.4,71],[6,1.4,78]],[[0,3.8,69],[6,.76,86]]
];
const strikes=[
  6,1,0,4,2,5,3,7, 3,0,1,5,4,3,2,7, 8,3,8,0,8,1,4,7, 4,1,0,3,5,4,6,7,
  6,8,3,8,5,8,0,7, 3,8,4,8,8,5,1,7, 0,3,4,5,3,1,6,7, 1,3,0,4,5,3,1,7,
  8,4,8,2,8,9,6,7, 6,0,2,5,1,4,6,11
];
function backing({note,cc},b,{piano,nylon}){
  const pattern=strikes[b-1];
  for(const [e,len,v] of pianoRhythms[pattern]){
    const x=step(b,e),keys=chord(b,e);
    const spread=b===80?14:len>3?7:4;
    keys.forEach((k,i)=>{
      const lag=i*spread;
      // In a long pedalled chord, release the inner fingers early
      // while the thumb and the upper voice continue to sing.
      const release=len>5?[.62,2.4,2.1,.32][i]:0;
      note(piano,b,x,k,len*2-lag/120-release,v+lift(b)+[-3,-7,-4,1,3][i],null,3+lag);
    });
    if(len>3.3){
      cc(piano,64,b,x+.46,93);
      cc(piano,64,b,x+(len>4?11.2:7.79),0);
    }
  }
  // Nylon chords are short replies to the piano, with the upper
  // string picked first on the way back. Leave space at cadences.
  if([2,7,8,15,16,21,24,31,32,34,38,40,42,46,48,55,56,63,64,69,72,79,80].includes(b))return;
  const rhythm=pattern%3===0?[1,3,6]:pattern%3===1?[2,5,7]:[1,3,5,7];
  for(const e of rhythm){
    const grip=chord(b,e);
    const strum=e%4===3?[grip[3],grip[2]]:[grip[1],grip[2],grip[3]];
    for(const [i,k] of strum.entries()){
      note(nylon,b,step(b,e),k,e%2?.69:1.2,(e%2?66:71)-i*4+lift(b),null,-4+i*6);
    }
  }
}

// A few isolated mallet attacks answer the long notes. Fewer and
// longer chords in the bridge let the bass and brushes come forward.
function replies({line,note},{sax,reed,lead,vibes}){
  const answer=(t,b,entries,lag=9)=>line(t,b,entries.map(([e,k,d,v,a])=>
    [step(b,e),k,step(b,e+d)-step(b,e)-.26,v,a]),lag);
  const ringing=[
    [1,0,[75,82],2,66],[2,6,[72,80],1,68],[5,0,[75,80],2,64],
    [9,0,[70,79],2,65],[10,5,[72,77],2,67],[13,4,[71,75],2,68],
    [17,0,[67,75],4,66],[18,0,[66,75],4,68],[19,0,[65,72],4,69],[20,0,[64,72],4,70],
    [23,4,[70,76],2,71],[25,0,[70,75],3,65],[29,0,[72,80],2,66],
    [33,0,[70,75],2,65],[35,4,[71,74],3,66],[37,0,[70,75],2,67],
    [41,0,[70,75],2,66],[43,4,[71,74],3,68],[45,0,[72,79],3,69],
    [49,0,[70,75],2,68],[51,4,[72,76],2,69],[53,0,[72,80],2,72],
    [61,0,[72,75],3,75],[65,0,[67,75],3,72],[66,0,[66,75],3,73],
    [67,0,[65,72],3,74],[68,0,[64,72],3,74],[69,2,[65,72],2,73],
    [73,0,[70,79],3,69],[77,4,[71,75],3,65],[80,6,[70,75,82],1,71]
  ];
  for(const [b,e,keys,d,v] of ringing)keys.forEach((k,i)=>{
    const lag=3+i*8;
    // Let the highest mallet ring to the end of the last written rest.
    const duration=b===80 && i===2?4-lag/120:d*2;
    note(vibes,b,step(b,e),k,duration,v-i*3,null,lag);
  });
  answer(lead,2,[[5,60,1,73],[6,63,1,81],[7,65,1,83,'lip']]);
  answer(reed,7,[[3,70,1,74],[4,72,1,81],[5,75,1,85],[6,79,2,91,'sing']]);
  answer(reed,8,[[0,77,2,88,'lip'],[3,75,1,83],[4,74,2,79],[6,70,1,74]]);
  answer(lead,10,[[5,68,1,81],[6,66,1,85,'curl'],[7,63,1,79]]);
  answer(sax,15,[[3,55,1,75],[4,58,1,82],[5,60,1,88],[6,63,2,92,'lip']]);
  answer(sax,16,[[1,65,2,83],[4,62,2,78,'fall']]);
  for(const b of [17,65]){
    for(const [i,k] of [60,56,53,60].entries())answer(lead,b+i,[[0,k,1,81],[1,k+7,1,75]]);
    answer(lead,b+5,[[1,65,2,82],[4,62,2,85],[7,58,1,76]]);
    answer(vibes,b+7,[[2,72,1,66],[3,68,1,70],[4,65,2,67],[6,62,1,63]]);
  }
  answer(reed,26,[[5,80,1,75],[6,78,1,80],[7,75,1,74]]);
  answer(lead,31,[[1,67,1,78],[2,70,1,83,'curl'],[3,72,1,89],[4,75,2,93,'sing'],[7,72,1,81]]);
  answer(lead,32,[[0,68,2,86],[3,65,1,79],[4,62,2,82,'fall']]);
  answer(vibes,34,[[3,76,1,65],[4,78,1,68],[5,80,1,73],[6,76,2,65]]);
  answer(sax,36,[[2,64,2,78,'lip'],[4,62,1,83],[5,59,1,79],[6,56,2,75]]);
  answer(reed,40,[[4,79,1,80],[5,77,1,77],[6,74,1,75],[7,70,1,74]]);
  answer(lead,42,[[3,64,1,77],[4,66,1,83],[5,68,1,87],[6,71,2,86,'sing']]);
  answer(sax,44,[[3,59,1,75],[4,62,1,81],[5,64,1,86],[6,68,2,86,'lip']]);
  answer(sax,48,[[4,65,1,80],[5,68,1,83],[6,70,2,87,'lip']]);
  answer(reed,52,[[4,74,1,84],[5,77,1,89],[6,80,2,84,'sing']]);
  answer(sax,55,[[4,58,1,83],[5,60,1,88],[6,64,2,86,'sing']]);
  answer(sax,58,[[1,65,2,81],[4,63,2,79,'fall']]);
  answer(reed,62,[[0,77,2,87,'lip'],[3,75,1,81],[4,76,2,84]]);
  answer(reed,74,[[5,80,1,81],[6,78,1,85],[7,75,1,79]]);
  answer(lead,76,[[4,60,1,80],[5,59,2,84,'curl'],[7,58,1,77]]);
  answer(reed,79,[[0,67,3,87,'lip'],[4,68,2,82],[6,71,2,81]]);
  answer(lead,79,[[1,58,1,82],[2,60,1,88],[3,63,1,89],[4,66,2,92,'half'],[6,66,2,81,'return']]);
  answer(lead,80,[[0,63,2,85],[2,58,1,79],[3,55,1,75],[6,63,1,92]]);
  answer(reed,80,[[0,70,5,86,'sing'],[6,67,1,90]]);
}


// Two eight-bar solo phrases. The second lets a second instrument
// complete the guitar's lines. The bends resolve on chord changes.
function guitarSolo({note,envelope},{lead,vibes}){
  function runs(t,b,notes){
    for(const [e,k,d,v,art] of notes){
      const x=step(b,e),len=step(b,e+d)-x-.23;
      if(Array.isArray(k))note(t,b,x,k[0],len,v-6,null,7);
      note(t,b,x,Array.isArray(k)?k[1]:k,len,v,art,7);
    }
  }
  const g=(b,notes)=>runs(lead,b,notes);
  g(49,[[0,55,1,92,'fret'],[1,58,1,84],[2,60,2,99,'curl'],[5,61,1,83],[6,64,1,90],[7,67,1,94]]);
  g(50,[[0,68,2,101,'lip'],[2,67,1,87],[3,65,1,82],[4,63,2,90],[6,60,1,80],[7,57,1,75]]);
  g(51,[[0,58,1,85,'lip'],[1,62,1,88],[2,65,1,93],[3,67,1,90],[4,70,3,104,'bend']]);
  g(52,[[0,72,1,96],[1,70,1,89],[2,68,1,84],[3,65,1,83]]);
  g(53,[[1,[60,68],1,92],[2,[63,72],1,88],[3,[65,75],1,97],[4,[63,71],2,93],[7,68,1,86]]);
  g(54,[[0,67,2,99,'bend'],[2,67,1,85],[3,65,1,80],[4,62,2,90,'sing'],[7,58,1,81]]);
  g(55,[[0,55,1,89,'fret'],[1,58,1,86],[2,63,1,96],[3,67,1,93]]);
  g(56,[[0,65,2/3,91],[2/3,67,2/3,83],[4/3,68,2/3,89],[2,72,1,96],[3,75,1,94],
    [4,77,2,104,'arch'],[6,74,1,89],[7,70,1,84]]);
  g(57,[[0,67,2,99,'scoop'],[2,70,1,90],[3,72,1,94],[4,73,2,100,'sing']]);
  runs(vibes,57,[[5,76,1,81],[6,79,1,85],[7,82,1,89]]);
  runs(vibes,58,[[0,80,2,90],[2,79,1,83],[3,77,1,78],[4,75,1,81],[5,72,1,77],[6,69,2,75]]);
  g(59,[[0,70,1,91],[1,72,1,86],[2,75,2,105,'curl'],[4,76,2,101,'lip'],[6,79,1,103],[7,82,1,99]]);
  g(60,[[0,80,2,106,'arch'],[2,77,1,91],[3,75,1,84],[4,74,2,94,'sing']]);
  runs(vibes,60,[[5,68,1,81],[6,70,1,83],[7,74,1,88]]);
  g(61,[[0,72,2,96,'lip'],[3,70,1,86],[4,68,1,89],[5,65,1,83],[6,63,2,94,'half']]);
  g(62,[[0,62,2,92,'scoop'],[3,58,1,85],[4,60,2,91,'curl']]);
  runs(vibes,62,[[5,67,1,80],[6,70,1,84],[7,72,1,86]]);
  runs(vibes,63,[[0,75,2,89],[2,72,1,84],[3,68,1,81],[4,65,2,82]]);
  g(63,[[4,[62,68],1,94],[5,[65,70],1,91],[6,[68,74],2,103]]);
  g(64,[[0,75,1,106,'lip'],[1,72,1,95],[2,70,1,96],[3,67,1,90],[4,65,2,94,'fall']]);
  envelope(lead,11,49,[[0,116],[12,122],[33,127],[48,111],[61,105],[72,120],[81,126],[107,116],[124,127]]);
  envelope(lead,11,57,[[0,125],[25,111],[37,121],[48,127],[65,119],[89,111],[114,126],[125,117]]);
}

function create(Project){
  const writer=score(Project,{title,bars:80,form,bpm:100,tempos,key:'Eb'});
  const {part,envelope}=writer;
  const tone=(attack,release,brightness)=>({tone:{attack,release,brightness,resonance:0}});
  const band={
    sax:part('次中音萨克斯','0:66',0,.98,111,57,.35,tone(10,152,-11)),
    reed:part('单簧管','0:71',1,.91,107,77,.34,tone(8,132,-4)),
    lead:part('爵士吉他','0:26',2,.93,101,69,.25,{...tone(1,128,-2),echoSend:.095,chorusSend:.125}),
    piano:part('三角钢琴','0:0',3,.77,91,44,.21,tone(1,181,-3)),
    bass:part('原声贝斯','0:32',4,.89,102,64,.055,tone(1,106,-2)),
    kit:part('刷鼓','128:40',9,.91,107,64,.11,{color:'#f28780'}),
    nylon:part('尼龙吉他','0:24',5,.68,88,92,.16,tone(3,78,-4)),
    vibes:part('颤音琴','0:11',6,.79,92,37,.29,{color:'#f0d16e',echoSend:.074})
  };
  tune(writer,band);
  replies(writer,band);
  guitarSolo(writer,band);
  for(let b=1;b<=80;b++){
    plucks(writer,b,band.bass,band.kit);
    brushes(writer,b,band.kit);
    backing(writer,b,band);
  }
  const {lead,reed,sax,piano,vibes,bass}=band;
  for(const [t,moves] of [
    [lead,[[8,101,94],[32,94,108],[40,108,96],[48,96,111],[57,111,114],[64,114,97]]],
    [reed,[[8,107,110],[16,110,106],[32,106,102],[40,102,109],[48,109,101],[64,101,111],[72,111,104]]],
    [sax,[[8,111,101],[16,101,111],[32,111,99],[64,99,112],[78,112,115]]],
    [vibes,[[8,92,89],[56,89,112],[64,112,92]]],
    [piano,[[8,91,87],[32,87,93],[48,93,86],[64,86,92],[79,92,96]]]
  ])for(const [b,lo,hi] of moves)envelope(t,7,b,[[0,lo],[15.5,hi]]);
  for(const t of [vibes,piano,bass,lead])envelope(t,11,80,[[0,119],[8,100],[11,84],[12,124],[14,86],[15.8,41]]);
  return writer.finish();
}

module.exports={title,create};
