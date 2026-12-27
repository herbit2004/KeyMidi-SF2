'use strict';
// Frédéric Chopin • Barcarolle, Op. 60 • Paris, 1846, B. et Cie. 4609.
// The engraving is read in eighths (0..11). A project beat is a quarter.
// The key signature is implicit. n, b, # and x are explicit alterations
// for one note only. + joins a chord, : specifies length, @ shades touch,
// ~ spreads a chord and . detaches a key. Long durations include ties.
const title='Barcarolle · Op. 60';
const beat=(m,x=0)=>(m-1)*6+x/2;
const fSharp=m=>m<39||m>=84;
function pitch(m,k){
  const a=/^([A-G])([#nbx]?)([0-8])$/.exec(k);
  if(!a)throw Error('Bad note '+k+' in '+m);
  const [,letter,sign,octave]=a;
  const change=sign?{n:0,b:-1,'#':1,x:2}[sign]:+(fSharp(m)?'FCGDAE':'FCG').includes(letter);
  return 12*(1+Number(octave))+[0,2,4,5,7,9,11]['CDEFGAB'.indexOf(letter)]+change;
}
function notation(){
  const events=[],pedals=[];
  function line(part,m,x,text,unit=1){
    for(const word of text.trim().split(/\s+/)){
      const [spec,weight]=word.split('@');
      const [shape,length]=spec.split(':');
      const d=length===undefined?unit:Number(length);
      const roll=shape.includes('~'),short=shape.endsWith('.');
      const names=shape.replace(/[.~]/g,'');
      if(!(d>0)||x<0||x>=12-1e-6)throw Error('Bar '+m+' at '+x+', '+word);
      if(names!=='-'){
        const keys=names.split('+').map(k=>pitch(m,k)).sort((a,b)=>a-b);
        if(keys.some((k,i)=>k<21||k>108||k===keys[i-1]))throw Error('Pitches '+word+' in '+m);
        events.push({part,m,x,d,keys,weight:Number(weight||0),roll,short});
      }
      x+=d;
    }
    return x;
  }
  const voice=name=>(...args)=>line(name,...args);
  const R=voice('R'),r=voice('r'),L=voice('L'),B=voice('B'),l=voice('l');
  // Tuplets and preparatory small notes. On-beat trills take their time
  // from the written note, and not from the accompaniment's next attack.
  const run=(m,x,d,notes,part='o')=>line(part,m,x,notes,d/notes.trim().split(/\s+/).length);
  const G=(m,x,notes,d=.21,part='g')=>run(m,x-d,d,notes,part);
  function P(m,...points){
    if(points.length%2)throw Error('Open pedal '+m);
    for(let j=0;j<points.length;j+=2){
      const a=beat(m,points[j]),b=beat(m,points[j+1]);
      if(!(b>a&&(pedals.at(-1)?.[1]??-1)<a))throw Error('Pedal collision '+m+' '+points[j]);
      pedals.push([a,b]);
    }
  }
  const quarterPedals=(m,ends=[2.34,5.42,8.35,11.48])=>P(m,0,ends[0],3,ends[1],6,ends[2],9,ends[3]);
  const boat='F2 C3 G3 F3:.5 G3:.5 A3 C3 F2 C3 G3 F3:.5 G3:.5 A3 C4';
  const high='F2 F3 C4 B3:.5 C4:.5 D4 F3 F2 F3 C4 B3:.5 C4:.5 D4 F4';
  const sway=(m,s=boat,until=13.87)=>{L(m,0,s);P(m,5,8.08,11,until);};

  // Printed p. 1, systems 1–2. The downward beams in bar 2 cross
  // staves. The low C-sharp starts alone, and rings into the answer.
  B(1,0,'C1+C2.');P(1,0,6.95);
  R(1,3,'G5:6 G5@-6 F5 G5@-3');
  r(1,3,'B4+D5:4 G4 E5 A4+C5 F4+D5 A4');l(1,8,'C4 -:2 C4');
  R(2,0,'F5 C5+E5 G4+F5 A4+D5 B4 F4+E5 G4+D5 A4+C5 E4+D5 F4+B4 G4+D5 D4+C5');
  L(2,0,'G4+B4 E4 C3 F4 D4 C3 E4 C4 C3 D4 B3 C3');
  P(2,2,3.93,5,6.97,8,9.96,11,11.9);
  R(3,0,'E4+B4 F4+A4 C4+B4 D4+G4 E4+B4 B3+A4');
  L(3,0,'C4 A3 C2 B3 G3 C2');P(3,2,2.98,5,6.56);
  P(4,0,2.29);sway(4);sway(5);

  // Cantabile, dolce leading thirds. Repeat only the written bass.
  sway(6,boat,12.98);
  R(6,3,'A4+C5:4 Gx4+B#4 A4+C5 Bn4+D5@4 A4+C5 F4+A4@-3');G(6,9,'E5');
  sway(7,'F2 C3 E3 F3:.5 G3:.5 A3 C3 F2 C3 G3 F3:.5 G3:.5 A3 C4',11.93);
  R(7,0,'D5+F5@4 F4+A4 B4+D5 A4+C5 C4+F4 G4+B4 A4:6');
  r(7,6,'F4:3 En4:3');
  P(8,0,2.2);sway(8,high,13.72);
  R(8,0,'~D4+B4+F5');G(8,3,'F4');
  R(8,3,'D5+F5:4 Cx5+E5 D5+F5 E5+G5@3 D5+F5 B4+D5');G(8,9,'A5');
  R(9,0,'G5+B5@4 A4+D5 B4+E5 D5+F5 F4+B4 Gx4+B#4 Bn4+D5 A4+C5 C4 F4+A4:2 Cx4+G4');
  L(9,0,'F2 F3 C4 B3:.5 C4:.5 D4 F3 F2 C3 G3 F3:.5 G3:.5 A3 E2');
  P(9,6,8.17);
  G(10,0.24,'D4+F4+A4',.24);R(10,.24,'F5.:.76');
  R(10,3,'A4+F5:4 A4+F5 G4+E5 G4+E5 G4+E5 F4+D5@-4');
  G(10,7,'B4+G5');G(10,10,'A4+G5');
  L(10,0,'D2 A2 G3 F3:.5 G3:.5 A3 A2 D2 A2 G3 Cx3:.5 B3:.5 A3 A2');
  P(10,0,2.23,6,8.13);
  R(11,0,'D5:3 A4:6@5');
  r(11,0,'F4 E4:1.5 D4:.5 D4:2 B3 A3:3 B#3:3');
  run(11,9,1,'G4 A4 G4 A4 G4');R(11,10,'Fx4 G4 B#4 A4',.5);
  L(11,0,'D2 A2 G3 F3:.5 G3:.5 A3 A2 B1 A2 F3 D2 G2 F3');
  P(11,0,2.06);
  R(12,0,'G4:2 C5 C5:2 C5 C5:2 C5');
  r(12,0,'C4:3 A4:3 E4:3 F4:3');
  run(12,9,1,'C5 D5 C5 D5 C5');R(12,10,'B#4 C5 G5 F5',.5);
  L(12,0,'E2 C3 G3 F2 C3 C4 G2 C3 C4 A2 C3 C4');
  quarterPedals(12,[2.14,5.21,8.23,11.9]);
  R(13,0,'F5 E5 D5 E5 D5:1.5 E5:.5 C5:2 C5');
  r(13,0,'G4:3 A4:3 E4:3 F4:3');
  run(13,9,.5,'C5 D5 C5');R(13,9.5,'B#4 C5 D5 E5 F5',.5);
  L(13,0,'G2 C3 C4 F2 C3 C4 G2 C3 C4 A2 C3 C4');
  quarterPedals(13);


  // Printed p. 2. The short leggiero cascades and answering accents.
  R(14,0,'~E4+C5+G5.');R(14,3,'E5+C6:3');
  R(14,6,'D5+B#5. B#4+G5. C5+A5. A4+F5. B#4+G5. G4+E5. A4+F5. F4+D5. G4+E5. E4+C5. F4+D5. G3+G4.',.5);
  L(14,0,'G2 G3 C4 G4 C4 G3 G1 G2 F3 B#3 F3 G2');P(14,0,4.55,6,11.12);
  for(const x of [0,6]){
    R(15,x,'E4+C5:2@4');
    R(15,x+3,'F4+D5 D4+B#4 F4+D5 C4+A4 F4+D5 G3+G4',.5);
    L(15,x,'C2 G2 G3 G3:2 G2');
  }
  quarterPedals(15,[2.05,4.9,8.09,11.04]);
  R(16,0,'E4+C5:2@5');
  for(const x of [3,6,9]){
    G(16,x,'F4',.19);R(16,x,'E4+G4+C5:3@4');
  }
  L(16,0,'C2 G2 G3 G3 G2 C2:2 G2 G3 G3 G2 C2:2');quarterPedals(16,[1.96,5.06,8,10.94]);
  G(16,11.99,'F4',.18);
  R(17,0,'En4+G4+C5:3@5 En4+G4+C5:1.5 F4+D5:.5 G4+C5+En5 B3+En4+G4:3');
  function trill(m,x,d,a,b,n,upper=false,part='o'){
    // Anchor both ends. Begin with a slightly longer first contact,
    // then let the alternation settle, opening up again at the turn.
    const weights=Array.from({length:n},(_,i)=>1+.17*(1-i/(n-1))**4+.1*(i/(n-1))**6);
    const unit=d/weights.reduce((sum,w)=>sum+w,0);
    for(const [i,w] of weights.entries()){
      const principal=i%2===+upper;
      x=line(part,m,x,principal?a:b,unit*w);
      events.at(-1).weight+=(!i?3:0)+(principal?2:-3);
    }
  }
  G(17,9,'G4 A4',.33);r(17,9,'En4:3');
  trill(17,9,2.63,'A4','B4',10,true);run(17,11.63,.37,'G4 A4');
  L(17,1,'G2 G3 G3 G2 C2 C2 G2 G3 F3 F2 F1');quarterPedals(17,[2.06,5.04,8.2,10.6]);
  for(const x of [0,6]){
    R(18,x,'D4+B4:2');
    R(18,x+3,'E4+C5 C4+A4 E4+C5 B3+G4 E4+C5 F4',.5);
    L(18,x,'B1 F2 F3 F3:2 F2:.5 F3:.5');
  }
  quarterPedals(18,[2.06,4.88,8.06,10.8]);
  R(19,0,'D4+B4:3 A4:1.5 B4:.5 D4+F4');r(19,3,'D4:2');
  G(19,6,'F4 G4',.32);r(19,6,'D4:6');
  trill(19,6,5.58,'G4','A4',20,true);run(19,11.58,.42,'F4 G4');
  L(19,0,'B1 F2 F3:2 F2 B1 B1 F2 E2 E3 E2 B1');P(19,0,1.98,3,4.3,6,7.65,9,11.76);
  // Two distinct left-hand answers beneath the high register arches.
  for(const m of [20,21]){
    R(m,0,m===20?'Cx4+A4.':'E4+A4+Cx5.');
    R(m,2,m===20?'G4':'A4');
    R(m,2,'A5:1.5');r(m,3,'D5:.5');
    R(m,3.5,'B#5 E5+C6 F5+D6 G5+E6 A5+F6',.5);
    R(m,6,(m===20?'C6+E6':'E6')+' A5 E5 C5 Bn4+E5 A4',.5);
    G(m,9,'E5',.18);trill(m,9,3,'D5','E5',11);r(m,9,'G4 F4 G4');
    B(m,0,'A1+A2');
    L(m,2,'G3+A3+E4');
    L(m,6,'~A2+E3+C4');
    P(m,0,2.8,6,7.89,m===20?9:8,11.03);
  }
  L(20,3,'F3+A3+E4:2 F3+A3+D4');L(20,8,'A2+E3+C4 ~A2+D3+F3+C4:2 A2+D3+F3+Bn3');
  L(21,3,'F3+A3:2 F3+A3');l(21,3,'E4 F4 D4');
  L(21,8,'A2 D3+F3:2 D3+F3');l(21,9,'C4 D4 Bn3');
  R(22,0,'E4+Cx5.');R(22,2,'E4+A4');
  for(const x of [3,9])R(22,x,'F4+D5 D4+B4 F4+D5 C4+A4 F4+D5 B3+G4',.5);
  R(22,6,'A3+A4');R(22,8,'E4+A4');
  B(22,0,'A1+A2');L(22,2,'G3+Cx4 F3+D4');
  B(22,5,'A1:2');L(22,6,'A2');L(22,8,'E3+C4 D3+B3');B(22,11,'A1:2');
  P(22,0,1.91,5,7.94,11,22.17);
  L(23,0,'A2');L(23,2,'Cx3+E3+A3+Cx4 Cx3+E3+A3+Cx4');
  B(23,5,'A1+A2 A1+A2');L(23,8,'E3+A3+E4 E3+A3+E4');B(23,11,'G1+G2');
  G(23,.24,'A3',.24);
  trill(23,.24,5.76,'A4','B4',23);
  trill(23,6,6,'A4+Cx5','B4+D5',25);

  // Printed p. 3. The double trill resolves into the opening thirds.
  trill(24,0,6,'A4+C5','B4+D5',23);
  R(24,6,'A4+C5 Gx4+B#4 A4+C5 Bn4+D5 A4+C5 F4+A4');G(24,9,'E5');
  P(24,0,2.13);sway(24,'F1+F2 C3 G3 F3:.5 G3:.5 A3 C3 F2 C3 G3 F3:.5 G3:.5 A3 C4',14.04);
  R(25,0,'D5+F5:1.5 C5+E5 B4+D5 C5+E5 C5+E5 B4+D5 A4+C5 B4+D5 B4+D5 A4+C5',.5);
  R(25,6,'A4:6');r(25,6,'F4:3');r(25,9,'D4 En4 F4 En4 G4 F4',.5);
  L(25,0,boat);P(25,6,8.12);


  G(26,.23,'D4+B4',.23);R(26,.23,'F5.:.77');
  trill(26,3,6,'D5+F5','E5+G5',22);
  trill(26,9,2.62,'D5+F5','E5+G5',11);
  run(26,11.62,.38,'Cx5+E5 D5+F5');
  L(26,0,'F1 F3 C4 B3:.5 C4:.5 D4 F3 F2 F3 C4 B3:.5 C4:.5 D4 F4');
  P(26,0,2.11,5,8.2);
  R(27,0,'G5+B5:1.5 F5+A5 D5+G5 F5+A5 F5+A5 A4+C5 E5+G5 G4+B4 D5+F5 Gx4+B#4',.5);
  R(27,6,'Bn4+D5 A4+C5 C4+G4 F4+A4:3');
  L(27,0,'F2 F3 C4 B3:.5 C4:.5 D4 F3 F2 C3 G3 F3:.5 G3:.5 A3 C3');
  P(27,0,2.33,6,9.07,11,14.16);
  G(28,.22,'En4+A4',.22);R(28,.22,'G5.:.78');
  R(28,3,'A4+En5+G5:4 A4+D5+F5 G4+A4+En5 F4+Bn4+D5:.5 E4+F4+C5:.5 D4+F4+B4');
  L(28,0,'F1 C3 G3 F3:.5 G3:.5 A3 C3 F2 C3 F3+C4 B1 F2 F3');
  P(28,3,7.23,9,11);
  G(29,.22,'F4+B#4',.22);R(29,.22,'A5.:.78');
  R(29,3,'B#4+F5+A5:4 B#4+E5+G5 A4+B#4+F5 G4+C5+E5:.5 F4+G4+D5:.5 E4+G4+C5 G4+B#4+E5');
  L(29,0,'G1+G2 D3 A3 G3:.5 A3:.5 B#3 D3 G2 D3 G3+D4 C2 G2 G3');
  P(29,0,1.94,4,7.89,9,11.13);
  G(30,.23,'G4+E5',.23);R(30,.23,'E5+B5:2.77');
  G(30,3,'G4+En5');R(30,3,'En5+B5:3');
  G(30,6,'G4+D5');G(30,7,'En5+C6');G(30,10,'D5+B5');
  R(30,6,'D5+B5 D5+B5:1.5 C5+A5:.5 C5+D5+A5 C5+D5+A5 A4+C5+D5');
  L(30,0,'C2 G2 G3 Cx2 G2 G3 D2 D3 D4 D2 D3 Fx3+D4');
  quarterPedals(30,[1.62,4.72,8.14,11.13]);
  R(31,0,'G4+D5+G5:3 Fx4+D5:3 D4+D5:3');
  r(31,0,'C5 C5 B4 B4 B4 A4:2 G4:2 G4+D5:2 G4+D5');
  G(31,1,'D5');G(31,4,'C5');G(31,9,'E5');
  trill(31,9,1,'F5','G5',5);R(31,10,'E5 F5 - G5',.5);
  L(31,0,'G2 D3 G3+D4 A2 D3 C4+D4 B2 D3 G3+D4 B#2 G3 D4+F4');
  P(31,0,1.09,2,3.47,5,6.58,9,10.94);
  // Dense neighbouring seconds. At eighth 6 both hands move onto
  // the upper staff. Leave the printed fermata completely unpedalled.
  R(32,0,'C4+F4+G4. F4+G4+B4. F4+G4+C5. F4+G4+B4+D5. F4+B4+D5+E5. F4+B4+D5+F5.');
  L(32,0,'C2 C3+G3+B3 G3+B3+C4 G3+B3+E4 G3+B3+D4+E4 G3+B3+E4+G4');
  R(32,6,'B4+D5+F5+G5. B4+D5+F5+A5. B4+D5+F5+G5+B5. C5+F5+G5+C6. D5+F5+G5+D6.:.5');
  L(32,6,'B3+D4+F4+G4. B3+D4+F4+A4. D4+F4+G4. F4+G4+B4. F4+G4+B4.:.5');
  R(32,11,'E4+B4+C5+E5');B(32,11,'C2+C3');
  P(32,0,10.14);
  G(33,.18,'B4',.18);R(33,.18,'F4+A4+C5+F5:2.82');
  for(const x of [3,9])R(33,x,'B4+G5 G4+E5 B4+G5 F4+D5 B4+G5 C4+C5',.5);
  R(33,6,'A4+F5:3');
  L(33,0,'F1 C3 C4 C4:2 C3 F2 C3 C4 C4:2 C3');quarterPedals(33,[2.04,5.07,8.08,10.95]);


  // Printed p. 4. Rallentando into a very soft, unpedalled handover.
  for(const x of [0,3,6,9]){
    G(34,x||.18,'B4',.18);R(34,x||.18,x?'A4+C5+F5:3':'A4+C5+F5:2.82');
  }
  L(34,0,'F1 C3 C4:2 C3 C4:2 C3 C4:2 C3 C4:2');
  G(34,7,'D3',.18,'h');G(34,10,'D3',.18,'h');P(34,0,6.74,8,9.67);
  G(35,.17,'B4',.17);R(35,.17,'An4+C5+F5:2.83');
  L(35,1,'C3 F3 G3 An3 B3 C4');R(35,7,'F4 Dn4');L(35,9,'C4 B3 Dn4');P(35,0,2.07);
  R(36,0,'C4 F4 Dn4 C4 A3 Dn4 C4 F4 Dn4 C4 C5 F4');
  R(37,0,'G4 F4 En4 F4 En4 Dn4 En4 Dn4 C4 Dn4 C4 A3');
  R(38,0,'C4 F4 C4 Dn4 F4 A3 C4 F4 An3 B3 F4 C4@5');
  L(38,2,'C3 Dn3 F3 B2 C3 F3 An2 B2 F3 C3');

  // A major. The three strata are the sustained melody, the eighths
  // beneath it in the same hand, and octave answers in the bass.
  R(39,0,'A4:6@4');l(39,0,'A3:6');
  L(39,0,'A1+A2:2 E2 A1+A2:2 E2 A2:2 E2+E3 A2:2 E2+E3');P(39,0,2.08);
  function rocking(m,bass,answer,first=bass,last=answer){
    L(m,0,[first+':2',answer,bass+':2',answer,bass+':2',answer,bass+':2',last].join(' '));
  }
  const aBass=(m,last)=>rocking(m,'A2','E2+E3','A2',last);
  const gBass=(m,low=false,last)=>rocking(m,'G2','D#2+D#3',low?'G1+G2':'G2',last);
  R(40,0,'A4:7.5 F4:.5 G4 A4:1.5 F4:.5 G4');
  r(40,0,'C4 E4 B3 C4 E4 B3 C4 E4 B3 C4 E4 B3');aBass(40);
  G(41,.17,'B4',.17);R(41,.17,'A4:1.83 G4 A4:2 B4 C5:3 C5:3@3');
  r(41,0,'C4 E4 B3 C4 G4 F4 E4 A4 C4 D#4 Fx4 C4');aBass(41,'D#2+D#3');
  R(42,0,'C5:4 B#4:1.5 G4:.5 G4:6@4');
  r(42,0,'D#4 G4 C4 D#4 G4 C4 C4 B#3:1.5 G3:.5 G3 D#4 A#3');gBass(42);
  R(43,0,'B#3 D#4 G4 B#4 D#5 G5',.5);
  G(43,3,'G5',.17);R(43,3,'G6. D#4 A#3 A#3 D#4 A#3 A#3 D#4 A#3');
  gBass(43,true);P(43,0,4.05);
  R(44,0,'G4:4.5 E#4:.5 Fx4 G4:1.5 E#4:.5 Fx4 G4:1.5 E#4:.5 Fx4');
  r(44,0,'B#3 D#4 A#3 B#3 D#4 A#3 B#3 D#4 A#3 B#3 D#4 A#3');gBass(44,true);P(44,0,1.95);
  G(45,.17,'A#4',.17);R(45,.17,'G4:1.83 Fx4 G4:2 A#4 Bn4:3 B4:7');
  r(45,0,'B#3 D#4 A#3 Bn3 F#4 E4 D#4 F#4 B3 C4 E#4 G3');
  gBass(45,false,'C2+C3');


  // Printed p. 5. The middle voice crosses the clefs several times.
  // Keep it on the same MIDI track as the hand that plays it.
  const fBass=(m,low)=>rocking(m,'F2','C2+C3',low?'F1+F2':'F2');
  R(46,4,'A#4:1.5 F4:.5 F4:6@4');
  r(46,0,'C4 F4 B3 C4 F4 B3 B3 A#3:1.5 F3:.5 F3 C4 G3');
  fBass(46,true);P(46,0,3.65);
  R(47,0,'A#3 C4 F4 A#4 C5 F5',.5);
  G(47,3,'F5',.17);R(47,3,'F6. C4 G3 An3 C4 F4 E4:2 F4');
  r(47,8,'G3 An3 C4 G3');fBass(47,true);P(47,0,4.22);
  R(48,0,'D4:6');R(48,9,'En4:2 F4');
  r(48,0,'A3 B#3 F3 A3 A4 F3 E#3+C4 G3 C4 A3 C4 F3');
  L(48,0,'F2:2 C2+C3 F2:2 C2+C3 G2:2 C2+C3 F2:2 C2+C3');
  R(49,0,'D4:6');r(49,0,'A3 B#3 G3 A3 B#3 F3 A3 B#3 G3 A3 A4 F3');fBass(49);
  R(50,0,'E#3+C4 G3 C4 E#4:3 En4+G4+C5 D#4+B#4 E4+C5 G4+C5+E5 F4+Dn5 Dn4+G4+Bn4');
  r(50,4,'G4 C5');G(50,6,'C5 D5',.33);
  L(50,0,'G2:2 C2+C3 G2 E#3 C2 G2 En3 C2 E2 B2 G3');P(50,0,5.29,6,11.82);
  const aWave='A1+A2 E3 E2 A2 E3 E2 ';
  const gWave='G1+G2 D#3 D#2 G2 D#3 D#2 ';
  G(51,.24,'C4+A4+C5',.24);R(51,.24,'A5:.76');
  trill(51,1,4.6,'E5','F5',19);run(51,5.6,.4,'D#5 E5');
  for(const x of [6,9])R(51,x,'A4+C5+A5 F4+E5+F5 G4+B4+G5');
  L(51,0,aWave+'A2 E3 E2 A2 E3 E2');P(51,0,7.57);
  R(52,0,'A4+C5+A5 E5 G4+B4+G5 A4+C5+A5 G5 B4+F5+B5 C5+E5+C6 A5 A4 C5+D#5+C6 Fx5 Fx4');
  L(52,0,aWave+'A1+A2 E3 E2 A2 D#3 D#2');P(52,0,4.06,6,7.9,9,11.14);
  R(53,0,'C5+D#5+C6 G5 G4 C5+D#5 B#4+G5+B#5:1.5 C5+G5:.5 D#5+G5:3 D#4+G4:3');
  r(53,5.5,'G4:1.5');r(53,6,'C5');
  r(53,7,'B#4:1.5 G4:.5');r(53,9,'C4 B#3:1.5 G3:.5');
  L(53,0,gWave+'G2 D#3 D#2 G2 D#3 D#2');P(53,0,2.95,5,6.54,8.06,11);
  run(54,0,3,'G3 G4 B#3 D#4 G4 G4 G5 G5','R');
  R(54,3,'G6. D#4 A#3 B#3 D#4 A#3+A#4 B#3+B#4 D#4+D#5 A#4');
  L(54,0,gWave+'G2 D#3 D#2 G2 D#3 D#2');P(54,0,3.86);
  R(55,0,'G4+B#4+G5');trill(55,1,4.61,'D#5','E5',19);run(55,5.61,.39,'Cx5 D#5');
  for(const x of [6,9])R(55,x,'G4+B#4+G5 E#4+D#5+E#5 Fx4+A#4+Fx5');
  L(55,0,gWave+'G2 D#3 D#2 G2 D#3 D#2');P(55,0,7.23);
  R(56,0,'G4+B#4+G5 D#5 Fx4+A#4+Fx5 G4+Bn4+G5 F#5 A#4+E5+A#5 B4+D#5+B5 F5 G4 B4+C5+B5 E#5 G4');
  L(56,0,gWave+'G1+G2 D#3 D#2 G2 C3 C2');quarterPedals(56,[2.04,4.77,8.15,11.1]);


  // Printed p. 6. The eight- and seven-note runs take precisely one
  // dotted quarter each. Neither shifts the next stroke of the bass.
  R(57,0,'B4+C5+B5 F5 F4 B4+C5 A#4+F5+A#5:1.5 F4+B4+F5:.5 C5+F5:3 C4+F4:3');
  r(57,6,'F4+B4');
  r(57,7,'A#4:1.5 F4:.5');r(57,9,'B3 A#3:1.5 F3:.5');
  L(57,0,'F1+F2 C3 C2 F2 C3 C2 F2 C3 C2 F2 C3 C2');P(57,0,4.17,6,7.89);
  run(58,0,3,'F3 F4 A#3 C4 F4 F4 F5 F5','R');
  R(58,3,'F6. C4 G3 An3 C4 G3+F4 An3+E4 C4 G3+F4');
  L(58,0,'F1+F2 C3 C2 F2 C3 C2 F2 C3 C2 F2 C3 C2');P(58,0,4.29);
  R(59,0,'D4:6');r(59,0,'A3 B#3 F3 A3 A4 F3 E#3+C4 G3 C4+C5');
  R(59,9,'En4+A4+En5 C5 F4+A4+F5');
  L(59,0,'F2 C3 C2 F2 C3 C2 G2 E#3 C2 F2:2 C2');P(59,0,4.91,6,8.08,9,10.98);
  R(60,0,'D4+D5:6');r(60,0,'A4 B#4 G4 A4 B#4 F4');
  run(60,6,3,'B#3 D4 A4 B#4 D5 A5 A5','R');R(60,9,'A6. - B3+F4+B4');
  L(60,0,'F2 F3 C2 F2 F3 C2 F2 F3 C2 F2 A3 C2');P(60,0,4.84,6,11.23);
  R(61,0,'C4+E#4+C5 G4 C4 C5:3 E4+C5 D4+G4+B4 D4+F4+C5 D4+E4+A4+D5 G4+E5+G5 F4+D5+F5');
  r(61,3,'En4 G4 C4');L(61,0,'G2 E#3 C2 G2 En3 C2 E2 B2 G3 B3+G4');P(61,0,1.91,3,5.04,6,9.83);
  // Poco più mosso. The two hands exchange the direction of the swell.
  const rise='A2 E3 A2 E3 G3 D4 A2 E3 A2 E3 A3 C4';
  R(62,0,'E4+C5+E5:2 D#4+B#4+D#5 Dn4+Bn4+Dn5:2 G4+B#4 C4+A4+C5:2 D4+C5+E5 A4+C5+A5:2 G4+E5+G5');
  L(62,0,'A1+A2 E3 F3 G3 E3 D4 A2 E3 A2 E3 A3 C4');P(62,0,2.1,6,10.97);
  R(63,0,'F4+D5+F5 E4+C5+E5 D4+B4+D5 F4+D5+F5:2 G4+B4 C4+A4+C5:3 E4+C5+E5:5');
  L(63,0,rise);P(63,1,4.91,6,10.92);
  R(64,2,'D#4+B#4+D#5:2 Dn4+Bn4+Dn5 G4+B#4 C4+A4+C5 E4+C5+E5 A4+C5+A5 A4+F5+A5:2 G4+E5+G5');
  L(64,0,rise);P(64,0,4.42,6,10.6);
  R(65,0,'G4+E5+G5 F4+D5+F5 E4+C5+E5 F4+D5+F5:2 G4+B4 C4+A4+C5:3@3 C4+E4+C5:4');
  L(65,0,'E2 B2 G3 E3 G3 D4 A2 E3 A2 E3 Fx3 C4');P(65,0,1.2,3,5.08,6,11.05);
  R(66,1,'B#3+D#4+B#4 E4+G4+E5:3 D#4+F4+D#5 C4+E4+C5 D#4+F4+D#5 E4+G4+E5 E4+E5:4');
  r(66,9,'A#4:3');L(66,0,'G1 G2 F3 G3 B#3 G2 C2 G2 G3 Cn2 F2 F3');P(66,0,5.1,6,8.06,9,10.96);
  r(67,0,'B4');R(67,1,'D#4+D#5 E4+G4+E5 F4+A4+F5 F4+B4+G5 A4+A5:2 G4+E5+G5 A4+F5+A5 G4+E5+G5 F4+Dn5+F5 G4+E5+G5');
  r(67,5,'C5 F5');
  L(67,0,'B1 B2 F3 A3 D4 B2 E2 B2 B3 F2 D3 A3');P(67,0,5.05,6,8.06,9,11.03);


  // Printed p. 7. A dotted whole-note trill occupies all of bar 71,
  // before Meno mosso. The tiny four-note ending is inside that bar.
  R(68,0,'F4+D5+F5 E4+C5+E5 D#4+B#4+D#5 Dn4+Bn4+Dn5:2 G4+B#4 C4+A4+C5:2 E4+C5+E5 A4+C5+A5:2 G4+E5+G5');
  L(68,0,'G2 E3 G2 E3 E4 E3 A2 E3 A2 E3 A3 C4');P(68,0,1.93,3,4.91,6,10.99);
  R(69,0,'G4+E5+G5 F4+D5+F5 E4+C5+E5 F4+D5+F5:2 G4+B4 C4+A4+C5:3 E5+C6+E6:4');
  G(69,9,'E4 C5+E5 E5',.47);L(69,0,rise);P(69,0,4.87,6,11.78);
  R(70,1,'D#5+B#5+D#6:1.5 Dn5+Bn5+Dn6:.5 D5+B5+D6 C5+A5+C6 B#4+G5+B#5 C5+A5+C6 E5+C6+E6:1.5 A5+C6+A6:.5 A5+C6+A6 - E4');
  L(70,0,'A2 E3 A2 E3 G3 D4 A2 E3 C4 E4+C5');P(70,0,4.98,6,10.82);
  trill(71,0,3.1,'E4','F4',12);trill(71,3.1,4.06,'E4','F4',18);
  trill(71,7.16,4.03,'E4','F4',15);
  run(71,11.19,.81,'D#4 E4 F4 Fn4');P(71,0,12.04);
  // Repeated staccato E and D below the chromatic line. Short notes
  // belong to the bass only, even where the upper notes are sustained.
  R(72,0,'F4:8 Fn4:2 Fn4 E4');G(72,10,'Gn4');
  R(73,0,'Gn4:2 F4:5 B4 Fn4 Fn4 Fn4 E4');G(73,10,'Gn4');
  R(74,0,'Gn4:2 F4:6 Fn4 Fn4:2 Fn4');
  for(const m of [72,73,74]){
    if(m>72){B(m,0,'E1+E2.');l(m,0,'A#3+C4');}
    B(m,2,'E2+E3. E2+E3.:2 E2+E3. E2+E3.');
    l(m,2,'A#3+C4 B3+D4:2 An3+D4 '+(m===73?'An3':'G3')+'+D4:2');
    B(m,8,m===74?'E2+E3 E2+E3:2 E2+E3':'E1+E2. E1+E2.:2 E1+E2.');
    l(m,8,m===74?'G3+D4 G3+D4:2 G3+D4':'G3+D4 A3+D4:2 B3+D4');
  }
  P(72,6,8.38);P(73,0,2.04,5.22,6.83);P(74,0,1.93,8,12.82);
  R(75,0,'Fn4:8 Fn4:3 Fn4');
  L(75,0,'E2+E3+G3+D4:2 E2+E3+A3+Cn4 E2+E3+A3+Cn4:2 D2+D3+A3+Cn4 D2+D3+A3+Cn4:2 D2+D3+G3+Cn4 D2+D3+G3+Cn4:2 D2+D3+G3+B3');
  P(75,6.07,10.22);
  R(76,0,'E#4:2 E#4 F4:5 C4+G4 C4+Fx4:2 F#4');
  L(76,0,'D2+D3+G3+B3:2 C2+C3+G3+B3 F2+C3+A3:2 G2+E3+B#3 C2+D#3+C4 - D#3+G3 Dn3+A#3:2 D#3+G3+B#3');
  P(76,5,9.07);
  R(77,0,'C4+E#4 - C4+G4 C4+Gn4:2 D4+F4 E4+Fn4:2 D4+E#4 C4+F#4:3');
  L(77,0,'C3+G3 - E#3+G3 En3+A3:2 D3+A3 Cn3+A3:2 B2+G3 A2+F3:2 G2+F3+A#3');
  // Dolce sfogato. Seven in six against ten in six in successive
  // halves of the measure. The high E-sharp is on the third ledger.
  run(78,0,6,'C2+E#3+C4 G2 C3 E#3 G3 C4 G3','L');L(78,6,'G4:3');
  R(78,3,'G5:3@6');run(78,6,6,'Fx5 G5 E#6 D#6 C6 E#5 F5 G5 B#5 A#5','R');
  P(78,0,6.53);
  run(79,0,6,'C2 G2 F3 G3 B#3 G3 B#3','L');L(79,6,'F4:3');
  R(79,0,'G5 F5:1.5 E#5:.5 E#5 D#5 E#5 D#5 C5:1.5 B#4:.5 B#4 A#4 B#4');
  P(79,0,7.15);


  // Printed p. 8. Octave sign starts at the beginning of bar 80's
  // last beat group and ends at loco in 81, not at the bar line.
  R(80,0,'A#4:2 G4');
  R(80,3,'Fx4 G4 A#4 B#4 C5 D#5 E#5 F5 G5 A#5 B#5 C6 D#6 E#6 F6 G6 E#7 D#7',.5);
  L(80,0,'C2 G2 E#3');run(80,3,3,'G3 C4 E#4 C4 G3','L');L(80,6,'G4:3');
  P(79,11,23.05);
  R(81,0,'C7 A#6 F6 G6 B#6 A#6 F6 D#6 A#5 C6 E#6 D#6 C6 A#5 F5 G5 B#5 A#5 F5 D#5 A#4 B#4 E#5 D#5',.5);
  L(81,0,'C2 G2 F3 G3 B#3 G3 F4:3');P(81,0,10.98);
  G(82,.34,'B#4 C5',.34);trill(82,.34,2.66,'C5','D#5',12,true);
  R(82,3,'C5:1 B#4 C5 E#5 D#5 B#4 C5 E#4 F4 B#3 C4 E#4 F4 B#4 C5 E#5 D#5',.5);
  L(82,0,'C2 G2 E#3 G3 E#4 - D2 F2 F3 D3 F3+F4');P(82,0,4.52,6,10.66);
  R(83,0,'B#4 C5 F4 Fx4 B#3 C4 F#4 Fx4 B#4 C5 E#5 D#5',.5);
  run(83,6,.82,'B#4 C5 E#5 D#5');run(83,6.82,.32,'B#4 C5');
  trill(83,7.14,1.86,'C5','D#5',8,true);trill(83,9,3,'C5','D#5',13,true);
  r(83,9,'Bn4 F4 G4');
  L(83,0,'E2 C3 Fx3 E3 C4+Fx4 - E#2 C3 B3 G3 C4 C3');P(83,0,4.18,6,11.11);

  // Tempo primo. The bass figure now carries its full written octaves.
  function octaveLine(s){
    return s.split(' ').map(w=>w.replace(/^([A-G][#nbx]?)(\d)/,(_,k,n)=>k+(Number(n)-1)+'+'+k+n)).join(' ');
  }
  const wave8=(m,s=boat)=>L(m,0,octaveLine(s));
  trill(84,0,6,'A4+C5','B4+D5',23);
  R(84,6,'A4+C5 Gx4+B#4 A4+C5 Bn4+D5 A4+C5 F4+A4');G(84,9,'A4+C5 E5',.34);
  wave8(84);P(84,0,2.04,9.64,14.04);
  R(85,0,'D5+F5 F4+A4 B4+D5 A4+C5 C4+F4 G4+B4 A4:6');
  r(85,6,'F4:3 En4:3@5');wave8(85,'F2 C3 E3 F3:.5 G3:.5 A3 C3 F2 C3 G3 F3:.5 G3:.5 A3 C4');
  P(85,6,8.16);
  R(86,0,'~D4+B4+F5.');R(86,3,'F4+D5+F5:4 E4+Cx5+E5 F4+D5+F5 G4+E5+G5 F4+D5+F5 B4+D5');
  G(86,9,'A5');wave8(86,high);P(86,0,2.06,6,8.05,9.65,13.11);
  R(87,0,'D5+B5+D6 C5+A5+C6 F4+D5+F5 B4+G5+B5 B4+D5 A4+F5+A5 G4+E5+G5 F4+D5+F5 D4+B4+D5 A4+C5:3');
  r(87,9,'C4:2 D4');wave8(87,'F2 F3 C4 B3:.5 C4:.5 D4 F3 F2 C3 E3 F3:.5 G3:.5 A3 C3');
  P(87,5,8.19,11,14.07);
  R(88,0,'~En4+A4+G5.');R(88,3,'A4+En5+G5:4 A4+D5+F5 G4+A4+En5 F4+B4+D5:.5 E4+F4+C5:.5 D4+F4+B4');
  wave8(88,'F2 C3 G3 F3:.5 G3:.5 A3 C3 F2 C3 F3 B2 F3 B3');
  P(88,6,8.08,9,11.24);
  R(89,0,'~F4+B#4+A5.');R(89,3,'B#4+F5+A5:4 B#4+E5+G5 A4+B#4+F5 G4+C5+E5:.5 F4+G4+D5:.5 E4+G4+C5 G4+B#4+E5');
  wave8(89,'G2 D3 A3 G3:.5 A3:.5 B#3 D3 G2 D3 G3 C3 G3 C4');
  P(89,0,2.14,6,8.24,9,11.14);


  // Printed p. 9. Forte grows toward the held silence and the ff
  // entrance. Keep the written seconds at the centre of the chords.
  R(90,0,'~G4+E5+B5:3 ~G4+En5+B5:3 ~G4+D5+B5 D5+B5:1.5 C5+A5:.5 C5+D5+A5 C5+D5+A5 Fx4+C5+D5');
  G(90,7,'En5+C6');G(90,10,'D5+B5');
  L(90,0,'C2+C3 C3+G3 G3+E4 Dn2+Dn3 Dn3+G3 G3+En4 D2+D3 D3+G3+B3 D3+D4 D2+D3 D3+Fx3+C4 A3+C4+D4');
  quarterPedals(90,[1.02,4.08,7.72,10.89]);
  R(91,0,'G4+D5+G5:3 Fx4+D5:3 D4+D5:3');
  r(91,0,'C5 C5 B4 B4 B4 A4:2 G4:2');
  G(91,1,'D5');G(91,4,'C5');G(91,9,'E5');r(91,9,'G4+D5');
  run(91,9,1,'F5 G5 F5');R(91,10,'G4+E5. G4+D5+F5. G4+D5. G4+D5+G5.',.5);
  L(91,0,'G1+G2 D3+G3+B3 G3+B3+D4 A1+A2 D3+Fx3+C4 C4+D4 B1+B2 B2+D3+G3 D3+G3+D4 B#1+B#2 B#2+F3+G3 F3+G3+D4');
  quarterPedals(91,[1.96,4.72,7.92,10.92]);
  R(92,0,'C4+F4+G4 C4+F4+G4+B4 F4+G4+C5 F4+G4+B4+D5 F4+B4+D5+E5 G4+B4+D5+F5 G4+B4+D5+F5+G5 B4+D5+F5+A5 B4+D5+F5+G5+B5 D5+F5+G5+C6 D5+F5+G5+B5+D6:.5');
  L(92,0,'C1+C2 B2+G3+B3 C3+G3+C4 C3+G3+D4 G3+B3+D4+E4 G3+B3+D4+F4 G3+B3+D4+F4 G3+B3+D4+A4 D4+F4+G4 D4+F4+G4+C5 D4+F4+G4+B4:.5');
  R(92,11,'E5+B5+C6+E6');L(92,11,'C2+C3');P(92,0,10.77);
  R(93,0,'F5+A5+F6.@4 - B#4+Fx5+B#5 Bn4+F5+Bn5:2 G4+E5+G5 A4+F5+A5:2 C5+A5+C6 F5+A5+F6:2 E5+C6+E6');
  L(93,0,'F1+F2. C3+C4 D3+D4 E3+G3+C4+E4 C3+C4 B3+C4+E4 F2+F3 F3+A3+D4 C3+F3+A3 F3+A3+F4 F3+A3+C4 C3+F3+A3');
  P(93,0,1.73,3,5.07,6,10.99);
  R(94,0,'D5+B5+D6 C5+A5+C6 B4+G5+B5 D5+B5+D6:2 G4+E5+G5 A4+F5+A5:3 C5+Fx5+C6:3');
  L(94,0,'C2+C3 C3+G3+B3 G3+B3+E4 B3+C4+F4 G3+B3+C4+E4 C3+G3+B3 F2+F3 C3+F3+A3 F3+A3+C4 D2+D3 D3+A3+C4 A3+C4+D4+Fx4');
  P(94,0,4.72,6,7.71,9,11.12);
  R(95,0,'C5+C6 B#4+B#5:1.5 Bn4+Bn5:.5 B4+G5+B5 A4+F5+A5 Fx4+E5+Fx5 A4+F5+A5 C5+A5+C6 F5+A5+F6 F5+A5+F6:2 E5+C6+E6');
  r(95,0,'G5:3');
  L(95,0,'G2+G3 D3+G3+D4 A3+D4+G4 C2+C3 C3+B3 B3+C4+D4 F2+F3 A3+C4+F4 F3+A3+C4 C4+F4+A4 A3+C4 C3+A3+C4');
  P(95,0,1.91,3,5.16,6,10.98);
  R(96,0,'E5+C6+E6 D5+B5+D6 C5+A5+C6 D5+B5+D6:2 G4+E5+G5 A4+F5+A5:3 A4+Dx5+A5:3');
  L(96,0,'C2+C3 C3+G3+B3 G3+B3+C4+F4 C4+E4+B4 G3+C4+E4 C3+C4 F2+F3 C3+A3+C4 F3+A3+F4 B#1+B#2 Fx3+A3+B#3 A3+B#3+Fx4');
  P(96,0,4.89,6,7.93,9,11.13);
  R(97,0,'A4+A5 Gx4+Gx5 C5+C6 C5+E5+C6:2 B#4+D5+B#5 A4+C5+A5 B#4+D5+B#5 C5+E5+C6 C5+Fx5+C6:3');r(97,0,'D5:3');
  L(97,0,'E2+E3 E3+D4 Gx3+D4+E4 D4+Gx4 Gx3+D4+E4 E3+Gx3+D4 A1+A2 E3+A3+C4 A3+C4+E4 An1+An2 D3+Fx3+C4 Fx3+C4+Fx4');
  P(97,0,2.17,6,7.17,8,11.15);
  R(98,0,'C5+C6 B#4+B#5 C5+C6 D5+D6 E5+G5+E6 F5+A5+F6:2 E5+C6+E6 F5+D6+F6 E5+C6+E6 D5+B5+D6 E5+C6+E6');
  r(98,0,'F5+G5:4');r(98,6,'D6');
  L(98,0,'G1+G2 D3+G3+D4 G3+D4+G4 D4+F4+B#4 G3+D4+F4 D3+A3+B#3 C2+C3 F3+A3+C4 A3+C4+E4 D2+D3 D3+F3+B3 F3+B3+F4');
  P(98,0,4.23,6,7.88,9,11.13);
  R(99,0,'D5+B5+D6 C5+A5+C6 B#4+Fx5+B#5 Bn4+F5+Bn5:2 G4+E5+G5 A4+F5+A5:2 C5+A5+C6 F5+A5+F6:2 E5+C6+E6');
  L(99,0,'E2+E3 C3+G3+B3 G3+C4+E4 B3+C4+G4 G3+C4+E4 C2+C3 F2+F3 C3+A3+C4 A3+C4+F4 D2+D3 F3+A3+D4 A3+D4+F4');
  quarterPedals(99,[1.05,5.33,7.97,11.13]);


  // Printed p. 10. Chromatic chord changes over a bass pedal point.
  R(100,0,'E5+C6+E6 D5+B5+D6 C5+A5+C6 D5+B5+D6:2 G4+E5+G5 A4+F5+A5:3 C5+Fx5+C6:4');
  L(100,0,'G2+G3 D3+G3+B3 G3+B3+F4 C2+C3 C3+G3+B3 G3+B3+E4 En2+En3 En3+F3+C4 F3+C4+F4 En3+C4 An3+C4+Fx4 En3+An3+C4');
  quarterPedals(100,[1.45,4.43,7.64,11.03]);
  R(101,1,'B#4+B#5:1.5 Bn4+Bn5:.5 B4+Gn5+B5 A4+Dn5+A5 Gx4+F5+Gx5 A5:2 F5+A5+F6 F5+A5+F6 - F4');
  r(101,6,'A4+C5');R(101,7,'C5+F5+C6');
  L(101,0,'D2+D3 D3+A3+C4 Fx3+C4+Fx4 Dn2+Dn3 Dn3+Gn3+Dn4 Dn3+F3+B#3 C2+C3 C3+A3+C4 A3+C4+A4 B#1+B#2');
  P(101,0,1.99,3,5.09,6,7.78,9,22.97);
  trill(102,0,2.04,'G4','A4',8);R(102,2.04,'G4:3.96');
  R(102,6,'B3+F4+G4. F4+B#4+E5 F4+B#4+F5 G4+Bn4+D5+F5+G5 D5+F5+D6 E4+B4+C5+E5');
  L(102,0,'G3+D4+F4:2');L(102,6,'G1+G2 F3+G3+B#3+E4 F3+G3+B#3+D4 C2+C3 Bn3+D4+F4+A4 C3+G3+C4');
  R(103,0,'F4+A4+F5:3 F5:3 F5 E5:1.5 C5:.5 G4+C5:3');
  r(103,3,'F4+A4 B4 B#4 G4+C5 C5 F4 F4 E4:1.5 C4:.5');
  L(103,0,'F1+F2 C3 F3+C4 F3+C4 C3 F2 F1+F2 C3 G3+C4 G3+C4 C3 F2');
  P(103,0,2.58,4,7.98,9,11.12);
  R(104,0,'En5:3 En5:3 En5 D5:1.5 B4:.5 F4+B4:3');
  r(104,0,'En4+G4 A4 En4+B4 En4+A4 D5 G4+C5 F4+C5 B4 En4 En4 D4:1.5 B3:.5');
  L(104,0,'F1+F2 C3 G3+C4 F3+C4 C3 F2 F1+F2 D3 F3+B3 F3+B3 D3 F2');
  quarterPedals(104,[1.96,5.21,7.9,11.6]);
  R(105,0,'Gn4+Dn5:3 Dn5:3 Dn5 A4 B4 Gn4 F4 E4');
  r(105,0,'B3 C4 Dn4 Dn4+B4 Gn4 B3 Dn4+B4 C4 B3 B3');
  L(105,0,'F1+F2 Dn3 Gn3+B3 Gn3+B3 Dn3 F2 F1+F2 Dn3 Gn3+Dn4 Gn3+Dn4 Dn3+An3 Gn3+B3');
  P(105,6,8.1);
  trill(106,0,2.28,'F4','G4',9);run(106,2.28,.72,'E4 F4 Fx4 G4');
  trill(106,3,2.6,'G4','A4',11);run(106,5.6,.4,'Fx4 G4');
  trill(106,6,2.59,'Gn4','A4',11);run(106,8.59,.41,'F4 Gn4');
  trill(106,9,2.58,'G4','A4',11);run(106,11.58,.42,'Fx4 G4');r(106,9,'E4:3');
  G(105,11.99,'F3',.18,'h');L(106,0,'F1+F2 C3 A3 D3+B#3 G3 F2 Cx3+B#3 F3 Cx3+B#3 C3+C4 E3+A3 C3+C4');
  quarterPedals(106,[2.07,5.27,7.94,11.2]);
  R(107,0,'~D4+G4+B#4+G5 D5 G4 G5:3 An5 G5:1.5 En5:.5 En5:3');
  r(107,3,'G4+B#4+D5 C5+En5 G4+D5+F5 An4+B#4+D5+F5 En5 G4+C5 An4+C5 G4:1.5 En4:.5');
  L(107,0,'F1+F2 D3 G3+B3+D4 G3+B3+D4 D3 F2 F1+F2 En3 G3+C4+En4 G3+C4+En4 En3 F2');
  P(107,0,4.14,6,7.86,9,11.08);
  R(108,0,'Gn5:3 Gn5:3 Gn5 F5:1.5 Dn5:.5 Dn5:3');
  r(108,0,'Gn4+B4+En5 A4+C5 B4+Dn5 Gn4+Bb4+En5 An4+Cn5 A4+Dn5 Gn4+A4+Dn5 Dn5 F4+A4 F4+Bb4 F4:1.5 Dn4:.5');
  L(108,0,'F1+F2 En3 Gn3+B3+En4 Gn3+Cn4+En4 En3 F2 F1+F2 Dn3 F3+A3+Dn4 F3+B3+Dn4 Dn3 F2');
  P(108,0,4.96,6,7.89,9,11.11);
  R(109,0,'A4+E5:3 E5:3 B4 An4:1.5 Gn4:.5 Gn4 F4 E4');
  r(109,0,'Dn4 En4 E4 E4+G4 En4 D4 Dn4+E4 C4 B3 B3 An3 Gn3');
  L(109,0,'F1+F2 Dn3 E3+A3+Dn4 E3+B3+Dn4 Dn3 F2 F1+F2 Dn3 Dn4 Dn4 Dn3 B3');P(109,0,2.46);


  // Printed p. 11. Forty-eight small notes, including a change to
  // ottava and back. Loco is at the E after G-natural.
  run(110,0,3,'Gn3+E4 A3 C4 B3 C4 En4 Dn4 En4 F4 E4 A4 Cn5 B4 C5 En5','R');
  run(110,3,3,'Dn5 En5 F5 E5 A5 Cn6 B5 C6 En6','R');
  run(110,6,3,'Dn6 En6 F6 E6 A6 Cn7 B6 C7 En7 Dn7 B6 Gn6','R');
  run(110,9,3,'En6 Dn6 B5 Gn5 En5 Dn5 B4 Gn4 En4 Dn4 B3 Gn3','R');
  L(110,0,'F1+F2 Dn3 Gn3 Gn3+E4:3 Dn4+E4+B4:3');P(110,0,1.01,3,11.61);
  R(111,0,'F3+F4:2@9');
  for(const x of [3,9])R(111,x,'B4+G5 G4+E5 B4+G5 F4+D5 B4+G5 C4+C5',.5);
  R(111,6,'A4+F5:3');L(111,0,'F1+F2 C3 C4 C4:2 C3 F2 C3 C4 C4:2 C3');
  G(111,3,'B#3 D4',.36,'h');G(111,9,'B#3 D4',.36,'h');
  P(111,0,1.06,2.42,5.11,6,8.12,9,10.93);
  R(112,0,'A4+F5:2');R(112,6,'F4:3');
  L(112,0,'F1 C3 A3 -:2 C3 F2 C3 A3 -:2 C3');
  l(112,3,'B3:3 A3:3 B3:3');
  for(const x of [3,9]){
    R(112,x,'G4 E4 G4 D4 G4 C4',.5);r(112,x+.5,'G3 F3 E3:.5');
  }
  quarterPedals(112,[2.04,5.02,8.71,11.49]);
  // Leggiero. The answering F is followed by the two written rests.
  R(113,0,'A3+F4:2');
  R(113,3.5,'D4 E4 F4 G4 A4 B4 B#4 C5 F5 D5 C5 D5 C5 A4 G4 A4 G4 F4 D4 F4 D4 C4 Cn4 D4 E4 F4 G4 A4 B#4 C5 D5 E5 F5 B5',.25);
  L(113,0,'F1+F2 - C3+F3+A3 D3+F3+B3:2 C3+F3+A3 B2+F3+G3:2 C3+F3+A3 D3+F3+B3:2 F3+B3+D4');
  P(113,0,2.8);
  R(114,0,'A5 F5 E5 D5 F5 D5 C5 B4 A4 G4 F4 A4 B4 C5 D5 E5 F5 G5 A5 B5 B#5 C6 F6 D6 C6 D6 C6 A5 G5 A5 G5 F5 D5 F5 D5 C5 Cn5 D5 F5 A5 B5 C6 D6 E6 F6 G6 A6 B6',.25);
  L(114,0,'F3+A3+C4:2 C3+C4 F3+D4:2 C3+C4 A3+C4+A4:2 A3+C4+F4 G3+D4+F4:2 C4+E4+B4');
  P(114,1.83,3.28,4.66,8.56,9,10.77);
  // The upper and middle descents share a contour but only the first
  // is 8va. Move the final eighteen notes below middle C to the left.
  run(115,0,4.05,'B#6 C7 F7 D7 C7 Bn6 A6 G6 F6 A6 F6 E6 D6 F6 D6 C6 B5 A5 G5','R');
  run(115,4.05,4.06,'F5 A5 F5 E5 D5 F5 D5 C5 B4 A4 G4 F4 A4 F4 E4 D4 F4 D4 C4','R');
  run(115,8.11,3.89,'B3 A3 G3 F3 A3 F3 E3 D3 C3 B2 A2 G2 F2 D2 C2 B1 A1 G1','l');
  L(115,0,'~F3+C4+A4:2');P(115,0,11.92);
  B(116,0,'F1.@8');
  R(116,2,'C5+C6. F5+F6@6 - C4+C5. F4+F5:2@8');
  L(116,2,'C3+C4. F3+F4@7 - C2+C3. F1+F2:2@9');
  P(116,2,4.04,5,7.98);
  return {events,pedals};
}



// Each bar has an explicit phrase shape. The first five values are
// quarter-note BPM, the second five the singing line's touch, at eighth
// offsets 0, 3, 6, 9 and 11½. Neither 6/8 half is mechanically copied.
const shape={
   1:[53,63,68,70,64, 88,86,77,74,68],
   2:[72,81,86,83,77, 72,66,61,56,53],
   3:[78,72,57,52,60, 54,48,42,38,37],
   4:[67,74,71,77,74, 56,51,54,54,51],
   5:[75,79,77,80,72, 54,53,55,57,58],
   6:[75,69,76,73,71, 60,65,69,75,58],
   7:[68,78,72,67,64, 69,62,57,61,64],
   8:[69,74,80,76,74, 67,69,72,78,67],
   9:[71,80,82,76,71, 76,70,65,61,64],
  10:[70,76,83,79,73, 66,72,70,62,56],
  11:[76,70,77,80,75, 61,60,54,62,66],
  12:[76,79,83,81,78, 65,67,71,76,81],
  13:[76,84,86,80,71, 71,72,67,74,83],
  14:[66,62,82,89,82, 90,93,80,68,56],
  15:[76,83,78,84,73, 62,56,63,54,46],
  16:[70,73,77,79,75, 57,58,60,62,57],
  17:[73,81,83,77,73, 61,63,67,72,76],
  18:[79,86,81,88,79, 71,65,70,62,54],
  19:[72,78,73,81,76, 60,65,64,69,77],
  20:[72,79,85,75,71, 76,71,84,68,62],
  21:[74,81,87,79,73, 72,73,82,65,58],
  22:[71,83,75,81,71, 65,61,54,55,49],
  23:[69,77,81,84,74, 52,57,64,73,82],
  24:[70,76,80,75,69, 84,71,64,71,58],
  25:[72,84,78,75,69, 67,64,55,52,60],
  26:[68,72,80,83,76, 61,64,68,74,77],
  27:[73,85,80,73,65, 75,70,63,56,51],
  28:[72,77,82,85,74, 66,74,69,60,53],
  29:[74,78,82,87,80, 70,76,68,63,69],
  30:[77,80,84,86,77, 73,76,79,83,70],
  31:[74,76,81,78,70, 76,72,68,75,81],
  32:[71,78,84,72,49, 86,86,81,64,65],
  33:[60,77,73,74,64, 87,74,68,64,55],
  34:[66,65,60,52,44, 58,54,49,45,39],
  35:[45,71,81,85,79, 40,42,47,51,53],
  36:[81,86,83,91,85, 52,49,53,55,60],
  37:[87,93,91,88,81, 61,60,57,53,50],
  38:[80,85,83,76,61, 47,48,53,60,64],

  39:[64,71,76,81,74, 61,54,48,46,45],
  40:[73,82,85,88,85, 48,48,51,56,57],
  41:[82,90,91,83,79, 56,61,65,65,56],
  42:[77,84,78,73,78, 62,58,57,51,48],
  43:[83,77,86,91,82, 52,63,50,48,43],
  44:[79,87,90,93,89, 47,51,54,59,61],
  45:[85,92,94,85,79, 60,63,68,66,58],
  46:[78,86,80,74,79, 59,55,57,49,45],
  47:[84,75,85,91,83, 53,64,52,49,46],
  48:[77,83,87,85,84, 52,55,59,60,65],
  49:[84,89,87,82,74, 62,59,54,48,45],
  50:[76,83,89,86,72, 51,56,64,72,79],
  51:[74,83,88,91,86, 84,78,74,71,66],
  52:[82,91,88,93,82, 72,76,80,73,61],
  53:[80,88,82,76,79, 68,73,72,62,53],
  54:[87,75,84,92,82, 54,68,48,56,67],
  55:[75,85,90,94,87, 85,80,76,72,69],
  56:[84,93,88,92,83, 73,78,81,76,67],
  57:[80,87,83,75,81, 72,75,71,62,54],
  58:[86,74,82,88,80, 55,65,49,53,61],
  59:[78,86,90,87,81, 60,55,60,67,71],
  60:[80,89,92,77,66, 68,63,62,76,69],
  61:[75,70,62,52,45, 67,68,73,76,81],
  62:[79,85,91,86,84, 75,70,64,72,76],
  63:[85,95,90,85,80, 80,74,66,61,57],
  64:[82,88,97,91,85, 60,64,71,76,80],
  65:[86,94,89,86,79, 81,75,67,63,57],
  66:[82,87,92,86,84, 62,70,66,61,63],
  67:[83,92,95,98,90, 65,73,80,74,66],
  68:[84,90,92,88,86, 59,55,53,61,67],
  69:[85,94,90,84,79, 69,65,59,62,71],
  70:[83,91,87,75,62, 68,64,59,54,49],
  71:[72,80,77,65,52, 55,53,51,46,41],

  72:[57,63,66,61,56, 56,54,58,61,54],
  73:[60,58,66,63,56, 54,61,57,58,52],
  74:[60,62,68,60,58, 55,60,58,55,54],
  75:[56,63,66,63,56, 56,54,50,53,49],
  76:[60,66,69,61,57, 51,55,60,55,50],
  77:[58,64,67,58,48, 53,52,49,47,43],
  78:[56,49,66,78,72, 52,64,59,55,57],
  79:[65,75,77,73,64, 59,55,58,52,48],
  80:[59,72,84,90,79, 57,49,56,64,72],
  81:[76,91,89,82,70, 70,64,60,53,46],
  82:[66,74,82,85,78, 50,53,51,60,66],
  83:[79,86,78,67,50, 62,59,66,73,80],

  84:[66,74,81,77,74, 86,84,81,85,71],
  85:[75,84,79,73,67, 77,72,70,78,82],
  86:[69,76,82,80,76, 84,79,75,81,70],
  87:[74,85,89,81,73, 82,78,72,68,75],
  88:[72,79,85,88,78, 77,86,80,75,65],
  89:[75,82,88,92,83, 82,87,81,73,77],
  90:[79,81,85,89,83, 82,81,85,86,78],
  91:[76,80,85,83,77, 84,80,75,80,84],
  92:[72,78,83,75,51, 80,84,88,92,91],
  93:[64,84,89,87,86, 97,90,86,92,94],
  94:[87,95,91,86,82, 93,87,84,88,92],
  95:[86,92,96,90,86, 92,85,86,93,96],
  96:[87,95,92,89,84, 95,89,86,91,92],
  97:[85,93,97,95,87, 91,87,85,91,94],
  98:[89,97,98,94,90, 93,96,98,93,87],
  99:[88,93,91,86,87, 91,88,84,91,97],
 100:[86,94,90,84,80, 97,93,87,91,95],
 101:[82,90,86,76,68, 95,91,92,99,94],
 102:[67,71,65,54,42, 98,93,85,83,79],
 103:[72,81,85,80,74, 87,79,77,80,69],
 104:[76,84,87,79,72, 82,79,74,70,65],
 105:[73,81,84,79,74, 70,68,66,64,62],
 106:[75,80,84,82,75, 60,64,71,79,83],
 107:[70,79,85,78,74, 88,84,81,77,72],
 108:[75,82,85,79,74, 79,75,71,68,63],
 109:[72,79,82,76,70, 68,66,64,60,55],
 110:[59,71,82,92,85, 61,60,66,71,68],
 111:[65,77,73,76,69, 86,59,55,50,44],
 112:[66,75,70,71,65, 49,46,42,39,37],
 113:[61,68,79,85,81, 39,38,41,45,49],
 114:[80,85,91,92,85, 49,46,51,54,59],
 115:[83,92,96,89,73, 57,60,67,78,90],
 116:[65,68,58,54,52, 90,99,96,84,79]
};


const form=[
  [1,'Allegretto'],[4,'舟行'],[6,'Cantabile'],[14,'Leggiero'],
  [20,'高音与回声'],[24,'双颤音'],[32,'渐弱与停顿'],
  [35,'Poco più mosso'],[39,'A 大调 · Sotto voce'],[43,'Sempre piano'],
  [51,'八度对答'],[62,'Poco più mosso II'],[71,'颤音过门'],
  [72,'Meno mosso'],[78,'Dolce sfogato'],[82,'渐慢的华彩'],
  [84,'Tempo primo'],[93,'Più mosso'],[103,'Tempo primo · 低音持续'],
  [110,'Calando'],[113,'Leggiero · 尾声'],[116,'Fine']
];
// The fermatas at 32 and 92 are on sixteenth rests, after the keys
// have risen. These exceptionally short tempo dips stay in those rests.
const inflections={
  1:[1.5,57,8,71],3:[5,63,7.5,48],5:[10.5,77],6:[8,79,10.5,76],7:[1.5,75,5,76],
  8:[1,66,8.5,79],9:[5.5,77,8,79],11:[2,71,10,85],12:[10.5,84],
  14:[2,63,4.5,70,10.5,87],16:[8.5,76],17:[5,84,8.5,79],19:[5,72],
  20:[2,69,5.5,88,8,84],21:[2,72,5.5,89,8,86],23:[10.5,82],24:[1.5,73,8,83],
  26:[1.5,63],28:[1.5,68,8,84],29:[2,69,8,86],30:[7.5,88],
  32:[8,80,10,61,10.5,28,11,31],33:[1.5,68],
  34:[5.5,63,8,55,10.5,49],35:[1.5,54,5,78],38:[10,71],
  39:[2,67,5,75],41:[5.5,89,9.5,80],42:[4,82,7.5,74],
  43:[2,90,4,79],45:[5.5,90,10.5,80],46:[4,85,7.5,76],47:[2,89,4,80],
  50:[5.5,87,10.5,81],52:[5,93],53:[5.5,81,8,79],54:[2,93,4,80],
  56:[5,94],57:[5.5,83],58:[2,91,4,78],60:[7.5,95,10.5,62],61:[5,68,10.5,49],
  63:[5.5,90],65:[5,92],67:[5,97,10,96],68:[2,86],70:[5.5,93,8,84,10.5,65],
  71:[4.5,82,8,69,11,55],72:[2,60,7.5,64,10.5,59],73:[4.5,64,8,68],74:[5,68,8.5,62],
  75:[5,67,10,61],76:[5,71,8,66],77:[1.5,62,7.5,64,10,52],
  78:[2,50,4,53,5,61,7.5,75,10,79],79:[2,71,5,79,8,73],
  80:[2,63,4.5,80,8,87,10.5,89],81:[1,81,4.5,90,8,86],82:[1,63,5,78,10.5,84],
  83:[5,83,7,75,10.5,56],84:[1.5,70,8,80],85:[4,85,10.5,70],
  86:[1.5,67,7.5,84],88:[1,69,7.5,86],89:[1,71,7.5,91],90:[7.5,90],
  92:[8,81,10,66,10.5,30,11,34],93:[1.5,74,5,90],95:[5,92,8,95],
  97:[4.5,94],98:[4.5,99,8,97],100:[5,93],101:[7,84,10.5,65],
  102:[2,69,5,67,7.5,61,10.5,48],103:[1.5,77,8,84],
  105:[5,84,10,78],106:[7,86,10.5,80],107:[1.5,77],109:[7.5,80,10.5,73],
  110:[1,57,2,63,4.5,75,7.5,89,8.5,94,10.5,91],
  111:[1.5,61,2.5,69,8,78],112:[2,68,8,68],113:[1.5,58,3.5,71,7.5,83],
  114:[2,84,4.5,89,10.5,90],115:[1,85,4,94,8,93,10.5,83],
  116:[1.5,61,2,64,4.5,63,5.5,61,7,56]
};
const points=[0,3,6,9,11.5];
function touch(m,x){
  const row=shape[m];
  const i=points.findLastIndex(t=>x>=t-1e-7);
  if(i===4)return row[9];
  const u=(x-points[i])/(points[i+1]-points[i]);
  return row[i+5]+(row[i+6]-row[i+5])*u;
}
function conduct(p,P){
  p.sections=form.map(([m,name],i)=>({name,start:beat(m),end:beat(form[i+1]?.[0]??117)}));
  p.markers=p.sections.map(({start:beat,name})=>({beat,type:6,text:name}));
  for(const t of p.tracks)t.clips=p.sections.map(s=>({...s}));
  P.events.setKey(p,'A',beat(39));P.events.setKey(p,'F#',beat(84));
  // Interpolate duration rather than BPM, on monotone cubic segments.
  // One tempo over each sixteenth is the exact mean time of that slice.
  const a=[];
  for(let m=1;m<=116;m++){
    const add=(x,value)=>a.push({q:beat(m,x)*4,seconds:15/value});
    points.forEach((x,i)=>add(x,shape[m][i]));
    const extra=inflections[m]||[];
    for(let i=0;i<extra.length;i+=2)add(extra[i],extra[i+1]);
  }
  a.sort((x,y)=>x.q-y.q);a.push({q:p.midiEnd*4,seconds:a.at(-1).seconds});
  const slope=(x,y)=>(y.seconds-x.seconds)/(y.q-x.q);
  a.forEach((b,i)=>{
    const u=i?slope(a[i-1],b):0,v=i+1<a.length?slope(b,a[i+1]):0;
    b.tangent=u*v>0?2*u*v/(u+v):0;
  });
  let last;
  for(let i=1;i<a.length;i++){
    const x=a[i-1],y=a[i],width=y.q-x.q;
    if(!(width>0&&Number.isInteger(width)))throw Error('Overlapping tempo knots at '+x.q);
    const integral=t=>{
      const t2=t*t,t3=t*t2,t4=t2*t2;
      const w=t3-t4/2;
      return width*(x.seconds*(t-w)+y.seconds*w+width*(
        x.tangent*(t2/2-2*t3/3+t4/4)+y.tangent*(t4/4-t3/3)));
    };
    for(let j=0;j<width;j++){
      const bpm=Math.round(15/(integral((j+1)/width)-integral(j/width)));
      if(!last)p.bpm=bpm;
      else if(last!==bpm)p.tempos.push({beat:(x.q+j)/4,bpm});
      last=bpm;
    }
  }
}


// Both tracks use the same piano. Share the broad chords in the Meno
// mosso between the hands. Otherwise follow the engraving's voice leading.
function hand(e,index){
  const {m,x,part,keys}=e;
  if(part==='l'&&(m===39||m>=72&&m<=74))return 0;
  if(part==='L'&&m>=75&&m<=76&&keys.length===4)return index>1?0:1;
  if(part==='L'&&m===76&&x===6&&index===2)return 0;
  if(part==='L'&&m===78&&x===0)return index?0:1;
  return 'LBlh'.includes(part)?1:0;
}
function voicing(e,index){
  const {part,m,x,d,keys,weight}=e;
  const note=keys[index],top=index===keys.length-1;
  const lead=touch(m,x),dyad=keys.length===2,octave=keys.at(-1)-keys[0]===12;
  const shortFigure=m===110||m===113&&x>0||m>=114&&m<=115;
  let tone=lead;
  if(part==='R'){
    // Sing out the top of the thirds. In the later octaves leave a
    // lighter middle than either of the two outside notes.
    if(!top)tone*=dyad?(octave?.8:.75):index?.61:.73;
    if(m>=4&&m<=13||m>=24&&m<=31||m>=84&&m<=91){
      if(d>=3&&top)tone+=2;
      if(x===11&&d<=1)tone-=2;
    }
    if(m===20||m===21){if(x===2&&note<80)tone*=.7;}
    if([43,47,54,58].includes(m)&&x>3&&note<66)tone*=.73;
    if(m>=39&&m<=50&&d>=3)tone+=3;
    if(m>=51&&m<=60&&note<70&&d<=1&&keys.length===1)tone*=.8;
    if(m===72||m===73||m===74||m===75)tone+=d>=5?4:-2;
    if(m>=78&&m<=83&&d<=.6)tone+=note>92?1:-2;
    if(shortFigure){
      // The distant top is not a new forte. Place the thumb lightly
      // below its neighbours, then bring out the descending line.
      tone+=note>=95?-3:note<66?-1:1;
      if(m===110)tone-=5;
    }
    if(m===116&&!top)tone+=3;
  }else if(part==='o'){
    tone*=m===71?.91:(m===23&&x>=6||m===24)?.79:.84;
    if(!top)tone*=.72;
  }else if(part==='g'||part==='h'){
    tone*=top?.72:.55;
  }else if(part==='r'){
    tone*=m===1?.8:m>=39&&m<=50?.64:m>=103&&m<=109?.67:.7;
    if(!top)tone-=5;
    if(d>=3)tone+=3;
  }else if(part==='l'){
    tone*=m===115?.96:m===21||m===39?.78:.68;
    if(!top)tone-=4;
  }else{
    // The weight belongs to the low bass at the beginning of each
    // sweep. Release the returning eighths before the next descent.
    const bass=note<=42,down=x===0||x===6,group=x%3===0;
    if(m===1)tone*=index?.84:.96;
    else if(m<=3)tone*=.81;
    else if(m===35)tone*=.94;
    else if(m===38)tone*=.73;
    else if(m===116)tone*=index?.72:.84;
    else if(m>=72&&m<=76){
      tone*=index>1?.65:index?.55:.63;
      if(d>=2)tone+=2;
    }else if(m>=78&&m<=81){
      tone*=x===6?.76:.67;
      if(x===0&&!index)tone+=4;
    }else{
      const thick=m>=84&&m<=102;
      const rocking=m>=39&&m<=49;
      tone*=thick?.6:rocking?.62:.65;
      if(x%6===0&&bass)tone+=x===0?6:4;
      else if(group&&bass)tone+=2;
      else if(x%3===2)tone-=3;
      if(d<=.5)tone-=3;
      if(index===0&&dyad&&octave&&bass)tone+=2;
      if(index>0){
        if(dyad&&octave)tone-=bass?7:5;
        else if(!top)tone-=8;
        else tone+=m===20||m===21?6:-3;
      }
      if(m>=4&&m<=13||m>=24&&m<=31||m>=84&&m<=89){
        if(x===4||x===10)tone+=3;
        if(x===5||x===11)tone-=2;
        if(x===3.5||x===9.5)tone+=2;
      }
      if(rocking&&!group)tone-=2;
      if(m===23&&down)tone-=3;
      if(m>=93&&m<=101&&!down&&!bass)tone-=2;
      if(m===115)tone-=4;
    }
  }
  return Math.max(19,Math.min(111,Math.round(tone+weight)));
}
// Short delays are intentional entries of the singing line against a
// settled bass. Rapid passages and the octave replies stay together.
const lean={
  1:{3:12},6:{3:26},7:{6:13},8:{3:19},10:{3:22},11:{3:14},
  14:{3:23},19:{0:13},25:{6:15},28:{3:20},29:{3:16},33:{6:14},
  39:{0:22},40:{0:18},42:{0:17},44:{0:22},48:{0:20},49:{0:12},
  59:{0:15},62:{0:11},72:{0:16},73:{0:12},75:{0:20},78:{3:34},
  79:{0:16},80:{0:21},85:{6:14},86:{3:18},88:{3:17},89:{3:15},
  93:{0:8},103:{0:14},104:{0:16},105:{0:11},108:{0:14},112:{0:21},113:{0:20}
};
function perform(p,P,{events}){
  const ticks=p.ppq,c=P.clock(p),all=[];
  const slot=(b,ms=0)=>Math.round((ms?c.beat(c.seconds(b)+ms/1000):b)*ticks);
  for(const e of events){
    const {m,x,d,keys,part,short,roll}=e;
    const pos=beat(m,x),sing=part==='R',fast=d<=.4;
    const phrased=sing&&x+d>=11.99&&[2,3,7,9,10,19,27,33,34,38,47,61,70,77,81,101,102,109,112].includes(m);
    const finger=short?(d<=.5?.55:.47):
      part==='o'?.91:part==='g'||part==='h'?.79:
      fast?(m>=113?.94:1.01):
      d>=3?(sing?.982:.96):
      phrased?.86:sing?(d>=1?.975:.94):part==='r'?.93:
      part==='l'?.94:d<=.5?.82:d>=2?.9:m>=39&&m<=50?.79:.84;
    for(const [i,midiNote] of keys.entries()){
      const velocity=voicing(e,i),track=hand(e,i);
      // Spread only chords marked with an arpeggio in the source.
      const spread=roll?(m===107?102:m===115?70:m===90?66:84):0;
      const ms=roll?spread*(midiNote-keys[0])/(keys.at(-1)-keys[0]):sing?lean[m]?.[x]||0:0;
      const start=slot(pos,ms);
      let end=slot(pos+d*finger/2,ms*.33);
      // The pedal catches the low key while the hand opens to reach
      // the grace notes in bar 90 and the upper G-sharp in 107.
      if(m===90&&x===6&&sing&&!i)end=slot(pos,151);
      if(m===107&&x===0&&roll&&!i)end=slot(pos,91);
      all.push({start,end,midiNote,velocity,track,
        release:Math.max(18,Math.round(velocity*.32+14+(1-finger)*42))});
    }
  }
  // One physical key between the two hands. A restrike lifts that key
  // before the next hammer falls, even across a track or clef change.
  all.sort((a,b)=>a.start-b.start||a.midiNote-b.midiNote);
  const latest=new Map();
  for(const a of all){
    const previous=latest.get(a.midiNote);
    if(previous){
      const gap=a.velocity>78?19:a.velocity>48?24:30;
      previous.end=Math.min(previous.end,slot(a.start/ticks,-gap));
    }
    latest.set(a.midiNote,a);
  }
  for(const {start,end,midiNote,velocity,track,release} of all){
    if(end<=start)throw Error('Piano restrike too soon at '+start/ticks+' key '+midiNote);
    p.tracks[track].notes.push({midiNote,startTime:start/ticks,endTime:end/ticks,velocity,release});
  }
}

// Relative microphone balance, in complete phrases. Do not make every
// change of touch swell an already sounding key. The two hands share
// one damper pedal and enter the same acoustic space.
const balance=[
  [1,109,108],[2,106,103],[3,98,96],[4,99,97],[6,104,94],[8,105,94],
  [11,102,91],[14,111,97],[16,102,93],[18,104,93],[20,108,98],[22,101,95],
  [23,102,94],[24,107,96],[27,104,93],[29,106,94],[32,104,91],[33,105,96],
  [34,98,94],[35,94,97],[36,99,95],[38,101,94],[39,101,90],[40,99,89],
  [43,98,88],[45,102,92],[48,99,88],[50,105,94],[51,109,97],[53,106,94],
  [55,110,97],[58,103,95],[60,105,94],[62,107,97],[65,109,97],[68,103,95],
  [70,101,92],[71,97,89],[72,103,93],[75,100,90],[77,98,88],[78,105,95],
  [80,104,93],[81,105,95],[82,102,91],[84,108,95],[86,107,95],[89,109,97],
  [91,106,94],[93,111,98],[97,112,99],[100,110,98],[102,109,96],[103,107,96],
  [105,102,94],[107,106,97],[109,102,95],[110,104,94],[111,103,95],
  [112,98,92],[113,98,89],[114,100,90],[115,103,102],[116,110,103]
];
const colour=[
  [1,61,57,55],[3,56,52,50],[4,58,54,48],[6,60,53,52],[14,63,55,48],
  [18,60,54,47],[23,59,54,43],[24,61,54,51],[29,62,55,50],[32,59,53,45],
  [34,55,51,51],[35,56,53,54],[39,57,51,45],[43,58,52,42],[48,56,50,44],
  [51,61,54,49],[55,62,55,47],[59,59,54,45],[62,61,54,49],[68,60,52,51],
  [71,57,50,54],[72,55,51,49],[76,56,51,52],[78,60,53,58],[80,62,53,55],
  [82,61,52,48],[84,61,54,51],[89,62,55,49],[92,60,54,43],[93,63,55,50],
  [97,64,56,48],[102,61,54,54],[103,60,54,51],[107,61,54,49],[110,60,52,48],
  [111,59,54,52],[113,58,51,47],[115,60,58,43],[116,62,56,54]
];
// A vibrating string is struck again on a real piano. With a binary
// damper and independent samples each restrike could leave another
// whole copy ringing. Renew the pedal during the two long exposed
// trills. Keep the same lifts in both hands and retain the outer stars.
const refresh=[
  [23,1.94],[23,4.85],[23,6.08],[23,8.07],[23,9.69],
  [24,1.06],
  [71,1.92],[71,3.83],[71,5.68],[71,7.46],[71,9.14],[71,10.82]
].map(([m,x])=>beat(m,x));
function automate(p,P,{pedals}){
  const c=P.clock(p),tick=p.ppq;
  for(const t of p.tracks){
    const send=(number,value,at)=>t.events.push({type:'cc',beat:Math.round(at*tick)/tick,number,value});
    const right=t.channel===0;
    send(7,127,0);send(10,right?66:61,0);
    for(const [m,r,l,room] of colour){
      send(74,right?r:l,beat(m));send(91,room,beat(m));
    }
    let last;
    for(const [i,[m,r,l]] of balance.entries()){
      const next=balance[i+1],a=right?r:l,b=next?next[right?1:2]:a;
      const span=beat(next?.[0]||117)-beat(m);
      for(let j=0;j<span;j+=.75){
        const u=j/span,value=Math.round(a+(b-a)*(3-2*u)*u*u);
        if(value!==last)send(11,value,beat(m)+j);
        last=value;
      }
    }
    for(const [down,up] of pedals){
      // Catch after the bass strikes. The star is the damper lift,
      // including the last one before the four eighths of silence.
      const wait=down===0?0:down>=beat(113)?.031:down>=beat(72)&&down<beat(84)?.052:.042;
      send(64,127,c.beat(c.seconds(down)+wait));
      for(const at of refresh)if(down<at&&at<up){
        send(64,0,at);send(64,127,c.beat(c.seconds(at)+.068));
      }
      send(64,0,up);
    }
    t.events.sort(P.events.compare);
  }
}
function create(P){
  const p={...P.create(),title,key:'F#',ppq:960,beatsPerMeasure:12,denominator:8,
    clickClocks:36,midiEnd:beat(117),tracks:[
      P.track('0:0',0,{name:'钢琴右手',channel:0,color:'#a99af1',level:1.98,roomSend:.27}),
      P.track('0:0',1,{name:'钢琴左手',channel:1,color:'#64c7dc',level:1.88,roomSend:.25})
    ]};
  conduct(p,P);
  const score=notation();
  perform(p,P,score);
  automate(p,P,score);
  P.events.compile(p);
  return p;
}
module.exports={title,create,notation,pitch,beat};
