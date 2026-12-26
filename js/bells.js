'use strict';

// 夜雪来信 / Letters in Snow. J. Pierpont, The One Horse Open Sleigh,
// Boston, Oliver Ditson, plate 18200, 1857, p. 4 (LOC / IMSLP #166827).
// https://www.loc.gov/item/2023812429/
// The continuation, harmony, interludes and written solos are original.
const score=require('../tools/phrasing.cjs');
const title='夜雪来信';
const form=[
  [1,'雪夜前奏'],[5,'弱音小号主题'],[13,'次中音变奏'],[21,'小号即兴'],
  [29,'次中音独奏'],[37,'颤音琴独奏'],[45,'钢琴独奏'],[53,'低音提琴与刷鼓'],
  [61,'双管接力'],[69,'合奏再现'],[77,'雪后尾声']
];
const tempos=[
  [1,74,8],[2,83],[3,89],[4,95],[4,92,12],[5,98],[7,99],[9,101],[12,98],
  [13,101],[16,103],[19,102],[20,99,8],[21,104],[24,106],[27,108],[28,105,12],
  [29,108],[33,110],[36,106,8],[37,109],[39,111],[43,113],[44,109,8],
  [45,108],[47,110],[49,112],[51,109],[52,103,8],[53,100],[55,102],[57,105],
  [59,107],[60,104,8],[61,109],[63,111],[65,113],[67,110],[68,106,8],
  [69,103],[71,102],[73,100],[75,98],[76,92,8],[77,90],[78,86],[78,81,8],
  [79,78],[79,72,8],[79,64,12],[80,58],[80,50,8]
];

// All rows use eight positions per bar. Lengths are written in that same
// pulse. Swung eighths sit a little closer to straight as the band picks
// up, while triplets keep an even pulse. Small delays are in 480 PPQ ticks.
const swing=b=>b<5?54:b<13?68:b<21?63:b<29?57:b<37?54:b<45?48:
  b<53?50:b<61?65:b<69?54:b<77?63:58;
const step=(b,e)=>2*e+(e%2===1?swing(b)/120:0);
const touch=[2,7,3,6,1,5,0,4,8];
const timing=(b,i)=>touch[(b*5+i*7)%touch.length];

function voices({note,envelope},{mute,tenor,vibes,piano,bass}){
  function phrase(t,bar,rows){
    const wind=t===mute || t===tenor;
    const pocket=t===mute?14:t===tenor?9:t===piano?6:t===vibes?2:4;
    for(const [i,[pos,pitch,len,v,art,gap,offset=0]] of rows.entries()){
      const x=step(bar,pos),gate=gap??(len<=1?.21:len<=2?.35:.63);
      const d=step(bar,pos+len)-x-gate;
      const keys=Array.isArray(pitch)?pitch:[pitch];
      const lag=pocket+timing(bar,i)+offset;
      keys.forEach((key,j)=>{
        const spread=j*(t===piano?6:3);
        note(t,bar,x,key,d-spread/120,v-5*(keys.length-1-j),art,lag+spread);
      });
      // Shape the air column inside a held note. On a fall the bell turns
      // away a little earlier. Restore the next attack in the breath gap.
      if(wind && len>=3){
        const start=x+lag/120,peak=t===mute?124:121;
        const arc=art==='fall'?[[0,112],[.15,peak],[.52,117],[.76,95],[1,60]]:
          [[0,107],[.22,peak-4],[.57,peak],[.74,116],[.94,94],[1,76]];
        envelope(t,11,bar,[...arc.map(([u,w])=>[start+d*u,w]),[start+d+.09,119]]);
      }
    }
  }
  const m=(b,rows)=>phrase(mute,b,rows),s=(b,rows)=>phrase(tenor,b,rows);
  const v=(b,rows)=>phrase(vibes,b,rows),p=(b,rows)=>phrase(piano,b,rows);
  const low=(b,rows)=>phrase(bass,b,rows);

  // The chime breaks into separate hands. Neither horn takes a full
  // breath until the bass and piano have suggested the minor cadence.
  v(1,[[0,74,2,74],[2,74,2,64],[4,[69,74],4,71]]);
  v(2,[[1,79,2,66],[4,77,1,61],[5,[70,74],3,68]]);
  s(3,[[1,55,2,76,'lip'],[3,58,1,74],[4,57,3,81,'fall']]);
  v(3,[[6,75,1,61],[7,72,1,57]]);
  m(4,[[1,65,2,83,'lip'],[3,67,1,81],[4,69,3,85,'sing']]);

  // Six attacks on D. A fifth over G becomes a major seventh over Eb.
  // At the return the second group moves down an octave to the tenor.
  function knocks(t,b,d,tail){
    const v=t===mute?94:86;
    (t===mute?m:s)(b,[[0,d,2,v,'lip',.95],[2,d,2,v-8,null,1.02],
      [4,d,tail,v+3,'sing',.81]]);
  }
  knocks(mute,5,74,4);
  knocks(mute,6,74,3);
  s(6,[[5,55,1,74],[6,58,1,79],[7,62,1,81]]);
  m(7,[[1,72,1,86],[2,69,2,93,'curl'],[5,65,1,81],[6,67,2,90,'lip']]);
  m(8,[[0,68,3,93,'sing'],[3,65,1,79],[4,62,2,85],[7,65,1,83]]);
  m(9,[[0,67,5,96,'scoop']]);
  s(9,[[4,58,1,77],[5,62,1,83],[6,65,2,84,'lip']]);
  m(10,[[1,66,2,89],[3,70,1,83],[4,72,3,95,'fall']]);
  m(11,[[0,69,2,88],[3,65,1,80],[4,68,1,90],[5,65,1,82],[6,63,2,88,'curl']]);
  m(12,[[0,62,4,89,'sing']]);
  s(12,[[4,55,1,77],[5,57,1,78],[6,60,2,82,'lip']]);

  // The tenor delays the second attack and lengthens the last one.
  s(13,[[0,62,2,88,'scoop'],[3,62,1,80],[4,62,4,90,'sing']]);
  s(14,[[1,62,1,79],[2,65,1,83],[3,68,2,91,'lip'],[5,65,1,77],[6,62,2,80]]);
  s(15,[[0,63,3,88,'sing'],[3,60,1,75],[4,55,2,83],[7,58,1,79]]);
  s(16,[[0,60,3,86,'lip'],[4,57,3,81,'fall']]);
  m(16,[[5,69,1,72],[6,72,2,79]]);
  m(17,[[0,74,3,86,'sing']]);
  s(17,[[2,58,1,82],[3,62,1,76],[4,65,2,92,'curl'],[7,67,1,81]]);
  s(18,[[0,63,1,83],[1,60,1,76],[2,57,2,80],[4,54,1,82],[5,57,1,79],[6,60,2,85]]);
  s(19,[[0,58,5,90,'lip']]);
  m(19,[[5,67,1,75],[6,70,2,81]]);
  s(20,[[1,60,1,82],[2,63,2,87],[4,62,3,88,'fall']]);

  // Trumpet chorus. Long entries sit behind the ride. The triplet in
  // 24 reaches Ab before the piano answers with its own two-note jab.
  m(21,[[1,62,1,87,'scoop'],[2,65,1,90],[3,67,2,99,'curl'],[6,70,1,91],[7,69,1,84]]);
  m(22,[[0,67,3,94,'lip'],[4,62,1,89],[5,65,1,81],[6,69,2,93]]);
  m(23,[[0,70,2,96,'sing'],[3,72,1,87],[4,74,4,102,'scoop']]);
  m(24,[[0,72,2/3,92],[2/3,70,2/3,86],[4/3,68,2/3,84],[2,65,1,90],[3,63,1,81],
    [4,62,2,88,'fall']]);
  m(25,[[2,58,1,81],[3,62,1,84],[4,67,2,96,'lip'],[6,70,1,94],[7,74,1,97]]);
  m(26,[[0,75,3,99,'curl'],[3,73,1,84],[4,72,2,91],[6,70,1,82],[7,68,1,78]]);
  m(27,[[0,69,2,97,'scoop'],[2,65,1,84],[3,62,1,78],[5,63,1,87],[6,65,1,89],[7,68,1,92]]);
  m(28,[[0,67,3,97,'sing'],[3,63,1,84],[4,62,2,90,'fall']]);
  s(28,[[6,57,1,75],[7,60,1,81]]);

  // Tenor takes the trumpet's last descent, then opens the register.
  // The mute keeps out until the space left at the top of bar 35.
  s(29,[[0,62,3,90,'scoop'],[3,60,1,83],[4,58,1,86],[5,55,1,79],[6,53,2,85]]);
  s(30,[[1,53,1,75],[2,56,1,85],[3,59,1,79],[4,62,1,89],[5,65,1,84],[6,68,2,91,'curl']]);
  s(31,[[0,67,2,95,'sing'],[2,63,1,82],[3,60,1,80],[5,58,1,79],[6,60,2,88,'lip']]);
  s(32,[[0,55,3,83,'fall'],[5,57,1,80],[6,60,1,85],[7,62,1,87]]);
  s(33,[[0,65,1,91],[1,67,1,86],[2,70,2,97,'lip'],[4,74,3,93,'sing']]);
  s(34,[[0,72,2/3,90],[2/3,70,2/3,84],[4/3,69,2/3,82],[2,67,1,87],[3,63,1,81],
    [4,62,2,89,'curl'],[6,60,1,79],[7,57,1,75]]);
  s(35,[[0,58,4,92,'scoop']]);
  m(35,[[4,70,1,81],[5,67,1,74],[6,64,2,78]]);
  s(36,[[1,60,1,79],[2,57,1,76],[3,51,1,73],[4,54,3,84,'fall']]);

  // Let the conversation come back in two-bar turns, then in half-bars.
  m(61,[[0,74,3,97,'scoop'],[3,72,1,84],[4,70,2,92],[7,67,1,81]]);
  m(62,[[0,68,1,92],[1,65,1,82],[2,62,2,89,'curl'],[5,59,1,80],[6,62,2,86]]);
  s(63,[[0,63,3,93,'lip'],[3,62,1,80],[4,60,2,87],[7,55,1,77]]);
  s(64,[[0,58,1,86],[1,60,1,82],[2,63,2,90,'curl'],[4,62,1,88],[5,60,1,82],[6,57,2,84]]);
  m(65,[[0,67,1,89],[1,70,1,84],[2,74,2,96,'lip']]);
  s(65,[[4,65,1,89],[5,62,1,82],[6,58,2,87,'lip']]);
  m(66,[[0,75,1,96],[1,72,1,85],[2,69,2,90]]);
  s(66,[[4,60,1,86],[5,57,1,80],[6,54,2,85,'curl']]);
  m(67,[[0,67,2,96,'scoop'],[3,67,1,87],[4,70,3,98,'sing']]);
  s(67,[[0,58,2,86,'lip'],[3,58,1,76],[4,62,3,88,'sing']]);
  m(68,[[0,72,1,92],[1,69,1,82],[2,67,2,90],[4,66,3,91,'fall']]);
  s(68,[[0,63,1,83],[1,60,1,74],[2,57,2,81],[4,54,3,82,'fall']]);

  // The 1857 soprano rises a minor third on the second group. Bring
  // the first four measures back a whole tone higher, moving between
  // trumpet, mallets and tenor. Double their length over a new bass.
  knocks(mute,69,74,4);
  knocks(tenor,70,62,3);
  v(70,[[0,77,2,77,null,.84],[2,77,2,66,null,1.05],[4,77,4,82]]);
  s(71,[[0,62,2,86,'lip',.79],[2,62,2,78,null,.91],[4,67,3,93,'sing',.28],[7,67,1,74]]);
  s(72,[[0,66,7,88,'sing',.66]]);
  m(72,[[5,72,1,75],[6,69,1,78],[7,66,1,72]]);
  m(73,[[0,67,5,95,'scoop']]);
  s(73,[[0,58,3,79,'sing'],[4,55,1,79],[5,58,1,74],[6,62,2,82]]);
  m(74,[[1,66,2,86],[3,70,1,82],[4,72,3,92,'sing']]);
  s(74,[[1,54,2,74],[3,58,1,69],[4,60,3,76,'sing']]);
  m(75,[[0,69,2,91,'lip'],[3,65,1,80],[4,68,1,87],[5,65,1,77],[6,63,2,84]]);
  s(75,[[4,59,1,76],[5,56,1,71],[6,53,2,79]]);
  m(76,[[0,62,6,86,'fall']]);
  s(76,[[0,55,3,79,'lip'],[4,57,2,76]]);

  // Tag. Tenor and trumpet each drop a hint of the three knocks.
  s(77,[[0,62,2,79,'lip'],[2,62,2,71],[4,62,3,82,'sing']]);
  m(78,[[0,72,2,82],[2,69,1,74],[3,67,1,71],[4,66,3,82,'fall']]);
  m(79,[[0,67,5,85,'sing']]);
  s(79,[[0,58,5,76,'lip']]);
  s(80,[[0,55,5,72,'sing',1.27]]);

  mallets(v);
  pianoChorus(p);
  bassChorus(low);
}

// Damp the lower mallet before the moving line reaches it. Solo bars
// 37–44 start with a single pitch and finish in two independent hands.
function mallets(v){
  v(5,[[5,[69,77],3,61]]);
  v(8,[[5,79,1,63],[6,77,1,59]]);
  v(12,[[1,[67,75],2,65],[3,70,1,58]]);
  v(14,[[0,[68,77],3,62]]);
  v(16,[[1,[67,75],2,63]]);
  v(19,[[0,[69,74],4,65]]);
  v(22,[[4,[67,74],3,59]]);
  v(24,[[6,72,1,68],[7,70,1,62]]);
  v(28,[[1,[70,75],2,61]]);
  v(30,[[0,[68,74],2,60]]);
  v(32,[[3,70,1,65],[4,69,1,64]]);
  v(36,[[6,69,1,66],[7,72,1,71]]);
  v(37,[[0,74,2,86],[3,74,1,72],[4,[70,74],2,85],[6,77,1,78],[7,79,1,80]]);
  v(38,[[0,81,3,87],[3,79,1,73],[4,76,1,80],[5,74,1,71],[6,[64,70],2,79]]);
  v(39,[[1,68,1,74],[2,72,1,79],[3,75,1,72],[4,79,2,84],[7,77,1,73]]);
  v(40,[[0,[68,74],2,81],[2,72,1,76],[3,70,1,70],[4,[62,67],2,77]]);
  v(41,[[0,67,2/3,73],[2/3,70,2/3,76],[4/3,74,2/3,80],[2,77,2,84],[5,79,1,76],[6,82,2,86]]);
  v(42,[[0,[72,78],2,83],[3,[70,75],1,72],[4,[66,74],2,81],[6,72,1,76],[7,70,1,69]]);
  v(43,[[0,[65,69],2,79],[3,72,1,74],[4,75,1,83],[5,77,1,77],[6,[71,80],2,86]]);
  v(44,[[0,[70,79],2,85],[2,75,1,77],[3,72,1,73],[4,[63,69],2,80]]);
  v(48,[[5,79,1,62],[6,77,1,60],[7,75,1,57]]);
  v(52,[[4,[66,75],3,59]]);
  v(54,[[0,[70,77],3,57]]);
  v(56,[[6,74,1,64],[7,70,1,59]]);
  v(57,[[0,[67,74],1,68]]);
  v(59,[[0,[65,72],1,65]]);
  v(62,[[4,[68,77],2,63]]);
  v(64,[[1,[70,75],2,60]]);
  v(68,[[4,[69,75],2,65]]);
  v(69,[[5,[69,77],3,62]]);
  v(76,[[5,67,1,64],[6,69,1,61],[7,72,1,65]]);
  v(77,[[5,[70,77],2,61]]);
  v(78,[[1,75,2,58]]);
  v(79,[[5,74,1,61],[6,74,2,55]]);
  v(80,[[1,[69,74],6,66,null,1.1]]);
}

// Left-hand notes for this chorus are written separately from the
// chord chart. Stagger the shells around the right hand's pickups.
function pianoChorus(p){
  p(44,[[6,65,1,75],[7,69,1,80]]);
  p(45,[[0,[50,57],3,70],[0,[70,74],2,91],[3,72,1,79],[4,69,1,86],
    [5,65,1,79],[6,[62,70],2,89]]);
  p(46,[[0,[53,59],2,69],[1,68,1,78],[2,71,1,85],[3,74,1,82],[4,77,1,93],
    [5,80,1,83],[6,[53,59],1,67],[6,83,2,89]]);
  p(47,[[0,[51,58],3,73],[0,[75,82],2,92],[2,79,1,85],[3,75,1,83],
    [5,74,1,78],[6,[58,63],1,69],[6,72,2,88]]);
  p(48,[[0,[51,58],2,71],[1,67,1,85],[2,70,2,92],[4,[51,57,62,69],2,82]]);
  p(49,[[0,[55,62],3,70],[0,67,2/3,82],[2/3,70,2/3,84],[4/3,74,2/3,89],
    [2,77,2,95],[4,[55,62],1,67],[5,75,1,82],[6,[67,74],2,89]]);
  p(50,[[0,[55,60],2,72],[1,75,1,78],[2,72,1,88],[3,69,1,80],
    [4,[54,60],2,73],[4,70,1,92],[5,69,1,82],[6,66,1,86],[7,63,1,76]]);
  p(51,[[0,[53,58],3,73],[0,62,2,87],[3,65,1,82],[4,[52,58],2,69],
    [4,67,2,91],[6,70,1,83],[7,74,1,87]]);
  p(52,[[0,[55,60,63],2,72],[0,75,2,93],[2,72,1,84],[3,69,1,77],
    [4,[54,60,66],2,82]]);
}

function bassChorus(low){
  low(53,[[0,43,3,99,'scoop'],[3,46,1,82],[4,50,1,93],[5,53,1,85],[6,50,2,96,'lip']]);
  low(54,[[0,46,1,91],[1,43,1,78],[2,39,2,94],[5,38,1,83],[6,39,1,92],[7,41,1,78]]);
  low(55,[[0,38,2,96],[2,41,1,88],[3,45,1,85],[4,46,2,98,'curl'],[7,50,1,86]]);
  low(56,[[0,48,2/3,94],[2/3,46,2/3,84],[4/3,44,2/3,82],
    [2,41,1,87],[3,39,1,80],[4,34,2,96,'lip']]);
  low(57,[[0,39,1,91]]);
  low(59,[[0,38,1,88]]);
  low(60,[[6,41,1,87],[7,35,1,76]]);
}

// Most voicings keep the third or seventh in the lower hand and put
// extensions in the upper hand. The slash changes harmony on beat 3.
const grips={
  Gm:[53,58,62,69],G6:[52,58,62,69],Eb:[55,58,62,65],Ebm:[54,58,60,65],
  BbD:[53,57,60,62],Bb:[50,57,60,65],B6:[50,55,60,65],Bo:[53,56,59,62],
  Fm:[51,56,60,67],B13:[50,56,60,67],Ab:[54,60,63,70],Dm:[53,60,64,69],
  Galt:[53,59,63,68],Cm:[51,58,62,67],Fs:[51,58,60,67],F13:[51,57,62,67],
  Ah:[55,57,60,63],Dalt:[54,60,63,70],Db9:[54,57,60,63],Eh:[52,58,62,67],
  C13:[52,58,62,69],last:[43,52,58,62,67]
};
const a='Gm Eb BbD Fm/B13 Eb Ebm/Ab Dm/Galt Cm/F13';
const b='B6 Bo Cm Fs/F13 Eb Ah/Dalt Gm/Eh Ah/Db9';
const chart=[
  'Gm Eb Ah/Dalt Gm/Db9',a,b,a,b,
  'Gm C13 Fm B13 Eb Ab Dm/Galt Cm/F13',
  'Bb Bo Cm Fs/F13 Eb Ah/Dalt Gm/Eh Ah/Db9',
  a,b,'Gm Eb BbD Dalt Eb Ebm/Ab Dm/Galt Cm/F13','Bb Ah/Dalt Gm/C13 last'
].join(' ').split(' ').map(s=>s.split('/'));

// In the exposed responses the melody supplies a chord tone. Drop the
// nearby piano extension or turn it into a fourth in the other hand.
const replies={
  8:{Fm:[51,56,60,65]},12:{Cm:[51,55,58,65]},15:{Cm:[51,55,58,65]},
  16:{F13:[51,55,60,62]},20:{Db9:[51,54,57,60]},21:{Gm:[53,57,62,65]},
  28:{Cm:[51,55,58,65]},31:{Cm:[51,55,58,65]},34:{Dalt:[51,54,60,70]},
  35:{Gm:[53,55,62,67]},36:{Db9:[51,57,60,66]},43:{Dm:[53,57,60,67]},
  44:{Cm:[51,55,58,65],F13:[51,57,60,67]},59:{Dm:[53,57,60,67]},63:{Cm:[51,55,58,65]},
  70:{Eb:[55,58,65,69]},72:{Dalt:[54,60,63,69]},74:{Ebm:[54,58,60,63]},
  76:{Cm:[51,55,58,65]}
};

// Each letter is one comping gesture. A dash is a written rest,
// including bass and drum breaks. Hold off on the right hand during
// mallet runs, then allow a wider spread in the quieter outer sections.
const strokes={
  a:[[0,2.9,73],[5,1.7,69]], b:[[1,1.5,67],[4,2.9,73]],
  c:[[0,3.4,71],[4,1.2,68],[7,.78,64]], d:[[0,1.2,74],[3,1.4,66],[6,1.6,72]],
  e:[[0,4.8,70]], f:[[1,2.6,72],[5,1.26,65]], g:[[0,2,72],[4,3.5,70]],
  h:[[0,2.8,72],[4,1.4,72]], i:[[0,1.32,72],[3,.8,67],[4,2.1,75]],
  j:[[2,1.27,68],[5,2.5,72]], k:[[1,1.6,68],[4,1.6,72],[7,.81,65]],
  l:[[0,1.64,67]], m:[[3,1.5,69]], n:[[0,2,70],[4,1.5,67],[6,1.6,77]],
  o:[[0,3.42,66]], r:[[0,1,76]], s:[[6,1.58,73]], t:[[0,6.7,67]]
};
const patterns=[
  'togh','afecbgih','ebdgaikh','jfadbcnh','dkahfiag',
  'lmojdahh','--------','-o--r-rs','adfceghh','ebaciagh','tggt'
].join('');
function accompaniment({note,cc},piano){
  function pedal(b,from,to){
    cc(piano,64,b,from,89);
    cc(piano,64,b,to,0);
  }
  for(const [i,pattern] of [...patterns].entries()){
    const b=i+1;
    if(pattern==='-')continue;
    const thin=b>=37 && b<=44 || b>=53 && b<=60;
    const quieter=b<=4 || b>76;
    for(const [e,len,velocity] of strokes[pattern]){
      const [left,right]=chart[i];
      const symbol=e>=4 && right?right:left;
      const shape=replies[b]?.[symbol]??grips[symbol];
      const keys=thin?shape.slice(0,3):shape;
      const start=step(b,e),span=step(b,e+len)-start;
      const spread=quieter?15:len>2.6?7:4;
      const soft=quieter?5:thin?7:b>=21 && b<=36?3:0;
      const lag=timing(b,e)+4;
      const sustained=len>=2.6;
      keys.forEach((key,j)=>{
        const delay=lag+spread*j;
        const finger=sustained?(j===keys.length-1?.77:j===0?.68:.48):.94;
        const accent=j===keys.length-1?3:j===0?-1:-5;
        note(piano,b,start,key,(span-delay/120)*finger,velocity-soft+accent,null,delay);
      });
      if(sustained)pedal(b,start+1.03,start+span-.08);
    }
  }
  for(const [b,from,to] of [[45,.7,4.6],[46,8.4,11.9],[47,.6,4.54],
    [48,.84,6.45],[49,.83,6.96],[50,8.4,11.65],[51,.72,6.32],[52,.74,4.25]]){
    pedal(b,from,to);
  }
}

// Actual pitches for each bassist's bar. The two-feel gradually fills
// in behind the tenor. Leave the last quarter to the drums at cadences.
const walk=[
  '','x 39','t 33 38','p 31 38 42',
  't 31 38','p 39 46 39','q 38 41 45 42','w 41 36 34 38',
  't 39 46','p 39 32 37','w 38 33 31 35','z 36 41 33',
  'q 34 38 41 34','w 35 38 41 37','u 36 39 43 41 40','w 41 36 33 38',
  'p 39 46 44','w 45 39 38 42','w 43 38 40 34','z 33 38 32',
  'w 31 34 38 40','q 39 43 46 39','w 38 41 45 42','u 41 36 34 33 38',
  'w 39 43 46 40','w 39 34 32 37','q 38 33 31 35','w 36 39 41 33',
  'w 34 38 41 36','u 35 38 41 38 37','w 36 39 43 42','q 41 36 33 38',
  'w 39 43 46 44','w 45 39 38 32','q 31 38 40 34','w 33 39 38 42',
  'w 43 38 34 35','q 36 40 43 42','w 41 36 32 33','u 34 38 41 40 38',
  'w 39 46 43 33','w 32 36 39 37','q 38 33 31 35','z 36 41 33',
  'w 34 38 41 36','q 35 41 38 37','w 36 39 43 42','u 41 36 33 36 38',
  'w 39 46 43 34','w 33 39 38 42','q 43 38 40 34','y 33 39 38',
  '','','','','','','','',
  'w 34 38 41 36','q 35 38 41 37','w 36 39 43 42','u 41 36 33 36 38',
  'q 39 43 46 44','w 45 39 38 42','w 43 38 40 34','y 33 39 38',
  'p 31 38 40','t 39 46','w 38 41 45 44','w 38 45 36 38',
  'p 39 46 40','w 39 34 32 37','q 38 33 31 35','t 36 41',
  't 34 41','p 33 38 32','t 31 36','x 31'
];
const feels={
  x:[[0,88,.78]], t:[[0,91,.78],[4,83,.79]], p:[[0,93,.78],[4,85,.74],[7,71,.72]],
  q:[[0,91,.82],[3,74,.71],[4,87,.83],[6,80,.75]],
  w:[[0,92,.85],[2,78,.81],[4,86,.86],[6,81,.79]],
  u:[[0,91,.8],[2,78,.77],[4,86,.83],[6,79,.73],[7,69,.75]],
  z:[[0,89,.88],[4,86,.74],[6,78,.82]], y:[[0,92,.77],[2,78,.78],[4,86,.57]]
};
function plucks({note},bass){
  walk.forEach((line,i)=>{
    if(!line)return;
    const [kind,...keys]=line.split(' '),rhythm=feels[kind],b=i+1;
    const lift=b<=4?-5:b>=77?-7:b>=29 && b<=36 || b>=61 && b<=68?3:0;
    rhythm.forEach(([e,v,gate],j)=>{
      const x=step(b,e),span=step(b,rhythm[j+1]?.[0]??8)-x;
      const slide=j===0 && [4,13,22,33,42,47,61,69,80].includes(b);
      const touch=timing(b,j);
      note(bass,b,x,+keys[j],span*gate,v+lift+3-touch,slide?'lip':null,2+touch);
    });
  });
}

// Two hands, pedal hi-hat, feathered kick. Ride replaces the right-hand
// brushes for the walking passages. Fills take over the hands from the
// first written attack, so the old ride figure never plays through a fill.
const fills={
  4:[[5,38,59],[6,38,73],[7,39,54]],
  8:[[6,38,76],[7,37,58]],
  12:[[5,38,53],[6,39,65],[7,38,58]],
  16:[[6,38,79],[7,38,55]],
  20:[[4,38,77],[5,38,57],[6,45,58],[7,43,61]],
  24:[[6,38,79],[7,37,66]],
  28:[[4,38,75],[5,39,58],[6,38,81],[7,45,54]],
  32:[[6,38,67],[7,39,59]],
  36:[[4,38,80],[5,38,55],[6,47,53],[7,45,58]],
  40:[[6,38,79],[7,38,58]],
  44:[[4,38,76],[5,39,53],[6,37,65]],
  48:[[6,38,68],[7,38,54]],
  52:[[4,38,81],[5,38,52],[6,45,56],[7,43,54]],
  56:[[6,38,74],[7,39,59]],
  57:[[0,38,89],[2,38,73],[3,38,50],[4,39,77],[5,38,53],[6,38,85],[7,37,68]],
  58:[[1,38,56],[2,38,74],[2+2/3,39,51],[2+4/3,38,55],[4,47,65],
    [5,45,50],[6,43,62],[7,38,56]],
  59:[[0,38,91],[2,38,74],[4,38,87],[5,39,58],[6,37,78],[7,38,60]],
  60:[[0,38,78],[2/3,39,49],[4/3,38,66],[2,48,65],[3,45,55],[4,43,69],[6,38,82],[7,39,56]],
  64:[[6,38,78],[7,38,55]],
  68:[[4,38,82],[5,39,56],[6,45,57],[7,43,56]],
  72:[[6,38,73],[7,37,56]],
  76:[[4,38,70],[5,38,49],[6,37,58]]
};
function brushes({note},kit){
  const triplet={14:0,18:4,24:0,27:4,32:0,35:4,38:0,41:4,46:0,49:4,51:0,63:4,67:0};
  for(let b=2;b<=79;b++){
    const energy=b<=4?-8:b>=77?-11:b>=53 && b<=56?-13:b>=29 && b<=36?3:0;
    const feature=b>=57 && b<=60,light=b>=53 && b<=56;
    function hit(e,key,v,d=.71,lag=0){
      // TimGM's foot hat has two identical layers. Tuck the backbeat
      // under the lead, especially where the brush lands beside the hat.
      const backbeat=e===2 || e===6;
      const trim=feature?0:key===44?11:key===38&&v>=70?13:key===51&&backbeat?8:
        key===36?4:key>=43&&key<=48?5:0;
      const accent=feature?0:4-timing(b+key,Math.round(3*e));
      note(kit,b,step(b,e),key,d,v+energy-trim+accent,null,lag+timing(b,Math.floor(e)));
    }
    if(b===2){hit(6,38,64);hit(7,38,51);continue;}
    if(b===79){hit(0,51,73,6);hit(4,38,65);continue;}
    const ride=b>=13 && b<=52 || b>=61 && b<=68;
    const first=fills[b]?.[0][0]??8;
    const crash=[13,21,29,37,45,61,69].includes(b);
    if(crash)hit(0,49,b===69?51:56,4.7);
    if(!light && b<=76 && (!feature || b!==58))hit(0,36,feature?76:68);
    if(!feature && !light && b>=5 && b<=76 && b%4!==2)hit(4,36,59);
    for(const e of [2,6]){
      if(feature && b===60 && e===6)continue;
      hit(e,44,feature?68:e===2?59:64,.62,5);
    }
    if(ride){
      const phrase=b%4===1?[0,2,3,4,6]:b%4===3?[0,2,4,6,7]:[0,2,3,4,6,7];
      for(const e of phrase){
        if(e>=first || e===0 && crash)continue;
        hit(e,51,[75,0,83,62,72,0,85,65][e]+b%4,triplet[b]===e?1.12:1.28);
        if(triplet[b]===e){
          hit(e+2/3,51,45,.76,2);
          hit(e+4/3,51,57,.82,4);
        }
      }
      const left=[[1,38,49],[3,38,71],[5,39,54],[7,38,65]][b%4];
      if(left[0]<first)hit(...left,.63,10);
      if(first>6 && b%4!==3)hit(6,38,73,.67,13);
    }else if(!feature){
      const figure=light?[2,6]:b%2?[0,2,3,5,6]:[0,1,2,4,6,7];
      for(const e of figure){
        if(e>=first || e===0 && crash)continue;
        hit(e,e%2?39:38,[64,42,79,46,62,45,82,49][e],.63,e%2?5:11);
      }
      if(!light && b>=5 && b<77 && first>5){
        hit(b%2?4:3,51,68,1.23);
        if(b%4===1)hit(3,51,54,.91);
        if(first===8 && b%4!==3)hit(7,51,58,1.1);
      }
    }
    for(const [e,k,v] of fills[b]||[])hit(e,k,v,.61,6);
  }
}

function create(Project){
  const writer=score(Project,{title,bars:80,form,bpm:79,tempos,key:'Gm'});
  const {part,envelope}=writer;
  const tone=(attack,release,brightness)=>({tone:{attack,release,brightness,resonance:0}});
  const band={
    mute:part('弱音小号','0:59',0,1.06,114,72,.28,{color:'#f8c879',...tone(7,126,-4)}),
    tenor:part('次中音萨克斯','0:66',1,.95,105,53,.26,tone(8,133,-5)),
    vibes:part('颤音琴','0:11',2,.75,93,84,.27,{color:'#77dbd7',...tone(0,310,-2)}),
    piano:part('三角钢琴','0:0',3,.89,99,43,.19,tone(1,179,-2)),
    bass:part('原声贝斯','0:32',4,.84,80,64,.055,{color:'#66d49c',...tone(0,107,-3)}),
    kit:part('刷鼓','128:40',9,.97,109,65,.13,{color:'#f28780'})
  };
  const {mute,tenor,vibes,piano,bass,kit}=band;
  voices(writer,band);
  accompaniment(writer,piano);
  plucks(writer,bass);
  brushes(writer,kit);
  // Write the chair changes into the MIDI. A solo can be moved to a
  // new project with its own volume entry and exit intact.
  for(const [track,changes] of [
    [mute,[[5,122],[13,103],[21,125],[29,101],[61,123],[77,110]]],
    [tenor,[[13,110],[21,101],[29,111],[61,109],[69,104]]],
    [vibes,[[5,88],[37,91],[45,88],[77,94]]],
    [piano,[[5,98],[21,95],[37,93],[45,107],[53,90],[61,98],[77,101]]],
    [bass,[[37,77],[53,104],[57,79],[77,75]]],
    [kit,[[37,105],[53,99],[57,116],[61,109],[77,99]]]
  ]){
    for(const [bar,level] of changes)writer.cc(track,7,bar,0,level);
  }
  for(const t of [mute,tenor])writer.cc(t,11,1,0,119);
  for(const t of [vibes,piano,bass])envelope(t,11,80,[[0,119],[6,110],[11,85],[15.9,22]]);
  // Hold the top mallet through the last bar, including the fade.
  vibes.notes.at(-1).endTime=320;
  return writer.finish();
}

module.exports={title,create};
