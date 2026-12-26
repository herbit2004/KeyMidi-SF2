'use strict';
// Claude Debussy, Suite bergamasque III. Clair de lune.
// Transcribed from E. Fromont, Paris, 1905, plate E. 1404 F., pp. 14–19.
// IMSLP #83536. Cross-checked against the G. Schirmer engraving,
// c. 1920, plate 45008, pp. 16–21 (#962690). No MIDI file or recording.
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
  // Separate stemmed dotted quarters here. Only the following bar 7
  // ties its inner note across the last pulse.
  L(5,0,12,'Db4+Eb4 C4+Eb4:6'); r(5,0,12,'Gb4 Gb4:6'); R(5,2,2,'Bb4 C5 Bb4 Eb5 Bb4 Ab4 Bb4 Ab4:4');
  L(6,0,12,'Bb3+Db4 A3+C4:6'); r(6,0,12,'Eb4 Eb4:6'); R(6,2,2,'Gb4 Ab4 Gb4:6 F4:8');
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
  // Bass clef, second and third ledger lines. Schirmer p. 18 explicitly
  // cancels the B-flat at the top of the chord. Its two outer voices
  // match the sound of Ab–Cb in bar 28, now spelled G#–B before E major.
  R(36,12,4,'G#5+B5 G#5:2'); B(36,12,6,'G#3'); l(36,12,1,'B3 E4 G#4 B4 - E5');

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

  // Third ledger line (Fromont p. 18, Schirmer p. 20). Bar 5 returns an octave up.
  R(55,2,2,'Gb5+Bb5 Ab5+C6 Bb5 Eb6 Bb5 Ab5 Bb5 Ab5:4'); r(55,6,6,'Gb5 F5:8');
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


// Rubato is shaped in *time*, across the bar lines. Each pair gives the
// sixteenth and the instantaneous quarter BPM at that turn in the phrase.
// The integrator below writes interval-average tempos to ordinary SMF ticks.
const tempo={
  // After the opening rest let the upper third emerge out of the resonance.
  // The second question is less hesitant, then let the sigh at 8 hang.
  1:[0,53, 3,37, 5,43, 10,65, 12,58, 16,79],
  2:[2,86, 4,63, 6,46, 10,64, 14,83, 17,69],
  3:[1,61, 4,82, 7,65, 9,41, 12,63, 14,73, 16,57],
  4:[1,64, 3,78, 6,43, 11,76, 14,83],
  5:[1,62, 4,86, 6,80, 8,52, 9,57, 13,83, 17,58],
  6:[2,74, 4,68, 6,52, 9,73, 12,46, 16,65],
  7:[3,83, 6,67, 8,48, 12,79, 14,84, 17,62],
  8:[2,72, 6,49, 9,65, 12,42, 15,39, 17,33],
  9:[0,44, 3,68, 6,43, 11,79, 14,68],
  10:[2,84, 5,55, 7,63, 12,78, 17,55],
  11:[1,65, 4,83, 6,45, 8,63, 12,50, 15,75],
  12:[2,78, 6,57, 8,76, 12,46, 16,70],
  13:[3,80, 6,42, 8,60, 11,76, 15,46],
  14:[2,75, 5,80, 8,56, 10,47, 13,63, 15,42, 17,28],
  // Tempo rubato. The first block answers in fragments. Give the second
  // statement more direction and hold back at the grace note before 19.
  15:[0,36, 3,46, 6,65, 8,43, 10,56, 12,82, 14,71, 17,86],
  16:[0,66, 2,85, 5,78, 7,68, 9,39, 12,47, 15,66, 17,42],
  17:[1,55, 3,65, 6,80, 8,46, 10,60, 12,87, 15,76, 17,83],
  18:[2,54, 5,82, 7,66, 9,36, 12,49, 15,72, 17,46],
  // Three linked questions on rising bass notes. The four repeated chords
  // start separately, draw together, then lean on the changing harmony.
  19:[0,41, 3,65, 5,86, 7,84, 9,43, 10,44, 13,72, 15,71, 17,46],
  20:[0,42, 2,45, 4,59, 6,81, 8,99, 9,87, 10,56, 11,43, 12,49, 15,78, 17,58],
  21:[0,52, 3,72, 6,91, 8,82, 9,52, 11,62, 13,88, 16,77],
  22:[0,61, 2,56, 4,76, 7,103, 9,87, 10,63, 11,52, 13,75, 16,87],
  23:[0,66, 3,84, 5,98, 8,91, 9,57, 11,73, 14,95, 17,85],
  24:[0,78, 2,75, 5,94, 8,109, 10,73, 12,88, 13,96, 15,82, 16,53, 17,36],
  25:[0,37, 3,59, 7,81, 12,45, 15,72],
  26:[0,44, 4,72, 8,77, 12,38, 14,56, 16,46, 17,34],
  // Un poco mosso. The two returns of the same figure have different
  // weight. Carry momentum through the second downbeat. At 35–36 the
  // one-octave echo has already gathered speed before the change of key.
  27:[0,39, 1,46, 3,72, 5,84, 8,105, 10,96, 12,65, 14,78, 16,53, 17,58],
  28:[1,76, 4,96, 8,102, 11,85, 12,67, 14,80, 16,58, 17,62],
  29:[0,55, 2,84, 4,94, 6,66, 8,96, 10,106, 13,92, 16,63],
  30:[0,72, 3,96, 5,103, 7,83, 9,97, 12,61, 14,67, 16,47, 17,40],
  31:[0,49, 3,73, 6,91, 9,103, 12,70, 14,86, 16,56],
  32:[0,69, 4,95, 7,107, 11,89, 12,74, 14,94, 16,63],
  33:[0,58, 3,87, 6,99, 9,78, 11,89, 13,71, 15,83, 17,62],
  34:[0,59, 3,83, 7,99, 10,106, 12,68, 15,92, 17,81],
  35:[0,62, 3,87, 7,101, 10,104, 12,73, 14,90, 16,64],
  36:[0,72, 3,98, 6,106, 9,111, 11,91, 12,61, 15,81, 17,62],
  // The ascent crests on the high C-sharp. Answer an octave lower, then
  // let the double notes tumble through 41 into the lower register.
  37:[0,68, 4,92, 6,81, 9,107, 12,90, 15,107, 17,91],
  38:[0,69, 3,95, 6,81, 9,108, 13,115, 17,100],
  39:[1,87, 5,112, 9,116, 12,88, 14,97, 16,62],
  40:[0,71, 3,105, 6,116, 9,120, 12,96, 14,111, 16,78, 17,64],
  41:[0,65, 2,92, 5,111, 7,92, 10,109, 12,94, 15,103, 17,86],
  42:[0,78, 3,98, 5,106, 8,86, 10,79, 13,67, 15,56, 17,34],
  // Calmato. Keep the rocking bass in one arc across the bar lines.
  43:[0,44, 3,62, 7,79, 11,82, 14,73, 17,57],
  44:[2,77, 6,83, 10,94, 13,81, 16,61],
  45:[0,74, 2,55, 4,71, 7,91, 10,85, 14,71, 16,83],
  46:[0,67, 4,84, 7,96, 11,88, 14,73, 17,59],
  47:[0,53, 4,81, 7,95, 10,102, 12,73, 14,86, 16,66],
  48:[1,87, 5,102, 9,110, 12,82, 15,87, 17,66],
  49:[0,55, 3,84, 7,94, 10,98, 12,79, 15,92, 17,76],
  50:[1,81, 4,88, 6,65, 9,76, 12,51, 14,59, 16,43, 17,29],
  // A tempo I. Delay the first high entry, let the repeated line float
  // over quicker rising figures, then pull the echo back into the bass.
  51:[0,76, 2,68, 4,53, 6,36, 10,78, 12,59, 16,82],
  52:[2,73, 4,62, 6,44, 10,78, 13,83, 17,61],
  53:[1,54, 4,79, 6,83, 9,44, 12,67, 15,53],
  54:[1,73, 5,46, 8,61, 11,81, 14,69, 17,48],
  55:[2,71, 5,84, 8,51, 12,76, 14,83, 17,58],
  56:[1,64, 3,81, 6,58, 9,72, 12,46, 16,71],
  57:[1,68, 4,85, 6,79, 8,52, 11,84, 14,72, 17,52],
  58:[2,77, 6,48, 9,64, 12,44, 15,50, 17,31],
  59:[0,39, 3,73, 6,43, 10,66, 15,81],
  60:[2,72, 4,58, 6,46, 9,69, 13,79, 17,57],
  61:[1,68, 4,83, 6,42, 9,66, 12,52, 16,74],
  62:[2,78, 5,51, 8,66, 12,47, 16,62],
  63:[0,44, 3,69, 6,45, 10,71, 12,48, 16,65],
  64:[1,55, 4,79, 6,49, 9,72, 12,51, 16,53],
  65:[0,48, 3,68, 6,39, 9,65, 12,48, 15,54, 17,32],
  // Morendo. Don't slow every note of the ascent. Let the hand spill
  // through the middle, keeping the longest spaces for the final eighths.
  66:[0,46, 4,74, 8,84, 11,73, 14,68, 17,53],
  67:[1,72, 4,77, 6,47, 10,74, 12,45, 16,62],
  68:[0,51, 4,82, 7,89, 10,77, 13,67, 17,51],
  69:[2,72, 4,76, 6,48, 9,67, 12,41, 16,58],
  70:[0,39, 4,68, 6,50, 9,56, 12,33, 15,56, 17,34],
  71:[0,37, 3,68, 5,73, 8,57, 10,53, 12,47, 14,40, 16,33, 17,26],
  72:[0,33, 4,45, 10,54, 12,49]
};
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
  // Integrate duration per sixteenth. At a change of direction the slope
  // is zero. On a longer accelerando both sides of a knot keep moving.
  // Emit one value at most per sixteenth, coalescing equal neighbours.
  const anchors=[];
  for(const [bar,points] of Object.entries(tempo)){
    for(let i=0;i<points.length;i+=2){
      anchors.push({x:(bar-1)*18+points[i],seconds:15/points[i+1]});
    }
  }
  const slope=(a,b)=>(b.seconds-a.seconds)/(b.x-a.x);
  for(const [i,b] of anchors.entries()){
    const a=anchors[i-1],d=anchors[i+1];
    const u=a?slope(a,b):0,v=d?slope(b,d):0;
    b.slope=u*v>0?2*u*v/(u+v):0;
  }
  // Antiderivative of the cubic Hermite segment, in seconds. The exact
  // interval length matters both for MIDI export and for the beat display.
  let last;
  for(const [i,a] of anchors.entries()){
    const b=anchors[i+1]??{...a,x:72*18},h=b.x-a.x;
    const integral=t=>{
      const t2=t*t,t3=t2*t,t4=t3*t;
      const mix=t3-t4/2;
      return h*(a.seconds*(t-mix)+b.seconds*mix
        +h*(a.slope*(t2/2-2*t3/3+t4/4)+b.slope*(t4/4-t3/3)));
    };
    for(let j=0;j<h;j++){
      const bpm=Math.round(15/(integral((j+1)/h)-integral(j/h)));
      if(!last)p.bpm=bpm;
      else if(bpm!==last)p.tempos.push({beat:(a.x+j)/4,bpm});
      last=bpm;
    }
  }
  Project.events.setKey(p,'E',beat(37));
  Project.events.setKey(p,'Db',beat(43));
}

// Soprano, in score order. [touch, arrival relative to the pulse in ms,
// spread from lowest to highest key in ms]. A negative spread lets the
// singing note speak first. The returning tune is a distant answer.
const song={
  1:[[68,89,23],[62,-10,13]],
  2:[[61,-24,8],[73,6,18],[70,62,-11]],
  3:[[60,40,20],[69,-10,8],[72,-25],[81,58],[61,12]],
  4:[[58,-20,12],[69,-6,-8],[68,67,33]],
  5:[[59,20],[64,-18],[58,-27],[78,62],[60,7],[55,-4],[62,14],[52,28]],
  6:[[61,-11],[70,0],[66,41],[58,-29]],
  7:[[64,29],[69,-13],[62,-24],[77,30],[62,10],[58,-26],[64,-16],[57,27]],
  8:[[61,-6],[67,3],[62,34],[54,61]],
  9:[[75,71,30],[68,8,-13]],
  10:[[64,44,8],[73,-18],[75,32]],
  11:[[67,-19,-14],[73,-23,9],[84,49,31],[69,18]],
  12:[[61,34],[70,-16],[72,20],[60,62]],
  13:[[69,-12,21],[75,-8,11],[86,41,27],[79,-14,-10],[63,49]],
  14:[[67,40],[74,8],[70,-22],[65,35],[55,74]],
  15:[[72,101,33],[69,35,18],[53,-22,-8],[62,-24,11],[56,-4,-7],[49,-16,9]],
  16:[[55,9,12],[65,25,19],[51,-9,-11],[56,1,7],[72,45,23],[54,62,15]],
  17:[[68,55,14],[80,53,25],[70,24,-12],[56,-15,7],[67,-9,-12],[56,17,11]],
  18:[[64,23,15],[71,4,-11],[56,-19,7],[52,8,9],[42,0],[71,36,15],[54,63,22]],
  // An octave singing above the two pulses of each answer. A slight
  // retreat on the second chord leaves room to build into the turn.
  19:[[60,67,22],[65,-7,-8],[76,29,18],[64,-4,10],[49,32,-9]],
  20:[[62,41,18],[46,10,6],[52,-8,-6],[60,-19,-9],[77,22,23],[56,59,17]],
  21:[[62,39,-8],[69,-9,9],[83,35,20],[74,-9,13],[55,12,-7]],
  22:[[69,24,23],[50,-13,-10],[58,-18,-6],[65,-24,6],[84,37,24],[63,21,19]],
  23:[[71,44,21],[77,-9,-10],[91,20,14],[80,3,10],[68,26,15]],
  24:[[70,18,16],[62,-16,-6],[69,-17,7],[73,-4,8],[85,19,16],[72,-19,7],[81,-4,9],[92,47,24]],
  25:[[87],[69]],26:[[63],[51]],
  27:[[69,111,24],[74,-39],[83,54]],
  28:[[63,3,-17],[67,50,23],[49,16]],
  29:[[71,62,26],[78,-32,-11],[86,41,19],[62,-34,8],[71,27,22]],
  30:[[79,25,-9],[63,-28,9],[51,-23,7],[61,61,19]],
  31:[[62,71],[67,-36],[79,48]],
  32:[[71,9],[75,37],[85,-13]],
  33:[[79,65],[70,-23],[64,26],[74,-8]],
  34:[[85,42],[69,-25]],
  35:[[73,61,27],[80,-13,-15],[88,48]],
  36:[[72,8,-18],[81,37,21],[65,-18]],
  37:[[85,55],[72,-19],[89,10],[78,-16],[94,22],[81,3]],
  38:[[97,40],[88,-20]],
  39:[[92,16],[95,26],[99,42]],
  40:[[88,54],[95,-14],[101,27]],
  41:[[104,42,27],[94,-12,-6],[88,-19,8],[95,14,12],[97,31,19],[85,-8,-7],[79,-17,9]],
  42:[[86,19,12],[78,-12,8],[74,-15,-10],[80,13,12],[72,8,15],[69,20,27],[61,36,8],[58,59,30]],
  43:[[64,68,28],[62,16,-7],[71,40,17]],
  44:[[60,9,7],[65,-22,11],[75,35,24]],
  45:[[47,0],[79,53,17],[68,-11,8],[71,26,-7],[62,7,24]],
  46:[[67,18,10],[75,20,14],[66,-24,-6],[70,-11,8],[59,53,24]],
  47:[[71,72],[70,-8],[77,38]],
  48:[[69,8],[74,22],[80,-9]],
  49:[[82,56]],50:[[72,36],[65,74]],
  51:[[67,109,26],[54,-24]],
  52:[[57,26,20],[67,-12,16],[62,53,-13]],
  53:[[56,-12,9],[65,-27,-10],[62,4,18],[72,58,34],[55,26,16]],
  54:[[54,38,19],[61,-11,8],[58,52,23]],
  55:[[61,19,9],[68,-16,-12],[63,-22],[75,41],[61,14],[58,-19],[64,0],[56,27]],
  56:[[61,-12,14],[68,13,-9],[62,30,23],[54,51]],
  57:[[58,20,10],[68,-12,18],[62,-21],[73,17],[58,8],[54,-13],[60,5],[52,44]],
  58:[[60,14,-13],[68,-12,11],[60,34,27],[55,62,14]],
  59:[[71,91,24],[60,18,12]],
  60:[[61,12],[67,-27],[68,34]],
  61:[[63,36,23],[70,-7,-6],[80,56,24],[65,-12]],
  62:[[61,-15],[70,4],[63,15],[57,56]],
  63:[[53,21],[61,-22],[68,42,30],[53,11,14]],
  64:[[57,12],[65,-17],[70,33,20],[55,40,16]],
  65:[[58,22,12],[63,-11],[72,57,27],[54,77,32]],
  67:[[67,64,35],[61,-8]],69:[[64,73],[58,32]],
  70:[[61,39],[57,-11],[56,62]],71:[[62,87,44]],72:[[52]]
};
// The sixteenth figures are played as single gestures across hand changes.
// First line: velocity at each written position. Second: placement in ms.
// Open the space between bass and melody, then allow the hand to gather
// speed through the quiet middle and give time back at the upper end.
const figures={
  27:[[48,37,33,32,29,26, 38,31,28,30,33,37, 44,38,32,29,26,23],
      [0,48,56,38,13,-6, 5,16,11,-6,-22,-15, 29,42,22,-6,-16,17]],
  28:[[41,34,30,34,37,33, 36,28,25,29,28,26, 40,35,31,26,0,23],
      [64,59,33,11,-12,-9, -17,-3,10,17,4,-19, -22,6,19,12,0,45]],
  29:[[49,37,33,36,41,44, 51,42,36,33,30,28, 40,36,33,29,32,26],
      [0,27,35,16,6,-12, -9,6,-12,-27,-26,-8, 26,15,2,-9,11,40]],
  30:[[48,40,37,33,37,42, 47,39,34,30,28,26, 37,31,34,30,25,23],
      [49,56,39,8,-4,-11, -17,9,14,2,-18,-12, 21,31,15,1,16,54]],
  31:[[45,38,33,35,32,30, 40,33,30,31,33,38, 43,37,34,31,26,0],
      [0,31,40,18,-9,-20, 1,5,-8,-25,-35,-17, 33,41,22,-9,-26,0]],
  32:[[44,36,33,36,40,34, 42,35,30,29,32,35, 48,42,38,35,33,0],
      [47,44,21,0,-13,-20, -9,7,10,-3,-22,-17, 0,31,18,4,30,0]],
  33:[[50,43,36,38,41,46, 57,40,36, 52,39,34, 51,40,37, 55,40,36],
      [4,25,38,21,-4,-13, 24,34,15, 20,39,16, 0,29,6, 24,40,11]],
  34:[[48,40,35,32,35,37, 42,35,31,27,29,33, 47,43,40,36,37,32],
      [0,23,33,11,0,-13, -7,4,8,-12,-29,-12, 18,32,20,5,-13,9]],
  35:[[50,42,38,41,39,35, 46,39,32,35,39,43, 52,45,40,36,33,37],
      [0,34,44,22,-4,-17, -8,11,10,-12,-26,-6, 26,36,18,5,-12,8]],
  36:[[48,40,37,39,41,42, 50,43,39,37,38,41, 54,47,40,36,0,41],
      [40,36,18,1,-16,-9, -5,8,12,-8,-22,-19, 0,13,5,-10,0,2]],
  37:[[56,48,43,47,0,46, 60,52,47,53,0,51, 66,56,51,58,0,54],
      [0,24,22,-3,0,-15, -11,10,4,-7,0,-18, 0,18,19,7,0,-11]],
  38:[[57,47,42,45,39,36, 51,41,37,41,36,33, 49,42,37,38,35,32],
      [2,28,32,10,-10,-19, 13,24,17,-2,-17,-24, -7,13,13,-2,-16,1]],
  39:[[52,44,41,45,39,36, 54,48,42,46,43,38, 58,52,47,50,0,45],
      [45,41,23,7,-12,-17, 0,11,6,-15,-25,-14, -6,15,10,-9,0,31]],
  40:[[61,51,46,42,48,43, 54,47,43,47,49,47, 64,55,52,56,50,46],
      [0,26,25,0,-13,-17, -10,6,11,3,-13,-21, 17,23,7,-9,-16,24]],
  41:[[69,54,50,49,53,58, 63,64,56,51,46,43, 50,46,42,38,36,33],
      [0,32,32,12,-6,-14, -11,8,7,-9,-19,-23, -11,6,3,-11,-18,7]],
  42:[[59,46,43,46,48,51, 56,50,43,39,35,33, 43,36,33,31,27,25],
      [35,40,18,3,-11,-20, -8,13,11,-10,-23,-18, 4,22,12,-5,6,42]],
  43:[[43,29,33,27,31,24, 36,27,30,26,31,27, 40,29,32,25,30,24],
      [0,29,18,26,-8,5, -13,1,-19,-8,-17,11, 33,34,4,17,0,8]],
  44:[[38,28,31,25,29,24, 34,27,32,25,31,28, 41,32,35,31,34,29],
      [43,38,9,21,-12,-6, -24,-8,-14,4,-6,12, 23,34,6,8,-13,-5]],
  45:[[42,34,40,29,33,30, 45,35,37,44,39,32, 40,33,31,30,26,24],
      [0,25,15,29,-3,7, -12,8,-2,9,-11,7, -19,4,-6,12,-13,5]],
  46:[[40,32,38,28,32,29, 44,37,36,41,33,31, 37,30,34,28,30,23],
      [42,37,18,31,2,6, -13,5,-19,-8,-29,-10, -3,21,12,23,4,32]],
  47:[[0,39,35,45,34,30, 0,37,32,42,33,29, 0,41,37,43,38,31],
      [0,31,32,7,-12,-19, 0,21,20,0,-14,-21, 0,18,23,2,-16,-11]],
  48:[[0,37,34,42,31,28, 0,39,35,46,37,33, 0,46,42,47,40,33],
      [0,20,12,-6,-21,-25, 0,11,9,-11,-27,-19, 0,16,12,-5,-19,9]],
  49:[[55,41,39,45,39,35, 48,41,38,43,36,31, 44,39,37,40,34,30],
      [0,22,29,11,-12,-18, -6,10,11,-9,-24,-11, 4,19,13,-7,-14,8]],
  50:[[46,39,36,41,33,30, 43,36,33,36,31,29, 39,32,28,30,26,23],
      [19,23,8,-13,-25,-14, 0,27,26,6,-19,-8, 0,34,44,14,2,41]],
  51:[[54,45,40,33,30,26, 0,0,0,0,0,0, 41],
      [0,24,-4,-21,-14,24, 0,0,0,0,0,0, 39]],
  52:[[49,40,34,35,31,26, 0,0,0,0,0,0, 40],
      [20,37,13,-8,-22,7, 0,0,0,0,0,0, 18]],
  53:[[48,41,36,30,33,26, 0,0,0,0,0,0, 45],
      [0,27,21,-3,-15,-4, 0,0,0,0,0,0, 24]],
  54:[[46,39,31,33,27,25, 0,0,0,0,0,0, 37],
      [0,30,25,5,-9,14, 0,0,0,0,0,0, 33]],
  55:[[50,39,34,41,37,33],[0,27,14,-9,-23,-4]],
  56:[[47,41,39,35,30,27],[27,32,14,0,-22,5]],
  57:[[46,37,34,40,35,30],[0,22,7,-13,-21,4]],
  58:[[43,36,32,36,30,27],[17,19,4,-12,-18,18]],
  66:[[43,35,32,33,39,43, 41,32,28,34,39,46, 36,30,28,29,32,36],
      [0,32,41,16,-4,-13, -19,7,4,-16,-26,-12, 8,22,24,9,-8,17]],
  67:[[40,33,30,33,37,41, 48,42,34,36,30,29, 39],
      [0,34,27,1,-23,-11, 4,38,40,17,-17,-9, 17]],
  68:[[39,32,31,34,39,45, 37,29,27,31,36,43, 34,28,27,28,32,35],
      [13,34,28,3,-23,-15, -9,15,7,-10,-23,-2, 16,31,20,2,-12,28]],
  69:[[39,33,29,35,37,41, 45,39,36,33,29,26],
      [0,29,24,5,-22,-4, 2,31,35,12,-14,6]],
  70:[[40,36,33,31,27,24, 0,0,0,0,0,0, 44],
      [3,38,28,9,-12,7, 0,0,0,0,0,0, 5]],
  71:[[47,40,35,38,40,37, 46,0,43,0,39,0,36,0,33,0,29],
      [0,46,48,25,-8,-15, -25,0,-30,0,-13,0,8,0,26,0,51]]
};
// Chordal accompaniment. Vary which hand opens a chord and how long the
// repeated middle notes are held. Rows name their sixteenth explicitly
// because the inner stems need not share the melody's rhythm.
const chords={
  15:{3:[50,-10,28],8:[45,0,19],10:[38,14,11],12:[47,-22,12],14:[42,26,10],16:[35,14,7]},
  16:{0:[42,32,12],2:[45,-14,23],4:[35,8,9],6:[40,24,11],9:[48,-19,23],12:[39,-14,32]},
  17:{3:[48,-19,31],8:[52,-12,17],10:[43,38,10],12:[38,15,8],14:[46,-23,15],16:[39,0,18]},
  18:{0:[45,0,9],2:[48,18,11],4:[39,13,7],6:[34,-12,14],9:[47,-28,17],12:[38,0,25]},
  19:{3:[40,6],6:[44,11,13],9:[49,-17],12:[38,16,11],15:[31,-16]},
  20:{2:[39,-12,18],4:[29,6,8],6:[34,12,5],8:[37,-4,7],10:[47,-29,22],12:[33,-8,25]},
  21:{3:[42,24,10],6:[46,15],9:[52,-18],12:[42,14,10],15:[33,-8]},
  22:{2:[43,-8,14],4:[32,2,6],6:[37,-9,6],8:[41,9,10],10:[52,-15,18],12:[39,-3,17]},
  23:{3:[48,-8,12],6:[53,8],9:[59,-21],12:[53,-9,13],15:[41,9]},
  24:{2:[46,-9,12],4:[37,10,9],6:[43,6,11],8:[46,-10,12],10:[53,-14,17],12:[42,4,8],14:[51,-8,12],16:[60,-5,20]}
};
const lower={
  1:[51,1,26],2:[49,8,19],3:[53,26,23],4:[44,3,12],5:[52,9,14],6:[48,14,12],7:[52,0,18],8:[45,24,22],
  9:[47,0,13],10:[48,-26,30],11:[53,18,18],12:[43,-18,34],13:[58,-30,22],14:[47,-16,24],
  25:[57],26:[49],47:[58,0,9],48:[59,41,16],55:[42],56:[46,5,14],57:[40],58:[39,1,21],
  59:[43,6,15],60:[41,-24,25],61:[50,-21,16],62:[42,-28,21],64:[40,-12,7],65:[46,8,19],72:[43]
};
const roots={
  9:53,10:48,11:50,12:44,13:54,14:45,15:48,17:44,19:43,20:41,21:46,22:48,23:52,24:59,
  47:55,48:52,59:45,60:44,61:47,62:42,63:45,64:43,65:47
};
const inside={
  3:46,5:44,6:43,7:46,8:43,10:45,11:43,12:40,13:50,14:42,17:40,21:43,23:51,
  27:48,30:53,31:45,32:47,42:50,43:52,44:48,45:50,46:48,55:45,56:41,57:43,60:40,
  61:43,62:40,63:35,64:39,65:38,67:45,69:47,70:44
};
// Printed arpeggios: the fingers bunch in the middle of a turn and take
// longer to place the final note. Delays are measured from the bass.
const rolls={
  25:{0:[0,49,81,108,137,179,231],12:[0,31,50,74,91,120,149,192]},
  26:{0:[0,40,74,92,110,141,183,239],12:[0,52,89,107,139,178,253]},
  55:{12:[0,27,39,54,73]},57:{12:[0,20,29,45]},
  72:{0:[0,55,103,143,174,213,270,361]}
};

function interpret(a,lead){
  const {bar,at,part}=a;
  if(part==='R')return lead;
  const fig=figures[bar];
  if(fig && fig[0][at] && !(part==='r'&&[27,30,42,43,44,45,46,67,69,70].includes(bar))){
    const weight=part==='B'&&bar===34&&at===12&&a.keys[0]===48?-6:0;
    const wait=part==='l'&&[35,36,37,39].includes(bar)&&at%6===0?17:0;
    return [fig[0][at]+weight,fig[1][at]+wait];
  }
  if(part==='B')return [roots[bar],bar===48?39:0,bar===15?41:19];
  if(part==='L')return chords[bar]?.[at]??lower[bar];
  if(part==='r'){
    if((bar===5||bar===6) && at===12)return [inside[bar]-8,16];
    if(bar===30)return {8:[61,14],10:[51,-8],12:[57,38],15:[45,48]}[at];
    if(bar===43||bar===44)return {0:[46,23],4:[51,6],6:[56,-16],10:[51,12],12:[43,40],16:[43,17]}[at];
    if(bar===45||bar===46)return {6:[46,12],8:[49,-7],10:[53,3],12:[47,16],14:[50,-12],16:[42,23]}[at];
    return [inside[bar],at===0?18:at===12?8:-4,13];
  }
}
function perform(p,Project){
  const c=Project.clock(p),byKey=new Map(),ticks=p.ppq;
  const slot=(b,ms)=>Math.round(c.beat(c.seconds(b)+ms/1000)*ticks);
  const attacks=notation().sort((a,b)=>a.bar-b.bar||a.at-b.at);
  const pointers=new Map();
  for(const a of attacks){
    const {bar,at,part,keys,d}=a;
    const right=part==='R'||part==='r',track=p.tracks[right?0:1];
    const lead=part==='R',point=beat(bar,at),roll=rolls[bar]?.[at];
    const count=pointers.get(bar)||0;
    const [tone,wait=0,spread=0]=interpret(a,song[bar]?.[count])||[];
    if(!tone)throw Error('Missing touch at '+bar+' / '+part+' / '+at);
    if(lead)pointers.set(bar,count+1);
    for(const [index,midiNote] of keys.entries()){
      const top=index===keys.length-1,degree=keys.length===1?1:index/(keys.length-1);
      const delayed=lead?wait-(1-degree)*spread:wait+degree*spread;
      const ms=roll&&(!right||bar===25||bar===26||bar===72)
        ?roll[index+(right?roll.length-keys.length:0)]:delayed;
      const start=Math.max(beat(bar)*ticks,slot(point,ms));
      // Voice the two outer lines of octaves differently from close
      // harmony. Keep the lower notes soft enough to hear the cantabile.
      const drop=lead?(keys.length===2?15:index===0?16:25):index===0?4:8;
      let velocity=top?tone:tone-drop;
      if(!lead&&part==='L'&&bar===7&&midiNote===58)velocity-=6;
      if(lead&&!top&&bar>=15&&bar<=24)velocity-=4;
      if(!lead&&bar===34&&at===12&&midiNote===48)velocity-=3;
      velocity=Math.max(20,Math.round(velocity));
      const tied=d>18-at||bar===41&&part==='B'||bar===63&&part==='B';
      const falling=at>=12&&[8,14,16,18,26,30,42,50,54,58,62,65].includes(bar);
      const figureBass=part==='B'&&((bar>=9&&bar<=24)||(bar>=27&&bar<=40)||(bar>=59&&bar!==63));
      // Sounding durations continue under the pedal; finger lengths encode
      // a different touch for the connecting line, replies and releases.
      const length=figureBass?Math.min(d,bar>=15&&bar<=24?1.44:2.2):d;
      const finger=tied?.989:roll?.977:falling?.82:
        d<=1?Math.min(1.12,.54+(velocity-24)*.012+(ms>15?.09:0)):
        d>=6?lead?.98:.93:
        lead?Math.min(1.04,.75+(velocity-50)*.006+(wait>20?.055:0)):
        Math.min(.94,.57+(velocity-30)*.011);
      // All eight fingers leave the last rolled chord before the same
      // damper lift. Its upper keys must not spill into the final rest.
      let end=slot(point+length*finger/4,bar===72?0:ms*.37);
      // The damper or sostenuto takes these tones before the hand jumps.
      // Releasing the key must not end a written tie in the sounding part.
      if(part==='r' && bar===17 && !at)end=slot(beat(17,2),-65);
      if(part==='r' && bar===23 && at===3)end=slot(beat(23,8),-54);
      if(part==='L' && !index && (bar===26&&at===12||bar===72))end=slot(point,91);
      if(part==='B' && !at && [41,49,50,51,52,53,54,56,58].includes(bar))
        end=slot(beat(bar,3),-54);
      if(part==='B' && at===12 && (bar===49||bar===50))end=slot(beat(bar,16),-37);
      if(part==='L' && at===12 && (bar===47||bar===48))end=slot(beat(bar,16),-25);
      end=Math.max(start+15,end);
      const note={midiNote,startTime:start/ticks,endTime:end/ticks,velocity,
        release:Math.round(velocity*.34+14+(1-finger)*42)};
      const old=byKey.get(midiNote);
      if(old){
        const gap=lead&&bar>=15&&bar<=24?57:velocity<45?44:26;
        old.endTime=Math.min(old.endTime,slot(start/ticks,-gap)/ticks);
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
  15:[8,12,14],16:[2,6,9,12],17:[8,12],18:[6,12],
  19:[6,12,15],20:[6,10,12],21:[9,12,15],22:[6,10,12],23:[9,12,15],24:[6,10,12,14],
  25:[12],26:[12],29:[12],30:[12],33:[6,12],39:[6,12],42:[6,12],
  43:[6,12],44:[6,12],45:[6,12],46:[6,12],47:[6,12],48:[6,12],
  49:[6,12],50:[6,12],52:[6],53:[6],54:[6],
  55:[6,12],56:[6,12],57:[6,12],58:[6,12],60:[6,12],61:[6,12],62:[6,12],
  63:[6,12],64:[6,12],65:[6,12],66:[6,12],67:[6],68:[6,12],69:[6]
};
const expression=[
  [1,0,119],[3,6,123],[5,8,124],[6,12,119],[7,8,123],[8,15,113],
  [9,6,121],[11,6,125],[12,12,119],[13,6,126],[14,15,115],[15,3,119],[16,12,115],
  [17,8,122],[18,12,116],[19,0,104],[19,9,110],[19,15,104],
  [20,4,102],[20,8,107],[20,10,112],[20,13,105],[21,3,109],[21,9,116],[21,15,109],
  [22,4,108],[22,8,114],[22,10,119],[22,14,112],[23,3,114],[23,9,121],[23,15,115],
  [24,4,116],[24,10,121],[24,14,124],[24,16,126],
  [25,6,120],[26,12,110],[27,0,116],[29,6,121],[30,15,114],[31,12,118],[33,6,121],
  [36,12,123],[38,0,125],[40,6,127],[41,12,124],[42,12,112],[43,0,117],
  [45,2,120],[46,12,117],[48,16,122],[50,12,111],[51,0,108],[53,9,112],
  [54,12,107],[55,8,115],[56,12,111],[57,8,114],[58,15,109],[59,6,117],
  [61,6,121],[62,12,114],[63,12,111],[65,6,116],[66,0,112],[67,6,114],
  [68,12,110],[69,12,108],[70,6,106],[71,6,103],[72,0,101],[72,12,96]
];
function automate(p,Project){
  const tick=p.ppq,c=Project.clock(p);
  const delay=(at,ms)=>c.beat(c.seconds(at)+ms/1000);
  const starts=new Set(p.sections.map(s=>s.start));
  for(const t of p.tracks){
    const send=(number,value,at)=>t.events.push({type:'cc',beat:Math.round(at*tick)/tick,number,value});
    send(7,123,0);send(10,t.channel===0?66:61,0);
    for(const [bar,value] of [[1,65],[5,47],[15,54],[19,36],[25,61],[27,45],[37,35],[43,49],[51,65],[55,42],[66,60]])send(91,value,beat(bar));
    // TimGM uses one piano layer. Shape the hammer colour on each hand
    // independently, reopening the upper register for the distant 8va.
    for(const [bar,r,l] of [[1,58,54],[3,61,57],[5,60,55],[9,61,55],[13,64,58],
      [15,61,52],[19,60,54],[23,63,57],[25,62,55],[27,58,51],[29,61,55],
      [31,59,53],[33,61,55],[37,65,58],[41,64,60],[43,57,50],[47,60,54],
      [49,62,56],[51,62,52],[55,60,54],[59,57,52],[63,55,50],[66,57,53],[69,60,54],[71,62,56]]){
      send(74,t.channel===0?r:l,beat(bar));
    }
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
      const changes=pedalChanges[bar]??(bar>=27&&bar<=41?[6,12]:[]);
      for(const x of [bar===1?2:0,...changes]){
        const at=beat(bar,x);
        const flow=bar>=27&&bar<=42,repeat=bar>=15&&bar<=24;
        // Change after the new bass in the flowing passage, but leave a
        // clean gap for repeated chords, close cadences and clip edits.
        const lift=starts.has(at)?-33:flow?(x===6?19:8):repeat?-45:x===12?-17:-8;
        if(bar!==1)send(64,0,delay(at,lift));
        send(64,127,delay(at,flow?63:repeat?49:71));
      }
    }
    // Catch only the bass before the hands move. Brief damper changes
    // can then separate the repeated chords without thinning the octave.
    if(t.channel===1){
      for(const bar of [15,17,19,20,21,22,23,24,41,56,58,60,61,62,64,65]){
        send(66,127,delay(beat(bar),78));
        send(66,0,delay(beat(bar,bar===41?17:12),-82));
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
  perform(p,Project);
  automate(p,Project);
  Project.events.compile(p);
  return p;
}
module.exports={title,create};
