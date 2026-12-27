'use strict';
// Gustav Mahler, VIII. Symphonie, Universal Edition 1911, plate 2772/3000.
// Part I, first stanza, pp. 3–12, mm. 1–80. The first choir's final
// syllable in m. 80 overlaps a new stanza. Only the close is taken here.
const {score}=require('./mahler-score');
const title='Mahler VIII · I. Veni, creator spiritus';
function notation(){
  const s=score({
    first:1,last:80,title,keys:[[46,'Db'],[66,'Ab']],
    meters:[[1,4,4],[3,3,4],[4,2,4],[5,4,4],[6,3,4],[7,4,4],
      [32,3,4],[33,2,4],[35,3,4],[36,2,4],[37,4,4],
      [74,3,4],[75,2,4],[76,4,4],[79,2,4],[80,4,4]],
    labels:{S:'独唱群',L:'单簧管与低音单簧管',P:'大管与低音大管',T:'小号',O:'管风琴'},
    patches:{P:70,W:41},levels:{P:85,O:105,R:96,T:85,S:107,A:99,B:97,Q:93,W:78},
    releases:{A:306,B:302,Q:316,S:381,V:292,W:295,C:284,O:475,P:260,K:454},
    colours:{T:[[5,-17],[6,-15],[7,-13],[8,0]],R:[[5,-6],[6,-5],[7,-4],[8.5,0]]},
    form:[
      [1,'Allegro impetuoso'],
      [2,'Veni, creator spiritus'],
      [5,'Nicht eilen'],
      [8,'1 · Coro I'],
      [10,'Coro II'],
      [13,'2 · Veni'],
      [21,'3 · Tenori e bassi'],
      [27,'4 · Crescendo'],
      [31,'5 · Mentes tuorum'],
      [37,'6 · Visita'],
      [42,'Ritenuto'],
      [46,'7 · A tempo'],
      [52,'8 · Imple superna gratia'],
      [56,'9 · Soli'],
      [62,'10 · Quae tu creasti'],
      [66,'Nicht schleppen'],
      [73,'11 · Pectora'],
      [76,'Nachgeben']
    ],
    // Main Allegro, the Ritenuto at 42, a slightly broader A tempo
    // and finally Nachgeben. The quarter-note pulse spans meter changes.
    conduct:[
      [1,142,107],[1.5,146,111],[2,151,111],[2.7,154,105],[3,152,101],
      [3.7,157,106],[4,156,104],[5,152,110],[5.5,153,104],[6,149,108],
      [6.65,144,103],[7,143,105],[7.75,146,100],[8,147,109],[8.7,149,100],
      [9,151,105],[9.55,153,102],[10,150,109],[10.6,151,101],[11,153,99],
      [11.7,155,103],[12,154,107],[12.75,152,100],[13,153,103],[13.5,151,108],
      [14.3,155,102],[15,156,105],[16,154,102],[16.5,151,100],[17,150,107],
      [17.8,154,105],[18,155,110],[18.6,155,101],[19,151,95],[20,149,105],
      [21,152,104],[21.8,154,97],[22.6,155,103],[23,155,100],[23.75,157,106],
      [24.4,157,102],[25,158,106],[25.8,156,104],[26,154,110],[27,152,102],
      [27.5,153,96],[28,155,103],[29,158,107],[30,157,106],[31,151,108],
      [31.7,154,99],[32,151,102],[33,156,104],[34,159,102],[35,154,108],
      [36,159,104],[37,155,107],[37.7,158,101],[38,159,105],[39,158,107],
      [40,159,110],[41,156,112],[42,146,104],[42.9,136,94],[43,132,87],
      [43.75,124,82],[44,121,78],[44.7,112,72],[45,108,69],[45.9,103,62],
      [46,137,72],[46.5,140,76],[47.6,141,75],[48,136,80],[48.8,136,71],
      [49,140,78],[50,143,81],[50.7,140,77],[51.7,135,72],[52,134,66],
      [53,136,72],[54,140,74],[55,139,71],[56,140,78],[56.7,143,82],
      [57.5,141,76],[58,139,83],[59,141,79],[60,144,86],[61,141,80],
      [62,139,72],[63,141,77],[64,140,75],[65,136,72],[65.8,133,68],
      [66,142,68],[66.75,144,72],[67,143,74],[68,145,77],[68.9,142,71],
      [69.7,144,76],[71,143,73],[72,142,77],[72.9,139,69],[73,140,72],
      [74,142,74],[75,137,78],[76,128,73],[76.7,125,76],[77,128,74],
      [78,125,77],[78.6,119,73],[79,112,69],[79.75,102,66],[80,99,64],[81,96,58]
    ],
    balance:{
      'ABQ':[[1,-3],[2,3],[3,0],[5,4],[8,1],[10,3],[13,0],[16,1],[18,-2],[21,3],
        [26,1],[31,1],[37,2],[42,1],[46,-3],[66,1],[73,0],[80,1]],
      'B':[[15,0],[16,3],[19,5],[25,3],[27,0],[31,3],[39,0]],
      'Q':[[8,0],[10,2],[13,-3],[17,1],[20,3],[27,2],[30,0],[31,2],[36,-2],[39,1]],
      'VWC':[[1,-5],[5,-6],[8,-6],[13,-10],[16,-9],[17,-11],[19,-14],[21,-15],
        [24,-9],[27,-11],[31,-7],[34,-10],[42,-8],[46,-6],[52,-5],[66,-8],[73,-4]],
      'FLP':[[1,-4],[8,-10],[10,-8],[13,-10],[17,-10],[19,-12],[21,-14],[26,-10],
        [28,-8],[31,-9],[39,-10],[43,-6],[46,-7],[54,-7],[58,-4],[61,-5],[66,-6],[76,-8]],
      'HTR':[[5,-1],[5.43,1],[6,3],[6.61,0],[7,4],[7.75,1],[8,-7],[13,-5],[17,-3],[20,-6],[27,-8],[31,-6],[37,-9],[42,-7],[46,-2],[54,-6]],
      'O':[[1,3],[1.9,1],[2,-6],[5,-5],[17,-4],[21,-9],[37,-10],[42,-5],[46,-8],[60,-6]],
      'K':[[5,0],[5.45,3],[6,4],[7,0],[17,-8],[30,-6]],
      'S':[[46,6],[48,8],[52,3],[56,5],[60,2],[62,5],[66,2],[74,7],[78,0]]
    }
  });
  const {line:l,span:h,add:n,roll,cc}=s;
  // An isolated brass answer above a single timpani roll. Set these
  // desks back just here. The regular seating resumes at rehearsal 1.
  for(const [id,vol,room,normal,send] of [['T',80,69,85,44],['R',93,60,96,37]]){
    cc(id,4.875,7,vol);cc(id,4.875,91,room);
    cc(id,8,7,normal);cc(id,8,91,send);
  }
  cc('K',4.875,91,57);cc('K',6.25,91,30);
  cc('O',4,91,56);cc('O',6.25,91,35);
  // p. 3. Low E-flat, bass clarinet in B-flat (down a major ninth),
  // four bassoons, contrabassoon and unison bass strings. Manual enters
  // on beat three. Only the organ pedal remains beneath the two choirs.
  l('L',1,'F3! | ~:.5 -',-14);
  l('P',1,'Eb2! | ~:.5 -');
  l('P',1,'Eb2 | ~:.5 -',-12,-3);
  l('C',1,'Eb1+Eb2! | ~:.5 -');
  h('O',1,5.25,'Eb2+Eb3',0,5);
  l('O',1,'- G3+Bb3+Eb4+G4+Bb4+Eb5! | ~:.5 -',0,6);
  const upper='Eb5!:2 Bb4, - | Ab5^:2 G5:.75 F5:.25 | Eb5! F5! | Bb4!:.75 Bb4:.25 Bb4, -:2';
  const alto='Eb5!:2 Bb4, - | C5+Eb5:2 Bb4+Eb5:.75 Ab4+Eb5:.25 | G4+Bb4! Ab4+Bb4! | Bb4!:.75 Bb4:.25 Bb4, -:2';
  l('A',2,upper);
  l('A',2,alto,0,-2);
  l('B',2,'Eb4!:2 G3+Bb3, - | Eb4+Ab4^:2 Eb4+G4:.75 D4+F4:.25 | Eb4! F4! | G4!:.75 G4:.25 G4, -:2');
  l('B',2,'Bb3+Eb4!:2 Eb3, - | C4:2 Bb3:.75 Ab3:.25 | G3+Bb3! Ab3+Bb3! | Bb3!:.75 Bb3:.25 Bb3, -:2',0,-2);
  l('Q',2,upper);
  // The identical alto line is already complete in choir I.
  l('Q',2,'G3+Bb3!:2 Eb4+G4, - | Eb4+Ab4:2 Eb4+G4:.75 D4+F4:.25 | Eb4! F4! | Eb4!:.75 Eb4:.25 Eb4, -:2',0,-2);
  l('Q',2,'Eb3+G3!:2 Eb4, - | C4:2 Bb3:.75 Ab3:.25 | G3+Bb3! Ab3+Bb3! | Eb3+G3!:.75 Eb3+G3:.25 Eb3+G3, -:2',0,-3);

  // The two-note answer is attacked off the downbeat. F trumpets and
  // trombones give it different rhythms. The lower staff is in bass clef.
  l('W',5,'Eb3.:1 -');
  l('C',5,'Eb2+Eb3.:1 -');
  roll('K',5,0,4,'Eb2',17,2,-6);
  l('R',5,"- Eb3! Bb2! Ab3! | G3:.75 F3:.25 Eb3 Eb4 | ~ D4:.75 C4:.25 Bb3 A3:.75 G3:.25 | F3!",0,3);
  l('T',5,"-:2 D4+F4+Bb4!:.5 -:.5 Bb3+D4+F4!:.5 -:.5 | G4+Bb4+Eb5:2 F4+Bb4+C5+D5 Eb4+A4+C5 | Bb4+D5+F5! Bb4+C#5+G5!",-7,4);

  // 1. The first and second choruses answer in different tessituras.
  l('A',8,'D5!:2 Bb4, - | Eb5 D5:.75 C5:.25 Bb4 C5 | F4:.75 F4:.25 F4, -:2');
  l('A',8,'Bb4+D5:2 F4+Bb4, - | Bb4+Eb5 D5:.75 Bb4+C5:.25 Bb4 C5 | F4:.75 F4:.25 F4, -:2',0,-2);
  l('B',8,'F4!:2 D4, - | G4 F4:.75 Eb4:.25 D4+G4 Eb4+G4 | F4:.75 F4:.25 F4, -:2');
  l('B',8,'Bb2!:2 Bb3, -');
  l('Q',10,'Bb4!:2 F4, - | C5 Bb4:.75 A4:.25 G4 F4 | F4:2 Eb4 D4 | C4,:1 -');
  l('Q',10,'D4:2 D4, - | Eb4+F4:2 Bb3+D4 Bb3+F4 | F4:2 Eb4 D4 | C4,:1 -',0,-2);
  l('Q',10,'Bb2!:2 Bb3, - | F3:2 G3 A3 | G3+Bb3 B3 | G3+C4,:1 -',0,-3);
  l('B',11,'-:3 D3 | Eb3:2 F3:1.5 Eb3:.5 | Eb3:.75 D3:.25 C3 Ab3+C4!:2 | Ab3+C4,:1 - | - Ab3 Eb3 C4');
  l('Q',15,'- Ab3 Eb3 C4');
  l('A',13,'- Ab4! | Eb4, - Db5 C5:.75 Bb4:.25 | Eb5:2 D5+F5:.5 -:.5 Eb5');
  l('A',14,'Eb4, - Ab4+Db5 Ab4+Bb4:.75 G4+Ab4:.25 | Ab4+C5:2 G4+Ab4:.5 -:.5 G4+Bb4',0,-2);
  l('B',13,'- Eb4+Ab4! | C4+Eb4, - F4 Eb4:.75 Db4:.25 | Ab4 Ab3, - Ab4');

  // pp. 3–4. Muted bass drum is not added to the E-flat. The wind
  // pedal is carried by bass clarinet and bassoons, with contrabass.
  h('L',8,10,'C4',-14);
  h('P',8,10,'Bb1+Bb2');
  h('C',8,10,'Bb1+Bb2');
  l('R',9,'- G3 Eb3:.75 D3:.25 C3 | Bb2,:1 -');
  for(const id of ['V','W']){
    l(id,8,'Bb4:.075 D5:.075 F5!:1.35 Eb6:.5 A5 Bb5 D5 G5 | F5:3 Eb5 | Bb3+F4+D5:2 F4:1 F4 C5 D5');
    l(id,11,'Eb5:1/3 G5:1/3 F5:1/3 D5:1/3 Eb5:1/3 C5:1/3 Bb4:.12 Bb5:1.88');
  }
  l('W',8,'Bb3+F4+Bb4!:1 -',0,-1);
  l('W',10,'F3+C4+Bb4!:1 -',0,-3);
  l('C',10,'Bb1+Bb2! | F2+F3:2 G2+G3! D2+D3! | Eb2+Eb3!:2 F2+F3!:1.5 Eb2+Eb3:.5 | Eb2+Eb3:.75 D2+D3:.25 C2+C3 Ab2+Ab3!:2 | ~ | ~:1 -');
  const lift='Bb5 G5 D6! C6! B4:.10 B5^:1.9 | Bb5 G5 Eb6! D6! C6:1.5 D6:.5';
  l('V',12,lift);
  l('W',12,lift,0,-4);
  l('W',11,'-:2 Bb4 | Bb4 G4 D5! C5! B4:2 | Bb4 G4 Eb5! D5! C5:1.5 D5:.5',0,-3);
  l('W',11,'-:2 Bb3 | Bb3 G3 D4 C4 B3:2 | Bb3 G3 Eb4 D4 C4:.5 -:1.5',0,-4);
  const highRun='Eb6 F6 G6 Ab6 F6 G6 Ab6 Bb6';
  l('V',14,highRun+' | C7^:2 C7 Ab6 C6 F6');
  l('W',14,'Eb5 F5 G5 Ab5 F5 G5 Ab5 Bb5 | Ab4+Eb5+C6:2 C6 Ab5 C5 Eb5');
  // Schalltrichter auf. The bells are raised. The trill's final turn
  // is deliberately faster than its first oscillation.
  for(const id of ['F','L']){
    const shift=id==='F'?0:-2;
    l(id,10,id==='F'?'F5!:1.5 Eb6:.5 A5 Bb5 F5 G5':'G5!:1.5 F6:.5 B5 C6 G5 A5',shift);
    const main=id==='F'?'A5':'B5',upper=id==='F'?'Bb5':'C6',lower=id==='F'?'G5':'A5';
    let z=0;
    for(const [i,d] of [.29,.24,.23,.22,.22,.21,.21,.20,.20,.20,.19,.18,.17].entries()){
      n(id,11,z,d,i%2?upper:main,shift,i===0?1:-5);z+=d;
    }
    n(id,11,z,(3-z)/2,lower,shift,-4);
    n(id,11,(z+3)/2,(3-z)/2,main,shift,-3);
    n(id,11,3,1,upper,shift,1);
  }
  // Oboe and B-flat clarinets take the violin turn in inversion.
  l('F',11,'-:3.5 Bb4:.5 | Bb4 G4 D5 C5 B4:1 B5:1 | Bb5 G5 Eb6! D6! C6:1 C5:.5 D5:.5',0,-5);
  l('L',12,'C6 A5 E6! D6! C#6:1 C#5:1 | C5 A4 F5! E5! D5:1.5 E5:.5',-2);
  l('F',13,'-:2 C6!:1.5 D6:.5 | '+highRun+' | C7:2 C7 Ab6 C6 F6');
  l('F',14,'Eb5 F5 G5 Ab5 F5 G5 Ab5 Bb5 | C6:.5 -',0,-4);
  l('L',14,'F5 G5 A5 Bb5 G5 A5 Bb5 C6 | D6:.5 -',-2,-3);
  l('L',13,'- Bb3 | ~ | ~:1 -',-14);
  l('P',13,'- Ab1+Ab2+Ab3 | ~ | ~:1 -');


  // p. 5. First chorus completes its "veni" as the second re-enters.
  l('A',16,'Eb5:1 F5:.5 -:.5 G5:2 | G5 F5 G5 Ab5 Bb5:2 | ~:2 Bb4, -');
  l('A',16,'Ab4+C5:1 Ab4+Bb4:.5 -:.5 B4 C5 | ~:2 G4, -',0,-3);
  l('B',16,'Ab3, - G4 E4 | C4,:1 -');
  const lowAnswer='Ab3:2 D4 C4:.75 Bb3:.25 | Ab3 G3:.75 F3:.25 Eb3, -';
  for(const id of ['B','Q'])l(id,16,lowAnswer);
  l('Q',17,'- Eb5! | Bb4, - G5:2 | D5, - Eb5:.5 B4:.5 C5:.5 G4:.5 | Ab4:.5 F4:.5 G4:.5 Ab4:.5 Bb4:2 | Eb4,:1 -');
  l('Q',17,'- Bb4+Eb5! | F4+Bb4, - Bb4+Eb5:2 | B4+D5, - Eb5:.5 B4:.5 C5:.5 G4:.5 | Ab4:.5 F4:.5 G4:.5 Ab4:.5 Bb4:2 | Eb4,:1 -',0,-4);
  l('Q',17,'- G4! | D4, - Bb3:2 | G4, - G4 F4:.75 Eb4:.25 | C4:2 Bb3, -');
  for(const id of ['B','Q']){
    l(id,21,'Eb3!:1.75 Eb3:.25 Eb3, -',0,5);
  }
  // Choir II's rise and the off-beat "Veni" of the trumpets.
  l('T',17,'- G4! D4! C5! | ~ Bb4:.75 Ab4:.25 G4:2 | Eb5:2 D5:.75 Ab4:.25 Bb4:.75 F#4:.25 | G4:2/3 F4:1/3 Eb4.:1/3 D4.:1/3 C4.:1/3 F4:2 | Bb3:.5 -',-7,5);
  roll('K',17,2,2,'Bb2',10,-6,-10);
  roll('K',18,0,4,'Bb2',19,-10,-13);
  roll('K',19,0,2,'Bb2',9,-13,-20);
  l('K',20,'-:3 Bb2! | Eb2:1 -',0,2);
  h('O',17.5,19.75,'Bb2');
  l('O',17,'- D3+F3+Bb3+Bb4+D5+F5+Bb5! | ~ D3+F3+Bb3+Bb4+D5+G5 | B2+D3+Ab3+B4+D5+Ab5:2 B2+D3+Ab3+B4+D5+Ab5 - | Ab3+C4+F4+Ab4+C5+F5:2 G3+Bb3+F4+Bb4+Eb5 Ab3+Bb3+Ab4+D5 | Eb3+G3+Eb4+G4+Eb5:.5 -');
  l('L',16,'-:2 A4 D4 | G3:2 C4 -',-14);
  l('P',16,'-:2 G2+G3 C2+C3 | F2+F3:2 Bb1+Bb2 -');
  l('C',16,'-:2 G2+D3+A3!:.5 -:.5 C2+G2+E3+Bb3!:.5 -:.5 | F2+F3! Bb1+Bb2! | ~ | ~:2 Bb2+Bb3 G2+G3 Eb2+Eb3 C2+C3 | Ab1+Ab2:2 F1+F2:.5 -:.5 Bb1+Bb2:.5 -:.5');
  l('W',16,'-:2 G3+D4+A4!:.5 -:.5 C3+G3+E4+Bb4!:.5 -:.5 | F3+C4+Ab4!:.5 -',0,-4);
  const ascent='G5 F5 G5 Ab5 Bb5 C6 D6 Eb6';
  l('F',16,'-:3 G5 | '+ascent+' | F6 G6 Ab6 Bb6 C6 D6 Eb6 F6 | G6:.5 -');
  l('F',17,'-:2 Bb4 C5 D5 Eb5 | F4 G4 Ab4 Bb4 C5 D5 Eb5 F5 | G5:.5 -',0,-5);
  l('L',16,'-:3 A5 | A5 G5 A5 Bb5 C6 D6 E6 F6 | G5 A5 Bb5 C6 D6 E6 F6 G6 | Bb4:.5 -',-2,-1);
  l('L',19,'-:2 C5 A4 F4 D4 | Bb3:2 G3:.5 -:.5 C4:.5 -:.5',-14);
  l('P',19,'-:2 Bb2+Bb3 G2+G3 Eb2+Eb3 C2+C3 | Ab1+Ab2+Ab3:2 F2+F3:.5 -:.5 Bb2+Bb3:.5 -:.5');
  l('F',20,'F4:2 Eb4 D4 | Eb4:.5 -',0,-2);
  l('L',20,'D4:2 C4 Bb3 | A3:.5 -',-2);
  // String triplets become eighths at the upward bow. The octave
  // grace note at 19 is taken out of the first beat, then into a
  // slurred run of sixteenths, detached after the turn.
  const sweep='D6 Eb6 C6 G5 Ab5 F5 D5 Eb5 B4 C5 D5 E5 | G5:1/3 F5:1/3 E5:1/3 F5:1/3 G5:1/3 Ab5:1/3 Eb5:.10 Bb5:.40 C6:.5 D6:.5 Eb6:.5 | F5 G5 Ab5 Bb5 C6 D6 Eb6 F6';
  const fall='G5:.1 G6:.9 G6 F6 Eb6 D6 Eb6 D6 C6 B5 C6 Bb5 Ab5 G5';
  const turn='Ab5:.25 G5:.25 F5:.25 E5:.25 F5:.25 G5:.25 Ab5.:.25 C6.:.25';
  for(const id of ['V','W'])l(id,16,sweep+' | '+fall);
  l('V',20,turn+' Eb6:.24 F6:.22 Eb6:.21 F6:.21 Eb6:.20 F6:.20 Eb6:.20 F6:.20 D6:.16 Eb6:.16 | F6,:.5 -');
  l('W',20,turn+' Eb6:.5 -:.5 Bb3+D4:.5 -:.5');
  l('W',19,fall+' | '+turn+' Ab4+Eb5:.5 -:.5 Eb4+G4:.5 -:.5',-12,-4);
  l('F',20,'-:2 Eb6:.4 F6:.33 Eb6:.3 F6:.27 Eb6:.3 D6:.2 Eb6:.2 | F6,:.5 -');


  // 3. The footnote on p. 5 asks the strings to leave the low male
  // voices audible. Keep the figure underneath them, not a doubled lead.
  const runs='Eb4 D4 C4 Bb3 C4 G3 C4 F4 | G4 F4 Eb4 D4 Eb4 F4 D4 C4 | Bb3 Eb4 G4 Bb4 C5 A4 Bb4 C5 | D5 C5 Bb4 Ab4 G4 Eb4 G4 Bb4';
  l('W',21,runs,0,-5);
  l('V',22,runs.slice(runs.indexOf('|')+1),0,-6);
  const ground='Eb3 D3 C3 Bb2 C3 G2 C3 F3 | G3 F3 Eb3 D3 C3 D3 Bb2 Ab2 | G2 Bb2 Eb3 G3 A3 F3 G3 A3 | Bb3:1 C4 D4 Eb4 C4 Bb3 G3 | Eb3 D3 C3 Bb2 A2 F2 G2 Bb2 | Eb3:1 D3 C3 B2:1 C3 Bb2';
  l('C',21,ground,0,-3);
  l('C',21,ground,-12,-4);
  l('P',21,ground,0,-4);
  l('P',21,ground,-12,-7);
  l('L',21,'F4 E4 D4 C4 D4 A3 D4 G4 | A4 G4 F4 E4 D4 E4 C4 Bb3 | A3 C4 F4 A4 B4 G4 A4 B4 | C5:1 D5 E5 F5 D5 C5 A4 | F4 E4 D4 C4 B3 G3 A3 C4 | F4:1 E4 D4 C#4:1 D4 C4',-14,-3);
  l('V',25,'Eb5:.11 G5:1.89 F5 Eb5:.5 C5:.5 | Eb5:.1 Ab5:1.9 G5 F5 Eb5 G5');
  l('W',25,'G3:.055 Eb4:.055 Eb5:1.89 C5 Bb4 | D5:.1 F5:2.9 Eb5 C5',0,-2);
  l('W',25,'Bb4:2 F4 G4 | B4:1.5 C5:.5 D5 G4:.5 Eb5:.5',0,-5);
  const lower='Bb3:1.5 C4:.5 Eb3 G3 Bb3 C4 | Eb4:2 F4:1.5 Eb4:.5 | D4 C4 Bb3 Ab3 G3 Eb3 G3 Bb3';
  l('B',22,lower,0,4);
  l('B',25,'G4:2 F4 Eb4:.5 C4:.5 | Ab4:2 G4 F4 Eb4 C4 | Ab3,:1 -',0,3);
  l('Q',22,'Bb3:1.5 C4:.5 Eb3 G3 Bb3 C4 | Eb4:2 F4, -',0,3);
  l('Q',23,'-:2 F4:1.5 Eb4:.5 | D4 C4 Bb3 Ab3 G3 Eb3 G3 Bb3 | G4:2 F4, - | -:3 C4!',0,4);
  l('A',24,'-:3.5 Bb3!:.5 | G4:2 F4 Eb4:.5 C4:.5 | Ab4:2 G4 F4 Eb4 G4 | C5,:1 -');
  l('Q',24,'-:3.5 Bb3!:.5 | G4:2 F4 Eb4:.5 C4:.5 | Ab4:2 G4 F4 Eb4 C4 | C5,:1 -',0,-2);

  // pp. 6–7. The rising chromatic arc spans four measures over
  // "Veni, creator" in the bass. Upper strings play an octave above.
  const arcStart='C5:2 C5 Bb4 C5 D5 | Eb5 D5 Eb5 F5 G5:2 | ~:2 G5 Ab5 Gb5 Fb5';
  const arc=arcStart+' | D5 Eb5 Bb5:1 Bb5 Ab5 G5 F5 | Eb5,:.5 -';
  l('A',26,'-:3 F4:.5 Ab4:.5 | '+arcStart+' | Bb5:2 Bb5 Ab5 G5 F5 | Eb5,:1 -',0,2);
  l('V',27,arc,12,-1);
  l('W',27,arc,0,-2);
  l('W',27,'Eb3+C4+Bb4!:1 -',0,-3);
  l('F',26,'-:3 Eb5:.5 G5:.5');
  l('F',27,arc,12,-4);
  l('F',27,arcStart+' | D5:.5 Eb5:.5 Bb5:.5 -:2.5',0,-6);
  l('L',26,'C#5:1.5 D5:.5 E5 F5:.5 A5:.5 | D6,:1 -',-2,3);
  l('B',27,'Ab3^:3 G3 | Gb3:2 F3 E3 | Eb3 Ab2:2 A2 | Bb2,:1 -',0,4);
  const bassLine='Ab2!:2 Ab3! G3! | Gb3:2 F3 E3 | Eb3 Ab2:2 A2 | Bb2';
  l('C',27,bassLine);
  l('C',27,bassLine,-12,-3);
  l('P',27,bassLine);
  l('P',27,bassLine,-12,-4);
  l('L',27,'Bb3:2 Bb4 A4 | Ab4:2 G4 F#4 | F4 Bb3:2 B3 | C4',-14,-1);
  // Divided second chorus and the first pair of horns answer the
  // climbing line with shorter, chromatically inflected figures.
  l('Q',26,'-:3 C4 | Ab3:2 Db4:1.5 C4:.5 | B3 G3 | Bb3 E3 Ab3 Gb3');
  l('Q',27,'D4+F4:.5 C#4+E4:.5 D4+F4:.5 F4+Ab4:.5 C4+Eb4 F4 | Gb4:1.5 F4:.5 Eb4 D4 | Db4:1.5 C4:.5 Cb4:2');
  l('H',26,'-:3 G4 | A4+C5:.5 G#4+B4:.5 A4+C5:.5 C5+Eb5:.5 G4+Bb4 C5:.5 G4:.5 | G4+Db5:1.5 C5:.5 D4+Bb4 D4+A4 | D4+Ab4:1.5 G4:.5 Bb3+Gb4:2',-7,-3);
  l('H',28,'Gb4 | F4:2 Eb4 Db4',-7,-3);


  // p. 7. On "Mentes tuorum visita" the two choirs trade the
  // accented figure, first the lower and then the upper voices.
  l('Q',30,'Eb4 E4 Bb4:.5 F4:.5 Eb4:.5 D4:.5 | Eb4,:1 -');
  l('Q',30,'G3+Bb3 Db4 Ab3+Cb4 Bb3 | G3+Bb3,:1 -',0,-3);
  l('H',30,'D4+Bb4 F4+B4 Eb4+Eb5:.5 C5:.5 F4+Bb4:.5 A4:.5 | D4+Bb4,:.5 -',-7);
  roll('K',30,0,4,'Bb2',18,-5,-1);
  l('K',31,'Eb2!:1 -',0,2);
  l('C',31,'Eb2+Eb3.:.5 -');
  l('P',31,'Eb2+Eb3.:.5 -');
  l('L',31,'F3.:.5 -',-14);
  l('Q',31,'Eb5!:2 C5, - | Eb5:2 D5:.75 C5:.25 | Bb4! C5! | G4:.75 G4:.25 G4,');
  l('Q',31,'G4+Bb4:2 F4+Ab4, - | G4+Bb4 | ~:1 Eb4+G4 | D4+G4:.75 D4+G4:.25 D4+G4,',0,-2);
  l('B',31,'- Eb3! Bb2! Ab3! | G3:.75 F3:.25 Eb3 Eb4! | ~ D4:.75 C4:.25 | B3 A3,:.5 -:.5');
  l('B',32,'-:2 Eb4! | ~ D4:.75 C4:.25 | B3 A3:.5 G3:.5 | G4:2 F#4 | E4:.75 D#4:.25 C#4,');
  l('A',35,'E5!:2 D5:.75 C5:.25 | B4 C#5 | Ab4:.75 Ab4:.25 Ab4 Db5!:2');
  l('A',35,'G4+C5 | E4+G#4 F4+Ab4 | C4+E4:.75 C4+E4:.25 C4+E4 F4+Ab4:2',0,-3);
  l('R',31,'- Eb3! Bb2! Ab3! | G3:.75 F3:.25 Eb3 Eb4! | ~ D4:.75 C4:.25 | B3,:.5 -');
  l('F',31,'G4+Bb4+Eb5:2 F4+Ab4+C5:.5 -:1.5 | G4+Bb4+Eb5:2 Eb5:.5 -:.25 C5:.25 | G4+Bb4:.5 -:.5 Eb4+Ab4+C5:.5 -:.5 | B3+D4+G4:.5 -');
  l('L',31,'A4+C5+F5:2 G4+Bb4+D5:.5 -:1.5 | A4+C5+F5:2 F5:.5 -:.25 D5:.25 | A4+C5:.5 -:.5 F4+A4+D5:.5 -:.5 | C#4+E4+A4:.5 -',-2);
  l('W',31,'Eb5:2 C5:.5 -:1.5 | Eb5:2 D5:.75 C5:.25 | Bb4:.5 -:.5 C5:.5 -:.5 | B3+G4:.5 -');
  l('W',31,'Eb3+G4+Bb4:2 Eb4+Ab4:.5 -:1.5 | G4+Bb4:2 G4+Bb4:1 | ~:.5 -:.5 Eb4+G4:.5 -:.5 | D4+G4:.5 -',0,-4);
  l('C',33,'Eb4:.5 -:.5 D4:.75 C4:.25 | B3:.5 -:.5 A3:.75 G3:.25 | G4:.5 -');
  l('H',34,'F#4!:.5 -:.5 E4:.5 -:.25 D4:.25 | D5:2 C#5 | B4:.75 A#4:.25 G#4 | D#4:.5 -',-7,4);
  // From here the printed trumpets are in B-flat.
  l('T',35,'A4+D5+F#5!:2 F#5:.5 -:.25 D5:.25 | F4+Bb4+Db5:.5 -:.5 F4+Bb4+Eb5:.5 -:.5 | D4+F4+Bb4:.5 -',-2);

  // 6. Eighth-note "Veni!" calls at an octave, then the response
  // moves a bar at a time through four registers above a low A-flat.
  l('Q',37,'-:3 Ab4! | Eb4 Db5 C5:.75 Bb4:.25 Ab4 | Ab5! | G5:1.5 F5:.5 Eb5:2 | ~:2 Db5, - | - C5:.75 Bb4:.25 Ab4, -');
  l('Q',37,'- Ab3! Eb3! Db4! | C4:.75 Bb3:.25 Ab3, -:2');
  l('Q',38,'C4:.75 Bb3:.25 Ab3 Ab4:2 | G4:.75 F4:.25 Eb4 Db4:.75 C4:.25 Bb3 | Ab3 | ~ | ~ | Ab3,');
  l('Q',39,'- Ab4! Eb4! Db5! | Ab4 Eb4 Db5 C5:.75 Bb4:.25 | Ab4,');
  l('A',38,'Ab4!:.5 -:.5 F5:2 Ab4!:.5 -:.5 | F5:2 Ab4, - | Ab5! Ab4!:.5 -:.5 Ab5! Ab4!:.5 -:.5');
  l('A',38,'C4+Eb4:.5 -:.5 Ab4+Db5:2 C4+Eb4:.5 -:.5 | Ab4+Db5:2 Ab4, - | Db5+F5 Ab4:.5 -:.5 Db5+F5 Ab4:.5 -:.5',0,-2);
  l('A',41,'- F5+Ab5! | ~ | F5+Ab5:2 Eb5+Gb5 Db5+F5 | Eb5 F5 Db5 Bb4, | C5 Db5 Bb4 G4,');
  l('A',41,'- Db5 | ~ | ~ | Gb4 Ab4 F4 Db4, | Ab4:2 G4 E4,',0,-3);
  l('A',44,'Ab4:3 Ab4,',0,-3);
  const visita='-:3 Ab3! | Eb3 Db4 C4:.75 Bb3:.25 Ab3';
  l('B',40,visita+' | Ab4! | ~ | ~:1.5 Ab3:.5 Ab3,:2 | Eb4 F4 Db4 Bb3,');
  const mentes=visita+' | Gb3:.75 F3:.25 Eb3 Db3:.75 C3:.25 Bb2 | Ab2! | ~ | Ab2,';
  l('B',40,mentes,0,1);
  l('Q',40,mentes,0,1);

  // The brass and divided winds contract from tutti to piano. At the
  // end of p. 8 the five-flat signature precedes the A tempo.
  for(const id of ['V','W'])l(id,37,'C4+Eb4+Ab4.:1 -:2 Ab4! | Eb4 Db5 C5:.5 -:.25 Bb4:.25 Ab4');
  l('V',39,'Ab5 | ~ | - Db5 | Db5 C5:.5 -:.25 Bb4:.25 Ab4:2 | ~');
  l('W',37,'- Ab3! Eb3! Db4! | C4:.5 -:.25 Bb3:.25 Ab3, -:2 | - Ab4! Eb4! Db5! | Ab4! Eb4! Db5! C5:.75 Bb4:.25 | Ab4 Db5 | ~:1 C5:.5 -:.25 Bb4:.25 Ab4:2 | ~',0,-2);
  l('W',39,'- Ab4! Eb4! Db5! | Ab4! Eb4! Db5! C5:.75 Bb4:.25 | Ab4,:1 -',-12,-4);
  l('C',37,'- Ab3! Eb3! Db4! | C4:.5 -:.25 Bb3:.25 Ab3 Ab4:2 | G4:.5 -:.25 F4:.25 Eb4 Db4:.5 -:.25 C4:.25 Bb3 | Ab3 | ~');
  l('L',37,'Bb3 | ~ | ~:1 -',-14);
  l('P',37,'Ab1+Ab2 | ~ | ~:1 -');
  l('C',37,'Ab1 | ~ | ~:1 -',0,-4);
  l('O',37,'Ab2 | ~ | ~:1 - | - | Ab2',0,1);
  l('O',39,'Db4+F4+Db5+F5+Ab5 Ab3+Eb4+Ab4+Eb5 | Db4+F4+Db5+F5+Ab5 Ab3+Eb4+Ab4+Eb5 Db4+F4+Db5+F5+Ab5 Ab3+Eb4+Ab4+Eb5 | Ab3+Db4+F4+Ab4+Db5+F5+Ab5!');
  l('F',39,'- Ab4! Eb4! Db5! | Ab4! Eb4! Db5! C5:.75 Bb4:.25 | Ab4 - Db5+F5+Ab5!:2 | ~ | ~:1 -');
  l('L',39,'- Bb4! F4! Eb5! | Bb4! F4! Eb5! D5:.75 C5:.25 | Bb4 - Eb5+G5+Bb5!:2 | ~ | Eb5+G5+Bb5:2 F5+Ab5 Eb5+G5 | F5 G5 Eb5 C5 | D5 Eb5 C5 A4',-2);
  l('L',40,'Bb4',-14,-3);l('P',40,'Ab3',0,-3);
  l('H',39,'Ab4+C5!:.5 ~:1.5 Eb4+Bb4:.5 -:1.5 | Ab4+C5! Eb4+Bb4:.5 -:.5 Ab4+C5! Eb4+Bb4:.5 -:.5',-7);
  l('H',42,'Eb5! | ~:1 - | Db5 Eb5 C5 Ab4 | Bb4 C5 Ab4 F4,',-7);
  l('T',42,'Eb4+Eb5!:2 Bb3+Bb4! Ab4+Ab5! | G4+G5:1.5 F4+F5:.5 Eb4+Eb5:2 | ~ D4+D5:.75 C4+C5:.25 Bb3+Bb4:2 | ~,:1 -',-2,3);
  l('R',40,visita+' | Ab4!:1 -');
  l('F',42,'F5+Ab5 | ~:2 Eb5+Gb5 Db5+F5 | Eb5 F5 Db5 Bb4 | Ab4:2 G4 E4,');
  const descent='Gb3:.75 F3:.25 Eb3 Db3:.75 C3:.25 Bb2';
  for(const id of ['C','P']){
    l(id,42,descent+' | Ab2'+(id==='C'?' | ~ | ~':''));
    l(id,42,descent+' | Ab2'+(id==='C'?' | ~ | ~':''),-12,-3);
  }
  l('L',42,'Ab4:.75 G4:.25 F4 Eb4:.75 D4:.25 C4 | Bb3',-14,-2);


  // p. 9, rehearsal 7. Five flats. A single oboe shadows soprano I.
  // The tenor's entrance is answered by the solo F horn. Soprano II
  // only takes up the text at 8. Their bracketed ties span the barline.
  const lead='Ab4:2 Bb4 Ab4:.5 Bb4:.5';
  const opening=lead+' | C5:2 Bb4 Ab4 Db5 Eb5';
  const hymn='F5:1.5 Eb5:.5 Db5:2 | Gb5:1.5 F5:.5 Eb5,:2';
  const quae='Ab5:2 Ab5 Bb5 Gb5 F5 | Eb5:1 F5:2 Eb5:.5 Db5:.5';
  const alto2='C5:2 Db5 C5:.5 Db5:.5 | Eb5:2 Eb5 Db5 F5 G5';
  const tenor='Ab3:2 Bb3 Ab3 Db4 Eb4 | Fb4:1 Eb4:1 D4:1 Eb4:.5 F4:.5 | Gb4:2 G4:1 Gb4:.5 G4:.5 | Ab4 | ~:3.5 Ab3:.5 | Ab3,:2 -';
  l('S',46,opening+' | '+hymn+' | '+quae+' | Ab5^ | ~ | Ab4,:1 -',0,5);
  l('S',49,tenor,0,4);
  l('S',52,alto2+' | Ab5:3.5 Ab4:.5',0,3);
  l('S',52,lead+' | C5 Bb4 | Eb5^ F5^ Db5 Bb4,',0,2);
  l('S',52,'Ab4^ G4^ F4 E4 | G4^ F4^:2 Db4 | C5^ Ab4 F4 Db4,',0,-1);
  l('F',46,opening+' | F5:1 -',0,-3);
  h('F',47,49,'Ab4',0,-7);
  l('F',50,quae+' | C5:1 -',0,-3);
  l('F',46,'C5:1 Bb4 Ab4 G4 Ab4 F4 E4 | Eb4 | Ab4:1.5 G4:.5 F4:2 | Bb4:1.5 Ab4:.5 G4:2',-7,-5);
  l('L',46,'Bb4:2 A4 G4:.5 A4:.5 | Ab4 | Bb4,:1 -',-2,-3);
  l('L',46,'G4:2 F4 Eb4:.5 F4:.5 | F4 | G4,:1 -',-2,-4);
  l('L',48,'Bb3+Eb3 | ~',-2,-5);
  l('L',50,'E5 F5 G5 F5 | Cb5:2 Db5 C5:.5 Db5:.5 | D5:1 -',-2,-4);
  l('L',50,'Db5:3 C5',-2,-4);
  l('P',47,'Gb4:1 F4 Eb4 Db4 Eb4 Bb3 Ab3 | Db3,:1 -',0,-2);
  l('H',47,'Ab3+Eb4 | ~:1 -',-7,-5);
  l('H',50,'Cb5 Bb4 A4 Bb4:.5 C5:.5 | Db5:2 D5 C#5:.5 D5:.5 | Eb5',-7,-3);
  l('O',48,hymn,0,-4);
  l('O',48,hymn,-12,-6);
  h('O',48,50,'Eb3+Ab3+Ab4',0,-6);
  l('V',46,'F4:1 Eb4 Db4 C4 Db4 Bb3 G3 | Ab3,:1 -',0,-3);
  l('W',46,'Db3+Ab3.:1 -',0,-3);
  l('C',46,'Db3+Ab3.:1 - | Gb4:1 F4 Eb4 Db4 Eb4 Bb3 Ab3',0,-3);
  l('V',52,alto2+' | Ab5 | ~ | ~ | ~:2 Gb5 F5:.5 Eb5:.5',0,-4);
  l('W',52,lead+' | C5 Bb4 | Eb5 F5 Db5 Bb4',0,-5);
  h('W',52,54,'Ab3',0,-5);
  l('W',54,'C5 Ab4 F4 Db4',0,-6);
  l('C',52,'Ab4 G4 F4 E4 | G4 F4:2 Eb4 | Ab3 | ~',0,-5);
  h('O',52,57,'Ab3',0,-5);
  l('O',54,'Ab4+Eb5 F5 F4+Ab4+Db5 Db4+F4+Bb4',0,-7);
  h('H',54,56,'Eb3+Eb4',-7,-5);


  // p. 10. "Hervortretend" at the baritone's rising entry. Bring out
  // its arch separately from the higher, more mobile flute and oboe.
  const reply='Ab4:2 F5 Gb5:.5 Ab5:.5 | Ab5:2 Gb5 F5:.5 Eb5:.5 | Bb5:2 Ab5, -';
  const descending='Ab5:1.5 Gb5:.5 F5 Eb5 Db5 C5';
  const recite='Eb5^:2 Ab4^ Gb5^ | F5:.75 Eb5:.25 Db5 Eb5:2 | ~:1.5 Db5:.5 Db5,:2';
  const tenorLine='F4:1.5 Eb4:.5 Db4 C4 Bb3 Ab3';
  l('S',56,reply,0,3);
  l('S',55,'Ab4,:1 - | '+descending+' | Bb4:3 C5:.5 Db5:.5 | Fb5:2 F5, -');
  l('S',55,'C5 Db5 Bb4 G4, | F5:1.5 Eb5:.5 Db5 C5 Bb4 Ab4 | Gb4:3 Ab4:.5 Bb4:.5 | Db5:2 Db5, -');
  l('S',55,'Ab4 F4 Db4 Bb3,',0,-1);
  l('S',56,'Ab4:2 Db4 Eb4 | '+tenorLine+' | G3:2 Ab3, - | Eb4:2 Db4 Eb4:.5 F4:.5 | F4:1 Gb4:1.5 F4:.5 C4:.5 D4:.5 | F4:2 Eb4, -',0,1);
  l('S',57,'Db4:2 Db3 - | -:1 C4^:1.5 C4:.5 Bb3:.5 Ab3:.5 | A3:2 Bb3 Cb4 | A3 Bb3, -:2 | -:2 A3 Bb3',0,6);
  l('S',62,recite,0,2);
  l('S',62,'Ab4 | Gb4 F4 Ab4:2 | Ab4,:1 -');
  l('S',62,'Gb4:1.5 F4:.5 Eb4 Db4 C4 Bb3 | Ab3 Gb4 | ~:2 Gb4 F4 Eb4 Db4 | C4:1 Eb4:1.5 Db4:.5 C4:.5 Bb3:.5 | Ab3,:1 -',0,2);
  l('S',62,'Eb4:1.5 Db4:.5 C4 Bb3 Ab3 Gb3 | Bb3:.5 C4:.5 Db4:1.5 C4:.5 Bb3:.5 Ab3:.5 | Ab3,:1 -',0,2);
  l('S',62,'Ab3 | Ab3 Ab3 | Ab3 Db3,',0,-2);
  l('S',63,'- Eb5 | ~:1.5 Db5:.5 Db5,:2');
  l('S',63,'Ab4:3 Db5 | ~:.5 C5:.5 Bb4:.5 Ab4:.5 Ab4,:2');
  l('O',55,'Eb4+Ab4+C5 F4+Db5 Db4+G4+Bb4 Bb3+Db4+Ab4 | Eb3',0,-5);
  const windReply='Bb5:2 Bb5 Ab5 C6^ Db6^ | Db6 Eb5 C6^ Db6^ Db6 Eb5 C6^ Db6^ | Eb6 Db6 A5 Bb5 Cb6:2';
  l('F',58,windReply+' | Cb6 Bb5 Ab5 Gb5 F5 Eb5 Gb5 Bb4 | Ab4,:1 -',0,3);
  l('F',60,'-:2 Ab5 | D5+Cb5:2 Gb4+A4 Bb4',0,-6);
  l('F',62,'Eb5^:2 Ab4^ Gb5^ | F5:.75 Eb5:.25 Db5 -:2',0,-1);
  l('L',56,'Bb5:1.5 Ab5:.5 G5 F5 Eb5 D5 | C5,:1 -',-2);
  l('L',56,'G5:1.5 F5:.5 Eb5 D5 C5 Bb4 | Ab4,:1 -',-2,-3);
  l('L',60,'- Db6 | Db6 C6 Bb5 Ab5 G5 F5 Ab5 C5 | Bb4,:1 -',-2,-2);
  l('L',60,'- Bb5 | E5+Db5:2 Ab4+B4 C5',-2,-5);
  l('L',60,'B4 C5:2 Bb3 | Ab3 | Bb3:1 - | Bb3 | ~:2 Eb4 | F4 | Bb3:.5 -',-14);
  l('P',57,'Db4:2 Db3 -');
  l('P',60,'A3 Bb3:2 Ab2 | Gb2,:1 -');
  l('P',63,'Ab2 | ~:1 -',-12,-2);
  l('P',65,'Ab2+Eb3 | ~:.5 -');
  l('H',57,'Ab4:2 Ab3 - | Cb5:2 C5 - | Bb4:3 C5 | C5 Db5 -:2 | Eb5 Db5',-7,-3);
  l('H',58,'D4+Ab4:2 Eb4+Ab4 - | Db4 C4 D4 Eb4 | E4 F4 -:2 | A4 Bb4 -:2',-7,-5);
  l('H',59,'Ab4 | Ab4:2 -',-7,-6);
  l('T',59,'Ab4 | ~:2 A4 Bb4:.5 C5:.5 | Eb4,:1 -',-7,-6);
  l('V',58,'Bb5:2 Bb5 Ab5 C6. Db6.',0,-4);
  l('W',55,'C5 Db5 Bb4 G4 | Ab4:2 F5 Gb5:.5 Ab5:.5 | Gb4+Bb4:3 Ab4+C5:.5 Bb4+Db5:.5 | Db4+Fb4:2 Db4+F4 -',0,-4);
  l('W',55,'C5 Ab4 F4 Bb3 | Db3+Ab3.:1 -');
  l('W',58,'-:1 Db4:1.5 C4:.5 Bb3:.5 Ab3:.5 | Gb3 F3 G3 Ab3 | A3 Bb3 -:2 | Ab3.:1 -',0,-3);
  l('C',56,'Db2+Ab2.:1 -',0,-4);
  l('C',56,'Ab4:2 Db4 Eb4 | '+tenorLine+' | G3:2 Ab3 - | A4:2 Bb4 Cb5 | F4:1 Gb4:1.5 F4:.5 C4:.5 D4:.5 | Cb4:2 A3 Bb3 | Ab2 | ~:1 -',0,-3);
  l('C',61,'Ab2.:1 - | Ab2.:1 - | - | Ab2.:1 - Db3. - | Ab2+Eb3',-12,-4);
  // p. 11. A last muted eighth-note figure, then the mutes are removed.
  // The two choirs become almost unaccompanied for "Imple superna".
  l('F',65,'Eb5 | Eb5:.5 -',0,-3);
  l('L',65,'D5+F5 C5+Eb5 Bb4+D5 C5+Eb5 Bb4+D5 F4+C5 D4+Bb4 C4 | Bb3+D4:.5 -',-2,-3);
  l('H',65,'Bb4:2 Bb4 Ab4 G4 F4 | Eb4:1 -',-7,-3);
  l('V',65,'Eb5^ Db5 C5 Db5 C5 Bb4 Ab4 Eb4 | C4.:1 -',0,-2);
  l('W',65,'C5 Bb4 Ab4 Bb4 Ab4 Eb4 C4 Bb3 | Ab3.:1 -',0,-3);
  l('W',66,'Eb3+C4.:1 -',0,-4);
  l('C',66,'Ab1+Ab2+Eb3.:1 -');


  // The double bar cancels G-flat. The four flats remain in force
  // through the cadence at 12. Choir II is marked "Die Hälfte".
  const superna='G4:2 F4 Eb4 Ab4 Bb4 | C5:2 Bb4 Ab4 | Db5:1.5 C5:.5 Bb4:2';
  const lowEntry='Gb3:2 F3 E3 | D3 Db3:3 | C3 | F2,:1 -';
  l('A',66,'Eb4:2 F4 Eb4:.5 F4:.5 | '+superna+' | Eb5:.5 Db5:.5 C5:.5 Bb4:.5 A4:2 | Bb4,:1 -',0,-1);
  l('A',66,'Eb4:2 F4 Eb4:.5 F4:.5 | G4:2 F4 Eb4 F4 G4 | Eb4:2 Eb4 Eb4 | G4:1.5 F4:.5 Eb4:2 | Eb4:2 Eb4 E4 | Bb4:2 Bb3, -',0,-3);
  l('B',66,'C4:2 Db4 C4:.5 Db4:.5 | Eb4:3 Db4 | C4:2 Bb3 Ab3 | Eb4:1.5 D4:.5 Eb4:2 | A3 Bb3 C4 Db4 | Bb3:3 Bb3 | Bb3:3 Bb3 | Ab3,:1 -');
  l('B',68,'Ab3:2 G3 F3 | Bb3:1.5 Ab3:.5 G3:2 | Gb3:2 F3 E3 | D3 Db3:3 | C3:3 C3 | F3,:1 -',0,-1);
  l('Q',66,'Eb4 Db4 C4 Bb3 Ab3 C4 Bb3 Ab3 | Bb3:2 Ab3 Eb4 | Eb4,:1 -',0,-6);
  l('Q',66,'C4 Bb3 Ab3 G3 F3 Ab3 G3 F3 | Eb3:.5 Db3:.5 F3:.5 Eb3:.5 Db3 C3:.5 Bb2:.5 | Ab2,:1 -',0,-5);
  l('Q',72,'F3:2 F3 G3 D3 E3 | F3,:1 -',0,-3);
  l('S',67,superna+' | Eb5:2 Eb5 F5 Db5 C5 | Bb4 G5 | G5 Ab5 F5 E5 D5 C5 F5 G5',0,-1);
  l('S',70,'Eb4:3 E4 | Gb4 Ab4 F4 E4 | D#4 C4:3 | C4,:1 -',0,3);
  l('P',70,lowEntry,0,-3);
  l('H',71,'Db5 Eb5 C5 B4 | A#4 G4:3 | Eb5 | ~:1 -',-7,-4);

  // p. 12. Only contralto and violin carry this last entrance of
  // "Imple". Soprano I finishes its longer arc above them, molto pp.
  const finalSolo='Ab4:2 Eb5 F5:.5 Db5:.5 | C5:2 Bb4 | Ab4 G4 Ab4 C5 | Bb4,:1 -';
  const cello='F3:2 C3 Db3 | D3 | F3:1 Eb3:.5 D3:.5 | Eb3,:1 -';
  l('S',73,'Ab5 | ~:1.5 G5:.5 F5:.5 Eb5:.5 | D5 | Eb5,:1 -',0,-5);
  l('S',73,finalSolo,0,8);
  l('V',73,finalSolo,0,-3);
  l('W',73,'Ab4:2 Gb4 F4 | ~ | D4:1 Eb4:.5 F4:.5 | G4,:1 -',0,-4);
  l('W',73,'C4 Ab3 | ~ | C4 | Bb3,:1 -',0,-5);
  l('C',73,cello,0,-3);
  l('C',73,cello,-12,-5);

  // "Sich Zeit lassen!" in choir I, but "nicht schleppen!" in
  // choir II's moving bass. The tied E-flat pedal stops first.
  const lastSop='Bb4:1.75 Bb4:.25 Bb4, - | Bb4:1.75 Bb4:.25 Bb4 C5:.5 Bb4:.5 | Bb4:1 F5:.5 Eb5:.5 Eb5:2 | ~:1 F5:.5 Eb5:.5 | Eb5,:1 -';
  const lastAlto='Eb4+G4:1.75 Eb4+G4:.25 Eb4+Ab4, - | Eb4+G4:1.75 Eb4+G4:.25 Eb4+Ab4 D4+Ab4 | Eb4+G4:1 Ab4+C5:1 Eb4+G4 F4+Ab4 G4+Bb4 Ab4+C5 | F#4+Db5 G4 | Ab4+C5,:1 -';
  l('A',76,lastSop);
  l('A',76,lastAlto,0,-2);
  l('B',78,'-:3 Eb3 | A3 Bb3 | C4,:1 -');
  l('Q',76,'Eb3:1.5 F3:.5 C3 D3 Eb3 F3 | G3:1.5 Ab3:.5 C3 Eb3 F3 Ab3 | Eb3 F3 Ab3 C4 Eb4:2 | Eb3, -',0,2);
  l('P',76,'Eb2+Eb3 | ~ | ~:1 -',0,-3);
  l('L',76,'F3 | ~ | ~:1 -',-14,-3);
  l('O',76,'Eb2+Eb3 | ~ | ~:1 -',0,-3);
  h('O',76,78,'Bb4',0,-5);
  l('O',76,'Eb4+G4 Eb4+Ab4 | Eb4+Ab4:3 D4 | Eb4+G4+Bb4:1 Ab4+C5:1 Eb4+G4 F4+Ab4 G4+Bb4 Ab4+C5 | F#4+Db5 G4',0,-4);
  l('O',78,'- Eb4 | Eb3+A3 Eb3+Bb3',0,-4);
  // The new stanza begins simultaneously at 12. End the excerpt on
  // the three closing choral staves with their low A-flat support.
  h('P',80,80.37,'Ab2',0,-6);
  h('L',80,80.35,'Bb3',-14,-7);
  return s;
}
function create(Project){return notation().create(Project);}
module.exports={fx:require('../tools/ensemble-mix.cjs').hall('mahler-viii'),title,create,notation};
