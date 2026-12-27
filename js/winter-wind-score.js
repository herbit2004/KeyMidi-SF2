// Chopin, Étude op. 25 no. 11. Breitkopf & Härtel, Leipzig, 1879, C.II.23.
// Notes are in sounding octaves. Durations after : count sixths of a quarter.
// + joins chord tones, - rests, . a short articulation, > an accent.
// Line breaks in the plate do not reset the measure or the octave transposition.
'use strict';

function notation(){
  const out=[];
  function voice(hand,base){
    return (m,text,at=0,step=base)=>{
      for(const token of text.trim().split(/\s+/)){
        if(token==='|')continue;
        const [body,units=step]=token.split(':'),d=Number(units);
        const short=body.includes('.'),accent=body.includes('>');
        const tones=body.replace(/[.>]/g,'');
        if(tones!=='-'){
          const keys=tones.split('+').map(s=>{
            const [,letter,alter,oct]=/^([A-G])(b|#|x)?(\d)$/.exec(s)||[];
            if(!letter)throw Error('Bad note '+s+' m.'+m);
            return (Number(oct)+1)*12+({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[letter]+({b:-1,'#':1,x:2}[alter]||0);
          });
          if(!(at>=0&&at<24&&d>0)||keys.some(k=>k<21||k>108))throw Error('Bad event '+token+' m.'+m+' @'+at);
          out.push({m,at,d,hand,keys,short,accent});
        }
        at+=d;
      }
      return at;
    };
  }
  const R=voice('R',1),L=voice('L',6),M=voice('R',6),l=voice('L',1);

  // Plate p. 3 (81), mm. 1–16. Lento, then Allegro con brio.
  M(1,'E4 E4:4.5 E4:1.5 E4 F4');
  M(2,'E4 C4 E4:12');
  M(3,'G3+C4+E4 G3+C4+E4:4.5 G3+C4+E4:1.5 G3+C4+E4 A3+C4+F4');
  L(3,'C3 C3:4.5 C3:1.5 C3 F2');
  M(4,'G3+C4+E4 A3+C4 G3+C4 G#3+D4');
  M(4,'E4:12',12);
  L(4,'C2 F2 C2 B1');

  const descent=o=>'F7 C7 E7 A6 D#7 C7 | D7 A6 C#7 A6 C7 E6 | B6 E6 Bb6 C6 A6 E6 | G#6 C6 G6 C6 F#6 A5'.replace(/\d/g,n=>+n+o);
  function theme(m){
    R(m,descent(0));
    L(m,'A1. A3+C4+E4:4.5 A3+C4+E4:1.5 A3+C4+E4 A3+C4+F4');
    R(m+1,descent(-1));
    L(m+1,'A3+C4+E4 E3+A3+C4 A3+C4+E4:12');
  }
  theme(5);
  R(7,descent(-2));
  L(7,'A1. A2+E3:4.5 A2+E3:1.5 A2+E3 A2+F3');
  R(8,'F4 C4 E4 A3 D#4 C4 | D4 A3 C#4 A3 C4 E3 | B3 E3 Bb3 C3 A3 E3 | G#3 C3 A3 E3 C4 F3');
  L(8,'A2+E3 A1:18');
  L(8,'E2:12',12);
  R(9,'E4 B3 D4 F4 E5 B4 | D5 F5 E6 B5 D6 F5 | D6 A5 C6 F5 D5 A4 | C5 F4 D4 A3 C4 F3');
  L(9,'G#1. F3+D4:4.5 F3+D4:1.5 F3+C4 A1+A2>');
  R(10,'E4 B3 D4 F4 E5 B4 | D5 F5 E6 B5 D6 E5 | D6 A5 C6 E5 D5 A4 | C5 E4 D4 A3 C4 B3');
  L(10,'G#1+G#2 G3+D4:2 F3+D4:2 E3+D4:2 E3+C4 A1+A2>');
  const rise11='A4 E4 G#4 B4 A5 E5 | G#5 B5 A6 E6 G#6 B5';
  R(11,rise11+' | G#6 D#6 F#6 B5 G#5 D#5 | F#5 B4 G#4 D#4 F#4 B3');
  L(11,'B1+B2 F#3+B3 A3+D#4+A4+B4. B2+B3');
  L(11,'E4:2 G#4:2 C#5:2',6);
  R(12,rise11+' | E7.:6 -:6');
  L(12,'E2+E3. B3+G#4:2 A#3+Fx4:2 B3+G#4:2 E3+G#3+E4. -');
  theme(13);
  R(15,'F5 Bb4 E5 G4 Eb5 Bb4 | D5 G4 Db5 Bb4 C5 G4 | B4 G4 Bb4 E4 A4 C4 | G#4 Bb3 G4 C4 F#4 Bb3');
  L(15,'C1+C2. G2+E3:4.5 G2+E3:1.5 G2+E3 G2+F3');
  R(16,'F4 C4 E4 Bb3 Eb4 C4 | D4 G3 Db4 Bb3 C4 G3 | B3 G3 C4 Bb3 C#4 G3 | D4 Bb3 D#4 G3 E4 Bb3');
  L(16,'G2+E3 C3 G2+E3:12');
  L(16,'C2:18',6);

  // Plate p. 4 (82). The 8va signs in 19–23 start and end inside the bars.
  R(17,'A4 E4 G4 Bb4 A5 E5 | G5 Bb5 A6 E6 G6 Bb5 | A6 Eb6 G6 Bb5 A5 Eb5 | G5 Bb4 A4 Eb4 G4 Ab3');
  L(17,'C2. G3+Bb3+E4:2 B2:2 C3:2 C#3+G3+Bb3+Eb4. C#2+C#3>');
  R(18,'A4 D4 G4 Bb4 A5 D5 | G5 Bb5 A6 D6 G6 Bb5 | A6 Db6 G6 Bb5 A5 Db5 | G5 Bb4 A4 Db4 G4 Ab3');
  L(18,'D2+D3 Bb3+D4+A4:2 C#3:2 D3:2 Eb3+Bb3+Db4+A4 Eb2+Eb3>');
  R(19,'A4 C4 G4 Ab3 C5 A4 | Bb4 G4 A5 C5 G5 Bb4 | C6 A5 Bb5 G5 A6 C6 | G6 Bb5 C7 A6 Bb6 G6');
  L(19,'E2+E3 C4>:4.5 C4:1.5 C4> C2+C3');
  R(20,'D7 A6 C7 F6 G#6 F6 | A6 C6 E6 C6 F6 A5 | C#6 A5 D6 F5 G#5 F5 | A5 D5 E5 D5 F5 A4');
  L(20,'F2+F3 A4:4.5 A3:13.5');
  L(20,'F3:12',12);
  L(20,'D4:4.5 E4:1.5 F4',12);
  R(21,'E5 B4 D5 F5 E6 B5 | D6 F6 E7 B6 D7 F6 | A6 F6 G6 B5 A5 F5 | G5 B4 E6 G5 D6 F5');
  L(21,'G1+G2 F3 G4 F3+B3+F4');
  L(21,'B3:2 F4:2 A4:2',6);
  R(22,'B5 G5 C6 E5 D#6 C6 | E6 G5 F#6 E6 G6 C6 | A#6 G6 B6 E6 C7 G6 | C#7 E6 D7 G6 D#7 E6');
  L(22,'C2+C3 C3+G3+E4 -:12');
  R(23,'E7 B6 D#7 G6 D7 B6 | C#7 G6 C7 G6 B6 E6 | A#6 G6 A6 E6 G#6 E6 | G6 C6 F#6 C6 F6 G5');
  L(23,'E1+E2 E3+G3+B3:4.5 E3+G3+B3:1.5 E3+G3+B3 E3+G3+C4');
  R(24,'E6 B5 D#6 G5 D6 B5 | C#6 G5 C6 G5 B5 E5 | A#5 G5 A5 E5 G#5 E5 | G5 B4 F#5 B4 F5 G4');
  L(24,'E3+G3+B3 B2+E3+G3 E3+G3+B3:12');
  R(25,'E5 B4 D#5 G4 D5 B4 | C#5 G4 C5 G4 B4 E4 | A#4 G4 A4 E4 G#4 E4 | G4 C4 F#4 C4 F4 G3');
  L(25,'E1 E2+B2:4.5 E2+B2:1.5 E2+B2 E2+C3');
  R(26,'E4 B3 D#4 G3 D4 B3 | C#4 G3 C4 G3 B3 E3 | A#3 G3 A3 B2 G#3 E3 | G#3 B2 F#3 E3 G#3 C3');
  L(26,'E2+B2 E1:18');
  L(26,'B1:12',12);
  R(27,'B3 F#3 A3 C4 B4 F#4 | A4 C5 B5 F#5 A5 C5 | A5 E5 G5 C5 A4 E4 | G4 C4 A3 E3 G3 C3');
  L(27,'D#1. D#3+C4>:4.5 D#3+C4:1.5 E3+C4 E1+E2>');
  R(28,'B3 F#3 A3 C4 B4 F#4 | A4 C5 B5 F#5 A5 B4 | A5 E5 G5 B4 A4 E4 | G4 B3 A3 E3 G3 F#3');
  L(28,'D#1+D#2 D#3+D4:2 D#3+C4:3 D#3+B3:1 E3+B3 E1+E2>');

  // Plate p. 5 (83). In 33–34 the right hand continues in the lower staff.
  const rise29='E4 B3 D#4 F#4 E5 B4 | D#5 F#5 E6 B5 D#6 F#5';
  R(29,rise29+' | D#6 A#5 C#6 F#5 D#5 A#4 | C#5 F#4 D#4 A#3 C#4 F#3');
  L(29,'F#1+F#2 F#3 F#3+A#3+E4+F#4 F#1+F#2');
  L(29,'B3:2 D#4:2 G#4:2',6);
  R(30,rise29+' | B6.:6 -:6');
  L(30,'B1+B2. F#3+D#4:2 E#3+Cx4:2 F#3+D#4:2 B2+D#3+B3. -');
  R(31,'C7 G6 B6 E6 A#6 G6 | A6 E6 G#6 E6 G6 B5 | F#6 B5 F6 G5 E6 B5 | D#6 G5 D6 G5 C#6 E5');
  L(31,'E2. E3+G3+B3:4.5 E3+G3+B3:1.5 E3+G3+B3 E3+G3+C4');
  R(32,'C6 G5 B5 E5 A#5 G5 | A5 E5 G#5 E5 G5 B4 | F#5 B4 F5 G4 E5 B4 | D#5 G4 D5 G4 C#5 E4');
  L(32,'E3+G3+B3 B2+E3+G3 E3+G3+B3:12');
  R(33,'C5 G4 B4 F4 A#4 G4 | A4 D4 Ab4 F4 G4 B3 | F#4 D4 F4 G3 E4 B3 | Eb4 F#3 D4 G3 C#4 F3');
  L(33,'G1. B2:4.5 B2:1.5 B2 C3');
  L(33,'D2:18',6);
  R(34,'C4 G3 B3 F3 Bb3 G3 | A3 D3 Ab3 F3 G3 B2 | F#3 F3 G3 B2 G#3 F3 | A3 D3 A#3 G3 B3 F3');
  L(34,'D2+B2 G1:18');
  L(34,'D2:12',12);
  R(35,'E4 B3 D4 F4 E5 B4 | D5 F5 E6 B5 D6 F5 | E6 Bb5 D6 F5 E5 Bb4 | D5 F4 E4 Bb3 D4 F3');
  L(35,'G1. D3+B3>:2 F#2:2 G2:2 Bb2+D3+Bb3 G#1>');
  R(36,'E4 A3 D4 F4 E5 A4 | D5 F5 E6 A5 D6 F5 | E6 G#5 D6 F5 E5 G#4 | D5 F4 E4 G#3 D4 F3');
  L(36,'A1 F3+D4>:2 G#2:2 A2:2 Bb2+F3+G#3+D4 A#1>');
  R(37,'E4 G3 D4 F3 G4 E4 | F4 D4 E5 G4 D5 F4 | G5 E5 F5 D5 E6 G5 | D6 F5 G6 E6 F6 D6');
  L(37,'B1 G3>:4.5 G3:1.5 G3> G1+G2');
  R(38,'A6 E6 G6 C6 E7 G6 | D7 E6 C7 G#6 B6 E6 | Bb6 F6 Ab6 Db6 Gb6 Db6 | F6 Ab5 Eb6 Ab5 Db6 F5');
  L(38,'C2+C3 E3:2 C4:2 G#4:2 F2. F3+Ab3:2 Db4:2 Ab4:2');
  R(39,'Db6 F#5 C6 E5 G5 C5 | Ab5 E5 F#5 C5 G5 E5 | A5 B4 F#5 F5 G5 B4 | B5 F5 E6 G5 D6 F5');
  L(39,'G2. G3+C4:2 E4:2 G4:2 G2. G3+D4+F4+G4');
  R(40,'D6 G5 C6 E5 A5 E5 | G5 C5 F5 C5 E5 G4 | A5 E5 G5 C5 F5 C5 | E5 G4 A5 E5 G5 C5');
  L(40,'C3+G3+E4 -:18');

  // Plate p. 6 (84). Left-hand figuration against the cantabile right hand.
  M(41,'E5+G5 G4+E5+G5:4.5 G4+E5+G5:1.5 G4+E5+G5 A4+E5+A5');
  l(41,'A4 E4 G4 C#4 F4 C#4 | E4 Bb3 D4 Bb3 C#4 G3 | C4 G3 Bb3 E3 A3 E3 | G3 C#3 F3 C#3 E3 Bb2');
  M(42,'G4+E5+G5 G4+C#5+E5 G4+E5+G5:12');
  l(42,'D3 Bb2 C#3 G2 C3 G2 | Bb2 E2 A2 E2 G2 C#2 | F2 C#2 E2 Bb1 D2 Bb1 | C#2 G1 C#2 G1 Bb1 E1');
  M(43,'G5+Bb5 Bb4+G5+Bb5:4.5 Bb4+G5+Bb5:1.5 Bb4+G5+Bb5 C5+G5+C6');
  l(43,'C5 G4 Bb4 E4 A4 E4 | G4 C#4 F4 C#4 E4 Bb3 | D4 Bb3 C#4 G3 C4 G3 | Bb3 E3 A3 E3 G3 C#3');
  M(44,'Bb4+G5+Bb5 Bb4+E5+G5 Bb4+G5+Bb5:12');
  l(44,'F3 C#3 E3 Bb2 D3 Bb2 | C#3 G2 C3 G2 Bb2 E2 | A2 E2 G2 C#2 F2 C#2 | E2 Bb1 D2 Bb1 C#2 G1');
  R(45,'C7 Eb6 Bb6 Db6 Ab6 Eb6 | G6 Db6 F6 Db6 Eb6 G5 | G6 C6 Eb6 Ab5 Db6 Ab5 | C6 Eb5 Bb5 Eb5 Ab5 C5');
  L(45,'Eb1+Eb2 Eb4:4.5 Eb4:1.5 Eb3+C4+Eb4 Ab4:4.5 C4:1.5');
  R(46,'C6 Eb5 Bb5 Db5 A5 Eb5 | Bb5 Db5 Db6 Eb5 G5 Db5 | Bb5 Eb5 Ab5 C5 G5 Eb5 | Ab5 C5 Bb5 Eb5 Ab5 C5');
  L(46,'Eb4 Bb3:3 Eb4:3 Ab2+C4 -');
  L(46,'Eb3:18');
  R(47,'G#6 B5 F#6 A5 E6 B5 | D#6 A5 C#6 A5 B5 F#5 | E6 G#5 D#6 E5 C#6 G#5 | B5 E5 A5 E5 G#5 B4');
  L(47,'B1+B2. B3:4.5 B3:1.5 B2+G#3+B3 E4:3 -:1.5 G#3:1.5');
  R(48,'G#5 D#5 F#5 A4 E#5 D#5 | F#5 A4 A5 B4 D#5 A4 | F#5 B4 F5 G#4 E5 B4 | D#5 G#4 D5 B4 C#5 G#4');
  L(48,'B3 F#3:2 G#3:2 A3:2 E2+B2+G#3 -');
  L(48,'B2:12');
  R(49,'C#5 G#4 B4 D4 C#5 G#4 | B4 D5 C#6 G#5 B5 D6 | C#7 G#6 B6 D6 C#6 G#5 | B5 D5 C#5 G#4 B4 D4');
  L(49,'E2+E3 B1+B2:2 G#1+G#2:2 B1+B2:2 E1+E2.:3 -:1.5 E2+E3:1.5 F#2+F#3:4.5 E2+E3:1.5');
  R(50,'D5 G4 C5 C4 F5 C5 | Eb5 G4 Ab5 Eb5 G5 C5 | C6 G5 B5 Eb5 Bb5 G5 | A5 Eb5 Ab5 Eb5 G5 C5');
  L(50,'Eb2+Eb3 C2+C3 Eb2+Eb3 F2+F3:2 F#2+F#3:2 G2+G3:2');
  R(51,'F5 C5 Eb5 Gb4 F5 C5 | Eb5 Gb5 F6 C6 Eb6 Gb6 | F7 C7 Eb7 Gb6 F6 C6 | Eb6 Gb5 F5 C5 D#5 F#4');
  L(51,'Ab2+Ab3 Eb2+Eb3:2 C2+C3:2 Eb2+Eb3:2 Ab1+Ab2.:3 -:1.5 Ab2+Ab3:1.5 Bb2+Bb3:4.5 Ab2+Ab3:1.5');
  R(52,'F#5 B4 E5 E4 A5 E5 | G5 B4 C6 G5 B5 E5 | E6 B5 D#6 G5 D6 B5 | C#6 G5 C6 G5 B5 E5');
  L(52,'G2+G3 E2+E3 G2+G3 A2+A3:2 A#2+A#3:2 B2+B3:2');

  // Plate p. 7 (85). Rolled left-hand accents, a bass pedal and two accented chords with rests.
  R(53,'Bb5 E5 A5 Bb4 Ab5 E5 | G5 Bb4 A5 E5 G5 Bb4 | G5 C5 F#5 A4 F5 C5 | F#5 A4 G5 B4 F#5 A4');
  L(53,'C3+C4> C2+G2+E3> F2+C3+A3> B1+D#3>');
  R(54,'F#5 B4 F5 G4 E5 B4 | E5 G4 F5 A4 E5 G4 | E5 A4 C#5 F4 D5 A4 | D5 E4 B4 A4 C5 E4');
  L(54,'E2+B2+G3> A2+E3+C#4> D3+A3+D4> A2+E3+C4>');
  R(55,'C5 A4 B4 F4 C5 A4 | B4 F5 C6 A5 B5 F6 | C7 A6 B6 F6 C6 A5 | B5 F5 C5 A4 B4 F4');
  L(55,'D2+D3 F3+F4 A#2+A#3:3 -:1.5 C3+C4:1.5 B2+B3');
  R(56,'B4 F#4 A4 C4 B4 F#4 | A4 C5 B5 F#5 A5 C6 | B6 F#6 A6 C6 B5 F#5 | A5 C5 B4 F#4 A4 C4');
  L(56,'D#2+D#3 F#3+F#4 A2+A3:3 -:1.5 D3+D4:1.5 C3+C4');
  R(57,'A4 E4 G#4 B4 A5 E5 | G#5 B5 A6 E6 G#6 B5 | G#6 D6 F6 B5 G#5 D5 | F5 B4 G#4 D4 F4 B3');
  L(57,'E2. B3:4.5 E4:1.5 D4:12');
  L(57,'E3:24');
  R(58,'F#4 C#4 E4 G#4 F#5 C#5 | E5 G#5 F#6 C#6 E6 G#5 | E6 B5 D6 F#5 E5 B4 | D5 F#4 E4 B3 D4 F#3');
  L(58,'E1+E2 G#3:4.5 C#4:1.5 B3:12');
  R(59,'C#4 G#3 B3 F3 E4 B3 | D4 G#3 G4 D4 F4 B3 | A4 F4 G#4 D4 C5 G#4 | B4 F4 E5 B4 D5 G#4');
  L(59,'E2:48');
  L(59,'F3>:4.5 F3:1.5 F3> G3>',6);
  R(60,'G5 D5 F5 B4 A5 F5 | G#5 D5 C6 G#5 B5 F5 | E6 B5 D6 G#5 G6 D6 | F6 B5 A6 F6 G#6 D6');
  L(60,'F3> D3> F3>:12');
  R(61,'F7 B6 E7 G#6 D#7 B6 | D7 G#6 C#7 G#6 C7 F6 | B6 F6 Bb6 D6 A6 F6 | G#6 B5 G6 D6 F#6 G#5');
  l(61,'E2 B2 G#2 D3 G#2 D3 | B2 F3 B2 F3 D3 G#3 | D3 G#3 F3 B3 F3 B3 | G#3 D4 G#3 D4 B3 F4');
  R(62,'F6 B5 E6 G#5 D#6 B5 | D6 G#5 C#6 G#5 C6 F5:4');
  l(62,'B3 F4 D4 G#4 D4 G#4 | F4 B4 F4 B4 G#4 D5:4');
  R(62,'B5.>:3',12);
  l(62,'G#5.>:3',12);
  R(63,'B6 F6 A#6 D6 A6 F6 | G#6 D6 G6 D6 F#6 B5 | F6 B5 E6 G#5 D#6 B5 | D6 G#5 C#6 G#5 C6 F5');
  l(63,'B1 F2 D2 G#2 D2 G#2 | F2 B2 F2 B2 G#2 D3 | G#2 D3 B2 F3 B2 F3 | D3 G#3 D3 G#3 F3 B3');
  R(64,'B5 F5 A#5 D5 A5 F5 | G#5 D5 G5 D5 F#5 B4 | G#4+D5+F5.>:3');
  l(64,'F3 B3 G#3 D4 G#3 D4 | B3 F4 B3 F4 D4 G#4 | D4+F4+B4.>:3');

  // Plate p. 8 (86). Two quiet calls, chromatic bass, return of the main theme.
  R(65,'F5:2 D5:2 E5:2 G#4:3 -:3 F5:2 D5:2 E5:2 G#4:3 -:3');
  l(65,'F4:2 D4:2 E4:2 B3:3 -:3 F4:2 D4:2 E4:2 B3:3 -:3');
  R(66,'F5 D5 E5 G#4 '.repeat(6));
  l(66,'F4 D4 E4 B3 '.repeat(6));
  R(67,'F5 D5 E5 G#4 '.repeat(6));
  l(67,'F4 E4 D#4 D4 C#4 C4 | B3 A#3 A3 G#3 G3 F#3 | F3 E3 D#3 D3 C#3 C3 | B2 A#2 A2 G#2 G2 F#2');
  R(68,'F5 D5 E5 G#4 F5 D5 | E5 G#5 F6 D6 E6 G#6 | F7 D7 E7 G#6 F7 D7 | E7 G#6 F7 D7 E7 G#6');
  l(68,'F2 E2 D#2 E2 '.repeat(6));
  // The engraving literally repeats mm. 5–14 here, including the triplets.
  for(const a of out.filter(e=>e.m>=5&&e.m<=14)){
    out.push({...a,m:a.m+64,keys:a.keys.slice()});
  }
  R(79,descent(-2));
  L(79,'G1. G2+E3:4.5 G2+E3:1.5 E3 F3');
  L(79,'G2:24',12);
  R(80,'F4 C4 E4 A3 D#4 C4 | D4 A3 C#4 A3 C4 E3 | B3 F3 A3 C3 G#3 F3 | A3 C3 B3 E3 C4 C3');
  L(80,'E3 C3 F2 E2');

  // Plate p. 9 (87). Octave signs change in the middle of 82, 83 and 87.
  R(81,'C4 F3 B3 B3 C5 F4 | B4 B4 C6 F5 B5 B5 | C7 F#6 B6 B5 C6 F#5 | B5 B4 C5 F#4 B4 B3');
  L(81,'D2 A3+F4:2 C#3:2 D3:2 D#3+A3+F#4 D#2>');
  R(82,'D5 G4 C#5 C#5 D6 G5 | C#6 C#6 D7 G6 C#7 C#6 | Eb7 Bb6 D7 D6 Eb6 Bb5 | D6 D5 Eb5 Bb4 D5 D4');
  L(82,'E2 Bb3+G4:2 D#3:2 E3:2 F3+Bb3+D4+Bb4. F2+F3');
  const crest='E7 A6 D#7 D#6 E6 A5 | D#6 D#5 E6 A5 D#6 D#6';
  R(83,'E5 A4 D#5 D#4 E5 A4 | D#5 D#5 E6 A5 D#6 D#6 | '+crest);
  L(83,'F1+F2. F3+F4:4.5 F3+F4:1.5 F3+F4 F3+C4+G4');
  R(84,crest+' | '+'E7 A6 D#7 D#6 '.repeat(3));
  L(84,'F3+F4 C3+C4 F3+F4>:12');
  R(85,'E7 B6 D#7 A6 '.repeat(6));
  l(85,'F2 B2 A2 D#3 A2 D#3 | B2 F3 B2 F3 D#3 A3 | D#3 A3 F3 B3 F3 B3 | A3 D#4 A3 D#4 B3 F4');
  R(86,'E7 B6 D#7 A6 '.repeat(6));
  l(86,'B3 F4 D#4 A4 D#4 A4 | F4 B4 F4 B4 A4 D#5 | A4 D#5 B4 F5 B4 F5 | D#5 A5 D#5 A5 F5 B5');
  R(87,'F7 C7 E7 A6 D7 A6 | C7 E6 B6 E6 A6 C6 | F6 C6 E6 A5 D6 A5 | C6 E5 B5 E5 A5 C5');
  l(87,'E4+A4+C5+E5:3 - D6 A5 | C6 E5 B5 E5 A5 C5 | F5 C5 E5 A4 D5 A4 | C5 E4 B4 E4 A4 C4');
  R(88,'F5 C5 E5 A4 D5 A4 | C5 E4 B4 E4 A4 C4 | B3+E4+A4+B4>:6 D4+E4+G#4+B4+E5>:6');
  l(88,'F4 C4 E4 A3 D4 A3 | C4 E3 B3 E3 A3 C3 | E2+E3>:6 E1+E2>:6');
  R(89,'A6 E6 G#6 C6 G6 E6 | F#6 C6 F6 C6 E6 A5 | D#6 C6 D6 A5 C#6 A5 | C6 E5 B5 E5 Bb5 C5');
  R(90,'A5 E5 G#5 C5 G5 E5 | F#5 C5 F5 C5 E5 A4 | D#5 C5 D5 A4 C#5 A4 | C5 E4 B4 E4 Bb4 C4');
  R(91,'A4 E4 G#4 C4 G4 E4 | F#4 C4 F4 C4 E4 A3 | D#4 C4 D4 A3 C#4 A3 | C4 E3 B3 E3 Bb3 C3');
  L(89,'A1> E2 C3 E2 '.repeat(4),0,1.5);
  L(90,'A1> E2 C3 E2 | E1> E2 C3 E2 | A1> E2 C3 E2 | C3 E2 C3 E2',0,1.5);
  L(91,'A1 E2 C3 E2 '.repeat(4),0,1.5);
  R(92,'A3 E3 G#3 C3 G3 E3 | F#3 C3 F3 C3 E3 A2 | D#3 C3 D3 A2 C#3 A2 | C3 E2 B2 E2 Bb2 E2');
  L(92,'A2. G#2. G2. F#2. F2. E2. D#2. D2. C#2. C2. B1. Bb1.',0,2);
  const tonic='A3+C4+E4+A4',bass='A1+E2+A2';
  M(93,'- '+tonic+':4.5 '+tonic+':1.5 '+tonic+' A3+D4+F4+A4');
  L(93,'A1+A2. '+bass+':4.5 '+bass+':1.5 '+bass+' A1+D2+A2');
  M(94,tonic+'>:12 A3+B3+D4+A4>:12');
  L(94,bass+'>:12 A1+F2+A2>:12');
  M(95,tonic+'>:24');
  L(95,bass+'>:24');
  // Small-note cadenza, independent from the printed whole-note voices.
  // Give the tonic an attack of its own before both hands rearticulate A.
  for(const hand of ['R','L']){
    for(let i=0;i<28;i++){
      const octave=(hand==='R'?2:1)+Math.floor(i/7);
      const name=['A','B','C','D','E','F#','G#'][i%7]+(octave+(i%7>=2?1:0));
      (hand==='R'?R:l)(95,name,6+i*18/28,18/28);
    }
  }
  M(96,'A6. -:18');
  L(96,'A5. -:18');
  return out;
}
module.exports=notation;
