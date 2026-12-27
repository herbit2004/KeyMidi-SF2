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
  L(8,0,12,'F3+Ab3 Eb3:3 Ab2:5'); L(8,12,6,'Gb3'); r(8,0,12,'Bb3 Ab3:6'); R(8,2,2,'Db4 Eb4 Db4:6 C4:6');

  B(9,0,2,'Db2'); L(9,2,2,'F3+Ab3 F4+Ab4:14'); R(9,6,6,'F5+Ab5 Db5+F5:8');
  for(const bar of [10,12]){
    B(bar,0,12,'Gb2+Db3'); L(bar,2,16,'Db3+Gb3+Bb3+Db4'); r(bar,2,16,'Gb4+Bb4');
    R(bar,2,2,bar===10?'Eb5 F5 Eb5:14':'Eb5 F5 Eb5:6 Db5:8');
  }
  B(11,0,12,'F2+Db3'); L(11,2,6,'F3+Ab3:4 Db4+F4 Ab3+Db4');
  r(11,2,4,'Ab4'); R(11,2,2,'Db4+Db5 Eb4+Eb5 Ab4+Db5+Ab5:6 F5:8'); r(11,12,6,'F4+Db5');
  B(13,0,18,'Ab2'); L(13,2,4,'F3+Cb4 Cb4+Db4+F4:8'); r(13,2,4,'Ab4 F5:12');
  R(13,2,2,'Db4+Db5 Eb4+Eb5 Bb4+Bb5:3 Ab4+Ab5:6 F5:5'); r(13,15,3,'F4');
  // The tie on the bass in Schirmer p. 16 keeps the B-flat under both duplets.
  B(14,0,18,'Bb2'); L(14,2,16,'F3+Bb3'); L(14,2,7,'Eb4 Db4:9');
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
  R(18,8.72,.22,'Eb6'); // short grace leading directly into the duplet
  L(18,0,2,'Db4+Gb4+Bb4 Eb4+Gb4+Bb4 Db4+Gb4+Bb4 C4+Gb4+Bb4:3 Db4+Gb4+Bb4:3 Bb3+Eb4+Gb4:6');

  B(19,0,12,'Ab1+Ab2');
  R(19,3,3,'Gb4+Gb5 Ab4+Eb5+Ab5 C5+C6 Bb4+Gb5+Bb5 Gb4+Gb5');
  L(19,3,3,'Gb3 Ab3 C4 Bb3 Gb3'); L(19,6,6,'C4+Eb4 Eb4+Gb4');
  B(20,0,12,'A1+A2');
  R(20,2,2,'Gb4+C5+Eb5+Gb5 Gb4+C5+Eb5+Gb5 Gb4+C5+Eb5+Gb5 Gb4+C5+Eb5+Gb5 Ab4+C5+Eb5+Ab5 Gb4+C5+Eb5+Gb5:6');
  L(20,2,2,'Gb3+C4+Eb4 Gb3+C4+Eb4 Gb3+C4+Eb4 Gb3+C4+Eb4 Ab3+C4+Eb4 Gb3+C4+Eb4:6');
  B(21,0,12,'Bb1+Bb2');
  R(21,3,3,'Gb4+Gb5 Ab4+Ab5 Db5+Db6 Bb4+Bb5 Gb4+Gb5'); r(21,3,6,'Db5 -:3 Gb5:6');
  L(21,3,3,'Gb3 Ab3 Db4 Bb3 Gb3'); L(21,3,6,'Bb3+Db4 -:3 Db4+Gb4:6');
  B(22,0,12,'C2+C3');
  R(22,2,2,'Gb4+Bb4+Eb5+Gb5 Gb4+Bb4+Eb5+Gb5 Gb4+Bb4+Eb5+Gb5 Gb4+Bb4+Eb5+Gb5 Ab4+C5+F5+Ab5 Gb4+Bb4+Eb5+Gb5:6');
  L(22,2,2,'Gb3+Bb3+Eb4 Gb3+Bb3+Eb4 Gb3+Bb3+Eb4 Gb3+Bb3+Eb4 Ab3+C4+F4 Gb3+Bb3+Eb4:6');
  B(23,0,12,'Db2+Db3');
  R(23,3,3,'Gb4+Gb5 Ab4+Ab5 Eb5+Eb6 Db5+Db6 Bb4+Bb5'); r(23,3,6,'Bb4+Db5 -:3 Gb5+Bb5:6');
  L(23,3,3,'Gb3 Ab3 Eb4 Db4 Bb3'); L(23,3,6,'Bb3+Db4 -:3 Gb4+Bb4:6');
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
    figure(bar,'Ab2 Eb3 Gb3 Bb3 C4 Gb4 Gb2 Db3 Gb3 Bb3 Db4 Gb4 F2 C3 F3 Ab3 C4:2');
  }
  R(33,0,3,'Gb5:9 F5 D5 Eb5');
  r(33,7,1,'Gb4 Bb4 - Gb4 Bb4 - Gb4 Bb4 - Gb4 Bb4');
  figure(33,'Eb2 Bb2 Eb3 Gb3 Bb3 Eb4'); L(33,6,3,'Gb4 F4 D4 Eb4');
  R(34,0,12,'Bb5 Ab5:6'); B(34,12,6,'Ab3');
  figure(34,'D4 Gb4 Bb4 Bb4 Gb5 Bb5 Eb4 Gb4 Bb4 Bb4 Gb5 Bb5');
  l(34,12,1,'C4 E4 Ab4 C5 E5 Ab5');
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
  figure(38,'G#4 A4 C#5 G#5 C#6 A5 F#4 A4 C#5 F#5 C#6 A5');
  l(38,12,1,'F#4 A4 C#5 F#5 C#6 A5');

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
  B(58,0,12,'F3'); l(58,1,1,'Ab3 Bb3 Db4 F4 Ab4'); L(58,12,3,'Eb3 Ab2'); L(58,12,6,'Gb3+C4');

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

// One timing map for the whole piano. Each pair is a sixteenth-note
// position and the quarter-note tempo there. Put a turn in the curve
// where the line changes direction. A tied note is time to breathe,
// without subdividing the silence into a series of local speed changes.
const tempo={
  // The first D-flat/F needs room before the next left-hand attack.
  // Shape the bass and both neighbours as one quick gesture, settling
  // on E-flat. Let the third bar come sooner, then broaden the fourth.
  1:[0,66, 2,56, 4,61, 8,80, 10,71, 12,46, 15,38, 17,45],
  2:[0,80, 3,101, 5,88, 7,60, 13,82, 16,70],
  3:[0,96, 4,116, 6,103, 9,65, 11,58, 15,46, 17,54],
  4:[0,72, 3,84, 5,74, 7,54, 13,64, 16,53],
  // Two slurs of two bars. The second turns through the same shape
  // lower down. Lean on the fourth moving eighth in each slur, then
  // join the resolving neighbours. The bass duplet leads into bar 9.
  5:[0,70, 4,89, 6,83, 8,61, 12,92, 14,97, 17,68],
  6:[0,88, 3,107, 5,97, 7,63, 11,71, 14,56, 17,69],
  7:[0,91, 5,105, 8,75, 12,104, 14,109, 17,89],
  8:[0,85, 3,89, 6,64, 10,66, 12,48, 15,41, 17,49],
  // The bass starts the next ascent. Give the returning D-flat/F
  // space before the short answer. Widen again at the B-flat in 13.
  9:[0,80, 3,94, 6,62, 9,76, 12,55, 15,49, 17,65],
  10:[0,92, 3,112, 5,98, 7,68, 12,83, 16,70],
  11:[0,81, 3,90, 6,61, 9,77, 12,67, 15,60, 17,82],
  12:[0,104, 3,121, 5,108, 7,75, 10,87, 13,69, 16,80],
  13:[0,89, 3,105, 6,52, 9,60, 12,78, 15,67, 17,72],
  14:[0,76, 3,84, 5,77, 7,66, 10,56, 14,49, 17,43],
  // Tempo rubato. The first repeated E-flats sweep into the D-flats
  // across the bar. The second rise reaches G-flat and comes to rest
  // with the small upper grace note.
  15:[0,47, 3,62, 6,54, 8,58, 12,80, 16,92],
  16:[1,93, 5,82, 9,60, 12,48, 16,53],
  17:[0,64, 3,71, 6,58, 8,62, 12,92, 16,101],
  18:[1,104, 4,91, 7,66, 9,56, 12,43, 16,50],
  // The ascending bass octaves lead three successive questions and
  // replies. Each new octave picks up a little sooner. Keep the local
  // rise and fall but save the breath for the arpeggio in bar 25.
  19:[0,54, 5,78, 9,54, 15,72],
  20:[1,54, 5,80, 8,94, 11,69, 13,60],
  21:[0,64, 5,87, 9,61, 15,80],
  22:[1,68, 5,87, 8,100, 11,76, 13,69],
  23:[0,75, 5,99, 9,69, 15,91],
  24:[1,84, 6,103, 10,91, 14,111, 16,96, 17,75],
  // Four arpeggiated chords form one diminuendo. Let the last octave
  // tip the weight into the opening bass of Un poco mosso.
  25:[0,48, 8,73, 12,59, 16,68],
  26:[0,55, 7,68, 12,51, 17,34],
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
  // A tempo I. The opening returns ppp, one octave higher, after the
  // left-hand sweep. Keep the two-bar slurs in motion with a smaller
  // difference between turns, saving the extra time for 58 and the
  // C-flat under the melody in 59. Only the last answer dies away.
  51:[0,76, 2,75, 6,55, 9,80, 12,67, 15,60, 17,74],
  52:[0,87, 3,100, 5,96, 8,76, 14,87],
  53:[1,99, 5,112, 9,69, 12,63, 15,72],
  54:[1,83, 4,89, 7,60, 12,76, 16,71],
  55:[0,85, 4,99, 8,70, 14,104, 17,95],
  56:[1,100, 5,109, 8,81, 14,64, 17,84],
  57:[0,92, 4,109, 8,80, 13,111, 17,90],
  58:[1,83, 4,90, 7,68, 12,59, 15,45, 17,50],
  59:[0,79, 3,99, 6,46, 9,54, 12,69, 16,61],
  60:[0,81, 3,92, 6,78, 12,93, 16,81],
  61:[0,94, 4,105, 6,75, 9,86, 12,76, 15,69, 17,91],
  62:[0,97, 4,107, 7,77, 10,85, 14,62],
  63:[0,72, 4,84, 7,68, 11,76, 15,69],
  64:[0,95, 4,112, 7,86, 10,91, 13,71, 16,75],
  65:[0,78, 4,86, 7,60, 10,62, 13,48, 17,37],
  // Morendo. Through two final arches, let the long notes draw out
  // the ascent to the written last rest.
  66:[0,55, 6,79, 10,86, 15,77],
  67:[1,76, 6,59, 10,65, 12,54, 16,63],
  68:[0,66, 7,91, 14,80],
  69:[0,77, 6,56, 9,64, 12,51, 16,55],
  70:[0,52, 5,65, 9,55, 12,46, 17,52],
  71:[0,49, 5,73, 9,62, 12,52, 16,39, 17,30],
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

// Soprano touch, in score order. The upper neighbour leads to the
// softer note it resolves to. On the first page, reserve the brightest
// tone for the B-flat in 13. Let the 8va in the reprise ring quietly.
const song={
  1:[63,60],2:[49,55,51],3:[48,54,55,65,56],4:[44,50,47],
  5:[49,55,56,66,56,51,54,46],6:[50,57,51,46],
  7:[48,55,53,61,52,47,49,44],8:[46,51,47,42],
  9:[66,59],10:[50,57,52],11:[53,62,69,59],12:[52,61,54,49],
  13:[57,67,75,67,58],14:[54,60,54,49,42],
  15:[71,62,51,56,51,46],16:[52,56,47,51,61,44],
  17:[68,75,68,59,65,57],18:[55,61,55,51,39,61,44],
  19:[59,66,71,61,48],20:[59,48,52,55,72,51],
  21:[62,69,77,67,54],22:[64,52,57,62,77,56],
  23:[68,77,88,77,64],24:[69,62,67,70,80,71,81,90],
  25:[89,74],26:[62,50],
  27:[69,74,83],28:[63,67,49],29:[71,78,86,62,71],30:[79,63,51,61],
  31:[62,67,79],32:[71,75,85],33:[79,70,64,74],34:[85,69],
  35:[73,80,88],36:[72,81,65],37:[85,72,89,78,94,81],38:[97,88],
  39:[92,95,99],40:[88,95,101],41:[104,94,88,95,97,85,79],
  42:[86,78,74,80,72,69,61,58],43:[64,62,71],44:[60,65,75],
  45:[47,79,68,71,62],46:[67,75,66,70,59],47:[71,70,77],48:[69,74,80],
  49:[82],50:[72,65],
  51:[56,52],52:[44,51,48],53:[46,55,54,62,51],54:[44,51,43],
  55:[51,57,54,65,55,50,54,48],56:[51,56,50,47],
  57:[49,55,52,61,51,46,50,45],58:[47,54,48,44],
  59:[63,56],60:[49,56,51],61:[53,62,70,55],62:[50,59,52,48],
  63:[53,61,68,53],64:[57,65,70,55],65:[58,63,72,54],
  67:[62,58],69:[58,53],70:[55,49,48],71:[53],72:[41]
};

// Touch on the passing sixteenths, the repeated chords, and the lower
// voices, indexed by their exact place in the shared tempo map.
const figures={
  27:[48,37,33,32,29,26, 38,31,28,30,33,37, 44,38,32,29,26,23],
  28:[41,34,30,34,37,33, 36,28,25,29,28,26, 40,35,31,26,0,23],
  29:[49,37,33,36,41,44, 51,42,36,33,30,28, 40,36,33,29,32,26],
  30:[48,40,37,33,37,42, 47,39,34,30,28,26, 37,31,34,30,25,23],
  31:[45,38,33,35,32,30, 40,33,30,31,33,38, 43,37,34,31,26,0],
  32:[44,36,33,36,40,34, 42,35,30,29,32,35, 48,42,38,35,33,0],
  33:[50,43,36,38,41,46, 57,40,36,52,39,34, 51,40,37,55,40,36],
  34:[48,40,35,32,35,37, 42,35,31,27,29,33, 47,43,40,36,37,32],
  35:[50,42,38,41,39,35, 46,39,32,35,39,43, 52,45,40,36,33,37],
  36:[48,40,37,39,41,42, 50,43,39,37,38,41, 54,47,40,36,0,41],
  37:[56,48,43,47,0,46, 60,52,47,53,0,51, 66,56,51,58,0,54],
  38:[57,47,42,45,39,36, 51,41,37,41,36,33, 49,42,37,38,35,32],
  39:[52,44,41,45,39,36, 54,48,42,46,43,38, 58,52,47,50,0,45],
  40:[61,51,46,42,48,43, 54,47,43,47,49,47, 64,55,52,56,50,46],
  41:[69,54,50,49,53,58, 63,64,56,51,46,43, 50,46,42,38,36,33],
  42:[59,46,43,46,48,51, 56,50,43,39,35,33, 43,36,33,31,27,25],
  43:[43,29,33,27,31,24, 36,27,30,26,31,27, 40,29,32,25,30,24],
  44:[38,28,31,25,29,24, 34,27,32,25,31,28, 41,32,35,31,34,29],
  45:[42,34,40,29,33,30, 45,35,37,44,39,32, 40,33,31,30,26,24],
  46:[40,32,38,28,32,29, 44,37,36,41,33,31, 37,30,34,28,30,23],
  47:[0,39,35,45,34,30, 0,37,32,42,33,29, 0,41,37,43,38,31],
  48:[0,37,34,42,31,28, 0,39,35,46,37,33, 0,46,42,47,40,33],
  49:[55,41,39,45,39,35, 48,41,38,43,36,31, 44,39,37,40,34,30],
  50:[46,39,36,41,33,30, 43,36,33,36,31,29, 39,32,28,30,26,23],
  51:[48,42,37,32,28,25, 0,0,0,0,0,0, 33],
  52:[44,36,32,34,31,25, 0,0,0,0,0,0, 32],
  53:[45,40,36,30,32,26, 0,0,0,0,0,0, 34],
  54:[44,37,31,33,27,25, 0,0,0,0,0,0, 31],
  55:[50,39,34,41,37,33],
  56:[47,41,39,35,30,27],
  57:[46,37,34,40,35,30],
  58:[43,36,32,36,30,27],
  66:[43,35,32,33,39,43, 41,32,28,34,39,46, 36,30,28,29,32,36],
  67:[40,33,30,33,37,41, 48,42,34,36,30,29, 39],
  68:[39,32,31,34,39,45, 37,29,27,31,36,43, 34,28,27,28,32,35],
  69:[39,33,29,35,37,41, 45,39,36,33,29,26],
  70:[40,36,33,31,27,24, 0,0,0,0,0,0, 44],
  71:[43,36,33,36,37,36, 40,0,38,0,36,0, 34,0,31,0,28]
};
const chords={
  15:{3:43, 8:40, 10:32, 12:37, 14:35, 16:31},
  16:{0:37, 2:38, 4:32, 6:35, 9:40, 12:33},
  17:{3:44, 8:47, 10:39, 12:35, 14:39, 16:35},
  18:{0:39, 2:43, 4:36, 6:31, 9:40, 12:33},
  19:{3:40, 6:44, 9:49, 12:38, 15:31},
  20:{2:39, 4:29, 6:34, 8:37, 10:47, 12:33},
  21:{3:42, 6:46, 9:52, 12:42, 15:33},
  22:{2:43, 4:32, 6:37, 8:41, 10:52, 12:39},
  23:{3:48, 6:53, 9:59, 12:53, 15:41},
  24:{2:46, 4:37, 6:43, 8:46, 10:53, 12:42, 14:51, 16:60}
};
const lower={
  1:38,2:34,3:35,4:33,5:37,6:35,7:36,8:33,9:38,10:36,11:41,12:36,13:46,14:36,
  25:57,26:49,47:58,48:59,55:42,56:46,57:40,58:39,59:43,60:41,61:50,62:42,64:40,65:46,72:35
};
const roots={
  9:41,10:39,11:44,12:37,13:48,14:38,15:41,17:42,19:43,20:41,21:46,22:48,23:52,24:59,
  47:55,48:52,59:45,60:44,61:47,62:42,63:45,64:43,65:47
};
const inside={
  3:33,5:33,6:31,7:33,8:31,10:35,11:36,12:33,13:40,14:35,17:40,21:43,23:51,
  27:48,30:53,31:45,32:47,42:50,43:52,44:48,45:50,46:48,55:45,56:41,57:43,60:40,
  61:43,62:40,63:35,64:39,65:38,67:45,69:47,70:44
};
// Printed arpeggios: the fingers bunch in the middle of a turn and take
// longer to place the final note. Delays are measured from the bass.
const rolls={
  25:{0:[0,49,81,108,137,179,231],12:[0,31,50,74,91,120,149,192]},
  26:{0:[0,40,74,92,110,141,183,239],12:[0,52,89,107,139,178,253]},
  55:{12:[0,27,39,54,73]},57:{12:[0,20,29,45]},
  72:{0:[0,54,90,120,147,184,235,315]}
};

function interpret(a,lead){
  const {bar,at,part}=a;
  if(part==='R')return lead;
  const fig=figures[bar];
  if(fig?.[at] && !(part==='r'&&[27,30,42,43,44,45,46,67,69,70].includes(bar))){
    const weight=part==='B'&&bar===34&&at===12&&a.keys[0]===48?-6:0;
    return fig[at]+weight;
  }
  if(part==='B')return roots[bar];
  if(part==='L'){
    // Bring out the C-flat which changes the colour of the second return.
    if(bar===59&&at===6)return 55;
    if((bar===8||bar===58)&&at===12&&a.keys.length===1&&a.keys[0]<=51)return lower[bar]-4;
    return chords[bar]?.[at]??lower[bar];
  }
  if(part==='r'){
    if((bar===5||bar===6) && at===12)return inside[bar]-8;
    if(bar===30)return {8:61,10:51,12:57,15:45}[at];
    if(bar===43||bar===44)return {0:46,4:51,6:56,10:51,12:43,16:43}[at];
    if(bar===45||bar===46)return {6:46,8:49,10:53,12:47,14:50,16:42}[at];
    return inside[bar];
  }
}

// TimGM's piano decays steeply after the hammer attack. For the sustained
// right-hand notes save some expression headroom at the attack and return
// it gradually as the sample dies. No added notes or onsets on a tie.
// Each span ends with the next right-hand attack, beyond the bar where tied.
const rings=[
  [1,4,12,100,80,113],[1,12,20,100,72,126],[2,6,20,100,72,127],
  [3,9,15,103,82,117],[4,6,20,103,76,126],
  [9,12,20,102,77,125],[10,6,20,102,75,126],
  [51,6,12,91,77,103],[51,12,20,91,73,116],[52,6,20,91,72,117],
  [53,9,15,94,78,111],[54,6,18,90,73,116],
  [59,12,20,98,76,122],[60,6,20,98,74,124]
];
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
    const tone=interpret(a,song[bar]?.[count]);
    const ring=lead&&rings.find(([b,x])=>b===bar&&x===at);
    if(!tone)throw Error('Missing touch at '+bar+' / '+part+' / '+at);
    if(lead)pointers.set(bar,count+1);
    for(const [index,midiNote] of keys.entries()){
      const top=index===keys.length-1;
      // Only the written arpeggios spread. The two hands and inner
      // parts otherwise strike on exactly the same score position.
      const ms=roll&&(!right||bar===25||bar===26||bar===72)
        ?roll[index+(right?roll.length-keys.length:0)]:0;
      const start=ms?slot(point,ms):Math.round(point*ticks);
      // Voice the two outer lines of octaves differently from close
      // harmony. Keep the lower notes soft enough to hear the cantabile.
      const drop=lead?(keys.length===2?15:index===0?16:25):index===0?4:8;
      let velocity=top?tone:tone-drop;
      if(lead&&!top&&(bar<=4||bar>=9&&bar<=14||bar>=51&&bar<=62))velocity-=3;
      if(!lead&&bar>=51&&bar<=62)velocity-=3;
      if(!lead&&part==='L'&&bar===7&&midiNote===58)velocity-=6;
      if(lead&&!top&&bar>=15&&bar<=24)velocity-=4;
      if(!lead&&bar===34&&at===12&&midiNote===48)velocity-=3;
      if(ring)velocity*=ring[3]/ring[4];
      velocity=Math.max(20,Math.round(velocity));
      const tied=d>18-at||bar===41&&part==='B'||bar===63&&part==='B';
      const falling=at>=12&&[8,14,16,18,26,30,42,50,54,58,62,65].includes(bar);
      const figureBass=part==='B'&&((bar>=9&&bar<=24)||(bar>=27&&bar<=40)||(bar>=59&&bar!==63));
      // Sounding durations continue under the pedal; finger lengths encode
      // a different touch for the connecting line, replies and releases.
      const sharedStem=part==='B'&&at===12&&(bar===34||bar===38);
      const length=sharedStem?d:figureBass?Math.min(d,bar>=15&&bar<=24?1.44:2.2):d;
      const passing=lead&&fingerStarts.has(bar)&&at<6;
      const heldInside=part==='L'&&at===12&&(bar===8||bar===58)&&d===6;
      const finger=(tied||heldInside)?.989:roll?.977:passing?1.025:falling?.89:
        d<=1?Math.min(1.12,.58+(velocity-24)*.012):
        d>=6?lead?.98:.93:
        part==='l'&&(bar===31||bar===32)&&at===16?.965:
        lead?Math.min(1.04,.82+(velocity-50)*.006):
        Math.min(.94,.57+(velocity-30)*.011);
      // All eight fingers leave the last rolled chord before the same
      // damper lift. Its upper keys must not spill into the final rest.
      let end=slot(point+length*finger/4,bar===72?0:ms*.37);
      // The damper or sostenuto takes these tones before the hand jumps.
      // Releasing the key must not end a written tie in the sounding part.
      if(part==='r' && bar===17 && !at)end=slot(beat(17,2),-65);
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
// At the first D-flat/F change the pedal, keeping the left hand down.
// On later turns hold the lower dyad by hand or catch the low bass
// with sostenuto. Pedal only the resolution of the neighbour tones.
const fingerStarts=new Set([2,3,4,5,6,7,8,10,11,12,13,14,60,61,62]);
const pedalChanges={
  1:[12],2:[6],3:[6],4:[6],5:[6,12],6:[6,12],7:[6,12],8:[6,12],
  10:[6,12],11:[6,12],12:[6,12],13:[6,9,15],14:[6,9,12],
  15:[8,12,14],16:[2,6,9,12],17:[8,10,12,14,16],18:[6,9,12],
  19:[6,9,12,15],20:[6,10,12],21:[9,12,15],22:[6,10,12],23:[9,12,15],24:[6,10,12,14],
  25:[12],26:[12],29:[12],30:[12],33:[6,9,12,15],38:[5,12],39:[6,12],41:[6,9,12,16],42:[6,8,10,12,14,16],
  43:[6,12],44:[6,12],45:[6,12],46:[6,12],47:[6,12],48:[6,12],
  49:[6,12],50:[6,12],51:[12],52:[2,4,6,12],53:[2,4,6,12],54:[2,4,6,12],
  55:[6,12],56:[2,4,6,12],57:[4,6,12],58:[4,6,12],60:[6,12],61:[6,12],62:[6,12],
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
    for(const [bar,r,l] of [[1,53,49],[3,57,51],[5,58,51],[9,60,52],[13,63,56],
      [15,61,52],[19,60,54],[23,63,57],[25,62,55],[27,58,51],[29,61,55],
      [31,59,53],[33,61,55],[37,65,58],[41,64,60],[43,57,50],[47,60,54],
      [49,62,56],[51,57,52],[55,59,54],[59,57,52],[63,55,50],[66,57,54],[69,56,55],[71,54,51],[72,51,49]]){
      send(74,t.channel===0?r:l,beat(bar));
    }
    for(const [bar,at,value] of expression)send(11,Math.round(value*.84),beat(bar,at));
    if(t.channel===0)for(const [bar,at,next,restore,attack,peak] of rings){
      const start=beat(bar,at),end=beat(bar,next);
      const duration=c.seconds(end)-c.seconds(start);
      send(11,attack,start);
      for(let j=1;j<=20;j++){
        const u=j/20;
        const elapsed=.085+(duration-.16)*u;
        const mix=1-(1-u)**2;
        send(11,Math.round(attack+(peak-attack)*mix),delay(start,elapsed*1000));
      }
      if(!rings.some(([b,x])=>beat(b,x)===end))send(11,restore,end);
    }
    for(const [bar,value] of [[1,127],[19,0],[43,127],[73,0]])send(67,value,beat(bar));
    for(let bar=1;bar<=72;bar++){
      const dry=fingerStarts.has(bar);
      const changes=pedalChanges[bar]??(bar>=27&&bar<=41?[6,12]:[]);
      for(const x of [0,...changes]){
        const at=beat(bar,x);
        const flow=bar>=27&&bar<=42,repeat=bar>=15&&bar<=24;
        // Change after the new bass in the flowing passage, but leave a
        // clean gap for repeated chords, close cadences and clip edits.
        const lift=starts.has(at)?-33:flow?(x===6?19:8):repeat?-45:x===12?-17:-8;
        if(at===0){ send(64,127,0); continue; }
        if(!dry||x!==6)send(64,0,delay(at,lift));
        // The upper F-sharp at 38 lasts one sixteenth over the longer
        // E-sharp. Catch the following A after the F-sharp has gone.
        if(!dry||x)send(64,127,bar===38&&x===12?delay(beat(38,13),18):delay(at,flow?63:repeat?49:71));
      }
    }
    // Catch only the bass before the hands move. Brief damper changes
    // can then separate the passing notes and repeated chords while
    // respecting the bass held for two pulses or, in bars 13–14, all three.
    if(t.channel===1){
      for(const bar of [10,11,12,13,14,15,17,19,20,21,22,23,24,41,52,53,54,56,58,60,61,62,64,65]){
        send(66,127,delay(beat(bar),78));
        send(66,0,delay(beat(bar,bar===13||bar===14?18:bar===41?17:12),-82));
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
module.exports={title,create,notation};
