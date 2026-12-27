'use strict';
// Igor Stravinsky. Le Sacre du printemps. Les Augures printaniers,
// Danses des adolescentes. First orchestral edition, R.M.V. 197b,
// Berlin, 1921, pp. 11–27. Local bars start at rehearsal 13.
// See docs/rite.md for the division into 15 pitched desks and GM drums.
const {ppq,metre,parts,curve,realise,vocabulary}=require('./rite-score');
const clock=metre(172,{1:2,113:3,115:2});
const {at}=clock;
const tri=4/3,six=2/3;
const rehearsal={13:1,14:9,15:17,16:23,17:30,18:35,19:43,20:52,21:60,
  22:72,23:78,24:83,25:89,26:99,27:107,28:115,29:125,30:133,31:141,
  32:149,33:157,34:161,35:165,36:169};
function notation(){
  const {notes,part}=parts(clock);
  const I=part('v1'),II=part('v2'),V=part('va'),C=part('vc'),L=part('cb',-12);
  // The bass channel is free while the basses rest. Carry the two solo
  // violins there from 22, returning to pizzicato basses at 28.
  const S=part('cb'),Pic=part('pic',12),F=part('fl'),G=part('fl',-5);
  const O=part('ob'),E=part('eh',-7),Alt=part('ob',-7);
  const A=part('cl',-3),Bb=part('cl',-2),D=part('cl',2),Es=part('cl',3);
  const bass=part('cl',-14),bassF=part('cl',-2),B=part('bn'),Contra=part('bn',-12);
  const H=part('horn',-7),HF=part('horn',5);
  const T=part('tr'),Tp=part('tr',2),J=part('low');
  const K=part('timp'),drum=part('perc'),chimes=part('eh');
  const times=(first,last,fn)=>{for(let b=first;b<=last;b++)fn(b);};
  function roll(p,b,x,len,lo,hi,velocity,count=Math.round(len*1.125)){
    for(let i=0;i<count;i++){
      let m=b,y=x+i*len/count;
      while(y>=clock.counts[m]*4-1e-6){y-=clock.counts[m]*4;m++;}
      p(m,Math.max(0,y),len/count,i%2?hi:lo,velocity+(i===0?4:i%2?-5:0));
    }
  }
  // p. 11. The famous double-stopped polychord, bottom to top:
  // Fb2 Cb3 | Ab2 Fb3 | G3 Bb3 | Db4 Eb4. The low horns use
  // the historical bass clef, hence +5, rather than -7 semitones.
  // All offsets below are in sixteenths, and accents are zero-based.
  const punches={3:[2,6],5:[2],6:[0],7:[0],8:[2],14:[2,6],16:[2],
    37:[2,6],39:[2],40:[0],41:[0],42:[2]};
  const strings=(b,top=II,power=92,accents=punches[b]||[])=>{
    for(let x=0;x<8;x+=2){
      const marked=accents.includes(x),brass=marked&&b<=42;
      const sign=marked?'>.':'.';
      const v=power+(x===0&&b===1?5:0);
      if(b===35&&x===0){
        // The first violins enter an eighth later. The first attack
        // carries the larger opening voicing in the lower three sections.
        V(b,x,2,'>.Fb3+Bb3+Eb4',102);C(b,x,2,'>.Ab2+G3+Eb4',104);
        L(b,x,2,'>.Fb3+Cb4',102);continue;
      }
      top(b,x,2,sign+'Db4+Eb4',v-2);
      V(b,x,2,sign+'G3+Bb3',v);
      C(b,x,2,sign+'Ab2+Fb3',v+1);
      L(b,x,2,sign+'Fb3+Cb4',v);
      if(brass){
        H(b,x,2,'!.D4+F4+Ab4+Bb4',103);HF(b,x,2,'!.Cb2+Eb2+Gb2+Cb3',101);
      }
    }
  };
  times(1,8,b=>strings(b));
  // 14. English horn in F takes over the four pizzicato pitches from
  // the preceding movement. One bassoon hands the run to the second.
  function dance(b,v=87){
    E(b,0,2,'.Ab4 .F4 .Bb4 .F4',v);
  }
  times(9,12,b=>{
    dance(b,b===9?93:87);
    B(b,0,1,'.G3 .E3 .C3 .G2 .E2 .G2 .B2 .E3',87);
    C(b,0,2,b%2?'E2 G#2 B2 E3':'G3 E3 C3 G#2',88);
  });
  times(13,22,b=>strings(b,II,b<=16?92:88));
  // p. 12. Rehearsal 15. Accented pairs on the upbeats. Each piccolo
  // grace approaches its own octave rather than moving a whole chord.
  times(17,34,b=>dance(b,b<23?87:83));
  Pic(17,2,2,'!.Eb5|F5',83);Pic(17,2,2,'!.C6|F6',80);
  Pic(17,6,2,'!.Eb5|G5',82);Pic(17,6,2,'!.C6|G6',79);
  D(17,2,2,'!.B5 - !.F#5',90);
  Bb(17,2,2,'!.C#5+F#5 - !.A#4+D#5',89);
  I(17,2,2,'!.E5+B5 - !.C#5+G#5',100);
  O(18,0,tri,'Bb4+Bb5 Bb4+Bb5 Bb4+Bb5 ~Bb4+Bb5:6',91);
  T(18,0,tri,'Bb4 Bb4 Bb4 ~Bb4:16/3',88);
  T(19,tri,tri,'Bbb4 Ab4 G4:2 Gb4:2',79);
  O(20,0,2,'>Bb4+Bb5 >Bbb4+Bbb5 .Ab4+Ab5:4/3 .G4+G5:4/3 .Gb4+Gb5:4/3',92);
  I(21,0,tri,'Bb4 Bbb4 Ab4 G4 Gb4 F4',100);I(22,0,tri,'Fb4',82);
  T(22,0,tri,'Fb4 Fb4 Fb4 Fb4:4',82);
  // 16. The trill in the two bassoons is passed between players.
  // Viola triplets continue the printed simile.
  roll(B,23,0,96,'C4','D4',77,107);
  O(25,4,8,'>C4+C5',89);
  for(const b of [26,27,28,29,30,31,32,33]){
    O(b,4,8,'C4+C5',83);
  }
  O(34,4,4,'C4+C5',81);
  const violaA='E4 C4 E4 G4 E4 C4';
  times(24,34,b=>V(b,0,tri,violaA,79));
  function bassPizz(b){
    L(b,0,2,'Eb3 Bb3',86);
    C(b,4,2,'F3 C4',87);
    C(b+1,0,2,'F3',87);
    L(b+1,2,2,'Bb3 Eb3 Bb3',85);
    if(b!==32)C(b+2,0,2,'F3 C4 F3',86);
    L(b+2,6,2,'Bb3',84);
  }
  bassPizz(23);bassPizz(26);bassPizz(29);bassPizz(32);


  // p. 13. Stopped horn and muted trumpets are opposed to short
  // ascending clarinet chords. Written piccolo and D trumpet use
  // different transpositions from the piccolo clarinet.
  for(const b of [26,29]){
    I(b,2,2,'!.G5+D6',100);II(b,2,2,'!.F4+C5',98);C(b,2,2,'!.Eb3+Bb3',99);
    H(b,2,4,'Bb3',89);Tp(b,2,4,'C6',86);T(b,2,4,'Bb3+F4+C5+G5',85);
  }
  for(const b of [26,28,29]){
    const x=b===28?4:6;
    H(b,x,six,'>Bb3 Bb3 Bb3',86);Tp(b,x,six,'>C6 C6 C6',83);
    T(b,x,six,'>Bb3+F4+C5+G5 Bb3+F4+C5+G5 Bb3+F4+C5+G5',84);
    D(b,x,six,'.Bb4 .F5 .C6',90);A(b,x,six,'.Ab4 .Eb5 .Bb5',90);
    Bb(b,x,six,'.C4+F3 .G4+C4 .D5+G4',89);
  }
  for(const b of [27,31])I(b,0,2,'C5 Bb5 A4 G5',80);
  I(28,0,2,'.A4',80);I(30,2,2,'G5 A4 Bb5',83);
  const tripTop='C6 C7 C6 .Bb5:2 A5 Bb5 A5 .G5:2';
  const tripLow='.C6:2 Bb5 C6 Bb5 A5:2 G5 G6 G5';
  const lowFlute='C5 C6 C5 Bb4 C5 Bb4 A4 Bb4 A4 G4 G5 G4';
  for(const b of [27,31]){
    Pic(b,0,six,tripTop,76);Pic(b,0,six,tripLow,76);
    F(b,0,six,lowFlute,90);
  }
  F(27,0,six,'.C6 .B5 .Bb5 .A5 .Ab5 .G5 .Gb5 .F5 .E5 .Eb5 .D5 .Db5',82);
  Pic(28,0,2,'.A5',74);F(28,0,2,'.C5+A4',77);
  // 17. The upward and downward chromatic bursts use three different
  // transpositions. The two piccolo voices answer one another.
  Pic(30,2,2,'.G5 A5:2/3 Bb5:2/3 A5:2/3 .Bb5',77);
  Pic(30,2,six,'G5 G6 G5 .A5:2 Bb5 C6 Bb5',75);
  F(30,2,six,'G4 G5 G4 A4 Bb4 A4 Bb4 C5 Bb4',88);
  F(31,0,2,'.C5',86);
  G(30,2,six,'.Eb5 .E5 .F5 .F#5 .G5 .Ab5 .A5 .Bb5 .B5',87);
  G(31,0,2,'.C6',87);
  const fall='.Bb5 .A5 .Ab5 .G5 .Gb5 .F5';
  D(31,0,six,fall+' .Fb5:1',83);
  Bb(31,0,six,'.A5 .Ab5 .G5 .Gb5 .F5 .E5 .Eb5:2',83);
  A(31,4,six,'.E5 .Eb5 .D5 .Db5 .C5 .Cb5',83);A(32,0,1,'.Bb4',82);
  Bb(31,4,six,'.Ab5 .G5 .Gb5 .F5 .Fb5 .Eb5',84);Bb(32,0,1,'.D5',82);

  // p. 14. Crescendo through the final eighth-note triplet.
  Pic(32,0,six,'A5 Bb5 A5 .Bb5:2 C6 C7 C6 .Bb5:2',75);
  Pic(32,0,six,'.A5:2 Bb5 C6 Bb5 .C6:2 Bb5 C6 Bb5',75);
  Pic(33,0,six,'A5 Bb5 A5 .G5:2',76);
  Pic(33,0,six,'A5:2 G5 G6 G5 .A5:2',75);
  const climb='.C5 .Db5 .D5 .Eb5 .E5 .F5 .F#5 .G5 .Ab5 .A5:2';
  F(32,0,six,climb,85);G(32,0,six,climb,84);
  F(32,0,six,'A4 Bb4 A4 Bb4 C5 Bb4 C5 C6 C5 Bb4 C5 Bb4',86);
  F(33,0,six,'A4 Bb4 A4 G4 G5 G4 .A4:2',83);
  D(32,4,six,fall,84);A(32,6,six,'.G5 .Gb5 .F5',82);
  for(const p of [D,A])p(33,0,six,'.Fb5 .Eb5 .D5 .Db5 .C5 .Cb5 .Bb4:2',84);
  Bb(33,0,six,'.Bb4 .A4 .Ab4 .G4 .Gb4 .F4 .Fb4:2',82);
  Bb(33,2,six,'.D4 .Db4 .C4 .Cb4:2',81);
  I(32,0,2,'A4 Bb5 C5 Bb5',82);I(33,0,2,'A4 G5 A4:4/3 -:4/3 F5:4/3',81);
  I(34,2,2,'Bb5',89);I(34,4+2*tri,tri,'!Bb5+Eb6',103);
  II(33,4+tri,tri,'A3+D4+G4+C5 A3+D4+G4+C5',83);
  II(34,2,2,'D4+G4+C5+F5',91);II(34,4+2*tri,tri,'!D4+G4+C5+F5',104);
  C(33,4+tri,tri,'B2+E3 E3',85);C(34,2,2,'A3+C4',92);
  L(34,0,2,'F4 - F4',92);
  H(34,4+2*tri,tri,'A4',95);
  Tp(33,4+tri,tri,'Bb4 Eb5',77);Tp(34,2,2,'Ab5',82);Tp(34,4+2*tri,tri,'!Db6',96);
  T(33,4+2*tri,tri,'C5',77);T(34,2,2,'G4+C5+F5',83);
  T(34,4+2*tri,tri,'!G4+C5+F5+Bb5',95);


  // pp. 14–15. Reprise with first violins; after 19, the accented
  // strokes are entirely in strings. No extra horn strikes there.
  times(35,42,b=>strings(b,I,93));
  const middle={46:[2,6],50:[2],51:[0],55:[6],56:[2,6],58:[0],59:[2]};
  times(43,69,b=>{
    const marks=middle[b]||[];
    const soft=b>=60?62:b>=55&&b<=59?89:b===46||b===50||b===51?86:65;
    strings(b,I,soft,marks);
  });
  function reedChords(b,x,sequence,v=91){
    // The third bassoon and contrabassoon sound together an octave
    // below the upper pair. Preserve their shared attack once.
    for(const token of sequence.split(' ')){
      const mark=token.startsWith('>')?'>.':'.',k=token.replace('>','');
      B(b,x,2,mark+k+'3+'+k+'2',v);
      x+=2;
    }
  }
  for(const b of [43,60]){
    reedChords(b,2,'>Bb Bb >Bb');reedChords(b+1,0,'Bb >Bb Bb >Bb');
    reedChords(b+2,0,'>Bb Ab G F');reedChords(b+3,0,'G');
  }
  for(const b of [48,64,67]){
    reedChords(b,2,'F G Ab',b===67?98:92);
    reedChords(b+1,0,'Bb Ab G F',b===67?98:92);
    reedChords(b+2,0,'G',b===67?98:92);
  }
  reedChords(53,6,'F',97);reedChords(54,0,'G Ab Bb Ab',98);reedChords(55,0,'G F G',96);
  J(52,2,2,'.F3 .G3 .Ab3',85);J(53,0,2,'.Bb3 .Ab3 .G3 .F3',87);
  J(65,6,2,'.F3',91);J(66,0,2,'.G3 .Ab3 .Bb3 .Ab3',92);J(67,0,2,'.G3 .F3 .G3',90);

  // 21. Slashed grace notes alternate between the two oboes in octaves.
  O(62,2,2,'Ab5|Bb5 Bb5 Ab5|Bb5',93);O(62,2,2,'Bb4 Ab4|Bb4 Bb4',90);
  O(63,0,2,'Bb5 Ab5|Bb5 Bb5 Ab5|Bb5',93);O(63,0,2,'Ab4|Bb4 Bb4 Ab4|Bb4 Bb4',90);
  for(const b of [64,67]){
    O(b,0,2,'Bb5 Ab5 G5 F5',94);O(b,0,2,'Ab4|Bb4 Ab4 F4|G4 F4',90);
  }
  O(65,0,2,'G5',92);O(65,0,2,'F4|G4',92);
  O(66,2,2,'F5 G5 Ab5',92);O(66,2,2,'F4 F4|G4 Ab4',92);
  O(68,0,2,'G5 Ab5 Bb5 Ab5',94);O(68,0,2,'F4|G4 Ab4 Ab4|Bb4 Ab4',94);
  O(69,0,2,'G5 F5 G5',92);O(69,0,2,'F4|G4 F4 F4|G4',92);
  F(64,2,2,'C7|Ab5 - Ab6|F5',94);
  F(66,2,2,'Ab6|F5 - C7|Ab5',94);
  F(67,2,2,'C7|Ab5 - Ab6|F5',94);
  F(68,2,2,'C7|Ab5 - C7|Ab5',95);
  F(69,2,2,'Ab6|F5',94);

  // p. 16. Two successive fermatas over the breaks in the pulse.
  // Here the rests *after* the sforzandi carry the extra time.
  I(70,2,2,'!G3+Bb4+Db5+Bb5',105);II(70,2,2,'!Eb5+F#5',104);
  V(70,2,2,'!C3+G3+Ab4+Db5',106);C(70,2,2,'!C2+C3+G3+C4',105);L(70,2,2,'!C3',107);
  H(70,4,3.4,'>Bb3+Bb4',101);HF(70,4,3.4,'>Bb1+Bb2',101);
  J(70,4,2,'!Eb3+Eb4',103);
  I(71,0,tri,'!D4',105);II(71,0,tri,'!D4',102);
  V(71,0,tri,'!D4 F#4',105);
  C(71,0,tri,'!D3+D4 - .G2 .F2:2',103);
  L(71,0,tri,'!D4 .F#3 .G3 .F2:2',106);
  K(71,0,tri,'>D3 D3 G2',98);
  // Both tubas have the ottava bassa sign under the fermata.
  J(71,4,3.35,'!F1+F2',106);drum(71,4,2,'!C2',106);

  // 22. Piccolos hand off to oboe and clarinet. A brief space precedes
  // the English horn return over two independent trills.
  Pic(72,0,4,'A5,C6,D6|E6 A5,E5,D5|B4',88);
  Pic(72,0,2,'.Db6 .Bb5',88);
  F(72,4,4,'G#6,E6,D6|B5',92);
  O(72,4,2,'.Eb6 .Bb5',95);O(73,0,2,'.Db5 .Bb4',91);
  roll(Bb,72,4,4,'A5','B5',89,5);
  Bb(73,0,six,'A5 D6 A5 F#5 D5 A4 D4:2',90);
  Tp(72,0,2,'.B5 .G#5',87);T(72,4,2,'.Eb5 .Bb4',90);
  J(73,0,2,'.Db4 .Bb3 .Eb3 .Bb2',83);
  II(73,0,2,'Db4 Bb3',90);I(73,4,2,'Eb5 Bb4',90);
  E(73,4,2,'.Bb4 .F4',89);times(74,77,b=>dance(b,83));
  roll(B,73,4,32,'C4','D4',75,35);
  roll(S,73,4,32,'C4','D4',72,35);


  // 23. The motif now belongs to a solo trumpet in C. Clarinetists 2
  // and 3 trade the first sixteenth of a broken chord across the beat.
  for(const b of [78,79,80,82]){
    T(b,0,2,'.Db5 .Bb4 .Eb5 .Bb4',b===78?94:88);
    I(b,0,2,'.G4,A4,B4|C5 - .G4,A4,B4|C5',89);
    II(b,0,2,'.Db5 - .Eb5',91);
  }
  Bb(78,4,1,'.F#4 .A4 .D5 .F#5',90);
  times(79,81,b=>Bb(b,0,1,'.A5 .F#5 .D5 .A4 .F#4 .A4 .D5 .F#5',87));
  Bb(82,0,1,'.A5',87);dance(81,93);
  V(78,5,1,'.G4 .C5 .E5',83);
  times(79,81,b=>V(b,0,1,'.G5 .E5 .C5 .G4 - .G4 .C5 .E5',82));
  V(82,0,1,'.G5',82);C(80,0,2,'Db4 Bb3 Eb4 Bb3',91);C(82,0,2,'Db4 Bb3 Eb4 Bb3',90);
  roll(S,81,0,8,'C4','D4',74,9);

  // pp. 17–19. 24–27. Separate the rubbed, sustained trills from
  // the very dry col legno ostinato. Friction of the wood is suggested
  // with the short pizzicato sample and a narrow articulation.
  times(83,86,b=>dance(b,80));
  times(83,114,b=>{
    const count=clock.counts[b]*2;
    for(let i=0;i<count;i++){
      const x=2*i;
      V(b,x,2,b<85?'.C4':'.F4',b===87?56:62);
      if(b>=85)C(b,x,2,'.C4',b===87?55:63);
      if(b>=86){
        if(b<105)II(b,x,2,i%2?'A4':'G4',b===87?62:70);
        else II(b,x,2,i%2?'.G4+D5':'.F4+C5',68);
      }
      if(b>=87){
        // Sixteenths, slurred in pairs. The extra beat enters twice
        // before 28, with the D-flat moved to beat 2 of the second bar.
        const k=(b===114?['Eb4','Bb3','Db4','Bb3','Eb4','Bb3']:
          ['Db4','Bb3','Eb4','Bb3','Eb4','Bb3'])[i];
        I(b,x,1,k+' '+k,b===87?61:69);
      }
      if(b>=105)Bb(b,x,2,i%2?'.A4+D5':'.G4+C5',70);
    }
  });
  // Bassoons 1–2 and 3–4 alternate the same pitches so the trills
  // can be sustained without interruption. Treble solo violin at the
  // same pitch. In the old score one tremolo beam group spans a bar.
  const len=(a,b)=>(at(b)-at(a))*4;
  for(const b of [83,87,91,95,99,103,107,111]){
    roll(B,b,0,len(b,Math.min(115,b+4)),'C4','D4',b===87?61:69,4*(b===111?12:10));
  }
  B(84,6,1,'C4 E4',73);
  times(85,114,b=>{
    roll(B,b,0,len(b,b+1),'F4','E4',b>=87?65:75,clock.counts[b]*5);
    roll(S,b,0,len(b,b+1),'F4','E4',b>=87?64:73,clock.counts[b]*5);
  });
  roll(S,83,0,len(83,115),'C4','D4',68,330);
  // 25. F horn in a very exposed register, answered by first flute.
  H(89,0,2,'D5 E5:1 C5:1 D5 G5',85);
  H(90,0,2,'F5 E5:1 D5:1 E5 C5',84);
  H(91,0,6,'D5 G5|E5:2',83);H(92,0,25,'~D5',67);
  H(95,2,2,'G5|E5 D5:10',74);
  F(93,0,2,'G5 C6 F6:1 Bb5:1 C6:1 F5:1',71);
  F(94,0,2,'G5 C6 Bb5 A5:1 F5:1',72);
  F(95,0,2,'G5 C6|A5 ~G5:10',70);
  // 26. The oboes start in octaves, resolving onto two adjacent keys.
  O(99,0,tri,'E5+E6 E5+E6 E5+E6 E5+E6:6',84);
  O(100,2,2,'D#6|E5 F5|D#5',83);
  O(102,0,tri,'E5+E6 E5+E6 E5+E6 - D#6|E5:8/3',84);
  O(103,0,2,'F5|D#5',82);
  T(100,4,4+tri,'D5',82);T(101,tri,tri,'Db5 C5 Cb5:2 Bb4:2',82);
  T(103,0,tri,'D5 Db5 C5 Cb5:2 Bb4:2',82);
  T(104,0,2,'D5 Db5 C5:4/3 Cb5:4/3 Bb4:4/3',80);
  // 27. Alto flute in G. Divided second violins and two clarinets
  // continue at the same time. F horn now plays the four-note figure.
  times(107,112,b=>H(b,0,2,'.Ab4 .F4 .Bb4 .F4',86));
  H(113,0,2,'.Ab4 .F4 .Bb4 .F4 .Ab4 .F4',86);
  H(114,0,2,'.Bb4 .F4 .Ab4 .F4 .Bb4 .F4',86);
  G(107,0,2,'Eb5 F5:1 Db5:1 Eb5 Ab5',87);
  G(108,0,2,'Gb5 F5:1 Eb5:1 F5 Db5',86);
  G(109,0,2,'Eb5 Ab5|F5 Eb5:6',88);
  G(111,2,2,'Ab5|F5 Eb5 Ab5',87);
  G(112,0,2,'Gb5 F5:1 Eb5:1 F5 Db5',87);
  G(113,0,2,'Eb5 Ab5 Gb5 F5:1 Eb5:1 F5 Db5',87);
  G(114,0,2,'Eb5 Ab5|F5 Eb5:4 Eb5 Ab5|F5',85);
  F(110,2,2,'Eb6|C6 Bb5:6',78);F(114,10,2,'Eb6|C6',82);


  // pp. 19–21. Fanfare, trilled clarinets and the three-note timpani
  // tuning. Bass clarinet changes clef (and written octave) on p. 21.
  // The sounding alto-flute octave reinforces Flute II below.
  const tune=[
    ['Bb5 C6 Bb5 Eb6','Bb5 C6:1 Ab5:1 Bb5 Eb6','Eb5 F5:1 Db5:1 Eb5 Ab5'],
    ['Db6 C6 C6 Ab5','Db6 C6:1 Bb5:1 C6 Ab5','Gb5 F5:1 Eb5:1 F5 Db5'],
    ['Bb5 Eb6 Ab6 Eb6','Bb5 Eb6 Ab6:1 Db6:1 Eb6:1 Ab5:1','Eb5 Ab5 Db6:1 Gb5:1 Ab5:1 Db5:1'],
    ['Bb5 Eb6 Db6 C6','Bb5 Eb6 Db6 C6:1 Bb5:1','Eb5 Ab5 Gb5 F5:1 Eb5:1'],
    ['C6 Ab5 Bb5 Eb6','C6 Ab5 Bb5 Eb6','F5 Db5 Eb5 Ab5'],
    ['Ab6 Eb6 Bb5 Eb6','Ab6:1 Db6:1 Eb6:1 Ab5:1 Bb5 Eb6','Db6:1 Gb5:1 Ab5:1 Db5:1 Eb5 Ab5'],
    ['Bb5 C6 Bb5 Eb6','Bb5 C6 Bb5 Eb6','Eb5 F5 Eb5 Ab5'],
    ['Db6 C6:1 Bb5:1 C6 Ab5','Db6 C6:1 Bb5:1 C6 Ab5','Gb5 F5:1 Eb5:1 F5 Db5']
  ];
  const route=[0,1,2,3,0,1,3,4,5,5,1,6,7,0,7,3,2,3];
  const upper=[
    'Bb4+Bb5 C5+C6 Bb4+Bb5 Eb5+Eb6',
    'Db5+Db6 C5+C6 C5+C6 Ab4+Ab5',
    'Bb4+Bb5 C5+C6 Bb4+Bb5 Eb5+Eb6',
    'Db5+Db6 C5+C6 C5+C6 Ab4+Ab5',
    'Bb4+Bb5 Eb5+Eb6 Db5+Db6 C5+C6',
    'Bb4+Bb5 Eb5+Eb6 Ab5 Eb5+Eb6',
    'Bb4+Bb5 Eb5+Eb6 Db5+Db6 C5+C6'
  ];
  // Crotales are written in treble clef at 29. While they sound,
  // the English horn's few notes share the oboe desk.
  times(115,132,b=>{
    const [one,two,alto]=tune[route[b-115]];
    F(b,0,2,one
      .split(' ').map(note=>'.'+note).join(' '),b<=118?88:b>=127?84:82);
    F(b,0,2,two,b>=127?83:78);G(b,0,2,alto,b>=127?87:83);
    if(b>=126)O(b,0,2,upper[b-126],b===126?89:84);
    if(b>=127){
      O(b,0,4,'Gb4',78);Alt(b,0,4,'Db5+G5',76);
      H(b,0,4,'_G3+Ab4',91);HF(b,0,4,'_Bb1+D3',90);
      Bb(b,0,2,['- - A3 D4','A3','A3 D4 A3','- - A3 D4','A3','A3 D4 A3'][b-127],70);
      const reply=['F2 C3','- C3 F2 C3','- - - C3','F2 C3','- C3 F2 C3','- - - C3'];
      bassF(b,0,2,reply[b-127],73);
    }
    if(b>=125){
      Pic(b,0,2,'.Eb6|Ab5 - >Bb5 Eb5',71);Pic(b,0,2,'>Ab5 Eb5 .Eb6|Bb5',71);
      chimes(b,0,4,'Ab5 Bb5',75);
      drum(b,0,4,'A5 A5',78);
    }
    Bb(b,0,1,'.F5 .C6 .Ab5 .D5',83);
    roll(Bb,b,4,4,'Eb5','F5',80,5);
    roll(Bb,b,0,4,'Eb5','F5',80,5);
    Bb(b,4,1,'.G5 .C6 .Bb5 .D5',83);
    J(b,0,2,'Db4 Bb3 Eb4 Bb3',78);
    K(b,0,2,'Db3 Bb2 Eb3 Bb2',b<119?56:b<125?62:68);
    II(b,0,2,'Bb4+Eb4 Gb5+C5 C5+F4 Ab5+C5',79);
    // All bass pizzicati now share one sample so three solo cellos
    // can simultaneously project the trumpet cantabile.
    const stroke=(b-115)%3;
    if(stroke===0){L(b,0,2,'Eb3 Bb3',81);S(b,4,2,'F3 C4',84);}
    if(stroke===1){L(b,2,2,'Bb3 Eb3 Bb3',80);S(b,0,2,'F3',84);}
    if(stroke===2){L(b,6,2,'Bb3',81);S(b,0,2,'F3 C4 F3',84);}
  });
  Bb(115,0,len(115,127),'~A3',73);bass(115,0,len(115,127),'~C4',73);
  Contra(115,0,len(115,133),'~Eb3',73);
  for(const b of [115,118,121,124,127,130]){
    roll(B,b,0,24,'F4','Gb4',76,26);roll(B,b,0,24,'C4','D4',76,26);
  }
  for(const b of [115,119,128])Es(b,0,2,'>.G5',89);
  for(const b of [116,120,125,127,129])Es(b,0,2,'>.Bb5',90);
  for(const b of [118,121,130,132])Es(b,4,2,'>.Bb5',90);
  // Trumpets 1–4 in C, mp cantabile. Their solo cello doubling is
  // string tone at written pitch, not a transposed bass line.
  const blockA='Db4+F4+Gb4+Bb4',blockB='Eb4+Gb4+Ab4+C5',blockC='F4+Ab4+Bb4+Db5',blockD='Gb4+Bb4+C5+Eb5';
  const chordA=b=>{
    T(b,0,4,'_'+blockA+' _'+blockA,79);C(b,0,4,'_Bb4 _Bb4',91);
  };
  const chordB=b=>{
    T(b,0,2,blockB+' '+blockC+' '+blockD+':4',81);C(b,0,2,'C5 Db5 Eb5:4',91);
  };
  const chordC=b=>{
    T(b,0,4,blockC+' '+blockB,79);C(b,0,4,'Db5 C5',91);
  };
  for(const b of [119,120,123,125,128,131])chordA(b);
  for(const b of [121,124,126,129,132])chordB(b);
  for(const b of [122,127])chordC(b);
  T(130,2,6,blockA,77);C(130,2,6,'Bb4',87);
  // Desks 5–6 enter on top of the divided viola figure and become a
  // two-voice violin trill. The actual lower viola continues to 30.
  I(122,0,8,'Ab5',85);
  roll(I,124,0,8,'F5','G5',82,9);
  roll(I,126,0,14,'F5','Gb5',82,15);roll(I,126,0,14,'F4','Gb4',81,15);
  I(127,6,six,'F5+F4 Eb5+Eb4 Db5+Db4',81);
  for(const b of [128,130]){
    roll(I,b,0,6,'C5','D5',80,7);roll(I,b,0,6,'C4','D4',80,7);
    I(b,6,six,'C5+C4 D5+D4 Eb5+Eb4',82);
  }
  I(129,0,2,'F5+F4 F5+F4:2/3 Eb5+Eb4:2/3 Db5+Db4:2/3',81);
  roll(I,129,4,4,'C5','D5',81,5);roll(I,129,4,4,'C4','D4',81,5);
  roll(I,131,0,16,'F5','Gb5',81,18);roll(I,131,0,16,'F4','Gb4',80,18);
  const thirdA='Bb5+Gb5 Ab5+F5 Gb5+Eb5 F5+Db5 Eb5+C5 Db5+Bb4 C5+Ab4 Bb4+Gb4';
  const thirdB='Ab5+F5 Gb5+Eb5 F5+Db5 Eb5+C5 Db5+Bb4 C5+Ab4 Bb4+Gb4 Ab4+F4';
  V(121,0,1,'F5,Gb5,Ab5|Bb5 Ab5 Gb5 F5 Eb5 Db5 C5 Bb4',87);
  for(const b of [123,125,126,127,128,129,130,131,132]){
    V(b,0,1,'F5,Gb5,Ab5|'+(b%2?thirdA:thirdB),86);
  }
  roll(V,128,0,8,'Ab5','Bb5',75,9);
  for(const b of [130,132])V(b,0,1,'Ab4,Bb4,C5|Db5 C5 Bb4 Ab4 Gb4 F4 Eb4 Db4',76);
  V(131,0,1,'Db5,Eb5,F5|Gb5 F5 Eb5 Db5 C5 Bb4 Ab4 Gb4',77);


  // pp. 21–22. Three cellos in TENOR clef against a rocking bass.
  // The inner triplet exchange and pairs of sixteenths are independent.
  const soli=[
    'F4 Fb4 Eb4 D4','Fb4 Eb4 D4 Db4','Eb4 D4 Db4 C4','G4 Gb4 F4 Fb4',
    'Eb4 D4 Db4 C4','A4 Ab4 G4 Gb4','G4 Gb4 F4 Fb4','F4 Fb4 Eb4 D4'
  ];
  const sulG=[
    'F4 Gb4 Fb4 F4 Eb4 Fb4 D4 Eb4','Fb4 F4 Eb4 Fb4 D4 Eb4 Db4 D4',
    'Eb4 Fb4 D4 Eb4 Db4 Ebb4 C4 Db4','G4 Ab4 Gb4 G4 F4 Gb4 Fb4 F4',
    'Eb4 Fb4 D4 Eb4 Db4 Ebb4 C4 Db4','A4 Bb4 Ab4 Bbb4 G4 Ab4 Gb4 G4',
    'G4 Ab4 Gb4 G4 F4 Gb4 Fb4 F4','F4 Gb4 Fb4 F4 Eb4 Fb4 D4 Eb4'
  ];
  const plucks=[
    ['Cb4 D4 F4','Fb4 G4 Bb4'],['Cb4 D4 F4','Fb4 G4 Bb4'],
    ['Cb4 D4 F4','Fb4 G4 Bb4'],['C4 Eb4 Gb4','Ab4 Cb5 D5'],
    ['D4 F4 Ab4','Fb4 G4 Bb4'],['Eb4 Gb4 A4','Gb4 Cb5 D5'],
    ['Eb4 Gb4 A4','F4 Ab4 Cb5'],['Gb4 A4 C5','Ab4 Cb5 D5']
  ];
  times(133,140,b=>{
    const k=b-133,low=k<3||k===4,v=[64,67,77,76,74,79,80,82][k];
    L(b,0,2,['Eb3 Bb3 F4','F4 Bb3 Eb3 Bb3','F4 - F4 Bb3'][k%3],v-2);
    C(b,0,2,'Db4 Bb3 Eb4 Bb3',v-5);C(b,0,2,soli[k],v+4);
    V(b,0,1,sulG[k],v+1);
    II(b,0,tri,plucks[k][0],v+3);II(b,4,tri,plucks[k][1],v+2);
    I(b,0,2,low?'.F4 .Ab4 .G4 .Bb4':'.A4 .C5 .Cb5 .D5',v+1);
    I(b,0,2,low?'.Cb4 .D4 .Db4 .Fb4':'.Eb4 .Gb4 .F4 .Ab4',v-1);
  });
  function stab(b,x,pic,a,other,vl,va){
    Es(b,x,2,'!.'+pic,85);Bb(b,x,2,'!.'+a+'+'+other,86);
    bass(b,x,2,'!.'+a,85);II(b,x,2,'!.'+vl,90);V(b,x,2,'!.'+va,86);
  }
  stab(135,2,'F5','E5','Bb4+C5','Bb4+Bb5','C4');
  stab(135,6,'G5','F#5','C5+D5','Bb4+C6','Fb5');
  V(133,6,2,'.Cb4',75);V(136,6,2,'.C4',75);V(139,6,2,'.C4',77);
  stab(137,2,'F5','E5','Bb4+C5','Ab5','Ab4+Bb4');
  stab(138,0,'F#5','F5','A4+Eb5','A5','Eb4+Eb5');
  stab(139,0,'F#5','F5','A4+Eb5','A5','Eb4+Eb5');
  stab(140,2,'A5','Ab5','Ab4+C5','E5+C6','Gb4+C5');
  // At 31 the new key signature cancels the flats. The two pairs of
  // bowed minor/major seconds have alternating up/down strokes.
  times(141,148,b=>{
    O(b,0,2,'.C5+D5 .A4+F5 .D5+E5 .A4+G5',79);
    O(b,0,2,'.D4 .F4 .E4 .G4',80);
    for(let x=0;x<8;x++){
      II(b,x,1,'.C5+D5',x%2?79:82);V(b,x,1,'.C4+D4',x%2?81:84);
    }
  });
  times(141,156,b=>E(b,0,2,'.G4 .E4 .A4 .E4',b<149?80:89));
  Pic(141,0,2,'A5 D6|A5:1 G5:1 A5 D6',76);
  Pic(142,0,2,'C6,D6|C6 B5:1 A5:1 B5 G5',76);
  Pic(145,0,2,'.A5 .D6 G6:1 C6:1 D6:1 G5:1',78);
  Pic(146,0,2,'A5 D6 C6,D6|C6 B5:1 G5:1',77);
  for(const b of [141,145]){
    HF(b,2,4,'>Eb2 >D3',91);HF(b+1,2,4,'>C#3 >D2',89);
    Contra(b+2,2,4,'>Ab3 >G3',94);Contra(b+3,2,4,'>F#2 >G2',92);
  }
  for(const [b,x] of [[143,2],[143,6],[147,2],[148,0]]){
    I(b,x,2,'!.D4+C5+D5',93);C(b,x,2,'!.C4+D4',95);
  }
  // p. 23. The running sixteenths arrive one section at a time,
  // starting with the lower violas on the second sixteenth of 32.
  const calls='E4+G4+Bb4+D5 D4+F#4+A4+C5';
  times(149,156,b=>{
    H(b,0,2,calls+' '+calls,90);
    T(b,0,2,'.A4 .C5 .B4 .D5',b<=152?79:84);
    if(b<=152){
      O(b,0,2,'.Eb5+G5+A4+C5 - .Eb5+G5+A4+C5',88);
      I(b,0,1,'.Eb5+G5+A4+C5 .Eb5+G5+A4+C5 - .Eb5+G5+A4+C5 .Eb5+G5+A4+C5 .Eb5+G5+A4+C5 - .Eb5+G5+A4+C5',89);
    }
  });
  const turn='A5:2 B5 G5 A5:2 B5 G5';
  for(const b of [149,150]){
    F(b,0,1,turn,89);G(b,0,2,'D5 G5|E5 D5 G5|E5',88);
    D(b,0,2,'G5 D6|A5 G5 D6|A5',87);
    Bb(b,0,1,'B4:2 C#5 A4 B4:2 C#5 A4',87);
  }
  D(151,0,2,'.G5',85);
  F(151,0,2,'A5 D6 C6,D6|C6 B5:1 A5:1',88);F(151,6,2,'B5',84);
  G(151,0,2,'D5 G5 F5,G5|F5 E5:1 D5:1',87);
  Bb(151,0,2,'B4 E5 D5,E5|D5 C#5:1 B4:1',86);
  F(152,0,2,'B5 G5 A5 D6|B5',87);G(152,0,2,'E5 C5 D5 G5|E5',86);
  Bb(152,0,2,'C#5 A4 B4 C#5',85);
  times(149,152,b=>{
    V(b,0,1,(b===149?'-':'A4')+' A3 B3 C4 D4 Eb4 F4 G4',87);
    if(b>=150)V(b,0,1,(b===150?'-':'C5')+' C4 D4 Eb4 F4 G4 A4 B4',88);
    if(b>=151)II(b,0,1,(b===151?'-':'Eb5')+' Eb4 F4 G4 A4 B4 C5 D5',89);
    if(b===152)II(b,1,1,'G4 A4 B4 C5 D5 Eb5 F5',90);
  });
  for(const b of [149,151,153]){
    C(b,2,4,'F3 Eb3',92);C(b+1,2,4,'F2 G2',91);
    B(b+1,2,4,'>F2 >G2',90);
  }
  B(153,2,4,'>F2 >Eb2',90);
  L(153,2,4,'F3 Eb3',87);


  // pp. 23–27. The grazioso tune migrates through piccolo, Flute II
  // and two divisi desks. Preserve the 2+1+1+2+2 and 2+2+2+1+1 variants.
  const cantus=[
    'A5 D6|B5:1 G5:1 A5 D6',
    'C6 B5:1 A5:1 B5 G5',
    'A5 D6|B5:1 G5:1 A5 D6|B5',
    'A5 D6 C6 D6|B5:1 G5:1',
    'A5 D6|B5 A5 D6',
    'A5 D6 G6:1 C6:1 D6:1 G5:1',
    'A5 D6 C6 B5:1 G5:1',
    'A5 B5:1 G5:1 A5 D6'
  ];
  const picSequence=[0,1,2,3,4,1,5,6,7,1,5,6,7,1,5,6,7,5,5,6];
  times(153,172,b=>{
    const i=picSequence[b-153],song=cantus[i];
    Pic(b,0,2,song,b<157?76:b<161?80:84);
    if(b<161)F(b,0,2,song,b<157?85:90);
    if(b>=161){
      II(b,0,2,song,92);
      if((b-161)%4===3)I(b,0,2,b===172?song:'A5 D6 C6 B5:1 G6:1',92);
    }
  });
  G(153,0,2,'D5 G5|E5:1 C5:1',86);F(153,0,2,'A5,B5|A5',82);
  // Short sixteenths under the melody. The gaps at x=2 and 6
  // matter: the repeated notes in the clarinets answer on x=3 and 7.
  times(153,158,b=>{
    O(b,0,1,'.Eb5+G5+A4+C5 .Eb5+G5+A4+C5',89);
    const end=b<=154?'Eb5+G5+A4+C5':b===156?'F5+G5+B4+D5':'F5+A5+B4+D5';
    O(b,4,1,'.'+end+' .'+end,91);
  });
  times(153,156,b=>{
    const second=b===155?'G5':'F5',cluster=b===155?'C#5+E5+G5':'B4+D5+F5';
    D(b,0,1,'.F5:2 - F5 .'+second+':2 - '+second,84);
    Bb(b,0,1,'.B4+D5+F5:2 - B4+D5+F5 .'+cluster+':2 - '+cluster,86);
  });
  D(157,0,2,'.F5',85);Bb(157,0,2,'.B4+D5+F5',85);
  // Flutter-tongue is a chromatic run in the score. Sound all 5/6/7
  // notes per beam even at the peak, with a single dynamic arc per run.
  function run(p,b,x,span,line,v0,v1){
    const melody=line.split(' '),unit=span/melody.length;
    melody.forEach((pitch,i)=>p(b,x+unit*i,unit,pitch,v0+(v1-v0)*i/(melody.length-1)));
  }
  for(const b of [155,158]){
    run(G,b,0,8,'Bb4 B4 C5 C#5 D5 D#5 E5 F5 F#5 G5 G#5 A5 Bb5 B5',70,94);
    G(b+1,0,2,'.C6',92);
  }
  run(F,157,0,8,'F4 F#4 G4 G#4 A4 Bb4 B4 C5 C#5 D5 D#5 E5 F5 F#5',73,96);
  F(158,0,2,'.G5',93);
  run(Bb,158,0,8,'E4 E#4 F#4 G4 G#4 A4 A#4 B4 C5 C#5 D5 D#5 E5 E#5',73,94);
  Bb(159,0,2,'.F#5',92);
  run(F,159,0,8,'B4 C5 C#5 D5 D#5 E5 F5 F#5 G5 G#5 A5 Bb5',72,94);F(160,0,2,'.B5',92);
  run(G,159,4,4,'G5 G#5 A5 Bb5 B5',84,95);
  run(G,160,0,4,'C6 B5 Bb5 A5 Ab5',94,80);G(160,4,2,'.G5',82);
  run(E,159,0,8,'B4 C#5 D5 E5 F#5 G5 G#5 A5',78,95);
  run(E,160,0,8,'Bb5 A5 Ab5 G5 F#5 F5 E5 Eb5',95,79);
  run(D,159,0,4,'F4 F#4 G4 Ab4 A4 Bb4 B4',80,94);D(159,4,2,'.C5',92);
  run(Bb,160,4,4,'E5 Eb5 D5 C#5 C5 B4 Bb4',89,73);Bb(161,0,1,'.A4',72);
  run(Bb,160,0,8,'C#6 C6 B5 Bb5 A5 G#5 G5 F#5 F5 E5 Eb5 D5',93,80);
  Bb(161,0,2,'.C#5',78);
  run(bass,160,4,4,'C6 Bb5 A5 G#5 G5 F#5',89,78);bass(161,0,2,'.F5',79);
  O(159,0,1,'.G5+Eb5+C5+A4 .G5+Eb5+C5+A4 - - .A5+F5+D5+B4 .A5+F5+D5+B4',91);
  O(160,0,1,'.B5+G5+Eb5+C5 .B5+G5+Eb5+C5 - - .A5+F5+D5+B4 .A5+F5+D5+B4',92);
  B(155,2,4,'>F2 >Eb2',86);B(156,2,4,'>F2 >G2',83);
  for(const b of [154,156]){
    Contra(b,2,4,'>F2 >G2',86);
    L(b,2,2,'F2 - G2',84);
    if(b===156)C(b,2,4,'F2 G2',91);
    L(b+1,2,2,'F3 - Eb3',84);C(b+1,2,4,'F3 Eb3',91);
  }
  for(const b of [157,159]){
    B(b,2,4,'>F3 >Eb3',92);B(b+1,2,4,'F2 G2',90);
    B(b,2,4,'>F2 >Eb2',80);
    Contra(b,2,4,'F3 Eb3',88);Contra(b+1,2,4,'F2 G2',87);
    C(b+1,2,4,'F2 G2',91);L(b+1,2,2,'F2 - G2',89);
    if(b===159){C(b,2,4,'F3 Eb3',92);L(b,2,2,'F3 - Eb3',90);}
  }
  // The four-note tuning figure changes horn desks at 33–36.
  // Match a single four-voice chord by one MIDI channel.
  times(157,172,b=>{
    if(b===168){
      H(b,0,2,'G4+B4+C5+D5 >D4+F#4+A4+C5 E4+G4+B4+D5 >D4+F#4+A4+C5',94);
    }else H(b,0,2,calls+' '+calls,b>=161?96:93);
  });
  times(157,172,b=>J(b,0,2,'.C4 .A3 .D4 .A3',b<161?78:80));
  const trA='A4+C5+Eb5+G5',trB='B4+D5+F5+A5',trC='C5+Eb5+G5+B5';
  times(155,172,b=>{
    if(b<=160)Tp(b,0,2,'.G4 .Bb4 .A4 .C5',82);
    if(b===156){T(b,0,2,'.'+trA,88);return;}
    if([164,168,172].includes(b)){
      T(b,0,2,'.'+trA+' !.'+trA+' - !.'+trA,95);
      Tp(b,0,2,'.G5',90);return;
    }
    const c=b>=160&&b%2===0?trC:trA;
    T(b,0,1,'.'+c+':2 - '+c+' .'+trB+':2 - '+trB,b<=160?86:91);
    if(b<161)return;
    Tp(b,0,1,b===161||b===165?'.G5 .G5 .A5 .A5 .G5 .G5 .C6 .C6':
      b===162||b===166?'.Bb5 .Bb5 .A5 .A5 .A5 .A5 .F5 .F5':
        '.G5 .G5 .C6 .C6 .F5 .F5 .C6 .C6',88);
  });
  // Rapid alternating strokes return to the scale fragments at 33.
  const double=['>G5 F5 Eb5 .D5 >A5 G5 F5 .E5','>C5 B4 A4 .G4 >D5 C5 B4 .A4',
    '>A4 G4 F4 .Eb4 >B4 A4 G4 .F4','>Eb4 D4 C4 .B3 >F4 Eb4 D4 .C4'];
  const lift=['>B5 A5 G5 .F5 >A5 G5 F5 .Eb5','>Eb5 D5 C5 .B4 >D5 C5 B4 .A4',
    '>C5 B4 A4 .G4 >B4 A4 G4 .F4','>G4 F4 Eb4 .D4 >F4 Eb4 D4 .C4'];
  for(const b of [153,154,156]){
    for(let x=0;x<8;x++){
      II(b,x,1,x%2?'.F5+D5':'.G5+Eb5',90);
      V(b,x,1,x%2?'.B4+G4':'.C5+A4',91);
    }
  }
  for(const b of [155,157,158,159,160]){
    const a=b===160?lift:double;
    II(b,0,1,a[0],90);II(b,0,1,a[1],88);
    V(b,0,1,a[2],89);V(b,0,1,a[3],88);
  }
  I(153,0,1,'.Eb5+G5+A4+C5',86);
  I(157,0,1,'>A5 A5 >B5 B5 >A5 A5 >D6 D6',86);
  I(158,0,1,'>C6 C6 B5 A5 >B5 B5 G5 G5',86);
  I(159,0,1,'A5 A5 D6 D6 G6 C6 D6 G5',86);
  I(160,0,1,'A5 A5 D6 D6 C6 C6 B5 G5',86);


  // Circles with the octave line are natural harmonics. Retain a
  // separate, quiet upper pitch in the same channel as the bowing.
  const flageolet=[
    ['A6','D7'],['D7'],['D7','G7'],['G7'],['G7','D7'],['D7'],['D7','A6'],['A6'],
    ['A6','D7'],['D7','G7'],['G7','D7'],['D7','A6'],
    ['A6','D7'],['G7','D7'],['A6','D7'],['G7','D7']
  ];
  flageolet.forEach((notes,i)=>{
    const len=8/notes.length;
    notes.forEach((pitch,index)=>I(157+i,index*len,len,'_'+pitch,58));
  });
  // pp. 25–27. A sequence of three four-measure intensifications,
  // with different ornamental woodwind parts, horn glissandi and
  // bass entries on the final pass. No copied audio or generated loops.
  const silverUp='B5 C6 C#6 D6 D#6 E6 F6 F#6 G6 G#6 A6 Bb6';
  const silverDown='B6 Bb6 A6 Ab6 G6 F#6 F6 E6 Eb6 D6 Db6 C6';
  for(const b of [161,165]){
    run(F,b,0,8,silverUp,79,98);run(F,b+1,0,8,silverDown,97,78);
    F(b+2,0,2,'.B5',80);
  }
  for(const b of [161,163,165,167,169,170,171]){
    run(G,b,0,4,'Ab5 A5 Bb5 B5 C6 C#6',75,93);G(b,4,2,'.D6',92);
    run(F,b,4,4,'D6 D#6 E6 F6 F#6',77,94);
    if(b===161||b===165){
      run(F,b+1,0,4,'G6 F#6 F6 E6 Eb6',94,77);F(b+1,4,2,'.D6',76);
      run(G,b+1,4,4,'D6 Db6 C6 B5 Bb5 A5',91,76);
    }else F(b+1,0,2,'.G6',93);
    run(Bb,b,0,4,'C5 C#5 D5 D#5 E5 F5 F#5',80,95);Bb(b,4,2,'.G5',93);
    if(b<169){
      run(D,b,0,4,'F5 F#5 G5 Ab5 A5 Bb5 B5',81,96);D(b,4,2,'.C6',94);
      run(Bb,b,4,4,'G5 G#5 A5 Bb5 B5',82,94);
      if(b===161||b===165){
        run(Bb,b+1,0,4,'C6 B5 Bb5 A5 Ab5',94,77);Bb(b+1,4,2,'.G5',78);
        run(D,b+1,4,4,'C6 Cb6 Bb5 A5 Ab5 G5 Gb5',94,75);
      }else Bb(b+1,0,2,'.C6',95);
    }else{
      run(F,b,0,4,'G5 G#5 A5 Bb5 B5 C6 C#6',77,94);F(b,4,2,'.D6',92);
      run(D,b,4,4,'F5 F#5 G5 Ab5 A5',79,94);D(b+1,0,2,'.Bb5',91);
      run(Bb,b,4,4,'E5 F#5 G5 G#5 A5 A#5',78,92);Bb(b+1,0,2,'.B5',92);
      run(Bb,b,0,4,'B4 C5 C#5 D5 D#5 E5',79,91);Bb(b,4,2,'.F5',91);
    }
  }
  for(const b of [163,167]){
    run(Bb,b,0,8,'B4 C5 C#5 D5 D#5 E5 F5 F#5 G5 G#5 A5 A#5',78,95);
  }
  F(161,0,2,'A5',85);F(165,0,2,'A5',88);F(169,0,2,'A5',90);D(169,0,2,'F5',92);
  F(164,4,2,'C6 B5:1 G5:1',91);F(168,0,2,cantus[6],93);
  F(172,4,2,'C6 B5:1 G5:1',93);F(172,0,2,cantus[6],92);
  for(const b of [164,172])Bb(b,0,2,'B5 E6 D6 C#6:1 B5:1',92);
  D(168,0,2,'G5 D6 C6 B5:1 F5:1',93);
  for(const b of [161,165,169,171]){
    run(O,b,0,8,'G5 G#5 A5 Bb5 B5 C6 C#6 D6',81,96);
    if(b<169)run(O,b+1,0,8,'Eb6 D6 Db6 C6 B5 Bb5 A5 Ab5',96,80);
    // The bottom of the detached chord belongs to the English horn.
    // Rehearsals 35 and 36 change the second oboe's opening note.
    const top=b===161?'G5':b===171?'Eb6':'A5';
    O(b,0,1,'.C5+Eb5+'+top+' .C5+Eb5+G5 - - .D5+F5+A5 .D5+F5+A5',91);
    if(b<169)O(b+1,0,1,'.Eb5+G5+B5 .Eb5+G5+B5 - - .D5+F5+A5 .D5+F5+A5',90);
  }
  for(const b of [163,167,170]){
    O(b,0,1,'G5 G#5 A5 Bb5 B5 C6 C#6 D6',92);
    O(b,0,1,'.C5+Eb5 .C5+Eb5 - - .D5+F5+A5 .D5+F5+A5',92);
    O(b,0,1,b===170?'Eb6 .G5':'.G5 .G5',92);
    if(b===170)continue;
    O(b+1,0,1,b===163?'Eb6 - D6 D6 C6 C6 B5 B5':'Eb6 - D6 D6 C6 C6 D6 D6',93);
    O(b+1,2,2,'!.C5+Eb5+G5 - !.C5+Eb5+G5',93);
  }
  O(172,0,1,'.Eb6 - .D6 .D6 .C6 .C6 .A5 .A5',93);
  O(172,2,2,'!.C5+Eb5+G5 - !.C5+Eb5+G5',94);
  for(const b of [161,165,169]){
    for(let k=0;k<3;k++)E(b+k,0,1,k===1&&b<169?'.G5 .G5 - - .F#5 .F#5':'.E5 .E5 - - .F#5 .F#5',89);
    E(b+3,2,2,'!.E5 - !.E5',92);
    for(const x of [2,6])K(b+3,x,2,x===2?'!.F2':'!.G2',94);
    // Bassoons alternate sustained trills with bass clarinet interjections.
    for(let k=0;k<=2;k+=2){
      roll(B,b+k,2,4,'F3','G3',92,5);roll(B,b+k,6,4,'Eb3','F3',90,5);
      Contra(b+k,2,4,'F3 Eb3',94);
      Contra(b+k+1,2,k===2?2:4,k===2?'!.F2 - !.G2':'F2 G2',93);
      bassF(b+k+1,2,4,k===2?'>G2 >A2:2':'>G2 >A2',91);
      J(b+k,2,4,'F2 Eb2',89);
      J(b+k+1,2,k===2?2:4,k===2?'!.F2 - !.G2':'F2 G2',90);
    }
    times(b,b+3,m=>J(m,0,2,'.A4 .C5 .B4 .D5',91));
    // Divisi strings: Violin II underneath the solo violin octave,
    // violas now in treble, cellos in tenor until the fourth measure.
    for(let k=0;k<3;k++){
      const m=b+k,scale=k===1&&b<169?lift:double;
      II(m,0,1,scale[0],92);
      V(m,0,1,scale[1],92);
      V(m,0,1,scale===lift?'C5 B4 A4 G4 B4 A4 G4 F4':'A4 G4 F4 Eb4 B4 A4 G4 F4',91);
      C(m,0,1,scale===lift?lift[3]:double[3],94);
      C(m,0,1,scale===lift?'>B4 A4 G4 .F4 >A4 G4 F4 .Eb4':'>G4 F4 Eb4 .D4 >A4 G4 F4 .E4',94);
      if(k===0&&b<169)I(m,0,2,'A6 B6:1 G6:1 A6 D6',88);
      else if(k===1&&b<169)I(m,0,2,'C6 B5:1 A5:1 B5 G6',88);
      else I(m,0,2,(m===170?'A6 F6':'A6 D6')+' G6:1 C6:1 D6:1 G5:1',86);
    }
    const hit=b+3;
    for(const x of [2,6]){
      II(hit,x,2,'!.Eb4+A4+G5',99);V(hit,x,2,'!.Eb4+A4+G5',97);
      C(hit,x,2,'!.F2+F3+Eb4',99);L(hit,x,2,x===2?'!.F2':'!.G2',98);
    }
    L(b,2,1,'F4 F3 F3 F4 Eb4:4',88);L(b,2,1,'F3:3 F3 Eb3 Eb3',91);
    L(b+1,2,1,'F3:3 F3 G3 G3',90);L(b+1,0,1,'Eb3 Eb3 F2 F3 F3 F2 G2:4',92);
    L(b+2,0,1,'G3 G3 F4 F3 F3 F4 Eb4:4',91);L(b+2,2,1,'F3:3 F3 Eb3 Eb3:3',92);
  }
  // The horn rip is a written collection of partials, rather than
  // a channel-wide bend that would detune the sustained horn choir.
  H(169,0,2,'E4 A4:.5 Bb4:.5 C5:.5 D5:.5 E5',88);
  H(170,0,2,'G4 Bb4:.5 C5:.5 D5:.5 E5:.5 G5',91);
  // The ascending lower horn arrives one thirty-second after the
  // upper horn on the same note. Join those doubled partials instead
  // of re-triggering a four-layer sample while the first is ringing.
  H(171,0,2,'E4+G4',91);H(171,0,2,'Bb4',92);
  H(171,1.5,.5,'G4+Bb4',88);
  H(171,2,1,'C5',91);H(171,2.5,1,'D5',93);H(171,3,2.85,'E5',94);
  H(171,3.5,.5,'F5+G5',92);H(171,4,2,'G5+Bb5',97);
  H(172,2,2,'!.D4+F#4+A4+C5 - !.D4+F#4+A4+C5',96);


  return notes;
}
const {label,en}=vocabulary();
label('春之祭','The Rite of Spring');
label('春之预兆','The Augurs of Spring');
label('少女之舞','Dances of the Young Girls');
const folders={
  strings:label('弦乐','Strings'),winds:label('木管','Woodwinds'),
  brass:label('铜管','Brass'),drums:label('打击乐','Percussion')
};
// Initial GM programme, MIDI channel, family, name, colour,
// volume, pan, room, release, brightness, attack lag, cents, clef.
const desks=[
  ['v1','0:45',0,'strings',label('第一小提琴','Violins I'),'#f49381',61,29,33,86,-2,5],
  ['v2','0:48',1,'strings',label('第二小提琴','Violins II'),'#f1ad79',63,47,33,85,-1,2,-1],
  ['va','0:41',2,'strings',label('中提琴','Violas'),'#e6b45f',61,77,34,85,-1,7,1,'C'],
  ['vc','0:42',3,'strings',label('大提琴','Cellos'),'#ea8976',65,93,33,95,-1,8,0,'F'],
  ['cb','0:43',4,'strings',label('低音提琴与独奏小提琴','Basses & solo violins'),'#cf6f83',63,80,32,115,-1,11,0,'F'],
  ['pic','0:72',5,'winds',label('短笛','Piccolos'),'#97e1eb',43,40,41,77,-3,4],
  ['fl','0:73',6,'winds',label('长笛与中音长笛','Flutes & alto'),'#7ed4e7',55,50,40,77,-1,7],
  ['ob','0:68',7,'winds',label('双簧管组','Oboes'),'#6acbbb',56,71,36,81,-1,7],
  ['eh','0:69',8,'winds',label('英国管与古钹','English horn & crotales'),'#67cc9d',68,84,36,114,0,9],
  ['cl','0:71',10,'winds',label('高低音单簧管组','Clarinet family'),'#75bce5',54,59,39,83,-1,8],
  ['bn','0:70',11,'winds',label('大管与低音大管','Bassoons & contras'),'#a1a2ec',66,78,32,96,-1,9],
  ['horn','0:60',12,'brass',label('八支圆号','Eight horns'),'#efc565',71,42,39,109,-1,12],
  ['tr','0:59',13,'brass',label('高音小号与小号','D & C trumpets'),'#f2a061',54,70,37,84,-2,10],
  ['low','0:57',14,'brass',label('长号与大号','Trombones & tubas'),'#f8c066',62,88,35,102,-2,14,0,'F'],
  ['timp','0:47',15,'drums',label('定音鼓','Timpani'),'#baa3df',78,56,35,137,-1,6,0,'F'],
  ['perc','128:0',9,'drums',label('大鼓与三角铁','Bass drum & triangle'),'#9678d9',69,70,35,139,-1,7,0,'percussion']
];
const phrases=[
  ['错位重音','Displaced accents'],['英国管与拨弦','English horn & pizzicato'],
  ['两支短笛','Two piccolos'],['大管交替颤音','Bassoon trills'],
  ['半音阶交错','Contrary chromatic runs'],['强奏重现','Accents return'],
  ['大管八度','Bassoon octaves'],['长号应答','Trombone reply'],
  ['双簧管加入','Oboes enter'],['短笛跳进','Piccolo leaps'],
  ['小号独奏','Solo trumpet'],['弓杆敲弦','Col legno'],
  ['圆号与长笛','Horn & flute'],['双簧管与小号','Oboes & trumpet'],
  ['中音长笛','Alto flute'],['定音鼓三音型','Three-note timpani'],
  ['古钹与三角铁','Crotales & triangle'],['三把大提琴','Three solo cellos'],
  ['短笛独奏','Solo piccolo'],['弦乐逐层加入','String entries'],
  ['高音泛音','High harmonics'],['木管花舌','Flutter-tongued winds'],
  ['全奏','Tutti'],['圆号滑音','Horn glissandi']
];
const form=phrases.map(([zh,english],i)=>[rehearsal[13+i],
  label((13+i)+' · '+zh,(13+i)+' · '+english)]);
const markers=[
  [1,'Tempo giusto · 𝅗𝅥 = 56'],[3,'sf sempre',2],[18,label('小号加弱音器','Trumpet con sordino')],
  [26,label('圆号阻塞音','Stopped horn'),2],[34,'Cresc.',2],
  [43,'p sub.'],[52,'p sub.'],[60,'p sub.'],
  [70,label('第一处延长','First fermata'),4],[71,label('第二处延长','Second fermata'),4],
  [83,'Col legno'],[87,'pp'],[89,label('第一圆号','Horn I')],
  [105,label('分弦','Divisi')],[113,'3/4'],[115,'2/4'],
  [119,label('四支小号如歌','Four trumpets · Cantabile')],[125,label('古钹','Crotales')],
  [133,'p sub. e stacc.'],[138,'Cresc.'],[141,'mf grazioso'],[149,'f'],
  [155,'Flatterzunge'],[161,'ff assai'],[164,'Secco'],[169,'Gliss.']
];
// Preserve the unyielding half-note pulse. Shape only phrase boundaries,
// the two long caesuras, and the build toward the double bar at 37.
const tempo=[
  [1,112],[9,111],[13,112],[17,113],[23,111],[27,112],[30,113],
  [33,111],[34,110],[35,112],[43,111],[46,112],[52,113],[60,112],
  [67,113],[69,111],[70,110],[70,77,4],[70,43,6],[71,112],[71,63,4],[71,42,6],
  [72,112],[73,111],[78,112],[83,111],[87,110],[89,111],[93,112],
  [99,111],[107,112],[113,111],[115,112],[119,113],[125,114],
  [131,112],[133,111],[137,112],[141,113],[149,112],[153,113],[157,114],
  [161,115],[165,114],[169,115],[172,113],[172,111,4]
];
const strings=new Set(['v1','v2','va','vc','cb']);
const programmes={
  v1:[[27,40],[29,45],[30,40],[35,48],[70,45],[71,40],[73,45],[77,40,6],[143,45],[149,40]],
  v2:[[26,45],[33,40],[70,45],[71,40],[73,45],[78,40],[133,45],[141,40]],
  va:[[70,45],[71,41],[83,45],[120,41]],
  vc:[[9,45],[13,42],[23,45],[35,42],[70,45],[71,42],[80,45],[119,42],[143,45],[149,42]],
  cb:[[23,45],[35,43],[70,45],[71,43],[73,40],[115,45],[133,43],[157,45],[161,43]],
  eh:[[125,9],[133,69]],tr:[[33,56],[104,59],[105,56]]
};
function control({id,cc,pc}){
  for(const [b,program,x] of programmes[id]||[])pc(program,at(b,x));
  // TimGM's solo violins, double reeds and trumpets can all put energy
  // near 1.8–2.6 kHz at the same time. Round only these two passages
  // with MIDI brightness and release the filter after each passage.
  // Leave the horns, bass and percussion entirely untouched.
  const tone={
    v1:[[119,59],[133,64],[153,61],[157,58],[161,54]],
    v2:[[115,58],[133,64],[149,61],[157,59],[161,56]],
    ob:[[125,32],[133,64],[149,49],[153,44],[157,37],[161,30]],
    tr:[[119,33],[133,64],[149,47],[155,41],[157,37],[161,32]],
    fl:[[115,41],[133,64],[153,50],[157,45],[161,39]]
  };
  if(tone[id]){
    for(const [b,value] of tone[id])cc(74,value,at(b));
    cc(74,64,clock.end);
  }
  const nuance={
    ob:[[18,3,4],[19,8],[20,0],[26,5],[31,3],[34,0],[99,4,4],[100,0,1]],
    horn:[[89,3],[91,6],[92,8],[93,10],[94,6],[96,0]],
    tr:[[119,3],[121,5],[125,4],[131,5],[133,0]],
    vc:[[119,5],[121,10],[124,7],[127,8],[130,4],[133,3],[141,0]]
  };
  for(const [b,value,x] of nuance[id]||[])cc(1,value,at(b,x));
}


const idiom={
  strings:[
    [1,114],[8,112],[9,104],[12,102],[13,114],[16,114],[17,110],[22,108],
    [23,99],[26,106],[28,101],[30,105],[33,104],[33,108,5],[34,112,2],[34,121,6],
    [35,115],[42,114,6],[43,79],[45,77,6],[46,113],[46,116,6],[47,79],
    [49,79,6],[50,114],[51,112,6],[52,78],[55,78,4],[55,114,6],[59,115,6],
    [60,74],[63,77],[68,79],[69,77,6],[70,121],[71,119],[73,103],[75,96],[77,91],
    [78,109],[79,102],[82,104],[83,90],[86,87,6],[87,75],[89,82],[93,80],
    [98,83],[103,85],[105,87],[107,90],[111,93],[115,100],[119,105],[121,110],
    [124,103],[126,107],[128,102],[130,106],[131,104],[132,108,4],
    [133,77],[134,79,6],[136,103],[136,89,7],[138,105],[138,95,7],[140,105],
    [141,107],[143,111],[145,106],[149,115],[153,112],[157,115],
    [161,118],[164,120],[165,117],[168,121],[169,119],[172,123]
  ],
  reeds:[
    [1,110],[9,111],[10,105],[12,102],[17,108],[19,102],[22,100],[23,98],
    [28,96],[31,103],[32,105],[33,100],[34,103],[35,118],
    [43,111],[45,115],[46,109],[48,108],[50,112],[53,115],[55,119],
    [60,112],[64,116],[67,118],[69,120],[72,121],[73,111],[77,97],
    [81,108],[83,97],[86,93],[87,77],[89,88],[94,85],[98,92],[103,95],
    [105,92],[111,94],[114,97],[115,101],[118,96],[122,98],[127,106],[132,105],
    [135,112],[137,109],[141,100],[145,103],[149,109],[153,111],[157,112],
    [161,115],[165,111],[169,114],[172,119]
  ],
  brass:[
    [1,119],[8,119],[17,101],[20,94],[22,99],[26,108],[27,101],[29,106],
    [31,98],[33,96],[34,110,2],[34,122,6],[35,119],[43,117],[52,105],[53,109],
    [65,109],[67,112],[70,121],[71,123],[73,102],[78,114],[79,108],[82,106],
    [89,107],[91,105],[92,94],[93,88],[94,80],[95,85],[96,82],[99,99],
    [103,102],[105,96],[107,105],[110,100],[114,101],[115,97],[118,94],
    [119,99],[121,104],[122,100],[123,99],[124,105],[125,99],[126,105],[127,102],
    [129,107],[130,101],[132,105],[141,112],[145,114],[149,110],[152,106],
    [155,111],[157,113],[161,115],[164,119],[165,115],[168,119],[169,116],[172,123]
  ],
  timp:[[1,110],[70,119],[115,90],[119,96],[125,105],[132,109],[164,117],[172,122]],
  perc:[[1,114],[71,117],[125,86],[129,89],[132,91]],
  ob:[[1,109],[18,113],[18,108,5],[19,95],[19,100,5],[20,108],[21,99],
    [25,111],[26,101],[29,97],[32,101],[34,103],[62,112],[66,115],[69,119],
    [72,121],[73,105],[99,101],[101,94],[102,103],[104,95],[126,105],[132,108],
    [141,100],[148,102],[149,109],[153,111],[161,116],[164,117],[165,114],[172,120]]
};
const shapes=Object.fromEntries(Object.entries(idiom).map(([key,values])=>[key,curve(at,values)]));
function expression(id,beat){
  const group=strings.has(id)?'strings':['tr','low','horn'].includes(id)?'brass':'reeds';
  let v=(shapes[id]||shapes[group])(beat);
  if(id==='eh'&&beat>=at(125)&&beat<at(133))v-=15;
  if(id==='cb'&&beat>=at(73)&&beat<at(115))v-=7;
  if(id==='bn'&&beat>=at(73)&&beat<at(115))v-=8;
  if(id==='pic'&&beat>=at(125))v-=7;
  if(id==='low'&&beat>=at(115)&&beat<at(133))v-=4;
  return v;
}
function graceSize(n){
  if(n.bar===72)return .078;
  if(n.bar>=155)return .055;
  return n.grace.length>1?.066:.083;
}
function interpret(n){
  const {bar:b,x,id,len,mark,key}=n;
  const on=mark.includes('>'),sf=mark.includes('!'),st=mark.includes('.');
  let velocity=n.velocity+(sf?11:on?9:0),gate;
  let offset=0;
  if(mark.includes('~'))gate=len-.08;
  else if(mark.includes('_'))gate=len-.17;
  else if(st)gate=len*(sf?.69:on?.66:len<=1?.69:.57);
  else if(len>=4)gate=len-.16;
  else if(len<=1)gate=len*.93;
  else gate=len*.89;
  if(b===72&&x===0)offset=.234;
  if(b===72&&x===0&&len===2)gate=1.02;
  if(strings.has(id)){
    const stamp=b<=8||b>=13&&b<=22&&id!=='v1'||b>=35&&b<=69;
    if(stamp){
      // One two-bar bow stroke pattern. An up-bow leaves room for
      // the return. Written accents override the pattern in every desk.
      if(on)gate=1.35;
      else{
        const stroke=(b%2?0:4)+x/2,subdued=b>=43&&n.velocity<78;
        const weight=[1,-3,0,-2,-1,-4,2,-2][stroke];
        gate=[1.10,.97,1.04,1.02,1.06,.96,1.12,1][stroke];
        if(id==='cb'||id==='vc')gate+=.02;
        if(subdued)gate-=.08;
        if(b!==1||x)velocity+=subdued?Math.round(weight/2)-4:weight;
      }
      offset=on?-.002:0;
    }else if(b>=83&&b<=114){
      if(id==='va'||id==='vc'){
        gate=x%4?.67:.76;
        if(x%4)velocity-=3;
      }
      if(id==='v2'&&x%4){velocity-=3;gate*=.93;}
      if(id==='v1'){
        gate=x%2?.68:.99;
        velocity+=x%2?-4:1;
      }
      if(id==='cb')gate=len*.90;
    }else if(b>=141&&b<=148&&['v2','va'].includes(id)){
      gate=x%2?.71:.82;
      if(x%4>=2)velocity-=2;
    }else if(b>=149&&len===1){
      if(st)gate=.68;
      else gate=x%2?.76:.975;
      if(!on&&x%2)velocity-=3;
    }
    if(id==='v1'&&b>=157&&key>=93)velocity-=key>=99?13:8;
    if(id==='cb'&&b>=161)gate=Math.min(gate,len*.86);
  }
  // The English horn's D flat can bury the E flat in this register.
  // Lean through to the third note and release the two low answers.
  // The transposed figure under the piccolo is much lighter.
  if(id==='eh'&&st&&len===2&&b<157){
    const back=b>=141;
    velocity+=back?[-3,-2,1,-4][x/2]:[-5,-2,7,-4][x/2];
    gate=[1.09,1.06,back?1.19:1.32,1][x/2];
  }
  if(b>=9&&b<=12){
    if(id==='bn'){
      velocity+=[1,-2,-3,-1,3,-2,-1,-4][x];
      gate=[.77,.69,.65,.7,.79,.67,.71,.63][x];
    }
    if(id==='vc'&&x%4)velocity-=4;
  }
  // The same octave call first repeats, then runs downhill. The
  // unaccented replies sit further back between the marked attacks.
  if(id==='bn'&&b>=43&&b<=69){
    const repeat=b===43||b===44||b===60||b===61;
    const note=key%12;
    if(repeat){
      gate=on?(x===2?1.39:1.48):1.03;
      velocity+=on?(x===6?1:-1):-3;
    }else{
      gate=on?1.41:note===10?1.28:note===5?1:1.14;
      velocity+=on?0:note===10?2:note===5?-3:note===7?-1:0;
    }
  }
  if(id==='ob'&&(b===62||b===63)){
    // Alternate the two players. Only one has the slashed grace.
    if(!n.grace.length){velocity-=4;gate=1.55;}
    if(b===63&&x>=4)velocity+=2;
  }
  if(id==='horn'&&b<=42&&sf)gate=1.44;
  if(id==='horn'&&b>=149&&!sf&&len===2){
    gate=Math.min(gate,1.63);
    // Keep the offbeat answers short enough for the upper tune to
    // pass between them. Preserve the final rips and written accents.
    if(b<=168&&!on&&x%4){velocity-=4;gate=1.45;}
  }
  if(id==='ob'&&b>=141&&b<=148)gate=1.18;
  if(id==='eh'&&b>=125&&b<=132)gate=2.79;
  if(id==='tr'&&b>=119&&b<=132){
    gate=len-.17;
    // Voice the cantabile towards the line shared with the cellos.
    if(key<70)velocity-=2;
    if(mark.includes('_')&&x===4)velocity-=2;
  }
  if(id==='tr'&&b>=149)gate=Math.min(gate,1.23);
  if(id==='perc')gate=key===36?1.29:2.4;
  if(id==='timp')gate=b>=164?.85:Math.min(1.34,gate);
  if((id==='pic'||id==='fl'||id==='ob')&&key>90)velocity-=5;
  if(id==='fl'&&b>=155&&len<1)velocity-=6;
  if(b>=115&&b<133){
    if(id==='ob'&&key>=82)velocity-=6;
    if(id==='tr')velocity-=2;
    if(id==='fl'&&key>=87)velocity-=6;
  }
  if(b>=161){
    if(id==='tr'&&key>=78)velocity-=6;
    if(id==='ob'&&key>=80)velocity-=5;
    if(id==='fl'&&key>=87)velocity-=5;
    if(id==='v1'&&key>=86)velocity-=3;
    if(id==='v2'&&key>=79)velocity-=4;
  }
  return {velocity,offset,gate};
}
const entry={
  id:'rite-augurs',file:'rite-augurs.json',title:label('春之祭 · 春之预兆','The Rite of Spring · The Augurs of Spring'),
  credit:label('伊戈尔·斯特拉文斯基','Igor Stravinsky'),
  style:label('芭蕾舞剧 · 第一部','Ballet · Part I'),
  tags:label('春之祭 春天的祭典 大地崇拜 春之预兆 少女之舞 斯特拉文斯基 伊戈尔 Igor Stravinsky Le Sacre du printemps Rite Spring Augurs Danses des adolescentes 1913 1921 ballet Tempo giusto 弦乐 重音 圆号 英国管 古钹 花舌 复调性 变拍子 管弦乐 长号 单簧管 双簧管 小提琴 中提琴 大提琴 低音提琴','Igor Stravinsky Le Sacre du printemps Rite of Spring The Augurs of Spring Dances of the Young Girls Danses des adolescentes 1913 1921 ballet Tempo giusto strings accents horns English horn crotales flutter tongue polytonality changing metre orchestra trombone clarinet oboe violin viola cello double bass'),
  accent:'#efc565',cue:0,spots:[
    {id:'augurs-pulse',title:label('错位重音','Displaced accents'),beat:0,patch:'0:48',channel:1,lane:'velocity'},
    {id:'augurs-reed',title:label('英国管与拨弦','English horn & pizzicato'),beat:at(9),patch:'0:69',channel:8,lane:'velocity'},
    {id:'augurs-shift',title:label('大管八度','Bassoon octaves'),beat:at(43),patch:'0:70',channel:11,lane:'expression'},
    {id:'augurs-break',title:label('两处延长','Two fermatas'),beat:at(70),patch:'0:47',channel:15,lane:'tempo'},
    {id:'augurs-horn',title:label('圆号独奏','Solo horn'),beat:at(89),patch:'0:60',channel:12,lane:'expression'},
    {id:'augurs-trumpets',title:label('四支小号','Four trumpets'),beat:at(119),patch:'0:59',channel:13,lane:'expression'},
    {id:'augurs-chimes',title:label('古钹与三角铁','Crotales & triangle'),beat:at(125),patch:'128:0',channel:9,lane:'velocity'},
    {id:'augurs-piccolo',title:label('短笛独奏','Solo piccolo'),beat:at(141),patch:'0:72',channel:5,lane:'velocity'},
    {id:'augurs-tutti',title:label('花舌与全奏','Flutter tongue & tutti'),beat:at(161),patch:'0:73',channel:6,lane:'velocity'},
    {id:'augurs-rip',title:label('圆号滑音','Horn glissandi'),beat:at(169),patch:'0:60',channel:12,lane:'velocity'}
  ]
};
const song={en,entry,clock,desks,notation,tempo,markers,form,key:'Eb',signatures:[[141,'C']],folders,
  level:1.48,interpret,graceSize,expression,control};
module.exports={fx:require('../tools/ensemble-mix.cjs').hall('rite-augurs'),title:entry.title,ppq,at,entry,en,clock,create:()=>realise(song),notation,desks};
