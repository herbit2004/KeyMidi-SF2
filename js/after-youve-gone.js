'use strict';
// Creamer & Layton, After You've Gone. Broadway Music Corporation, 1918.
// Johns Hopkins, Levy Collection 151.004, printed pages 2 and 3.
// Instrumental arrangement for vibraphone, jazz guitar and acoustic bass.
const title='你走之后',ppq=960,at=(m,x=0)=>(m-1)*4+x;
const sections=[
  [1,'中板开场'],[5,'两次前奏'],[9,'主歌 · 问答'],[17,'主歌 · 延音'],
  [25,'主题 · 颤音琴'],[33,'主题 · 爵士吉他'],[39,'半音上行'],
  [45,'吉他独奏'],[53,'吉他双音'],[61,'过渡句'],
  [65,'贝斯主奏'],[73,'颤音琴回应'],[77,'三重奏轮换'],
  [85,'主题回归'],[93,'第二次问答'],[101,'末句与收束']
];
// Tempo at beats one and three, length of the first eighth in ticks,
// then the dynamic center of the two mallets, guitar pick and pizzicato.
const plan=[
  [94,98,547,73,56,68],[100,101,554,69,72,71],[102,100,556,75,59,70],[94,85,542,77,61,71],
  [104,108,568,59,69,67],[109,107,569,63,66,66],[110,112,577,52,61,75],[112,108,574,56,64,72],
  [110,112,582,53,73,69],[113,111,579,55,74,70],[112,114,583,54,75,71],[112,109,579,51,72,69],
  [111,113,580,74,54,69],[114,112,581,72,55,70],[113,115,584,76,56,71],[114,111,580,73,54,70],
  [112,114,584,56,75,71],[115,114,583,55,77,72],[114,113,580,56,76,70],[110,109,579,55,72,69],
  [112,115,584,76,57,72],[115,113,582,74,56,71],[112,110,579,73,55,70],[107,103,573,70,53,67],
  // The first chorus. Keep the four short notes and the held reply clear.
  [112,114,587,77,53,70],[115,115,589,79,55,71],[116,115,586,75,53,70],[114,113,586,76,54,72],
  [115,116,589,79,55,73],[117,115,588,78,55,72],[116,118,590,80,55,73],[115,112,584,75,54,70],
  [114,116,587,55,78,72],[117,116,588,57,79,73],[116,115,585,54,76,71],[115,114,586,56,77,72],
  [116,117,589,59,80,74],[117,116,586,58,79,73],[118,119,584,80,57,74],[118,116,582,78,56,72],
  [115,113,585,76,54,72],[114,115,586,77,55,71],[113,111,582,73,54,70],[110,108,577,70,55,70],
  // Guitar chorus. Bring in walking quarters underneath a sustained line.
  [113,115,580,52,78,72],[116,116,581,53,79,73],[117,116,580,51,77,72],[116,115,579,52,76,73],
  [116,118,582,54,80,74],[119,118,583,55,79,74],[118,119,584,52,81,75],[117,115,581,52,75,72],
  [117,119,583,55,79,74],[119,120,584,56,81,75],[119,118,581,53,77,74],[118,117,580,54,78,73],
  [119,121,580,56,82,75],[121,120,579,55,81,74],[120,121,577,55,82,75],[119,117,579,54,78,73],
  [116,115,581,65,77,72],[115,114,581,67,76,71],[113,111,577,58,73,70],[110,105,570,50,66,69],
  // Let the bass speak in the octave just below the guitar.
  [109,111,580,50,50,82],[112,113,582,52,51,84],[113,112,579,51,50,83],[112,111,577,50,51,81],
  [113,115,582,53,51,85],[116,115,581,54,52,84],[115,116,583,52,50,85],[114,112,580,54,51,80],
  [114,116,584,76,53,71],[117,118,585,78,55,72],[116,115,582,75,53,71],[114,113,580,72,54,72],
  [115,117,581,53,51,84],[118,117,582,55,52,86],[117,118,579,54,79,74],[117,116,579,57,78,73],
  [115,114,581,76,55,73],[115,116,583,74,59,72],[114,112,580,68,68,70],[110,106,574,65,60,71],
  // Return the original refrain. Trade the pickups instead of doubling.
  [112,114,586,56,78,73],[115,116,588,58,80,73],[116,115,587,54,77,72],[115,113,584,56,76,72],
  [115,117,589,78,57,74],[117,116,588,79,56,73],[117,119,590,80,55,75],[116,114,586,75,55,72],
  [115,117,588,79,56,74],[118,118,589,81,57,75],[117,116,586,56,80,74],[116,115,585,56,79,73],
  [117,119,587,81,59,75],[119,118,585,80,59,74],[119,120,582,60,83,75],[118,115,580,57,80,74],
  [114,111,579,78,56,72],[111,109,575,77,55,71],[106,100,565,73,53,69],[91,77,540,70,54,67]
];
function conduct(p){
  if(plan.length!==104)throw Error('Bar plan');
  let previous=p.bpm=plan[0][0];
  for(const [i,[a,b]] of plan.entries()){
    const target=sections.some(([m])=>m===i+2)?b:(plan[i+1]?.[0]??b);
    const beats=i===103?[91,84,77,71]:[a,Math.round((a+b)/2),b,Math.round((b+target)/2)];
    for(const [x,bpm] of beats.entries()){
      if(previous!==bpm)p.tempos.push({beat:at(i+1,x),bpm});
      previous=bpm;
    }
  }
  p.sections=sections.map(([m,name],i)=>({name,start:at(m),end:at(sections[i+1]?.[0]??105)}));
  p.markers=p.sections.map(s=>({type:6,text:s.name,beat:s.start}));
  for(const t of p.tracks)t.clips=p.sections.map(s=>({...s}));
}
function pitch(word){
  const res=/^([A-G])([b#]?)(\d)$/.exec(word);
  if(!res)throw Error('Pitch '+word);
  const [,k,a,o]=res;
  return (Number(o)+1)*12+'C D EF G A B'.indexOf(k)+({'':0,b:-1,'#':1})[a];
}
function grid(m,q){
  const beat=at(m,q),i=Math.floor(beat),x=beat-i;
  const long=plan[Math.min(plan.length-1,Math.floor(i/4))][2];
  return i*ppq+Math.round(x<=.5?x*2*long:long+(x-.5)*2*(ppq-long));
}
function chart(){
  const events=[];
  // * damp, ~ join the line, / brush a guitar voicing low to high.
  function put(t,m,x,word,d,w=0,part='answer'){
    if(word==='-')return;
    const keys=word.replace(/[*/~]/g,'').split('+').map(pitch);
    const valid=keys.every((k,i)=>k>=[53,40,28][t]&&k<=[89,83,60][t]&&(!i||k>keys[i-1]));
    if(!valid||keys.length>[4,5,1][t]||!(x>=0&&x<4&&d>0&&Number.isFinite(w)))throw Error('m.'+m+' @ '+x+' '+word);
    events.push({t,m,x,d,keys,w,part,rolled:word.includes('/'),join:word.includes('~'),short:word.includes('*')});
  }
  // Melodic lines use pitch, duration and weight. An unsounded duration
  // is a rest. The separate chord parts also specify the onset beat.
  const line=(t,part)=>(m,s,x=0)=>{
    for(const token of s.split(' ')){
      const [k,d=1,w=0]=token.split(':');
      put(t,m,x,k,+d,+w,part);x+=+d;
    }
  };
  const answer=t=>(m,s)=>{
    for(const token of s.split(' ')){
      const [x,k,d=1,w=0]=token.split(':');
      put(t,m,+x,k,+d,+w);
    }
  };
  const V=line(0,'vibes'),G=line(1,'guitar'),B=line(2,'bass'),S=line(2,'bassSolo');
  const v=answer(0),g=answer(1);
  const verse=[line(0,'verse'),line(1,'verse')],head=[line(0,'head'),line(1,'head')];

  // Printed page 2. Four-bar introduction and two turns of the vamp.
  // Let the guitar have the reply, then pass the rising figure to the bass.
  V(1,'G4:.5:-5 A4:.5:-3 C5:.5 E5~:2.5:2');
  g(1,'0:E3+B3:.75 1:G3+C4:.74 2.5:G4:.5:4 3:F4:.5:2 3.5:D4:.5:-1');B(1,'C2:2 G2:2');
  G(2,'-:.5 F4:.5:-5 G4:.5:-3 B4:.5 D5 E5:1:1');
  v(2,'0:F4+B4:1.22 2:G4+B4:.83');B(2,'G2:2 D3 B2');
  V(3,'E5:.5 C5~:2.5:-2 E5:1:1');g(3,'0:E3+B3+D4:.87 1:G3+C4+E4:1.28 3:E3+B3:.72');
  B(3,'C3 G3:.5 D3:.5 E3 G2');
  V(4,'C5:2 C5+E5+G5*:1:2');g(4,'0:E3+A3+D4:1.45 2:G3+C4+E4/:.7:2');B(4,'C3 G2 C2*:1');
  G(5,'-:.5 G4:.5:-4 A4:.5 C5:.5:1 G4:.5:-3 A4:.5 C5:.5 E5:.5:2');
  B(5,'C3:2 G2:2');v(5,'0:E4+A4:1.37 2:E4+B4:.85');
  V(6,'G5:3.4');
  g(6,'1:A#3+C#4+G4/:.84 2:B3+D4+G4:1.50');B(6,'G2:2 D3 F2:1:-4');
  S(7,'-:.5 G2:.5:-4 A2:.5 C3:.5 G2:.5:-3 A2:.5 C3:.5 E3:.5:2');
  g(7,'0:E3+B3+D4:1.21 2:E3+A3+D4:.90');v(7,'2.5:C5+E5:1.2');
  G(8,'G4:1.5 D4:.5:-4 E4:.5 F4:.5 G4:.5 B4:.5:1');
  B(8,'G2:1.5 D3:.5 G2 B2:1:-3');v(8,'0:B4+D5:1.36 2:F4+B4:1.12');
  // Play the verse once. Keep its repeated question, chromatic descent,
  // tie across 19–20 and the small B-natural before the last C.
  const question='-:.5 G4:.5:-6 A4:.5:-3 C5:.5:2 G4:.5:-4 A4:.5:-1 C5:.5:2 A4:.5:-5';
  const reply='D5:.5 E5:1:3 D5:2.5:-1';
  verse[1](9,question);verse[1](10,reply);verse[1](11,question);
  verse[1](12,'D5:.5 E5:1:2 D5:1.5:-2');
  B(9,'C3:2 G2:1.5 F#2:.5:-5');v(9,'0:E4+B4:1.33 2:E4+A4:.85');
  B(10,'G2:2 D3 F2:1:-3');v(10,'0:F4+B4:1.56 2.5:G4:.5:3 3:B4:.5:5 3.5:A4:.5:2');
  B(11,'C3:2 A2 G#2:1:-4');v(11,'.5:E4+G4:1.05 2.5:E4+A4:1.12');
  B(12,'G2 B2 D3 F2:1:-2');v(12,'0:B3+F4:1.45 2:G4+C5:1.11');
  verse[0](13,'- E5:1:2 D#5 D5:1:-3');verse[0](14,'C5:.5 B4 A4:2.5:-3');
  verse[0](15,'- D5:1:2 C#5 C5:1:-3');verse[0](16,'B4:.5 C5 D5:2.5:2');
  B(13,'G#2 E2 F#2 G2');g(13,'1:E3+B3+G#4:.68 2:D#3+A3+F#4:.72 3:D3+G3+F4:.71');
  B(14,'A2 E2 F#2 G2:1:-4');g(14,'0:G3+C4+E4:1.23 1.5:F#3+C4+E4:.42 2.5:C4+E4+A4/:.82');
  B(15,'F#2 D2 E2 F2');g(15,'1:D3+A3+F#4:.69 2:C#3+G3+E4:.71 3:C3+F3+D4:.68');
  B(16,'G2 B2 D3 B2');g(16,'0:F3+B3+D4:.76 1:E3+A3+C4:.75 2:F3+B3+E4:1.33');
  verse[1](17,question);verse[1](18,reply);
  verse[1](19,'D5 E5:1:2 D5:.5:-3 C5 A4~:3.5:-3');
  B(17,'C3 G2 A2 F#2:1:-3');v(17,'0:E4+B4:.86 1.5:D4+A4:.42 2:E4+C5:.90');
  B(18,'G2:2 B2 G2');v(18,'0:F4+B4:1.47 2:F4+C5:.83 3:B4:.76:2');
  B(19,'G2 F2 E2 Eb2:1:-3');v(19,'0:B3+F4:.79 1:D4+Ab4:.78 2:C4+E4:1.25');
  B(20,'D2:2 A2 G#2:1:-4');v(20,'.5:D4+F4:1.21 2:D5:.5:6 2.5:C5:.5:3 3:A4:.5 3.5:F4:.5:-3');
  verse[0](21,'-:.5 A4:.5:-6 B4:.5:-1 C5:.5:2 A4:.5:-5 B4:.5 C5:.5:2 D5:.5:3');
  verse[0](22,'E5:.5:3 C5 G4:2.5:-2');
  verse[0](23,'E5:.5:2 A4 A4:1.5:-2 G4:1:-4');
  verse[0](24,'C5:1.875 B4:.125:-12 C5:2:-2');
  B(21,'D2 A2 D3 C3');g(21,'0:F#3+C4+E4:1.18 1.5:F#3+C4:.4 2.5:C4+F#4:.90');
  B(22,'G2 D3 B2 A2:1:-4');g(22,'0:F3+B3+D4:.83 1:G3+C4+E4:.82 2.5:B3+D4+F4:.85');
  B(23,'A2 E2 G2 D3');g(23,'0:G3+C#4+E4:.84 1:G3+C4+E4:.76 2:F3+B3+D4:1.41');
  B(24,'C3:2 Bb2 A2:.5:-2 G2:.5:-4');g(24,'0:E3+A3+D4/:1.54 2:E3+Bb3+D4:1.38');

  // Page 3 has a twenty-bar chorus in common time. The short fourth
  // note carries across beat three. Neither the two repeated E's in bar
  // five nor the last two A's in bar four are a single held attack.
  const up='A4:.5:-5 C5:.5 D5:.5:-2 E5:2.5:3';
  const fall='-:.5 D5:.5:-4 E5:.5:1 D5:.5:-3 E5:.5:3 D5:1.5:-1';
  const low='E4:.5:-4 G4:.5 A4:.5:-2 B4:2.5:2';
  const lowReply='-:.5 A4:.5:-4 B4:.5:1 A4:.5:-3 B4:.5:2 A4:1.5:-1';
  const chorus=[
    up,fall,low,lowReply,'A4:.5:-4 E5:1:2 E5:2.5','A4:.5:-4 D5:1:2 D5:2.5:-1',
    '-:.5 G4:.5:-6 A4:.5 G4:.5:-4 B4:.5:2 G4:.5:-5 A4:.5 G4:.5:-3',
    'C5:.5:2 E4 G4:2.5:-2',up,fall,low,lowReply,
    'F5:2:2 E5:2:-1','D5:.5 G#4:.5:-6 A4:.5:-1 E5:1.5:3 D5:1:-2',
    '-:.5 D#5:.5:-5 E5:.5:3 C5:.5:-4 D5:.5 C#5:.5:-4 D5:.5:1 B4:.5:-5',
    'C5:.5:2 D#4:.5:-6 E4:.5:-3 B4:1.5:1 A4:1:-3',
    'G4:.5:-4 A4:.5:-3 C5:.5 E5:2.5:2','-:.5 F4:.5:-5 G4:.5:-1 B4:.5 D5 E5:1:2',
    'E5:.5 C5:2.5:-1 E5:1:1','C5:2.5:-2'
  ];
  chorus.forEach((s,i)=>head[i>=8&&i<14?1:0](25+i,s));
  // First F to F minor. The third in the guitar and the step in the
  // bass do the work. No decorative mallet replies between the phrases.
  B(25,'F2:2 C3:1.5 A2:.5:-3');g(25,'0:A3+E4+G4/:1.13 1.5:A3+E4:.43 3:G3+C4+E4:.75');
  B(26,'Ab2:2 C3 F2:1:-2');g(26,'0:Ab3+D4+G4:.84 1.5:Ab3+D4:.41 2.5:Ab3+C4+F4:.96');
  B(27,'C3:2 G2:1.5 F#2:.5:-3');g(27,'.5:E3+B3:.85 2:G3+D4+E4:1.27');
  B(28,'E2 B2 A2 C#3');g(28,'0:G3+B3+D4:.9 2:G3+C#4+E4:1.39');
  B(29,'D3:2 A2 F#2');g(29,'0:F#3+C4+E4:.85 1.5:C4+F#4:.41 3:F#3+C4+E4:.72');
  B(30,'G2:1.5 D3:.5 B2 G2:1:-3');g(30,'0:F3+B3+E4:.7 2:F3+B3+D4:.70 3:Ab3+E4:.72');
  B(31,'C3:2 G2:2');g(31,'.5:E3+B3:.87 2:E3+B3+D4:.81 3.5:E3+A3:.41');
  B(32,'C3 G2 C3 D3:.5:-2 E3:.5:-4');g(32,'0:E3+A3+D4:.93 1:E3+B3:.71');
  G(32,'C4:.5:7 B3:.5:5 Bb3:.5:2',2.5);
  B(33,'F2 C3 A2 G2');v(33,'0:A4+C5:.93 2.5:G5:1.24:5');
  g(33,'2:A3+E4:1.25:-21');
  B(34,'Ab2 C3 D3 F2');v(34,'0:Ab4+C5:1.21 2:Ab4+C5:.65 3.5:F4:.39');
  B(35,'C3 G2 E2 Eb2');v(35,'.5:E5:.79 2:G4+D5:1.42');
  B(36,'A2 E2 G2 C#3');v(36,'0:E4+G4:.93 2.5:C#5+E5:1.05');
  B(37,'D3 A2 E2 C#3');v(37,'0:A4+D5:1.49 2:G4+C#5:1.62');
  g(37,'0:C5:.8:-17 2:A4:.87:-17');
  B(38,'D3 F2 Ab2 F#2:1:-3');v(38,'0:A4+F5:.84 1:F4:.73 2:Ab4+C5:1.55');
  B(39,'G2 D3 G#2 E2');g(39,'0:B3+E4:1.21 2:G#3+D4+E4:.73 3.5:G#3+B3:.38');
  B(40,'A2 E2 D3 F#2');g(40,'0:G3+C4+E4:.91 1.5:G3+B3:.39 2:F#3+C4:.80 3:C4+F#4:.74');
  B(41,'G2 B2 C3 A2');g(41,'0:B3+E4:.96 1.5:G3+C4:.38 2.5:E3+B3+D4:.93');
  B(42,'G2:2 D3 B2');g(42,'0:B3+D4+F4/:.83 1.5:B3+F4:.42 2.5:F3+B3+E4:1.13');
  B(43,'C3 G2 A2 G2');g(43,'0:E3+B3+D4:1.32 2:G3+C4+E4:.72 3:Bb3+E4:.74');
  B(44,'C3 G2 C2:.5 C3:.5 D3:.5 E3:.5');
  g(44,'0:E3+A3+D4:1.71 2.5:E4+C5*:.5:4 3:F4+B4*:.5:3 3.5:G4+Bb4*:.5:1');

  // Guitar chorus. Keep the first ascent, wait through the first beat
  // on the next bar, then run the answer into the C-major resolution.
  // Broader mallet chords leave whole measures open for the picked line.
  G(45,'-:.5 A4:.5:-5 C5:.5 D5:.5:-2 E5:1:3 G5:.5:1 E5:.5:-4');
  B(45,'F2 A2 C3 A2');v(45,'0:A4+E5:1.76');
  G(46,'- D5:.5 F5:.5:2 E5:.5 C5:.5:-3 Ab4:.5:-5 G4:.5:-3');
  B(46,'Ab2 C3 D3 Db3:1:-3');
  G(47,'E4:.5 G4:.5 B4:1.5:1 G4:.5 D4:.5 E4:.5:-3');
  B(47,'C3 G2 E2 F2');
  G(48,'G4:1:-1 B4:.5 D5:.5:2 C#5:1:1 B4:.5 A4:.5:-4');
  B(48,'E2 G2 A2 C#3');v(48,'0:E4+D5:1.49');
  G(49,'F#4+A4:1:-3 C5+E5:1.5:2 -:.5 D5:.5 C5:.5:-3');
  B(49,'D3 A2 F#2 A2');v(49,'2:A4+C5:1.37');
  G(50,'B4:.5 A4:.5:-4 G4 B4+D5:1:1 G4+B4:.5 D4+F4:.5:-4');
  B(50,'G2 F2 E2 D2');
  G(51,'E4+G4/:1.5:-1 B3:.5:-6 C4:.5 E4:.5 G4:.5:-3 B4:.5:2');
  B(51,'C2 E2 G2 B2');v(51,'0:C5+E5:1.52');
  G(52,'C5:1.5:1 -:.5 G4:.5 Bb4:.5 C5:.5 E5:.5:3');
  B(52,'C3 B2 Bb2 E2');
  // The parallel sixths follow a single line. Change the lower note to
  // let the F-minor colour emerge under a held upper note.
  G(53,'F4+D5:.5 G4+E5:.5 A4+F5:1:2 G4+E5:.5 E4+C5:.5 D4+A4:1:-3');
  B(53,'F2 A2 C3 A2');v(53,'2:A4+D5:.90');
  G(54,'Ab4+F5/:1.5:2 F4+D5:.5 D4+B4:.5:-1 Eb4+C5:.5 C4+Ab4:1:-4');
  B(54,'Ab2 C3 D3 Db3');
  G(55,'B3+G4:1.5 E4:.5:-3 D4:.5 C4:.5 B3:.5 G3:.5:-6');
  B(55,'C3 B2 A2 G2');v(55,'2.5:D5+G5:1.25:-3');
  G(56,'A3:.5:-3 C#4:.5 E4:.5 G4:.5 A4:1.5:2 C#5:.5');
  B(56,'A2 E2 G2 C#3');
  G(57,'F5:1:2 E5:.5 D5:.5 C#5:.5:-2 B4:.5 A4:.5 G4:.5:-4');
  B(57,'D3 A2 E2 C#3');v(57,'0:F4+C5:1.35 2:G4+C#5:.89');
  G(58,'F4:1 G#4:.5 A4:.5:1 C5:1 Ab4:.5 F4:.5:-4');
  B(58,'D3 A2 Ab2 F#2');
  G(59,'E4:1:-2 D#4:.5 E4:.5 G#4:.5 B4:.5 D5:1:2');
  B(59,'G2 B2 G#2 E2');v(59,'.5:G4+B4:1.02 2:G#4+E5:1.49');
  G(60,'C5:.5 B4:.5 A4 G4:.5 F#4:.5 E4:.5 C4:.5:-4');
  B(60,'A2 E2 D2 F#2');
  G(61,'B3:.5:-3 D4:.5 G4:.5 B4:.5 E5:1.5:2 -:.5');
  B(61,'G2 A2 B2 C3');V(61,'G5:.5:1 E5:.5:-3 D5:.5:-5',2.5);
  G(62,'-:.5 F4:.5 A4:.5 B4:.5 D5:1:1 B4:.5 G4:.5:-3');
  B(62,'G2 D3 F3 D3');V(62,'F5~:1.7:2',2);
  G(63,'C4+E4+G4/:1.5:-2 E4+B4:.5 E4+C5:1:1 Bb4:.5 G4:.5:-4');
  B(63,'C3 B2 Bb2 A2');v(63,'0:C5+E5:1.46');
  G(64,'E4+Bb4:1 D4+A4:.5:-3 E4+G4:.5 C4+E4:1:-4');
  B(64,'G2 C2:1.5 -:.5 E2:.5:-3 G2:.5:-5');

  // Third chorus. Two-feel changes become a melodic bass solo. Let the
  // actual line carry time, avoiding a second bass or a click in the gaps.
  S(65,'A2:.5:-4 C3:.5 D3:.5 E3:1.5:2 D3:.5 C3:.5:-4');
  g(65,'0:A3+C4+D4/:1.37 2.5:G3+C4:.82');v(65,'0:F4+A4:1.58');
  S(66,'Ab2:1 C3:.5 D3:.5 F3:.5:2 D3:.5 C3:.5 Ab2:.5:-4');
  g(66,'.5:Ab3+D4+G4:.86 2:Ab3+C4+F4:1.45');
  S(67,'G2:.5 E2:.5:-2 G2:.5 B2:1.5:2 E3:.5 D3:.5:-3');
  g(67,'0:E3+B3+D4:1.15 2:G3+E4:.69');v(67,'1.5:B4+D5:1.78');
  S(68,'C3:.5 B2:.5 G2:1 A2:.5 E2:.5 F#2:.5 C#3:.5');
  g(68,'0:G3+B3+E4:1.33 2:G3+C#4+E4:.83');
  S(69,'A2:.5:-3 E3 E3:1:1 D3:.5 C3:.5 A2:.5:-2');
  g(69,'.5:F#3+C4:.84 2:C4+F#4:1.31');v(69,'0:A4+E5:2.12');
  S(70,'G2:.5:-3 D3 D3:1:1 B2:.5 A2:.5 G2:.5:-3');
  g(70,'.5:F3+B3+D4:.95 2.5:F3+B3:.76');
  S(71,'C3:1 G2:.5 A2:.5 B2:.5 G2:.5 E2:.5 D2:.5:-3');
  g(71,'0:E3+B3+D4:1.50 2:E3+A3:.83');v(71,'2:C5+E5:1.57');
  S(72,'C2:1.5 G2:.5 Bb2:.5 A2:.5 G2:.5 E2:.5:-4');
  g(72,'0:E3+A3+D4:1.3 2:E3+Bb3:1.21');
  // One long phrase for the mallets. An interval opens out, contracts
  // on the borrowed minor chord, then settles briefly on a single B.
  V(73,'A4:.5 C5:.5 E5:1.5:2 G5:.5:1 E5:.5 C5:.5:-4');
  B(73,'F2:2 C3 A2');g(73,'1:A3+E4:.76 2.5:G3+C4+E4:.95');
  V(74,'Ab4:1 C5:.5 D5:1.5:1 F5:.5:2 Eb5:.5:-3');
  B(74,'Ab2:1.5 C3:.5 D3 Db3:1:-4');g(74,'0:Ab3+D4+F4:1.38 2.5:Ab3+C4+F4:1.15');
  V(75,'E5:.5 D5:.5 B4~:2 -:.5 G4:.5:-3');
  B(75,'C3:2 G2 B2');g(75,'0:E3+B3+D4:1.21 2:G3+C4+E4:.75 3:B3+D4:.74');
  V(76,'A4:.5:-4 B4:.5 C#5:1:2 B4+E5:1.45:-3');
  B(76,'A2 E2 G2 C#3');g(76,'0:G3+C#4+E4:.80 1.5:B3+E4:.40 2.5:G3+C#4+E4:.82');
  S(77,'F3:1.5:2 D3:.5 E3:1 A2:.5 C#3:.5:-2');
  g(77,'0:A3+D4+F4:1.31 2:G3+C#4+E4:1.29');v(77,'0:A4+C5:1.39');
  S(78,'D3:.5 A2:.5:-2 F2:.5 E3:1.5:2 D3:.5 Ab2:.5:-3');
  g(78,'0:F3+C4:1.14 2:Ab3+C4+D4:1.28');
  G(79,'-:.5 D#4:.5:-4 E4:.5 G4:.5 B4:.5 D5:.5 C#5:.5 B4:.5:-2');
  B(79,'G2 D3 G#2 E2');v(79,'0:B4+E5:1.22 2:G#4+D5:1.43');
  G(80,'C5:1:2 A4:.5 G4:.5 F#4:1 E4:.5 C4:.5:-4');
  B(80,'A2 E2 D2 F#2');v(80,'0:G4+E5:1.36 2:C5+E5:.96');
  V(81,'G4:.5 A4:.5 C5:.5 E5:1.5:2 G5:1:1');
  B(81,'G2 B2 C3 A2');g(81,'0:B3+E4:.82 1.5:G3+C4:.39 2:E3+A3+D4:1.24');
  V(82,'F5:1:1 D5:.5 B4:.5 G4:1:1');
  B(82,'G2 D3 F3 D3');G(82,'F4:.5:3 G4:.5:5 B4:.5:6 D5:.5:8',2);
  G(83,'E5:.5:4 C5:2.5:1');V(83,'G5:.5:3 E5:.5:1',3);
  B(83,'C3:2 A2 G2');
  V(84,'C5~:2.5:-2');g(84,'0:E3+A3+D4:1.6 2.5:E4+C5*:.5 3:F4+B4*:.5 3.5:G4+Bb4*:.5');
  B(84,'C3 G2 C2:.5 C3:.5 D3:.5 E3:.5');

  // Back to page 3. Keep every vocal attack in the last chorus while
  // exchanging whole phrases. Let the long B's and E's ring into replies.
  const final=[1,1,1,1,0,0,0,0,0,0,1,1,0,0,1,1,0,0,0,0];
  chorus.forEach((s,i)=>head[final[i]](85+i,i===19?'C5~:3:-2':s));
  B(85,'F2:2 C3 A2');v(85,'0:A4+C5:1.26 2.5:G4+C5:1.27');
  g(85,'1.5:A3+E4:1.32:-21');
  B(86,'Ab2 C3 D3 Db3');v(86,'0:Ab4+C5:1.54 2:Ab4+C5:.75 3.5:Ab4:.44:-2');
  B(87,'C3 G2 E2 G2');v(87,'0:E4+B4:1.26 2:E5:.5:5 2.5:D5:.5:2 3:C5:.5 3.5:B4:.5:-2');
  B(88,'E2 G2 A2 C#3');v(88,'0:G4+B4:1.53 2:G4+C#5:1.44');
  B(89,'D3 C3 A2 F#2');g(89,'0:F#3+C4+E4:1.28 2:C4+E4:.69 3:F#4+A4:.74:4');
  B(90,'G2 B2 D3 F2');g(90,'0:F3+B3+D4:.89 1.5:B3+D4:.44 2:F3+B3+E4:.95 3:G4+B4:.74:3');
  B(91,'C3 G2 A2 B2');g(91,'.5:E3+B3:.86 2:E3+A3+D4:.78 3:G3+C4:.75');
  B(92,'C3 E3 D3 C3');g(92,'0:E3+A3+D4:.8 1:G3+B3:.76 2:E3+Bb3+D4/:1.44');
  B(93,'F2 A2 C3 G2');g(93,'0:A3+C4+E4:1.40 2:A3+E4:.71');
  G(93,'A4:.5:7 G4:.5:3',3);
  B(94,'Ab2 C3 D3 Db3');g(94,'0:Ab3+D4+F4:.74 1.5:Ab3+D4:.42 2.5:C4+F4+Ab4/:.91');
  B(95,'C3 B2 A2 G2');v(95,'0:E4+B4:1.46 2:G4+D5:1.50');
  B(96,'A2 E2 G2 C#3');v(96,'0:E4+G4:1.43 2:G4+C#5:.82 3:B4+E5:.82');
  B(97,'D3 F3 E3 C#3');g(97,'0:F3+C4+D4/:1.39 1.5:C4+F4:.43 2:G3+C#4+E4:1.26');
  B(98,'D3 A2 Ab2 F#2');g(98,'0:F3+C4+E4:.81 1.5:F3+C4:.42 2:Ab3+C4+F4:1.52');
  B(99,'G2 D3 G#2 E2');v(99,'0:B4+E5:1.42 2:G#4+D5:1.54');
  B(100,'A2 E2 D3 F#2');v(100,'0:G4+C5:1.21 2:F#4+D5:1.49');
  B(101,'G2:2 C3:2');g(101,'0:B3+E4:.81 1.5:G3+C4:.44 2:E3+A3+D4/:1.40');
  B(102,'G2:2 D3 B2');g(102,'0:F3+B3+D4:.83 1.5:B3+F4:.41 2:G3+B3+F4:1.5');
  B(103,'C3:2 A2 G2');g(103,'0:G3+C4+E4:1.22 2:E3+A3+D4:1.43');
  // The second ending: keep the tied C under the upper triad and leave
  // the last beat empty. Damp after the guitar, not with the attack.
  B(104,'C3 G2 C2:1:2');
  g(104,'0:E3+A3+D4/:1.21 2:G3+C4+E4/:.87:2');
  v(104,'2:E5+G5+C6:.92:1');
  return events;
}

// The softer mallet sample needs space beside a picked guitar chord.
// The full opening statement and the answer after the bass get the widest gap.
function malletLead(m){
  if((m>=25&&m<=32)||(m>=73&&m<=76))return 4;
  if((m>=13&&m<=16)||(m>=21&&m<=24)||(m>=39&&m<=43)||(m>=81&&m<=82)||
     (m>=89&&m<=94)||(m>=97&&m<=98)||(m>=101&&m<=103))return 2;
  return 0;
}
// Use the same swung subdivision for all three instruments. Different
// releases create the space between a picked note and a damped bar.
function articulation(e,i){
  const {t,m,x,d,part,keys}=e;
  const up=x%1!==0,long=d>=1.5,top=keys.length-1;
  let v=plan[m-1][3+t]+e.w,gate;
  if(t===2){
    const solo=part==='bassSolo';
    if(solo){
      gate=long ? .95 : d===1 ? .86 : .88;
      v+=x===0?4:up?-2:1;
    }else{
      gate=long ? .76 : up ? .80 : x===3 ? .77 : .82;
      v+=up?-4:[2,-3,0,-2][x];
    }
  }else if(part==='answer'){
    gate=t===0 ? (d>=1 ? .88 : .71) : (d>=1 ? .81 : .72);
    v-=up?2:0;
    if(i<top)v-=i===0?4:7;
    if(t===0&&keys[i]>=76)v-=3;
  }else{
    gate=long ? .95 : d>=1 ? .87 : t===0 ? .78 : .89;
    if(part==='vibes'||part==='guitar')v+=up?-2:x===0?1:0;
    if(i<top)v-=i===0?5:8;
    if(t===1&&keys[i]>=74)v-=2;
    if(t===0&&keys[i]>=79)v-=3;
  }
  if(t===0&&part!=='answer')v+=malletLead(m);
  if(t===1&&part==='answer')v-=malletLead(m);
  if(e.join)gate=.99;
  if(e.short)gate=.52;
  return {velocity:v,release:Math.round(16+.40*v+(1-gate)*33),gate};
}
function perform(p,Project){
  const c=Project.clock(p),prior=new Map();
  const move=(tick,ms)=>Math.round(c.beat(c.seconds(tick/ppq)+ms/1000)*ppq);
  for(const e of chart().sort((a,b)=>a.m-b.m||a.x-b.x)){
    const start=grid(e.m,e.x),duration=grid(e.m,e.x+e.d)-start;
    for(const [i,midiNote] of e.keys.entries()){
      const {velocity,release,gate}=articulation(e,i);
      const delay=e.t===1?i*(e.rolled?15:4):0;
      const tick=delay?move(start,delay):start;
      const n={midiNote,startTime:tick/ppq,endTime:(start+Math.round(duration*gate))/ppq,velocity,release};
      const id=e.t===2?'bass':e.t+'/'+midiNote,old=prior.get(id);
      if(old){
        old.endTime=Math.min(old.endTime,move(tick,e.t===2?-31:-21)/ppq);
        if(old.endTime<=old.startTime)throw Error('Attack m.'+e.m+' '+id);
      }
      p.tracks[e.t].notes.push(n);
      prior.set(id,n);
    }
  }
}
// Hold selected mallet harmonies through the spaces in the picked line.
// Free the bars before the next chord. The strings have no sustain pedal.
const damper=[
  [1,1,3.66],[2,0,1.67],[3,.5,2.90],[5,0,1.78],[6,0,3.73],[7,2.5,3.86],
  [9,0,1.78],[10,0,1.92],[11,.5,1.80],[12,0,1.74],[14,1.5,3.82],[16,1.5,3.82],
  [18,0,1.81],[19,2,3.48],[20,.5,1.94],[22,1.5,3.85],[24,2,3.86],
  [25,1.5,3.9],[27,1.5,3.82],[29,1.5,3.8],[30,1.5,3.84],[32,1.5,3.83],
  [33,0,1.37],[34,0,1.49],[35,2,3.77],[37,0,1.82],[37,2,3.89],[38,2,3.78],
  [41,1.5,3.89],[43,.5,2.93],[44,0,2.44],
  [45,0,2.47],[47,0,2.84],[49,2,3.83],[51,0,1.96],[53,2,2.95],[55,1,3.84],
  [57,0,1.84],[57,2,3.78],[59,2,3.82],[63,0,1.82],
  [65,0,1.92],[67,1.5,3.90],[69,0,2.72],[71,2,3.85],[73,1,2.42],[74,1.5,2.95],
  [75,1,3.08],[76,2,3.75],[77,0,1.84],[79,0,1.82],[79,2,3.82],[80,0,1.83],[80,2,3.79],
  [81,1.5,2.91],[84,0,2.46],[85,0,1.83],[85,2.5,3.81],[86,0,1.87],[87,0,1.77],
  [88,0,1.83],[88,2,3.76],[89,1.5,3.82],[90,1.5,3.85],[92,1.5,3.85],[93,1.5,3.83],
  [95,0,1.87],[95,2,3.77],[96,0,1.75],[97,0,1.94],[97,2,3.87],[98,1.5,2.94],
  [99,0,1.84],[99,2,3.8],[100,0,1.73],[100,2,3.82],[101,1.5,3.86],[103,.5,2.95],[104,0,3]
];
function automate(p,Project){
  const c=Project.clock(p);
  const shifted=(tick,ms)=>Math.round(c.beat(c.seconds(tick/ppq)+ms/1000)*ppq)/ppq;
  for(const [t,track] of p.tracks.entries()){
    const prev=new Map();
    const cc=(number,value,beat=0)=>{
      if(prev.get(number)===value)return;
      track.events.push({type:'cc',beat,number,value});
      prev.set(number,value);
    };
    cc(7,[93,102,108][t]);
    cc(10,[70,56,64][t]);
    if(t===1)cc(93,10);
    for(const [i,bar] of plan.entries()){
      const m=i+1,v=bar[3+t];
      const bassSolo=(m>=65&&m<=72)||m===77||m===78;
      const soft=m<=4||m>=101;
      const level=108+(v-70)*.31+(bassSolo?(t===2?5:-4):0);
      cc(11,Math.round(level),at(m));
      cc(74,[53,57,55][t]+(v>=70?4:0)-(soft?3:0),at(m));
      cc(91,[37,31,9][t]+(soft&&t!==2?5:0),at(m));
    }
    if(t===0)for(const [m,a,b] of damper){
      cc(64,127,shifted(grid(m,a),36));
      cc(64,0,shifted(grid(m,b),-22));
    }
    track.events.sort(Project.events.compare);
  }
}
function create(Project){
  const p={...Project.create(),title,key:'C',ppq,midiEnd:at(105),tracks:[
    Project.track('0:11',0,{name:'颤音琴',channel:0,color:'#74ccca',level:1.06,roomSend:.21,
      tone:{attack:3,release:305,brightness:-4,resonance:0}}),
    Project.track('0:26',1,{name:'爵士吉他',channel:1,color:'#e4ac72',level:1.19,roomSend:.18,chorusSend:.04,
      tone:{attack:2,release:165,brightness:-2,resonance:0}}),
    Project.track('0:32',2,{name:'原声贝斯',channel:2,color:'#b4a8e3',level:1.30,roomSend:.06,
      tone:{attack:0,release:163,brightness:-2,resonance:0}})
  ]};
  conduct(p);
  perform(p,Project);
  automate(p,Project);
  Project.events.compile(p);
  return p;
}
module.exports={title,at,create,chart};
