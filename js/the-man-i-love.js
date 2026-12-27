'use strict';
// George Gershwin. The Man I Love. Harms 7276-4, New York, 1924.
// Levy 196.030, engraved music on pp. 3–6. Instrumental duo, no lyrics.
const title='我爱的人',ppq=960,at=(m,x=0)=>(m-1)*4+x;
const sections=[
  [1,'小行板引子'],[5,'主歌 · 尼龙弦'],[13,'主歌 · 电钢琴'],
  [21,'A · 吉他主题'],[29,'A′ · 半音回应'],[37,'B · 小调中段'],[45,'A · 第一结尾'],
  [53,'A · 低音区变奏'],[61,'A′ · 电钢琴独奏'],[69,'B · 交替领奏'],[77,'A · 归来'],[83,'第二结尾']
];
// Beat one and beat three. The fermatas at the end of the introduction
// and the two ritardandos stay inside a common 4/4 grid.
const tempo=[
  [79,81],[81,83],[79,72],[54,51],
  [84,86],[87,85],[86,88],[88,86],[87,89],[89,88],[85,83],[81,77],
  [84,86],[86,85],[86,88],[88,86],[84,86],[86,85],[82,79],[77,69],
  [72,74],[75,73],[74,76],[77,75],[76,77],[77,75],[74,72],[72,70],
  [74,76],[77,76],[76,78],[78,77],[77,79],[79,78],[76,74],[74,73],
  [78,80],[80,82],[82,80],[79,78],[80,82],[82,83],[81,78],[74,68],
  [74,76],[77,75],[76,77],[78,76],[77,78],[77,75],[74,72],[73,72],
  [72,74],[76,75],[75,77],[77,76],[77,79],[79,78],[77,76],[75,73],
  [77,79],[79,80],[80,81],[81,80],[81,82],[82,81],[79,77],[77,76],
  [80,82],[83,84],[84,83],[82,81],[83,85],[85,84],[82,78],[75,68],
  [73,75],[75,74],[74,76],[76,74],[74,75],[74,71],[69,64],[58,54]
];
// Mid-line velocity for the right hand, left hand and nylon-string guitar.
// The same phrase can cross tracks. The answering part makes room for it.
const touch=[
  [69,57,0],[77,58,0],[70,55,0],[64,53,0],
  [50,56,71],[54,55,75],[53,56,74],[56,56,76],[53,57,76],[58,60,81],[56,58,75],[51,53,70],
  [71,55,53],[76,57,55],[75,57,53],[79,58,56],[76,57,55],[79,59,55],[70,53,51],[67,54,51],
  [53,58,78],[55,56,77],[54,58,80],[55,57,77],[57,58,82],[56,58,80],[53,58,76],[54,54,73],
  [77,58,59],[76,56,58],[79,58,60],[77,57,60],[81,59,63],[78,58,56],[73,57,54],[69,55,51],
  [57,60,80],[60,59,83],[58,58,81],[54,55,77],[79,60,55],[83,61,59],[80,60,57],[71,54,52],
  [54,58,79],[56,58,78],[58,59,82],[57,57,79],[59,60,82],[58,58,79],[54,55,73],[63,55,71],
  [53,54,74],[55,55,77],[54,56,76],[55,57,78],[57,57,80],[57,56,77],[54,55,74],[55,52,71],
  [77,58,52],[78,57,54],[80,59,55],[78,58,55],[82,60,57],[80,58,56],[77,56,54],[71,55,54],
  [59,59,82],[61,61,84],[81,60,60],[78,57,55],[84,61,63],[85,62,65],[78,59,82],[72,55,73],
  [73,54,49],[69,53,58],[55,56,76],[54,55,77],[58,57,78],[59,55,76],[56,53,70],[57,49,66]
];
function conduct(p){
  if(tempo.length!==84||touch.length!==84)throw Error('Bar plan');
  const shape={4:[50,67,52,43],20:[77,75,69,65],44:[74,71,68,65],
    76:[75,72,68,65],83:[69,67,64,61],84:[58,56,54,53]};
  p.bpm=tempo[0][0];
  let previous=p.bpm;
  for(const [i,[a,b]] of tempo.entries()){
    const target=sections.some(([m])=>m===i+2)?b:(tempo[i+1]?.[0]??b);
    const beats=shape[i+1]||[a,Math.round((a+b)/2),b,Math.round((b+target)/2)];
    for(const [q,bpm] of beats.entries()){
      if(previous!==bpm)p.tempos.push({beat:at(i+1,q),bpm});
      previous=bpm;
    }
  }
  p.sections=sections.map(([m,name],i)=>({name,start:at(m),end:at(sections[i+1]?.[0]??85)}));
  p.markers=p.sections.map(s=>({type:6,text:s.name,beat:s.start}));
  for(const t of p.tracks)t.clips=p.sections.map(s=>({...s}));
}
function pitch(k){
  const match=/^([A-G])([b#]?)(\d)$/.exec(k);
  if(!match)throw Error('Pitch '+k);
  const [,letter,alt,oct]=match;
  return 12*(1+Number(oct))+'C D EF G A B'.indexOf(letter)+({'':0,'#':1,b:-1})[alt];
}
function chart(){
  const events=[];
  const duration=v=>v==='t'?1/3:Number(v);
  // Chords ascend from the lowest note. / rolls a chord, ~ connects.
  // A t in the duration field means an eighth-note triplet.
  function put(t,m,x,word,d,w=0,part='answer'){
    if(word==='-')return;
    const keys=word.replace(/[/~]/g,'').split('+').map(pitch);
    const valid=keys.every((k,i)=>k>=(t===2?40:21)&&k<=(t===2?83:108)&&(!i||k>keys[i-1]));
    if(!valid||!(x>=0&&x<4&&d>0&&x+d<=4.0001&&Number.isFinite(w))||t===2&&!touch[m-1][2]){
      throw Error('m.'+m+' @ '+x+' '+word+' '+d);
    }
    events.push({t,m,x,d,keys,w,part,rolled:word.includes('/'),join:word.includes('~')});
  }
  // Continuous melodic line. Each word is pitch, duration and local accent.
  function melody(t,part){
    return (m,s,x=0)=>{
      for(const token of s.split(' ')){
        const [k,d=1,w=0]=token.split(':');
        put(t,m,x,k,duration(d),+w,part);
        x+=duration(d);
      }
      if(x>4.0001)throw Error('Overrun m.'+m+' '+x);
    };
  }
  // Independent held tones. Start beat precedes pitch, duration and accent.
  function voice(t){
    return (m,s)=>{
      for(const token of s.split(' ')){
        const [x,k,d=1,w=0]=token.split(':');
        put(t,m,+x,k,duration(d),+w);
      }
    };
  }
  const R=voice(0),L=voice(1),G=voice(2),P=melody(0,'piano'),N=melody(2,'nylon');
  const verse=[melody(0,'verse'),null,melody(2,'verse')];
  const head=[melody(0,'refrain'),null,melody(2,'refrain')];

  // Printed page 3. The opening is just the electric piano. Keep the
  // rising inner semitones, the descending reply and both fermatas.
  P(1,'Eb5:1:-5 Eb5:1:-2 Eb5 Eb5:1:3');
  R(1,'0:G4:2:-13 2:Ab4:1:-12 3:A4:1:-10');
  L(1,'0:C4+Eb4:2 2:Cb4+Eb4:2:1');
  P(2,'Eb5:.75 F5:.25:-4 G5:.75:1 Ab5:.25:-3 Bb5:2:3');
  R(2,'0:Bb4:2.82:-13 3:Bb4:.74:-14');L(2,'0:Bb3+G4:2.84 3:G3+Eb4:.86');
  P(3,'C5 C5:1:-2 C5:1:-4 C5:1:-7');
  R(3,'0:Bb4:1:-12 1:Ab4:1:-11 2:D4+G4:1:-11 3:D4+F#4:1:-13');
  L(3,'0:F3+Eb4:2 2:Bb2+Ab3:2:-3');
  P(4,'Bb4:.75:-3 C5:.25:-6 Bb4:.75:-4 C5:.25:-6 Eb5:2');
  R(4,'0:Eb4:3.55:-12');L(4,'0:Eb2:.12 .052:Bb2:3.15 .143:G3:3.25');
  // The pedal takes the low E-flat before the left hand reaches G.
  // Page 3, verse. Four repeated notes lead into each dotted rise.
  const rise='D4:.75:-5 Eb4:.25:-6 F4:.75 G4:.25:-4 Ab4:2:1';
  const g4='G4:1:-5 G4:1:-2 G4:1:1 G4:1:-2';
  const eb4='Eb4:1:-5 Eb4:1:-3 Eb4:1:1 Eb4:1:-2';
  verse[2](5,eb4);
  L(5,'0:Eb2+Bb2:2.35 3:Bb2:.70:-6');R(5,'.5:G3+Bb3:1.32 2:C4:.63 3:G3+Bb3:.72:-3');
  verse[2](6,rise);
  L(6,'0:G2+Bb2:2.72 3:Bb2:.76:-3');R(6,'0:Ab3+D4:1.58 2:F4:.84 3:Ab3+D4:.74');
  verse[2](7,g4);
  L(7,'0:G2:2.5 .5:Eb3:1.45 2.5:E3:.65:-2 3.5:G2:.42:-4');R(7,'0:Bb3+Eb4:.85 1.5:Bb3+Eb4:.42 2:C4+E4:1.36');
  verse[2](8,'F4:.75:-4 G4:.25:-6 Ab4:.75 Bb4:.25:-4 C5:2:1');
  L(8,'0:Ab2:2.67 1:C3:1.48 3:Eb3:.70:-3');R(8,'0:C4+Eb4:1.4 2:Bb3+Eb4+G4:1.6');
  verse[2](9,'Bb4:1:-1 Bb4:1:1 Bb4:1:-2 Bb4:1:-5');
  L(9,'0:Bb2+F3:1.84 2:C3+G3:1.74');R(9,'0:Eb4+G4:.95 1.5:Eb4+G4:.41 2:E4+G4:1.45');
  verse[2](10,'Ab4:.75:-4 Bb4:.25:-6 C5:.75 D5:.25:-3 Eb5:1:2 D5:1:-2');
  L(10,'0:F2:2.78 .5:C3:1.7 3:B2:.76:-3');R(10,'0:Eb4+Ab4:1.42 2:C4+Eb4+G4:.7 3:D4+F#4+A4:.76');
  verse[2](11,'Bb4:3 C5:1:-2');
  L(11,'0:G2+G3:1.72 2:C2+G2:1.75');R(11,'0:Bb3+Eb4+G4:1.40 1.5:Ab3+Eb4:.4 2:Bb3+E4+G4/:1.29 3.5:G4:.37:-5');
  verse[2](12,'G4:3:-3 Bb4:1:-5');
  L(12,'0:F2+C3:1.7 2:Bb2+F3:1.75');R(12,'0:A3+Eb4:1.61 2:Ab3+D4:1.16 3.5:F4:.41:-3');
  verse[0](13,eb4);
  L(13,'0:Eb2+Bb2:2.65 3:C3:.88:-4');R(13,'0:G3+Bb3:1.61:-15 2:G3+C4:1.27:-17');
  G(13,'1.5:G4:.39 2.5:F4:.40 3:Bb3:.74');
  verse[0](14,rise);
  L(14,'0:G2:2.84 1:Bb2:.86 3:D3:.68:-3');R(14,'0:Ab3:2.67:-16 3:Ab3+D4:.76:-17');
  G(14,'1:F4:.73 2:F4+Bb4:1.17 3.5:D4:.37');
  // Page 4. The two phrases at 17 and 19 breathe for one full beat.
  verse[0](15,g4);
  L(15,'0:G2+D3:1.85 2:G2+C3:1.73');R(15,'0:Bb3+D4:.83:-17 1:Bb3+D4:.85:-16 2:C4+Eb4:1.44:-15');
  G(15,'.5:G3:.97 1:Bb3:.95 2.5:C4+Eb4:.85');
  verse[0](16,'A4:.75:-4 Bb4:.25:-6 C5:.75 D5:.25:-3 Eb5:2:2');
  L(16,'0:C3+G3:2.49 3:C3+Gb3:.72');R(16,'0:Eb4:2.22:-16 3:Eb4+A4:.81:-16');
  G(16,'0:G3+C4:.81 1.5:C4:.39 2:G4:.5 2.5:F4:.5 3:Eb4:.5 3.5:C4:.44');
  verse[0](17,'- D5:1:2 C5 Bb4:1:-4');
  L(17,'0:F2:2.61 1:C3:1.35 3:F2:.77');R(17,'1:F4+Bb4:.86:-16 2:C4+Eb4:1.48:-18');
  G(17,'0:C4+G4/:.78 1.5:A3:.8 2:C4:.75 3:G4:.84');
  verse[0](18,'C5:4:1');
  L(18,'0:F2+C3:1.74 2:F2+Eb3:1.72');R(18,'0:Eb4+A4:1.66:-19 2:Eb4+A4:1.59:-18');
  N(18,'-:.75 D5:.25 Eb5:.75:2 D5:.25:-4 F5:.75:2 Eb5:.25:-2 D5:.75 C5:.25:-5');
  verse[0](19,'- Bb4:1:1 Ab4 G4:1:-3');
  L(19,'0:F2+C3:1.75 2:F2+C3:1.82');R(19,'1:C4+F4:.77:-14 2:C4+Eb4:1.54:-13');
  G(19,'0:F4+Bb4:.74 1:C4:.65 2:Ab3+C4:1.28');
  verse[0](20,'Ab4:4:-1');
  L(20,'0:C3+G3:1.82 2:Bb2+F3:1.79');R(20,'0:Eb4:1.62:-16 2:C4+Eb4:1.17:-15 3:B3+D4:.76:-17');
  N(20,'-:.75 Bb4:.25 C5:.75:2 Bb4:.25:-4 D5:.75:2 C5:.25:-2 Bb4:.75 Ab4:.25:-5');
  // Page 4, slow refrain. A sixteenth after a dotted eighth rest, not
  // an upbeat eighth. Each phrase resolves higher than its repeated note.
  const first='-:.75 Bb4:.25:-7 C5:.75 Bb4:.25:-6 C5:.75:2 Bb4:.25:-5 Db5:1:2';
  const second='-:.75 Bb4:.25:-6 C5:.75 Bb4:.25:-5 Db5:2:1';
  const fourth='-:.75 Ab4:.25:-5 Bb4:.75 Ab4:.25:-6 C5:2:2';
  const fifth='-:.75 Ab4:.25:-6 Bb4:.75:1 Ab4:.25:-4 Bb4:.75:2 Ab4:.25:-4 Cb5:1:1';
  const sixth='-:.75 G4:.25:-5 Ab4:.75 G4:.25:-5 Bb4 Ab4:1:-2';
  const returnSix='-:.75 G4:.25:-5 Ab4:.75 G4:.25:-5 Bb4 G4:1:-3';
  const aLine=[first,second,first,fourth,fifth];
  const opening=(t,m)=>aLine.forEach((s,i)=>head[t](m+i,s));
  opening(2,21);
  head[2](26,sixth);
  head[2](27,'G4:2:1 G4:2:-3');head[2](28,'G4:4:-2');
  // Counterpoint G, G-flat, F, E, E-flat, D converges on E-flat.
  L(21,'0:Eb2+Bb2:2.75 3:Eb3:.75:-4');R(21,'0:G4~:3.75 1.5:Bb3:.72:-4 2.5:Bb3+Eb4:1.08:-3');
  L(22,'0:D2+Ab2:2.63 3:Ab2:.73:-4');R(22,'0:Gb4~:2.76 .5:C4:1.73 3:C4+Gb4:.74');
  L(23,'0:Db2:2.89 .5:Bb2:2.24 3:Db3:.82:-3');R(23,'0:F4~:3.68 1.5:Bb3:.37 2:Db4:.82');
  L(24,'0:C2+Bb2:2.66 3:G2:.76:-2');R(24,'0:E4~:2.66 .5:Bb3:1.58 3:E4+G4:.82');
  L(25,'0:F2+Cb3:2.89 3:Eb3:.79:-4');R(25,'0:Eb4~:3.73 .5:Ab3:.86 2:Ab3+Cb4:.89');
  L(26,'0:Bb2+F3:1.71 2:Bb2+G3:1.78');R(26,'0:C4+D4:1.84 2:C4+F4:.85 3:B3+D4:.83');
  // Page 5. The guitar holds a third while the electric piano moves.
  L(27,'0:Eb2+Bb2:1.77 2:Ab2+Eb3:1.76');R(27,'0:G3+Bb3+Eb4:1.17 1.5:Bb3+Eb4:.38 2:G3+C4+Eb4:1.37');
  L(28,'0:G2+Eb3:1.76 2:Bb2+F3:1.78');R(28,'0:Bb3+D4:1.16 1.5:Bb3+D4:.41 2:C4+Eb4:.68 3:Bb3+D4:.85');
  P(28,'Bb4:.5:4 Ab4:.5 G4:.5:-3 F4:.5:-5',2);

  // The second A transfers the song to the piano. The guitar now takes
  // the four-note chromatic answers on each last beat from page 5.
  opening(0,29);
  head[0](34,returnSix);
  head[0](35,'Eb4:2:1 Eb4:2:-3');head[0](36,'Eb4:3:-2');
  const chromatic=[
    ['Bb4','A4','Ab4','G4'],['A4','Ab4','G4','Gb4'],['Ab4','G4','Gb4','F4'],
    ['G4','Gb4','F4','E4'],['Gb4','F4','Fb4','Eb4']
  ];
  chromatic.forEach((keys,i)=>N(29+i,keys.map((k,j)=>k+':.25:'+([3,0,-2,-4][j])).join(' '),3));
  L(29,'0:Eb2:2.67 .5:Bb2:1.72 3:Bb2:.86:-4');R(29,'0:G4:2.78:-18 1.5:C4:.42:-19 2:Eb4:.72:-20');
  L(30,'0:D2+Ab2:2.78 3:D3:.82:-3');R(30,'0:Gb4:2.82:-17 1:C4:.75:-19 2:Eb4:.77:-18');
  L(31,'0:Db2:2.83 .5:Bb2:2.17 3:Db3:.72:-3');R(31,'0:F4:2.61:-16 1.5:Db4:.37:-20 2:Db4:.69:-19');
  L(32,'0:C2+Bb2:2.55 3:G2:.76:-3');R(32,'0:E4:2.80:-16 1:Bb3:.71:-17 2:G4:.73:-17');
  L(33,'0:F2+Cb3:2.75 3:F3:.79:-4');R(33,'0:Eb4:2.78:-17 1.5:Cb4:.38:-17 2:Cb4:.76:-19');
  L(34,'0:Bb2+F3:2.5 2.5:G3:.45 3:Bb2:.74');R(34,'0:D4:1.75:-15 2:C4+Eb4:.94:-17 3:Ab3+D4:.72:-18');
  G(34,'0:D4:.63 1.5:F4:.4 2:C4:.8 3:Bb3:.73');
  L(35,'0:Eb2:3.26 1:Bb2:1.18 2.5:C3:.45 3:Bb2:.78');
  R(35,'0:G3+Bb3:1.44:-17 2:G3+C4:.87:-16 3:Bb3:.77:-18');
  N(35,'-:.75 G3:.25 Bb3:.75:3 G3:.25:-4 C4 Bb3:1:-2');
  L(36,'0:Eb2+Bb2:.89 1:A2:.83 2:Ab2:.86 3:G2:.83');
  R(36,'0:G3:.84:-17 1:F#3+C4:.83:-18 2:G3+Cb4:.87:-18 3:F3+B3:.81:-13');
  G(36,'0:Bb3+G4/:1.26 2:Eb4:.65 3:D4:.78');

  // Poco espressivo. Two statements of the minor-key bridge, first on
  // nylon, then on electric piano with an arpeggiated answer.
  const bFirst='Eb4:.75:-5 F4:.25:-6 G4:.75 F#4:.25:-4 G4 Eb5:1:3';
  const bSecond='Eb5:1:3 D5:1:-1 Bb4:1:2 B4';
  const bThird='D5:1:2 C5 G4:1:-4 A4:1:-2';
  const bLast='D5:1:2 C5 Bb4:1:-2 Ab4:1:-4';
  const bHome='G4 F4:1:-3 G4:1:-1 Ab4:1:-4';
  head[2](37,bFirst.replace('Eb5:1:3','Eb5:.88:3'));head[2](38,bSecond);head[2](39,bThird);
  L(37,'0:C2+G2:1.8 2:C3+G3:1.64');R(37,'0:C4+Eb4:1.32 1.5:D4:.4 2:Eb4+G4:1.3');
  L(38,'0:C3+A3:1.7 2:C3+Ab3:1.7');R(38,'0:F#4:1.54 2:F4:1.66');
  G(37,'3.88:F5:.12:-11');
  L(39,'0:C3+G3:1.71 2:C3+Eb3:1.68');R(39,'0:Eb4+G4:1.51 2:C4+Eb4:.72 3:Eb4+G4:.77');
  // Page 6. B-natural is held while the keyboard decorates the inner line.
  head[2](40,'B4:4');
  L(40,'0:G2+F3:2.74 3:D3:.71:-4');R(40,'0:C#4+G4:.87 1:D4:.41 1.5:Eb4:.5 2:D4+G4:.77 3:D4+F4:.73');
  head[0](41,bFirst.replace('Eb5:1:3','Eb5:.88:3'));head[0](42,bSecond);head[0](43,bLast);head[0](44,bHome);
  R(41,'3.88:F5:.12:-10');
  L(41,'0:C2+G2:1.81 2:C3+G3:1.73');R(41,'0:C4:.83:-16 1:Eb4:.68:-16 2:Eb4:.85:-14 3:G4:.76:-15');
  G(41,'0:C3:.87 .5:G3:.92 1:Eb4:.78 2:G3:.87 2.5:C4:.8 3:G4:.85');
  L(42,'0:C3+A3:1.75 2:C3+Ab3:1.68');R(42,'0:F#4:1.64:-17 2:F4:1.68:-16');
  G(42,'0:D4+A4/:.86 1:F#4:.72 2:B3+F4/:1.22 3:D4:.73');
  L(43,'0:C3+G3:1.71 2:G2+F3:1.7');R(43,'0:Eb4:1.67:-15 2:Db4:1.66:-17');
  G(43,'0:Eb4+G4:1.25 1.5:C4:.42 2:B3+F4:1.17 3.5:Ab3:.4:-2');
  L(44,'0:Ab2+Eb3:1.79 2:Bb2+F3:1.76');R(44,'0:C4:1.7:-16 2:D4:1.63:-16');
  G(44,'0:C4+Eb4:1.15 1.5:G3:.42 2:Bb3:.78 3:D4+F4:.7');
  opening(2,45);head[2](50,returnSix);head[2](51,'Eb4:2:1 Eb4:2:-3');head[2](52,'Eb4:2:-2');
  L(45,'0:Eb2+Bb2:2.62 3:Eb3:.79');R(45,'0:G4+G5:1.47 1.5:Eb4+G4:1.23 3:Bb4:.83');
  L(46,'0:D2+Ab2:2.74 3:D3:.74');R(46,'0:Gb4+Gb5:1.42 1.5:Eb4+Gb4:1.18 3:Gb4+Gb5:.74');
  L(47,'0:Db2+Bb2:2.82 3:Db3:.80');R(47,'0:F4+F5:1.32 1.5:Db4+F4:.42 2:Bb3+F4:.86 3:Db4+F4:.74');
  L(48,'0:C2+Bb2:2.73 3:G2:.78');R(48,'0:E4+E5:1.56 2:Bb3+E4:.75 3:E4+E5:.84');
  L(49,'0:F2+Cb3:2.71 3:Eb3:.77');R(49,'0:Eb4+Eb5:1.59 2:Ab3+Eb4:1.63');
  L(50,'0:Bb2+F3:2.86 3:Bb2+Ab3:.83');R(50,'0:D4+D5:1.41 2:C4+Eb4:.8 3:C4+D4:.72');
  L(51,'0:Eb2+Bb2:1.78 2:Ab2+Eb3:1.76');R(51,'0:G3+Bb3:.89 1:G3+Bb3:.82 2:G3+C4:.8 3:F3+C4:.86');
  L(52,'0:Eb2+Bb2:1.81 2:Ab3+D4:.48 2.5:G3+Db4:.48 3:Gb3+C4:.48 3.5:F3+Cb4:.48');
  R(52,'0:G3+Bb3:1.73 2:F4+C5:.48 2.5:E4+Bb4:.48 3:Eb4+A4:.48 3.5:D4+Ab4:.48');

  // Second time, first A. Turn the tune over to the middle strings and
  // let the thumb support a few notes. Keep the keyboard out of the way.
  N(53,'-:.75 Bb3:.25:-5 C4:.75 Bb3:.25:-6 C4:.5:2 D4:.5:-3 Db4:1:1');
  G(53,'0:Eb3:.65 2:G3:.67:-9');
  L(53,'0:Eb2:2.54 3:Bb2:.75:-4');R(53,'0:G4+Bb4/:1.31 1.5:Eb4+G4:.4 2.5:G4+Bb4:.86');
  N(54,'-:.75 Bb3:.25:-4 C4:.75 Bb3:.25:-6 Db4:1.5:3 C4:.5:-5');
  G(54,'0:D3+Ab3:.63:-9 2:Ab3:.72:-8');
  L(54,'0:D2:2.78 3:Ab2:.72');R(54,'0:Gb4+Bb4:1.33 2:Eb4+Gb4:.84 3:C5:.5:5 3.5:Bb4:.5');
  N(55,'Bb3:.5:-3 C4:.5 Db4:.75:2 C4:.25:-2 Bb3:.5 Ab3:.5 F3:.5:-4 Ab3:.5:-2');
  L(55,'0:Db2:2.74 3:Bb2:.76');R(55,'.5:F4+Bb4:1.3 2:Db4+F4:1.32');
  N(56,'G3:.75:-4 Ab3:.25:-6 Bb3:.75 Ab3:.25:-4 C4:1:2 E4:.5 F4:.5:-2');
  L(56,'0:C2:2.76 3:Bb2:.68');R(56,'0:E4+Bb4:1.42 2:E4+G4:.82 3.5:Bb4:.42');
  N(57,'Ab4:1:1 G4:.5:-2 Ab4:.5 Bb4:.75:2 Ab4:.25:-4 Cb5:1:3');
  G(57,'0:Eb4:.84:-11 2:Cb4:.82:-12');
  L(57,'0:F2+Cb3:1.79 2:F2+Eb3:1.74');R(57,'.5:Ab3+Eb4:1.3 2.5:Ab3+Cb4:.78');
  N(58,'Bb4:.5 Ab4:.5 G4:1:1 F4:.75 G4:.25:-4 Ab4:1');
  L(58,'0:Bb2+F3:1.73 2:Bb2+Ab3:1.79');R(58,'0:C4+D4:1.53 2:C4+Eb4:.84 3:B3+D4:.76');
  N(59,'G4:1.5:2 Eb4:.5 C4:.5 Bb3:.5 G3:1:-3');
  L(59,'0:Eb2+Bb2:1.73 2:Ab2+Eb3:1.69');R(59,'0:G3+Bb3:.81 1:Eb4:.74 2:G4+C5/:1.47');
  N(60,'Eb3+Bb3+G4/:2.4 -:.6 F4:.5:-4 Ab4:.5');
  L(60,'0:G2+Eb3:1.58 2:Bb2+F3:1.82');
  P(60,'Bb4:.75:6 C5:.25:2 Bb4:.75:5 C5:.25:1 Eb5:1:6 D5:.5:4 C5:.5:-1');
  R(60,'0:D4:1.37:-5 2:Ab4:1.51:-4');
  // Piano variation. A pair of short triplet turns opens the second A.
  // Thirds and sixths from the guitar replace its first chromatic answer.
  P(61,'-:.75 Bb4:.25:-7 C5:.75 Bb4:.25:-3 Db5:1:3 C5:t Bb4:t:-3 G4:t:-5');
  L(61,'0:Eb2+Bb2:1.79 2:Eb3+G3:1.75');R(61,'0:G4:2.53:-19');
  G(61,'0:Eb4+G4/:.74 1.5:G3+Eb4:.39 2.5:Bb3+D4:.92');
  P(62,'Gb4:.75 Bb4:.25:-3 C5:t Db5:t D5:t:-2 Eb5:1:2 C5:.5 Bb4:.5:-4');
  L(62,'0:D2+Ab2:2.69 3:Ab2:.77');R(62,'0:C4:.83:-18 2:Gb4:.84:-17');
  G(62,'.5:Ab3+Gb4:1.24 2:Ab3+C4:.78 3:Bb3+Gb4:.81');
  P(63,'F4:.5:-3 Bb4:.5 Db5:1:1 F5:.75:3 Eb5:.25:-5 Db5:.5 C5:.5:-3');
  L(63,'0:Db2+Bb2:1.74 2:Db3+F3:1.72');R(63,'0:Db4:1.44:-18 2:Bb4:.71:-18');
  G(63,'0:Bb3+F4:1.11 1.5:Ab3+F4:.4 2.5:Bb3+F4:.94');
  P(64,'Bb4:1 E4:.5:-5 G4:.5 Bb4:.5 C5:.5 Eb5:.75:2 E5:.25:-2');
  L(64,'0:C2+Bb2:2.73 3:G2:.82');R(64,'0:E4:.77:-16 2:E4+G4:.77:-17');
  G(64,'0:E4+G4/:1.22 2:G3+E4:.79 3:Bb3+C4:.75');
  P(65,'F5:1:3 Eb5:.75 Db5:.25:-4 Cb5:.75:2 Ab4:.25:-5 F4:.5:-2 Ab4:.5');
  L(65,'0:F2+Cb3:1.78 2:F2+Eb3:1.69');R(65,'0:Ab4:.87:-17 1:F4:.84:-16 2:Eb4:1.53:-19');
  G(65,'.5:Ab3+Eb4:1.21 2:Cb4+F4:.75 3:Ab3+Eb4:.71');
  P(66,'G4:.5 Bb4:.5 D5:.75:2 C5:.25:-4 Bb4:1 G4:.75:-2 F4:.25:-5');
  L(66,'0:Bb2+F3:1.73 2:Bb2+Ab3:1.79');R(66,'0:D4:.75:-16 1:D4:.73:-18 2:Eb4:.75:-18 3:D4:.70:-18');
  G(66,'0:Bb3+F4:.97 1.5:D4+Ab4:.44 2.5:C4+G4:.92');
  P(67,'Eb4:1.5:1 G4:.5 Bb4:.5 C5:.5 G4:.5 F4:.5:-3');
  L(67,'0:Eb2+Bb2:2.68 3:C3:.86');R(67,'0:G3+Bb3:1.21:-15 2:Eb4:.8:-16');
  G(67,'0:G3+Bb3:1.42 1.5:Eb4:.43 2:Bb3+G4/:1.29');
  P(68,'Eb4:2.5 -:.5 D4:.5:-5 B3:.5:-4');
  L(68,'0:Eb2+Bb2:.91 1:A2:.86 2:Ab2:.91 3:G2:.89');R(68,'0:G3:.88:-17 1:F#3+C4:.71:-17 2:G3+Cb4:.81:-18');
  N(68,'Bb3:.5:2 C4:.5:3 Eb4:.5:5 F4:.5:6 G4:.75:7 F4:.25:4 D4:.5:1 B3:.5:-3');

  // Return of the minor bridge. Pass the sustained last pitch across
  // the instruments. The high piano octave is reserved for the crest.
  N(69,'Eb4:.75:-5 F4:.25:-5 G4:.75 F#4:.25:-4 G4:.5 Bb4:.5 Eb5:1:2');
  L(69,'0:C2+G2:1.78 2:C3+G3:1.66');R(69,'0:Eb4+G4:.81 1.5:D4:.41 2:Eb4+G4:.72 3:G4+Bb4:.84');
  N(70,'Eb5:.75:2 D5:.25:-3 C5:.5 A4:.5:-3 Bb4 B4:1:2');
  L(70,'0:C3+A3:1.72 2:C3+Ab3:1.72');R(70,'0:F#4+A4:1.32 2:F4+Ab4:1.38');
  P(71,'D5:1:2 C5:.75 Bb4:.25:-5 G4:.75 A4:.25:-2 C5:.5 B4:.5:-3');
  L(71,'0:C3+G3:1.68 2:C3+Eb3:1.74');R(71,'0:Eb4+G4:1.39:-18 2:C4+Eb4:.75:-16 3:Eb4:.77:-14');
  G(71,'.5:G3:.96 1:Bb3:.87 1.5:Eb4:.39 2:G3+Eb4:.72 3:A3+Eb4:.74');
  P(72,'B4:3:1 G4:.5:-4 F4:.5:-6');
  L(72,'0:G2+F3:1.76 2:G2+D3:1.73');R(72,'0:D4:1.43:-17 2:F4:.89:-17');
  N(72,'-:.5 D4:.5:3 F4:.75:5 Eb4:.25:2 D4:.5:3 B3:.5:1 G3:1:-2');
  P(73,'Eb4:.75:-4 F4:.25:-5 G4:.75 F#4:.25:-4 G4 Eb4+Eb5:1:2');
  L(73,'0:C2+G2:1.67 2:C3+G3:1.74');R(73,'0:C4:.84:-15 1:Eb4:.76:-15 2:Eb4:.76:-18');
  G(73,'0:C3+G3:.96 1:Eb4:.72 2:G3:.92 2.5:C4:.85 3:G4:.76 3.5:Bb4:.42');
  P(74,'Eb4+Eb5:1:2 D4+D5:1:1 Bb4:1:-1 B4:1');
  L(74,'0:C3+A3:1.71 2:C3+Ab3:1.7');R(74,'2:F4:.87:-16 3:F4:.77:-17');
  G(74,'0:D4+F#4/:1.21 1.5:A3:.41 2:B3+F4:1.31 3.5:Ab4:.39:-3');
  N(75,'D5:1:2 C5:1:-2 Bb4:.75 Ab4:.25:-2 G4:.5:-4 Ab4:.5:-3');
  L(75,'0:C3+G3:1.71 2:G2+F3:1.72');R(75,'0:Eb4+G4:1.41:-16');
  P(75,'G5:.5:-7 Eb5:.5:-9 D5:1:-12',2);
  N(76,'G4:1 F4:.75 Eb4:.25:-5 G4 Ab4:1:-4');
  L(76,'0:Ab2+Eb3:1.76 2:Bb2+F3:1.72');R(76,'0:C4+Eb4:1.54:-14 2:D4+F4:1.43:-16');
  // The last A begins almost alone. Return the melody to the guitar in
  // mid-sentence, then leave the final two arpeggios to the keyboard.
  head[0](77,first);head[0](78,second);head[2](79,first);head[2](80,fourth);
  head[2](81,fifth);head[2](82,returnSix);
  head[2](83,'Eb4:2:1 Eb4:2:-3');head[2](84,'Eb4~:3:-2');
  L(77,'0:Eb2+Bb2:3.6');R(77,'0:G4:3.46:-17');
  L(78,'0:D2+Ab2:3.31');R(78,'0:Gb4:2.85:-16');
  N(78,'-:2.5 Eb4:.5:3 Gb4:.5:6 Ab4:.5:4');
  L(79,'0:Db2+Bb2:2.69 3:Db3:.76');R(79,'0:F4+Bb4:1.28 .5:Db4:.91 2:Bb3+F4:1.62');
  L(80,'0:C2+Bb2:2.84 3:G2:.76');R(80,'0:E4+G4:1.73 2:Bb3+E4:.81 3:E4+G4:.75');
  L(81,'0:F2+Cb3:2.76 3:Eb3:.86');R(81,'0:Ab3+Eb4:1.29 1.5:Eb4:.41 2:Ab3+Cb4:1.52');
  L(82,'0:Bb2+F3:2.74 3:Bb2+Ab3:.81');R(82,'0:D4+F4:1.37 2:C4+Eb4:.86 3:C4+D4:.78');
  L(83,'0:Eb2+Bb2:1.85 2:Ab2+Eb3:1.73');R(83,'0:G3+Bb3:.78 1:G3+Bb3:.67 2:G3+C4:.79 3:F3+C4:.72');
  L(84,'0:Eb2+Bb2:.84 1:G3+Bb3+Eb4/:.71 2:Bb3+Eb4+G4/:.73');
  R(84,'0:G3+Bb3+Eb4:.83 1:Eb5+G5+Bb5+Eb6/:.72:-7 2:Eb6+G6+Bb6+Eb7/:.72:-12');
  return events;
}

// The 960 PPQ grid keeps sixteenths and triplets exact. Only explicit
// arpeggios spread the attacks. The left hand moves first on the last bar.
function perform(p,Project){
  const c=Project.clock(p),finger=new Map();
  const tick=(beat,ms=0)=>Math.round((ms?c.beat(c.seconds(beat)+ms/1000):beat)*ppq);
  const notes=[];
  for(const e of chart()){
    const {m,x,d,t,keys,w,part}=e;
    const a=at(m,x),isAnswer=part==='answer',repeat=m===5||m===7||m===9||m===13||m===15;
    const long=d>=2,fast=d<=.34;
    let fraction=isAnswer?(long ? .90 : d>=1 ? .86 : .79):long ? .94 : fast ? .84 : d===.75 ? .94 : .90;
    if(repeat&&part==='verse')fraction=x===3 ? .80 : x===2 ? .88 : .82;
    if(part==='nylon'&&d===.5)fraction=.89;
    if(e.join)fraction=.99;
    for(const [j,midiNote] of keys.entries()){
      let offset=0;
      if(e.rolled)offset=(m===84?(t===1?0:3)+j:j)*(m===84?13:t===2?12:10);
      const startTime=tick(a,offset)/ppq,endTime=tick(a+d*fraction)/ppq;
      let v=touch[m-1][t]+w;
      if(t===1){
        v+=midiNote<46?5:0;
        if(j)v-=j===keys.length-1?2:5;
      }else{
        if(j<keys.length-1)v-=j===0?5:8;
        if(part==='piano'&&midiNote>=62&&midiNote<=70)v-=3;
        if(isAnswer&&x%1!==0)v-=2;
        if(t===2&&midiNote>=75)v+=2;
        if(t===2&&m>=21&&m<=23)v-=2;
        if(t===0&&midiNote>=84)v-=3;
      }
      const velocity=Math.max(24,Math.min(v,100));
      const release=Math.round(velocity*.42+15+(1-fraction)*33);
      const n={startTime,endTime,midiNote,velocity,release};
      notes.push({t,n});
    }
  }
  for(const {t,n} of notes.sort((a,b)=>a.n.startTime-b.n.startTime||a.n.midiNote-b.n.midiNote)){
    const id=(t===2?'g':'p')+n.midiNote,old=finger.get(id);
    if(old){
      old.endTime=Math.min(old.endTime,tick(n.startTime,t===2?-26:-22)/ppq);
      if(old.endTime<=old.startTime)throw Error('Repetition '+id+' @'+n.startTime);
    }
    p.tracks[t].notes.push(n);
    finger.set(id,n);
  }
}
// Damper spans in beats. Avoid carrying the chromatic answers over a
// change of bass. Two separate piano channels share one physical pedal.
const pedal=[
  [1,0,1.96],[1,2,2.95],[2,0,1.81],[2,2,3.86],[3,0,1.79],[4,0,3.86],
  [5,0,1.79],[6,0,1.85],[7,0,1.78],[8,0,1.85],[8,2,3.85],[9,0,1.76],
  [10,0,1.69],[11,0,1.79],[11,2,3.69],[12,0,1.84],[12,2,3.64],
  [14,2,3.82],[16,2,3.82],[17,1,2.44],[18,0,1.87],[18,2,3.80],
  [19,2,3.42],[20,0,1.86],[20,2,2.96],
  [21,0,3.88],[22,0,3.84],[23,0,3.85],[24,0,3.75],[25,0,3.81],
  [26,0,1.92],[26,2,2.96],[27,0,1.90],[27,2,3.89],[28,0,1.76],
  [29,0,.7],[30,2,3.91],[31,0,.7],[32,2,3.91],[33,0,.7],[34,2,2.92],
  [35,0,1.74],[35,2,3.79],[37,0,1.91],[37,2,3.82],[38,0,1.87],[38,2,3.87],
  [39,0,1.85],[39,2,3.84],[41,2,3.76],[43,0,1.82],[44,2,3.81],
  [45,0,3.83],[46,0,3.89],[47,0,3.81],[48,0,3.77],[49,0,3.76],[50,0,1.89],
  [51,0,1.83],[51,2,3.79],[52,0,1.83],
  [53,0,3.86],[54,0,2.98],[55,0,3.76],[56,0,3.81],[57,0,1.87],[57,2,3.80],
  [58,0,1.88],[58,2,2.94],[59,0,1.80],[59,2,3.76],[60,2,2.91],
  [61,0,.73],[62,2,2.88],[63,0,.91],[64,2,2.78],[65,0,.98],[66,2,2.86],
  [67,0,1.41],[68,0,.92],[69,0,1.67],[69,2,3.73],[70,0,1.88],[70,2,3.90],
  [72,0,1.91],[72,2,2.93],[73,2,3.81],[75,0,1.90],[76,0,1.88],[76,2,3.87],
  [77,0,.7],[78,2,3.82],[79,0,3.86],[80,0,3.79],[81,0,3.77],[82,0,1.83],
  [83,0,1.86],[83,2,3.80],[84,0,2.90]
];
// A few held, single-string notes have a small finger vibrato that grows
// and subsides. A common MIDI bend affects the whole channel, so avoid
// adding it under the guitar's thumb notes and double stops.
function vibrato(t,clock){
  for(const [m,x,depth,cycles] of [[8,2,6,4],[24,2,7,4],[40,0,8,7],[48,2,6,4],[80,2,7,4],[84,0,5,6]]){
    const start=at(m,x),a=clock.seconds(start)+.22;
    const duration=cycles/4.82,count=cycles*7;
    for(let i=1;i<=count;i++){
      const u=i/count,beat=Math.round(clock.beat(a+u*duration)*ppq)/ppq;
      const cents=depth*Math.sin(Math.PI*u)**1.3*Math.sin(2*Math.PI*cycles*u);
      const value=i===count?0:Math.round(cents*8192/200);
      t.events.push({type:'bend',beat,value});
    }
  }
}
function automate(p,Project){
  const c=Project.clock(p);
  const shifted=(b,ms)=>Math.round(c.beat(c.seconds(b)+ms/1000)*ppq)/ppq;
  for(const [i,t] of p.tracks.entries()){
    const prev=new Map();
    function cc(number,value,beat=0){
      if(prev.get(number)===value)return;
      prev.set(number,value);t.events.push({type:'cc',number,value,beat});
    }
    cc(7,[99,106,104][i]);
    cc(10,[57,59,72][i]);
    for(const [j,row] of touch.entries()){
      const m=j+1,phrase=row[i]||57;
      const lead=phrase>65;
      const warm=m<=4||m>=77;
      const amount=i===1?108+(phrase-57)*.9:108+(phrase-69)*.39;
      cc(11,Math.round(amount),at(m));
      cc(74,(i===2?(lead?62:57):(lead?58:54))-(warm?3:0),at(m));
      cc(91,(i===2?32:36)+(warm?6:0),at(m));
      if(i!==2)cc(93,(i===1?9:16)+(lead?4:0),at(m));
    }
    if(i===2)vibrato(t,c);
    else for(const [m,a,b] of pedal){
      cc(64,127,shifted(at(m,a),43));
      cc(64,0,shifted(at(m,b),-23));
    }
    t.events.sort(Project.events.compare);
  }
}
function create(Project){
  const p={...Project.create(),title,key:'Eb',ppq,midiEnd:at(85),tracks:[
    Project.track('0:4',0,{name:'电钢琴右手',channel:0,color:'#b3a4e7',level:1.39,roomSend:.19,chorusSend:.075,
      tone:{attack:4,release:268,brightness:-1,resonance:0}}),
    Project.track('0:4',1,{name:'电钢琴左手',channel:1,color:'#899cd5',level:1.46,roomSend:.15,chorusSend:.04,
      tone:{attack:5,release:221,brightness:-2,resonance:0}}),
    Project.track('0:24',2,{name:'尼龙弦吉他',channel:2,color:'#dfa471',level:1.60,roomSend:.20,
      tone:{attack:2,release:185,brightness:-2,resonance:0}})
  ]};
  conduct(p);
  perform(p,Project);
  automate(p,Project);
  Project.events.compile(p);
  return p;
}
module.exports={title,at,create,chart};
