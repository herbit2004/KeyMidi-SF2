'use strict';
// Richard Strauss, Don Juan Op. 20. Jos. Aibl, plate R. 2641 [1890].
// Printed pp. 54–59, from p. 54 bar 3 to p. 59 bar 3 (up to the first eighth-note rest).
// Local bar 1 is a cut-in on a sustained G. See docs/don-juan.md.
const fs=require('node:fs'),path=require('node:path');
const {pitch,clamp,ppq,base}=require('./don-juan.cjs');
const Project=global.Project=require(path.join(base,'js/project'));
const at=(bar,x=0)=>(bar-1)*4+x/4;
const ticks=beat=>Math.round(beat*ppq);
const grid=beat=>ticks(beat)/ppq;
const eighth=2,tri=4/3,qtri=8/3;
const octave=(s,n)=>s.replace(/[A-G][#bx]?[0-8]/g,k=>k.slice(0,-1)+(+k.slice(-1)+n));
function notation(){
  const all=[];
  // Written notes on transposing staves. Unit, offset and tied duration
  // are in sixteenths. ! is the accent at a new statement of the theme.
  const part=(id,trans=0)=>(bar,x,unit,text,weight=0)=>{
    for(const token of text.split(/\s+/)){
      const [chord,span]=token.split(':');
      const [n,d=1]=span?span.split('/').map(Number):[unit];
      const len=n/d;
      if(len<=0||x<0||x>16-1e-6)throw Error([id,bar,x,token].join(' '));
      const mark=(chord.match(/^[.>!~_]+/)||[''])[0],notes=chord.slice(mark.length);
      if(notes!=='-')for(const raw of notes.split('+'))all.push({
        id,bar,x,mark,len,beat:at(bar,x),key:pitch(raw)+trans,weight
      });
      x+=len;
    }
  };
  const I=part('I'),II=part('II'),V=part('V'),C=part('C'),B=part('B',-12);
  const F=part('F'),O=part('O'),E=part('E',-7),A=part('A',-3),Ab=part('A',-2);
  const R=part('R'),D=part('D',-12);
  const H=part('H',-7),J=part('J',-7);
  const T=part('T',5),TC=part('T'),L=part('L'),K=part('K'),Tr=part('Tr');
  const pair=(...args)=>{H(...args);J(...args);};
  const roll=(bar,x,total,k,start,rise)=>{
    const count=Math.round(total*1.5);
    for(let j=0;j<count;j++){
      const pos=x+j*2/3;
      K(bar+Math.floor(pos/16),pos%16,.63,k,
        Math.round(start+rise*j/(count-1)+(j%2?-4:2)));
    }
  };
  // The slashes on the divided strings indicate repeated semiquavers.
  // Retain all of them in the notation. Their delivery is decided later.
  const trem=(p,bar,x,count,keys,weight=0)=>{
    for(let j=0;j<count;j++)p(bar,x+j,1,'.'+keys,weight);
  };
  const bow=(p,bar,a,b=a,w=0)=>{
    trem(p,bar,0,8,a,w);trem(p,bar,8,8,b,w);
  };

  // p. 54. Bass notes tied from the preceding page are gently re-attacked.
  R(1,0,8,'~G2');D(1,0,8,'~G2');B(1,0,8,'~G2+D3+G3+D4');
  II(1,0,8,'~G3+B3 -:6 A#3:2');
  V(1,0,eighth,'D4 F#3 G3 D4 ~G4:16');
  C(1,2,eighth,'F#2 G2 D3 G3:6 A#2');
  const low='B2 G3 B3:4 B3 C#3 D3 B3';
  C(2,0,eighth,low);II(2,0,eighth,octave(low,1));V(2,10,eighth,'C#3 D3 B3');
  const high='D4 F#3 G3 D4 G4 A#3 B3 G4';
  V(3,0,eighth,high);II(3,0,eighth,octave(high,1));
  C(3,0,eighth,'D4 F#3 G3 D4 G4:4');I(3,10,eighth,'A#4 B4 G5');
  O(3,0,8,'D4+D5 G4+G5');
  const peak='B5 C#5 D5 B5 D6 F#5 G5 D6';
  I(4,0,eighth,peak);V(4,0,eighth,octave(peak,-1));II(4,0,eighth,'B5 C#5 D5 B5 D6:4');
  F(4,10,eighth,'F#5 G5 D6');Ab(4,10,eighth,'G#4 A4 E5');
  O(4,0,8,'B4+B5 D5+D6:4');
  I(5,0,4,'>G6');F(5,0,4,'>G6');Ab(5,0,4,'>A5');
  O(5,0,20,'>G4+G5');
  bow(II,5,'G4');bow(V,5,'G5');
  bow(I,6,'G5');bow(II,6,'G4');V(6,0,4,'G5');

  // pp. 54–55. Four horns in F, molto espressivo e marcato. The first
  // interval is an octave. The rising triplet pickup reappears on p. 57.
  const rise='F#4 G4 B4 D5 -:4/3 >E5:4/3';
  const drop='B4 A4:6 E4:2';
  pair(6,8,8,'>D4');
  pair(7,0,20,'!D5');pair(8,4,4,'C5 B4 _A4:2 _C5:2');
  pair(9,0,4,'B4 - ~A4:12');pair(10,4,4,drop);
  pair(11,0,20,'~D4');pair(12,4,4,'>'+drop);
  pair(13,0,20,'~D4');pair(14,4,4,'C5 B4 _A4:2 _B4:2');
  pair(15,0,4,'E4 - ~D4:32/3');pair(16,qtri,qtri,rise);
  H(17,0,36,'!F#5');J(17,0,20,'!F#5');
  for(let b=7;b<=13;b++)bow(I,b,'G5');
  for(let b=7;b<=9;b++)bow(II,b,'G4');
  bow(II,10,'G4+F5');bow(V,10,'F4');
  bow(II,11,'G4+E5');bow(V,11,'E4');
  for(let b=12;b<=16;b++)bow(V,b,'G4');
  II(12,0,16,'>F4+B4');II(13,0,12,'E4+C5');
  C(12,4,4,'>E4 D4:6 A3:2');C(13,0,12,'G3');
  B(12,0,2,'>G2');
  F(12,0,28,'>G5');O(12,0,28,'>G4');O(12,0,16,'>D5');O(13,0,12,'E5');
  E(12,0,16,'>C5');E(13,0,12,'B4');Ab(12,0,16,'>G4+C5');Ab(13,0,12,'F#4+D5');
  R(12,0,28,'>G3');D(12,0,28,'>G3');TC(12,4,4,'E4 D4:6 A3:2');
  TC(13,0,12,'G3');L(12,0,28,'>G2');L(12,0,16,'>F3+B3');L(13,0,12,'E3+C4');
  roll(12,0,16,'G2',-22,9);K(13,0,4,'G2');
  bow(I,14,'B4+G5');trem(II,14,0,8,'D5');trem(II,14,8,4,'E5');trem(II,14,12,4,'F5');
  for(let b=15;b<=16;b++)bow(I,b,'C5+E5');
  for(let b=15;b<=17;b++)bow(II,b,'G5');
  bow(I,17,'D5');bow(V,17,'F4');


  // p. 56. Oboe I agitato. Only half the second violins answer the
  // divided first desk. Clarinet players change from B flat to A here.
  I(18,0,4,'D5');bow(II,18,'G5');trem(V,18,0,8,'G4');V(18,8,4,'G4');
  O(18,12,6,'>G5');
  O(19,2,2,'Ab5 Bb5:3 C6:1 G5:10');
  O(20,2,2,'G5 F5:3 Eb5:1 Eb5:4 D5:6');
  O(21,2,2,'Eb5 F5:3 Eb5:1 Eb5:4 D5:8');
  O(22,4,4,'C5 B4:10');
  F(19,0,8,'B4+D5 Ab4+C5');F(20,0,8,'G4+Bb4 ~Ab4+Cb5:28');
  F(20,8,8,'F4');F(21,0,8,'Eb4 F4:12');F(22,4,4,'Eb4+F#4+A4 D4+G4+B4');
  bow(I,19,'B4+D5','Ab4+C5');bow(I,20,'G4+Bb4','Ab4+Cb5');bow(I,21,'Ab4+Cb5');
  trem(I,22,0,4,'Ab4+Cb5');trem(I,22,4,4,'Eb4+A4');I(22,8,4,'D4+B4');
  II(19,0,4,'G5');trem(II,20,8,8,'F4',-7);bow(II,21,'Eb4','F4',-7);
  trem(II,22,0,4,'F4',-7);trem(II,22,4,4,'F#4',-7);II(22,8,4,'G4',-7);
  trem(V,22,8,8,'G3+G4');trem(V,23,0,8,'G3+G4');V(23,8,4,'G3+G4');

  // O. Horn theme in dialogue with both bassoons in tenor clef.
  pair(22,8,8,'>D4');pair(23,0,20,'!D5');pair(24,4,4,'C5 B4 _A4:2 _C5:2');
  pair(25,0,4,'B4 - ~A4:12');pair(26,4,4,drop);pair(27,0,16+qtri,'~D4');
  R(22,8,8,'>G3');R(23,0,20,'!G4');R(24,4,4,'F4 E4 _D4:2 _F4:2');
  R(25,0,4,'E4 - ~D4:12');R(26,4,4,'E4 D4:6 A3:2');R(27,0,16+qtri,'~G3');
  for(const [p,k] of [[I,'G5'],[II,'G4']]){
    trem(p,23,4,4,k,5);trem(p,23,8,8,k);
    bow(p,24,k);bow(p,25,k);
  }
  bow(I,26,'G5');bow(I,27,'G5');bow(II,26,'G4+F5');bow(II,27,'G4+E5','G4+C5');
  bow(V,26,'F4');bow(V,27,'E4','C4');
  for(const p of [F,O]){
    p(24,6,2,'>Ab4 ~Ab5:12');p(25,4,8,'A5 A#5:4');p(26,0,16,'B5');
  }
  E(24,6,2,'>Eb4 ~Eb5:12');E(25,4,8,'E5 E#5:4');E(26,0,16,'F#5');
  A(24,6,2,'>B3+B4 ~B4+B5:12');A(25,4,8,'C5+C6 C#5+C#6:4');A(26,0,16,'D5+D6');
  F(27,0,4,'C6 D6 D#6:6 E6:2');O(27,0,4,'C5+C6 D5+D6 D#5+D#6:6 E5+E6:2');
  E(27,0,4,'G5 A5 A#5:6 B5:2');A(27,0,4,'Eb5 F5 F#5:6 G5:2');


  // p. 57. The upper winds hold over the three lower string figures.
  // Trumpets I/II in high F enter in octaves. Trumpet III in C rests.
  pair(28,qtri,qtri,rise);R(28,qtri,qtri,'B3 C4 E4 G4');
  F(28,0,8,'E6 C6:6 G6:2');O(28,0,8,'E5+E6 C5:6 G5:2');
  E(28,0,8,'B5');A(28,0,8,'G5 Eb5:6 Bb5:2');
  bow(I,28,'G5');bow(II,28,'G4');II(28,0,1,'C5');V(28,0,4,'C4');
  I(29,0,4,'>Bb4+G5');II(29,0,4,'>C#5');
  F(29,0,32,'>G6');F(31,0,16,'F#6');F(32,0,32,'>A6');F(34,0,16,'G#6');
  O(29,0,32,'>E5+G5');O(31,0,16,'F#5');O(32,0,32,'>F#5+A5');O(34,0,16,'G#5');
  E(29,0,32,'>D5');E(31,0,16,'E5');E(32,0,32,'>E5');E(34,0,16,'F#5');
  A(29,0,48,'>E5');A(29,0,32,'>G5');A(31,0,16,'A5');
  A(32,0,48,'>F#5');A(32,0,32,'>A5');A(34,0,16,'B5');
  R(29,0,28,'>E3+E4');D(29,0,28,'>E3');R(32,0,28,'>F#3+F#4');D(32,0,28,'>F#3');
  H(29,0,32,'>F5');H(31,0,16,'E5');J(29,0,8,'>F5');J(30,0,16,'>B4+D5');J(31,0,16,'C#5+E5');
  H(32,0,32,'>G5');H(33,0,16,'>E5');H(34,0,16,'F#5');
  J(32,0,32,'>G5');J(33,0,16,'>C#5');J(34,0,16,'D#5+F#5');
  T(29,0,48,'>Ab3+Ab4');T(32,0,48,'>Bb3+Bb4');
  function signal(bar,keys){
    L(bar,8,1,'>'+keys+':3 '+keys+' _'+keys+':2');
  }
  signal(31,'F#2+C#3+F#3+A3');signal(34,'G#2+D#3+G#3+B3');

  // Rapidamente in the basses, answered by both violin sections.
  const climb1='E2 F2 E2 G2 Bb2 C#3 E3 G3:8';
  const climb2='F#2 G#2 F#2 A2 C3 D#3 F#3 A3:8';
  const marc1='>Bb3 B3 C4 C#4:4 -:4 >E4:3 >F4:1';
  const marc2='>C4 C#4 D4 D#4:4 -:4 >F#4:3 >G4:1';
  for(const [p,n] of [[V,1],[C,0],[B,0]]){
    p(29,1,1,octave(climb1,n));p(30,0,tri,octave(marc1,n));p(31,0,16,octave('>F#4',n));
    p(32,1,1,octave(climb2,n));p(33,0,tri,octave(marc2,n));p(34,0,16,octave('>G#4',n));
  }
  for(const [p,n] of [[I,1],[II,0]]){
    p(31,0,tri,octave('>A4 B4 B#4 C#5:4 -:4 >F#5:3 >G#5:1',n));
    p(32,0,4,octave('>A5',n));
    p(34,0,tri,octave('>B4 C#5 Cx5 D#5:4 -:4 >G#5:3 >A#5:1',n));
  }


  // P, p. 58. The opening of the horn subject returns, inverted in
  // register. Bassoons, trombones, cellos and basses carry the melody.
  function basses(p,oct){
    p(35,4,4,octave('>D3 ~D4:12',oct));
    p(36,4,4,octave('C4 B3 _A3:2 _C4:2',oct));
    p(37,0,4,octave('B3 - ~A3:12',oct));
    p(38,4,4,octave('B3 A3:6 Ab3:2',oct));
    p(39,0,20,octave('~G3',oct));
    p(40,4,4,octave('A3 Ab3:6 G3:2',oct));
  }
  for(const p of [R,L,C,B])basses(p,0);
  for(const p of [R,D,L])basses(p,-1);
  roll(35,0,16,'D3',-13,0);K(36,0,4,'>D3');
  I(35,0,4,'>B6');II(35,0,4,'>B5');trem(V,35,0,16,'B3+D4');
  for(const [p,keys] of [[I,'D5+F5'],[II,'F4+B4']]){
    trem(p,35,4,12,keys);
    for(let b=36;b<=39;b++)bow(p,b,keys);
    trem(p,40,0,12,keys);p(40,12,2,'_'+keys);
  }
  F(35,0,16,'>F6+B6');O(35,0,16,'>F5+B5');E(35,0,16,'>F#5');A(35,0,16,'>D5+F5');
  // Flutes I/II and third flute are all at concert pitch.
  function flutes(p){
    p(36,1,1,'F4 G4 F4 B4 D5 F5 B5 D6:8');
    p(37,0,tri,'>F5 F#5 G5 A5:4 -:4 >B5:3 >C6:1');
    p(38,0,16,'>D6');
    p(39,1,1,'D4 E4 D4 F4 B4 D5 F5 B5:8');
    p(40,0,tri,'>D6 Eb6 E6 F6:4 -:4 >G6:3 >A6:1');
  }
  flutes(F);
  V(36,1,1,'F3 G3 F3 B3 D4 F4 B4 D5:8');
  V(37,0,tri,'>F5 F#5 G5 A5:4');
  V(39,1,1,'D3 E3 D3 F3 B3 D4 F4 B4:8');
  V(40,0,tri,'>D5 Eb5 E5 F5:4');
  O(36,4,1,'B3 D4 F4 B4 D5:8');O(37,0,tri,'>F5 F#5 G5 A5:4 -:4 >B4+B5:3 >C5+C6:1');
  O(38,0,16,'>D5+D6');O(39,1,1,'D4 E4 D4 F4 B4 D5 F5 B5:8');
  O(40,0,tri,'>D5 Eb5 E5 F5:4 -:4 >G5:3 >A5:1');
  E(36,1,1,'C4 D4 C4 F#4 A4 C5 F#5 A5:8');
  E(37,0,tri,'>C5 C#5 D5 E5:4 -:4 >F#5:3 >G5:1');
  E(38,0,16,'>A5');E(39,4,1,'C4 F#4 A4 C5 F#5:8');
  E(40,0,tri,'>A5 Bb5 B5 C6:4 -:4 >D5:3 >E5:1');
  A(36,1,1,'Ab3 Bb3 Ab3 D4 F4 Ab4 D5 F5:8');
  A(37,0,tri,'>Ab4+Ab5 A4+A5 Bb4+Bb5 C5+C6:4 -:4 >D5+D6:3 >Eb5+Eb6:1');
  A(38,0,16,'>F5+F6');
  A(39,1,1,'F3+F4 G3+G4 F3+F4 Ab3+Ab4 D4+D5 F4+F5 Ab4+Ab5 D5+D6:8');
  A(40,0,tri,'>F5+F6 F#5+F#6 G5+G6 Ab5+Ab6:4 -:4 >Bb4+Bb5:3 >C5+C6:1');
  for(const [p,k] of [[H,'C4+C5'],[J,'F#4+A4']]){
    p(35,0,36,'>'+k);p(37,4,1,'>'+k+':3 '+k+' ~'+k+':36');
    p(39,12,1,'>'+k+':3 '+k);p(40,0,16,'~'+k);
  }
  TC(35,0,20,'>B4');T(35,12,4,'>C3+C4');T(36,0,20,'C4+C5');
  T(39,8,tri,'A3+A4 Bb3+Bb4 B3+B4 C4+C5:4');
  T(40,4,1,'>D4+D5:3 >E4+E5 >F#4+F#5:4');


  // p. 59. Stringendo. Ffp followed by a continuous crescendo to ff.
  // The bass pedal is F sharp. First violins continue alone in octava.
  R(41,0,26,'>F#2+F#3');D(41,0,26,'>F#2');B(41,0,26,'>F#3');
  for(const [p,k] of [[H,'E#4+C#5'],[J,'C#4+B4']]){
    p(41,0,12,'>'+k);p(41,12,1,k+':3 '+k);p(42,0,10,'~'+k);
  }
  T(41,0,26,'!F4+Db5');TC(41,0,26,'!D5');L(41,0,26,'!F#2+D3+A#3+D4');
  roll(41,0,24,'F#2',-32,26);K(42,8,2,'>F#2');
  F(41,0,4,'>F#6+A#6');O(41,0,4,'>F#5+A#5');E(41,0,4,'>F5');A(41,0,4,'>C#5+C#6');
  F(41,5,1,'A#4 B4 A#4 D5 E5 F#5 A#5 D6:4');
  O(41,5,1,'A#4 B4 A#4 D4+D5 E4+E5 F#4+F#5 A#4+A#5 D5+D6:4');
  E(41,5,1,'E#4 F#4 E#4 A4 B4 C#5 E#5 A5:4');
  A(41,5,1,'C#4+C#5 D4+D5 C#4+C#5 F4+F5 G4+G5 A4+A5 C#5+C#6 F5+F6:4');
  F(42,1,1,'C#5 D5 C#5 E5 F#5 A#5 D6 F#6:2');
  O(42,1,1,'C#5 D5 C#5');O(42,4,tri,'E5 F#5 A#5 D6:2');
  E(42,1,1,'G#4 A4 G#4');E(42,4,tri,'B4 C#5 E#5 A5:2');
  A(42,1,1,'E4+E5 F4+F5 E4+E5 G4+G5 A4+A5 C#5+C#6 F5+F6 A5+A6:2');
  for(const [p,n] of [[I,0],[II,0],[V,-1],[C,-1]]){
    p(41,1,1,octave('F#4 G4 F#4 A#4 D5 E5 F#5 A#5:4 - A#4 B4 A#4',n));
    p(42,0,1,octave('D5 E5 F#5 A#5 D6:4',n));
  }
  II(42,9,1,'F#5 G5 F#5 A#5:2');V(42,9,1,'F#4 G4 F#4 A#4:2');
  I(42,12,1,'A#5 D6 F#6 A#6');

  // A tempo, giocoso. Take only the D-major resolution up to the rest.
  I(43,0,2,'_D7');II(43,0,2,'_A5');V(43,0,2,'_F#5');
  C(43,0,2,'_D3');B(43,0,2,'_D3');Tr(43,0,2,'A5');
  J(43,0,9,'~A3+A4');F(43,4,2,'_D6+F#6+A6');
  O(43,0,tri,'_C#5 _C5 _B4 _D5:2');
  E(43,0,tri,'_G#5 _G5 _F#5 _A5:2');
  A(43,0,tri,'_A5+C6 _A5+C6 _A5+C6 _A5+C6:2');
  return all;
}

const title='唐璜 · 圆号主题';
// The low horn D continues through the cut. Leave room for its release.
const end=at(43,12);
const desks=[
  // id, patch, channel, family, name, colour, CC7, CC10, CC91, release, filter, lag, cents
  ['I','0:48',0,'strings','第一小提琴','#ffbd76',92,42,36,159,0,0,0],
  ['II','0:48',1,'strings','第二小提琴','#ff9c6d',80,54,35,148,-1,6,-2],
  ['V','0:41',2,'strings','中提琴','#df8871',67,77,34,150,-1,4,2],
  ['C','0:42',3,'strings','大提琴','#d57289',68,87,33,168,0,11,0],
  ['B','0:43',4,'strings','低音提琴','#bf78a2',72,73,26,191,0,17,0],
  ['F','0:73',5,'winds','三支长笛','#75d6ef',54,49,42,146,-2,15,0],
  ['O','0:68',6,'winds','双簧管','#6cc8be',56,78,40,151,0,17,0],
  ['E','0:69',15,'winds','英国管','#70c698',54,83,39,149,-1,18,0],
  ['A','0:71',7,'winds','单簧管','#6bace4',53,56,37,145,0,13,0],
  ['R','0:70',8,'winds','大管与低音大管','#9d99e4',61,74,38,151,0,14,0],
  ['H','0:60',10,'brass','圆号 I、II','#f6cb65',86,40,43,201,0,9,1],
  ['J','0:60',13,'brass','圆号 III、IV','#f6b75d',77,79,45,211,-1,29,-2],
  ['T','0:56',11,'brass','小号 I–III','#f3ab68',54,71,44,139,-2,17,0],
  ['L','0:57',12,'brass','长号与大号','#f58670',70,86,36,163,0,16,0],
  ['K','0:47',14,'colour','定音鼓','#ba92cf',66,60,29,370,0,9,0],
  ['Tr','128:0',9,'colour','三角铁','#a0c3da',59,80,49,868,-1,10,0]
];
const form=[
  [1,'低弦渐起'],
  [6,'圆号主题',8],
  [12,'低音拨奏'],
  [18,'双簧管 · Agitato',12],
  [22,'O · 圆号与大管',8],
  [29,'弦乐接力'],
  [35,'P · 低音乐句'],
  [41,'加速'],
  [43,'解决 · Giocoso']
];
// Previous page: half note 69. Return via stringendo to the pulse
// introduced at L (76). The next explicit indication is 92 at giocoso.
const pulseMap=[
  [1,138],[1,140,8],[2,142],[2,145,8],[3,148],[3,150,8],[4,153],[4,157,8],
  [5,152],[6,150],[6,147,8],[7,152],[7,154,8],[8,151],[8,148,12],[9,152],
  [9,154,8],[10,157],[10,152,12],[11,150],[11,147,12],[12,153],[12,156,8],
  [13,152],[13,149,8],[14,154],[14,158,8],[15,154],[15,150,8],[16,155],
  [16,151,10],[17,149],[17,146,12],[18,148],[18,152,12],[19,156],[19,154,10],
  [20,158],[20,155,12],[21,159],[21,153,12],[22,150],[22,147,8],
  [23,154],[23,156,8],[24,158],[24,155,10],[25,157],[25,160,8],[26,162],
  [26,158,12],[27,160],[27,157,8],[28,162],[28,157,12],[29,161],[29,165,8],
  [30,167],[30,163,12],[31,165],[31,161,12],[32,164],[32,167,8],[33,169],
  [33,165,12],[34,167],[34,162,12],[35,160],[35,165,8],[36,168],[36,163,12],
  [37,166],[37,163,12],[38,165],[38,168,8],[39,171],[39,168,8],[40,170],[40,166,12],
  [41,169],[41,173,4],[41,176,8],[41,179,12],[42,180],[42,182,8],[43,184]
];
function points(list){
  const data=list.map(([bar,v,x])=>[at(bar,x),v]);
  for(let i=1;i<data.length;i++)if(data[i][0]<=data[i-1][0])throw Error('Unordered curve '+data[i]);
  return beat=>{
    let i=0;
    while(i<data.length-1&&data[i+1][0]<=beat)i++;
    if(!data[i+1])return data[i][1];
    const [a,v]=data[i],[b,z]=data[i+1];
    return v+clamp((beat-a)/(b-a),0,1)*(z-v);
  };
}
const shape=points([
  [1,72],[1,78,8],[2,82],[2,91,8],[3,99],[3,104,8],[4,111],[4,120,13],
  [5,121],[5,106,6],[6,103],[6,109,8],[7,119],[7,111,8],[8,114,4],[8,103,14],
  [9,106],[9,96,6],[9,108,8],[10,115,4],[10,103,14],[11,98,4],[11,107,12],
  [12,121],[12,114,8],[13,107],[13,95,10],[14,108],[14,116,6],[14,108,14],
  [15,104],[15,97,5],[15,107,10],[16,111],[16,123,15],[17,119],[17,96,12],
  [18,83],[18,73,11],[18,69,12],[19,72],[19,78,6],[19,74,10],
  [20,72],[20,79,7],[20,74,15],[21,70],[21,82,8],[22,72],[22,83,7],
  [22,106,8],[23,121],[23,114,8],[24,110],[24,119,8],[25,109],[25,105,7],
  [25,114,11],[26,119,6],[26,112,14],[27,117],[27,108,11],[28,113],[28,125,15],
  [29,121],[29,115,8],[30,118],[30,121,13],[31,117],[31,113,6],[31,105,15],
  [32,124],[32,116,9],[33,119],[33,123,13],[34,117],[34,111,7],[34,105,15],
  [35,124],[35,114,5],[35,122,11],[36,118],[36,112,13],[37,118],[37,113,7],
  [37,123,15],[38,119],[38,115,9],[39,112],[39,121,13],[40,118],[40,126,14],
  [41,124],[41,110,4],[41,115,10],[42,118],[42,127,8],[42,112,11],
  [42,95,12],[42,111,15.7],[43,94],[43,84,4],[43,78,6],[43,59,9]
]);
// A long horn note opens out after its attack, leans into the melodic
// high point and lightens before the tongue changes or a breath.
const hornShape=points([
  [6,108,8],[6,121,15],[7,127],[7,116,5],[7,123,12],[8,119,4],[8,108,15],
  [9,115],[9,101,5],[9,109,8],[10,117],[10,120,4],[10,105,15],
  [11,107],[11,114,8],[12,124],[12,119,6],[12,110,14],[13,114],[13,102,12],
  [14,116,4],[14,123,9],[15,112],[15,100,5],[15,108,9],[16,116],[16,126,15],
  [17,121],[17,101,10],[18,85],[18,69,8],[19,57,4],
  [22,111,8],[22,124,15],[23,127],[23,118,5],[23,125,12],[24,120,4],[24,110,15],
  [25,117],[25,105,5],[25,113,8],[26,120,4],[26,109,15],
  [27,111],[27,103,9],[28,114],[28,125,15]
]);
const oboeShape=points([
  [18,110,12],[19,118,6],[19,107,10],[20,116,2],[20,120,7],[20,109,12],
  [21,115,3],[21,120,6],[21,111,10],[22,106],[22,95,7],[23,82,2]
]);
const horn=id=>id==='H'||id==='J';
const strings=id=>['I','II','V','C','B'].includes(id);
function expression(id,beat){
  let x=shape(beat);
  if(beat>=at(5)&&beat<at(29)){
    if(horn(id)){
      x=hornShape(beat);
      if(id==='J')x-=Math.max(0,3*Math.sin((beat-1)*Math.PI/4));
    }
    if(id==='O'&&beat>=at(18,12)&&beat<at(23,3))x=oboeShape(beat);
    if(strings(id)&&id!=='B'&&id!=='C'){
      if(beat>=at(18,12)&&beat<at(22,8))x-=1;
      else if(beat>=at(5,4))x-=beat<at(12)?11:beat<at(14)?9:beat<at(23)?8:5;
    }
    if(beat>=at(24)&&['A','F','E','O'].includes(id))x-=7;
    if(beat>=at(27)&&beat<at(29)&&['A','F','E','O'].includes(id))x+=Math.max(0,(beat-at(28))*2);
    if(id==='T')x-=12;
  }else if(beat>=at(29)&&beat<at(35)){
    if(!strings(id))x-=id==='T'?14:8;
    if(id==='L')x+=8;
    if(strings(id)&&(beat>=at(31,8)&&beat<at(32)||beat>=at(34,8)))x+=9;
  }else if(beat>=at(35)&&beat<at(41)){
    if(['I','II','H','J','T'].includes(id))x-=14;
    if(['F','E','O','A'].includes(id))x-=6;
    if(id==='C')x+=3;
    if(id==='B'||id==='R')x-=6;
  }
  if((id==='T'||id==='L'||id==='K')&&beat>=at(41)&&beat<at(43)){
    const u=(beat-at(41))*4;
    // The instantaneous drop after ff is printed ffp. The low drum
    // starts at p and climbs under the same crescendo, without the accent.
    x=u<1.2&&id!=='K'?123-u*30:78+Math.min(1,Math.max(0,(u-2)/22))*45;
  }
  return clamp(Math.round(x),1,127);
}

const moves={
  I:[[6,0,44,71],[18,0,48,90],[19,0,44,72],[29,0,48,91],
     [35,4,44,68],[41,0,48,94]],
  II:[[31,0,40,58],[43,0,45,59]],
  V:[[5,0,44,73],[28,0,41,67],[35,0,44,69],[36,0,41,67],[43,0,45,64]],
  C:[[43,0,45,67]],B:[[12,0,45,72],[13,0,43,72],[43,0,45,69]]
};
// On the inner desk keep one measured line on each written sixteenth.
// The other divisi line can sustain. The upper desk and violas switch to
// the soundfont's actual Tremolo Strings preset, changing bows separately.
function realise(score){
  const rows=[],bows=new Map();
  for(const n of [...score].sort((a,b)=>a.beat-b.beat)){
    if(!n.mark.includes('.')){rows.push(n);continue;}
    const pulse=n.id==='II'&&(
      n.key===67&&n.bar<=17||n.bar===18||
      n.bar>=20&&n.bar<=22||n.bar>=23&&n.bar<29&&n.key===67||
      n.bar>=35&&n.key===71
    );
    if(pulse){rows.push({...n,pulse:true});continue;}
    const key=n.id+'/'+n.key, last=bows.get(key);
    const turn=n.id==='I'?32:n.id==='V'?16:12;
    if(last&&last.len<turn&&ticks(last.beat+last.len/4)===ticks(n.beat)&&
       !(n.bar===23&&n.x===0)&&!(n.bar===12&&n.x===0)){
      last.len+=n.len;
    }else{
      const hold={...n,hold:true};
      rows.push(hold);bows.set(key,hold);
    }
  }
  return rows;
}
// The inner desk keeps every measured semiquaver. Shape the bow across
// the horn calls, the oboe's answer and the last build, with only a
// light up-bow return. Each turn belongs to the phrase, not a beat loop.
const innerBow=points([
  [5,80],[5,71,8],[6,76,6],[7,69],[8,74,4],[9,68,4],[10,78,2],[11,70,12],
  [18,78],[18,69,15],[20,77,8],[21,82,4],[22,76],[22,83,7],
  [23,79,4],[24,73,6],[25,78,4],[26,81,6],[27,74,8],[28,79,12],
  [35,62,4],[36,55,8],[37,61,12],[38,56,10],[39,59,4],[40,64,10]
]);
function attack(n){
  const {id,bar:b,x,key:k,len:l,mark:m}=n;
  const down=x===0?5:x===8?3:x%4===0?1:0;
  let v=96+down+(m.includes('!')?11:m.includes('>')?6:0);
  if(b<=4){
    v=[,64,75,88,96][b]+down+Math.round(x*.55);
    if(b===1&&['R','D','B'].includes(id))v-=9;
  }else if(b<29){
    if(horn(id)){
      v+=id==='H'?8:4;
      if(l<=2)v-=m.includes('>')?0:4;
      if(b===16||b===28)v+=x*.48;
      if(b===17)v-=5;
      if(b>=22)v+=2;
    }else if(n.pulse)v=innerBow(n.beat)-(x%2?2:0);
    else if(n.hold)v-=9;
    else if(id==='I'&&b===5)v+=13;
    if(b>=19&&b<=22&&id!=='O'&&!horn(id)&&!(b===22&&x>=8))v-=24;
    if(id==='O'&&(b===18&&x>=12||b>=19&&b<=22))v+=l<=1?-4:l>4?4:0;
    if(b>=24&&['A','F','E','O'].includes(id))v-=l>8?9:5;
    if(b===28)v+=x*.48-2;
    if(id==='R'&&b>=22)v+=3;
    if(id==='T')v-=8;
    if(id==='B')v-=6;
  }else if(b<35){
    if(strings(id)){
      v+=l<2?x*.65+2:8;
      if(id==='II')v-=10;
    }else v-=id==='L'?12:l>28?8:4;
  }else if(b<41){
    if(n.pulse)v=innerBow(n.beat)-(x%2?2:0);
    else if(n.hold)v-=id==='II'?21:8;
    else if(id==='I'||id==='II')v+=id==='I'?10:-8;
    else if(id==='L'||id==='C')v+=6;
    else if(['R','D','B'].includes(id))v+=2;
    else if(id==='T'&&b>=39)v+=(x-12)*.8-4;
    else if(horn(id)||id==='T')v-=10;
    else if(l<=1)v+=x*.9-7;
    else if(l>=8)v-=3;
  }else if(b<43){
    if(id==='I')v+=9;
    if(id==='II')v-=9;
    if(l<2)v+=x*.7-4;
    if(id==='B'||id==='D')v-=6;
    if(b===42&&x>=8)v+=4;
    if(b===42&&id==='I'&&x>=12)v-=10+(x-12)*3;
  }else{
    v=id==='Tr'?69:id==='F'?66:id==='I'?81:strings(id)?79:horn(id)?79:73;
    if(x===4)v+=4;
  }
  if(id==='K'&&l<1)v-=8;
  if(id==='F')v-=Math.max(0,k-74)*.55;
  if(id==='O'&&k>=80)v-=4;
  if(id==='E')v-=3;
  if(id==='T'&&k>=73)v-=7;
  return clamp(Math.round(v+n.weight),22,126);
}
function gate(n){
  const {id,bar:b,x,len:l,mark:m}=n;
  if(b===43)return id==='Tr'||horn(id)?l-.18:id==='I'||strings(id)?l*.89:l*.62;
  if(id==='K')return l<1?.5:Math.min(3.6,l*.9);
  if(n.pulse)return .98;
  if(n.hold)return l-.08;
  if(m.includes('_'))return l*.76;
  if(horn(id)){
    if([9,15,25].includes(b)&&x===0)return l*.74;
    if(b===6||b===22)return l-(id==='H'?.12:.45);
    if([7,23].includes(b)&&l>12)return l-(id==='H'?.19:.47);
    if((b===16||b===28)&&x===8)return l-.36;
    if(m.includes('>')&&l<2)return l*.85;
    if(l>=8)return l-(id==='J'?.51:.26);
    return l*(l<2?.9:.94);
  }
  if(b===42&&x===8)return l*.86;
  if(l>=8)return l-(strings(id)?.1:m.includes('~')?.2:.36);
  if(l<=1.5)return l*(m.includes('>')?.85:strings(id)?1.02:.99);
  if(m.includes('>')&&l<5)return l*.81;
  if(b<=4&&l===2)return l*.91;
  if(l===4&&x===4&&b===37)return l*.82;
  return l*.94;
}
function perform(id,score,lag){
  const pile=new Map();
  for(const n of score)if((n.id==='D'?'R':n.id)===id){
    const tick=ticks(n.beat);
    if(!pile.has(tick))pile.set(tick,new Map());
    const chord=pile.get(tick),prior=chord.get(n.key);
    if(prior){
      prior.len=Math.max(prior.len,gate(n));
      prior.velocity=Math.max(prior.velocity,attack(n));
    }else chord.set(n.key,{midiNote:n.key,len:gate(n),velocity:attack(n),n});
  }
  const result=[],prior=new Map();
  for(const [tick,chord] of [...pile].sort((a,b)=>a[0]-b[0])){
    for(const key of [...chord.keys()].sort((a,b)=>a-b)){
      const {n,len,velocity}=chord.get(key);
      const swing=horn(id)&&n.len>7&&n.bar<29?(id==='J'?6:-3):0;
      const start=tick+lag+swing;
      const finish=start+Math.round(len*ppq/4);
      const old=prior.get(key);
      if(old&&old.endTime>=(start-2)/ppq)old.endTime=(start-3)/ppq;
      const item={midiNote:key,startTime:start/ppq,endTime:Math.min(ticks(end),finish)/ppq,velocity};
      result.push(item);prior.set(key,item);
    }
  }
  return result;
}
function controls(t,id,volume,pan,room){
  const changes=t.events;
  const cc=(number,value,beat=0)=>changes.push({beat:grid(beat),type:'cc',number,value});
  cc(7,volume);cc(10,pan);cc(91,room);
  let level=volume;
  for(const [bar,x,patch,volume] of moves[id]||[]){
    const beat=at(bar,x)-1/ppq;
    changes.push({beat,type:'program',value:patch});
    if(level!==volume)cc(7,volume,beat);
    level=volume;
  }
  const sample=new Set([0]);
  for(const n of t.notes){
    const start=Math.round(n.startTime*24)/24;
    sample.add(ticks(Math.min(n.startTime,start)));
    if(id==='Tr'||id==='K')continue;
    for(let b=Math.ceil(n.startTime*4)/4;b<n.endTime-.01;b+=.25)sample.add(ticks(b));
  }
  let current;
  for(const tick of [...sample].sort((a,b)=>a-b)){
    const value=expression(id,tick/ppq);
    if(current!==value){cc(11,value,tick/ppq);current=value;}
  }
  const statement=[
    [6,8,8,7],[7,0,20,12],[9,8,12,10],[11,0,20,8],[13,0,20,11],
    [15,8,10,7],[17,0,id==='J'?20:33,8],[22,8,8,8],[23,0,20,14],
    [25,8,12,11],[27,0,18,8]
  ];
  const sing={
    H:statement,J:statement.map(([b,x,l,v])=>[b,x,l,Math.max(2,v-4)]),
    O:[[18,12,6,8],[19,8,10,13],[20,12,6,9],[21,12,8,11],[22,8,10,9],[24,8,12,7]],
    F:[[24,8,12,7],[29,0,30,8],[32,0,30,8]],
    R:[[23,0,20,9],[25,8,12,7],[27,0,18,8]],
    C:[[35,8,12,13],[37,8,12,11],[39,0,20,10]],
    B:[[35,8,12,6],[37,8,12,5],[39,0,20,7]]
  };
  for(const [b,x,span,max] of sing[id]||[]){
    for(const [u,amount] of [[.2,0],[.37,.32],[.55,.68],[.74,1],[.89,.6],[.99,0]])
      cc(1,Math.round(max*amount),at(b,x+span*u));
  }
  if(current!==127)cc(11,127,end);
  changes.sort(Project.events.compare);
}

function build(){
  const p=Object.assign(Project.create(),{
    title,bpm:pulseMap[0][1],key:'C',ppq,font:'TimGM6mb.sf2',midiEnd:end,
    beatsPerMeasure:2,denominator:2,meters:[],
    tempos:pulseMap.slice(1).map(([bar,bpm,x])=>({beat:at(bar,x),bpm})),
    markers:[[2,'stringendo'],[5,'a tempo'],[6,'Molto espressivo e marcato',8],
      [10,'sfz'],[18,'agitato',12],[24,'marcato',6],[31,'marcato'],
      [41,'ffp · cresc.'],[43,'a tempo, giocoso']].map(([bar,text,x])=>({beat:at(bar,x),text,type:7})),
    folders:[
      {id:'strings',name:'弦乐'},{id:'winds',name:'木管'},
      {id:'brass',name:'铜管'},{id:'colour',name:'打击乐'}
    ],
    tracks:[]
  });
  const score=realise(notation());
  const start=i=>form[i]?at(form[i][0],form[i][2]):end;
  p.sections=form.map(([,name],i)=>({name,start:start(i),end:start(i+1)}));
  for(const [id,patch,channel,folder,name,color,volume,pan,room,release,brightness,lag,detune] of desks){
    const t=Project.track(patch,p.tracks.length,{
      name,channel,folder,color,fontId:'builtin',fontName:p.font,tone:{release,brightness},detune,
      clefs:id==='Tr'?['percussion']:[['C','B','R','K','L'].includes(id)?'F':id==='V'?'C':'G']
    });
    t.notes=perform(id,score,lag);
    controls(t,id,volume,pan,room);
    t.clips=p.sections.filter(s=>t.notes.some(n=>n.startTime>=s.start&&n.startTime<s.end));
    p.tracks.push(t);
  }
  return Project.parse(require('./ensemble-mix.cjs')('don-juan-horns',p));
}
const entry={
  id:'don-juan-horns',file:'don-juan-horns.json',title,credit:'理查·施特劳斯 · Op. 20',
  style:'交响诗 · 圆号主题',
  tags:'Don Juan 唐璜 理查 施特劳斯 Richard Strauss 1888 1890 管弦乐 浪漫主义 交响诗 圆号 英雄主题 铜管 震音 双簧管 大管 低音提琴 定音鼓 圆号合奏 horns bassoons oboe 小号 单簧管 长笛 小提琴 中提琴 三角铁',
  accent:'#f6cb65',cue:0,spots:[
    {id:'don-juan-call',title:'四支圆号',beat:at(6,8),patch:'0:60',channel:10,lane:'expression'},
    {id:'don-juan-oboe',title:'双簧管 · Agitato',beat:at(18,12),patch:'0:68',channel:6,lane:'expression'},
    {id:'don-juan-o',title:'O · 大管接句',beat:at(22,8),patch:'0:70',channel:8,lane:'expression'},
    {id:'don-juan-run',title:'低弦上行',beat:at(29),patch:'0:42',channel:3,lane:'velocity'},
    {id:'don-juan-p',title:'P · 低音主题',beat:at(35,4),patch:'0:42',channel:3,lane:'expression'},
    {id:'don-juan-ffp',title:'骤弱后渐强',beat:at(41),patch:'0:57',channel:12,lane:'expression'}
  ]
};
function write(target=path.resolve(__dirname,'../songs')){
  const project={...build(),fx:require('./ensemble-mix.cjs').hall(entry.id)};
  fs.mkdirSync(target,{recursive:true});
  const catalog=path.join(target,'index.json');
  const manifest=fs.existsSync(catalog)?JSON.parse(fs.readFileSync(catalog,'utf8')):[];
  const index=manifest.findIndex(row=>row.id===entry.id);
  if(index<0)manifest.push(entry);else manifest[index]=entry;
  fs.writeFileSync(path.join(target,entry.file),JSON.stringify(project)+'\n');
  fs.writeFileSync(catalog,JSON.stringify(manifest,null,2)+'\n');
  return project;
}
if(require.main===module){
  const p=write(process.argv[2]);
  const duration=Project.clock(p).seconds(end).toFixed(2);
  const count=field=>p.tracks.reduce((s,t)=>s+t[field].length,0);
  console.log(entry.id,p.tracks.length,'tracks,',count('notes'),'notes,',count('events'),'events,',duration+'s');
}
module.exports={build,write,entry,notation,at,desks,ppq,base,pitch,clamp};
