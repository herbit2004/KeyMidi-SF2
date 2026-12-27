'use strict';
// Igor Stravinsky. Le Sacre du printemps, première partie, Introduction.
// First full score, Berlin, Éditions Russes de Musique, plate R.M.V. 197b
// (1921), printed pp. 3–11, before rehearsal 13. See docs/rite.md.
const {ppq,metre,parts,curve,realise,vocabulary}=require('./rite-score');
const clock=metre(75,{1:4,2:3,3:4,4:2,5:3,7:2,8:3,9:2,13:3,14:2,
  19:3,21:2,24:3,25:2,52:3,53:2,54:3,56:2,58:3,59:2,
  62:3,65:2,67:3,69:2,70:3,74:2});
const {at}=clock;
const tri=4/3,six=2/3,five=4/5,ten=2/5;
function notation(){
  const {notes,part}=parts(clock);
  const B=part('bn'),R=part('reeds'),D=part('contra',-12);
  const O=part('ob'),E=part('eh',-7);
  const A=part('cl',-3),Bb=part('cl',-2),P=part('dcl',2);
  const Bass=part('bcl',-14),BassF=part('bcl',-2);
  const H=part('horn',-7),HF=part('horn',5),T=part('tr',2);
  const F=part('fl'),G=part('fl',-5),Pic=part('pic',12);
  const V=part('upper'),C=part('low'),L=part('low',-12);
  const pizz=part('plucked'),bassPizz=part('plucked',-12);
  // Trills are counted over the sounding span, including the written
  // tie. Dotted slurs and dynamics are performed, never sampled as audio.
  const trill=(p,b,x,len,lo,hi,v=70,count=Math.round(len*2.25))=>{
    for(let i=0;i<count;i++){
      const y=x+i*len/count;
      let at=y,bar=b;
      while(at>=clock.counts[bar]*4-1e-6){at-=clock.counts[bar]*4;bar++;}
      p(bar,Math.max(0,at),len/count,i%2?hi:lo,v+(i===0?4:i%2?-5:0));
    }
  };
  // Printed p. 3. Bassoon I in tenor clef, solo ad libitum.
  // The two small notes belong before the B of the main group. The
  // long opening fermatas are in the tempo map, not extra written beats.
  const fiveBird='C5 B4,C5|B4 G4 E4 B4';
  const fall='A4 C5 B4,C5|B4 A4 D5 G4|A4';
  B(1,0,1,'_C5:4 B4,C5|B4 G4 E4 B4',85);
  B(1,8,tri,'_A4 C5 B4,C5|B4 G4 E4 B4',83);
  B(2,0,2,fall,82);
  B(3,0,five,fiveBird,80);
  B(3,4,10,'~A4 C5:6',82);
  H(2,0,16/3,'~G#4 A4:32/3',69);H(3,4,10,'G#4',68);
  // 1. Nested triplet on the last beat, piano in both clarinets.
  B(4,4,4/9,'C5:4/3 B4,C5|B4 G4 B4 C5|Bb4:4/3',79);
  B(5,0,tri,'A4 B4|Bb4 A4 Ab4:1 C5:1',78);
  A(4,0,6,'E4 Eb4:10/3',63);A(5,tri,8/3,'D4 Db4:16/3',65);
  A(5,8+tri,tri,'C4 Cb4',63);
  Bass(4,0,6,'Bb4 A4:10/3',62);Bass(5,tri,8/3,'Ab4 G4:16/3',63);
  Bass(5,8+tri,tri,'Gb4 F4',62);
  P(5,4,8+tri,'E4',73);
  P(6,tri,tri,'C#4 E4|D4 B3 D4|C4 A3:8/3',73);
  A(6,0,tri,'Bb3 A3 Ab3 G3 Gb3 F3 E3',61);
  Bass(6,0,tri,'E4 Eb4 D4 Db4 C4 Cb4 Bb3',58);
  A(6,8,52/3,'E3',62);Bass(6,8,52/3,'Bb3',62);
  B(6,8+2*tri,tri+4,'C5',83);B(7,4,1,'B4,C5|B4 G4 E4 B4',82);
  B(8,0,2,fall,81);
  A(8,4+tri,tri,'F3 F#3:10/3 F3:2',62);
  Bass(8,4+tri,tri,'B3 C4:10/3 Cb4:2',62);
  B(9,0,five,fiveBird,80);B(9,4,28,'~A4',78);
  A(9,0,10,'E3',59);Bass(9,0,10,'Bb3',57);
  // 2. The English horn emerges above the last sustained A.
  A(10,0,24,'~E3',60);Bass(10,0,24,'~Bb3',60);
  E(10,0,2,'G#4 C#5 B4,C#5|A#4:4/3 G#4:4/3 C#5:4/3',80);
  E(11,0,six,'G#4,C#5|A#4:4/3 G#4:4/3 C#5 - - D#5 A#4:4/3 C#5 G#4',79);
  E(12,0,8,'~A#4',76);
  // 3. Bass clarinet II reads in bass clef. The clef change matters:
  // down a whole step here instead of a compound ninth.
  Bass(13,0,8/3,'F4 E4:4/3 Eb4:4 D4:4',62);
  BassF(13,0,12,'A2',62);Bass(14,0,2,'.C#4',68);BassF(14,0,2,'.G#2',68);
  B(13,0,2,'D5 G4|A4',72);B(13,4,five,fiveBird,74);B(13,8,16/3+4,'~A4',76);
  E(14,0,2,'G#4 C#5 B4,C#5|A#4:4/3 G#4:4/3 G#4,C#5|A#4:16/3',80);
  E(15,4,tri,'A4 G#4 G#4,C#5|A#4:8/3',78);
  E(16,tri,8/3,'G#4,C#5|A#4 G#4:4',78);
  E(17,0,six,'D#5 C#5 A#4 C#5 B4 G#4 A#4:2 G#4,C#5|A#4:3',79);
  B(14,4+tri,tri,'G#4 A4|G4',80);B(15,0,six,'F#4 A4|G4 F#4 D#4:2',83);
  R(14,0,tri,'B3+F#3:16/3 A#3+F3 A3+E3',86);
  const pairA='G#3+D#3:2 A3+E3 A#3+E#3 B3+F#3 A#3+F3 A3+E3:2';
  const pairB='G#3:2 A3 A#3 A3 G#3 G3:2';
  R(15,0,1,pairA,86);R(16,0,1,pairB,85);R(16,0,1,'D#3',82);R(17,0,1,'F#3',82);
  const motif='F#3:2 G3 G#3 A3 G#3 G3:2',lower='C#3:2 D3 D#3 E3 D#3 D3:2';
  B(16,0,1,'D#3:2 E3 E#3 E3 D#3 D3:2',82);B(17,0,1,motif,80);
  R(17,0,1,lower,81);

  // p. 4. Reeds in thirds and fifths before the two oboe entries.
  B(18,0,1,'F#3',79);
  R(18,0,1,motif,79);R(18,0,1,lower,78);
  R(19,0,1,motif+' F#3:2 G#3 G3',77);R(19,0,1,lower+' C#3:2 D#3 D3',76);
  R(20,0,2,'G#3+B2',70);
  E(18,1,1,'C#5 B4 G#4 A#4:4',76);
  E(19,0,1,'D#5:2 C#5,E5|C#5 A#4 D#5:2 C#5,E5|C#5 A#4',77);
  E(19,8,six,'D#5 C#5 A#4 C#5 B4 G#4',78);E(20,0,1,'A#4',71);
  // 4. The repeated D sharp of Oboe II is measured in sixes.
  const obPulse=(b,x,v)=>O(b,x,six,'>D#5:4/3 D#5 D#5 D#5 D#5',v);
  obPulse(20,4,86);obPulse(20,8,85);O(21,0,12,'D#5',86);
  obPulse(22,4,82);O(23,0,8,'D#5',80);obPulse(24,0,76);O(24,4,8,'D#5',76);
  // The two players take over the trill before the outgoing one rests.
  // A single clarinet channel carries that unison without retriggering
  // its upper neighbour a few milliseconds later.
  trill(A,20,0,20,'B4','C5',66,48);trill(A,22,0,16,'B4','C5',66,38);
  trill(A,24,0,11.4,'B4','C5',68,27);A(24,11.4,.3,'C#5 D5',62);
  H(20,0,22,'F#3+D#4+B4',63);H(22,0,28,'F#3+D#4+B4',61);
  const turn='Bb4 C5:2/3 Bb4:2/3 C5:2/3 Bb4';
  Bass(21,0,1,turn,81);Bass(23,0,1,turn,78);Bass(24,4,1,turn+' '+turn,79);
  const pluck=(b,x,v)=>{
    pizz(b,x,1,'G#3 D#4:2',v);
    pizz(b,x+1,1,'D#4 A#4 D#5:2',v+5);
  };
  pluck(20,1,83);pizz(21,0,4,'G#3',77);pluck(22,1,79);pizz(23,0,4,'G#3',73);
  pizz(23,5,1,'G#3 D#4:2',72);pizz(23,6,1,'D#4 A#4',72);
  pizz(24,0,2,'D#5',76);pizz(24,4,4,'G#3 G#3',70);
  P(20,8,4+tri,'~G#5',80);
  P(21,tri,tri,'G5 G#5|F#5 E#5 F#5,G#5|F#5 E#5',81);
  P(22,0,2,'D5 G#5:10/3',81);P(22,4+tri,tri,'G5 G#5|F#5',79);
  P(23,0,tri,'E#5 G#5|F#5 E#5',76);
  P(23,4,six,'D5 E5 F#5 E5 F#5 E#5',75);
  P(24,0,4+six,'D5',73);P(24,4+six,six,'E5 G#5 E5 F#5 F5 D5 D#5 G#5 E5 F#5 F5',74);
  P(25,0,1,'D5',70);

  // 5. Each wind line uses its own subdivision. At the same time there
  // are groups of three, six, eight and a trill in the lower flutes.
  F(25,0,six,'A4 D#5 C#5',66);F(25,2,.5,'G#5 F#5 D#6 G#5',67);
  F(25,4,1/3,'G#6:4/3 G#6:4/3 G#5 D#6 F#5 G#5',66);
  F(26,0,six,'D#5 D#5 G#5 F#5 D#6 G#5',68);
  F(26,4,.5,'G#6 G#5 D#6 F#5 G#6:1/4 G#5:1/4 D#6:1/4 F#5:1/4 G#5 F#5',66);
  trill(F,25,0,24,'C#5','D5',62,53);
  trill(G,25,0,24,'D4','E4',62,53);
  O(25,0,tri,'~E5:16/3 C#5 G#5',91);O(26,0,tri,'G#5|E5:16/3 C#5 G#5',90);
  A(25,0,.5,'G5 F#5 F5 E5 F#5 E5 Eb5 D5 C5 G5 F#5 F5 E5 Eb5 D5 C#5',83);
  A(26,0,1,'C5',70);
  A(25,4+six,six,'C4 G#4 E5 G4 C4',72);
  A(26,4+six,six,'C4 G4 E5 G#4 C4',72);
  Bass(25,4,.5,'B5 C#6 C6 B5 Bb5 A5 Ab5 G5',84);
  Bass(26,0,1,'F#5',75);
  H(25,0,6,'C5 _B4:8',76);H(26,6,2,'_C5',77);
  HF(25,0,26,'F2+D3',62);

  // p. 5. Third flute, alto flute in G and cor anglais in parallel.
  O(27,0,tri,'G#5|E5 C#5 G5 G#5,F#5|E#5 C#5 G5',88);
  O(28,0,2,'G#5,F#5|E5',82);
  A(27,0,.5,'G5 F#5 F5 E5 F#5 E5 Eb5 D5 C5 G#5 G5 F#5 F5 E5 Eb5 D5',82);
  A(28,0,1,'C#5',75);
  A(27,0,six,'C4 C4 G#4 E5 G4 C4 C4 C4 G4 E5 G#4 C4',73);A(28,0,1,'G#3',70);
  Bass(27,4,.5,'B5 D6 C#6 C6 B5 Bb5 A5 Ab5',81);Bass(28,0,1,'G5',72);
  H(27,0,2,'C5 _B4:4 _C5:4',76);HF(28,0,2,'F#2',60);
  // 6. Two clarinetists cross on a few notes. One player's bass-clef
  // F sharp is shared once on the MIDI channel.
  F(28,0,16,'C#5',69);
  F(30,0,40/3,'C#5',66);F(31,4+tri,tri,'B4 C5',69);
  F(29,4,12+16/3,'D4',67);F(31,4+tri,tri,'E4 Eb4',67);
  G(28,0,tri,'G4 _A4 D5|C5 Bb4:2 A4:2',84);
  G(29,0,.5,'G4:1 E4 G4 E4 G4 E4 G4 E4 G4:2',82);
  G(30,0,.5,'E4 F#4 A4 G4 F#4 E4 F#4 D4 E4:28/3',81);
  G(31,4+tri,tri,'E4 Eb4',79);
  E(28,0,2,'C5 F5 F5|D5:16/3',89);
  E(29,tri,tri,'F5 C5,F5|D5:22/3',87);
  E(30,2,2,'C5 F5 C5,F5|D5:22/3',87);
  E(31,4+tri,tri,'C#5 E5|D5',86);
  R(28,0,16,'B3',78);
  BassF(28,6+six,six,'E2|F#2 F#2',89);
  BassF(29,0,five,'E2|F#2 F#2 F#2 F#2 F#2',86);
  const bassRun='F#2 A2 E3 G#3 F#3 C4 E3 A2';
  BassF(29,4,.5,bassRun,87);BassF(30,0,2,'F#2 E2|F#2',83);
  BassF(30,4,.5,bassRun,85);BassF(31,0,.5,bassRun,82);
  BassF(31,4,.5,'F#2 - E2|F#2:1 F#2:1 F#2:1',78);

  for(const b of [32,33]){
    F(b,0,tri,'A4 C5 B4 D5 B4 C5',72);
    for(const p of [F,G])p(b,0,tri,'D4 Eb4 E4 F4 E4 Eb4',70);
    E(b,0,tri,'C5 E5|D5 C#5 E5 C#5 E5|D5',82);
  }
  F(34,0,2,'A4 C5 A4:16/3',73);
  F(35,tri,tri,'D5 C5 A4:2 C5:2',73);
  F(36,0,2,'B4 D5 B4 C5',73);F(37,0,2,'A4 C5 A4:6',74);
  for(const p of [F,G]){
    p(34,0,2,'D4 Eb4 D4:16/3',71);
    p(35,tri,tri,'Eb4 E4 D4:2 Eb4:2',71);
    p(36,0,2,'E4 F4 E4 Eb4',70);p(37,0,2,'D4 Eb4 D4:8',70);
  }
  E(34,0,2,'C5 E5|D5 C#5:6',81);E(35,2,2,'E5|D5 C5:4/3 E5|D5:4/3 C#5:8/3',81);
  E(36,tri,tri,'E5|D5 C5 C5 E5|D5 C#5',80);
  E(37,0,tri,'C#5 E5|D5 C5 C5 E5|D5 C#5:16/3',79);
  E(38,4,2,'_C5',72);
  trill(V,34,4,30,'A4','B4',66,63);
  F(38,2,six,'A4 C#5 E5 Eb5 Gb5 D5',76);
  F(38,4,six,'Ab5 D5 G5 C6 Bb5',73);
  F(39,0,2,'_F5',72);

  // 7. Oboes in two layers, with alternating bass clarinets and
  // pizzicato cello. The bass clarinets have gone back to treble clef.
  const lowerWind=(bar)=>{
    G(bar,0,tri,'F#4|E4 - G4|E4 - G4|E4 -',73);
    Bass(bar,0,tri,'E5|C5 D4 E5|C5 D4 E5|C5 D4',84);
    pizz(bar,tri,tri,'C3 - C3 - C3',74);
  };
  const upperReeds=(bar,first)=>{
    const skips=first?'F4|A4 F#4 F4|A4 F#4 A4 F#4':'F4|A4 F#4 F4 F#4 F4|A4 F#4';
    A(bar,0,tri,skips,81);
    if(!first)P(bar,bar===40?tri:0,tri,(bar===40?'':'D#5 ')+'D5 D5|C#5 C5 D5|C#5 C5',77);
  };
  const birds=(bar,middle=false)=>{
    O(bar,0,tri,middle?'F#4 D#4 C#5 D5|F#4:4':'F#4 D#4 C#5 D5|F#4 D#4 C#5',85);
    for(const x of middle?[4]:[0,4]){
      Pic(bar,x,five,'G#4 G#5 G#5 D#6 G#5',74);
      trill(F,bar,x,x===4?2.35:2,'G#5','G#5',71,4);
      F(bar,x+2.7,1,'_G#5',72);
    }
  };
  for(const b of [39,40,41,43]){lowerWind(b);upperReeds(b,b===39);}
  for(const x of [0,4])O(39,x,six,'Bb4:4/3 Bb4 Bb4 Bb4 Bb4',83);
  O(39,0,6,'F#4',81);O(39,6,2,'F#4|D#4',79);
  P(39,4,4+tri,'D#5',86);
  H(39,0,24,'A4',64);
  trill(O,40,0,16,'Bb4','C5',73,35);trill(O,43,0,8,'Bb4','C5',71,17);
  for(const b of [40,41,43])birds(b,b===40);
  const call=(b,dyn)=>{
    E(b,0,2,'C5 F5 C5,F5|D5:4',dyn);
    B(b,0,tri,'_D3 _E3 A3|G3 F3:2 E3:2',dyn+4);
  };
  for(const b of [42,44,45])H(b,0,1,'F#4 G#4 F#4 G#4 F#4 G#4 F#4 G#4',76);
  call(42,89);H(43,0,6,'A4',72);call(44,83);
  E(45,0,2,'C5 F5 C5,F5|D5:4',79);B(45,0,2,'D3 E3 G3|F3:4/3 E3:4/3 D3:4/3',80);

  // p. 6, rehearsal 8. Each of the three bass voices is independent.
  // pp. 6–7. The first three groups are ordinary thirty-seconds.
  // The first group marked 10 starts on A, subsequent ones on G.
  const eight='A4 B4 D5 C5 B4 A4 B4 G4',decet='G4 A4 B4 D5 C5 B4 A4 G4 A4 F4';
  G(46,0,8+tri,'G4',78);G(47,tri,tri,'A4 Bb4',78);
  G(47,4,2/3,'C5|B4 A4 G4 A4 F4:4/3',77);
  G(48,0,4,'G4 A4:2 Bb4:2',78);
  G(49,0,2,'A4 B4 C5|B4:2/3 A4:2/3 F4:2/3 G4:1/2 A4:1/2 F4:1/2 G4:1/2',79);
  G(50,0,.5,'G4 A4 D5 C5 B4 A4 B4 G4 '+eight,79);
  const highCall=b=>F(b,0,4,'D#6 C#6:2 D#6|C#5:2',74);
  highCall(48);F(49,0,4,'A#4 G#4:2 G#4|G#5:2',76);highCall(50);
  P(46,0,tri,'D5:16/3 C#5 D5|C5',79);
  P(47,0,tri,'B4 D5|C5 B4 G#4:4',76);
  for(const b of [48,50])P(b,2,tri,'D5:10/3 C#5 D5|C5',83);
  P(49,0,tri,'B4 D5|C5 B4 G#4:4',80);
  function clPulse(bar,high=false){
    const a=high?'G4|D4 B3':'A4|B3 G3';
    A(bar,0,tri,a+' '+a+' '+a,72);
  }
  // The two players exchange the displacement by one triplet.
  for(const b of [46,47,48,49,50,51])clPulse(b,b>48);
  const bassA='D4 Bb3 F#4|C#4 Bb3 F#4|D4 Bb3';
  const bassB='F#4|C#4 Bb3 D4 Bb3 F#4|C#4 Bb3';
  for(let b=46;b<=50;b++){
    B(b,0,tri,b%2?bassB:bassA,84);
    R(b,0,tri,b%2?'C#4 Bb3 F#4|D4 Bb3 C#4 Bb3':'F#4|D4 Bb3 C#4 Bb3 F#4|D4 Bb3',82);
  }
  function contra(b){
    D(b,0,1,'Bb2 B2 Bb2 B2 Bb2:2 B2:2',66);
    trill(D,b+1,0,8,'Bb2','B2',65,8);
  }
  contra(46);trill(D,48,0,8,'Bb2','B2',65,8);D(49,0,2,'Bb2',62);contra(49);
  L(46,0,48,'~Bb2',68);

  F(51,0,4,'A#4 G#4:2 G#4|G#5:2',77);
  G(51,0,.5,eight,78);G(51,4,ten,eight+' A4 F4',78);P(51,0,tri,'B4 D5|C5 B4 G#4:4',81);
  B(51,0,tri,bassB,84);R(51,0,tri,'C#4 Bb3 F#4|D4 Bb3 C#4 Bb3',82);
  trill(D,51,0,8,'Bb2','B2',65,8);

  // p. 7. Oboe I against the triplets and groups of ten in the alto flute.
  const obRun='C5 F4 Bb4 Eb5 F5',obSix=obRun+' C5';
  function flight(b){
    G(b,0,ten,decet,79);
    G(b,4,six,'G4 A4 B4 D5|C5 B4 A4',81);
    trill(G,b,8,8/3,'B4','C5',77,7);
    G(b,8+8/3,1/3,'B4 G4 A4 F4',78);
  }
  flight(52);flight(55);
  for(const b of [53,54]){
    trill(G,b,0,4,'G4','A4',76,9);G(b,4,ten,decet,77);
  }
  trill(G,54,8,4,'G4','A4',76,9);
  G(56,0,ten,decet+' '+decet,77);G(57,0,2,'.G4',73);
  O(52,0,2,'>F5 C5',91);O(52,4,five,obRun,90);O(52,8,4+six,'C5',89);
  O(53,six,six,'F4 Bb4 Eb5 F5 C5',88);
  O(53,4,1/3,'>F5:7/3 Eb5 F5 Eb5 F5 Eb5',91);
  O(54,0,4,'F5',87);O(54,4,1/3,'>F5:7/3 Eb5 F5 Eb5 F5 Eb5',90);
  O(54,8,2,'>F5 C5:14/5',88);
  O(55,0,five,'- F4 Bb4 Eb5 F5 '+obRun,89);O(55,8,six,obSix,88);
  O(56,0,1/3,'>F5:7/3 Eb5 F5 Eb5 F5 Eb5',89);
  trill(O,56,4,3.2,'F5','G5',86,7);
  const dCry='Eb6 Bb5 Db6 Ab5 Eb5',dLead='Eb5:1 Ab5:1 Eb6:1/2';
  P(54,0,1,dLead+' Db6:15/2',99);P(54,10,.4,dCry,95);
  P(55,0,2,'Eb5 Ab5 Eb6:1/2 Db6:19/2',97);
  P(56,2,.5,dCry,92);
  Bb(55,8,.5,'G4 C5 D5 F5 G5 C6 G5 F5',91);Bb(56,0,1,'C5',80);
  F(55,10,1/3,'F4 Bb4 C5 Eb5 F5 Bb5',87);
  F(56,0,.4,'F6 C6 Eb6 Bb5 F5 C5:2',89);
  F(56,6,2/7,'F#4 G4 A4 Bb4 C5 D5 Eb5',83);F(57,0,2,'.F5',80);

  // 10. Two muted cellos, the five bowed double bass parts including
  // natural harmonics (sounding pitch here) and the sixth pizzicato.
  const pedal=4*(at(66)-at(57));
  C(57,0,pedal,'E2',64);
  L(57,0,pedal,'D5+G#4+E4+B3+B2',59);
  const lowReeds=(b,first,second)=>{
    D(b,0,tri,first,80);
    D(b,0,tri,second,78);
  };
  lowReeds(57,'D4|G3 E3 G3 E3 D4|G3 E3','G#3 B2 D4|G#3 B2 G#3 B2');
  lowReeds(58,'G3 E3 D4|G3 E3 G3 E3 D4|G3 E3 G3','D4|G#3 B2 G#3 B2 D4|G#3 B2 G#3 B2 D4|G#3');
  const lowA='E3 D4|G3 E3 G3 E3 D4|G3',lowB='B2 G#3 B2 D4|G#3 B2 G#3';
  lowReeds(59,lowA,lowB);
  lowReeds(60,'E3 G3 E3 D4|G3 E3 G3','B2 D4|G#3 B2 G#3 B2 D4|G#3');
  lowReeds(61,lowA,lowB);
  bassPizz(57,0,tri,'- B2 - B2 - B2',82);
  bassPizz(58,0,tri,'- B2 - B2 - B2 - - B2',80);
  for(const b of [59,60,61])bassPizz(b,0,tri,'B2 - B2 - B2 -',82);
  P(57,4,2,'Eb5 Ab5',98);
  P(58,0,.5,'>Eb6 Db6:11/2 '+dCry,98);
  P(59,4,2,'Eb5 Ab5',98);P(60,0,.5,'>Eb6 Db6:11/2',99);
  E(58,0,2,'C5 F5 C5,F5|D5:4 C5 F5',86);
  E(59,0,2,'C5,F5|D5 C5,F5|D5:4',84);
  E(59,6,1/3,'G5 F5 D5 G5|F5 Eb5 C5',85);
  E(60,0,1,'D5 G5|F5 Eb5 C5 D5:6',86);
  E(61,2,4,'C5,F5|D5',85);E(61,6,six,'F5 Eb5 D5',86);
  A(57,2,2,'G#5 G5:4/3 G#5|F#5:8/3',94);
  A(58,0,tri,'F5 G#5|F#5 F5 D5 G5 G#5|F#5 F5 G#5|F#5 F5',93);
  A(59,0,4,'D5',89);A(59,6,.4,'E5 G#5 E5 F#5 F5',94);
  A(60,0,six,'D5 D#5 G#5 E5 F#5 F5 D5:2 G5:10/3',91);
  A(61,tri,tri,'G5 G#5|F#5',92);A(61,6,six,'F5 G#5|F#5 F5',92);

  // p. 8. Staccato descending septuplets and the first muted trumpet.
  const flutter=(b,x,alto=false)=>{
    const last=x+2<clock.counts[b]*4?[b,x+2]:[b+1,0];
    if(alto){
      G(b,x,2/7,'.G#5 .G5 .F#5 .E#5 .E5 .D#5 .D5',76);G(...last,2,'.C#5',75);
    }else{
      F(b,x,2/7,'.F6 .E6 .Eb6 .D6 .Db6 .C6 .Cb6',73);F(...last,2,'.Bb5',73);
    }
    O(b,x,2/7,'.Bb5+G5 .A5+F#5 .Ab5+F5 .G5+E5 .Gb5+Eb5 .F5+D5 .E5+C#5',77);O(...last,2,'.Eb5+C5',77);
    Bb(b,x,2/7,'.F5 .E5 .Eb5 .D5 .Db5 .C5 .Cb5',74);Bb(...last,2,'.Bb4',74);
  };
  flutter(60,2);
  const fRise='F#4 D#5 G#5 D#6',fFall='G#6 D#6 G#5 D#5 .F#4:2';
  F(59,1,1/3,fRise+':2 '+fFall,74);
  F(60,4.3,1/3,fRise+':2',74);
  F(61,3,1/3,fFall,74);
  const picRise='D#5 G#5 D#6 D#5 .G#5:4/3';
  Pic(59,2,1/3,picRise,66);Pic(60,6,1/3,picRise,66);
  Pic(60,7,1/3,'G#5 D#6 D#5',68);
  Pic(61,0,six,'G#5 D#6 D#5 .G#5',66);
  Pic(61,0,1/3,'G#5:2 G#5 D#5 G#4 D#5 .G#5:4/3',64);
  O(61,0,2,'Ab5 F5:22/5',90);O(61,6.4,.4,'Bb4 Eb5 Gb5 Ab5',90);
  T(61,0,2,'Gb5 Eb5:22/5',81);T(61,6.4,.4,'Ab4 Db5 Fb5 Gb5',80);


  // pp. 9–10. Rehearsal 11. Three levels of fast lines, a trill in
  // violin and alto flute and the slipping harmonics above the pedal.
  // The wind lines repeat in different displacements. The double
  // bass pizzicato offbeats are now reinforced by a cello.
  const down='D#6 D#5 G#5 .G#4:4/3';
  const pivot='D#6 D#5 G#5 D#5 .G#4:4/3';
  const sweep='G#4 D#5 G#5 D#5 D#6:4/3';
  const fUp='G4 C5 F5 Bb5 Eb6',fDown='F6 C6 Eb6 Bb5 F5 Bb4';
  const fArc=fUp+' '+fDown;
  const bbUp='G4 C5 D5 F5 G5 C6 G5',bbRoll=bbUp+' D5';
  const trShake='Ab5:7/3 Gb5 Ab5 Gb5 Ab5 Gb5 Ab5:16/3';
  const r2a='D4|G#3 E3 G#3 E3 D4|G#3 E3',r3a='G3 B2 D4|G3 B2 G3 B2';
  const hornPulse=(b,start,count)=>{
    for(let i=0;i<count;i++)H(b,start+i*2*tri,tri,'.D4+D#4',69);
  };
  const harmonics=(b,x,duration=4)=>{
    // Printed sul Do harmonics; the 7th partial is marked flat.
    const gliss='G4 D5 F5 Bb5 C6 D6 C6 Bb5 F5 D5 C5 G4';
    const scale=duration/12;
    gliss.split(' ').forEach((note,i)=>{
      let m=b,y=x+scale*i;
      while(y>=clock.counts[m]*4-.0001){y-=clock.counts[m]*4;m++;}
      if(m<=65)V(m,Math.max(0,y),scale,note,62+(i<=5?i:11-i));
    });
  };
  flutter(62,0);flutter(63,0);
  // In these three groups the descent belongs to the alto flute.
  flutter(63,10,true);flutter(64,16/3,true);flutter(65,4,true);
  // Piccolo I and II reach unisons briefly. Shared attacks are folded
  // to one MIDI note. Durations are clipped against the next attack.
  Pic(62,8/3,1/3,sweep,67);Pic(62,4,1/3,pivot,65);
  Pic(62,8,1/3,'D#6:4/3 D#5 G#5 D#6:4/3',69);
  Pic(62,4,1/3,'D#6 D#5 G#5 D#5 D#6:4/3 G#4 D#5 G#5:2/3',68);
  Pic(62,8,1/3,'D#6:4/3 '+down,69);
  Pic(63,0,1/3,sweep,69);Pic(63,4+tri,1/3,sweep,68);Pic(63,8+tri,1/3,sweep,68);
  Pic(63,tri,1/3,down,69);Pic(63,4+2*tri,1/3,pivot,68);
  Pic(63,8+tri,1/3,down,70);
  for(const b of [64,65]){
    Pic(b,0,1/3,b===64?sweep:'D#6:4/3 '+sweep,69);
    Pic(b,4,1/3,'D#6 D#5 G#5 D#5 G#4:4/3 D#6 D#5 G#5:2/3',69);
    Pic(b,b===64?tri:0,1/3,down,70);
    Pic(b,b===64?4:8/3,1/3,'D#6 D#5 G#5 D#5 D#6:4/3',70);
  }
  Pic(64,8,1/3,'D#6 D#5 G#5 G#4:4/3 D#6 D#5 G#5:2/3',70);
  Pic(64,8,1/3,'D#6:1 G#4 D#5 G#5 D#5 D#6:4/3',70);
  Pic(65,6,1/3,'G#4 D#5 G#5 D#5 D#6:2/3',70);
  F(62,6,.4,fArc,80);F(63,6,.4,fArc,79);
  F(64,0,.4,fArc,81);F(64,2,.4,fArc,80);
  F(64,16/3,8/15,fArc,82);F(64,10,.4,fUp,80);
  F(65,0,.4,fDown,81);F(65,0,.4,'Bb5 F5 Bb5 Eb6 '+fDown,81);
  F(65,4,.4,fUp+' F6 C6 Eb6 Bb5 F5',83);F(65,6,.4,fUp,81);
  trill(G,62,4,20,'C#5','D5',79,43);
  // Unmeasured trills are kept out of the septuplet descents.
  trill(G,64,0,4,'C#5','D5',78,9);trill(G,64,8,4,'C#5','D5',80,9);
  const obWide='F5 Bb4 Eb5 Gb5 Ab5 F5';
  O(62,0,six,obWide+' Ab5:2',91);
  O(63,0,1/3,'Ab5:7/3 Gb5 Ab5 Gb5 Ab5 Gb5',91);
  O(63,4,six,'Ab5 Bb4 Eb5 Gb5 Ab5 F5 Bb4:2',92);
  O(64,0,2,'Ab5 F5:14/5',92);O(64,4.8,five,'Bb4 Eb5 Gb5 Ab5',92);
  O(64,8,six,obWide,93);O(65,0,2,'.Ab5',94);
  O(65,4,six,'Ab5 F5 Bb4 Eb5 Gb5 Ab5',94);
  E(62,0,1,'D5:2 F5:2/3 Eb5:2/3 C5:2/3 D5:2 G5:2/3 F5:2/3 D5:2/3 F5 Eb5 C5 D5',89);
  E(63,0,six,'F5 Eb5 C5:4/3 G5 F5 D5:2/3 F5:2/3 Eb5:2/3 C5:2/3 D5:10/3',87);
  E(63,10,six,'F5 Eb5 C5',87);
  E(64,0,2,'D5 C5,F5|D5:4 C5,F5|D5:2',90);E(64,8,six,'F5 Eb5 C5 D5:4',88);
  E(65,2,2,'C5,F5|D5',88);E(65,4,six,'G5 F5 D5:4/3 F5:4/9 Eb5:4/9 C5:4/9',89);
  P(62,0,2,'Eb5 Ab5 Eb6:1/2 Db6:11/2',98);P(62,10,.4,dCry,96);
  P(63,0,2,'Eb5 Ab5 Eb6:1/2 Db6:7/2',97);P(63,8,1,'Db6:2 Eb6:1/2 Bb5:1/2 Db6:1/2 Ab5:1/2',96);
  P(64,0,2,'Eb5 Ab5 Eb6:1/2 Db6:3/2',98);
  P(64,6,.4,dCry,97);P(64,8,2,'Eb5',98);P(64,10,.5,'Eb6 Bb5 Db6 Ab5',97);
  P(65,0,2,'Eb5 - Eb5 Ab5',97);
  A(62,0,2,'D5 G#5:10/3',95);A(62,4+tri,tri,'G5 G#5|F#5 F5 G#5|F#5 F5',94);
  const aSix='D5 D#5 G#5 E5 F#5 F5';
  A(63,0,six,aSix+' '+aSix+' D5:2 G5:10/3',94);
  A(64,tri,tri,'G5 G#5|F#5 F5 G#5|F#5 F5 D5 G5 G#5|F#5',95);
  A(65,0,tri,'F5 G#5|F#5 F5 D5 G5 G#5|F#5',95);
  Bb(62,4,.5,bbUp+' F5 C5:2',84);
  Bb(63,0,.5,bbRoll+' '+bbRoll+' C5:2 G4 C5 D5 F5',84);
  Bb(64,0,.5,'G5 C6 G5 D5 G4 C5 D5 F5 G5 C6 G5 F5 C5:2 '+bbUp+' F5',84);
  Bb(65,0,.5,'D5 C5 D5 F5 G5 C6 G5 F5 D5 C5 D5 F5 G5 C6 G5 F5',85);
  BassF(62,8+tri,tri,'E2|F#2 E2|F#2',86);
  BassF(63,2,.5,bassRun+' F#2:2',90);BassF(63,8+tri,tri,'E2|F#2 F#2',88);
  BassF(64,0,1,'E2|F#2 F#2 F#2 F#2',90);BassF(64,4,.5,bassRun+' '+bassRun,92);
  BassF(65,0,2,'F#2',90);BassF(65,2,.5,'F#2:1/4 A2:1/4 E3:1/4 G#3:1/4 F#3 C4 E3 A2 F#2:2',90);
  R(62,0,tri,'- G#3 E3 '+r2a,87);R(62,0,tri,'- G3 B2 '+r3a,87);
  lowReeds(62,'E3 G3 E3 D4|G3 E3 G3 E3 D4|G3 E3','B2 D4|G#3 B2 G#3 B2 D4|G#3 B2 G#3 B2');
  for(const b of [63,65]){
    R(b,0,tri,b===63?r2a+' D4|G#3 E3 G#3':r2a,89);
    R(b,0,tri,b===63?r3a+' G3 B2 D4|G3':r3a,89);
    const u=b===63?'G3 E3 D4|G3 E3 G3 E3 D4|G3 E3 G3':'D4|G3 E3 G3 E3 D4|G3 E3';
    const d=b===63?'D4|G#3 B2 G#3 B2 D4|G#3 B2 G#3 B2 D4|G#3':'G#3 B2 D4|G#3 B2 G#3 B2';
    lowReeds(b,u,d);
  }
  R(64,0,tri,'E3 D4|G#3 E3 G#3 E3 D4|G#3 E3 G#3 E3',88);
  R(64,0,tri,'B2 G3 B2 D4|G3 B2 G3 B2 D4|G3 B2',88);
  lowReeds(64,'E3 G3 E3 D4|G3 E3 G3 E3 D4|G3 E3','B2 D4|G#3 B2 G#3 B2 D4|G#3 B2 G#3 B2');
  hornPulse(62,tri,4);hornPulse(63,0,5);hornPulse(64,tri,4);hornPulse(65,0,3);
  T(62,0,1,'.Eb5',81);T(62,4,1/3,trShake,82);
  T(63,8,five,'Ab4 Db5 Gb5 Ab5 Eb5',82);
  T(64,0,2,'Ab5 Eb5:14/5',83);T(64,4.8,five,'Ab4 Db5 Gb5 Ab5',82);T(64,8,1,'Eb5',81);
  T(65,0,1/3,trShake.replace('16/3','2'),83);
  trill(V,63,4,28/3,'G#4','A4',75,19);
  trill(V,64,4,16/3,'G#4','A4',74,11);
  trill(V,65,0,8,'G#4','A4',76,17);
  harmonics(62,6);harmonics(63,6);
  harmonics(64,0);harmonics(64,2);harmonics(64,16/3,16/3);harmonics(64,10);
  harmonics(65,0);harmonics(65,4,5);harmonics(65,6);
  const pizzPair=(b,line)=>{
    pizz(b,0,tri,line,79);bassPizz(b,0,tri,line,84);
  };
  bassPizz(62,0,tri,'B2',84);pizzPair(62,'- - B2 - B2 - B2 - B2');
  pizzPair(63,'- B2 - B2 - B2 - B2 -');
  pizzPair(64,'B2 - B2 - B2 - B2 - B2');
  pizzPair(65,'- B2 - B2 - B2');

  // 12. Tempo I. The solo returns a semitone lower, emerging from
  // silence. C-flat is intentionally spelled as in the old score.
  B(66,0,1,'_Cb5:4 Bb4,Cb5|Bb4 Gb4 Eb4 Bb4',83);
  B(67,0,2,'Ab4 Cb5 Bb4,Cb5|Bb4 Ab4 Db5 Gb4|Ab4',80);
  B(68,0,five,'Cb5 Bb4,Cb5|Bb4 Gb4 Eb4 Bb4',77);B(68,4,8,'~Ab4',76);
  B(69,0,2,'F4',68);
  trill(Bb,68,4,32,'D4','E4',64,67);
  Bb(71,4,2/3,'D4 D4',62);
  A(71,4+tri,2/3,'Eb4 Bb3 F3 Ab3',82);
  BassF(71,10,2/3,'G3 C4 D3',83);BassF(72,0,40,'Ab2',60);
  P(73,8,20,'F5',58);A(73,8,20,'E5',60);Bb(73,8,20,'Eb4+A3',59);
  H(73,8,20,'Bb4+D5',62);
  V(72,10,6,'D6+G5+B#4+E4+A#3+F#3',63);
  V(73,4,2,'G4+G5+C#5+D#4+A3+E3',62);
  const seed='Db4 Bb3 Eb4 Bb3';
  pizz(69,0,1,seed+' '+seed,88);pizz(70,4,1,seed,84);
  pizz(73,8,1,seed,83);
  for(const b of [74,75])pizz(b,0,1,seed+' '+seed,86);


  return notes;
}

const {en,label}=vocabulary();
label('春之祭','The Rite of Spring');
label('引子','Introduction');
const folders={double:label('双簧与大管','Double reeds'),single:label('单簧管','Clarinets'),air:label('长笛与短笛','Flutes'),brass:label('铜管','Brass'),strings:label('弦乐','Strings')};
const desks=[
  // id, program, channel, family, name, colour, cc7, pan, reverb,
  // release (ms), brightness, entrance delay (1/1000 quarter), cents, clef.
  ['bn','0:70',0,'double',label('第一大管','Bassoon solo'),'#a1a2ec',89,63,34,123,0,0],
  ['reeds','0:70',1,'double',label('第二、三大管','Bassoons II–III'),'#a088d6',66,81,34,123,-1,10,-2,'F'],
  ['contra','0:70',2,'double',label('低音大管','Contrabassoons'),'#8877b6',68,75,30,121,-2,15,0,'F'],
  ['eh','0:69',3,'double',label('英国管','English horn'),'#67cc9d',76,83,38,128,0,15],
  ['ob','0:68',4,'double',label('三支双簧管','Oboes I–III'),'#6acbbb',60,73,40,109,-1,11],
  ['cl','0:71',5,'single',label('A 调与降 B 调单簧管','Clarinets in A & B♭'),'#75bce5',63,56,42,109,0,9],
  ['dcl','0:71',6,'single',label('D 调高音单簧管','D clarinet'),'#9fc8f3',63,45,38,107,-1,7],
  ['bcl','0:71',7,'single',label('两支低音单簧管','Bass clarinets'),'#7399ca',68,51,34,119,-2,16,0,'F'],
  ['fl','0:73',8,'air',label('长笛与中音长笛','Flutes & alto'),'#7ed4e7',56,49,43,97,-1,10],
  ['pic','0:72',10,'air',label('短笛','Piccolos'),'#97e1eb',47,37,44,89,-2,6],
  ['horn','0:60',11,'brass',label('圆号','Horns'),'#efc565',74,43,46,174,-1,17],
  ['tr','0:59',12,'brass',label('弱音高音小号','Muted D trumpet'),'#f2a061',57,84,40,109,-2,11],
  ['upper','0:40',13,'strings',label('独奏小提琴与中提琴','Violin & violas'),'#ffbe80',59,49,38,108,-1,14],
  ['low','0:43',14,'strings',label('低弦与泛音','Basses & cellos'),'#d9788d',61,85,33,165,-1,16,0,'F'],
  ['plucked','0:45',15,'strings',label('拨弦声部','Pizzicato'),'#ee9378',79,67,34,139,0,5]
];

const form=[
  [1,label('高音大管','Bassoon solo')],
  [4,label('1 · 单簧管下行','1 · Descending reeds')],
  [10,label('2 · 英国管','2 · Cor anglais')],
  [13,label('3 · 转快','3 · Più mosso')],
  [20,label('4 · 颤音与拨弦','4 · Trills & pizzicato')],
  [25,label('5 · 长笛与双簧管','5 · Flutes & oboes')],
  [28,label('6 · 低音单簧管','6 · Bass clarinet')],
  [39,label('7 · 两组木管','7 · Wind dialogues')],
  [46,label('8 · 低音大管','8 · Contrabassoons')],
  [52,label('9 · 双簧管独奏','9 · Oboe solo')],
  [57,label('10 · 低弦泛音','10 · Bass harmonics')],
  [62,label('11 · 管弦齐奏','11 · Tutti')],
  [66,label('12 · 大管重现','12 · Tempo I')],
  [69,label('弦乐拨奏','Pizzicato')]
];
const markers=[
  [1,'Lento · Tempo rubato · Solo ad lib.'],[5,'Poco accelerando'],
  [7,'In tempo'],[14,'Più mosso · ♩ = 66'],[28,label('G 调中音长笛','Alto flute in G')],
  [34,label('小提琴颤音','Violin solo · Trillo'),4],[46,label('低音提琴独奏','Bass solo')],[54,label('D 调单簧管 · ff','D clarinet · ff')],
  [57,label('A 调单簧管 · 突出','Clarinet in A · Très en dehors'),2],[60,'Flatterzunge',2],
  [61,label('D 调小号加弱音器','Con sordino · Trumpet in D')],[62,'Sul Do · Glissando',6],
  [66,'Come sopra · ♩ = 50'],[72,label('六支中提琴','Six solo violas'),10],[73,label('圆号加弱音器','Con sordino · Horns'),8]
];
// Lento, quarter = 50. Pause inside each printed fermata by stretching
// part of the beat. All barlines and subdivisions keep their original
// coordinates. A much steadier pulse after Più mosso.
const tempo=[
  [1,50],[1,27,1],[1,38,3],[1,51,4],[1,56,6],[1,33,8],[1,49,9],
  [1,53,12],[1,49,15],[2,48],[2,52,4],[2,54,8],[2,50,10],
  [3,52],[3,47,4],[3,45,9],[3,48,12],[4,50],[4,52,4],[4,48,7],
  [5,50],[5,54,4],[5,56,8],[6,58],[6,60,4],[6,47,7],[6,30,8],[6,42,10],
  [7,50],[7,53,5],[8,49],[8,52,4],[8,49,10],[9,51],[9,34,4],[9,40,6],
  [10,49],[10,52,4],[11,53],[11,50,4],[12,43],[12,27,4],
  [13,50],[13,53,4],[13,37,8],[13,43,10],[14,66],[15,67],[17,68],
  [18,66],[19,65],[19,63,8],[20,65],[22,67],[24,65],[24,64,8],
  [25,66],[26,67],[28,65],[29,66],[31,65],[32,66],[34,65],[36,67],
  [38,65],[39,66],[41,67],[42,64],[43,66],[44,65],[45,64],[46,66],
  [48,67],[50,68],[51,66],[52,64],[52,66,4],[54,67],[55,68],[56,65],
  [57,66],[59,67],[61,66],[62,67],[64,68],[65,67],[65,64,6],
  [66,50],[66,26,1],[66,39,3],[66,50,4],[66,54,6],
  [67,48],[67,51,4],[67,49,10],[68,51],[68,35,4],[68,29,7],[68,44,10],
  [69,50],[70,51],[71,50],[72,49],[73,50],[74,51],[75,52]
];
// Breath shapes. Curves follow individual desks so that the clarinet
// can come forward over the end of a bassoon phrase and vice versa.
const lines={
  bn:[[1,88],[1,90,.6],[1,108,1.5],[1,116,2.3],[1,97,3.65],[1,103,4],[1,110,5],[1,97,8],[1,114,9],[1,105,11],[2,108],
    [2,115,7],[2,107,10],[3,105],[3,98,4],[3,105,5],[3,116,7],[3,108,9],[3,89,12],[4,95],
    [4,103,5],[5,100],[5,80,5.5],[6,85,9],[7,100],[7,108,3],[8,110],
    [8,113,6],[9,105],[9,96,4],[9,115,6],[9,110,7.5],[10,94],[11,81],[12,67],[12,57,4],
    [13,95],[13,108,6],[14,101],[15,106],[16,97],[18,86],[42,108],
    [43,102],[44,100],[45,95],[46,95],[47,101],[49,99],[51,94],
    [51,81,7],[66,84],[66,87,.6],[66,104,1.55],[66,114,2.2],[66,94,3.6],[66,99,4],[66,107,6],
    [67,106],[67,109,6],[68,102],[68,93,4],[68,109,5.5],[68,113,6.4],[68,87,9],[69,72],[69,55,2]],
  reeds:[[14,100],[15,111],[17,104],[18,100],[20,77],[28,92],[29,86],
    [30,73],[46,99],[48,104],[51,101],[51,86,7],[62,105],[65,110]],
  contra:[[46,96],[47,101],[49,90],[50,97],[51,90],[51,74,7],[57,104],
    [59,99],[61,103],[62,105],[65,108]],
  eh:[[10,97],[10,107,4],[11,110],[11,115,4],[12,101],[12,79,6],[13,69],
    [14,111],[15,112],[16,104],[17,108],[18,98],[19,104],[20,84],
    [28,105],[29,111],[30,106],[31,103],[32,100],[34,109],[36,103],
    [38,87],[38,79,5],[42,111],[44,103],[46,94],[58,109],[59,113],
    [61,104],[62,106],[64,104],[65,109]],
  ob:[[20,105],[21,110],[22,105],[24,97],[25,112],[26,116],[28,99],
    [39,109],[41,105],[43,102],[44,97],[52,113],[52,109,4],[53,114],
    [54,112],[55,114],[56,110],[56,91,7],[60,104],[61,111],[63,108],[65,112]],
  cl:[[4,92],[5,96],[6,92],[7,86],[9,81],[10,85],[11,83],[12,65],[12,53,6],
    [20,98],[21,103],[24,101],[25,112],[27,111],[28,103],[39,104],
    [41,108],[43,105],[46,92],[48,97],[50,95],[52,85],[55,110],[56,114],
    [57,117],[58,121],[59,112],[60,118],[62,112],[64,110],[65,114],
    [68,90,4],[69,87],[70,78],[71,65],[71,61,5],[71,101,6],[71,105,8],
    [73,73,7],[74,77],[75,74],[75,69,7]],
  dcl:[[5,98,4],[6,103],[6,88,7],[20,110],[21,117],[22,113],[23,105],
    [24,101],[25,86],[39,108],[41,111],[43,106],[46,108],[47,106],
    [48,112],[51,110],[54,118],[55,116],[56,119],[57,121],[59,116],
    [61,110],[62,116],[64,114],[65,116],[73,72],[74,78],[75,69,7]],
  bcl:[[4,93],[5,95],[6,91],[7,86],[9,82],[10,84],[11,81],[12,61],
    [13,94],[14,86],[21,106],[23,103],[24,110],[25,109],[27,112],[28,108],
    [29,117],[30,116],[31,110],[31,98,6],[39,108],[41,111],[43,108],
    [62,110],[63,113],[65,116],[71,106,9],[72,84],[73,77],[74,76],[75,69,7]],
  fl:[[25,96],[26,100],[28,103],[29,110],[31,104],[33,105],[35,101],
    [37,99],[38,96],[39,94],[41,104],[43,101],[46,102],[48,109],
    [50,108],[51,110],[52,103],[54,108],[55,112],[56,114],[57,94],
    [59,93],[60,98],[61,95],[62,105],[63,109],[64,111],[65,110]],
  pic:[[40,92],[41,101],[43,99],[59,83],[60,86],[61,90],[62,98],[63,100],[65,102]],
  horn:[[2,88],[2,98,6],[3,94],[3,89,7],[3,72,13],[20,91],[21,87],[22,93],
    [24,84],[25,97],[26,102],[27,99],[28,88],[39,92],[40,98],[42,111],
    [43,101],[44,106],[45,100],[46,91],[62,97],[64,100],[65,103],
    [73,82,8],[74,88],[75,86],[75,81,7]],
  tr:[[61,110],[61,98,4],[62,106],[63,99],[64,107],[65,110],[65,99,6]],
  upper:[[34,96],[35,100],[36,96],[37,87],[38,80],[62,100],[63,103],
    [64,107],[65,109],[72,84,10],[73,90,2],[73,74,6]],
  low:[[46,96],[47,105],[49,99],[51,91],[51,81,7],[57,91],[58,99],
    [59,105],[60,99],[61,103],[62,106],[64,109],[65,113],[65,117,7]],
  plucked:[[20,116],[21,101],[22,111],[23,97],[24,89],[25,87],
    [39,105],[41,107],[43,104],[57,105],[59,103],[62,108],[64,111],
    [65,115],[69,113],[70,107],[73,102],[74,111],[75,113]]
};
const shapes=Object.fromEntries(Object.entries(lines).map(([id,pts])=>[id,curve(at,pts)]));
const expression=(id,beat)=>shapes[id](beat);
function graceSize(n){
  return n.bar<=13||n.bar>=66?.055:n.len<.7?.029:.043;
}
function interpret(n){
  const {id,bar,len,mark,key,x}=n;
  const solo=id==='bn'&&(bar<16||bar>=66);
  const detached=mark.includes('.'),accent=mark.includes('>');
  const tenuto=mark.includes('_'),tie=mark.includes('~');
  const short=len<.7;
  const close=bar===65&&x+len>=8-.001;
  const active=bar>=62&&bar<=65;
  const pluck=id==='plucked';
  const etch=id==='pic'||id==='upper';
  let velocity=n.velocity+(accent?7:tenuto?2:detached?-2:0);
  // Point of support at the start of a slur, lighter interior pitches.
  const position=Math.round(x*ppq/4);
  const beat=position%ppq===0;
  if(beat)velocity+=x?1:3;
  else if(!tenuto&&!accent)velocity-=short?3:1;
  if(pluck&&bar>=69){
    velocity+=key===63?4:key===58?-4:0;
    if(x%4===3)velocity-=3;
    if((bar===69||bar>=74)&&x>=4)velocity+=bar===75?1:-2;
  }
  if(key>88)velocity-=3;
  if(key>95)velocity-=4;
  if(active)velocity-=id==='bn'||id==='dcl'||id==='tr'?2:4;
  let gate=len;
  if(detached)gate=len*(short?.76:id==='horn'?.57:.49);
  else if(pluck)gate=Math.min(1.74,len*.73);
  else if(close)gate=Math.max(len*.77,len-.085);
  else if(tenuto)gate=Math.max(len*.93,len-.084);
  else if(tie)gate=Math.max(len*.96,len-.14);
  else if(len>4)gate=len-(solo?.067:etch?.106:.155);
  else if(short)gate=len*(etch?.844:active?.883:.923);
  else if(solo||id==='eh'||id==='dcl')gate=len*(accent?.921:.992);
  else gate=len*(accent?.892:active?.923:id==='horn'?.949:.965);
  // Catch breath on a few written slur endings, without shortening
  // notes that carry across the barline.
  if(solo&&[2,4,5,8,12,67,68].includes(bar)&&x+len>=clock.counts[bar]*4-.01)gate*=.957;
  // Ease across the break between the two neighbouring English horn
  // samples. Let the line rise above the bassoon's sustained A.
  if(id==='eh'&&bar>=10&&bar<=19){
    velocity+=key===61?-5:key===63?5:key===66?2:0;
    if(bar===11&&x<3&&key===66)gate*=.91;
  }
  // Oboe II tongues four short notes after the longer initial D sharp.
  // Rebuild towards the sustained note at the end of each group.
  if(id==='ob'&&bar>=20&&bar<=24&&len===six){
    const i=Math.round(x/six)%6;
    velocity+=[0,0,-4,-2,0,2][i];
    gate*=[1,1,.89,.94,.97,1][i];
  }
  // Let the upper flute lead into the slur. The two inner voices
  // release earlier at the end of the triplets.
  if(id==='fl'&&bar>=32&&bar<=37&&len<=2){
    if(key<69)velocity-=2;
    if(x>=6){velocity-=3;gate*=.91;}
    else if(len===tri&&Math.round(x/tri)%3===1)velocity-=2;
  }
  // At 7 the low clarinets alternate with pizzicato cello. At 8 the
  // C sharp and D move between the bassoons over the returning B flat.
  // Keep the displacement audible, with less weight on each return.
  if((id==='bcl'||id==='cl')&&bar>=39&&bar<=43&&len===tri){
    const i=Math.round(x/tri);
    velocity+=[0,-3,1,-2,-1,-5][i];
    if(i%2)gate*=i===5?.85:.92;
  }
  if((id==='bn'||id==='reeds'||id==='cl')&&bar>=46&&bar<=51&&len===tri){
    const i=Math.round(x/tri);
    if(i%2){velocity-=i===5?5:3;gate*=i===5?.86:.93;}
    else if(id!=='cl')velocity+=key===61?4:-1;
  }
  // At 10–11 the two low reeds and the pizzicato bass already mark
  // the pulse. Lift the unornamented replies under the upper runs.
  if((id==='reeds'||id==='contra')&&bar>=57&&bar<=65&&len===tri&&!n.grace.length){
    velocity-=key<36?3:2;
    if(!close)gate*=.94;
  }
  if(etch&&key>88)gate*=.94;
  if(id==='upper'&&bar===73)gate*=.85;
  // The pedal and closing chord release as a group.
  if(bar===57&&id==='low')gate=len-.24;
  if(bar===73&&len===20||bar===72&&id==='bcl')gate=len-.11;
  return {velocity,gate};
}
function control({id,cc,bend,pc}){
  if(id==='upper')pc(41,at(62));
  if(id==='low')pc(42,at(57));
  const colours={
    bn:[[1,0],[1,4,.76],[1,10,1.5],[1,15,2.3],[1,7,3],[1,0,4],[1,6,8.7],[1,0,10],
      [3,4,5.2],[3,9,7],[3,14,9],[3,9,11],[3,4,13],[4,0],
      [9,4,4.8],[9,10,5.9],[9,14,7],[10,10],[10,13,4],[11,9],[12,5],[13,0],
      [66,0],[66,3,.7],[66,9,1.4],[66,15,2.2],[66,7,3],[66,0,4],
      [68,4,4.8],[68,12,6],[68,15,6.8],[68,9,8],[68,4,10],[69,0]],
    eh:[[10,3],[11,6],[12,12],[12,8,5],[13,0],[28,5],[29,9],[30,7],[31,6],[32,0],
      [42,4],[42,9,6],[43,0],[44,5],[45,7],[46,0]],
    horn:[[2,2],[2,5,8],[3,5],[3,0,12],[39,2],[40,5],[41,4],[42,0]],
    ob:[[21,3],[21,8,3],[22,0],[23,4],[23,10,5],[24,0],[52,5],[56,0]],
    dcl:[[20,3,8],[21,0],[54,4],[55,6],[56,0],[57,3,4],[60,0]],
    low:[[46,2],[48,6],[50,4],[52,0],[57,2],[60,3],[62,4],[65,6],[66,0]]
  };
  for(const [bar,value,x] of colours[id]||[])cc(1,value,at(bar,x));
  // A restrained lip inflection as the bassoon settles onto the very
  // high opening notes. No pitch bends on desks holding chords.
  if(id==='bn'){
    const lip=[[1,-3],[1,0,.35],[1,-2,.85],[1,1,1.35],[1,3,2],[1,1,2.7],[1,0,3.5],[1,2,8],[1,0,9],
      [3,0,4],[3,3,7],[3,2,9],[3,-2,12],[3,0,14],[9,1,4],[9,5,6],
      [10,3],[11,0],[12,-4],[12,-7,5],[13,0],[66,-3],[66,0,.36],[66,-2,.82],
      [66,2,1.55],[66,4,2.1],[66,2,2.85],[66,0,3.5],[68,3,4],[68,4,5.5],[68,0,7.5],[68,-6,10],[69,0]];
    // The first bend is just inside the onset. Program/bend order at
    // absolute tick zero otherwise depends on the destination sequencer.
    for(const [bar,value,x] of lip)bend(value,Math.max(1/ppq,at(bar,x)));
  }
}
const entry={
  id:'rite-opening',file:'rite-opening.json',title:label('春之祭 · 引子','The Rite of Spring · Introduction'),
  credit:label('伊戈尔·斯特拉文斯基','Igor Stravinsky'),
  style:label('芭蕾舞剧 · 第一部','Ballet · Part I'),
  tags:label('春之祭 春天的祭典 大地崇拜 引子 斯特拉文斯基 伊戈尔 Igor Stravinsky Le Sacre du printemps Rite Spring Introduction 1913 1921 ballet Lento bassoon oboe clarinet 大管 巴松 双簧管 英国管 单簧管 复节奏 泛音 变拍子 管弦乐 弱音小号 圆号 长笛 短笛 大提琴 低音提琴','Igor Stravinsky Le Sacre du printemps Rite of Spring Introduction 1913 1921 ballet Lento bassoon oboe clarinet English horn polyrhythm harmonics changing metre orchestra muted trumpet French horn flute piccolo cello double bass'),
  accent:'#a1a2ec',cue:0,spots:[
    {id:'rite-solo',title:label('高音大管','Bassoon solo'),beat:0,patch:'0:70',channel:0,lane:'expression'},
    {id:'rite-cor',title:label('英国管','English horn'),beat:at(10),patch:'0:69',channel:3,lane:'expression'},
    {id:'rite-bcl',title:label('低音单簧管独奏','Bass clarinet solo'),beat:at(29),patch:'0:71',channel:7,lane:'velocity'},
    {id:'rite-ob',title:label('双簧管独奏','Solo oboe'),beat:at(52),patch:'0:68',channel:4,lane:'expression'},
    {id:'rite-gliss',title:label('中提琴泛音','Viola harmonics'),beat:at(62,6),patch:'0:40',channel:13,lane:'velocity'},
    {id:'rite-return',title:label('大管再现','Bassoon reprise'),beat:at(66),patch:'0:70',channel:0,lane:'expression'},
    {id:'rite-seed',title:label('拨弦','Pizzicato'),beat:at(69),patch:'0:45',channel:15,lane:'velocity'}
  ]
};
const song={en,entry,clock,desks,notation,tempo,markers,form,key:'C',folders,
  level:1.48,mono:['bn','dcl','eh','tr'],interpret,graceSize,expression,control};
module.exports={fx:require('../tools/ensemble-mix.cjs').hall('rite-opening'),title:entry.title,ppq,at,entry,en,clock,create:()=>realise(song),notation,desks};
