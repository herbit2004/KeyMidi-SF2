'use strict';
// Vincent Youmans, Tea For Two, from No, No, Nanette.
// Harms, New York, 1924, plate 7076-4, pp. 3–6. Levy Collection 214.012.
// Instrumental duo. No lyrics, recording, external MIDI, or later arrangement.
const title='鸳鸯茶',ppq=960;
const at=(m,q=0)=>(m-1)*4+q;
const sections=[
  [1,'中板引子'],[3,'主歌 · 上句'],[11,'主歌 · 下句'],
  [19,'A · 钢琴主题'],[27,'B · C 大调'],[35,'A′ · 回声'],[43,'C · 第一结尾'],
  [51,'A · 贝斯主题'],[59,'B · 钢琴变奏'],[67,'A′ · 轮奏'],[75,'C · 合奏'],
  [83,'尾句'],[87,'尾声']
];
// Quarter-note tempo at beats one and three, length of the long eighth
// in ticks, then the local peak for melody, piano shells and pizzicato.
// Give each sentence its own arc. The clock and the swing grid are shared.
const plan=[
  [80,85,533,66,55,61],[84,75,528,69,56,64],
  [96,98,555,74,54,69],[99,99,556,77,56,68],[100,98,557,75,54,68],[97,93,552,71,52,66],
  [97,99,558,72,52,68],[99,101,562,76,53,70],[101,99,561,77,55,71],[97,93,557,70,53,68],
  [98,101,559,76,55,69],[101,103,562,78,55,71],[102,100,560,74,52,69],[99,95,558,72,50,67],
  [99,101,562,74,54,70],[102,103,564,77,56,72],[103,101,562,78,56,73],[99,97,562,74,55,71],
  // Refrain. Two beats to the bar at first, then walking quarters.
  [102,104,570,80,57,73],[104,105,572,79,55,72],[105,105,574,77,55,70],[105,103,571,75,53,70],
  [104,106,573,81,57,74],[106,106,572,83,58,75],[105,104,569,82,57,73],[103,101,567,76,54,72],
  [105,106,566,81,55,72],[107,108,568,82,56,73],[108,108,568,79,54,72],[107,106,566,78,53,72],
  [107,109,569,82,57,75],[109,108,566,84,57,76],[107,106,564,84,56,74],[104,101,562,76,53,72],
  [104,106,570,79,56,73],[106,107,571,80,56,74],[107,107,572,78,55,72],[106,105,570,76,54,72],
  [106,108,568,82,58,74],[108,108,567,84,58,76],[107,105,567,85,57,75],[104,103,565,77,54,72],
  [106,108,570,84,58,74],[108,108,570,83,57,75],[108,107,571,81,56,74],[106,105,569,80,56,73],
  [105,104,566,77,53,72],[104,102,563,74,52,70],[101,100,558,72,52,69],[100,98,558,70,51,70],
  // Second time. Bass plays across the changes. Thin out the piano.
  [101,102,565,67,50,82],[103,104,566,68,51,84],[105,105,569,69,51,82],[104,103,568,67,50,80],
  [104,106,568,70,52,85],[106,107,567,69,52,86],[106,105,565,70,51,85],[104,103,563,71,52,80],
  [106,108,566,81,55,74],[108,109,567,84,57,75],[109,110,570,81,54,74],[110,108,569,79,53,73],
  [109,111,567,84,57,76],[111,110,565,86,57,76],[109,107,565,84,56,75],[106,104,563,77,53,72],
  [106,108,570,81,55,73],[108,109,568,83,55,75],[108,107,569,70,52,84],[107,106,566,68,50,82],
  [107,109,568,84,57,75],[109,108,567,82,56,74],[107,106,566,73,52,85],[106,104,563,72,51,81],
  [106,108,566,85,58,74],[109,109,567,84,56,75],[109,108,565,82,56,75],[107,106,564,81,55,74],
  [105,103,561,78,53,73],[102,100,559,77,53,71],[99,96,554,75,52,71],[95,91,550,69,49,65],
  // Short tag and a real release after the final tonic.
  [95,98,561,71,50,68],[98,99,562,73,52,69],[99,97,558,68,48,77],[95,88,551,66,47,72],
  [87,76,537,67,48,65],[69,66,525,63,44,58]
];
function conduct(p){
  if(plan.length!==88)throw Error('Incomplete chart');
  p.bpm=plan[0][0];
  let last=p.bpm;
  for(const [i,[a,b]] of plan.entries()){
    const next=plan[i+1]?.[0]??b;
    const breath=sections.some(([m])=>m===i+2);
    const q=[a,Math.round((a+b)/2),b,breath?b:Math.round((b+next)/2)];
    q.forEach((bpm,x)=>{
      if(bpm!==last)p.tempos.push({beat:at(i+1,x),bpm});
      last=bpm;
    });
  }
  p.sections=sections.map(([m,name],i)=>({name,start:at(m),end:at(sections[i+1]?.[0]??89)}));
  p.markers=p.sections.map(s=>({type:6,text:s.name,beat:s.start}));
  for(const t of p.tracks)t.clips=p.sections.map(s=>({...s}));
}
function note(name){
  const [,letter,alt,oct]=/^([A-G])([b#]?)(\d)$/.exec(name)||[];
  if(!letter)throw Error('Pitch '+name);
  return (1+Number(oct))*12+'C D EF G A B'.indexOf(letter)+({b:-1,'':0,'#':1})[alt];
}
function grid(m,q){
  const beat=at(m,q),i=Math.floor(beat),x=beat-i;
  const long=plan[Math.min(plan.length-1,Math.floor(i/4))][2];
  return i*ppq+Math.round(x<=.5?2*x*long:long+2*(x-.5)*(ppq-long));
}
function chart(){
  const attacks=[];
  // A token has a pitch or chord, an optional length in quarters and a
  // local weight. > leads a phrase, * detaches, ~ joins, / rolls upwards.
  function put(t,m,x,token,d,w=0,part){
    if(token==='-')return;
    const keys=token.replace(/[>*~/]/g,'').split('+').map(note);
    if(x<0||x>=4||d<=0||!Number.isFinite(w))throw Error('Time m.'+m+' '+x+' '+token);
    if(t===2&&keys.length!==1)throw Error('Bass double stop m.'+m);
    if(keys.some((k,i)=>k<(t===2?28:21)||k>(t===2?60:108)||i&&k<=keys[i-1]))throw Error('Voicing m.'+m+' '+token);
    attacks.push({t,m,x,d,keys,w,part,lead:token.includes('>'),short:token.includes('*'),
      joined:token.includes('~'),roll:token.includes('/')});
  }
  function line(t,part){
    return (m,stream,start=0)=>{
      let x=start;
      for(const word of stream.trim().split(/\s+/)){
        const [name,d=1,w=0]=word.split(':');
        put(t,m,x,name,+d,+w,part);
        x+=+d;
      }
      return x;
    };
  }
  const P=line(0,'solo'),B=line(2,'bass'),F=line(0,'fill');
  function C(m,stream){
    for(const word of stream.trim().split(/\s+/)){
      const [x,name,d=1,w=0]=word.split(':');
      put(1,m,+x,name,+d,+w,'comp');
    }
  }
  const sung=(m,name,notes,lengths,weights)=>{
    const tokens=notes.split(' ');
    if(tokens.length!==lengths.length||tokens.length!==weights.length)throw Error('Line m.'+m);
    let x=0;
    for(const [i,k] of tokens.entries()){
      put(0,m,x,k,lengths[i],weights[i],name);
      x+=lengths[i];
    }
  };
  // Plate 7076-4, p. 3. Keep the two-bar piano breath and all sixteen
  // measures of the verse, once. Short inner replies replace the words.
  P(1,'- Eb4:1:-5 C5~ A4:1:-3');
  C(1,'0:Eb3+Bb3:3.72 2:G3+C4:1.65');
  P(2,'Bb4~:1:-2 F5*:1:1 Eb5~ Bb4:1:-5');
  C(2,'0:G3+C4+Eb4:.82 1:A3+C4+Gb4:.86 2:G3+Db4+F4:1.55');
  B(2,'Eb2:1:-4',3);
  const verse=(m,s,w)=>sung(m,'verse',s,[1,.5,.5,.5,.5,.5,.5],w);
  const v1='Eb5 Db5 C5 Bb4 Ab4 - Bb4',v2='C5 Bb4 Ab4 Bb4 C5 - Db5';
  const call=[0,-4,-3,-5,-8,0,-6],answer=[1,-5,-7,-4,-1,0,-3];
  verse(3,v1,call);verse(4,v2,answer);verse(5,v1,[0,-3,-1,-4,-7,0,-2]);
  sung(6,'verse','C5',[3],[0]);
  verse(7,'C5 Bb4 Ab4 G4 F4 - G4',call);
  verse(8,'Ab4 G4 F4 G4 Ab4 - Bb4',answer);
  verse(9,'C5 Bb4 Ab4 G4 F4 - G4',[1,-2,0,-4,-7,0,-5]);
  sung(10,'verse','Ab4',[3],[-2]);
  sung(11,'verse','F4 G4 Ab4 Bb4 C5 Db5',[1,.5,.5,.5,.5,1],[-6,-5,-3,0,-2,2]);
  sung(12,'verse','Eb5 - Eb5 Db5 C5 Bb4',[.5,.5,1.5,.5,.5,.5],[2,0,-1,-6,-4,-8]);
  // p. 4. Let the answer end before the piano pickup into the refrain.
  sung(13,'verse','Db5 - Db5 C5 Bb4 Ab4',[.5,.5,1.5,.5,.5,.5],[1,0,-1,-5,-3,-6]);
  sung(14,'verse','C5',[3],[1]);
  verse(15,v1,call);verse(16,v2,answer);verse(17,v1,[2,-3,-1,-6,-8,0,-4]);
  sung(18,'verse','Ab4',[1],[-1]);
  B(3,'Ab2:2 Eb2:2'); C(3,'.5:G3+C4+Eb4:1.22 2.5:F3+Bb3+Db4:.65');
  B(4,'Ab2:1.5 C3:.5 Eb3 G2:1:-5'); C(4,'0:C4+Eb4:1.3 1.5:Bb3+Db4:.38 3:G3+Db4+F4:.72');
  B(5,'Ab2:2 C3:1.5 B2:.5:-5'); C(5,'.5:G3+Bb3+C4:1.2 2:Ab3+C4+Eb4:.75');
  B(6,'Bb2:2 Eb2:1.5 E2:.5:-4'); C(6,'0:Ab3+Db4+F4:1.82 2:G3+Db4+E4:.9 3.5:Gb3+C4:.35');
  F(6,'G4:.5 Ab4:.5 Bb4:.5',2.5);
  B(7,'F2:2 C3:2'); C(7,'0:Ab3+C4+Eb4:1.35 2:A3+C4:.75 3.5:Ab3+C4:.35');
  B(8,'F2:1.5 G2:.5 Ab2 A2:1:-4'); C(8,'.5:Ab3+Eb4:.9 2.5:C4+Eb4:1.23');
  B(9,'Bb2:2 Eb2:2'); C(9,'0:Ab3+Db4:1.67 2:G3+Db4:.73 3:Gb3+C4:.6');
  B(10,'F2:1.5 Ab2:.5 C3 E2:1:-4'); C(10,'0:Ab3+C4+Eb4:1.8 2:G3+C4+Eb4:.7');
  F(10,'C5*:1:-3 Ab4:.5 G4:.5',2);
  B(11,'F2 C3 A2 C3:.5:-4 B2:.5:-6'); C(11,'0:Ab3+C4:1.5 1.5:Ab3+C4:.42 2.5:C4+Eb4+F4:1.15');
  B(12,'Bb2:2 Eb2:2'); C(12,'0:Ab3+Db4+F4:.6 1:Ab3+Db4:1.32 2.5:G3+Db4+F4:.8');
  B(13,'Db2:2 Eb2:1.5 D2:.5:-3'); C(13,'0:F3+C4+Eb4:.42 1:F3+B3+Eb4:1.25 2.5:G3+Db4:.85');
  B(14,'C2:1.5 G2:.5 Bb2 A2:1:-4'); C(14,'0:Bb3+E4+G4:1.64 2:A3+Eb4:.72');
  F(14,'G4:.5 A4:.5 Bb4:.5 C5:.5',2);
  B(15,'Ab2 C3 Eb3:1.5 D3:.5:-4'); C(15,'.5:G3+C4+Eb4:.85 2:Ab3+Db4+F4:.74');
  B(16,'Db3 C3 B2 Bb2'); C(16,'0:F3+Ab3+C4:1.35 1.5:Eb3+Ab3+C4:.42 2.5:Ab3+Db4+F4:.75');
  B(17,'Ab2:2 Eb2 G2:1:-3'); C(17,'.5:G3+C4:1.14 2:G3+Db4+F4:1.1');
  B(18,'Ab2 Db2 D2 Eb2'); C(18,'0:C4+Eb4:.77 1:Ab3+C4+F4:.72 2:A3+C4+F#4:.72 3:G3+Db4+F4:.75');
  F(18,'Eb5:.5 C5:.5 Bb4:.5',2.5);

  // Refrain, pp. 4–6. Keep the printed dotted figure in both A's. In B
  // the short pickups are sixteenths. Do not flatten them into swing eighths.
  const head=(m,s,w)=>sung(m,'head',s,[1.5,.5,1.5,.5],w);
  const A1='Ab4 F4 G4 F4',A2='Ab4 F4 G4 Eb4',A3='G4 Eb4 F4 Eb4';
  for(const m of [19,35]){
    head(m,A1,[1,-7,-2,-6]);head(m+1,A2,[1,-6,-3,-7]);
    head(m+2,A3,[0,-5,-3,-6]);head(m+3,A3,[-3,-7,-1,-5]);
    head(m+4,A1,[2,-5,0,-6]);head(m+5,A2,[1,-4,-1,-5]);
    sung(m+6,'head',m===19?'C5':'Eb5',[m===19?5:6],[1]);
  }
  B(19,'Bb2:2 Eb2:2'); C(19,'1:Ab3+Db4:.68 3:G3+Db4:.66');
  B(20,'Bb2:1.5 F2:.5 Eb2 Db2:1:-3'); C(20,'.5:F3+Ab3+Db4:.9 2.5:G3+C4:.79');
  B(21,'Ab2:2 Eb2:1.5 G2:.5:-5'); C(21,'0:Ab3+C4:1.18 2:C4:.68 3:F3+Bb3:.53');
  B(22,'Ab2 C3 F2 A2:1:-3'); C(22,'1:G3+C4:.68 2.5:A3+C4:.92');
  B(23,'Bb2:2 Eb2:2'); C(23,'.5:Ab3+Db4:1.23 2:G3+Db4:.71 3.5:G3+Db4:.38');
  B(24,'Bb2 D2 Eb2 G2'); C(24,'1:F3+Ab3+Db4:.69 2.5:G3+C4+Db4:.82');
  B(25,'Ab2:2 Eb2:1.5 G2:.5:-2'); C(25,'0:G3+C4+Eb4:1.58 2.5:Ab3+Db4+F4:.94');
  F(25,'-:.5 Eb5:.5 Ab5:1:1 F5:.5 Eb5:.5',1);
  B(26,'Ab2 C3 Bb2 A2:.5:-3 Db3:.5:-4'); C(26,'0:G3+C4+Eb4:1.47 2:F3+A3+Eb4:1.48');
  F(26,'C6:.5 Ab5:.5 F5:.5 Eb5:.5 C5*:.5',1.5);
  const B1='C5 C5 A4 B4 B4 A4',B2='C5 C5 A4 B4 B4 G4',B3='B4 B4 G4 A4 A4 G4';
  const bridge=(m,s,w)=>sung(m,'head',s,[1,.75,.25,1,.75,.25],w);
  bridge(27,B1,[1,-3,-8,0,-3,-7]);bridge(28,B2,[2,-2,-7,-1,-4,-9]);
  bridge(29,B3,[0,-4,-8,-2,-5,-8]);bridge(30,B3,[-2,-6,-9,1,-3,-6]);
  bridge(31,B1,[2,-1,-7,0,-4,-7]);
  sung(32,'head','C5 C5 A4 B4 B4',[1,.5,.5,1,1],[2,-2,-7,1,3]);
  sung(33,'head','E5',[4],[2]);sung(34,'head','Eb5',[2],[-2]);
  B(27,'D2 A2 G2 B2'); C(27,'0:C4+F4:.72 1.5:C4+E4:.43 2:F3+B3+E4:.79');
  B(28,'D3 A2 G2 Db2'); C(28,'.5:C4+F4:.81 2:B3+F4:1.3 3.5:Bb3+F4:.4');
  B(29,'C2 G2 A2 E2'); C(29,'0:B3+E4:.94 1.5:B3+E4:.41 3:C4+G4:.67');
  B(30,'C2 E2 G2 Db2'); C(30,'.5:B3+E4:1.17 2.5:B3+F4:.77');
  B(31,'D2 F2 G2 B2'); C(31,'0:A3+C4+F4:1.31 2:B3+F4:.72 3.5:B3+E4:.39');
  B(32,'D3 A2 G2 B2'); C(32,'1:C4+F4:.68 2:B3+F4:.63 3:B3+Eb4+F4:.79');
  B(33,'C3 G2 E2 D2'); C(33,'0:B3+E4+G4:1.83 2.5:A3+C4+E4:.85');
  F(33,'B4:.5 G4:.5 E4:.5',2.5);
  B(34,'Eb2 Gb2 G2 A2:1:-4'); C(34,'0:Db4+Gb4+Bb4:1.75 2:Db4+F4+G4:1.26');
  F(34,'Gb5:.5 F5:.5 Eb5:.5 Bb4:.5',2);
  // A' keeps the voice near middle C. The bass line climbs to F under
  // the six-beat E-flat and changes harmony before it releases.
  B(35,'Bb2:1.5 F2:.5 Eb2 Db2'); C(35,'0:F3+Ab3+Db4:.91 1.5:Ab3+Db4:.43 3:G3+C4:.72');
  B(36,'Bb1 F2 Eb2 G2'); C(36,'1:Ab3+Db4:.64 2.5:G3+Db4:1.17');
  B(37,'Ab2:2 C3:1.5 B2:.5:-4'); C(37,'.5:Eb3+Ab3+C4:1.22 2.5:G3+C4:.86');
  B(38,'Ab2 C3 F2 A2'); C(38,'0:G3+C4:.83 1.5:G3+C4:.38 3:A3+C4:.73');
  B(39,'Bb2:2 Eb2 F2'); C(39,'1:Ab3+Db4:.69 2.5:G3+Db4:.84');
  B(40,'Bb2 A2 Ab2 G2'); C(40,'0:F3+Ab3+Db4:1.35 2:F3+C4:.71 3:G3+Db4:.7');
  B(41,'F2 C3 Ab2 C3'); C(41,'0:Ab3+C4+G4:1.67 2:Bb3+C4+F4:1.38');
  F(41,'Ab4:.5 C5:.5 Db5*:1:-3',2);
  B(42,'F2 A2 C3 E2'); C(42,'0:A3+C4+Eb4:1.35 1.5:Ab3+C4+Eb4:.43 3:F3+A3+Eb4:.76');
  F(42,'C5:.5 Ab4:.5 G4:.5 F4:.5',2);
  head(43,'F5 F5 Eb5 Eb5',[2,-4,0,-5]);head(44,'Db5 Db5 C5 C5',[1,-4,-2,-5]);
  head(45,'Eb5 Eb5 Db5 Db5',[2,-3,0,-5]);head(46,'C5 C5 Bb4 Bb4',[0,-5,-2,-6]);
  head(47,A1,[1,-6,-2,-7]);head(48,'Ab4 F4 G4 C5',[0,-6,-2,2]);
  sung(49,'head','Ab4',[1],[-2]);
  B(43,'F2 Ab2 Bb2 Db3'); C(43,'.5:Ab3+C4+F4:.85 2:Ab3+Db4+F4:1.33');
  B(44,'Eb2 G2 Ab2 C3'); C(44,'0:G3+Db4+F4:.82 1.5:G3+Db4:.37 3:G3+C4+Eb4:.67');
  B(45,'Db3 C3 Bb2 A2'); C(45,'1:F3+Ab3+C4:.64 2.5:F3+Ab3+Db4:.89');
  B(46,'Ab2 G2 F2 E2'); C(46,'.5:Ab3+C4+Eb4:1.17 2.5:A3+Eb4:.68');
  B(47,'F2 C3 F2 A2'); C(47,'0:Ab3+C4+Eb4:1.13 2:A3+C4+E4:1.29');
  B(48,'Bb2:2 Eb2:2'); C(48,'1:Ab3+Db4:.77 2.5:G3+Db4:.87');
  B(49,'Ab2:2 C3 B2:1:-3'); C(49,'0:G3+C4+Eb4:.85 1.5:C4+F4+Ab4:.47 3:Eb4+Ab4:.42');
  F(49,'G5*:1 F5:.5 C5:.5 Bb4:.5 Ab4:.5',1);
  B(50,'Bb2:1.5 F2:.5 Eb2 G2:1:-5'); C(50,'0:Ab3+Db4:.99 1.5:Ab3+C4:.45 2:G3+Db4+F4:.43 3:G3+Db4+E4:.76');
  F(50,'F4:1:-3 G4:.5 Gb4:.5 F4*:.5',.5);

  // Second refrain. Play the first A on the D and G strings, two octaves
  // below the vocal line. The piano supplies the low guide tones and waits
  // for the sustained notes to answer, leaving the pickups to the bass.
  const S=line(2,'bassSolo');
  S(51,'Ab2>:1.5 F2:.5 G2:1.5 F2:.5');
  C(51,'0:Db4+F4+Bb4:1.22 2:G3+Db4+F4:.95'); F(51,'C5:.5 Bb4*:.5',2.5);
  S(52,'Ab2:1 F2:.5 F#2:.5 G2~:1.5 Eb2:.5');
  C(52,'.5:Ab3+Db4+F4:.73 2:G3+Db4+F4:1.56'); F(52,'Bb4:.5 Ab4:.5 G4:.5',.5);
  S(53,'G2>:1.5 Eb2:.5 F2:1.5 Eb2:.5');
  C(53,'0:Ab3+C4+Eb4:1.48 2.5:C4+Eb4+G4:.7'); F(53,'Eb5*:.5 C5:.5',1);
  S(54,'G2:1 Eb2:.5 C2:.5 F2:1 Ab2:.5 A2:.5');
  C(54,'.5:C4+Eb4+Bb4:1.12 2:A3+Eb4+G4:.94'); F(54,'C5*:1',2.5);
  S(55,'Ab2>:1.5 F2:.5 G2:1 F2:.5 Db2:.5');
  C(55,'0:Db4+F4+Bb4:1.26 2:G3+Db4+F4:1.44'); F(55,'Db5:.5 C5:.5 Bb4:.5',.5);
  S(56,'Ab2:1.5 F2:.5 G2:1 Bb2:.5 B2:.5');
  C(56,'1:Ab3+Db4+F4:.85 2.5:G3+C4+E4:.78'); F(56,'Bb4*:1 G4*:.5',1);
  S(57,'C3>:2.5 Bb2:.5 G2:.5 Eb2:.5');
  C(57,'0:C4+Eb4+G4:1.42 2.5:Eb4+Ab4:.9'); F(57,'C5:.5 Eb5:.5 F5:.5 G5*:.5',.5);
  S(58,'Ab2:1.5 C3:.5 Bb2 A2:.5 Eb2:.5:-5');
  C(58,'0:Ab3+Eb4+G4:1.31 2:Gb3+C4+Eb4:.94'); F(58,'F5:.5 Eb5:.5 C5~:1',2);
  // Piano answers in C. The 1924 bridge's sixteenth pickup reappears at
  // 60 and 62. A longer line then carries the alteration into E-natural.
  P(59,'-:.5 A4:.5 C5 E5:.5 D5:.5 B4:.75 A4:.25');
  C(59,'0:C4+F4:.89 1.5:C4+E4:.4 2.5:B3+F4:.73'); B(59,'D2 F2 G2 B2');
  P(60,'C5*:1 C5:.75 A4:.25 B4:.5 D5:.5 G5~:1');
  C(60,'.5:F3+C4+E4:1.15 2:F3+B3+D4:.79 3.5:B3+E4:.34'); B(60,'D3 E3 D3 Db3:1:-4');
  P(61,'E5:.5 D5:.5 B4~:1.5 G4:.5 A4*:.5 -:.5');
  C(61,'0:E3+B3+D4:.92 2.5:C4+E4:.82'); B(61,'C3 G2 A2 E2');
  P(62,'-:.5 G4:.5 B4:.75 G4:.25 A4:1.5 G4:.5');
  C(62,'.5:G3+B3+E4:1.26 2.5:F3+B3+D4:.89'); B(62,'C2 E2 G2 C#2');
  P(63,'C5:.5 D5:.5 E5*:1 A5:.5 G5:.5 E5:.5 D5:.5');
  C(63,'0:C4+F4:.93 1.5:C4+F4:.39 3:B3+F4:.68'); B(63,'D2 A2 G2 B2');
  P(64,'C5:1 A4:.5 C5:.5 B4:.5 D5:.5 F5:.75 F#5:.25');
  C(64,'.5:A3+C4+F4:.8 2:B3+F4:.68 3.5:B3+Eb4:.37'); B(64,'D3 F3 D3 B2');
  P(65,'G5*:1 E5~:1.5 D5:.5 B4:.5 C5:.5');
  C(65,'0:B3+E4+G4:1.28 2.5:A3+E4:.85'); B(65,'C3 B2 A2 G2');
  P(66,'Eb5~:2 -:.5 Gb4:.5 G4:.5 Bb4:.5');
  C(66,'.5:Db4+Gb4+Bb4:.95 2:G3+Db4+F4:.93'); B(66,'Eb2 Bb2 G2 A2');
  // Two-bar trades. End each exchange with a pickup for the next player.
  P(67,'Ab4>:1.5 F4:.5 G4:.5 Bb4:.5 C5:.5 Db5:.5');
  C(67,'0:F3+Ab3+Db4:1.05 2:G3+C4:.78'); B(67,'Bb2:2 Eb2:1.5 A2:.5:-4');
  P(68,'Ab4:1 F4:.5 G4~:1.5 Eb4*:.5 -:.5');
  C(68,'.5:Ab3+Db4:.86 2.5:G3+C4:.83'); B(68,'Bb2 D2 Eb2 F2');
  S(69,'G2>:1.5 Eb2:.5 F2~:1.5 Eb2:.5');
  C(69,'0:Ab3+C4+Eb4:1.33 2:C4+Eb4+G4:.91'); F(69,'C5:.5 Bb4*:1',.5);
  S(70,'G2:1 Eb2:.5 Bb2:.5 C3:.5 Ab2:.5 F2:.5 Eb2:.5');
  C(70,'.5:G3+C4+Eb4:1.18 2.5:A3+C4+Eb4:.81'); F(70,'F4:.5 G4:.5',3);
  P(71,'Ab4:1.5 F4:.5 G4~:1 C5:.5 Bb4:.5');
  C(71,'1:Ab3+Db4:.68 2.5:G3+Db4:.81'); B(71,'Bb2 Ab2 G2 Eb2');
  P(72,'Ab4:.5 C5:.5 Eb5:.75 Db5:.25 Bb4:1 Eb4*:.5 -:.5');
  C(72,'.5:Ab3+Db4+F4:1.25 2:G3+Db4:.8'); B(72,'Bb1 F2 Eb2 G2');
  S(73,'Eb3>:2 C3:.5 Ab2:.5 F2:1');
  C(73,'0:Ab3+C4+G4:1.72 2.5:C4+Eb4:.75'); F(73,'G5:.5 Eb5:.5 C5*:1',1);
  S(74,'Eb3*:1 C3:.5 A2:.5 G2 A2:.5 C3:.5');
  C(74,'0:A3+C4+Eb4:.85 1.5:C4+Eb4:.39 3:A3+Eb4+G4:.65'); F(74,'Ab4:.5 C5:.5 Eb5:.5',2.5);
  // Rejoin. A spare lower answer beneath the line, a final diminuendo
  // and the longer second ending instead of another turnaround.
  P(75,'F5>:1.5 F5:.5 Eb5:1.5 Eb5:.5');
  C(75,'0:Ab3+Eb4+G4:1.22 1.5:C4+F4:.39 2.5:Ab3+Db4+F4:1.11'); B(75,'F2 C3 Bb2 D3');
  P(76,'Db5:1.5 Db5:.5 C5:1 Bb4:.5 C5:.5');
  C(76,'.5:G3+Db4+F4:.94 2:G3+C4+Eb4:.77'); B(76,'Eb3 G2 Ab2 C3');
  P(77,'Eb5~:1.5 Eb5:.5 Db5:1.5 C5:.5');
  C(77,'0:F3+C4+Eb4:1.55 2.5:F3+Ab3+Db4:.84'); B(77,'Db3 C3 Bb2 A2');
  P(78,'C5:.5 Eb5:.5 C5 Bb4:1.5 Bb4:.5');
  C(78,'1:G3+C4+Eb4:.69 2.5:A3+Eb4:.82'); B(78,'Ab2 G2 F2 E2');
  P(79,'Ab4:1.5 F4:.5 G4:1.5 F4:.5');
  C(79,'0:Ab3+C4+Eb4:1.2 2:A3+C4:.92 3:C4+Eb4:.68'); B(79,'F2:2 F2 A2');
  P(80,'Ab4:1.5 F4:.5 G4:1.5 C5:.5');
  C(80,'1:Ab3+Db4:.69 2.5:G3+Db4:.8'); B(80,'Bb2:2 Eb2:1.5 G2:.5:-4');
  sung(81,'ending','Ab4',[6.5],[0]);
  C(81,'0:C4+Eb4:1.42 2:C4+F4:.98 3:B3+Eb4:.76'); B(81,'Ab2:2 C3 B2:1:-3');
  F(81,'Eb5:.5 F5:1.5 Eb5:.5',1.5);
  C(82,'0:C4+Eb4~:1.58 2:C4+Eb4:.47'); B(82,'Bb2:1.5 Eb2:.5 Ab2*:1');
  // Let the two voices finish one another's last phrase.
  P(83,'Ab4~:1.5 F4:.5 G4:1.5 F4:.5');
  C(83,'1:Ab3+Db4:.68 3:G3+Db4:.64'); B(83,'Bb2:2 Eb2:2');
  P(84,'Ab4:1.5 F4:.5 G4~:1.5 Eb4:.5');
  C(84,'.5:Ab3+Db4:.92 2:G3+Db4:1.17'); B(84,'Bb2:1.5 F2:.5 Eb2 G2');
  S(85,'G2:1.5 Eb2:.5 F2:1.5 Eb2:.5');
  C(85,'0:C4+Eb4+G4:1.54 2.5:C4+Eb4+Ab4:.84'); F(85,'C5:.5 Bb4*:.5',1);
  S(86,'G2:1 Eb2:.5 F2:.5 G2~:1 Eb2:1:-4');
  C(86,'.5:Ab3+Db4+F4:1.18 2:G3+Db4:.94 3:G3+Db4+E4:.76'); F(86,'F4:.5 G4~:1 C5:.5',2);
  P(87,'Ab4:2.6 -:.4 Eb5:.5 F5:.5');
  C(87,'0:C4+Eb4:1.6 2:Gb3+C4+Eb4:.86'); B(87,'Ab2:2 Gb2:1.5 G2:.5:-5');
  P(88,'Bb4+C5+Ab5/:3.8');
  C(88,'0:Ab3+C4+Eb4+F4/:3.7'); B(88,'Ab1~:3.45');
  return attacks;
}

// The two instruments share the same eighth-note subdivision. Phrase
// weight, note lengths and silence shape the groove without time jitter.
const bassLead=m=>(m>=51&&m<=58)||(m>=69&&m<=70)||(m>=73&&m<=74)||(m>=85&&m<=86);
function touch(e,i){
  const {t,m,x,d,part,keys,lead,joined,short}=e;
  const top=keys.length-1,off=x%1!==0;
  let v=plan[m-1][3+t]+e.w+(lead?3:0);
  let gate=joined?.99:short?.52:.88;
  if(t===2){
    const sings=part==='bassSolo';
    const accent=sings?[1,-1,0,-2]:[2,-3,0,-3];
    v+=off?(d<1?-6:-3):accent[x];
    if(sings)v+=3;
    if(!joined&&!short){
      if(sings)gate=d>=1.5?.95:d===1?.86:.89;
      else gate=d>1?.77:off?.78:x===3?.79:.83;
    }
  }else if(t===1){
    // Inner voices sit back. Give the top of long harmonies a little air.
    v+=(i===top?0:i?-7:-4)+(off?-2:x===0?2:0);
    if(bassLead(m))v-=keys[i]<60?7:5;
    if(!joined&&!short)gate=d>=1?.90:d>.5?.83:.75;
  }else{
    if(part==='fill')v-=bassLead(m)?11:8;
    if(part==='solo'||part==='fill')v+=off?(d<.5?-7:-3):x===0?1:x===3?-3:0;
    if(i<top)v-=i?8:5;
    if(!joined&&!short){
      if(d>=3)gate=.98;
      else if(part==='fill')gate=off?.82:.77;
      else if(d>=1)gate=d===1.5?.90:.87;
      else gate=d<.5?.85:.89;
    }
  }
  return {v,gate};
}
function perform(p,Project){
  const keys=new Map(),c=Project.clock(p);
  const move=(tick,ms)=>Math.round(c.beat(c.seconds(tick/ppq)+ms/1000)*ppq);
  for(const e of chart().sort((a,b)=>a.m-b.m||a.x-b.x)){
    const begin=grid(e.m,e.x),span=grid(e.m,e.x+e.d)-begin;
    for(const [i,midiNote] of e.keys.entries()){
      const {v:velocity,gate}=touch(e,i);
      const tick=e.roll?move(begin,(e.t===0?4+i:i)*6):begin;
      const startTime=tick/ppq,endTime=(begin+Math.round(span*gate))/ppq;
      const release=Math.round(velocity*.44+14+(1-gate)*28);
      const id=e.t===2?'bass':midiNote,old=keys.get(id);
      if(old){
        const gap=e.t===2?25:23;
        old.endTime=Math.min(old.endTime,move(tick,-gap)/ppq);
        if(old.endTime<=old.startTime)throw Error('Attack conflict at '+e.m+' '+id);
      }
      const n={startTime,endTime,midiNote,velocity,release};
      keys.set(id,n);
      p.tracks[e.t].notes.push(n);
    }
  }
}
// Lift the dampers before each change and leave much of the comping dry.
// Both hands work the same pedal. The bass always has an independent decay.
const damper=[
  [1,0,1.87],[1,2,3.84],[2,2,3.72],
  [6,0,1.90],[10,0,1.86],[12,1,2.36],[13,1,2.36],[14,0,1.92],
  [21,0,1.45],[25,0,1.77],[25,2.5,3.86],[26,0,1.66],[27,0,.94],
  [33,0,1.92],[34,0,1.91],[35,0,1.32],[41,0,1.87],[42,0,1.40],
  [43,2,3.42],[47,0,1.36],[49,0,.96],[51,0,1.33],[53,0,1.78],
  [55,0,1.45],[57,0,1.75],[58,0,1.58],[61,0,.98],[65,0,1.42],
  [66,0,1.66],[69,0,1.46],[73,0,1.77],[75,0,1.36],[77,0,1.45],
  [79,0,1.43],[81,0,1.75],[82,0,1.79],[85,0,1.68],[87,0,1.86],
  [87,2,3.81],[88,0,3.69]
];
function automate(p,Project){
  const c=Project.clock(p);
  const move=(point,ms)=>Math.round(c.beat(c.seconds(point)+ms/1000)*ppq)/ppq;
  for(const [i,t] of p.tracks.entries()){
    const prev=new Map(),bass=i===2;
    const cc=(number,value,beat=0)=>{
      if(prev.get(number)===value)return;
      t.events.push({type:'cc',beat,number,value});
      prev.set(number,value);
    };
    cc(7,[121,119,107][i]);
    cc(10,[66,61,64][i]);
    for(const [j,[,,,melody,shells,pizz]] of plan.entries()){
      const m=j+1;
      const trade=bassLead(m);
      const sustain=m<3||m===25||m===33||m===41||m===81||m>=87;
      const val=[112+(melody-78)*.36,107+(shells-54)*.55,106+(pizz-72)*.44][i];
      cc(11,Math.round(val+(trade?(bass?6:-5):0)),at(m));
      cc(74,bass?(trade?58:54):(sustain?53:trade?55:m>=19?59:56)-i*2,at(m));
      cc(91,bass?9:(sustain?47:trade?34:39),at(m));
    }
    if(!bass)for(const [m,a,b] of damper){
      cc(64,127,move(grid(m,a)/ppq,49));
      cc(64,0,move(grid(m,b)/ppq,-36));
    }
    t.events.sort(Project.events.compare);
  }
}
function create(Project){
  const p={...Project.create(),title,key:'Ab',ppq,midiEnd:at(89),tracks:[
    Project.track('0:0',0,{name:'钢琴右手',channel:0,color:'#e6ad72',level:1.76,roomSend:.18}),
    Project.track('0:0',1,{name:'钢琴左手',channel:1,color:'#8fc6de',level:1.61,roomSend:.17}),
    Project.track('0:32',2,{name:'原声贝斯',channel:2,color:'#69c9ab',level:1.27,roomSend:.06,
      tone:{attack:0,release:160,brightness:-2,resonance:0}})
  ]};
  conduct(p);
  perform(p,Project);
  automate(p,Project);
  Project.events.compile(p);
  return p;
}
module.exports={title,at,create,chart};
