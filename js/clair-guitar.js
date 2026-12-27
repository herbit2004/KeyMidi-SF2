'use strict';
// Debussy, Suite bergamasque III, Fromont E.1404 F. (1905).
// The source here is the written score in clair.js, before its piano
// fingering, pedal and agogics. D major makes the outer voices available
// on the open 6th, 4th and 1st strings of a single drop-D guitar.
const {notation}=require('./clair');
const title='月光 · 古典吉他';
const strings=[null,64,59,55,50,45,38];
const ppq=1440,beat=(bar,x=0)=>(bar-1)*4.5+x/4,tick=x=>Math.round(x*ppq)/ppq;
const sections=[
  [1,'弦上月光'],[9,'低音回应'],[15,'同音的回响'],[19,'三次问答'],[25,'慢拂过弦'],
  [27,'流水琶音'],[37,'向高把位'],[43,'空弦摇曳'],[51,'远处的歌声'],[59,'低声重述'],[66,'余韵']
];
// String + fret in base 18 (1a = first string, fret ten), MIDI touch.
// ~ is a late left-hand vibrato, h a light slur, . a separated attack.
// Durations and onsets are inherited individually. Wide doublings are
// dropped, and the low answers descend onto the wound strings.
const chant=[
  null,
  '15:74~ 12:68~',
  '10:61 12:68h 10:62h',
  '23:58 10:63 23:60 12:76~ 23:64~',
  '22:55 23:63h 22:58~',
  '20:57 22:65h 20:54h 10:72 20:61 32:58 20:61 32:54',
  '30:56 32:65h 30:56 44:57~',
  '44:55 30:60 44:53 20:68 44:54 42:52 44:56h 42:50',
  '40:52 42:59h 40:53 54:49~',
  '15:79~ 12:71~',
  '10:62 12:69h 10:63h',
  '23:64 10:70 15:81~ 12:68',
  '10:61 12:70h 10:60 23:58~',
  '23:64 10:73 17:85 15:76~ 12:69',
  '10:65 12:69 10:61 23:56~ 20:48',
  '12:81~ 10:68 10:54. 10:62 23:55 23:51.',
  '23:58 22:64 22:53. 22:58 23:69 20:51',
  '12:78~ 13:83 12:72h 10:62 12:72 10:63',
  '23:58 10:67 23:59 22:56 10:43h 23:66 20:49',
  '13:65 15:72 19:80 17:71 13:56',
  '13:67 13:56. 13:59 13:63 15:77 13:60~',
  '13:70 15:76 1a:85 17:74 13:60',
  '13:72 13:60. 13:66 13:70 15:84 13:63~',
  '13:76 15:83 1c:94 1a:84 17:70',
  '17:78 17:68. 17:72 17:78 19:89 17:80 1a:87 1c:94',
  '1h:72~ 1h:63~',
  '1h:53~ 15:50',
  '15:78~ 18:75 1a:78h',
  '15:69~ 18:69 15:60h',
  '23:65 10:69 12:75~ 23:63 12:70',
  '14:78 12:70h 23:59 23:63~',
  '20:72 22:76 12:82',
  '20:76 22:79 12:85',
  '13:82~ 12:74 24:66 10:72',
  '17:82~ 15:73~',
  '15:82~ 18:84 1a:87h',
  '15:78~ 18:78 15:72h',
  '23:75 32:64 11:83 23:72 15:88 11:72',
  '15:85~ 13:79~',
  '13:82~ 16:91 1a:97',
  '28:76~ 16:84 1a:93',
  '1d:91 1c:84h 1a:79 18:78 16:72~ 15:67 13:60',
  '11:68 10:63 23:59 21:55 33:50 32:48 30:46 43:42',
  '10:63 13:66 17:74',
  '10:67 13:73 17:78',
  '23:58 12:85 10:76 34:64 32:58~',
  '20:61 12:78 10:69 34:57 32:53~',
  '10:62 13:67 17:74',
  '10:67 13:74 17:80',
  '1c:85~',
  '1a:72~ 1c:77~',
  '15:66~ 12:59',
  '10:52 12:60h 10:52',
  '23:51 10:57 23:54 12:65~ 23:56',
  '22:50 23:57h 22:51~',
  '20:56 22:63h 20:53h 10:70 20:57 32:52 20:56 32:48',
  '30:53 32:59 30:50 44:51~',
  '44:53 30:60 44:53 20:63 44:51 42:48 44:55h 42:47',
  '40:49 42:54h 40:48 54:46',
  '15:69~ 12:59~',
  '10:51 12:58 10:51',
  '23:54 10:59 15:72~ 12:64',
  '10:52 12:59 10:52 23:48~',
  '23:54 10:61 17:76~ 12:60',
  '13:61 15:70 1a:82~ 17:70',
  '17:68 19:76 1e:82~ 15:60~',
  '',
  '18:64~ 1a:68~',
  '',
  '18:55~ 1a:58',
  '18:52 1a:55 1d:60~',
  '15:51~',
  '15:44'
];

// Tempo marks are placed at the arrival of the fingers or a change
// of hand position, in sixteenths. Share a pulse across all six strings.
// The first stopped dyad waits. The second answer uses the open E,
// then the fourth bar takes the longer breath before the lower strings.
const pace=[
  [],
  [0,71,4,65,8,83,12,49,15,43,17,61], [0,88,3,106,6,69,11,81,16,74],
  [0,97,4,115,7,94,10,65,15,55,17,63], [0,80,3,90,6,65,11,73,16,58],
  [0,78,4,92,8,66,12,94,15,101,17,83], [0,95,3,106,6,73,10,84,13,60,17,80],
  [0,98,4,111,8,78,12,105,15,110,17,93], [0,86,4,92,7,72,12,53,15,43,17,55],
  [0,76,4,88,6,59,10,73,13,52,17,64], [0,98,3,110,7,76,12,88,16,78],
  [0,84,3,94,7,65,9,78,14,64,17,86], [0,104,3,119,7,82,10,91,13,75,16,88],
  [0,94,3,99,6,54,10,73,12,82,15,70], [0,81,4,89,8,72,11,62,15,50,17,47],
  [0,55,3,66,6,58,9,69,13,89,17,98], [2,95,5,80,9,65,12,53,16,61],
  [0,68,3,75,6,62,9,76,14,98,17,111], [1,112,5,88,8,64,11,56,14,50,17,60],
  [0,60,5,83,9,59,14,79], [0,65,4,83,8,96,11,75,14,66],
  [0,72,5,91,9,67,14,88], [0,73,4,94,8,103,11,82,14,72],
  [0,81,5,101,9,73,15,98], [0,88,5,108,10,96,14,112,16,96,17,74],
  [0,51,6,70,12,61,16,73], [0,60,6,75,12,54,16,42],
  [0,51,4,82,9,96,12,70,14,82,16,63], [0,71,4,91,8,103,12,72,14,86,16,66],
  [0,62,4,97,6,76,10,106,14,93,16,69], [0,74,4,97,7,89,10,97,12,66,16,53],
  [0,56,4,89,9,99,12,73,14,88,16,65], [0,75,5,96,8,105,12,79,15,91,17,73],
  [0,65,4,86,6,100,9,82,12,75,15,90,17,69], [0,65,3,88,9,104,12,75,15,97],
  [0,71,4,94,9,107,12,77,14,92,16,70], [0,79,5,99,8,109,12,70,15,87,17,67],
  [0,71,4,94,6,83,9,99,12,88,15,102], [0,75,3,99,6,88,11,111,15,106],
  [0,91,5,109,9,113,12,89,14,97,16,68], [0,76,6,107,10,114,12,94,15,108,17,74],
  [0,70,3,92,6,104,9,85,12,107,15,98,17,84], [0,76,4,105,7,93,10,79,14,63,17,44],
  [0,52,4,72,8,82,11,85,14,73,16,62], [2,81,6,87,9,96,13,84,16,65],
  [0,77,2,61,4,76,7,95,10,89,14,76,16,88], [0,71,4,89,7,101,12,86,17,64],
  [0,59,4,85,9,100,12,78,15,89,17,73], [1,89,6,105,9,111,12,85,15,94,17,70],
  [0,63,4,91,9,101,12,84,15,95], [0,86,4,93,6,71,9,81,12,56,14,65,17,39],
  // A lighter, shorter return keeps the second strophe moving.
  [0,79,3,89,6,68,10,86,12,72,15,66], [0,94,4,105,8,79,14,93],
  [1,104,4,117,8,85,11,72,15,77], [0,87,4,97,7,71,12,83,16,74],
  [0,89,4,106,8,78,13,103,15,108], [1,105,5,112,8,88,14,73,17,89],
  [0,95,4,112,8,84,13,114,17,96], [1,87,4,94,7,74,12,65,15,50,17,59],
  [0,84,4,102,6,54,9,65,12,75,16,69], [0,86,3,96,6,82,12,99,16,84],
  [0,96,4,109,6,81,9,89,13,82,17,98], [0,101,4,112,7,85,11,92,15,68],
  [0,76,4,89,7,75,11,82,15,73], [0,97,4,113,7,90,11,94,14,77],
  [0,85,4,93,6,62,10,67,13,55,17,43],
  [0,59,6,84,10,91,15,82], [1,82,6,65,10,72,12,59,16,69],
  [0,72,7,95,14,84], [0,80,6,64,9,72,12,57,16,62],
  [0,59,4,71,8,62,12,53,16,56], [0,55,5,77,9,65,12,56,16,42,17,34],
  [0,38,5,49,10,55,12,52]
];
function conduct(p){
  const points=pace.flatMap((a,bar)=>a.flatMap((n,i)=>i%2?[]:[[beat(bar,n)*4,a[i+1]]]));
  points.push([72*18,52]);
  let last;
  for(let i=1;i<points.length;i++){
    const [a,u]=points[i-1],[b,v]=points[i];
    for(let j=a;j<b;j++){
      const phase=(j-a+.5)/(b-a);
      const bpm=Math.round(1/(1/u+(.5-.5*Math.cos(phase*Math.PI))*(1/v-1/u)));
      if(!j)p.bpm=bpm;
      else if(bpm!==last)p.tempos.push({beat:j/4,bpm});
      last=bpm;
    }
  }
}

// The accompaniment is a new reduction. The first column of a chord
// is either the thumb (bass) or a finger (dyad). Ringing lengths here
// are maxima, shortened at the next attack on the same string or shift.
function accompaniment(add){
  const chord=(bar,x,d,frets,v,spread=11,bass=false)=>{
    frets.split(' ').forEach((tab,j)=>{
      add(bar,x,d,tab,v+(j===0&&bass?3:0)-j*2,bass&&!j?2:1,spread*j);
    });
  };
  const thumb=(bar,x,d,tab,v)=>add(bar,x,d,tab,v,2,0);
  const pair=(bar,x,d,frets,v,spread)=>chord(bar,x,d,frets,v,spread,true);
  const answer=(bar,x,d,tab,v)=>add(bar,x,d,tab,v,1,4);
  // In the first eight bars the song travels from the first string
  // to the fifth. Let the sixth string answer, not a doubled soprano.
  pair(1,2,9.75,'59 47',54,26);answer(1,4,7.9,'27',59);
  answer(1,12,8,'23',55);
  pair(2,0,18,'45 33',48,15);
  answer(2,2,2,'22',45);answer(2,4,2,'23',51);answer(2,6,14,'22',47);
  pair(3,0,18,'44 32',50,9);
  answer(3,2,2,'34',46);answer(3,4,2,'22',47);answer(3,6,14,'34',44);
  pair(4,0,18,'42 30',47,19);
  answer(4,2,2,'32',45);answer(4,4,2,'34',48);answer(4,6,13,'32',45);
  pair(5,0,12,'60 42 30',47,12);pair(5,12,6,'54 42',43,8);
  pair(6,0,12,'62 52 40',46,15);pair(6,12,6,'62 51',39,10);
  pair(7,0,12,'52 40',46,13);thumb(7,12,6,'65',43);
  pair(8,0,12,'64 50',44,18);thumb(8,12,3,'62',38);thumb(8,15,5,'67',38);
  // A bass D opens the register, a little brighter second time.
  for(const [bar,v] of [[9,65],[59,52]]){
    thumb(bar,0,16,'60',v);
    if(bar===59)answer(bar,0,5.8,'50',37);
    chord(bar,2,4,'44 32',v-11,14);
    answer(bar,4,8,'27',v-13);
    if(bar===59)answer(bar,6,11,'35',v-7);
    answer(bar,12,8,'23',v-16);
  }
  for(const [bar,v] of [[10,53],[12,56],[60,42]]){
    pair(bar,0,13,'65 40',v,13);chord(bar,2,16,'30 20',v-4,9);
  }
  for(const [bar,v] of [[11,55],[61,47]]){
    pair(bar,0,12,bar===11?'64 40':'50 40',v,14);
    chord(bar,2,4,'44 32',v-5,8);chord(bar,6,6,bar===11?'37 27':'35 27',v,14);
    chord(bar,12,6,bar===11?'32 23':'35 23',v-7,9);
  }
  answer(12,12,6,'30',39);
  thumb(13,0,18,'50',56);chord(13,2,4,'44 32',50,10);
  chord(13,6,9,'40 35 27',56,11);chord(13,15,3,'35 23',49,11);
  thumb(14,0,18,'52',49);answer(14,2,15,'44',43);
  answer(14,2,7,'20',40);answer(14,9,7,'40',39);
  // Repeated chords alternate the weight of the index and middle
  // finger. Leave out one or two inside voices on the subdivisions.
  for(const [bar,v] of [[15,59],[17,64]]){
    thumb(bar,0,13,'62',v);
    if(bar===17)answer(bar,0,8,'52',47);
    chord(bar,3,5,'30 20',v-2,17);
    for(const [j,x] of [8,10,12,14,16].entries()){
      const tab=bar===15&&x===14?'45 34':['30 20','20','30 20','30 20','30'][j];
      chord(bar,x,1.8,tab,v-[5,14,9,12,17][j],6);
    }
    chord(bar+1,0,2,'45 34',v-13,8);
    for(const [j,x] of [2,4,6,9].entries())
      chord(bar+1,x,x>=6?2.95:1.87,j===1?'30':'45 34',v-[9,17,15,7][j],6);
    pair(bar+1,12,6,bar===15?'40 30':'42 30',v-14,20);
  }
  // Three questions grow in span, force and speed. Sustain the open
  // bass through the last change of position. Let it lead the rolls.
  thumb(19,0,15,'50',53);answer(19,3,3,'30',46);
  answer(19,6,3,'25',55);answer(19,9,3,'36',49);
  chord(19,12,3,'30 25',48,7);answer(19,15,3,'30',40);
  thumb(20,0,10,'51',49);
  thumb(21,0,8,'52',58);chord(21,3,6,'40 30 20',51,8);
  answer(21,9,3,'37',50);chord(21,12,3,'40 28',53,7);answer(21,15,3,'30',42);
  thumb(22,0,10,'54',57);
  for(const [bar,v] of [[20,56],[22,60]]){
    for(const [j,x] of [2,4,6,8,10,12].entries()){
      const tab=(bar===20?['42 30 22','22','42 30','30 22','42 32 22','42 30 22']:
        ['42 30 20','20','42 30','30 20','44 32 22','42 30 20'])[j];
      chord(bar,x,j===5?6:1.9,tab,v-[3,13,8,6,-2,6][j],j===5?12:6);
    }
  }
  pair(23,0,15,'60 40',61,15);chord(23,3,6,'30 20',57,8);
  answer(23,9,3,'39',57);chord(23,12,3,'30 2c',58,11);answer(23,15,3,'20',45);
  pair(24,0,9,'62 42',63,13);
  for(const [j,x] of [2,4,6,8,10,12,14,16].entries()){
    chord(24,x,1.9,['40 30','30','40 30','30','39 2a','40 30','37 28','39 2c'][j],
      [56,47,51,54,63,53,62,68][j],9);
  }
  pair(25,0,12,'60 50 4g 3e 2f',65,31);
  pair(25,12,6,'50 4f 3g 2f',55,33);
  pair(26,0,12,'50 4e 30 2f',48,36);
  pair(26,12,6,'50 42 30 22',44,31);
  // Each group spans one dotted beat. "-" leaves the right hand free
  // for the song. An uppercase P marks the travelling thumb. Change
  // the direction of the broken chord under the downward slurs.
  const wave=(bar,at,tabs,weights,ring=4.7)=>{
    tabs.split(' ').forEach((cell,j)=>{
      if(cell==='-')return;
      const bass=cell.startsWith('P'),tab=cell.replace('P','');
      add(bar,at+j,bass?6:ring,tab,weights[j],bass?2:1,0);
    });
  };
  for(const [bar,lift] of [[27,0],[28,-5],[35,5],[36,2]]){
    const outer=bar>=35;
    wave(bar,0,outer?'P40 47 37 27 37 47':'P60 50 40 44 32 23',[62,44,45,49,50,54].map(x=>x+lift));
    wave(bar,6,outer?'P44 32 22 44 32 22':'P64 54 44 32 22 44',[55,43,47,49,52,42].map(x=>x+lift));
    wave(bar,12,bar===27||bar===35?'P50 58 47 35 26 2a':'P50 58 47 35 - 26',
      [60,46,50,54,55,52].map(x=>x+lift));
  }
  wave(29,0,'P60 50 40 44 32 23',[56,41,45,48,52,56]);
  wave(29,6,'44 32 44 23 32 44',[48,61,52,49,46,41]);
  wave(29,12,'32 44 40 50 40 50',[47,44,41,39,42,37]);
  wave(30,0,'P62 52 42 31 34 10',[58,42,44,47,51,53]);
  wave(30,6,'31 10 34 31 42 52',[49,55,49,46,44,41]);
  wave(30,12,'P62 52 42 31 42 52',[48,38,43,46,41,37]);
  answer(30,12,3,'23',55);answer(30,15,3,'20',50);
  for(const [bar,lift] of [[31,0],[32,4]]){
    wave(bar,0,'P50 42 30 42 54 30',[56,41,45,48,46,52].map(x=>x+lift));
    wave(bar,6,'P65 40 30 40 55 30',[53,43,46,48,49,55].map(x=>x+lift));
    wave(bar,12,'P64 54 44 32 22 44',[58,44,47,50,53,48].map(x=>x+lift));
  }
  wave(33,0,'P62 52 42 30 20 42',[65,47,46,49,56,51]);
  wave(33,6,'P30 42 20 44 30 20',[56,44,50,52,44,53]);
  wave(33,12,'P41 30 34 42 30 20',[50,46,48,56,49,54]);
  wave(34,0,'P56 30 20 39 28 20',[54,46,54,48,55,49]);
  wave(34,6,'P57 30 20 39 28 20',[61,48,56,51,61,54]);
  wave(34,12,'P50 43 32 22 26 32',[59,47,50,55,58,48]);
  // The first arch rises slowly from the third string. Keep the two
  // pedal Gs on different strings for the echo before the descent.
  wave(37,0,'P53 43 32 35 40 43',[56,46,48,55,44,50]);
  wave(37,6,'P40 32 21 23 43 32',[62,49,53,59,50,54]);
  wave(37,12,'P43 21 23 26 32 21',[65,50,54,58,52,57]);
  wave(38,0,'P50 33 23 32 23 33',[65,51,56,59,54,50]);
  wave(38,6,'P65 33 23 30 23 33',[63,52,56,60,56,51]);
  wave(38,12,'P64 33 23 30 23 33',[65,51,55,61,55,53]);
  wave(39,0,'P63 33 23 30 23 33',[64,53,57,63,56,51]);
  wave(39,6,'P62 33 23 30 23 33',[66,55,59,66,60,53]);
  wave(39,12,'P40 33 23 26 - 37',[69,53,59,66,0,58]);
  wave(40,0,'P6a 57 30 48 37 48',[58,46,49,50,58,52]);
  wave(40,6,'P48 40 58 30 37 48',[60,49,54,57,61,56]);
  wave(40,12,'P50 40 43 33 26 2b',[65,51,53,58,63,59]);
  wave(41,0,'P30 40 2d 30 2b 37',[61,56,60,57,55,53]);
  wave(41,6,'2a 30 26 23 33 30',[56,50,53,52,48,46]);
  wave(41,12,'43 30 43 40 51 65',[48,52,47,44,40,39]);
  wave(42,0,'P65 40 43 30 33 40',[50,39,43,45,48,50]);
  wave(42,6,'32 40 65 65 63 40',[49,46,43,40,37,34]);
  wave(42,12,'P65 40 65 40 65 -',[41,38,36,33,31,30]);
  answer(42,0,2,'23',49);answer(42,2,2,'21',45);
  answer(42,12,2,'51',35);
  for(const [bar,v] of [[43,46],[44,50]]){
    // The middle voice moves separately from the open bass ostinato.
    for(let j=0;j<18;j++)
      add(bar,j,1.95,j===17?'57':j%2?'42':'50',v+[2,-7,0,-7,2,-5,3,-4,4,-4,2,-6,1,-7,0,-8,-4,-11][j],2,0);
    chord(bar,0,4,'30 23',v+3,9);answer(bar,4,2,'32',v+4);
    answer(bar,6,4,'20',v+8);answer(bar,10,2,'23',v+9);answer(bar,12,4,'22',v+3);
    answer(bar,16,2,'28',v+4);
  }
  for(const [bar,lift] of [[45,3],[46,0]]){
    wave(bar,0,'P50 62 50 42 50 42',[54,39,51,48,50,44].map(x=>x+lift),1.95);
    wave(bar,6,'P47 42 47 10 47 42',[47,38,45,48,43,39],1.91);
    wave(bar,12,'P50 42 50 42 50 62',[43,38,45,41,40,37],1.95);
    if(bar===46)answer(bar,0,2,'30',46);
    chord(bar,2,2,'32 22',56+lift,8);chord(bar,4,2,'30 20',49+lift,8);
    answer(bar,6,2,'23',48+lift);answer(bar,10,2,'23',49+lift);
    answer(bar,12,2,'20',45);answer(bar,14,2,'22',47);answer(bar,16,2,'10',43);
  }
  for(const [bar,lift] of [[47,0],[48,6]]){
    wave(bar,0,'P65 42 30 20 P50 42',[58,41,43,48,51,45].map(x=>x+lift));
    wave(bar,6,'P52 42 30 20 P40 42',[59,45,48,53,55,46].map(x=>x+lift));
    wave(bar,12,'P54 42 30 20 36 25',[53,43,47,50,57,49].map(x=>x+lift));
    answer(bar,0,3,'23',46+lift);
  }
  for(const [bar,v] of [[49,52],[50,46]]){
    const third=bar===49?'20':'48';
    wave(bar,0,'P30 '+third+' 4c 39 28 '+third,[v+5,v-7,v-4,v,v+3,v-5]);
    wave(bar,6,'P30 '+third+' 4c 39 28 '+(bar===49?'2e':'2d'),[v,v-5,v-2,v+1,v+4,v+6]);
    wave(bar,12,'P30 '+third+' 4c 39 28 '+third,[v+2,v-6,v-3,v,v+2,v-7]);
  }
  // The reprise enters over new, shorter arpeggios. Place the interior
  // notes below the tune, then take them away one string at a time.
  wave(51,0,'P64 50 54 44 32 22',[48,38,42,45,46,50]);
  answer(51,6,6,'27',48);thumb(51,12,6,'44',37);
  wave(52,0,'P64 51 54 42 44 33',[44,33,39,41,44,42]);thumb(52,12,6,'44',36);
  wave(53,0,'P64 50 52 40 44 32',[45,35,38,39,43,45]);
  answer(53,6,9,'34',43);thumb(53,12,6,'44',38);
  wave(54,0,'P62 65 50 54 42 30',[42,32,34,37,40,39]);thumb(54,12,6,'42',35);
  wave(55,0,'P60 42 30 52 40 42',[45,36,39,35,39,43]);
  answer(55,6,6,'30',39);pair(55,12,6,'54 44',39,12);
  wave(56,0,'P54 65 52 54 42 -',[42,36,39,36,41,0]);
  answer(56,6,6,'20',42);pair(56,12,6,'64 51',36,13);
  wave(57,0,'P50 52 55 - 50 52',[43,35,38,0,32,36]);
  thumb(57,12,6,'65',38);answer(57,12,6,'52',33);
  wave(58,0,'P64 50 52 - 64 50',[40,32,34,0,30,32]);
  thumb(58,12,3,'62',36);thumb(58,15,3,'67',34);
  thumb(62,0,15,'52',44);answer(62,2,16,'44',38);answer(62,2,10,'20',36);
  thumb(63,0,15,'64',48);answer(63,2,4,'32',40);
  chord(63,6,6,'40 27',46,12);chord(63,12,6,'32 23',41,15);
  thumb(64,0,6,'62',47);chord(64,2,4,'40 20',44,8);
  pair(64,6,6,'57 30 20',54,15);chord(64,12,6,'40 28',51,17);
  thumb(65,0,15,'50',54);chord(65,2,4,'36 28',47,10);answer(65,3,3,'57',43);
  chord(65,6,6,'3e 2e',53,17);chord(65,12,6,'32 22',42,23);
  // Morendo. The last two sweeps travel back over the same strings
  // with progressively less thumb. Leave the final rest unfilled.
  for(const [bar,v] of [[66,46],[68,42]]){
    const first=bar===66?'P60 50 40 44 32 23':'P40 47 37 27 15 1a';
    const second=bar===66?'P64 54 44 32 22 12':'P44 32 22 12 15 19';
    wave(bar,0,first,[v+6,v-6,v-2,v+1,v+5,v+9]);
    wave(bar,6,second,[v+1,v-7,v-3,v,v+6,v+12]);
    wave(bar,12,first,[v,v-9,v-6,v-3,v+2,v+6]);
    wave(bar+1,0,second,[v-1,v-9,v-5,v,v+4,v+8]);
    wave(bar+1,6,bar===66?'P50 58 47 35 26 28':'P50 35 26 2a 35 26',
      [v+5,v-6,v-1,v+2,v+3,v+1]);
    if(bar===66)chord(67,12,6,'58 47',44,20);
  }
  wave(70,0,'P50 35 26 2a 35 26',[46,32,35,40,36,42]);
  thumb(70,12,6,'50',35);
  wave(71,0,'P60 50 40 44 32 23',[49,34,36,39,42,44]);
  for(const [j,tab] of ['27','32','23','37','27','2a'].entries())
    answer(71,6+j*2,5,tab,[44,40,39,36,32,27][j]);
  pair(72,0,12,'60 50 40 37 27',37,45);
}

function fingering(){
  const notes=[];
  function add(bar,x,d,tab,velocity,part,lag,art=''){
    const s=Number(tab[0]),f=parseInt(tab[1],18);
    if(!strings[s]||!Number.isInteger(f)||tab.length!==2)throw Error('Bad tab '+tab);
    notes.push({bar,x,d,tab,s,f,key:strings[s]+f,velocity,part,lag,art,at:beat(bar,x)});
  }
  accompaniment(add);
  const source=notation().filter(a=>a.part==='R');
  for(let bar=1;bar<=72;bar++){
    const line=source.filter(a=>a.bar===bar).sort((a,b)=>a.at-b.at);
    const song=chant[bar].split(' ').filter(Boolean);
    if(song.length!==line.length)throw Error('Phrasing at m.'+bar);
    for(const [i,a] of line.entries()){
      const [tab,mark]=song[i].split(':'),art=mark.slice(2);
      add(bar,a.at,a.d,tab,parseInt(mark,10),0,0,art);
      if((notes.at(-1).key-Math.max(...a.keys)-1)%12)throw Error('Check soprano at m.'+bar+' '+a.at);
    }
  }
  return notes.sort((a,b)=>a.at-b.at||b.part-a.part||b.s-a.s);
}
function performance(clock){
  const all=fingering(),ringing=[];
  // Make the last voice of each spread arrive after the others. A
  // stopped note can ring past an open-string attack on another string.
  // Damp before reusing a string and release before moving the hand.
  for(let i=0;i<all.length;){
    let end=i+1;
    while(end<all.length&&all[end].at===all[i].at)end++;
    const group=all.slice(i,end),{at,bar,x}=group[0];
    i=end;
    const time=clock.seconds(at),song=group.find(n=>!n.part);
    if(song){
      const outer=bar===1||bar===9||bar===59;
      const roll=bar===25||bar===26||bar===72;
      const late=group.length>1?roll?(bar===72?56:36):outer?24:bar>=27&&bar<=50?8:13:0;
      song.lag=Math.max(...group.map(n=>n.lag))+late;
    }
    for(const n of group){
      n.on=time+n.lag/1000;
      n.off=clock.seconds(at+n.d/4)-(n.art==='.'?.098:n.art==='h'?.006:n.part?.014:.01);
    }
    const fits=rows=>{
      const frets=rows.filter(n=>n.f).map(n=>n.f);
      if(!frets.length)return true;
      if(Math.max(...frets)-Math.min(...frets)>4)return false;
      // Barre only across strings at this fret or above. Duplicates
      // separated by an open string need two different fingers.
      const order=rows.slice().sort((a,b)=>a.s-b.s).map(n=>n.f);
      const fingers=order.filter((f,j)=>{
        if(!f)return false;
        const prior=order.slice(0,j).lastIndexOf(f);
        return prior<0||order.slice(prior,j).some(k=>k<f);
      });
      return fingers.length<=4;
    };
    if(new Set(group.map(n=>n.s)).size<group.length||!fits(group))
      throw Error('Check left hand at '+bar+' '+x+' '+group.map(n=>n.tab));
    const keep=group.slice();
    for(const n of ringing.filter(n=>n.off>time-.05).sort((a,b)=>a.part-b.part||b.at-a.at)){
      const change=group.find(q=>q.s===n.s||q.key===n.key);
      if(change)n.off=Math.min(n.off,change.on-(change.art==='h'?.004:.017));
      else if(!fits([...keep,n]))n.off=Math.min(n.off,time-.035);
      else keep.push(n);
    }
    ringing.push(...group);
  }
  for(const n of all){
    const startTime=tick(clock.beat(n.on)),endTime=tick(clock.beat(n.off));
    if(n.off-n.on<.03)throw Error('Short string at m.'+n.bar+' '+n.x+' '+n.tab);
    // The high treble zone of TimGM rings out above the wound strings.
    const shade=n.part?0:n.key>=76?7:n.key>=71?5:n.key>=69?2:0;
    n.note={midiNote:n.key,startTime,endTime,velocity:n.velocity-shade,release:n.art==='.'?56:n.part===2?35:27};
  }
  return all.sort((a,b)=>a.on-b.on);
}
const shape=[
  [1,0,104],[1,7,112],[1,15,120],[2,0,106],[2,10,112],[3,2,108],[3,12,119],[4,12,104],
  [5,0,105],[5,8,115],[6,12,107],[7,9,114],[8,14,97],[9,0,110],[9,9,121],[10,14,108],
  [11,7,119],[12,12,107],[13,6,123],[14,15,100],[15,3,114],[16,4,109],[16,13,99],
  [17,4,118],[18,1,111],[18,12,101],[19,8,111],[20,6,106],[21,9,115],[22,6,110],
  [23,9,120],[24,0,115],[25,0,124],[26,0,111],[26,15,95],[27,4,112],[27,14,117],
  [28,14,109],[29,8,116],[30,17,97],[31,2,109],[32,12,115],[33,12,112],[34,9,119],
  [35,7,121],[36,14,113],[37,6,117],[38,12,121],[39,16,125],[40,0,115],[41,1,124],
  [41,14,113],[42,15,98],[43,4,104],[44,13,114],[45,2,118],[46,14,104],
  [47,4,108],[48,14,114],[49,4,119],[50,8,112],[50,16,94],[51,3,101],[52,10,106],
  [53,9,110],[54,13,101],[55,8,112],[56,12,104],[57,9,108],[58,14,95],[59,7,108],
  [60,8,102],[61,7,112],[62,10,104],[63,6,113],[64,6,117],[65,6,120],[65,15,97],
  [66,8,105],[67,12,112],[68,11,103],[69,14,99],[70,10,102],[71,0,110],[71,13,92],
  [72,1,101],[72,6,95],[72,11,49],[72,14,5]
];
function controls(track,score,clock){
  const channel=track.channel;
  const cc=(number,b,value)=>track.events.push({beat:tick(b),type:'cc',number,value});
  cc(7,0,[120,109,113][channel]);
  let last;
  for(const [i,[bar,x,v]] of shape.entries()){
    const [measure,y,u]=shape[i-1]||shape[0];
    const start=beat(measure,y),d=beat(bar,x)-start,steps=Math.max(1,Math.ceil(Math.abs(v-u)/2));
    for(let j=1;j<=steps;j++){
      const value=Math.round(u+(v-u)*(.5-.5*Math.cos(Math.PI*j/steps)));
      if(last!==value)cc(11,start+d*j/steps,value);
      last=value;
    }
  }
  cc(11,beat(73)-1/ppq,127);
  // Keep pp high harmonics rounded and change the contact point at
  // the reprise. A quiver begins late on selected fretted long notes
  // only. Never bend an entire chord, an open string or a neighbour.
  let lastColor;
  for(const {part,bar,f,art,on,off,note:n} of score){
    if(part!==channel)continue;
    const color=part===2?55:part===1?(bar>=51?44:49):
      (bar>=51?45:bar>=35&&bar<=41?62:bar>=19&&bar<=26?57:51)+(art==='h'?-5:n.velocity>70?3:0);
    if(color!==lastColor)cc(74,Math.max(0,n.startTime-1/ppq),color);
    lastColor=color;
    if(part||!f||art!=='~')continue;
    const start=on+(bar>=51?.31:bar<15?.24:.17);
    const seconds=Math.min(1.75,off-start-.052);
    if(seconds<.29)continue;
    const count=Math.ceil(seconds*32),depth=bar>=51?146:bar<=14?187:bar<=41?261:204;
    for(let j=1;j<=count;j++){
      const u=j/count,phase=2*Math.PI*seconds*u*((bar>=51?3.55:3.86)+.61*u);
      const amount=Math.pow(Math.sin(Math.PI*u),.75)*depth*(Math.sin(phase)+.12);
      track.events.push({beat:tick(clock.beat(start+seconds*u)),type:'bend',value:j===count?0:Math.round(amount)});
    }
  }
  cc(74,beat(73)-2/ppq,64);
}
function create(Project){
  const p={...Project.create(),title,key:'D',ppq,beatsPerMeasure:9,denominator:8,
    clickClocks:36,midiEnd:beat(73)};
  conduct(p);
  Project.events.setKey(p,'F',beat(37));
  Project.events.setKey(p,'D',beat(43));
  p.sections=sections.map(([bar,name],i)=>({name,start:beat(bar),end:beat(sections[i+1]?.[0]??73)}));
  const clock=Project.clock(p),score=performance(clock);
  p.tracks=[
    ['吉他 · 旋律','#c2a3ff',1.47,352,-2],
    ['吉他 · 内声','#79ceb9',1.55,251,-2],
    ['吉他 · 低音','#e2aa70',1.56,237,-2]
  ].map(([name,color,level,release,brightness],channel)=>{
    const t=Project.track('0:24',channel,{channel,name,color,level,roomSend:.29,
      tone:{attack:[7,9,6][channel],release,brightness,resonance:0}});
    t.notes=score.filter(n=>n.part===channel).map(n=>n.note);
    controls(t,score,clock);
    t.events.sort(Project.events.compare);
    t.clips=p.sections.map(s=>({...s}));
    return t;
  });
  Project.events.compile(p);
  return p;
}
module.exports={title,create,performance,fingering};
