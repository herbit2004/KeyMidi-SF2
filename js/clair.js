'use strict';
// Claude Debussy, Suite bergamasque III. Clair de lune.
// Transcribed from E. Fromont, Paris, 1905, plate E. 1404 F., pp. 14–19.
// Sibley Music Library scan, IMSLP #83536. No sequencer file or recording.
// Positions and lengths below count sixteenths from zero within a 9/8 bar.
// A colon overrides the default length, including ties across the barline.
// Separate lines leave overlapping voices independent of the performed gates.
function notation(){
  const attacks=[];
  function voice(part){
    return (bar,at,step,notes)=>{
      for(const item of notes.split(' ')){
        const [name,len]=item.split(':'),d=len?Number(len):step;
        if(!d||at>=18||at<0)throw Error('Clair de lune, bar '+bar+' at '+at);
        if(name!=='-'){
          const keys=name.split('+').map(k=>{
            const [,pitch,alt,octave]=/^([A-G])([b#]?)(\d)$/.exec(k);
            return 12*(1+Number(octave))+'C D EF G A B'.indexOf(pitch)+({b:-1,'':0,'#':1})[alt];
          });
          attacks.push({part,bar,at,d,keys});
        }
        at+=d;
      }
    };
  }
  // Cantabile, right inside voice, left chords, moving figures and bass.
  const R=voice('R'),r=voice('r'),L=voice('L'),l=voice('l'),B=voice('B');

  // p. 14 — Andante très expressif, con sordina. The first attack is after
  // an eighth rest. Duplets occupy two groups of three sixteenths.
  L(1,2,16,'F4+Ab4'); R(1,4,8,'F5+Ab5 Db5+F5');
  L(2,0,18,'Gb4+A4'); R(2,2,2,'C5+Eb5 Db5+F5 C5+Eb5:14');
  L(3,0,18,'F4+Ab4'); R(3,2,2,'Bb4+Db5 C5+Eb5 Db5:3 F5:6 Db5:5'); r(3,6,14,'Bb4');
  L(4,0,18,'Eb4+Gb4'); R(4,2,2,'Ab4+C5 Bb4+Db5 Ab4+C5:14');
  L(5,0,12,'Db4+Eb4 C4+Eb4:6'); r(5,0,18,'Gb4'); R(5,2,2,'Bb4 C5 Bb4 Eb5 Bb4 Ab4 Bb4 Ab4:4');
  L(6,0,12,'Bb3+Db4 A3+C4:6'); r(6,0,18,'Eb4'); R(6,2,2,'Gb4 Ab4 Gb4:6 F4:8');
  L(7,0,12,'Ab3 Gb3:6'); L(7,0,18,'Bb3'); r(7,0,18,'Db4'); R(7,2,2,'F4 Gb4 F4 Bb4 F4 Eb4 F4 Eb4:4');
  L(8,0,12,'F3+Ab3 Eb3+Gb3:3 Ab2:5'); r(8,0,12,'Bb3 Ab3:6'); R(8,2,2,'Db4 Eb4 Db4:6 C4:6');

  B(9,0,2,'Db2'); L(9,2,2,'F3+Ab3 F4+Ab4:14'); R(9,6,6,'F5+Ab5 Db5+F5:8');
  for(const bar of [10,12]){
    B(bar,0,12,'Gb2+Db3'); L(bar,2,16,'Db3+Gb3+Bb3+Db4'); r(bar,2,16,'Gb4+Bb4');
    R(bar,2,2,bar===10?'Eb5 F5 Eb5:14':'Eb5 F5 Eb5:6 Db5:8');
  }
  B(11,0,12,'F2+Db3'); L(11,2,6,'F3+Ab3:4 Db4+F4 Ab3+Db4');
  r(11,2,4,'Ab4'); R(11,2,2,'Db4+Db5 Eb4+Eb5 Ab4+Db5+Ab5:6 F5:8'); r(11,12,6,'F4+Db5');
  B(13,0,18,'Ab2'); L(13,2,4,'F3+Cb4 Cb4+Db4+F4:8'); r(13,2,4,'Ab4 F5:12');
  R(13,2,2,'Db4+Db5 Eb4+Eb5 Bb4+Bb5:3 Ab4+Ab5:6 F5:5'); r(13,15,3,'F4');
  B(14,0,12,'Bb2'); L(14,2,16,'F3+Bb3'); L(14,2,7,'Eb4 Db4:9');
  r(14,2,16,'F4+Bb4'); R(14,2,2,'Eb5 F5 Eb5:3 Db5:6 Bb4:3');

  // p. 15 — Tempo rubato. Keep the octave melody distinct from the
  // repeated middle chords and the bass notes caught by the pedal.
  B(15,0,12,'Eb1+Eb2');
  R(15,3,2,'F5+Bb5+F6:5 Eb5+Bb5+Eb6 Eb5+Bb5+Eb6 Eb5+Bb5+Eb6 Db5+Bb5+Db6 Db5+Bb5+Db6');
  L(15,3,2,'F4+Gb4+Bb4:5 Eb4+Gb4+Bb4 Eb4+Gb4+Bb4 Eb4+Gb4+Bb4 Db4+Gb4+Bb4 Db4+Gb4+Bb4');
  R(16,0,2,'Db5+Bb5+Db6 C5+Gb5+Bb5+C6 C5+Gb5+Bb5+C6 C5+Gb5+Bb5+C6:3 Db5+Bb5+Db6:3 Bb4+Gb5+Bb5:6');
  L(16,0,2,'Db4+Gb4+Bb4 C4+Gb4+Bb4 C4+Gb4+Bb4 C4+Gb4+Bb4:3 Db4+Gb4+Bb4:3 Bb3+Db4+Gb4:6');
  B(17,0,12,'Eb1+Eb2'); r(17,0,8,'Bb2'); // m.d.
  R(17,3,2,'F5+Bb5+F6:5 Gb5+Bb5+Gb6 F5+Bb5+F6 Eb5+Bb5+Eb6 F5+Bb5+F6 Eb5+Bb5+Eb6');
  L(17,3,2,'F4+Gb4+Bb4:5 Gb4+Bb4+Eb5 F4+Gb4+Bb4 Eb4+Gb4+Bb4 F4+Gb4+Bb4 Eb4+Gb4+Bb4');
  R(18,0,2,'Db5+Bb5+Db6 Eb5+Bb5+Eb6 Db5+Bb5+Db6 C5+Bb5+C6:3 Db5+Bb5+Db6:3 Bb4+Gb5+Bb5:9');
  R(18,8.44,.48,'Eb6'); // grace
  L(18,0,2,'Db4+Gb4+Bb4 Eb4+Gb4+Bb4 Db4+Gb4+Bb4 C4+Gb4+Bb4:3 Db4+Gb4+Bb4:3 Bb3+Eb4+Gb4:6');

  B(19,0,12,'Ab1+Ab2');
  R(19,3,3,'Gb4+Gb5 Ab4+Eb5+Ab5 C5+C6 Bb4+Gb5+Bb5 Gb4+Gb5');
  L(19,3,3,'Gb3 Ab3 C4 Bb3 Gb3'); L(19,6,6,'C4+Eb4 Eb4+Gb4');
  B(20,0,12,'A1+A2');
  R(20,2,2,'Gb4+C5+Eb5+Gb5 Gb4+C5+Eb5+Gb5 Gb4+C5+Eb5+Gb5 Gb4+C5+Eb5+Gb5 Ab4+C5+Eb5+Ab5 Gb4+C5+Eb5+Gb5:6');
  L(20,2,2,'Gb3+C4+Eb4 Gb3+C4+Eb4 Gb3+C4+Eb4 Gb3+C4+Eb4 Ab3+C4+Eb4 Gb3+C4+Eb4:6');
  B(21,0,12,'Bb1+Bb2');
  R(21,3,3,'Gb4+Gb5 Ab4+Ab5 Db5+Db6 Bb4+Bb5 Gb4+Gb5'); r(21,3,9,'Db5 Gb5:6');
  L(21,3,3,'Gb3 Ab3 Db4 Bb3 Gb3'); L(21,3,9,'Bb3+Db4 Db4+Gb4:6');
  B(22,0,12,'C2+C3');
  R(22,2,2,'Gb4+Bb4+Eb5+Gb5 Gb4+Bb4+Eb5+Gb5 Gb4+Bb4+Eb5+Gb5 Gb4+Bb4+Eb5+Gb5 Ab4+C5+F5+Ab5 Gb4+Bb4+Eb5+Gb5:6');
  L(22,2,2,'Gb3+Bb3+Eb4 Gb3+Bb3+Eb4 Gb3+Bb3+Eb4 Gb3+Bb3+Eb4 Ab3+C4+F4 Gb3+Bb3+Eb4:6');
  B(23,0,12,'Db2+Db3');
  R(23,3,3,'Gb4+Gb5 Ab4+Ab5 Eb5+Eb6 Db5+Db6 Bb4+Bb5'); r(23,3,9,'Bb4+Db5 Gb5+Bb5:6');
  L(23,3,3,'Gb3 Ab3 Eb4 Db4 Bb3'); L(23,3,9,'Bb3+Db4 Gb4+Bb4:6');
  B(24,0,12,'Eb2+Eb3');
  R(24,2,2,'Bb4+Gb5+Bb5 Bb4+Gb5+Bb5 Bb4+Gb5+Bb5 Bb4+Gb5+Bb5 C5+Ab5+C6 Bb4+Gb5+Bb5 Db5+Bb5+Db6 Eb5+Bb5+Eb6');
  L(24,2,2,'Bb3+Db4+Gb4 Bb3+Db4+Gb4 Bb3+Db4+Gb4 Bb3+Db4+Gb4 C4+Eb4+Ab4 Bb3+Db4+Gb4 Db4+Gb4+Bb4 Eb4+Gb4+Bb4');

  // The 8va ends before the last chord of bar 26.
  R(25,0,12,'Ab5+Db6+Ab6 Ab5+Db6+Ab6:6'); L(25,0,12,'F4+Ab4+Db5+F5 Fb4+Ab4+Bb4+Db5+Fb5:6');
  R(26,0,12,'Ab5+Db6+Ab6 Ab4+Eb5+Ab5:6'); L(26,0,12,'Eb4+Gb4+Ab4+Db5+Eb5 Ab3+Eb4+Gb4+C5:6');

  // Un poco mosso. The low notes at the foot of each beam have their
  // own stems. A note shared by both hands has only one physical attack.
  function figure(bar,notes,at=0){
    const items=notes.split(' ');
    for(let i=0;i<items.length;i+=6){
      if(items[i]!=='-')B(bar,at+i,6,items[i]);
      l(bar,at+i+1,1,items.slice(i+1,i+6).join(' '));
    }
  }
  R(27,0,12,'F4+Ab4 Cb5:4 Db5:2'); r(27,12,6,'Ab4');
  figure(27,'Db2 Ab2 Db3 F3 Ab3 Db4 F2 C3 F3 Ab3 C4 F4 Ab2 Fb3 Ab3 Cb4 Fb4 Ab4');
  R(28,0,12,'F4+Ab4 Ab4+Cb5:4 Ab4:2');
  figure(28,'Db2 Ab2 Db3 F3 Ab3 Db4 F2 C3 F3 Ab3 C4 F4 Ab2 Fb3 Ab3 Cb4 - Fb4');

  // p. 16 — Sixteenth-note figures cross the staves. Here "l" is the
  // continuous background line, including its upper notes taken by the RH.
  R(29,0,4,'F4+Db5 Ab4+Eb5:2 Db5+F5:6 F4+Db5 Db5+F5:2');
  l(29,0,1,'Db2 Ab2 Db3 F3 Ab3 Db4 F4 Ab4 F4 Db4 Ab3 F3 Ab3 F3 Db3 Ab2 Db3 Ab2');
  R(30,0,2,'Eb5+G5 Db5+F5 Bb4+Db5 Bb4+Db5:6');
  r(30,8,2,'F4 Db4 Db4:3 Bb3:3');
  l(30,0,1,'Eb2 Bb2 Eb3 G3 Bb3 Eb4 G4 Eb4 Bb3 G3 Eb3 Bb2 Eb2 Bb2 Eb3 G3 Eb3 Bb2');
  for(const bar of [31,32]){
    R(bar,0,12,'Bb4 C5:4 F5:2'); r(bar,16,1,'Ab4 F4');
    figure(bar,'Ab2 Eb3 Gb3 Bb3 C4 Gb4 Gb2 Db3 Gb3 Bb3 Db4 Gb4 F2 C3 F3 Ab3 C4 -');
  }
  R(33,0,3,'Gb5:9 F5 D5 Eb5');
  r(33,7,1,'Gb4 Bb4 - Gb4 Bb4 - Gb4 Bb4 - Gb4 Bb4');
  figure(33,'Eb2 Bb2 Eb3 Gb3 Bb3 Eb4'); L(33,6,3,'Gb4 F4 D4 Eb4');
  R(34,0,12,'Bb5 Ab5:6'); B(34,12,6,'Ab3');
  figure(34,'D4 Gb4 Bb4 Bb4 Gb5 Bb5 Eb4 Gb4 Bb4 Bb4 Gb5 Bb5 C4 E4 Ab4 C5 E5 Ab5');
  for(const bar of [35,36]){
    R(bar,0,12,'F5+Ab5'); B(bar,0,6,'Db3 F3');
    l(bar,1,1,'Ab3 Db4 F4 Ab4 Db5 Ab3 C4 F4 Ab4 C5 F5');
  }
  R(35,12,4,'Ab5+Cb6 Db6:2'); B(35,12,6,'Ab3'); l(35,12,1,'Cb4 Fb4 Ab4 Cb5 Fb5 Ab5');
  R(36,12,4,'G#5+Bb5 G#5:2'); B(36,12,6,'G#3'); l(36,12,1,'B3 D4 F#4 B4 - E5');

  // En animant, four sharps. The paired stems at 37–38 are a sustained
  // moving low voice and a shorter rising figure.
  R(37,0,4,'C#6 G#5:2 E6 C#6:2 G#6 E6:2');
  r(37,3,1,'C#5 - E5 -:3 E5 - G#5 -:3 G#5 - B5');
  B(37,0,6,'B3 C#4 E4'); l(37,0,1,'C#4 E4 G#4 B4:3 E4 G#4 B4 C#5:3 G#4 B4 C#5 E5:3');
  R(38,0,6,'G#6 F#6:12'); B(38,12,6,'E#4');
  figure(38,'G#4 A4 C#5 G#5 C#6 A5 F#4 A4 C#5 F#5 C#6 A5 F#4 A4 C#5 F#5 C#6 A5');

  // p. 17 — A descending bass beneath the ascent to C-sharp 7.
  R(39,0,12,'F#6 A6:4 C#7:2'); B(39,0,6,'E4 D#4 C#4');
  l(39,0,1,'F#4 A4 C#5 F#5 C#6 A5 F#4 A4 C#5 F#5 C#6 A5 E4 A4 C#5 E5 - C#6');
  R(40,0,12,'F#5 A5:4 C#6:2');
  figure(40,'B3 D#4 F#4 F#4 C#5 A4 A3 C#4 E4 F#4 C#5 A4 G#3 C#4 E4 A4 E5 A5');
  R(41,0,2,'C#6+E6 B5+D#6 A5+C#6 G#5+B5:3 F#5+A5:5 E5+G#5 D#5+F#5');
  B(41,0,18,'F#3'); l(41,1,1,'C#4 E4 F#4 A4 C#5 E5 F#5 E5 C#5 A4 F#4 E4 F#4 E4 C#4 A3 F#3');
  R(42,0,2,'C#5+E5 B4+D#5 A4+C#5 G#4+B4 F#4+A4 E4+G#4:4 D#4+F#4 C#4+E4');
  r(42,12,6,'A3'); l(42,0,1,'F#2 C#3 E3 F#3 A3 C#4 E4 C#4 A3 F#3 E3 C#3 F#2 C#3 F#2 C#3 F#2 C#3');

  // Calmato. The two-note rocking motion continues independently beneath
  // the passing lower line, then the hands exchange roles.
  for(const bar of [43,44]){
    R(bar,0,12,'Db4+Eb4 Eb4+Gb4:4 '+(bar===43?'Eb4+Gb4+Bb4:2':'Gb4+Bb4:4'));
    if(bar===44)r(bar,16,2,'Eb4');
    r(bar,0,4,'Gb3 Ab3:2 Bb3 Db4:2 C4:6');
    l(bar,0,1,'Ab2 Eb3 Ab2 Eb3 Ab2 Eb3 Ab2 Eb3 Ab2 Eb3 Ab2 Eb3 Ab2 Eb3 Ab2 Eb3 Ab2 Eb3');
  }
  for(const bar of [45,46]){
    R(bar,0,2,(bar===45?'Db4':'Db4+Gb4+Bb4')+' Ab4+C5+F5 Gb4+Bb4+Eb5 Gb4+Bb4:6 Gb4+Ab4:6');
    r(bar,6,2,'Db4 Bb3 Db4 Bb3 C4 Eb4');
    l(bar,0,1,'Ab2 Eb2 Ab2 Eb3 Ab2 Eb3 Ab3 Eb3 Ab3 Eb4 Ab3 Eb3');
    l(bar,12,1,bar===45?'Ab3 Eb3 Ab2 Eb3 Ab2 Eb2':'Ab3 Eb3 Ab3 Eb3 Ab3 Eb3');
  }
  for(const bar of [47,48]){
    R(bar,0,12,'Eb5 Gb5:4 Bb5:2'); r(bar,1,1,'Eb4 Gb4 Bb4 Gb4 Eb4 - Eb4 Gb4 Bb4 Gb4 Eb4');
    L(bar,0,12,'Db4 C4:6'); B(bar,0,4,'Gb3 Ab3:2 Bb3 Db4:2');
    l(bar,13,1,'Eb4 Gb4 Bb4 C5 Eb5');
  }

  // p. 18 — The high E-flat is held through the first pulse of bar 50.
  R(49,0,24,'Eb6'); B(49,0,12,'Gb4 Gb4:6');
  l(49,1,1,'Bb4 Db5 Eb5 Gb5 Bb5 Gb4 Bb4 Db5 Eb5 Gb5 C6 - Bb4 Db5 Eb5 Gb5 Bb5');
  R(50,6,6,'Db6 Eb6'); B(50,0,12,'Gb4 Gb4:6');
  l(50,1,1,'A4 Db5 Eb5 Gb5 A5 Gb4 A4 Db5 Eb5 Gb5 Cb6 - A4 Db5 Eb5 Gb5 A5');

  // A tempo I, ppp. The 8va of the recapitulation applies only to the
  // upper staff through bar 54, not to the left-hand echoes.
  R(51,6,6,'F6+Ab6 F6:8'); B(51,0,12,'F4 F4:6'); l(51,1,1,'Ab4 C5 F5 Ab5 C6');
  R(52,2,2,'C6+Eb6 Db6+F6 C6+Eb6:14'); B(52,0,12,'F4 F4:6'); l(52,1,1,'A4 C5 Eb5 F5 A5');
  R(53,2,2,'Bb5+Db6 C6+Eb6 Bb5+Db6:3 Db6+F6:6 Bb5+Db6:5');
  B(53,0,12,'F4 F4:6'); l(53,1,1,'Ab4 Bb4 Db5 F5 Ab5');
  R(54,2,2,'Ab5+C6 Bb5+Db6 Ab5+C6:12'); B(54,0,12,'Eb4 Eb4:6'); l(54,1,1,'Gb4 Ab4 C5 Eb5 Gb5');

  R(55,2,2,'Gb5+Bb5 Ab5+C6 Bb5 Db6 Bb5 Ab5 Bb5 Ab5:4'); r(55,6,6,'Gb5 F5:8');
  B(55,0,12,'Db4'); l(55,1,1,'Eb4 Gb4 Bb4 Db5 Eb5'); L(55,12,6,'C4+Eb4+F4+Ab4+C5');
  R(56,2,2,'Eb5+Gb5 F5+Ab5 Eb5+Gb5:6 F5:8'); r(56,12,6,'A4');
  B(56,0,12,'C3'); l(56,1,1,'Gb3 Bb3 C4 Eb4 Gb4'); L(56,6,6,'Bb4 F3+C4+Eb4');
  R(57,2,2,'Db5+F5 Eb5+Gb5 F5 Bb5 F5 Eb5 F5 Eb5:4'); r(57,6,6,'Db5 Db5');
  B(57,0,12,'Ab3'); l(57,1,1,'Bb3 Db4 F4 Ab4 Bb4'); L(57,12,6,'Gb3+Bb3+Db4+Eb4');
  R(58,2,2,'Bb4+Db5 C5+Eb5 Bb4+Db5:6 Ab4+C5:6');
  B(58,0,12,'F3'); l(58,1,1,'Ab3 Bb3 Db4 F4 Ab4'); L(58,12,3,'Eb3+Gb3+C4 Ab2');

  // p. 19 — Echo of the second phrase, now over a flattened seventh.
  R(59,6,6,'F5+Ab5 Db5+F5:8');
  B(59,0,12,'Db2+Ab2'); L(59,2,2,'F3+Ab3 F4+Ab4:14'); L(59,6,12,'Cb4');
  B(60,0,12,'Gb2+Db3'); L(60,2,16,'Db3+Gb3+Bb3+Db4'); r(60,2,16,'Gb4+Bb4');
  R(60,2,2,'Eb5 F5 Eb5:14');
  B(61,0,12,'Ab2'); L(61,2,4,'F3+Ab3 Db4+F4:6 Db4:6'); L(61,6,12,'Cb4');
  r(61,2,4,'Ab4'); R(61,2,2,'Db4+Db5 Eb4+Eb5 Ab4+F5+Ab5:6 F5:8'); r(61,12,6,'F4+Db5');
  B(62,0,12,'Bb2'); L(62,2,16,'F3+Bb3'); L(62,2,10,'Eb4 Db4:6');
  r(62,2,16,'F4+Bb4'); R(62,2,2,'Eb5 F5 Eb5:6 Db5:6');

  B(63,0,18,'F2'); r(63,2,4,'Ab3'); R(63,2,2,'Db4 Eb4 Db4+F4+Bb4:6 Ab3+Db4+F4:6');
  B(64,0,12,'Eb2'); L(64,6,6,'Eb3 Eb4'); r(64,2,4,'Bb3+Db4'); R(64,2,2,'Gb4 Ab4 Gb4+Bb4+Db5:6 Db4+Gb4+Bb4:6');
  B(65,0,12,'Ab2'); L(65,3,3,'Eb3 Ab5:6 Ab3:6'); r(65,2,4,'C4'); R(65,2,2,'Gb4+Bb4 C5 Ab4+C5+F5:6 C4+Gb4+Ab4:6');

  // Morendo jusqu'à la fin. In the unaccompanied figures, the right
  // hand takes the upper end of the sweep. The final eighths broaden.
  function sweep(bar,at,bass,left,right){
    B(bar,at,6,bass); l(bar,at+1,1,left); r(bar,at+1+left.split(' ').length,1,right);
  }
  sweep(66,0,'Db2','Ab2 Db3 F3','Ab3 Db4');
  sweep(66,6,'F2','C3 F3','Ab3 C4 F4');
  sweep(66,12,'Db2','Ab2 Db3 F3','Ab3 Db4');
  sweep(67,0,'F2','C3 F3','Ab3 C4 F4');
  B(67,6,12,'Ab2'); l(67,7,1,'Fb3 Ab3 Cb4 Fb4 Gb4 Ab4:6');
  R(67,6,6,'Ab4+Cb5 Db5'); r(67,12,6,'Fb4');
  sweep(68,0,'Db3','Ab3 Db4 F4','Ab4 Db5');
  sweep(68,6,'F3','C4 F4','Ab4 C5 F5');
  sweep(68,12,'Db3','Ab3 Db4 F4','Ab4 Db5');
  sweep(69,0,'F3','C4 F4','Ab4 C5 F5');
  for(const [bar,at] of [[69,6],[70,0]]){
    B(bar,at,12,'Ab3'); l(bar,at+1,1,'Cb4 Fb4 Ab4 Cb5 Fb5:7');
    r(bar,at,12,'Ab5'); R(bar,at,6,'Cb6 Db6');
  }
  B(70,12,6,'Ab2'); R(70,12,6,'Fb6');
  B(71,0,12,'Db2'); l(71,1,1,'Ab2 Db3 F3 Ab3 Db4'); L(71,6,2,'F4 Ab4 Db5 F5 Ab5 Db6');
  R(71,0,18,'F6+Ab6');
  L(72,0,12,'Db4+Ab4+Db5+F5'); R(72,0,12,'Ab5+Db6+F6+Ab6');
  return attacks;
}

// Each row gives one bar: three quarter-note tempi (one per dotted
// pulse), then three target touches for the upper line. They follow the
// phrases, not a repeating groove. The large change at 43 is the printed
// change from forte, diminuendo to pp, Calmato.
const phrasing=[
  [53,57,55, 73,76,71], [58,56,52, 75,72,68], [57,61,55, 74,78,72], [56,54,50, 72,70,68],
  [60,64,62, 74,79,74], [59,57,55, 72,70,71], [60,63,61, 74,77,72], [55,51,45, 72,70,68],
  [54,59,56, 73,78,73], [61,59,57, 76,74,71], [60,63,57, 76,83,77], [60,57,54, 77,75,71],
  [59,64,57, 78,85,78], [57,53,46, 77,74,69],
  [49,58,60, 75,76,72], [63,58,50, 73,75,70], [51,61,63, 76,79,75], [65,60,51, 77,76,72],
  [57,62,59, 73,79,75], [63,65,57, 74,79,76], [62,67,64, 77,84,79], [68,71,63, 78,83,81],
  [66,72,69, 81,89,85], [74,78,72, 84,88,92], [60,58,52, 91,86,81], [49,47,41, 76,74,69],
  [69,73,70, 73,74,76], [72,74,70, 74,74,73], [75,78,74, 78,83,79], [73,70,65, 77,73,70],
  [72,75,72, 74,75,78], [73,76,73, 73,76,80], [76,80,77, 80,82,79], [75,78,74, 83,82,80],
  [77,81,78, 81,82,84], [80,83,80, 83,85,87],
  [85,90,94, 86,90,94], [95,93,91, 96,93,91], [94,97,99, 92,95,99], [94,97,95, 94,96,99],
  [94,90,84, 101,98,94], [80,74,62, 90,83,73],
  [67,70,68, 74,72,75], [68,72,70, 73,74,76], [71,76,73, 77,79,75], [73,76,72, 76,78,73],
  [72,76,74, 76,75,80], [74,78,75, 77,76,81], [75,77,72, 83,80,77], [69,61,46, 76,75,71],
  [51,54,51, 69,72,68], [55,54,51, 72,69,68], [55,58,52, 72,75,71], [54,51,47, 71,69,67],
  [56,60,58, 73,79,74], [59,56,52, 74,73,70], [57,60,56, 73,76,73], [56,51,46, 73,70,67],
  [53,57,54, 72,76,72], [59,57,55, 74,73,71], [58,62,56, 76,81,76], [55,52,48, 74,72,69],
  [53,56,51, 69,73,69], [54,56,52, 71,74,70], [53,51,45, 72,76,70],
  [61,65,62, 67,69,66], [62,60,55, 68,72,69], [61,64,60, 67,69,66], [59,56,50, 68,72,69],
  [49,46,41, 69,69,66], [48,46,40, 67,63,59], [36,34,42, 57,51,47]
];
const title='Clair de lune';
const form=[
  [1,'Andante très expressif'],[9,'主题回应'],[15,'Tempo rubato'],[19,'Peu à peu animé'],
  [27,'Un poco mosso'],[37,'En animant'],[43,'Calmato'],[51,'A tempo I'],
  [59,'主题回声'],[66,'Morendo']
];
const beat=(bar,at=0)=>(bar-1)*4.5+at/4;
function conduct(p,Project){
  p.sections=form.map(([bar,name],i)=>({name,start:beat(bar),end:beat(form[i+1]?.[0]??73)}));
  for(const t of p.tracks)t.clips=p.sections.map(s=>({...s}));
  p.bpm=phrasing[0][0];
  let last=p.bpm;
  for(const [index,row] of phrasing.entries()){
    for(let j=0;j<3;j++){
      const bpm=row[j];
      if(bpm!==last)p.tempos.push({beat:beat(index+1,6*j),bpm});
      last=bpm;
    }
  }
  Project.events.setKey(p,'E',beat(37));
  Project.events.setKey(p,'Db',beat(43));
}

// Additional inflections over the pulse values: sighs, repeated-note
// tapering, inner arrivals and the quick grace note of the second arch.
const nuances={
  2:{2:-2,4:2,6:3},3:{2:-2,4:1,6:-2,9:3,15:-2},4:{2:-1,4:2,6:3},
  5:{2:-3,4:0,6:-2,8:3,10:-3,12:-2,14:1,16:-3},
  6:{2:-2,4:2},7:{2:-3,4:1,6:0,8:4,10:-2,12:-1,14:2,16:-3},8:{2:-1,4:1,12:-2},
  10:{2:-1,4:1},11:{2:-2,4:1,6:3},12:{2:-2,4:1},13:{2:-3,4:1,6:4,9:-1,15:-4},
  14:{2:-1,4:1,9:-2,15:-4},
  15:{3:1,8:0,10:-2,12:-1,14:0,16:-2},16:{0:-3,2:0,4:-2,6:1,9:3,12:-2},
  17:{3:2,8:4,10:-1,12:0,14:1,16:-2},18:{0:0,2:3,4:-2,6:0,8.44:-17,9:2,12:-2},
  19:{3:-2,6:-2,9:3,12:1,15:-3},20:{2:-2,4:-1,6:0,8:-2,10:4,12:-1},
  21:{3:-1,6:-3,9:4,12:1,15:-2},22:{2:-1,4:-2,6:0,8:-2,10:3,12:0},
  23:{3:-2,6:-2,9:4,12:1,15:-2},24:{2:-3,4:-1,6:0,8:-2,10:2,12:-2,14:1,16:3},
  27:{16:3},28:{16:-4},29:{4:0,6:2,12:-1,16:-2},30:{0:3,2:0,4:-4,6:-1},
  31:{16:4},32:{16:3},33:{9:-1,12:-2,15:1},35:{16:4},36:{16:-2},
  37:{4:-3,10:-1,16:-2},39:{16:3},40:{16:2},
  41:{0:3,2:0,4:-2,6:1,9:0,14:-2,16:-4},42:{2:-1,4:-3,6:0,8:-1,10:-4,14:-2,16:-4},
  43:{16:3},44:{16:2},45:{0:-4,2:4,4:-1},46:{0:-2,2:3,4:-2},47:{16:3},48:{16:4},
  52:{2:-1,4:3},53:{2:-2,4:1,6:-2,9:3,15:-2},54:{2:-2,4:2},
  55:{2:-2,4:1,6:-1,8:4,10:-3,12:0,14:2,16:-2},56:{2:-2,4:2},
  57:{2:-2,4:0,6:0,8:3,10:-3,12:0,14:1,16:-3},58:{2:-2,4:1},
  60:{2:-2,4:2},61:{2:-3,4:1,6:3},62:{2:0,4:2},63:{2:-3,4:1},64:{2:-2,4:0},65:{2:-3,4:1}
};

function touch(a,midi,index){
  const {bar,at,part,keys}=a,top=index===keys.length-1;
  const shape=phrasing[bar-1],pulse=Math.floor(at/6);
  const arch=shape[3+pulse],accent=nuances[bar]?.[at]||0;
  const led=part==='R',flow=part==='l',bass=part==='B';
  let v=arch;
  if(led){
    v+=accent;
    if(!top)v-=keys.length===2?12:index===0?11:18;
    if(bar===45&&at===0)v-=10; // beneath the tied chord
  }else if(bass){
    v-=bar>=15&&bar<=24?16:bar>=27&&bar<=42?17:13;
    if(keys.length>1&&!top)v-=3;
    if(bar>=47&&bar<=48)v+=5;
    if(bar>=66)v+=6;
  }else if(flow){
    // Leave space under the long soprano notes on beats 2 and 3.
    v-=bar>=37&&bar<=42?24:21;
    if(bar===29||bar===30||bar===42)v+=4;
    if(bar===34||bar===38||bar===39)v-=5;
    if(bar>=43&&bar<=46)v-=4;
    if(bar>=47&&bar<=50)v+=2;
    if(bar>=51&&bar<=58)v+=4;
    if(bar>=66)v+=10;
    v+=[6,0,1,4,0,-2][at%6];
    if(midi<53)v-=3;
  }else if(part==='r'){
    v-=bar>=43&&bar<=46?10:bar>=66?6:16;
    if(bar>=47&&bar<=48)v-=5;
    if(bar===37)v+=2;
    if(bar===17&&at===0)v-=5;
    if(bar>=66&&at%6===5)v+=5;
  }else {
    v-=bar>=15&&bar<=24?18:15;
    if(!top)v-=4;
    if(bar>=19&&bar<=24)v+=Math.round(accent*.55);
    if(bar===33||bar===47||bar===48)v+=10;
    if(bar===71||bar===72)v+=8;
  }
  // Keep a soft repeated line clear of the built-in bank's 63/64
  // velocity-filter switch. Absolute pitches and gates remain untouched.
  if(bar===24)v-=at<6?2:4;
  v+=((bar*3+Math.round(at*2)+midi+index*4)%5)-2;
  if(v>=62&&v<=66)v=v<64?61:67;
  return Math.max(31,Math.min(111,v));
}
function perform(p){
  const byKey=new Map(),ticks=p.ppq,unit=ticks/4;
  const attacks=notation().sort((a,b)=>a.bar-b.bar||a.at-b.at);
  for(const a of attacks){
    const {bar,at,part,keys,d}=a;
    const right=part==='R'||part==='r',track=p.tracks[right?0:1];
    const broad=bar===25||bar===26||bar===72;
    const roll=broad||!right&&(bar===55||bar===57)&&at===12;
    const tempo=phrasing[bar-1][Math.floor(at/6)];
    const toTicks=ms=>Math.round(ms*ticks*tempo/60000);
    const point=beat(bar,at)*ticks;
    for(const [index,midiNote] of keys.entries()){
      const velocity=touch(a,midiNote,index);
      let offset;
      if(roll){
        // Follow the wavy signs, continuing from one staff to the next.
        const n=index+(right?(bar===25&&at===0||bar===72?4:bar===26&&at===12?4:5):0);
        offset=toTicks(n*(bar===72?39:broad?29:18)+n*n*.42);
      }else{
        const rubato=bar>=15&&bar<=24;
        const anticipation=part==='B'?0:part==='l'?1:part==='L'?4:part==='r'?6:rubato?13:10;
        const weight=(at%6===0?3:0)+(part==='R'&&d>=6?6:0);
        const variation=((bar*7+Math.floor(at)*5)%9)-4;
        const width=keys.length>1?index*(rubato?4:6):0;
        offset=toTicks(anticipation+weight+variation+width);
        if(at===0)offset=Math.max(0,offset);
      }
      const start=Math.round(point+offset);
      const finger=d<=1?.93:d<=3?.96:.987;
      const figureBass=part==='B'&&((bar>=9&&bar<=24)||(bar>=27&&bar<=40)||(bar>=59&&bar!==63));
      // The pedal, rather than a fictitious extra hand, carries low leaps.
      const held=figureBass?Math.min(d,bar>=15&&bar<=24?1.65:2.3):d;
      const gate=Math.round(held*unit*finger);
      const end=Math.max(start+15,Math.round(point)+gate+toTicks(((bar+index*7+midiNote)%19)-8));
      const note={midiNote,startTime:start/ticks,endTime:end/ticks,velocity,
        release:Math.round(velocity*.42+((bar+index*11+Math.round(at))%8)+12)};
      // A single piano key must come back up even when a different staff
      // restrikes a still-sounding pitch. The damper tail is added later.
      const old=byKey.get(midiNote);
      if(old){
        const gap=Math.max(7,toTicks(24+((bar*3+index)%10)));
        old.endTime=Math.min(old.endTime,(start-gap)/ticks);
        if(old.endTime<=old.startTime)throw Error('Overlapping piano attacks at bar '+bar);
      }
      track.notes.push(note);
      byKey.set(midiNote,note);
    }
  }
  for(const track of p.tracks)track.notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
}

// Changes inside each bar, in addition to its downbeat. Brief lifts clear
// passing notes while the held voices remain under the fingers.
const pedalChanges={
  2:[6],3:[6],4:[6],5:[6,12],6:[6,12],7:[6,12],8:[6,12],
  10:[6],11:[6,12],12:[6,12],13:[6],14:[9],
  15:[8,14],16:[2,9,12],17:[8,12],18:[6,12],
  19:[6,12],20:[10,12],21:[9,12],22:[10,12],23:[9,12],24:[10,12,14],
  25:[12],26:[12],30:[12],33:[6,12],39:[6,12],42:[6,12],
  43:[6,12],44:[6,12],45:[6,12],46:[6,12],47:[6,12],48:[6,12],
  49:[6,12],50:[6,12],52:[6],53:[6],54:[6],
  55:[6,12],56:[6,12],57:[6,12],58:[6,12],60:[6],61:[6,12],62:[6,12],
  63:[6,12],64:[6,12],65:[6,12],66:[6,12],67:[6],68:[6,12],69:[6]
};
const expression=[
  [1,0,119],[3,6,123],[5,8,124],[6,12,119],[7,8,123],[8,15,113],
  [9,6,121],[11,6,125],[12,12,119],[13,6,126],[14,15,115],[15,3,119],[16,12,115],
  [17,8,122],[18,12,116],[19,0,111],[21,9,118],[23,9,122],[24,16,126],
  [25,6,120],[26,12,110],[27,0,116],[29,6,121],[30,15,114],[31,12,118],[33,6,121],
  [36,12,123],[38,0,125],[40,6,127],[41,12,124],[42,12,112],[43,0,117],
  [45,2,120],[46,12,117],[48,16,122],[50,12,111],[51,0,108],[53,9,112],
  [54,12,107],[55,8,115],[56,12,111],[57,8,114],[58,15,109],[59,6,117],
  [61,6,121],[62,12,114],[63,12,111],[65,6,116],[66,0,112],[67,6,114],
  [68,12,110],[69,12,108],[70,6,106],[71,6,103],[72,0,101],[72,12,96]
];
function automate(p,Project){
  const tick=p.ppq;
  for(const t of p.tracks){
    const send=(number,value,at)=>t.events.push({type:'cc',beat:Math.round(at*tick)/tick,number,value});
    send(7,123,0);send(10,t.channel===0?66:61,0);
    for(const [bar,value] of [[1,56],[5,31],[51,46],[55,31]])send(91,value,beat(bar));
    // Reserve a little CC11 headroom above the normal touch. TimGM's
    // middle register decays quickly. Ease up after the attack on the
    // long tied notes, then reset at the next chord without restriking.
    for(const [bar,at,value] of expression)send(11,Math.round(value*.84),beat(bar,at));
    for(const [bar,at,initial,peak,reset] of [
      [1,4,100,113,12],[2,6,100,127,18],[4,6,103,127,18],
      [10,6,102,116,18],[51,6,91,102,12],[60,6,98,113,18]
    ]){
      for(let j=1;j<=8;j++){
        const offset=at+(reset-at)*(.12+.1*j);
        send(11,Math.round(initial+(peak-initial)*j/8),beat(bar,offset));
      }
      send(11,initial,beat(bar,reset));
    }
    for(const [bar,value] of [[1,127],[19,0],[43,127],[73,0]])send(67,value,beat(bar));
    for(let bar=1;bar<=72;bar++){
      const changes=pedalChanges[bar]??(bar>=27&&bar<=41&&bar!==29?[6,12]:[]);
      for(const x of [bar===1?2:0,...changes]){
        const at=beat(bar,x);
        if(bar!==1)send(64,0,at-(5+(bar+x)%5)/tick);
        send(64,127,at+(19+(bar*7+x)%13)/tick);
      }
    }
    // The last dotted quarter is a written rest. Let the bank's own
    // release decay through it and retain it in the Standard MIDI File.
    send(64,0,beat(72,12));
    t.events.sort(Project.events.compare);
  }
}
function create(Project){
  const p={...Project.create(),title,key:'Db',beatsPerMeasure:9,denominator:8,
    clickClocks:36,midiEnd:beat(73),tracks:[
      Project.track('0:0',0,{name:'钢琴右手',channel:0,color:'#a99af1',level:1.73,roomSend:.27}),
      Project.track('0:0',1,{name:'钢琴左手',channel:1,color:'#64c7dc',level:1.67,roomSend:.25})
    ]};
  conduct(p,Project);
  perform(p);
  automate(p,Project);
  Project.events.compile(p);
  return p;
}
module.exports={title,create};
