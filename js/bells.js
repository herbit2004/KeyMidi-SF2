'use strict';

// Letters in Snow. The eight-bar refrain follows J. Pierpont, Jingle Bells,
// arr. G. W. Bemis, Oliver Ditson, 1888, printed p. 109. See THIRD_PARTY.md
// for the Hawaii archive scan. The introduction, solos, minor answer,
// accompaniment and four-bar coda are original to this arrangement.
const score=require('../tools/phrasing.cjs');
const title='夜雪来信';
const form=[
  [1,'雪夜前奏'],[5,'钢琴主题'],[13,'颤音琴接唱'],[21,'单簧管即兴'],
  [37,'爵士吉他独奏'],[53,'颤音琴过门'],[57,'钢琴独奏'],[73,'低音提琴独奏'],
  [89,'贝斯与刷鼓'],[105,'单簧管与吉他接力'],[113,'合奏再现'],[121,'雪后尾声']
];
const tempos=[
  [1,96,8],[2,100],[2,106,8],[3,112],[4,118],[5,123],
  [21,126],[37,127],[53,125],[57,128],[73,124],[105,129],
  [121,120],[122,109],[122,99,8],[123,90],[123,79,8],[124,72],[124,61,8]
];

// Eighth-note positions throughout. One shared pulse for all six chairs.
// The offbeat is at 5/8 of the quarter. Written triplets stay even.
// Durations extend to the next written subdivision, then the player
// releases according to articulation. No humanize pass or random offsets.
const triplet=2/3;
const step=e=>e*2+(e%2===1?.5:0);
function player({note},t){
  const wind=t.channel===0,fretted=t.channel===1;
  return (bar,rows,grid=step)=>{
    for(const [pos,pitch,len,v,art,gate] of rows){
      const x=grid(pos),span=grid(pos+len)-x;
      const tied=art==='tie',short=art==='dot';
      const ratio=gate??(tied?.984:short?(wind?.65:fretted?.46:.55):
        wind?.97:fretted?(len>=2?.87:.935):
        t.channel===4?(len===2?.85:.91):len>=2?.91:.86);
      const d=span*ratio;
      const keys=Array.isArray(pitch)?pitch:[pitch];
      keys.forEach((key,i)=>{
        const n=note(t,bar,x,key,d,v-5*(keys.length-i-1),tied||short?null:art);
        n.release=short?69:tied?28:46;
      });
    }
  };
}

// Breath belongs to a line, not a gain swell on every held note.
// Points follow the clarinet's tongue, air and space between answers.
function air({envelope},reed){
  const shape=(bar,rows)=>envelope(reed,11,bar,rows.map(([e,w])=>[step(e),w]));
  shape(21,[[1,99],[2,123],[4,111],[6,120],[8,125],[9,113],[10,91],[11,64]]);
  shape(22,[[5,97],[7,118],[9,115],[12,126],[14,111],[16,117],[18,110],[20,119],[21,98],[22,65]]);
  shape(25,[[0,91],[1,107],[3,98],[5,126],[8,117],[9,123],[11,112],[14,97],[16,112],
    [18,126],[21,112],[23,96],[24,107],[28,122],[30,101],[31,68]]);
  shape(29,[[1,90],[3,113],[6,120],[8,127],[10,119],[13,108],[14,74],[15,97],
    [16,113],[18,107],[21,124],[23,104],[24,115],[26,109],[27.5,70]]);
  shape(33,[[0,100],[2,113],[4,107],[6,126],[8,117],[10,111],[12,122],[14,99],[15,72]]);
  shape(35,[[1,89],[3,112],[4,126],[6,112],[8,124],[10,107],[12,87],[13,55]]);

  shape(105,[[0,111],[2,123],[4,112],[5,80],[6,123],[8,108],[10,115],[12,127],[14,112],[16,69]]);
  shape(109,[[0,99],[1,121],[2,113],[4,78],[8,108],[9,123],[12,84]]);
  shape(111,[[0,109],[2,122],[4,115],[6,124],[8,127],[9.9,100],[10.5,72],[14,99],[15,114],[15.8,118]]);
}

// Cold open on two ringing mallets. Let the bass enter a bar later
// on a long F. The ninth of the coming tonic hangs over the changing
// harmony. The piano resolves the suspension as the tune starts.
function introduction({v,p}){
  v(1,[[0,77,6,71,'tie'],[2,84,6,68,'tie']]);
  p(1,[[5,67,3,65]]);
  v(2,[[0,79,4,71],[4,82,3,68]]);
  p(2,[[2,65,2,66],[5,62,2,60]]);
  v(3,[[0,78,5,69,'tie'],[5,72,2,67]]);
  p(3,[[3,65,1,64],[4,66,2,72]]);
  v(4,[[0,77,3,74],[3,[69,75],2,70]]);
}

// One tune, three statements. Keep the dotted eighth and sixteenth
// on "all the" and "fun it", and the two short notes in "in a".
// Swing ordinary eighths, but let the written sixteenths speak evenly.
// This is the plain statement. The other two are written out separately.
function refrain(play){
  const straight=e=>e*2;
  const lead=(i,rows,grid)=>play(5+i,rows,grid);
  for(const i of [0,4]){
    const high=i?4:0;
    lead(i,[[0,74,1,94,'dot'],[1,74,1,79,'dot'],[2,74,2,102+high,null,.81],
      [4,74,1,89,'dot'],[5,74,1,76,'dot'],[6,74,2,97+high,null,.85]]);
    lead(i+1,[[0,74,1,89,'tie'],[1,77,1,102],[2,70,1.5,87,'tie'],[3.5,72,.5,80,'tie'],
      [4,74,3,99+high,null,.89]]);
    lead(i+2,[[0,75,1,95],[1,75,1,80,'dot'],[2,75,1.5,98],[3.5,75,.5,75,'dot'],
      [4,75,1,91,'tie'],[5,74,1,83]]);
    lead(i+2,[[6,74,1,91],[7,74,.5,73],[7.5,74,.5,82]],straight);
    if(!i)lead(3,[[0,74,1,92],[1,72,1,82,'dot'],[2,72,1,89],[3,70,1,78,'tie'],
      [4,72,1,86],[5,77,3,101,null,.92]]);
    else lead(7,[[0,77,1,99],[1,77,1,83,'dot'],[2,75,1,94],[3,72,1,82,'tie'],
      [4,70,3,103,null,.88]]);
  }
}

function heads({p,v,s}){
  // Piano trio. The single bell in the last rest is a handoff.
  refrain(p);
  v(12,[[7,74,1,67]]);

  // Let the tune ring in the right mallet and use the left for two
  // replies. A late entry and an anticipation belong to the lead alone.
  const ring=(b,rows,grid)=>v(b,rows.map(([x,k,d,w,a,g])=>
    [x,k,d,w,a,g??(d>=2?.977:a==='dot'?.42:.93)]),grid);
  ring(13,[[0,74,1,93,'dot'],[1,74,1,76,'dot'],[2,74,2,101],
    [4.25,74,1,85,'dot'],[5.25,74,.75,74,'dot'],[6,74,2,95]]);
  ring(14,[[0,74,1,88],[1,77,1,99],[2,70,1.5,85],[3.5,72,.5,76],[4,74,3.75,96]]);
  // A low, descending answer under D. Keep the first pair legato.
  ring(14,[[5,70,1.5,77],[6.5,67,1.5,70]]);
  ring(15,[[0,75,1,90],[1,75,1,77,'dot'],[2,75,1.5,98],[3.5,75,.5,72,'dot'],
    [4,75,1,91],[5,74,1,79]]);
  ring(15,[[6,74,1,89],[7,74,.5,60],[7.5,74,.5,72]],e=>2*e);
  // Leave space after the leap. The lower voice slips into A under
  // the ringing F and stays there into the first D of the next line.
  ring(16,[[0,74,1,91],[1,72,1,77,'dot'],[2,72,1,89],[3,70,1,76],[4,72,1,84],
    [5,77,3,99,'tie']]);
  s(16,[[7,57,3,73,'fret']]);
  ring(17,[[.25,74,.75,89,'dot'],[1,74,1,72,'dot'],[2,74,1.75,102],[3.75,74,1,88,'dot'],
    [5,74,1,72,'dot'],[6,74,2,101]]);
  s(17,[[4,56,3,74]]);
  ring(18,[[0,74,1,86],[1,77,1,103],[2,70,1.5,83],[3.5,72,.5,77],[4,74,3.75,98]]);
  // Go the other way over G7. The B in the lower voice leads to
  // C under the next E flat. Release the dyad before the repeated note.
  s(18,[[0,55,2,73]]);
  ring(18,[[4,65,2,66],[6,68,1,81],[7,71,1,73]]);
  ring(19,[[0,72,1,77]]);
  ring(19,[[0,75,1,91],[1,75,1,75,'dot'],[2,75,1.5,99],[3.5,75,.5,71,'dot'],
    [4,75,1,93],[5,74,1,82]]);
  ring(19,[[6,74,1,91],[7,74,.5,61],[7.5,74,.5,74]],e=>2*e);
  ring(20,[[0,77,1,98],[1,77,1,80,'dot'],[2,75,1,93],[3,72,1,82],[4,70,1,104,null,.83]]);
  s(20,[[0,60,1,71],[1,60,1,62,'dot'],[2,57,1,69],[3,63,1,64],[4,62,1,86]]);
}

// Piano returns above the guitar after the clarinet's pickup. The guitar
// shadows the dotted rhythm when it moves in octaves. The mallets only
// answer on long notes, saving the high octave for the last cadence.
function outChorus({p,s,v}){
  // Rejoin on the last offbeat of 114. Hold the Cm through beat one
  // without attacking it again. Then give the second four a blues turn.
  p(113,[[0,74,1,99,'dot'],[1,74,1,84,'dot'],[2,74,2,108,null,.81],
    [4,74,1,93,'dot'],[5,74,1,80,'dot'],[6,74,2,103]]);
  p(114,[[0,74,1,94,'tie'],[1,77,1,107],[2,70,1.5,93,'tie'],[3.5,72,.5,85,'tie'],
    [4,74,1,105,null,.78],[7,75,2,104]]);
  p(115,[[1,75,1,82,'dot'],[2,75,1.5,102],[3.5,75,.5,80,'dot'],[4,75,1,96],[5,74,1,87]]);
  p(115,[[6,74,1,97],[7,74,.5,78],[7.5,74,.5,86]],e=>2*e);
  p(116,[[0,74,1,98],[1,72,1,87,'dot'],[2,72,1,95],[3,70,1,83,'tie'],[4,72,1,92],
    [5,77,2.5,103],[7.75,73,.25,64,'tie']]);
  p(117,[[0,74,1,101,'dot'],[1,74,1,84,'dot'],[2,74,2,109],
    [4,74,1,95,'dot'],[5,74,1,82,'dot'],[6,74,2,107]]);
  p(118,[[0,74,1,93],[1,77,1,109],[2,70,1.5,91,'tie'],[3.5,72,.5,84,'tie'],[4,74,3,106]]);
  p(119,[[0,75,1,102],[1,75,1,83,'dot'],[2,75,1.5,99],[3.5,75,.5,91,'dot'],
    [4,75,1,91],[5,74,1,98]]);
  p(119,[[6,74,1,96],[7,74,.5,88],[7.5,74,.5,90]],e=>2*e);
  p(120,[[0,77,1,106],[1,77,1,87,'dot'],[2,75,1,101],[3,72,1,94,'tie'],[4,70,3,109]]);
  s(113,[[0,58,1,94,'dot'],[1,58,1,79,'dot'],[2,58,2,96],[4,60,1,85,'dot'],
    [5,60,1,77,'dot'],[6,60,2,94]]);
  s(114,[[0,62,1,88],[1,65,1,93],[2,58,1.5,80],[3.5,60,.5,84],[4,62,1,93],[7,60,3,94,'fret']]);
  s(115,[[4,60,1,83],[5,58,3,92]]);
  s(116,[[0,58,1,89],[1,57,1,76],[2,57,1,82],[3,55,1,78],[4,57,1,85],[5,60,3,93,'fall']]);
  s(117,[[0,65,1,91,'dot'],[1,65,1,72,'dot'],[2,65,2,96],
    [4,65,1,83,'dot'],[5,65,1,77,'dot'],[6,65,2,93]]);
  s(118,[[0,63,1,85],[1,67,1,92],[2,62,1.5,80],[3.5,63,.5,79],[4,65,3,94]]);
  s(119,[[0,67,1,91],[3.5,67,.5,91],[5,65,1,95],[7.25,65,.5,93]]);
  s(120,[[0,69,1,95],[1,69,1,79,'dot'],[2,67,1,88],[3,63,1,79],[4,62,3,96,'sing']]);
  v(114,[[4,77,1,74],[7,79,2,77]]);
  v(116,[[6,81,1,67],[7,79,1,65]]);
  v(118,[[5,77,1,72],[6,79,1,76],[7,82,1,80]]);
  v(119,[[0,79,1,73],[3.5,79,.5,73],[5,77,1,76],[7.25,77,.5,75]]);
  v(120,[[4,[70,77,86],3,80]]);
}

// The clarinet leads from the refrain to the relative minor. The
// guitar keeps its D as a pivot but displaces the accents over the walk.
function clarinet({m,s,p}){
  const r=triplet;
  // Clarinet. Enter on the offbeat, sing over the bar
  // line, and leave both ends of the blues inflection to the guitar.
  m(21,[[1,74,1,88,'scoop'],[2,77,2,102],[4,70,1,83,'tie'],[5,72,1,91],[6,74,2,98]]);
  m(22,[[0,77,3,100,'fall'],[5,68,1,81],[6,70,1,91],[7,72,2,84,'tie']]);
  s(22,[[3,62,1,73],[4,65,1,81,'dot']]);
  m(23,[[1,75,1,90,'dot'],[2,75,1,79,'dot'],[3,75,2,99],[5,79,1,96],[6,77,2,91]]);
  m(24,[[0,75,r,92],[r,74,r,82],[2*r,72,r,76],[2,70,1,87],[3,66,3,94,'sing']]);
  s(24,[[6,63,1,73],[7,66,1,79]]);
  m(25,[[0,65,2,93,'lip'],[3,68,1,83],[4,69,1,91],[5,70,4,102,'sing']]);
  s(25,[[0,62,2,79]]);
  m(26,[[1,77,1,104],[2,77,1,94,'dot'],[3,75,2,96],[5,72,1,82],[6,70,2,97]]);
  m(27,[[0,69,1,88],[1,72,1,97],[2,75,3,103],[5,74,1,83],[6,72,2,91]]);
  s(27,[[2,60,2,69],[5,62,1,73],[6,63,2,78]]);
  m(28,[[0,69,2,95],[2,66,1,81],[3,69,1,84],[4,74,3,104,'sing']]);
  // Go down into the chalumeau, then over the register break in a single
  // breath. The upper D carries through the first bar line. At 32 take
  // the air off entirely so the piano can finish the thought.
  m(29,[[1,55,2,86,'lip'],[3,58,1,74,'tie'],[4,62,2,86,'tie'],[6,67,1,93,'tie'],[7,74,3,99,'tie']]);
  m(30,[[2,72,1,85],[3,70,1,73,'tie'],[4,69,2,91],[7,67,1,74]]);
  m(31,[[0,63,2,88],[2,67,1,81,'tie'],[3,70,1,89,'tie'],[4,75,3,99,'sing']]);
  m(32,[[0,72,r,90],[r,69,r,80],[2*r,66,r,74],[2,62,2,89,'dot']]);
  p(32,[[4,63,1,71],[5,66,1,67],[6,69,2,77]]);
  // The ascent goes in one jet of air, five equal notes against two
  // walking beats. Only tongue the bottom, then lean on the upper B flat.
  m(33,[[0,67,1,92],[1,62,1,76],[2,65,.8,90,'tie'],[2.8,67,.8,80,'tie'],
    [3.6,69,.8,81,'tie'],[4.4,70,.8,88,'tie'],[5.2,74,.8,95,'tie'],[6,82,3,104,'sing']],e=>2*e);
  m(34,[[1,79,1,85],[2,77,1,91,'tie'],[3,75,2,99],[5,72,1,82],[6,70,1,76,'dot']]);
  m(35,[[1,69,1,86,'lip'],[2,72,2,93],[4,75,1,99,'dot'],[5,74,1,81,'tie'],[6,72,2,94]]);
  m(36,[[0,69,2,101],[2,66,1,83],[3,62,2,88,'fall']]);

  s(36,[[5,57,1,75],[6,60,1,83],[7,61,1,78,'tie']]);

}
function guitarSolo({s},writer,guitar){
  const r=triplet;
  // One string at a time. The C sharp pickup slides onto D. Walk up
  // low on the neck, then let groups of three cross the four-beat walk.
  // Keep the second and third notes of each pick/slur group lighter.
  s(37,[[0,62,2,100,'fret'],[3,50,1,80,'dot'],[4,53,2,90],[6,55,2,93,'tie']]);
  s(38,[[0,58,1,101],[1,62,1,83],[2,65,1,76,'dot'],[3,60,1,99],
    [4,62,1,82],[5,65,1,72],[6,62,1,102],[7,65,1,85]]);
  s(39,[[0,67,1,78],[1,63,1,101],[2,67,1,82],[3,70,1,73],
    [4,74,2,104,'curl'],[7,70,1,72]]);
  // Let the altered dominant pull down through its flat ninth. A gap
  // after the triplet gives the hand time to change position.
  s(40,[[0,69,1,94],[1,66,1,80],[2,63,r,94],[2+r,62,r,78],[2+2*r,60,r,72],
    [4,57,2,91,'dot'],[7,54,1,80]]);
  s(41,[[0,55,2,97,'tie'],[2,58,1,91],[3,62,1,82],[4,65,2,102],
    [6,62,1,72],[7,61,1,79,'tie']]);
  s(42,[[0,60,2,97],[3,55,1,78]]);
  // Two beats of double time. Straight subdivisions inside the swing.
  const straight=e=>e*2;
  s(42,[[4,58,.5,95],[4.5,59,.5,69],[5,60,.5,82],[5.5,62,.5,72],
    [6,63,.5,97],[6.5,67,.5,76],[7,70,.5,85],[7.5,68,.5,73]],straight);
  s(43,[[0,69,1,98],[1,66,1,82],[2,67,3,105,null,.98],[6,62,1,80],[7,58,1,73]]);
  // Very small wrist motion late in the note, ending before the next pick.
  writer.envelope(guitar,null,43,[[5.9,0],[6.9,395],[7.8,-74],[8.7,505],[9.6,0]]);
  s(44,[[0,55,2,88,'dot'],[3,58,1,79],[4,57,2,91],[6,54,1,76],[7,50,1,81]]);

  // Free the thumb for octaves, damping the intervening string.
  // Three broad accents cross four walking beats. Move the second set
  // one triplet later. The intervening dead air is part of the figure.
  s(45,[[0,[55,67],3*r,99],[4*r,[58,70],3*r,90],[8*r,[62,74],3*r,97]],straight);
  s(46,[[r,[60,72],2*r,92],[5*r,[57,69],3*r,96],[9*r,[54,66],2*r,90]],straight);
  s(47,[[0,[55,67],2,100],[3,[58,65],1,82,'dot'],[4,[62,70],2,96],[7,[65,74],1,86,'dot']]);
  // A clipped sixth, then two beats entirely on our own. Hold the
  // first pick back against the next string's hammer-on and pull-off.
  s(48,[[0,[63,72],2,98],[3,[60,69],1,92,'dot']]);
  s(48,[[4.5,70,.5,93],[5,72,.5,72],[5.5,70,.5,61],[6,67,.5,92],
    [6.5,65,.5,70],[7,63,.5,83],[7.5,61,.5,66]],straight);
  s(49,[[0,60,2,101,'fret'],[3,55,1,78,'dot'],[4,58,1,90],[5,62,1,78],[6,63,2,97]]);
  // One picked note at the start of each three-string rake. Answer
  // the enclosure of F sharp with a short, unbent resolution on G.
  s(50,[[0,67,1,98],[1,63,1,77],[2,60,2,87,'dot']]);
  s(50,[[4,57,r,94],[4+r,60,r,75],[4+2*r,63,r,68],
    [6,67,r,96],[6+r,65,r,77],[6+2*r,66,r,71]],straight);
  s(51,[[0,67,2,102],[2,70,1,86],[3,72,3,99,'arch'],[7,70,1,78]]);
  s(52,[[0,67,2,97],[3,62,1,78],[4,58,1,87,'tie'],[5,59,2,98,'fret']]);

}
function interlude({p,v}){
  // Let the ringing mallets voice the cadence instead of playing another
  // single-note solo. The high G stays in the room as the low voices move.
  v(53,[[0,[60,67],5,75,'tie'],[2,75,4,83],[5,79,3,72,'tie']]);
  v(54,[[0,[63,69],4,70],[3,[74,79],2,81],[6,[72,77],2,72]]);
  v(55,[[0,[62,69,74],6,79,'tie'],[2,77,4,76],[6,72,1,66,'dot']]);
  v(56,[[0,[62,68,77],3,75],[3,[60,68,74],2,67]]);
  // The pianist picks up the falling third in the space after the mallets.
  p(56,[[6,65,1,77],[7,68,1,88,'tie']]);

}
function pianoSolo({p}){
  const straight=e=>e*2,r=triplet;
  // Two choruses over a steady bass. Piano answers a compact two-hand
  // chord with a displaced upper line, stretching across the bar line.
  p(57,[[0,[55,62,70],1,84,'dot'],[1,75,1,83],[2,79,3,103,null,.84],
    [4,[55,58,62],1,69,'dot'],[5,77,1,74],[6,74,1,81],[7,72,2,93,'tie']]);
  p(58,[[0,[51,57,62],2,74],[1,69,1,75],[2,72,r,87],[2+r,74,r,74],
    [2+2*r,75,r,81],[4,77,2,104],[5,[51,57],1,62,'dot'],[7,75,1,76]]);
  // Right-hand blue third against the left hand's sixth and ninth.
  p(59,[[0,[50,55,60],3,77],[1,73,.5,67],[1.5,74,1.5,98],[3,70,1,81],
    [4,67,2,94],[5,[53,59],1,67,'dot'],[7,71,1,75]]);
  p(60,[[0,72,1,93],[1,75,1,82],[2,[51,58,79],1,99,'dot']]);
  // Slip above F7 for two beats. B natural and G flat move by semitone
  // into B flat and F, and the lower guide tones resolve on the bar line.
  p(60,[[4,[51,57,78],.5,96],[4.5,75,.5,73],[5,71,.5,79],[5.5,69,.5,68],
    [6,68,.5,90],[6.5,66,.5,75],[7,65,.5,80],[7.5,63,.5,71]],straight);
  p(61,[[0,[50,57,62],2,93],[2,[65,72],1,79,'dot'],[3,[69,77],3,106],
    [5,[50,55],1,66,'dot'],[7,74,1,85]]);
  p(62,[[0,[50,56],2,80],[1,77,1,89],[2,80,3,101],[4,[50,56],1,70,'dot'],
    [5,79,1,86],[6,77,1,83],[7,74,1,79]]);
  // On the IV chord take the top of the tune up an octave. Neither
  // hand doubles the beat. The lower thirds answer the upper arc.
  p(63,[[0,[55,62,75],1,96],[1,79,1,86],[2,82,3,104],[4,[55,62,65],1,76,'dot'],
    [5,79,1,76],[6,77,1,88],[7,74,1,77,'tie']]);
  p(64,[[0,[55,61,76],2,91],[2,79,r,91],[2+r,76,r,81],[2+2*r,73,r,74],
    [4,70,2,92],[5,[52,58,61],1,74,'dot'],[7,69,1,72]]);
  // One right-hand cell (third, sixth, root) turns around the bar line.
  // The LH keeps marking the changes. The last accent lands on the
  // altered dominant and resolves to G on the downbeat of 67.
  p(65,[[0,[50,55,60],2,79],[1,[74,82],1,103],[2,79,1,79],[3,77,1,70],
    [4,[72,81],1,99],[5,77,1,76],[5,[50,55],1,70,'dot'],[6,74,1,77],[7,[70,79],1,104]]);
  p(66,[[0,77,1,81],[0,[53,59],2,80],[1,74,1,70],[2,[68,77],1,103],[3,74,1,82],
    [4,71,1,72],[5,[65,74],1,101],[5,[53,59],1,69,'dot'],[6,71,1,81],[7,68,1,75]]);
  // Float five over two beats into a long ninth. The dominant is a
  // bare left-hand tritone under a six-note single-beat turn.
  p(67,[[0,[51,58,67],2,96],[6,[51,58,62],1,71,'dot']]);
  p(67,[[2,70,.8,89],[2.8,72,.8,76],[3.6,75,.8,85],[4.4,79,.8,94],
    [5.2,82,.8,82],[6,86,3,107]],straight);
  p(68,[[0,[51,57],1,85,'dot'],[1,84,1,85],[2,81,2,95],[4,[51,57],2,77],
    [6,74,1,89],[7,72,1,74]]);
  p(68,[[4,80,r/2,93],[4+r/2,81,r/2,80],[4+r,84,r/2,90],
    [5,81,r/2,73],[5+r/2,77,r/2,83],[5+r,75,r/2,70]],straight);
  // Let the walking line be heard again. A blue third resolves twice,
  // once alone and then in the full chord on the way to IV.
  p(69,[[0,[50,55,60,70],2,99],[3,73,.5,70],[3.5,74,2.5,98],[6,[53,58,62],1,71,'dot']]);
  p(70,[[1,[50,56,65,70],1,86,'dot'],[3,73,.5,72],[3.5,[50,56,65,74],2.5,102],
    [6,77,1,84],[7,80,1,92]]);

  // IV to iv. The D flat in the borrowed chord falls to C, the G flat
  // slips onto F. Resolve A and E flat to B flat and D at the top of
  // the bass chorus. Give the bassist the low B flat and get out.
  p(71,[[0,[55,62,79],2,97],[2,77,1,83],[3,74,1,77],[4,[54,60,73],2,94],
    [6,72,1,86],[7,70,1,75]]);
  p(72,[[0,[51,57,69],2,94],[2,72,r,90],[2+r,70,r,75],[2+2*r,69,r,70],
    [4,66,2,98],[5,[51,57],1,72,'dot'],[6,65,1,82],[7,[57,63],1,81]]);
}

// The bass has no second walking part underneath. Pluck, choke and
// answer an octave higher. End with the rhythm that sets up the trade.
function bassSolo({low,v},writer,bass){
  const r=triplet;
  low(73,[[0,34,2,105,'fret'],[2,41,1,86,'dot'],[3,43,1,92],[4,46,2,102],
    [6,50,1,88],[7,48,1,78,'tie']]);
  low(74,[[0,47,3,98],[4,43,1,86,'dot'],[5,41,1,79],[6,38,1,88],[7,35,1,94,'tie']]);
  low(75,[[0,36,2,104],[2,39,r,89],[2+r,41,r,78],[2+2*r,42,r,80],
    [4,43,2,103],[7,46,1,89]]);
  low(76,[[0,45,1,95],[1,43,1,83],[2,41,2,96,'dot'],[6,36,1,76],[7,33,1,85]]);
  // Keep the low string under the same hand. A shift up the D string
  // meets a half-bar of air. Pull off to the open G, then change string
  // for the response. The piano never adds a second bass line.
  low(77,[[0,34,3,102],[3,41,1,90],[4,46,1,99],[5,48,1,85],[6,50,2,98]]);
  low(78,[[0,53,3,104,null,.99],[4,50,1,83,'dot'],[5,46,1,89],[6,43,1,80,'dot']]);
  writer.envelope(bass,null,78,[[0,-3660],[.45,-2460],[1.2,-530],[1.7,0],[4.6,0],[5.5,-670],[6.25,0]]);
  low(79,[[0,39,2,99],[3,46,1,93,'dot'],[4,43,1,86,'tie'],[5,39,2,94]]);
  low(80,[[0,38,2,98,'dot'],[2,43,1,88],[3,45,1,82],[4,46,2,97,'fret'],[6,41,1,88],[7,38,1,81]]);
  // Thumbs and fingers alternate on a pedal. The muted answer shortens
  // to two sixteenths. Leave the last two beats to the mallets.
  low(81,[[0,36,2,101],[2,43,1,86,'dot'],[3,36,1,96],[4,48,2,104],[6,43,1,83,'dot'],[7,36,1,91]]);
  low(82,[[0,41,2,97],[2,48,.5,93],[2.5,45,.5,79],[3,41,.5,90],[3.5,36,.5,74]],e=>2*e);
  v(82,[[4,[63,69],1,67,'dot'],[5,72,1,63],[6,77,2,72]]);
  low(83,[[0,34,1,101],[1,38,1,85],[2,41,2,100],[4,43,r,95],[4+r,41,r,82],
    [4+2*r,38,r,76],[6,35,1,91],[7,37,1,76]]);
  low(84,[[0,36,2,99],[3,39,1,87,'dot'],[4,41,2,101],[6,45,1,85],[7,44,1,77]]);
  // Move the reply up the neck, then reduce it to a rhythm the kit
  // can take over. Leave an unaccompanied upbeat to turn the corner.
  low(85,[[0,46,3,101,'scoop'],[3,41,1,83,'dot'],[4,43,1,90],[5,46,1,78],[6,50,2,98]]);
  low(86,[[0,53,2,101],[3,50,1,85],[4,46,2,95],[6,43,1,86],[7,38,1,79]]);
  v(86,[[2,77,1,60],[3,74,1,65],[5,70,2,63]]);
  low(87,[[0,36,2,99],[3,43,1,87,'dot'],[4,46,r,91],[4+r,43,r,79],
    [4+2*r,39,r,75],[6,36,1,97,'dot']]);
  low(88,[[0,41,2,98],[3,36,1,92,'dot'],[6,33,1,98,'dot']]);
}

// Trading twos, ones, then two beats. Work from a three-three-two
// accent, not from the pitches or the rhythm of the refrain. One hand
// can circle while the other taps. Lift it for the alternating drags.
// D2 = brush tap, C#2 = rim, E2 = wire circle, C2 / G#2 = feet.
function exchange({low,p,v},{note},kit){
  const even=e=>2*e, r=triplet;
  const play=(b,rows,grid=step)=>{
    for(const [e,k,w,d=.62] of rows)note(kit,b,grid(e),k,d,w);
  };
  const hands=(b,...rows)=>play(b,rows.map(([e,w,k=38])=>[e,k,w]));
  const feet=(b,...rows)=>play(b,rows.map(([e,w,k=36])=>[e,k,w]));
  const sweep=(b,e,w,d=4)=>note(kit,b,2*e,40,d*2,w);
  // Each slot is a single limb or a rest. The list spans one quarter
  // regardless of subdivision. Foot hats below are independent of the hands.
  const kick=36,rim=37,snare=38,hat=44,high=48,mid=45,floor=43;
  const linear=(b,beat,...slots)=>{
    const unit=2/slots.length;
    slots.forEach((hit,i)=>{
      if(hit)play(b,[[2*(beat-1)+unit*i,...hit,Math.min(.68,unit*1.55)]],even);
    });
  };
  const shell=(b,e,chord,w)=>p(b,[[e,chord,1,w,'dot']]);

  // A long pluck, a short one, then the octave. Let the brushes
  // catch only the releases. At 91 the kit takes these exact accents
  // across the hands and feet, then turns the third into a pickup.
  low(89,[[0,34,2,103],[3,41,1,87,'dot'],[6,46,2,99]]);
  low(90,[[1,43,1,84,'dot'],[2,41,1,92],[3,38,2,100],[6,34,1,90,'dot']]);
  shell(89,0,[58,62,67],68);
  sweep(89,0,57);sweep(89,4,63);sweep(90,0,54);
  feet(89,[0,73],[2,52,44],[6,58,44]);hands(89,[2,54],[4,62],[7,53]);
  feet(90,[2,55,44],[4,59],[6,57,44]);hands(90,[0,69,37],[5,72],[7,54]);
  low(91,[[0,39,5,85]]);
  low(92,[[0,41,3,89],[7,33,1,76,'tie']]);
  // Keep 89's three accents, slipping foot and ghost strokes between
  // them. Beats one and three reverse the long-short-short cell.
  linear(91,1,[snare,94],null,[kick,69],[snare,43]);
  feet(91,[2,52,hat]);hands(91,[2.5,54],[3,98]);
  linear(91,3,[snare,53],[high,59],[kick,73],null);
  linear(91,4,[snare,96],[snare,44],[mid,58],[snare,53]);
  feet(91,[6,56,hat]);

  // Across the kit in triplets: right-left-foot, right-left-foot.
  // Withhold the fourth beat's second half for the bass pickup.
  linear(92,1,[high,64],[snare,58],[kick,73]);
  linear(92,2,[snare,94],[mid,58],[kick,72]);
  linear(92,3,[snare,86],null,[snare,46],[floor,63]);
  linear(92,4,[rim,89],null);
  feet(92,[2,57,hat],[6,62,hat]);

  // Switch the lead. Two hand-foot doubles and a six-stroke turn
  // spill onto the next downbeat. The rim on 94 leaves a real gap.
  low(93,[[0,34,4,88]]);low(94,[[4,41,2,86]]);
  shell(93,0,[56,62,65],67);
  linear(93,1,[kick,75],null,[rim,83],null);
  linear(93,2,[snare,45],[snare,64],[kick,75],null);
  linear(93,3,[snare,94],[kick,72],[snare,53],[kick,68]);
  linear(93,4,[snare,49],[snare,69],[kick,65],[high,64],[snare,56],[kick,76]);
  feet(93,[2,51,hat],[6,57,hat]);
  feet(94,[0,79],[2,55,hat],[6,56,hat]);
  hands(94,[0,101],[3,89,rim]);
  linear(94,4,[snare,54],[rim,72],[kick,67],[snare,51]);
  low(95,[[0,39,2,100],[3,46,1,93,'dot'],[5,43,1,96],[6,39,2,88]]);
  low(96,[[0,36,r,98],[r,39,r,81],[2*r,40,r,75],[2,41,2,101],[5,36,1,87,'dot'],[6,33,2,94]]);
  sweep(95,0,51);sweep(95,4,60);sweep(96,0,54);
  feet(95,[2,56,44],[4,65],[6,52,44]);hands(95,[2,64],[7,59]);
  feet(96,[2,51,44],[6,58,44]);hands(96,[4,80],[7,66,37]);

  // One bar each. The bass pops the same note twice, the snare opens
  // the space between the strokes. Reverse the last two accents.
  low(97,[[0,34,2,101],[2,46,1,92,'dot'],[3,46,1,78,'dot'],[5,41,1,94],[6,38,2,91]]);
  feet(97,[0,73],[2,54,44],[6,56,44]);hands(97,[4,73,37],[7,52]);
  low(98,[[0,43,2,88]]);
  linear(98,1,[kick,76],null,[snare,46],[snare,62]);
  linear(98,2,[snare,96],[kick,67],[snare,58],null);
  linear(98,3,[high,69],[snare,51],[kick,74]);
  linear(98,4,[rim,92],null,[snare,51],[snare,65]);
  feet(98,[2,55,hat],[6,57,hat]);
  low(99,[[0,36,1,101],[1,43,1,87],[2,48,2,102],[5,46,1,79],[6,43,1,96],[7,39,1,82]]);
  sweep(99,0,55);feet(99,[2,54,44],[4,70],[6,55,44]);hands(99,[3,56],[4,76]);
  low(100,[[0,41,3,87]]);
  // Displace the second half around a 3+3+2 grouping of straight
  // sixteenths. Cross the fourth beat while the foot hat closes on it.
  linear(100,1,[snare,94],null,[snare,51],[kick,65]);
  linear(100,2,[high,63],[snare,45],[kick,76],null);
  linear(100,3,[snare,96],[snare,52],[kick,68],[mid,69]);
  linear(100,4,[snare,57],[kick,69],[floor,74],[snare,52]);
  feet(100,[2,53,hat],[6,58,hat]);

  // Two beats, two beats. First fill each other's holes, then agree
  // on the displaced cutoff at 104. Beat four is completely clear.
  low(101,[[0,34,1,99],[1,41,1,86],[2,46,2,105]]);
  feet(101,[0,67],[2,51,hat],[6,58,hat]);
  linear(101,3,[snare,97],null,[snare,47],[kick,68]);
  linear(101,4,[rim,89],[snare,52],[kick,79],null);
  low(102,[[4,43,r,99],[4+r,41,r,76],[4+2*r,38,r,82],[6,35,2,94]],even);
  linear(102,1,[snare,95],[snare,57],[kick,70]);
  linear(102,2,[snare,92],[mid,55],[kick,68]);
  feet(102,[2,58,hat],[4,70],[6,55,hat]);
  low(103,[[0,36,1,99],[1,43,1,80,'dot'],[3,39,1,97]]);
  feet(103,[0,73],[2,54,hat],[6,61,hat]);
  linear(103,3,[rim,92],[snare,57],[kick,73],[high,67]);
  linear(103,4,[snare,93],[snare,52],[kick,73],[mid,62],[floor,68],[kick,76]);
  low(104,[[0,41,2,103],[3,36,1,96,'dot'],[5,41,1,106,'dot']]);
  for(const e of [0,3,5]){
    const ch=e===0?[51,58,60,67]:[51,57,62,67];
    shell(104,e,ch,e===5?88:77);
    feet(104,[e,e===5?85:76]);hands(104,[e,e===5?103:91]);
  }
  v(104,[[5,[69,77],1,78,'dot']]);
}

function trades({m,s,v}){
  // Two bars, two bars, then two beats each. Each answer borrows its
  // predecessor's tail. The last shared hit belongs to the whole band.
  m(105,[[0,74,1,91,'dot'],[1,74,1,84,'dot'],[2,74,3,104,'lip'],[6,77,1,103],[7,74,1,86]]);
  m(106,[[0,70,1,83],[1,72,1,88],[2,74,2,99],[4,77,1,102],[5,75,1,86],[6,72,2,95,'fall']]);
  s(107,[[0,65,1,92],[1,63,1,78],[2,60,2,89],[4,63,1,88],[5,67,1,99],[6,60,1,78],[7,62,1,83]]);
  s(108,[[0,63,3,97,'sing'],[4,60,1,89],[5,57,1,80],[6,53,2,94]]);
  v(108,[[3,75,1,64],[4,72,1,73],[5,69,2,62]]);
  m(109,[[0,74,1,93],[1,77,1,102],[2,70,2,95]]);
  s(109,[[4,62,1,87],[5,65,1,99],[6,58,2,92]]);
  m(110,[[0,75,1,95],[1,79,1,106],[2,72,2,98]]);
  s(110,[[4,63,1,91],[5,67,1,101],[6,60,2,98]]);
  m(111,[[0,75,1,98,'dot'],[1,75,1,87,'dot'],[2,75,2,104],[4,77,1,100,'dot'],
    [5,77,1,87,'dot'],[6,77,2,107]]);
  s(111,[[0,60,1,90,'dot'],[1,60,1,81,'dot'],[2,60,2,94],[4,62,1,94,'dot'],
    [5,62,1,80,'dot'],[6,62,2,97]]);
  v(111,[[2,[67,75],1,68],[6,[69,77],1,72]]);
  // Stop on the and of two. The pickup into the home key is alone.
  m(112,[[0,79,2,105],[3,77,1,109,'dot'],[6,72,1,81,'tie'],[7,73,1,94,'tie']]);
  s(112,[[0,63,2,98],[3,57,1,99,'dot']]);
  v(112,[[0,[70,79],2,79],[3,[69,77],1,86,'dot']]);
}
// The band lets go after the full refrain. Bring the open fifth back
// in reverse over IV and iv. Take the brushes and guitar out before
// the last cadence. Only the high B-flat keeps ringing over the rest.
function tag({p,s,v}){
  v(121,[[0,84,5,71,'tie'],[3,77,4,66,'tie']]);
  s(121,[[3,67,4,70]]);
  v(122,[[0,78,6,67,'tie'],[4,72,3,62]]);
  s(122,[[0,66,5,69]]);
  p(122,[[2,70,2,68],[5,65,2,63]]);
  v(123,[[0,77,4,64,'tie'],[4,75,2,60]]);
  p(123,[[3,69,3,73]]);
  p(124,[[0,74,6,79]]);
  v(124,[[2,77,5,61,'tie'],[4,82,4,63,'tie']]);
}

// A compact chart for the rhythm section. Only place a chord where
// there's a reason to accent or sustain. The bass owns the roots.
const grips={
  Bb:[50,55,60,65],Bmaj:[50,57,60,65],B7:[50,56,60,65],Bd:[53,58,62,67],
  Cm:[51,58,62,67],Cmin:[51,55,58,65],C9:[52,58,62,67],Gm:[53,58,62,69],
  G9:[53,59,62,69],G7:[53,59,62,68],Eb:[55,58,62,65],Ebm:[54,58,60,63],
  Ah:[55,60,63,69],D7:[54,60,63,69],
  Fs:[51,58,60,67],F9:[51,57,60,67],F13:[51,57,62,67],
  tonic:[46,53,60,62,67],bell:[58,62,67,72],chime:[57,63,67,72]
};

function rhythm({low,p},{cc},piano){
  const pedal=(b,a,z)=>{
    cc(piano,64,b,step(a),93);
    cc(piano,64,b,step(z),0);
  };
  // Half notes, walking quarters, then occasional pickups and breaks.
  const two=(a,b,pickup)=>[[0,a,4,91],[4,b,pickup?3:4,83],...(pickup?[[7,pickup,1,69]]:[])];
  const walk=(a,b,c,d)=>[[0,a,2,91],[2,b,2,79],[4,c,2,85],[6,d,2,81]];
  const cue=(b,line,...hits)=>{
    low(b,line);
    for(const [x,name,len,w=70] of hits){
      const notes=Array.isArray(name)?name:grips[name];
      p(b,[[x,notes,len,w,len===1?'dot':null]]);
      if(len>=3 && !(b>=5&&b<=12 || b>=113&&b<=123))pedal(b,x+.5,x+len-.13);
    }
  };
  // The F pedal holds still. The piano moves E-flat major to minor
  // above it before the first A natural brings out the dominant.
  cue(1,[],[3,[53,60,63],5,65]);
  cue(2,[[0,41,7,78]],[0,[51,55,58],4,69]);
  cue(3,[[0,41,4,83],[4,36,3,75]],[0,'Ebm',3,67],[5,[51,54,60],2,64]);
  cue(4,[[0,41,2,89],[3,41,1,91]],[0,'Fs',2,75],[3,'F13',1,82]);

  // Piano trio. Leave the right hand clear of chord extensions and pedal.
  // Only the last two bars turn the two-feel into a walk.
  cue(5,two(34,41),[0,[50,55,60],3,67],[5,[50,57],2,61]);
  cue(6,two(38,43,37),[1,[53,58],2,65],[4,[53,58,62],3,70]);
  cue(7,two(36,41),[0,[51,55,58],3,66],[5,[53,58],1,61]);
  cue(8,two(36,41,33),[0,[52,58,62],2,67],[3,[51,58],1,61],[5,[51,57,62],3,72]);
  cue(9,two(34,35),[1,[50,55,60],2,65],[4,[53,56,62],3,67]);
  cue(10,two(39,43),[0,[55,58,62],3,70],[4,[53,58],2,63]);
  cue(11,walk(36,39,41,43),[1,[51,55,58],3,66],[5,[53,58,62],2,63]);
  cue(12,[[0,36,2,89],[2,41,2,83],[4,34,3,94]],
    [0,[51,58],1,64],[2,[51,57,60],2,69],[4,[50,55,60],2,72]);

  // Now the pianist waits for the mallet attacks. A chromatic inner
  // line (A, A-flat, G) in the repeat leads to the second cadence.
  cue(13,walk(34,38,41,39),[1,'Bb',2,65],[5,'Bmaj',2,67]);
  cue(14,walk(38,41,43,37),[2,'Bd',2,64],[4,[53,58,62],1,68]);
  cue(15,walk(36,39,41,37),[0,'Cmin',2,69],[5,'F9',1,67]);
  cue(16,walk(36,40,41,33),[0,'C9',2,67],[5,[51,57,62],3,69]);
  cue(17,walk(34,38,41,38),[1,[50,60,65],2,66],[4,[50,60,65],3,70]);
  cue(18,walk(39,43,43,35),[0,'Eb',3,68],[4,[53,59,62],2,65]);
  cue(19,walk(36,39,41,43),[1,'Cmin',2,66],[5,'F13',1,69]);
  cue(20,[[0,36,2,91],[2,41,2,85],[4,34,1,97]],
    [0,'Cm',1,68],[2,'F9',2,71],[4,'Bb',1,80]);

  // A first minor cadence. The next one hands D to the guitar.
  cue(21,walk(34,38,41,39),[0,'Bb',2,72],[5,'Bmaj',2,65]);
  cue(22,walk(38,41,44,38),[1,'B7',2,66],[4,'B7',1,72]);
  cue(23,walk(39,43,46,43),[1,'Cmin',3,68],[7,'Ebm',1,68]);
  cue(24,walk(42,39,36,40),[3,'Ebm',3,72]);
  cue(25,walk(41,38,36,34),[0,'Bb',2,73],[3,'Bb',1,68],[6,'Bb',1,75]);
  cue(26,walk(34,38,41,34),[1,'Bb',2,70],[5,'Bd',2,67]);
  cue(27,walk(33,36,39,40),[0,'Ah',3,71],[5,'Ah',1,69]);
  cue(28,walk(38,45,42,38),[1,'D7',2,70],[4,'D7',3,76]);

  cue(29,walk(31,38,41,42),[0,[53,58,62],1,69],[6,[53,58,62],1,66]);
  cue(30,walk(43,41,38,34),[1,'Gm',2,66],[6,[53,58,62],1,61]);
  cue(31,walk(39,43,46,40),[0,[55,58,65],2,66],[5,'Eb',2,68]);
  cue(32,walk(38,33,36,30),[0,[54,60,63],2,68],[4,[54,60],3,64]);
  cue(33,walk(31,34,38,35),[0,[53,58,62],2,73],[6,[53,58,62],1,71]);
  cue(34,walk(36,39,43,34),[3,'Cm',1,67],[6,[51,58,62],2,63]);
  cue(35,walk(33,36,39,37),[1,[55,60,63],3,67],[5,'Ah',1,69]);
  cue(36,walk(38,36,33,30),[0,'D7',2,72],[4,[54,60,69],1,70]);

  cue(37,walk(31,34,38,42),[0,'Gm',3,74],[5,'Gm',1,62]);
  cue(38,walk(41,38,34,38),[1,'Gm',1,67],[3,'Gm',2,63]);
  cue(39,walk(39,43,46,39),[0,[55,58,65],2,66],[6,'Eb',1,71]);
  cue(40,walk(38,36,33,30),[1,[54,60,69],3],[5,'D7',2,69]);
  cue(41,walk(31,34,38,43),[0,'Gm',2,71],[3,'Gm',2,67]);
  cue(42,walk(36,39,43,40),[0,'Cm',3],[5,'Cm',1,64]);
  cue(43,walk(38,45,43,38),[0,'D7',1],[2,'Gm',3,74]);
  cue(44,walk(31,36,38,30),[0,'Gm',2,69],[4,[54,60,63],1,72]);

  // Keep the bass in four under the guitarist's three, then leave a
  // two-beat break. The pianist only takes the offbeat after each octave.
  cue(45,walk(31,34,38,34),[2,[53,58,62],1,66],[6,[53,58,62],1,68]);
  cue(46,walk(33,39,38,30),[0,[55,60,63],1,65],[4,[54,60,63],1,72]);
  cue(47,walk(31,38,41,38),[1,[53,58,62],1,63],[5,[50,57,60],1,67]);
  cue(48,[[0,39,2,97],[3,39,1,95,'dot']],[0,[55,58,65],2,73],[3,[55,58,65],1,78]);
  cue(49,walk(36,39,43,42),[0,[51,55,58],1,70],[5,[51,55,58],1,66]);
  cue(50,walk(33,36,38,42),[1,[55,60,63],2,70],[4,[54,60,63],1,75]);
  cue(51,walk(43,41,39,38),[0,'Gm',2,69],[3,[55,58,65],3,68]);
  cue(52,walk(31,34,35,43),[0,'Gm',2,69],[5,[53,62,68],2,72]);

  // Under the mallets, leave out extensions and wait for the end of
  // each run. Piano solo follows without comping over its own hands.
  cue(53,walk(36,39,43,42),[0,[51,55,58],3,66],[5,[51,58,62],1,61]);
  cue(54,walk(41,36,33,36),[3,[51,57,62],3,66]);
  cue(55,walk(34,38,41,43),[1,[50,55,65],3,64]);
  cue(56,walk(46,44,41,38),[0,[50,56,60],1,67],[3,[50,56,65],2,71]);
  // Give the pianist both hands. The bass never leaves quarter notes.
  cue(57,walk(39,43,46,43));
  cue(58,walk(41,36,33,36));
  cue(59,walk(34,38,43,35));
  cue(60,walk(36,39,41,33));
  cue(61,walk(34,38,41,39));
  cue(62,walk(38,41,44,38));
  cue(63,walk(39,43,46,39));
  cue(64,walk(40,43,46,40));
  cue(65,walk(41,38,34,33));
  cue(66,walk(31,35,38,37));
  cue(67,walk(36,39,43,42));
  cue(68,walk(41,39,36,33));
  cue(69,walk(34,38,41,39));
  cue(70,walk(38,41,44,38));
  cue(71,walk(39,43,42,39));
  cue(72,walk(41,36,41,33));
  for(const [b,a,z] of [[57,2.16,3.84],[58,4.2,5.86],[59,.22,.99],[61,3.3,4.98],
    [62,2.3,4.1],[63,2.22,4],[64,.25,1.8],[67,6.2,7.94],[69,3.7,5.94],
    [70,3.74,5.97],[71,4.2,5.88],[72,.2,1.85]])pedal(b,a,z);

  // The bassist steps forward. Let the piano play in the middle
  // register after the pluck and lift the fifth under the high answer.
  cue(73,[],[0,[58,62],2,76],[5,[58,65,69],1,65]);
  cue(74,[],[2,[59,65,69],2,63]);
  cue(75,[],[1,[58,63,67],1,59],[5,[58,62,67],1,64]);
  cue(76,[],[0,'chime',1,61],[3,[57,63,67],2,66]);
  cue(77,[],[1,[58,62,67],1,65],[5,[57,62,65],1,55]);
  cue(78,[],[0,[58,62,65],3,61],[7,[56,62,65],1,70]);
  cue(79,[],[1,[58,62,67],2,67],[6,[58,62,67],1,65]);
  cue(80,[],[2,[57,62,65],1,63],[5,[58,62,65],2,60]);
  cue(81,[],[1,[58,63,67],1,64],[5,[58,62,67],1,61]);
  cue(82,[],[0,[57,63,67],1,66]);
  cue(83,[],[1,[58,62,67],2,64],[6,[59,65,68],1,65]);
  cue(84,[],[1,[58,63,67],1,62],[4,'chime',2,67]);

  cue(85,[],[0,'bell',3,65],[5,[58,65,69],1,58]);
  cue(86,[],[1,[58,62,65],4,66]);
  cue(87,[],[0,[58,63,67],3,69],[6,[58,62,67],2,64]);
  cue(88,[],[0,'chime',1,72],[3,'chime',1,70]);

  cue(105,walk(34,38,41,45),[0,'Bb',3,73],[5,'Bmaj',1,68]);
  cue(106,walk(43,41,39,41),[1,'Gm',3],[5,'Fs',2,72]);
  cue(107,walk(36,39,43,42),[1,'Cm',1,64],[4,'Cmin',2,70]);
  cue(108,walk(41,36,33,36),[1,'F9',2],[6,'F13',1,77]);
  cue(109,walk(34,38,41,38),[2,'Bb',1,78],[6,'Bb',1,81]);
  cue(110,walk(36,39,43,42),[2,'Cm',1,80],[6,'Cm',1,82]);
  cue(111,[[0,41,3,93],[4,41,3,98]],[0,'Fs',2,80],[2,'Fs',1,76],[4,'F13',2,82],[6,'F13',1,79]);
  cue(112,[[0,41,2,98],[3,41,1,102]],[0,'Fs',2,85],[3,'F13',1,91]);

  cue(113,walk(34,38,41,39),[0,'tonic',2,84],[3,'Bb',1,75],[6,'Bmaj',1,80]);
  cue(114,[[0,38,2,91],[2,41,2,79],[4,43,1,98],[7,36,3,102]],
    [1,'Bd',1,71],[4,'G9',1,83],[7,'Cmin',3,80]);
  cue(115,[[2,39,2,80],[4,41,2,88],[6,38,2,83]],[5,'Bb',2,72]);
  cue(116,walk(36,40,41,33),[0,[48,52,55,62],2,76],[3,'Fs',1,70],[5,'F13',2,80]);
  cue(117,walk(34,41,35,38),[0,'Bb',2,77],[4,'G7',3,80]);
  cue(118,walk(39,43,38,41),[0,'Cmin',2,74],[4,'Bd',2,72]);
  cue(119,[[0,36,1,99],[3.5,39,.5,91],[5,41,1,96],[7.25,43,.5,90]],
    [0,'Cmin',1,79],[3.5,'Cmin',.5,78],[5,'Bd',1,81],[7.25,'Bd',.5,77]);
  cue(120,[[0,41,2,95],[2,36,2,81],[4,34,3,101]],[0,'F13',2,80],[2,'Cmin',2,75],[4,'tonic',3,84]);

  cue(121,[[0,39,6,84]],[0,[55,58,62,65],5,69]);
  cue(122,[[0,42,5,79]],[0,[51,58,60],6,65]);
  cue(123,[[0,41,5,77]],[0,[51,58,60,67],3,68],[3,[51,57,62,67],3,67]);
  cue(124,[[0,34,6,82]],[0,'tonic',7,72]);
}

// The left hand circles through the trio, the interlude and the bass
// solo. The ride comes in at the second statement. Take both hands
// off the pattern for the written answers at the ends of phrases.
function drums({note},kit){
  const r=triplet;
  const fills={
    4:[[5,38,47],[6,38,64],[7,39,40]],
    8:[[6,38,49],[7,37,46]],
    12:[[5,38,40],[6,39,47],[7,38,42]],
    16:[[6,38,49],[7,38,36]],
    24:[[6,38,60],[7,37,52]],
    28:[[4,38,62],[4+r,38,40],[4+2*r,38,47],[6,37,54]],
    32:[[4,38,58],[6,38,63],[7,39,43]],
    36:[[3,38,57],[4,38,68]],
    40:[[6,38,56],[7,39,42]],
    44:[[3,38,55],[4,38,65],[6,38,53],[7,39,42]],
    48:[[0,38,75],[3,38,80]],
    52:[[5,38,66],[6,38,43],[7,37,53]],
    56:[[5,38,57]],
    60:[[4,38,56],[5,39,42],[6,38,62],[7,38,39]],
    64:[[6,38,56],[7,37,61]],
    68:[[6,38,59],[7,38,46]],
    72:[[6,38,63],[7,38,44]],
    76:[[4,38,54],[5,38,43],[6,37,48]],
    84:[[6,38,47],[7,38,41]],88:[[3,38,61]],
    106:[[6,38,56],[7,39,41]],108:[[6,38,60],[7,38,44]],
    111:[[4,38,65],[5,38,46],[6,37,60],[7,38,48]],
    112:[[0,38,72],[3,38,78]],116:[[6,38,56],[7,37,48]],
    120:[[4,38,69],[6,38,52],[7,39,41]]
  };
  const answers={
    5:[5],6:[4],9:[1],11:[3],13:[5],14:[4],15:[5],
    17:[1,4],18:[4],19:[1,5],21:[5],22:[3,4],23:[1,7],25:[3,6],26:[1,5],
    27:[2],29:[6],30:[1,6],31:[5],33:[6],34:[3],35:[1,5],
    37:[5],38:[1],39:[6],41:[3,7],42:[3],43:[2,5],45:[6],46:[4],47:[3,7],
    49:[5],50:[1],51:[3],53:[5],54:[3],55:[5],
    57:[2],58:[4],59:[1,5],61:[3],62:[1,5],63:[4],65:[1,7],66:[5],67:[0],69:[6],70:[1],71:[5],
    73:[3,6],74:[1],75:[4,7],77:[5],78:[7],79:[1],80:[4],81:[1],82:[6],83:[3],85:[3],86:[6],87:[3],
    105:[5],107:[1,4],109:[2,6],110:[2,6],
    113:[3,6],115:[5],117:[1,6],118:[4]
  };
  const crash=new Set([13,21,37,49,57,61,105,113,120]);
  const roll=new Map([[32,0],[40,2],[50,4],[58,2],[64,2],[72,2]]);
  const skipTwo=new Set([13,17,21,27,29,33,37,39,45,49,57,61,65,69,105,107,113,117]);
  const skipFour=new Set([15,19,23,25,31,35,41,43,46,51,59,63,66,71,109,110,115,119]);
  for(let b=2;b<=122;b++){
    if(b>=89&&b<=104)continue;
    const light=b>=73&&b<=88,thin=b<=4||light||b>=121;
    const hit=(e,k,w,d=.6)=>note(kit,b,step(e),k,d,w);
    if(b===2){hit(4,51,42,2);hit(6,44,38);continue;}
    if(b===121){hit(0,51,57,3);hit(2,44,42);hit(6,44,37);continue;}
    if(b===122){hit(0,38,44);hit(2,44,36);continue;}
    // Written kicks. Cut off the groove, including the hat and ride.
    if(b===20||b===114){
      hit(0,36,61);hit(0,51,67);hit(2,44,50);hit(2,51,73);
      hit(3,51,53);hit(4,36,76);hit(4,38,79);
      if(b===114){hit(7,36,79);hit(7,49,47);}
      continue;
    }
    if(b===119){
      for(const e of [0,3.5,5,7.25]){hit(e,36,e===0?79:69);hit(e,38,e===5?81:74);}
      continue;
    }
    const circle=b<=12 || b>=53&&b<=56 || light;
    const stop=fills[b]?.[0][0]??8;
    if(circle){
      const weight=light?[46,42,49,44,47,39,46,51,43,44,41,47,50,44,48,50][b-73]:
        b<5?44:b<=12?[55,51,57,53,58,54,56,51][b-5]:50;
      for(const e of [0,4]){
        if(e>=stop || b===78&&e===0 || b===82&&e===4)continue;
        hit(e,40,weight+(e?3:-2)+(b%4===0?3:0),(Math.min(e+4,stop)-e)*2);
      }
    }
    if(b===48||b===112){
      for(const e of [0,3]){hit(e,36,72);hit(e,49,e?51:46,1.4)}
    }else{
      for(const e of b===88?[2]:[2,6])hit(e,44,thin?40:e===2?48:52);
      if(crash.has(b))hit(0,49,b===113?52:b===61?36:45,4);
      if(b>3&&b!==115&&!light)hit(0,36,b===113?77:b<=12?50:62);
      if(!thin&&![8,16,20,24,32,40,52,56,76,108].includes(b))hit(4,36,54);
      if([4,47,76,113].includes(b))hit(3,36,66);
      if(b===20)hit(4,36,70);
    }
    if(!circle){
      const skips=skipTwo.has(b)?[3]:skipFour.has(b)?[7]:[3,7];
      for(const e of [0,2,4,6,...skips]){
        if(e>=stop||e===0&&(crash.has(b)||b===115))continue;
        if(e%2===1 && (roll.get(b)===e-1||b===50&&e===7))continue;
        if((b===33||b===67)&&(e===3||e===4) || (b===45||b===46)&&e%2===1)continue;
        const w=[70,0,75,56,67,0,77,58][e];
        hit(e,51,w+(b>=113?4:b>=53&&b<=68?-5:0),1.28);
        if(roll.get(b)===e){
          hit(e+r,51,42,.84);
          hit(e+2*r,51,52,.84);
        }
      }
    }else if(!light){
      hit(0,38,thin?35:45);
      if(stop>4&&!answers[b]?.includes(4))hit(4,38,40);
      if(stop>6)hit(6,38,thin?43:52);
    }
    for(const e of answers[b]||[]){
      if(e<stop)hit(e,e===7?39:38,(e%2===0?55:48)+(thin?-8:b>=105?6:0));
    }
    for(const hitRow of fills[b]||[])hit(...hitRow);
  }
}

function create(Project){
  const writer=score(Project,{title,bars:124,form,bpm:90,tempos,key:'Bb'});
  const {part,envelope,cc}=writer;
  const tone=(attack,release,brightness)=>({tone:{attack,release,brightness,resonance:0}});
  // m = clarinet melody, s = guitar, v = vibraphone, p = piano.
  const band={
    m:part('单簧管','0:71',0,.91,102,73,.23,{color:'#f8c879',...tone(11,152,-6)}),
    s:part('爵士吉他','0:26',1,.94,100,54,.22,{chorusSend:.07,...tone(2,146,-3)}),
    v:part('颤音琴','0:11',2,.8,91,80,.20,{color:'#77dbd7',...tone(0,215,-3)}),
    p:part('三角钢琴','0:0',3,.91,97,56,.17,tone(2,169,-2)),
    low:part('原声贝斯','0:32',4,.84,80,64,.055,{color:'#66d49c',...tone(0,117,-3)}),
    kit:part('刷鼓','128:40',9,.97,109,65,.13,{color:'#f28780',...tone(0,0,-10)})
  };
  const players=Object.fromEntries(Object.entries(band).map(([k,t])=>[k,player(writer,t)]));
  introduction(players);
  heads(players);
  clarinet(players);
  guitarSolo(players,writer,band.s);
  interlude(players);
  pianoSolo(players);
  bassSolo(players,writer,band.low);
  exchange(players,writer,band.kit);
  trades(players);
  outChorus(players);
  tag(players);
  const {m,s,v,p,low,kit}=band;
  rhythm(players,writer,p);
  drums(writer,kit);
  for(const [track,levels] of [
    [m,[[29,100],[105,100]]],
    [s,[[21,98],[37,110],[45,108],[105,107],[113,102],[121,89]]],
    [v,[[5,84],[13,91],[53,85],[86,77],[113,84],[121,90]]],
    [p,[[5,110],[13,92],[21,93],[53,91],[57,107],[73,92],[105,95],[113,107],[121,104]]],
    [low,[[5,71],[13,75],[21,77],[53,75],[73,93],[89,90],[105,76],[121,73]]],
    [kit,[[5,97],[13,104],[21,109],[53,103],[57,108],[73,99],[89,107],[105,106],[121,96]]]
  ])for(const [bar,level] of levels)cc(track,7,bar,0,level);
  cc(kit,74,1,0,56);
  for(const t of [m,s])cc(t,11,1,0,119);
  air(writer,m);
  // The pick starts the sound; let SF2 provide its decay. Only contour
  // a whole phrase, with an intentional lift over the double-time run.
  envelope(s,11,37,[[0,118],[12,114],[32,122],[40,126],[52,119],[61,111]]);
  envelope(s,11,41,[[0,117],[23,111],[36,125],[46,121],[56,113],[62,93]]);
  envelope(s,11,45,[[0,116],[16,111],[28,122],[44,125],[54,116],[62,104]]);
  envelope(s,11,49,[[0,116],[19,120],[27,109],[35,127],[54,119],[63,93]]);
  cc(s,11,105,0,119);
  for(const t of [v,p,low])envelope(t,11,124,[[0,119],[7,110],[13,88],[15.9,29]]);
  v.notes.at(-1).endTime=496;
  const song=writer.finish();
  // Setup belongs to the player's entrance. The clarinet releases its
  // pickup three ticks before the reprise, leaving room for both resets.
  for(const t of [m,s]){
    t.clips=t.clips.filter(c=>c.end>t.notes[0].startTime && c.start<=t.notes.at(-1).startTime);
    const start=t.clips[0].start,reset=t.clips.at(-1).end-1/song.ppq;
    for(const e of t.events)e.beat=Math.max(start,Math.min(reset,e.beat));
  }
  Project.events.setKey(song,'Gm',144);
  Project.events.setKey(song,'Bb',216);
  return song;
}

module.exports={title,create};
