'use strict';
// Richard Strauss, Don Juan op. 20. Munich, Jos. Aibl [1890], plate R. 2641.
// IMSLP #18774, original engraving. The printed first system starts at p.5.
// This file contains the notation, not a MIDI import. See docs/don-juan.md.
// Bar numbers are one-based. Positions and lengths count sixteenth notes.
// C4 is middle C. Accidentals are explicit, including those in the key.
// The occasional written transposing staff is routed through "part" below.
// Prefixes: > weight, ! marcato, . detached, ~ bound, _ sustained. Ties are
// one attack with the full written duration. Fractional steps are tuplets.
const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'..');
const Project=global.Project=require(path.join(base,'js/project'));
const at=(bar,x=0)=>((bar-1)*16+x-(bar>30?4:0))/4;
const ppq=960;
const ticks=beat=>Math.round(beat*ppq);
const grid=beat=>ticks(beat)/ppq;
const clamp=(x,low,high)=>Math.min(high,Math.max(low,x));
const tu=4/3, six=4/6;
const nat={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function pitch(name){
  const m=/^([A-G])([b#x]?)([0-8])$/.exec(name);
  if(!m)throw Error('Unreadable pitch '+name);
  return 12*(+m[3]+1)+nat[m[1]]+({'':0,b:-1,'#':1,x:2})[m[2]];
}
function notation(){
  const score=[];
  const part=(id,trans=0)=>(bar,start,unit,line,weight=0)=>{
    let x=start;
    for(const token of line.trim().split(/\s+/)){
      const [name,length]=token.split(':');
      const [n,d=1]=length?length.split('/').map(Number):[unit];
      const len=n/d;
      if(!len || len<=0 || x<-1e-8 || x>=(bar===30?12:16)-1e-7)
        throw Error(id+' bar '+bar+' position '+x+' token '+token);
      if(name!=='-'){
        const mark=(name.match(/^[>!.~_]+/)||[''])[0];
        const keys=name.slice(mark.length).split('+').map(k=>pitch(k)+trans);
        for(const [j,key] of keys.entries())score.push({
          id,bar,x,len,key,mark,weight:weight+(keys.length>1&&key!==Math.max(...keys)?-3:0),
          head:j===0,beat:at(bar,x)
        });
      }
      x+=len;
    }
    return x;
  };
  const I=part('I'),II=part('II'),V=part('V'),C=part('C'),B=part('B',-12);
  const F=part('F'),Pi=part('Pi',12),O=part('O'),E=part('E',-7),A=part('A',-3);
  const R=part('R'),D=part('D',-12),H=part('H',-8),T=part('T',4),L=part('L');
  const K=part('K'),Y=part('Y'),G=part('G',12),X=part('X');
  const octave=(line,n)=>line.replace(/[A-G][#bx]?[0-8]/g,k=>k.slice(0,-1)+(+k.slice(-1)+n));
  const strings=(...args)=>{I(...args);II(...args);};
  const split=(bar,notes)=>{for(const [p,x,d,line,w] of notes)p(bar,x,d,line,w);};
  const roll=(bar,x,key,count,level,diff=0)=>{
    for(let j=0;j<count;j++){
      if(x>=(bar===30?12:16)){x=0;bar++;}
      K(bar,x,.48,key,Math.round(level+j/Math.max(1,count-1)*diff+(j%2?-5:1)));
      x+=.5;
    }
  };

  // Aibl p. 5. The first sixteenth is silent. Celli are in bass and then tenor
  // clef, the upper trombones in tenor. The tremolos and the harp glissando
  // are measured only for the MIDI performance.
  const vault='>G3 A3 G3 C4 E4 G4 C5';
  strings(1,1,1,vault+' >E5:8');
  V(1,1,1,vault+' >G4:8');
  C(1,1,1,octave(vault,-1)+' >E4:8');
  B(1,8,8,'>E4');
  split(1,[[F,8,8,'E5'],[O,8,8,'C5+E5'],[E,8,8,'D5'],[A,8,8,'Bb4+Eb5'],
    [R,8,8,'E4'],[D,8,8,'E4'],[H,8,8,'Eb4+C5+Ab4'],[L,8,8,'E3']]);

  const fly='F#5 G5 A5 >B5:4 -:4 E6:3 F#6:1';
  const dip='D4 C#4 C4 >B3:4 -:4 G3:3 F#3:1';
  split(2,[
    [I,0,tu,fly],[II,0,tu,'D5 E5 F#5 >F#5:4 -:4 E5:3 F#5:1'],
    [V,0,tu,'A4 B4 E5 >D#5:4 -:4 B4:3 D#5:1'],
    [C,0,tu,'F#4 G4 A4 >B4:4 -:4 G3:3 F#3:1'],[B,0,tu,dip],
    [F,0,tu,fly],[F,12,3,'B5 D#6:1'],[O,0,tu,'D5+F#5 E5+G5 F#5+A5 F#5+B5:4 -:4 B4+B5:3 B4+A5:1'],
    [E,0,tu,'E5 F#5 B5 A#5:4 -:4 F#5:3 A#5:1'],
    [A,0,tu,'C5+F5 D5+G5 G5+A5 F#5+A5:4 -:4 D5+G5:3 F#5+A5:1'],
    [R,0,tu,dip],[R,12,3,'B3 B3:1'],[D,0,tu,dip],
    [H,0,tu,'F4+D5 G4+Eb5 C5+F5 B4+G5:4 -:4 G4+G5:3 G4+G5:1'],
    [H,0,tu,'Bb4 A4+C5 Ab4+D5 G4+D5:4 -:4 Eb4+C5:3 G4+D5:1'],
    [T,12,3,'C4 D4:1'],[L,0,tu,'D3 C#3 C3 B2:4']
  ]);
  split(3,[
    [I,0,8,'G#6 >B6:12'],[II,0,8,'G#5 >B4+B5:12'],[V,0,8,'E5 >E4+E5:12'],
    [C,0,8,'E3 >G#2:12'],[B,0,8,'E3 >G#2:12'],
    [F,0,8,'G#6+E6 >G#6+B6+E6:12'],[O,0,8,'B4+B5 >E5+G#5:12'],
    [E,0,8,'B5 >F#5:12'],[A,0,8,'G5+B5 >G5+D6:12'],
    [R,0,8,'E3+B3 >G#2+G#3:12'],[D,0,8,'E3 >G#2:12'],
    [H,0,8,'G4+G5+C5+E5 >C5+E5+G4+G5:12'],[T,0,8,'C4+E4 >C4+G4:12'],
    [L,8,12,'>E3+B3+G#2']
  ]);
  roll(3,8,'B2',24,-21,3);
  const run6='C#5 D#5 E5 F#5 G#5 A5';
  const run5='E4 F#4 G#4 A4 B4';
  split(4,[
    [I,4,tu,'E5 F#5 B4 ~G#5:10'],
    [II,4,tu,'E5 F#5 B4 G#5:4'],[II,12,six,run6],
    [V,4,3,'G#4 D#4:1'],[C,4,3,'B2 B2:1'],[B,4,3,'B2 B2:1 ~E3:10'],
    [F,4,tu,'E6 F#6 B5 G#6+E6:8'],[F,4,3,'E6 D#6:1'],[O,4,3,'B4+B5 B4+A5:1 B4+G#5:8'],
    [E,4,3,'F#5 A#5:1 ~B5:10'],[A,4,tu,'G5 A5 D5 G5+B5:8'],
    [R,4,3,'B2+B3 B2+B3:1 ~E3+B3:10'],[D,4,4,'B2 ~E2:10'],
    [H,4,3,'G4+G5+E4+C5 G4+F5+G4+D5:1 ~G4+E5+C5:10'],
    [T,4,3,'E4+C5+G4 G4+D5:1 ~C5+E5+G4:10'],
    [L,4,3,'G#3+B3+B2 A3+D#4+B2:1 ~E2+B2+G#3+E4:10'],
    [K,4,3,'B2 B2:1']
  ]);
  roll(4,8,'E3',18,-25,19);
  for(const [p,n] of [[V,0],[C,-1],[Y,0],[Y,-1]]){
    p(4,8,.8,octave(run5,n),-5);
    p(4,12,six,octave(run6,n),-2);
    p(5,0,2,octave('>B5',n));
  }
  II(5,0,2,'>B5');
  X(5,0,2,'>C#3');
  const flash='>B5:3 >G#5:1 >F#5:16/3 G5:4/3 G#5:4/3 D#5 E5 A#4';
  F(5,0,tu,octave(flash,1));O(5,0,tu,flash);
  A(5,0,tu,'>D6:3 >B5:1 >A5:16/3 A#5:4/3 B5:4/3 F#5 G5 C#5');


  // p. 6. The slash on a dotted minim marked "6" means two groups of
  // three re-attacked quavers. Keep the weak notes behind the beat heads.
  const pulse=(p,b,x,key,n=6,w=0)=>{
    const i=score.length;
    for(let j=0;j<n;j++)p(b,x+j*tu,tu,'.'+key,w+[1,-7,-5,-1,-7,-4][j%6]);
    // Preserve the measured strokes in notation(), including those assigned
    // to a sustained desk in the sampler reduction.
    const keys=score.slice(i).map(note=>note.key);
    const upper=Math.max(...keys),lower=Math.min(...keys);
    const bind=p===F||p===I?upper:p===O||p===II||p===V||p===C?lower:p===H&&b<17?upper:null;
    for(let j=i;j<score.length;j++){
      const note=score[j];
      if(note.key===bind && (upper!==lower || p===H||p===F||p===I)){
        note.bound={start:x,len:n*tu};
      }else note.strokes=true;
    }
  };
  const half=(p,b,a,z=a,w=0)=>{pulse(p,b,0,a,6,w);pulse(p,b,8,z,6,w);};
  const fall='C#6 B5 G#5 >E5:2';
  F(6,0,tu,fall);O(6,0,tu,octave(fall,-1));A(6,0,tu,'E5 D5 B4 >G4:2');
  const streak='>C#6 B5 E5 F#5 Fx5 G#5 D#5 E5 A#4 C#5 B4 G#4';
  strings(6,0,tu,streak);V(6,0,tu,octave(streak,-1));
  C(6,8,tu,'D#4 E4 A#3 C#4 B3 G#3');
  for(const [p,k] of [[I,'E4'],[II,'E4'],[V,'E3'],[C,'E3']])p(7,0,2,'>'+k);
  K(7,0,tu,'>E3 E3 E3 E3:2 -:6 >E3:4');
  split(7,[
    [O,12,4,'G#4+E5'],[E,12,4,'F#5'],[A,12,4,'G4+D5'],[R,12,4,'D#3'],[D,12,4,'D#3'],
    [H,12,4,'E4+G4+C5+E5'],[T,12,3,'G3+G4 G3+G4:1'],[L,12,4,'D#3+E3+G#3+B3'],
    [I,12,4,'E4+B4'],[II,12,4,'B3+G#4'],[V,12,4,'G#3+E4'],[C,12,4,'D#3'],[B,12,4,'D#3']
  ]);
  for(const [p,k] of [[O,'E5+G#5'],[E,'G#5'],[A,'B4+G5'],[R,'C#3'],[D,'C#3'],
    [H,'E4+A4+C5+E5'],[L,'C#3+E3+G#3+C#4'],[K,'E3'],[I,'E4+E5'],[II,'G#4+C#5'],[V,'G#3+E4'],[C,'C#3'],[B,'C#3']])p(8,4,2,'>'+k);
  T(8,0,12,'C4+C5 C5+D5+F#4:4');
  split(8,[[O,12,4,'E5+A#5'],[E,12,4,'C#5'],[A,12,4,'A4+A5'],[R,12,4,'C3+C4'],
    [D,12,4,'C3'],[H,12,4,'F#4+C5+D5'],[L,12,4,'C3+F#3+A#3+E4'],[K,12,4,'E3']]);

  // pp. 6–7, first broad phrase. The melody has a short breath before
  // each accented upbeat, while the lower strings switch to pizzicato.
  split(9,[[O,0,2,'E5+B5'],[E,0,2,'D#5'],[R,0,2,'B2'],[D,0,2,'B2'],
    [H,0,2,'C5+E5'],[T,0,2,'G4+C5+E5'],[L,0,2,'B2+G#3+B3+E4'],[K,0,2,'E3']]);
  half(F,9,'E5+G#5');
  pulse(O,9,4,'G#4+E5',9);
  half(A,9,'D5');pulse(R,9,0,'E4');pulse(R,9,8,'E4+G#4');half(H,9,'G4');
  half(F,10,'G5+A#5');half(O,10,'C#5+G5');half(A,10,'C#5+G5');
  half(R,10,'E4+G4');half(H,10,'G4');
  half(F,11,'G#5+B5','A5+C#6');half(O,11,'B4+G#5','C#5+A5');
  half(A,11,'D5+G5','E5+G5');half(R,11,'E4+G#4','E4+A4');half(H,11,'G4','F4');
  half(F,12,'B5+E6');half(O,12,'E5+B5');half(A,12,'D5+G5');half(R,12,'E4+G#4');
  half(H,12,'E4+G4');T(12,8,8,'~C4+G4',-14);L(12,8,8,'~G#2+E3+B3',-12);
  split(13,[[T,0,2,'Eb4+G4+Bb4'],[L,0,2,'G2+D3+B3'],[H,0,2,'Eb4+Bb4']]);
  half(F,13,'B5+D6+G6','B5+D6+E6');half(O,13,'D5+B5');
  half(A,13,'D5+Bb5','D5+G5');half(R,13,'D4+G4','D4+E4');
  E(13,8,4,'D#4 E4');D(13,8,4,'G#3 A3');pulse(H,13,8,'Bb4+C5');
  const pluck=(b,x,t,v,c,bass,h=0)=>{
    if(t)Y(b,x,2,t,h);
    if(v)V(b,x,2,v,h);
    if(c)C(b,x,2,c,h);
    if(bass)B(b,x,2,bass,h);
  };
  pluck(9,0,'B2+E3+G#3+B3+E4+G#4+B4+E5','B3+G#4','B2+G#3+E4','B2',6);
  pluck(10,0,'B2+E3+G3+A#3+E4+G4+A#4+C#5+E5','C#4+A#4','B2+G3+E4','B2');
  pluck(11,8,'A2+C#3+E3+A3+E4+A4+C#5+E5','E4+C#5','A2+E3+C#4','A2');
  pluck(12,0,'G#2+B2+E3+G#3+G#4+B4+E5+G#5','E4+B4','G#2+E3+B3','G#2');
  pluck(13,8,'G#2+G#3+E4+D5+E5','D4+B4','G#2+E3+B3','G#2');
  pluck(13,12,'A2+A3+E4+D5+E5','D4+B4','A2+E3+B3','A2');
  I(9,0,12,'~G#5 E5:2 -:1 >G#5:1');II(9,0,12,'~G#4 E4:2 -:1 >G#4:1');
  const twins=(b,d,l)=>{I(b,0,d,l);II(b,0,d,octave(l,-1));};
  twins(10,12,'_C#6 A#5:3 E6:1');
  twins(11,8,'E6 ~G#6:6 A6:2');
  twins(12,12,'_B6 B6:3 C#7:1');
  twins(13,2,'D7 - >F6:8 E6 -:1 >F#6:1');


  // p. 7. The two melody octaves separate briefly. The E-major key
  // signature is re-applied at every bar, flats and naturals respelled.
  twins(14,8,'>A6 G#6:4 G#6:3 A6:1');
  twins(15,2,'B6 - >B5:8 D6 -:1 >C#6:1');
  I(16,0,8,'>G#5 A5:4 E5:2 -:1 G#5:1');
  II(16,0,8,'>G#4 A4:4 C#5:2 -:1 E5:1');
  pluck(14,4,'A#2+A#3+E4+D5+E5','E4+D5','A#2+E3+D4','A#2');
  pluck(14,8,'B2+B3+E4+D5+E5','E4+D5','B2+E3+D4','B2');
  pluck(15,8,'G#2+G#3+F#4+B4+D5','B3+F#4','F#3+G#3+D4','G#3');
  pluck(15,12,'C#2+C#3+G#4+B4+C#5','B3+E#4','C#3+E#3+C#4','C#3');
  pluck(16,4,'F#2+F#3+C#4+G#4+B4+C#5','B3+E#4','F#3+C#4','F#3');
  split(16,[[Y,12,4,'F#2+F#3+C#4+F#4+A4+C#5'],[V,12,4,'A3+F#4'],
    [C,12,4,'F#2+F#3+E4'],[B,12,4,'F#2']]);
  for(const [p,a,b,c] of [[F,'D6+E6','D6+E6','C#6'],[O,'D5+E5','D5+E5','C#5'],
                          [A,'F5+G5','B4+G5','B4+G5'],[H,'Bb4+C5','C5+E5','C5+E5']]){
    pulse(p,14,0,a);pulse(p,14,8,b,3);pulse(p,14,12,c,3);
  }
  pulse(R,14,0,'D4+E4');R(14,8,4,'D4+E4');
  E(14,4,4,'E#4 F#4');D(14,4,4,'A#3 B3');
  T(14,8,8,'~C5+E4',-12);T(14,8,4,'Bb4 A4',-13);
  L(14,8,8,'~E4',-12);L(14,8,4,'B2+B3 C#3+C#4',-12);
  T(15,0,2,'E4+G4+C5',-6);L(15,0,2,'D3+D4+E4',-6);
  half(F,15,'B5+E6','B5+G#5');
  for(const [p,a,b,c] of [[O,'B4+G#5','D5+G#5','C#5+G#5'],
    [A,'B4+G5','D5+A5','D5+G#5'],[R,'B3+D4','B3+F#4','B3+E#4'],
    [H,'C5+E5','Bb4+E5','A4+E5'],[F,'G#5+B5','A5+F#5','A5+C#6+E5']]){
    const m=p===F?16:15;
    pulse(p,m,0,a);pulse(p,m,8,b,3);pulse(p,m,12,c,3);
  }
  E(15,8,4,'D#4 G#4');D(15,8,4,'G#3 C#4');
  pulse(O,16,0,'B4+G#5');O(16,8,4,'A4+F#5 C#5+E5:2 -:1 E5+G#5:1');
  E(16,12,2,'B4 -:1 D#5:1');
  pulse(A,16,0,'E5+G#5');A(16,8,tu,'E5+A5 C5+E5 C5+E5');pulse(A,16,12,'C5+E5',3);
  half(R,16,'B3+G#4','A3+F#4');D(16,12,4,'F#3');
  pulse(H,16,0,'D4+A4+C#5');pulse(H,16,8,'D4+A4');H(16,8,4,'A4+D5');

  split(17,[[F,0,4,'F#5+B5+D#6'],[O,0,4,'D#5+F#5'],[E,0,4,'C#5'],
    [A,0,4,'D5+F#5'],[R,0,4,'B3+D#4'],[D,0,20,'B3'],[H,0,4,'D4+B4'],
    [Y,0,4,'B2+D#3+F#3+B3+D#4+F#4+B4+D#5']]);
  for(const p of [H,T]){
    p(17,0,12,'>G4 D4:2 -:1 >G4:1',4);
    p(18,0,12,'_B4',4);
    p(19,0,12,'>G4 D4:2 -:1 >G4:1',6);
    p(20,0,16,'_B4',6);
  }
  for(const p of [I,II]){
    const high=p===I?'F#5':'D#5',dyad=p===I?'B4+F#5':'F#4+D#5';
    pulse(p,17,0,high,3);pulse(p,17,4,dyad,9);
    half(p,18,dyad);half(p,19,dyad);pulse(p,20,0,dyad);
  }
  for(const b of [17,18,19,20]){
    if(b<20)half(V,b,'B3+F#4');else{pulse(V,b,0,'B3+F#4');V(b,8,4,'C4+F#4');}
    const c=b<19?'B2+F#3+D#4':'A2+F#3+D#4';
    half(C,b,c,b===20?'A2+D#3+C4':c);
  }
  B(17,0,20,'_B2');B(19,0,20,'_A2');B(20,8,8,'A2');
  I(20,8,4,'C5+F#5 >G4');II(20,8,4,'F#4+D#5 >G3+G4');V(20,12,4,'>G3');
  R(18,8,8,'B2+B3');R(19,0,8,'A2+A3');H(18,8,16,'D4+B4');
  R(20,8,8,'A2+A3');H(20,8,8,'D4+Ab4');
  D(19,0,20,'_A3');D(20,8,8,'A3');
  K(18,8,3,'>B2 B2:1 B2:2');K(20,8,3,'>C3 C3:1 C3:2');
  Y(19,0,4,'A2+D#3+F#3+A3+D#4+F#4+B4+D#5');
  Y(20,8,4,'A2+D#3+F#3+A3+D#4+F#4+A4+C5+D#5');

  F(18,0,tu,'>F#6:3 >D#6:1 >C#6:16/3 Cx6 D#6 A#5 B5 E#5');
  O(18,0,tu,'>F#5:3 >D#5:1 >C#5:16/3 Cx5 D#5 B4:2');
  A(18,0,tu,'>A5:3 >F#5:1 >E5:16/3 E#5 F#5 C#5 D5 G#4');
  F(19,0,tu,'G#5 F#5 D#5 >B4:2');A(19,0,tu,'B4 A4 F#4 >D4:2');
  F(20,0,tu,'>B6:3 >G#6:1 >F#6:16/3 E6 D#6 F#6 C6 A5');
  O(20,0,tu,'>B5:3 >G#5:1 >F#5:16/3 E5 D#5 F#5:2');
  A(20,0,tu,'>D6:3 >B5:1 >A5:16/3 G5 F#5 A5 Eb5 C5');

  // p. 8. The lower instruments drive the two waves at rehearsal A.
  // Measured string triplets pass back and forth with the bassoons.
  split(21,[
    [I,0,4,'E5 C5:2 -:1 >E5:1 >A5 F#5:3 C6:1'],
    [II,0,4,'E4+E5 C4+C5:2 -:1 >E4+E5:1 >A4+A5 F#4+F#5:3 C5+C6:1'],
    [V,0,4,'E4 C4:2 -:1 >E4:1 >A4 F#4:3 C5:1'],
    [C,0,4,'C3+E3+C4 - C3+F#3+D#4'],[B,0,4,'C3 - C3'],
    [F,0,4,'G5'],[E,0,12,'G5'],[A,0,4,'Bb4'],
    [R,0,4,'C3+C4'],[D,0,4,'C4'],[H,0,4,'C5+Eb4'],
    [Y,0,4,'C3+E3+G3+C4+E4+G4+C5+E5 - C3+E3+G3+C4+F#4+A4+D#5+F#5']
  ]);
  pulse(F,21,4,'G5',3);pulse(F,21,8,'A5');
  pulse(O,21,0,'E5+G5');pulse(O,21,8,'D#5+F#5');
  pulse(A,21,4,'Eb5+G5',3);pulse(A,21,8,'Eb5+F#5');
  pulse(R,21,4,'E4+G4',3);pulse(R,21,8,'D#4+F#4');
  pulse(H,21,0,'Ab4');pulse(H,21,8,'Ab4+B4+F5');
  for(const m of [21,22])K(m,4,2,'C3 -:6 C3');
  split(22,[
    [I,0,4,'C6 E6:3 F#6:1 G6:2 -:2 E6:3 B6:1'],
    [II,0,4,'C5+C6 E5+E6:3 F#5+F#6:1 G5+G6:2 -:2 E5:3 B5:1'],
    [V,0,4,'C5 E5:3 F#5:1 G5:2 -:2 E4:3 B4:1'],
    [C,0,4,'C3+G3+E4 - C3+Bb3+G4'],[B,0,4,'C3 - C3'],
    [Y,0,4,'C3+E3+G3+C4+G4+C5+E5+G5 - C3+E3+G3+C4+A#4+E5+G#5+A5'],
    [H,8,4,'Ab4+C5+Ab5'],[T,12,4,'F#4+Eb4'],[L,12,4,'C3+G3+A#3+E4']
  ]);
  pulse(F,22,0,'C6');F(22,8,tu,'C6+E6 C6+E6 C6+E6 C6+E6:4');
  pulse(O,22,0,'E5+G5');O(22,8,tu,'G5+A#5 G5+A#5 G5+A#5 G5+A#5:4');
  pulse(A,22,0,'Eb5+G5');A(22,8,tu,'Db5+G5 Db5+G5 Db5+G5 Db5+G5:4');
  pulse(R,22,0,'E4+G4');R(22,8,tu,'E4+G4 E4+G4 E4+G4 E4+G4:4');
  pulse(H,22,0,'Ab4+C5+Eb5');


  const echo='C#5 D#5 E5 Fx5 G#5 A#5';
  const answer='B5 B#5 D#6 C#6 B5 A5 F#5 D#5 B4 A4 G#4 F#4';
  const swell='B4 C#5 D#5 E5 F#5 Fx5';
  const descend='G#5 B5 C#6 D6 F#6 E6 D6 B5 G#5 F#5 E5 D5';
  for(const [p,n] of [[I,0],[II,0],[V,-1]]){
    p(23,0,4,octave('>B6',p===I?0:p===II?-1:-2));
    p(23,8,tu,octave(echo,n));
    p(24,0,tu,octave(answer,n));p(25,0,4,octave('E4',n));
    p(25,8,tu,octave(swell,n));p(26,0,tu,octave(descend,n));
  }
  const bright='>B2 D#3 E3 F#3 G#3 A3 ~A#3:4 B3:4';
  const dark='>B2 C#3 D3 D#3 E3 F#3 ~Fx3:4 G#3:4';
  for(const p of [C,B,R,D]){
    p(23,0,tu,bright);p(24,0,12,'~B2');p(25,0,tu,dark);
    p(26,0,8,'B3 E3');
  }
  R(24,0,12,'_B3');R(26,0,8,'B2 E2');
  const peal=(p,b,body)=>p(b,0,tu,body);
  for(const b of [23,25]){
    const first=b===23;
    peal(F,b,first?'>E6:3 >C#6:1 >B5:16/3 Fx6 G#6 D#6 E6 C#6':
                    '>E6:3 >C#6:1 >B5:16/3 A#5 C#6 B5 G#6 F#6');
    peal(Pi,b,first?'>E6:3 >C#6:1 >B5:16/3 Fx5 G#5 D#5 E5 C#5':
                     '>E6:3 >C#6:1 >B5:16/3 A#5 C#6 B5 G#5 F#5');
    peal(O,b,first?'>E5+E6:3 >C#5+C#6:1 >B4+B5:16/3 Fx5 G#5 D#5 E5 C#5':
                   '>E5+E6:3 >C#5+C#6:1 >B4+B5:16/3 A#4+A#5 C#5+C#6 B4+B5 G#5 F#5');
    peal(A,b,first?'>G5:3 >E5:1 >D5:16/3 A#5 B5 F#5 G5 E5':
                   '>G5:3 >E5:1 >D5:16/3 C#5+C#6 E5+E6 D5+D6 B4+B5 A4+A5');
    T(b,0,3,'>C5 A4:1 >G4:4');T(b,0,first?2:4,first?'G4':'E4');
    G(b,0,3,'E6 C#6:1 B5:4');
    X(b,8,3,'A5 A5:1 A5:2',-3);
    roll(b,0,'B2',32,-16,-6);
    H(b,0,12,first?'>G4+E5+E4+C5 E4+C5+C4+G4:2 -:1 G4+E5+E4+C5:1':
                     '>C5+G5+G4+E5 G4+E5+E4+C5:2 -:1 C5+G5+G4+E5:1');
    E(b,0,12,first?'D#5 B4:2 -:1 D#5:1':'B4 F#4:2 -:1 B4:1');
  }
  for(const p of [F,Pi,O]){
    const n=p===F?0:-1;
    if(p===Pi)Pi(24,0,4,'B4');else p(24,0,tu,octave('B5 A5 F#5 D#5:4',n));
    p(26,0,tu,octave('E6 D6 B5 G#5:4',n));
  }
  F(24,8,tu,'F#5 G#5 A5 B5 C#6 D#6');
  O(24,8,tu,'F#4+F#5 G#4+G#5 A4+A5 B4+B5 C#5+C#6 D#5+D#6');
  F(26,8,tu,'E5 F#5 G#5 A5 A#5 B5');
  O(26,8,tu,'G#4+E5 A4+F#5 B4+G#5 C5+A5 C#5+A#5 D#5+B5');
  A(24,0,tu,'D5 C5 A4 F#4:4 A4 B4 C5 D5 E5 F#5');
  A(26,0,tu,'G4+G5 F4+F5 D4+D5 B3+B4:4 G4+B4 A4+C5 B4+D5 C5+Eb5 C#5+E5 D5+F#5');
  E(24,0,12,'E5');E(26,0,16,'D#5');
  H(24,0,12,'G4+B4+D5+G5');H(26,0,12,'Bb4+C5+E5+Bb5');
  T(24,4,3,'G3 G3:1 G3:2 -:2 G3 G3:1');
  T(25,0,12,'G4 E4:2 -:1 G4:1');
  T(26,0,4,'Bb4 G3:3 G3:1 C4:2 -:2 C4:3 C4:1');
  K(24,0,4,'B2 B2:3 B2:1 B2:2 -:2 B2:3 B2:1');
  K(26,0,4,'E3 B2:3 B2:1 E3:2 -:2 E3:3 E3:1');
  L(23,0,2,'B2+G#3+B3+E4');L(24,0,16,'~B2+F#3+A3+D#4');
  L(25,0,2,'B2+E3+G#3+E4');L(26,0,18,'~E3+G#3+D4+E4');
  Y(23,0,4,'B2+E3+G#3+B3+B4+E5+G#5+B5');
  Y(25,0,4,'B3+E4+G#4+B4+E5+G#5+B5+E6');


  // p. 9. The written 3/4 bar interrupts the cut time for just one bar.
  // The last staves are in octaves throughout the rising sequence.
  for(const p of [B,C,R]){
    p(27,0,tu,'>A2 B2 C#3 D3 E3 F#3 >G#2:8');
    p(28,0,tu,'>B2 C#3 D3 E#3 F#3 G#3 >A2:8');
    p(29,0,tu,'>Ab2 Bb2 C3 Db3 D3 Eb3 >G2:8');
    p(30,0,4,octave('>F#2 >F2 >E2',p===R?1:0));
  }
  R(29,8,8,'G3');
  D(27,0,4,'A2 - G#2:8');D(28,0,4,'B2 - A2:8');
  D(29,0,4,'Ab2 - G3:8');D(30,0,4,'F#3 F3 E3');
  const push=(p,b,lo,tail,w=0)=>{
    const [a,z]=lo.split(' ');
    p(b,0,4,'>'+a+' >'+z+':3 >'+a+':1 >'+tail+':8',w);
  };
  for(const [p,n] of [[I,0],[II,0],[V,-1]]){
    push(p,27,octave('C#5 A4',n),octave(p===II?'E4+C#5':'B4+E5',n));
    push(p,28,octave('D5 B4',n),octave(p===I?'D5+F#5':'A4+F#5',n));
    if(p!==I)push(p,29,octave('C5 Ab4',n),octave('G4+Eb5',n));
  }
  I(29,0,8,'>C5+F#5 >C5+G5');
  I(30,0,4,'>C5+Ab5 >C5+A5 >C#5+A#5');
  II(30,0,4,'>Eb5 >C5:3 >Eb5:1 >G5');
  V(30,0,4,'>Eb4 >C4:3 >Eb4:1 >G4');
  F(27,0,tu,'C#6:4 -:4 E5 F#5 G#5 A5 B5 C#6');
  F(28,0,tu,'E#5:8 F#5 G5 A5 B5 C6 D6');
  F(29,0,tu,'Eb6:8 C5 D5 Eb5 F5 G5 A5');
  F(30,0,tu,'B5 C6 D6 Eb6:4 E6 F6 F#6');Pi(30,8,tu,'E5 F5 F#5');
  O(27,0,tu,'E5+C#6:4 -:4 E4+E5 F#4+F#5 G#4+G#5 A4+A5 B4+B5 C#5+C#6');
  O(28,0,tu,'E#4+E#5:8 F#4+F#5 G4+G5 A4+A5 B4+B5 C5+C6 D5+D6');
  O(29,0,tu,'Eb5+Eb6:8 C4+C5 D4+D5 Eb4+Eb5 F4+F5 G4+G5 A4+A5');
  O(30,0,tu,'B4+B5 C5+C6 D5+D6 Eb5+Eb6:4 A#4+C#5:4');
  E(27,0,4,'E5 >E4:3 >G#4:1 >B4:8');
  push(E,28,'A4 F#4','C#5');push(E,29,'G4 Eb4','Bb4');
  E(30,0,4,'>Bb4 >G4:3 >Bb4:1 >D5');
  A(27,0,4,'E5+G5 >C5:3 >E5:1 >D5+G5:8');
  push(A,28,'F5 D5','F5+A5');push(A,29,'Eb5 Cb5','Eb5+Gb5');
  A(30,0,4,'>Gb5 >Eb5:3 >Gb5:1 >Bb4+Bb5');
  H(27,0,8,'F4+C4+A4 G4+C5+C4+A4');
  H(28,0,8,'C#5+E4+Bb4 D5+F4+D4+Bb4');
  H(29,0,8,'D5+Ab4+B4+D4 Eb5+Ab4+Eb4+B4');
  H(30,0,4,'>Ab4+E5+E4+B4 >Ab4+F5+F4+B4 >A4+F#5+F#4+Eb5');
  T(27,0,4,'C4 - C4 A3:3 C4:1');T(28,0,4,'E4 - F4 D4:3 F4:1');
  T(29,0,4,'D4+Ab4');T(29,8,8,'Eb4');
  T(30,0,4,'>E4 >F4 >F#4');
  L(29,8,4,'>C3+C4 >G2+G3:3 >C3+C4:1');
  L(30,0,4,'>Eb3+Eb4');K(27,0,4,'E3');
  const arch='B4+D5 C5+E5 D5+F#5 E5+G5 F#5+A5 G5+B5';
  const lift='B5+D6 C6+E6 D6+F#6 E6+G6 E#6+G#6 F#6+A6';
  split(31,[
    [O,0,tu,arch+' >B5+D6:12'],[E,0,tu,'A4 B4 C#5 D5 E5 F#5 >A5:12'],
    [F,0,4,'G6'],[Pi,0,4,'G5'],[F,8,tu,lift],[Pi,8,tu,'D5 E5 F#5 G5 G#5 A5'],
    [A,0,tu,'D4+F4 Eb4+G4 F4+A4 G4+Bb4 A4+C5 Bb4+D5 D5+F5 Eb5+G5 F5+A5 G5+Bb5 G#5+B5 A5+C6'],
    [R,0,tu,octave(arch,-2)+' '+octave(lift,-2)],
    [D,0,8,'>D3 >D3:12'],[H,0,8,'>G4+Bb4+Eb5+G5 >Bb4+Eb5+G5:12'],
    [T,0,8,'>Eb4+G4 >G4+Bb4:12'],[L,0,8,'>D2+B2+D3+G3 >D2+D3+G3+B3:12'],
    [I,0,8,'>D5+B5 >D6:12'],[II,0,8,'>B4+G5 >B4+G5:12'],
    [V,0,8,'>D4+B4 >D4+D5:12'],[C,0,8,'>D2 >D2:12'],[B,0,8,'>D2 >D2:12'],
    [X,0,4,'>C#3']
  ]);


  // p. 10. Horn and wind accents take the rhythm of the rising thirds.
  // At the end of this system each string section ascends in a different
  // octave, the celli moving back to tenor clef for the final four notes.
  const dart='G5 A5 D5 >B5:4 G4 A4 D4';
  const climb='A#4 B4 G4 D5 E5 B4 F#5 G5 D5 A#5 B5 G5';
  const climb2='D5 G4 F#4 G4 B4 D5 G5 B4 A#4 B4 D5 G5';
  const crest='>B5 D5 C#5 D5 G5 B5 D6:1 G5:1 F#5:1 G5:1 ';
  const leap='B5:1 D6:1 >G6:1 >B6:1';
  for(const [p,n] of [[I,0],[II,0],[V,-1]]){
    p(32,4,tu,octave(dart,n));p(33,0,tu,octave(climb,n));
    p(34,0,tu,octave(climb2,n));
    p(35,0,tu,octave(crest,n)+octave(leap,p===I?0:-1));
    p(36,0,2,p===I?'>D7':'>D6');
  }
  for(const p of [B,C]){
    p(32,4,3,'D3 D3:1');
    p(32,8,28,p===B?'~G2':'~G2+D3');
  }
  C(35,tu,tu,'D3 C#3 D3 G3 B3 D4:2 -:2 B3:1 D4:1 >G4:1 >B4:1');
  C(36,0,2,'>D5');B(35,0,18,'~B2');
  split(32,[
    [F,0,4,'G6+B6 - G5+B5 >G5+B5:3 >G5+B5:1'],[Pi,0,4,'B5'],
    [O,4,3,'D5+G5 F#5+A5:1 G5+B5:4 >B4+G5 >B4+G5:1'],
    [E,4,3,'D5 E5:1 F#5:4 >D5 >F#5:1'],
    [A,0,4,'Bb5+D6 D5+F5:3 Eb5+F5:1 D5+F5 >Bb4:3 >D5:1'],
    [R,0,4,'G4+B4 - G3+B3 >G3:3 >B3:1'],
    [D,4,3,'D3 D3:1 G2:4'],
    [H,4,3,'Eb4+Eb5 F4+D5:1 G4+Eb5:4 >Eb4 >G4:1'],
    [T,4,3,'G3+Eb4 Bb3+F4:1 Eb4+G4:4'],
    [L,4,3,'D2+D3+B3+D4 D2+D3+B3+C4:1 G2+D3+B3+D4:4']
  ]);
  F(33,0,4,'G5+B5 >D5:3 >G5:1 >A#5 >G5:3 >B5:1');
  F(34,0,4,'>E6 >D6:3 >G6:1 >A#6 >G6:3 >B5:1');
  Pi(34,4,4,'>D5:3 >G5:1 >A#5 >G5:3 >B5:1');
  O(33,0,4,'B4+G5 >D5:3 >G5:1 >A#5 >G4+G5:3 >B4+B5:1');
  O(34,0,4,'E5+E6 >D5+D6:3 >G5:1 >A#5 >G5:3 >B4+B5:1');
  E(33,0,4,'>B5 >A5:3 >A5:1 >A5 >D5:3 >F#5:1');
  E(34,0,4,'>B5 >A5:3 >A5:1 >A5 >A5:3 >A5:1');
  A(33,0,4,'>G5 >F5:3 >Bb4+Bb5:1 >C#5+C#6 >Bb4+Bb5:3 >D5:1');
  A(34,0,4,'>G5 >F5:3 >Bb4+Bb5:1 >C#5+C#6 >Bb4+Bb5:3 >D4+D5:1');
  R(33,0,4,'>E4 >D4:3 >G3:1 >G3 >G3:3 >G3:1');
  R(34,0,4,'>G3 >G3:3 >G3:1 >G3 >G3+B3:3 >G3+B3:1');
  H(33,0,4,'>C5 >Eb5+G5+Bb4:3 >Eb5+G5+Bb4:1 >Eb5+Bb4+F#5 >G4+Eb5+G5+Bb4:3 >G4+Eb5+G5+Bb4:1');
  H(34,0,4,'>G4+Eb5+G5+Bb4 >G4+Eb5+G5+Bb4:3 >G4+Eb5+G5+Bb4:1 >G4+Eb5+G5+Bb4 >Eb4+Bb4+Eb5:3 >G4+Bb4+Eb5:1');
  T(34,12,3,'>Eb4 >G4:1');
  for(const p of [F,Pi])p(35,0,4,'>E6 ~D6:14');
  split(35,[
    [O,0,4,'>E5+E6 ~D5:14'],[O,4,4,'D6 B5:10'],[E,0,4,'>F#5 ~D5:14'],
    [A,0,4,'>G4+G5 ~D5+Bb5:14'],[R,0,4,'>G3+B3 ~D3+G3:14'],[D,0,18,'~B2'],
    [H,0,4,'>C5+G4+Eb5 ~Eb4+Bb4+Eb5+G5:14'],[T,0,4,'>C5 ~Bb3+Eb4+Bb4:14'],
    [L,0,18,'~B1+B2'],[L,4,14,'~D3+G3']
  ]);
  roll(35,0,'B2',32,-28,18);K(36,0,2,'>B2');


  // p. 11. The short silence after the high D is part of the gesture.
  // Each chromatic pair changes spelling. Keep the written ties on the
  // dotted beats, including the tie across the intervening bar line.
  const spark='G3 A3 G3 Bb3 D4 F4 Bb4 ';
  I(37,1,1,spark+'D5:8');II(37,1,1,spark+'Bb4:8');V(37,1,1,spark+'F4:8');C(37,1,1,octave(spark,-1)+'D4:8');
  B(37,8,8,'D4');
  split(37,[[F,8,8,'D6'],[O,8,8,'Bb4+F5'],[E,8,8,'A4'],[A,8,8,'Ab4+F5'],
    [R,8,8,'D3+D4'],[D,8,8,'D4'],[H,8,8,'Bb4+Gb4+Db4'],[T,8,8,'Gb4+Bb4+Db4'],[L,8,8,'D3+D4']]);
  const slant=(p,three,one,cross,nudge,peak,kick,land)=>{
    p(38,0,tu,three+' ~'+one+':7 >'+cross+':1 ~'+nudge+':7');
    p(39,3,1,'>'+peak);
    p(39,4,4,'>'+kick+' -');
    p(39,12,3,'>'+land.split(' ')[0]+' >'+(land.split(' ')[1]||land)+':1');
  };
  slant(I,'Eb5 E5 F5','F#5','Fx5','G#5','A5','A#5','C#6 B5');
  slant(II,'Bb4 Bb4 D5','C#5+E5','C#5+E5','C#5+E5','C#5+E5','C#5+E5','C#5 B4');
  slant(V,'G4 G4 G#4','F#4','Fx4','G#4','A4','A#4','A3+D#4');
  for(const p of [C,B,D,L]){
    slant(p,'C#4 C4 B3','A#3','A3','G#3','G3','F#3',p===L?'B2+A3+D#4':'B2');
  }
  L(38,0,tu,'C#3 C3 B2 ~A#2:7 >A2:1 ~G#2:7');L(39,3,1,'>G2 >F#2:4');
  slant(F,'Eb6 E6 F6','F#6','Fx6','G#6','A6','A#6','D#6+A6');
  slant(O,'Bb4+G5 Bb4+G5 D5+G#5','E5+C#6','E5+C#6','E5+C#6','E5+C#6','E5+C#6','F#5+C#6 F#5+B5');
  slant(E,'Bb4 B4 C5','C#5','Cx5','D#5','E5','E#5','C#5');
  slant(A,'Bb4+Gb5 Bb4+G5 B4+Ab5','E5+A5','E5+A#5','E5+B5','E5+C6','E5+C#6','F#5+C6');
  slant(R,'C#3+C#4 C3+C4 B2+B3','A#2+A#3','A2+A3','G#2+G#3','G2+G3','F#2+F#3','B2+F#3');
  slant(H,'B4 C5 C#5','C5+D5','C5+D#5','C5+E5','C5+F5','C5+F#5','B4+D5');
  slant(H,'Eb4+Gb4 Eb4+Gb4 E4+Bb4','D4+A4','D#4+A4','E4+A4','F4+A4','F#4+A4','G4');
  slant(T,'Gb4+B4 Gb4+C5 Bb4+C#5','A4+D5','C5+D#5','C5+E5','C5+F5','C5+F#5','F4+A4 F4+G4');
  slant(T,'Eb4 Eb4 E4','D4','A4','A4','A4','A4','D4');
  for(const p of [Pi,G])p(39,12,3,'>C#6 >B5:1');
  K(39,12,3,'>B2 >B2:1');
  Y(39,12,4,'B2+D#3+F#3+B3+A4+B4+D#5+F#5');
  split(40,[[F,0,4,'>E6+G#6'],[Pi,0,4,'>E6'],[O,0,4,'>E5+B5'],[E,0,4,'>D#5'],
    [A,0,4,'>G5+B5'],[R,0,4,'>E2+G#3'],[D,0,4,'>E2'],[H,0,4,'>C4+G4+G5'],[T,0,4,'>C4+E4+C5'],
    [L,0,4,'>E2+B2+G#3+E4'],[K,0,4,'>E3'],[G,0,4,'>E6'],
    [Y,0,4,'>E3+G#3+B3+G#4+B4+E5+G#5'],
    [I,0,4,'>E6'],[II,0,4,'>E5'],[V,0,4,'>G#3+E4'],[C,0,4,'>E2'],[B,0,4,'>E2']]);

  // Rehearsal B. Two slashes follow the four explicit semiquavers.
  const trem=(p,b,x,k,n,w)=>{
    for(let j=0;j<n;j++)p(b,x+j,1,k,w+[2,-7,-3,-8,0,-9,-4,-8][j%8]);
  };
  for(const [p,k] of [[II,'E4'],[V,'E3']]){
    trem(p,40,4,k,12,-12);trem(p,41,0,k,16,-10);
    trem(p,42,0,k,16,-15);trem(p,43,0,k,12,-13);
  }
  for(const p of [C,B,R]){
    p(40,8,tu,'E2 F#2 Fx2 G#2 A2 B2');
    p(42,8,tu,'E2 F#2 G#2 A2 B2 B#2');
  }
  for(const p of [C,B,R,D]){
    p(41,0,4,'>B#2 ~C#3:16');
  }
  H(40,4,3,'C4+C5 C4+C5:1 C4+C5:4 C4+C5 C4+C5:1');
  H(41,0,16,'!C4+C5');
  H(42,0,4,'C4+C5 C4+C5:3 C4+C5:1 C4+C5 C4+C5:3 C4+C5:1');
  H(41,3,1,'C4+C5 ~F4+F5:14',6);
  A(41,3,1,'G3 C4:3 C4 G4:3 C5 ~G5:6');
  E(41,3,1,'B4 ~E5:14');O(41,7,1,'A4 ~E5:6');
  for(const p of [I,F])p(41,11,1,'A5 ~E6:6');
  roll(41,0,'E3',32,-20,2);K(42,0,4,'E3');


  // p. 12. pp subito, a quiet exchange in thirds, then the second
  // eruption. The cutoff is the resolution on the first tranquillo
  // downbeat; no invented cadence or continuation of the quieter theme.
  for(const p of [B,C,R,D]){
    p(43,0,4,'C#3 ~D3:8');
    if(p!==C)p(43,12,p===R?4:2,p===R?'C3+G3':'C3');
  }
  H(43,0,12,'!C4+C5 C5:4');H(43,3,1,'C4+C5 G4:8 Ab4:4');
  H(43,4,4,'G5 G5:2');
  A(43,3,1,'G3 D4:3 D4 G4:4');E(43,3,1,'B4 ~F#5:8 G5:4');
  O(43,7,1,'B4 E5:4');F(43,11,1,'B4+B5 E5+E6:2');
  roll(43,0,'E3',24,-21,1);K(43,12,2,'C3');
  C(43,12,tu,'C4 C4 C4');
  I(43,15,1,'G5');II(43,15,1,'G4+C5');V(43,15,1,'E4');
  I(44,0,3,'F#5 G5:1 A5:4 A5 G5:1 B5:2');
  II(44,0,3,'F#4+C5 G4+C5:1 A4+C5:8 G4+C5:2');
  V(44,0,3,'D#4 E4:1 F4:8 E4:2');
  half(C,44,'C4','C4',-8);C(45,0,2,'C4');
  X(44,4,2,'A5 - A5');
  for(const p of [Pi,F]){
    p(44,12,2,'.G5');p(45,0,2,'.B5');
  }
  R(44,12,8,'~G3+E4');R(45,4,4,'F3+D4 E3+E4:2');
  H(44,12,8,'~Ab4');H(45,4,4,'G4 Ab4:2');
  O(45,3,1,'G5 D5:3 E5 C5:2');E(45,4,4,'E4 D4:2');
  A(45,4,4,'Ab4+C5 Bb4:2');
  const flurry='>E4 F#4 G#4:2/3 A4:2/3 B4:2/3 C#5:1/2 D#5:1/2 E5:1/2 F#5:1/2';
  for(const [p,n] of [[I,0],[II,0],[V,0],[C,-1]]){
    p(45,10,1,octave(flurry,n));
    p(46,0,2,octave('>G#5',n));
  }
  const q3=8/3;
  const turn=(p,first,line)=>{
    p(46,8,8+q3,'~'+first);
    p(47,q3,q3,line);
  };
  turn(I,'G#5','A5 G#5 F#5 C#5 D#5');
  turn(II,'E5','F#5 E5 D#5 A4:16/3');
  V(46,8,20,'~B3');V(46,8,8,'E4');V(47,12,4,'B3');
  turn(C,'G#4','A4 G#4 F#4 C#4 D#4');
  B(46,0,4,'>B2 - ~B2:20');B(47,12,4,'B2');
  for(const [p,k,next] of [
    [F,'E6+G#6','F#6+A6 E6+G#6 D#6+F#6 A5+C#6 D#6'],
    [E,'D#5','E5 D#5 C#5 G#4 A#4'],
    [A,'G5+B5','A5+C6 G5+B5 F#5+A5 C5+E5 F#5'],
    [H,'C5+E5','D5+F5 C5+E5 G4+D5 F4+A4 B4'],
    [T,'C5+E5','D5+F5 C5+E5 G4+D5:4']
  ]){
    p(46,0,4,'>'+k);turn(p,k,next);
    if([F,A,H].includes(p)){
      const sustain=score.at(-3);
      sustain.len=q3*2;
    }
  }
  split(46,[
    [O,0,4,'>B4+B5 - ~B4+B5:20'],[H,0,4,'>G4+G5 - ~G4+G5:20'],
    [R,0,4,'>B2+B3 - ~B2+B3:24'],[D,0,4,'>B2 - ~B2:24'],
    [L,0,4,'>B2+G#3+E4 - ~B2+G#3+E4:12'],[K,0,4,'>B2']
  ]);
  roll(46,8,'B2',16,-20,-7);K(47,0,4,'B2');
  O(47,12,4,'A4+F#5');H(47,12,4,'D5+F5');
  for(const [p,k] of [[I,'G#4'],[II,'E4'],[V,'C#4'],[C,'G#3'],[B,'C#3'],
    [F,'E5+G#5'],[O,'C#5+E5'],[E,'D#4'],[A,'G4+B4'],[R,'C#3+C#4'],[D,'C#3'],
    [H,'E4+A4+C5+E5']])p(48,0,p===I||p===V||p===C?tu:4,k);
  return score;
}


// The MIDI performance is independent of the engraving above. Four family
// buses stay editable and the sixteen distinct channels also work in SMF 0.
// CC7 and CC10 carry the balance and orchestral seating into both file types.
// The last fields are CC91, gain release (ms), brightness and start lag (ticks).
const desks=[
  // id, patch, channel, family, name, colour, CC7, CC10, CC91, release, filter, lag
  ['I','0:48',0,'strings','第一小提琴','#ffbd76',89,42,37,160,0,0],
  ['II','0:40',1,'strings','第二小提琴','#ff9c6d',55,56,38,150,-2,5],
  ['V','0:41',2,'strings','中提琴','#df8871',68,78,35,144,-1,3],
  ['C','0:42',3,'strings','大提琴','#d57289',69,86,32,166,0,12],
  ['B','0:43',4,'strings','低音提琴','#bf78a2',73,73,26,203,0,18],
  ['F','0:73',5,'winds','长笛与短笛','#75d6ef',52,50,43,156,-2,18],
  ['O','0:68',6,'winds','双簧管与英国管','#6cc8be',55,78,39,146,-1,17],
  ['A','0:71',7,'winds','单簧管','#6bace4',53,56,37,155,0,19],
  ['R','0:70',8,'winds','大管与低音大管','#9d99e4',62,75,36,140,0,15],
  ['H','0:60',10,'brass','圆号 I–IV','#f6cb65',76,44,42,148,-1,12],
  ['T','0:56',11,'brass','小号 I–III','#f3ab68',59,73,41,134,-2,17],
  ['L','0:57',12,'brass','长号与大号','#f58670',73,87,36,161,0,12],
  ['Y','0:46',13,'colour','竖琴','#bca1fa',57,34,44,574,0,10],
  ['K','0:47',14,'colour','定音鼓','#ba92cf',69,59,30,380,0,14],
  ['G','0:9',15,'colour','钟琴','#91dad8',56,83,39,802,-2,15],
  ['X','128:0',9,'colour','钹与三角铁','#a0c3da',66,78,47,980,-1,9]
];
const deskId=id=>({Pi:'F',E:'O',D:'R'})[id]||id;
const title='唐璜 · 开场与第一主题';
const end=at(48,4);
const form=[
  [1,'冲刺'],
  [5,'木管与弦乐'],
  [9,'第一主题 · 小提琴八度'],
  [17,'铜管接句'],
  [21,'弦乐上行'],
  [23,'A · 铜管与木管的对答'],
  [27,'半音模进'],
  [31,'全奏'],
  [37,'冲刺再现'],
  [40,'B · 低弦与铜管接力'],
  [43,'骤弱与回声',12],
  [45,'全奏收束',10]
];
// Half note = 84 in the score. Local shifts mark the end of a bow, the
// inhalation on the rests, and the last release into the slower section.
const pulseMap=[
  [1,168],[1,171,8],[2,169,4],[2,163,10],[3,166],[3,161,8],[4,164],
  [4,168,4],[4,173,8],[5,171],[6,175],[7,170],[7,161,8],[8,164],[8,159,12],
  [9,165],[9,168,8],[10,170],[11,167,8],[12,164],[12,162,10],[13,169],
  [13,165,4],[14,170],[15,165],[15,169,4],[16,164],[16,160,10],[17,167],
  [17,170,8],[18,172],[19,169],[20,166,8],[20,162,12],[21,166],[21,170,8],
  [22,172],[22,165,12],[23,168],[24,172],[24,169,12],[25,170],[26,173],
  [27,172],[28,174],[29,173],[30,168],[30,160,8],[31,165],[31,169,8],
  [32,170],[33,171],[34,174],[35,176],[35,171,12],[36,166],[36,160,8],
  [37,168],[37,164,8],[38,167],[39,165],[39,161,8],[40,166],[40,170,8],
  [41,166],[41,168,8],[42,172],[43,167],[43,164,8],[43,158,12],
  [44,161],[44,156,12],[45,159],[45,162,8],[45,169,12],[46,162],
  [46,158,8],[47,155],[47,151,8],[47,142,12],[48,128]
];
// [bar, expression, sixteenth]. The two sudden changes are deliberately
// steep. The second note of each swell has room to grow after the accent.
const envelope=[
  [1,109],[1,118,6],[1,124,8],[1,111,14],[2,118],[2,123,4],[2,107,9],
  [2,114,12],[3,117],[3,125,8],[3,119,12],[4,107,3],[4,112,4],
  [4,117,8],[4,126,15],[5,123],[5,112,5],[5,116,10],[6,122],
  [6,116,6],[6,111,12],[7,118],[7,99,10],[7,117,12],[8,120,4],[8,106,10],
  [8,115,14],[9,119],[9,111,9],[9,105,13],[9,117,15],[10,115],
  [10,119,7],[10,111,13],[11,116],[11,122,11],[12,124],[12,115,10],
  [12,121,15],[13,125],[13,112,4],[13,118,10],[13,108,13],[14,118],
  [14,114,8],[14,121,15],[15,123],[15,111,4],[15,118,10],[15,109,14],
  [16,115],[16,108,9],[16,116,15],[17,118],[17,109,10],[17,116,15],
  [18,121],[18,109,8],[18,116,15],[19,122],[19,114,8],[19,121,15],
  [20,123],[20,110,5],[20,119,12],[21,110],[21,114,7],[21,119,12],
  [22,122],[22,115,8],[22,124,15],[23,125],[23,113,4],[23,109,8],
  [23,118,14],[24,121],[24,113,7],[24,120,15],[25,125],[25,112,5],
  [25,118,13],[26,121],[26,109,4],[26,113,12],[27,107],[27,111,9],
  [28,109],[28,114,11],[29,113],[29,118,12],[30,118],[30,126,11],
  [31,127],[31,120,6],[31,124,8],[31,118,14],[32,121],[32,112,4],
  [32,117,12],[33,120],[33,112,5],[33,119,12],[34,120],[34,114,6],
  [34,121,15],[35,105],[35,111,6],[35,127,15],[36,126],[36,109,3],
  [37,111],[37,123,8],[37,111,15],[38,113],[38,121,9],[39,123],
  [39,118,6],[39,115,11],[39,124,12],[40,126],[40,107,6],[40,115,10],
  [41,123],[41,117,6],[41,123,13],[42,120],[42,110,5],[42,119,12],
  [43,124],[43,117,7],[43,120,11.8],[43,78,12],[43,87,15],[44,91],
  [44,99,6],[44,86,11],[44,82,15],[45,85],[45,91,4],[45,79,9.7],
  [45,104,10],[45,123,15.7],[46,125],[46,102,6],[46,116,8],[46,120,14],
  [47,122],[47,117,4],[47,105,8],[47,96,12],[48,88],[48,76,3.9]
];
function points(entries){
  const data=entries.map(([bar,v,x])=>[at(bar,x),v]);
  return beat=>{
    let i=0;
    while(i<data.length-1 && data[i+1][0]<=beat)i++;
    if(!data[i+1])return data[i][1];
    const [a,v]=data[i],[b,z]=data[i+1];
    return v+clamp((beat-a)/(b-a),0,1)*(z-v);
  };
}
const shape=points(envelope);
const arco=['V','C','B'];
const violin=id=>id==='I'||id==='II';
const brass=id=>['H','T','L'].includes(id);
const pizz=(id,beat)=>arco.includes(id)&&(
  beat>=at(9)&&beat<at(16,12) || beat>=at(21,8)&&beat<at(23) ||
  id==='B'&&beat>=at(43,12)&&beat<at(46)
);
function expression(id,beat){
  let x=shape(beat);
  if(beat>=at(9) && beat<at(17)){
    if(violin(id))x+=id==='I'?3:1;
    else if(['F','O','A','R','H'].includes(id))x-=9;
    else if(['T','L'].includes(id))x-=6;
  }else if(beat>=at(17) && beat<at(21)){
    x+=brass(id)?3:violin(id)||id==='V'||id==='C'?-8:0;
  }else if(beat>=at(21) && beat<at(23)){
    if(['F','O','A','R'].includes(id))x-=5;
    if(violin(id))x+=2;
  }
  if(beat>=at(23)&&beat<at(27)&&id==='H')x+=3;
  if(beat>=at(40,4)&&beat<at(43,12)){
    if(['V','II'].includes(id))x-=8;
    if(['C','B','R'].includes(id))x-=id==='C'?11:14;
  }
  if(beat>=at(43,12)&&beat<at(45,10)&&['I','O'].includes(id))x+=6;
  return clamp(Math.round(x),1,127);
}


// Velocity describes how a note is started. CC11 shapes the note *after*
// that attack. The repeated wind and string figures use gentler attacks
// than the melody, even at the same dynamic mark in the printed score.
// The two divided desks trade bow pressure under the brass, then
// violins II and violas hand it back over the low rising figures at B.
// Keep all measured attacks but soften the subdivision accents.
const bowExchange=points([
  [17,2],[17,-3,11],[18,3,6],[19,-2,4],[19,3,13],[20,-2,8],[20,0,15],
  [40,3,4],[41,-3],[41,2,10],[42,-2,5],[42,3,14],[43,-2,11]
]);
const measuredBow=({bar:b,id,strokes,beat,len})=>
  (b>=17&&b<=20&&strokes&&['I','II','V','C'].includes(id))||
  (beat>=at(40,4)&&beat<at(43,12)&&len===1&&(id==='II'||id==='V'));
function attack(n){
  const {bar:b,id,key:k,x,len,mark:m,beat}=n,wind=['F','Pi','O','E','A','R','D'].includes(id);
  const stress=x<1e-6?4:Math.abs(x-8)<1e-6?3:Math.abs(x/4-Math.round(x/4))<1e-6?1:0;
  // Use a smaller range than the marked accents on a detached line.
  if(measuredBow(n)){
    const hand=id==='I'||id==='V'?1:-1;
    const weight=(b<40?(id==='I'?81:74):78)+hand*bowExchange(beat);
    return clamp(Math.round(weight+.36*(stress+n.weight)),24,126);
  }
  let v=99+stress+(m.includes('!')?12:m.includes('>')?7:m.includes('_')?4:0);
  if(b<=6){
    if(b===1 && x<8)v+=x===1?9:x<4?-4:2*(x-4);
    if(b===1 && x===8)v+=6;
    if(b===2 && x===4)v+=4;
    if(b===3)v+=x===8?7:1;
    if(b===4 && x>7 && len<=1)v+=x-10;
    if(b===5 || b===6)v+=(x>=8?-5:0)+(b===6 && wind?-7:0);
  }else if(b===7 || b===8){
    if(id==='T')v+=5;
    else if(b===7&&x===0)v+=2;
  }else if(b<17){
    if(violin(id)){
      v+=id==='I'?8:3;
      if(len>=8)v+=4;
      if(x===12 && b!==12 && b!==14)v-=10;
      if(b===12||b===13&&x===0||b===15&&x===0)v+=2;
    }else if(m.includes('.'))v-=n.strokes?25:20;
    else if(!pizz(id,beat) && b!==9)v-=6;
  }else if(b<=20){
    if(brass(id))v+=5;
    if(['I','II','V','C'].includes(id)&&m.includes('.'))v-=16;
    if(wind && x>=8)v-=5;
  }else if(b<=22){
    if(violin(id)||id==='V')v+=3+x*.24;
    else if(m.includes('.')||len<2)v-=14;
  }else if(b<=26){
    if(id==='H'||id==='E'||id==='T'&&x===0)v+=7;
    if((id==='I'||id==='II'||id==='V')&&b%2&&x>=8)v+=x-12;
    if(id==='L' && b%2===0)v-=13;
  }else if(b<=30){
    v+=(b-27)*2.5-5;
    if(len<2 && !m.includes('>'))v-=3;
  }else if(b<=36){
    if(b===31)v+=len>4?10:2;
    else if(b<=34 && len<2 && !m.includes('>'))v-=4;
    else if(b===35)v+=-10+x*1.25;
    else if(b===36)v+=8;
  }else if(b<=40){
    if(b===37)v+=x<8?x-4:5;
    if(b===39&&x>=12||b===40&&x===0)v+=7;
  }
  if(beat>=at(40,4)&&beat<at(43,12)){
    if(id==='II'||id==='V')v-=9;
    else if(id==='H'&&k<=60)v-=5;
    else v+=len<2?0:6;
  }
  if(beat>=at(43,12)&&beat<at(45,10)){
    v-=id==='I'||id==='O'?22:id==='C'&&len<2?24:30;
    if(id==='X')v+=5;
  }else if(b===45 && x>=10)v+=3*(x-12);
  if(b===46)v+=x===0?8:3;
  if(b===47)v-=x*1.1;
  if(b===48)v-=16;
  if(id==='I')v+=len<2?8:2;
  if(id==='II'&&!sectionStrings(beat)&&len>=5)v-=4;
  if(id==='T'&&len>=8)v-=4;
  if(id==='II'&&k>83)v-=3;
  if(id==='F'||id==='Pi')v-=Math.max(0,k-73)*.37+(id==='Pi'?6:0);
  if(id==='E')v-=3;
  if(id==='O'&&k>80)v-=5;
  if(id==='D')v+=3;
  if(id==='G')v-=8;
  if(id==='X')v+=k===49?9:-2;
  if(id==='Y')v+=k<45?-10:k<69?-13:-8;
  if(id==='K')v+=len<1?-8:1;
  if(id==='T'&&k>74)v-=3;
  if(pizz(id,beat))v-=id==='C'?12:id==='V'?10:6;
  return clamp(Math.round(v+n.weight),24,126);
}
function gate(n){
  const {bar:b,id,key:k,len:l,beat,mark:m,x}=n;
  if(id==='X')return k===49?9:k===81?3:1;
  if(id==='G')return l+1.2;
  if(id==='Y')return l<1?1.65:Math.min(5,l+1.4);
  if(id==='K')return l<1?.54:Math.min(3.8,l*.87);
  if(pizz(id,beat))return Math.min(l,id==='B'?2.35:1.82);
  if(b===48)return l*.93;
  if(n.bound)return l-.08;
  if(measuredBow(n))return l*.98;
  if(m.includes('.'))return l*(l<2?.89:.55);
  if(b>=40&&b<=43&&(id==='II'||id==='V')&&l===1)return .95;
  if(b===5 && x===0 && l===2||b===7 && x===0||b===8&&x===4||b===9&&l===2)return l*.68;
  if(b===22&&x===8&&violin(id)||b===36||b===40&&x===0||b===46&&x===0)return l*.69;
  if(b===23||b===25){
    if(x===0 && l===4&&violin(id))return 2.45;
    if(x===12 && l===2&&brass(id))return 1.58;
  }
  if(b>=27&&b<=34&&m.includes('>')&&l<=4)return l*(l<2?.84:.8);
  if(b===39&&x===4)return l*.79;
  if(b===45&&x>=10)return l*1.07;
  if(b>=46)return l-.09;
  if(brass(id)&&l<4)return l*.81;
  if(l>=8){
    if(violin(id)&&b>=9&&b<=16)return l-.09;
    return l-(m.includes('~')?.16:brass(id)?.43:.26);
  }
  if(violin(id)&&b>=9&&b<=16&&x===12&&l===2)return l*.77;
  if(l<=1.4)return l*(id==='I'?1.04:id==='V'?1:.95);
  return l*(m.includes('>')?.89:.94);
}
const sectionPasses=[[9,17,83],[21,23,81],[44,49,79]];
const sectionStrings=beat=>sectionPasses.some(([a,b])=>beat>=at(a)&&beat<at(b));
function perform(id,score,lag){
  const pile=new Map();
  for(let n of score)if(deskId(n.id)===id){
    if(n.bound){
      if(Math.abs(n.x-n.bound.start)>1e-7)continue;
      n={...n,len:n.bound.len};
    }
    const tick=ticks(n.beat);
    if(!pile.has(tick))pile.set(tick,new Map());
    const chord=pile.get(tick);
    const u=chord.get(n.key);
    // Unisons on one channel have a single physical note-on and note-off.
    if(u){
      u.len=Math.max(u.len,gate(n));
      u.velocity=Math.max(u.velocity,attack(n));
    }else chord.set(n.key,{midiNote:n.key,len:gate(n),velocity:attack(n)});
  }
  const result=[],prior=new Map();
  for(const [tick,chord] of [...pile].sort((a,b)=>a[0]-b[0])){
    const keys=[...chord.keys()].sort((a,b)=>a-b);
    for(const [j,key] of keys.entries()){
      const note=chord.get(key);
      // A harp chord is a quick upward sweep. Other desks stay together.
      const drift=id==='Y'&&keys.length>=4?j*10:0;
      const start=tick+lag+drift;
      let finish=start+Math.round(note.len*ppq/4);
      const old=prior.get(key);
      if(old && old.endTime>=(start-2)/ppq)old.endTime=(start-3)/ppq;
      const item={midiNote:key,startTime:start/ppq,endTime:Math.min(ticks(end),finish)/ppq,velocity:note.velocity};
      result.push(item);prior.set(key,item);
    }
  }
  return result;
}
function controls(t,id,volume,pan,room){
  const changes=t.events;
  const cc=(number,value,beat=0)=>changes.push({beat:grid(beat),type:'cc',number,value});
  cc(7,volume);cc(10,pan);cc(91,room);
  // First desk II adds attack to quick unisons. Use the section patch for
  // octave cantilenas. Keep the five-layer ensemble out of measured tremolos.
  if(id==='I'){
    cc(7,98,at(9)-1/ppq);cc(7,volume,at(17)-1/ppq);
  }
  if(id==='II'){
    for(const [a,b,level] of sectionPasses){
      changes.push({type:'program',value:48,beat:at(a)-1/ppq});
      cc(7,level,at(a)-1/ppq);
      if(b<49){
        changes.push({type:'program',value:40,beat:at(b)-1/ppq});
        cc(7,volume,at(b)-1/ppq);
      }
    }
  }
  if(arco.includes(id)){
    const program=Number(t.patch.split(':')[1]);
    const moves=[[9,0,45],[16,12,program],[21,8,45],[23,0,program]];
    if(id==='B')moves.push([43,12,45],[46,0,program]);
    for(const [b,x,value] of moves)changes.push({type:'program',value,beat:at(b,x)-1/ppq});
  }
  // A held note follows CC11 while it sounds. There is no stream of
  // controller changes for empty bars. Each new entrance resets the level.
  const sample=new Set([0]);
  for(const n of t.notes){
    const start=Math.round(n.startTime*24)/24;
    sample.add(ticks(Math.min(n.startTime,start)));
    if(['X','Y','G','K'].includes(id))continue;
    for(let b=Math.ceil(n.startTime*4)/4;b<n.endTime-.01;b+=.25)sample.add(ticks(b));
  }
  let current;
  for(const tick of [...sample].sort((a,b)=>a-b)){
    const value=expression(id,tick/ppq);
    if(current!==value){cc(11,value,tick/ppq);current=value;}
  }
  // Vibrato grows only after the beginning of a held line. CC1 is always
  // returned to zero before a new figure, particularly the string tremolos.
  const sing={
    I:[[3,8,11,10],[9,0,12,15],[10,0,12,17],[11,0,8,12],[12,0,12,17],
       [13,4,8,13],[14,0,8,15],[15,4,8,12],[31,8,12,9],[44,4,7,8],[46,8,10,9]],
    II:[[9,0,12,12],[10,0,12,14],[11,0,8,8],[12,0,12,13],[13,4,8,10],[14,0,8,11],[15,4,8,9]],
    H:[[17,0,12,9],[18,0,12,12],[19,0,12,9],[20,0,16,12],[23,0,12,10],[25,0,12,10],[35,4,14,8]],
    T:[[8,0,12,11],[17,0,12,10],[18,0,12,12],[19,0,12,11],[20,0,16,12]],
    O:[[31,8,12,8],[35,4,14,8]],F:[[3,8,11,7],[35,4,14,8]]
  };
  for(const [b,x,span,max] of sing[id]||[]){
    for(const [u,amount] of [[.25,0],[.42,.35],[.60,.7],[.76,1],[.89,.62],[.99,0]])
      cc(1,Math.round(max*amount),at(b,x+span*u));
  }
  if(current!==127)cc(11,127,end);
  changes.sort(Project.events.compare);
}


function build(){
  const p=Object.assign(Project.create(),{
    title,bpm:pulseMap[0][1],key:'E',ppq,font:'TimGM6mb.sf2',midiEnd:end,
    beatsPerMeasure:2,denominator:2,
    meters:[{beat:at(30),beatsPerMeasure:3,denominator:4},{beat:at(31),beatsPerMeasure:2,denominator:2}],
    tempos:pulseMap.slice(1).map(([bar,bpm,x])=>({beat:at(bar,x),bpm})),
    markers:[[30,'3/4 · cresc.'],[31,'2/2 · fff'],[44,'pp'],[48,'tranquillo']].map(([bar,text])=>({beat:at(bar),text,type:7})),
    folders:[
      {id:'strings',name:'弦乐'},{id:'winds',name:'木管'},
      {id:'brass',name:'铜管'},{id:'colour',name:'竖琴与打击乐'}
    ],
    tracks:[]
  });
  const score=notation();
  const start=i=>form[i]?at(form[i][0],form[i][2]):end;
  p.sections=form.map(([,name],i)=>({name,start:start(i),end:start(i+1)}));
  for(const [id,patch,channel,folder,name,color,volume,pan,room,release,brightness,lag] of desks){
    const t=Project.track(patch,p.tracks.length,{
      name,channel,folder,color,fontId:'builtin',fontName:p.font,
      tone:{release,brightness},detune:id==='II'?-2:id==='V'?2:0,
      clefs:id==='Y'?['G','F']:id==='X'?['percussion']:[['C','B','R','K','L'].includes(id)?'F':id==='V'?'C':'G']
    });
    t.notes=perform(id,score,lag);
    controls(t,id,volume,pan,room);
    t.clips=p.sections.filter(s=>t.notes.some(n=>n.startTime>=s.start&&n.startTime<s.end));
    p.tracks.push(t);
  }
  return Project.parse(require('./ensemble-mix.cjs')('don-juan',p));
}
const entry={
  id:'don-juan',file:'don-juan.json',title,credit:'理查·施特劳斯 · Op. 20',
  style:'交响诗 · 开场选段',
  tags:'Don Juan 唐璜 理查 施特劳斯 Richard Strauss 开场 第一主题 1888 1890 管弦乐 古典 浪漫主义 交响诗 小提琴 弦乐 圆号 铜管 长笛 竖琴 钟琴 定音鼓 小号 长号 单簧管 双簧管 大管 中提琴 低音提琴 三角铁',
  accent:'#f0a875',cue:0,spots:[
    {id:'don-juan-octaves',title:'第一主题 · 小提琴八度',beat:at(9),patch:'0:48',channel:0,lane:'expression'},
    {id:'don-juan-brass',title:'铜管接句',beat:at(17),patch:'0:60',channel:10,lane:'expression'},
    {id:'don-juan-a',title:'A · 钟琴与全奏',beat:at(23),patch:'0:9',channel:15,lane:'velocity'},
    {id:'don-juan-b',title:'B · 低弦接力',beat:at(40),patch:'0:42',channel:3,lane:'velocity'},
    {id:'don-juan-echo',title:'骤弱 · pp subito',beat:at(43,12),patch:'0:48',channel:0,lane:'expression'}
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
