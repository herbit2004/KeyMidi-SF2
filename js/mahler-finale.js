'use strict';
// Part II. Chorus mysticus to the end. Bars 1449–1572, full score
// pp. 209–218 (PDF 207–216), UE 2772/3000. The two choruses are
// united through m. 1463. F horns, B-flat clarinets and trumpets are
// entered at written pitch, with the indicated sounding displacement.
const {score}=require('./mahler-score');
const title='Mahler VIII · II. Chorus mysticus';
function notation(){
  const s=score({first:1449,last:1572,title,meters:[[1449,4,4],[1486,2,2]],
    releases:{F:319,L:286,H:465,T:594,R:510,O:557,V:457,W:474,C:357,K:382},
    // The offstage group moves to the back of the hall. The main
    // trumpet desk regains its normal colour at the next exchange.
    colours:{
      T:[[1527.82,0],[1528,-20],[1531,-16],[1534,-20],[1537.86,-16],[1538,0],
        [1560,0],[1561,-12],[1567.86,-10],[1568,-2],[1570,-7],[1571.88,-7],[1572,-3]],
      R:[[1527.82,0],[1528,-7],[1531,-6],[1537.86,-5],[1538,0],[1560,0],[1561,-4],[1568,0]]
    },
    form:[
      [1449,'Chorus mysticus · Sehr langsam'],
      [1459,'204 · Allmählich fließender'],
      [1464,'205 · Sopran solo'],
      [1472,'207 · Sempre pp'],
      [1478,'208 · Schon bewegter'],
      [1486,'210 · Alla breve'],
      [1494,'211 · Tutti'],
      [1500,'212 · Rit.'],
      [1504,'Molto pesante'],
      [1506,'213 · Wieder wie vorher'],
      [1512,'214 · Vorwärts drängen'],
      [1516,'215 · Halbes Werk'],
      [1520,'216 · Zieht uns hinan'],
      [1524,'217 · Crescendo'],
      [1528,'218 · Fließend'],
      [1538,'219 · Blechbläser'],
      [1552,'220 · Pesante'],
      [1560,'Tutti · Volles Werk']
    ],
    // Quarter-note pulse and phrase energy. Values are performance
    // decisions. A gradual change to a half-note pulse precedes 210.
    conduct:[
      [1449,48,62],[1449.55,50,68],[1450.25,47,66],[1450.8,45,61],
      [1451,49,60],[1451.8,53,69],[1452.5,48,72],[1453,46,65],[1453.75,45,59],
      [1454,51,64],[1454.75,53,68],[1455.5,52,66],[1455.95,49,62],
      [1456.25,51,64],[1457,54,70],[1458.4,49,66],[1458.9,49,59],
      [1459,52,64],[1459.75,54,68],[1460.5,54,67],[1461,55,65],
      [1461.9,58,69],[1462.75,56,76],[1463.4,54,71],[1463.75,56,64],
      [1464,57,66],[1465,55,68],[1466,58,65],[1467,60,67],[1467.75,61,75],
      [1468.6,59,68],[1469.25,63,68],[1470,64,74],[1470.75,61,69],
      [1471.25,63,69],[1471.9,66,76],[1472.5,67,72],[1473.75,68,68],
      [1474.5,71,72],[1475,74,75],[1476,76,72],[1477,79,70],
      [1478,82,74],[1479,85,81],[1480,88,85],[1481.5,87,76],[1482,90,80],
      [1483,94,85],[1484,98,89],[1485,102,86],[1486,108,81],
      [1490,114,92],[1493,118,95],[1494,120,101],[1499,118,100],
      [1500,112,99],[1502,98,90],[1503,89,98],[1504,82,108],[1505.36,74,110],[1505.72,70,105],[1505.95,73,98],
      [1506,106,100],[1506.35,112,107],[1506.93,115,100],[1507,114,101],[1507.43,118,96],
      [1507.6,119,103],[1508,114,105],[1508.42,115,103],[1508.73,112,97],[1508.9,117,100],
      [1509,113,99],[1509.38,110,94],[1509.55,113,89],[1510,116,88],[1510.38,111,85],
      [1510.56,115,93],[1510.83,118,97],[1511,117,96],[1511.39,121,101],[1511.56,122,99],
      [1511.9,121,104],[1512,122,98],[1512.5,124,101],[1513.5,126,104],[1514.3,127,97],
      [1516,132,106],[1517.5,134,102],[1519.5,136,108],[1520,136,111],[1521.5,138,100],
      [1522,139,99],[1523,140,108],[1523.9,142,110],[1524,142,95],[1526,141,100],
      [1527,139,105],[1527.5,141,111],[1528,146,114],[1529.3,147,100],[1530,148,107],
      [1531,148,102],[1532,149,105],[1534,149,99],[1535,150,108],[1537,150,102],
      [1538,151,97],[1539,151,94],[1540.5,153,104],[1541,154,94],[1542.5,156,106],
      [1543,156,97],[1544.5,158,109],[1546,157,101],[1547,154,99],[1549.8,151,106],
      [1550,148,109],[1551.9,137,103],[1552,127,108],[1553.5,126,98],[1555,126,102],
      [1556,127,105],[1557.5,128,100],[1558,129,103],[1559,130,107],[1560,129,112],
      [1561,129,106],[1563.5,130,103],[1564,131,110],[1565,130,107],[1567.75,127,104],
      [1568,128,112],[1569,126,105],[1570,123,111],[1571,117,112],[1571.67,111,115],
      [1571.90,103,111],[1571.98,99,106],[1572,95,112],[1572.0625,92,109],[1572.125,93,100],[1573,103,96]
    ],
    balance:{
      'SA':[[1505.75,0],[1506,0],[1506.67,2],[1507,0],[1508,1],[1509.43,-6],[1510.48,-4],[1510.85,2],[1511.9,0],[1512,-23],[1513.6,-16],[1514.3,-8],[1515.5,0],[1523.9,0],[1524,-12],[1525.9,-7],[1527.3,0]],
      'QB':[[1505.75,0],[1506,0],[1506.55,-1],[1507.46,2],[1507.9,0],[1509.18,0],[1509.58,3],[1510.33,1],[1510.47,-3],[1511.9,0],[1512,-14],[1512.5,1],[1513.5,0],[1523.9,0],[1524,-8],[1526.5,0]],
      'T':[[1527.9,0],[1528,-4],[1528.24,0],[1528.85,-5],[1529.27,-1],[1529.9,-6],
        [1530,-3],[1530.37,1],[1531,-2],[1531.67,0],[1532.1,-5],[1532.65,-2],[1533.1,-3],
        [1534,-5],[1534.48,-1],[1534.91,-5],[1535.25,0],[1536.78,-4],[1537.9,0],
        [1538,-6],[1549,-6],[1551,0],[1560,3],[1561,5],[1567.75,4],[1570,1],[1572,0]],
      'ABQ':[[1449,4],[1453,2],[1459,3],[1464,1],[1478,1],[1494,2],[1501,7],[1506,5],[1516,3],[1528,4]],
      'Q':[[1464,-1],[1474,2],[1484,1],[1494,-3],[1506,-2],[1511,0],[1528,-4]],
      'S':[[1464,3],[1471,10],[1474,5],[1482,3],[1494,-3],[1504,0],[1516,-4],[1528,-4]],
      'VWC':[[1449,-5],[1454,-7],[1462,-8],[1464,-3],[1469,-6],[1478,-5],[1486,-7],[1494,-9],[1504,-9],[1511,-3],[1516,-7],[1528,-10],[1550,-3],[1561,-9]],
      'FL':[[1467,-4],[1468,-7],[1471,-5],[1478,-10],[1494,-11],[1516,-7],[1528,-10],[1539,-7],[1551,-9],[1561,-12]],
      'H':[[1462,-5],[1482,-3],[1490,-6],[1494,-9],[1528,-7],[1539,-1],[1552,-6],[1561,-7]],
      'TR':[[1486,-1],[1494,-8],[1506,-4],[1511,-3],[1527,-7],[1528,1],[1539,-4],[1552,1],[1561,-5]],
      'O':[[1494,-10],[1505,-8],[1506,-7],[1506.4,-9],[1507.75,-10],[1508,-7],[1509.47,-11],[1510,-6],[1510.56,-10],[1511,-11],[1516,-9],[1527,-7],[1529,-10],[1551,-9],[1561,-14]],
      'P':[[1478,2],[1484,5],[1498,0],[1501,4]],
      'DK':[[1478,-8],[1494,-6],[1505,-5],[1516,-7],[1539,-6],[1552,-3],[1561,-8]]
    }
  });
  const {line:l,span:h,add:n,roll,cc}=s;
  // Use standard sends for both native playback and SMF. Return the
  // ordinary desks to their starting levels before rehearsal 219.
  for(const [id,vol,send,near,normal] of [['T',85,84,91,44],['R',89,69,92,37]]){
    cc(id,1527.97,7,vol);cc(id,1527.97,91,send);
    cc(id,1538,7,near);cc(id,1538,91,normal);
    cc(id,1560.96,91,send-9);cc(id,1560.96,7,near-2);
    cc(id,1567.94,91,normal);cc(id,1567.94,7,near);
    cc(id,1569.96,91,send-9);
  }
  for(const [id,value] of Object.entries({O:59,F:67,L:63,H:70,V:68,W:65,C:63,K:60,D:56})){
    cc(id,1571.65,91,value);
  }
  // SATB — tenors are entered in concert register. Comma releases
  // reserve a little space to inhale before the next line.
  l('A',1449,'G4:2 G4 G4 | G4:1.5 Ab4:.5 G4, - | - E4 F4 G4');
  l('A',1449,'Eb4:2 Eb4 Eb4 | F4:1.5 F4:.5 F4, - | - C4+E4 D4+F4 E4+G4',0,-2);
  l('B',1449,'Bb3:2 Bb3 Bb3 | Bb3:1.5 Bb3:.5 Bb3, - | - Bb3+C4 Bb3+C4 Bb3+C4');
  l('B',1449,'Eb2+Bb2+Eb3:2 Eb2+Bb2+Eb3 Eb2+Bb2+Eb3 | Db2+Db3:1.5 Db2+Db3:.5 Db2+Db3, - | - C2+C3 C2+C3 C2+C3',0,-2);
  l('V',1449,'G4 | ~ | - E4 F4 G4');
  l('W',1449,'Eb4 | F4 | E4:2 D4 E4');
  l('W',1449,'Bb3 | ~ | ~',0,-3);h('W',1451,1452,'C4',0,-4);
  l('C',1449,'Eb2+Bb2+Eb3 | Db2+Db3 | C2+C3',0,-4);

  // p. 210, 203–204. The chromatic bass, the suspended upper voices
  // and the semitone from G sharp to G natural remain distinct.
  l('A',1452,'Bb4 | Ab4,:3 - | - Ab4 Ab4 Ab4 | Ab4:1.5 Bb4:.5 Ab4, - | - F4 G4 Ab4 | C5 | B4,:3 -');
  l('A',1452,'Fb4 | Fb4,:3 - | F4:2 F4 F4 | F4:1.5 F4+Bb4:.5 F4, - | - F4 G4 Ab4 | G#4 | G#4,:3 -',0,-2);
  l('B',1452,'Cb4+Fb4 | Cb4+Fb4,:3 - | Cb4+F4:2 Cb4+F4 Cb4+F4 | Eb4+F4:1.5 Eb4+F4:.5 F4, - | - Ab3+D4 Ab3+D4 Ab3+D4 | G#3+D4 | G#3+D4,:3 -');
  l('B',1452,'Cb2+Cb3 | Cb2+Cb3,:3 - | Db2+Db3:2 Db2+Db3 Db2+Db3 | Cb2+Cb3:1.5 Cb2+Cb3:.5 Cb2+Cb3, - | - Bb1+Bb2 Bb1+Bb2 Bb1+Bb2 | E2+E3 | E2+E3,:3 -',0,-3);
  l('V',1452,'Bb4 | Ab4:3 - | Ab4 | ~ | Ab4 F4 G4 Ab4 | C5 | B4');
  l('W',1452,'Fb4 | ~:3 - | F4 | ~ | ~ | G#4 | ~:3 -');
  l('W',1452,'Cb4 | ~:3 - | Cb4 | Eb4 | D4 | ~ | ~:3 -',0,-3);
  l('C',1452,'Cb2+Cb3 | ~:3 - | Db2+Db3 | Cb2+Cb3 | Bb1+Bb2 | E1+E2 | ~:3 -',0,-4);
  l('A',1459,'- B4 C#5 D5 | E5:1.5 D5:.5 A4:2 | - C#5 D#5 E5 | G#5 | ~ G5,');
  l('A',1459,'F4:2 F4 F4 | F#4:1.5 F#4:.5 F#4:2 | G4:2 G4 G4 | E4 | ~,',0,-3);
  l('B',1459,'G#3:2 G#3 G#3 | A3+D4:1.5 A3+D4:.5 A3+D4:2 | Bb3+Db4:2 Bb3+Db4 Bb3+Db4 | B3 | ~,:2 - Bb3+Db4');
  l('B',1459,'C#3:3 B2 | A2:1.5 A2:.5 A2:2 | Eb3:2 Db3 C3 | B2 | ~,:2 - Bb2',0,-2);
  l('V',1459,'B4:2 C#5 D5 | D5 | C#5:2 D#5 E5 | E5 -');
  l('W',1459,'F4 | F#4 | G4 | E4+G#4 | Cb4+E4 -:3');
  l('W',1459,'Ab3 | A3 | Bb3+Db4 | B3+E4 | Cb4+E4',0,-3);
  l('C',1459,'C#2+C#3:3 B1+B2 | A1+A2 | Eb2+Eb3:2 Db2+Db3 C2+C3 | B1+B2 | ~',0,-3);
  l('H',1462,'- G#4 A#4 B4 | E5:3 B4',-7);


  // 205–207. Solo 1 emerges from the upper unison, while the second
  // choir's held "Ewig" continues under the first choir's new syllables.
  l('S',1464,'- F4 F4 F4 | F4:1.5 Gb4:.5 F4,:2 | - | - Gb4 Ab4 A4 | Eb5:3 Db5 | - B4 C5 D5 | G5:3 F5 | - Eb5^ F5 G5 | C6 | ~:3 B5 | Bb5 | ~,:1 -:3');
  l('A',1464,'- F4 F4 F4 | F4:1.5 Gb4:.5 F4,:2 | - | - Eb4+Gb4 F4+Ab4 F#4+A4 | C5+Eb5:3 C5+Db5 | - B4 C5 D5 | G5:3 F5 | Eb5 | E5 F5 | F#5 G5 | Ab4 | ~,:1 -:3');
  l('A',1468,'G4+Bb4 - | - F4 | Eb4 Ab4 | G4',0,-2);
  l('B',1464,'Ab3+F4:3 Ab3+F4 | Ab3+Eb4:1.5 Ab3+Eb4:.5 Ab3+Eb4:2 | Ab3+Eb4:2 Ab3+Eb4 Ab3+Eb4 | Ab3+Db4,');
  l('B',1464,'Db3:3 Db3 | C3 | Cb3:3 Cb3 | Bb2,',0,-2);
  l('B',1471,'- Bb3 | Ab3 | ~ E3 | F3 | Bb2 B2 | C3, -');
  l('Q',1464,'- F4 F4 F4 | F4:1.5 Gb4:.5 F4,:2 | - | - Eb4+Gb4 F4+Ab4 F#4+A4 | C5+Eb5:3 C5+Db5 | - B4 C5 D5 | G5:3 F5 | - G4 | ~ Ab4 | Eb5 Db5');
  l('Q',1464,'Ab3+F4 | ~ | Ab3+F4, | - | Bb3+Eb4 | B3+F4 | A3 Bb3 | C4 Bb3 | Ab3, -',0,-3);
  l('Q',1464,'Db3 | C3 | Cb3 | Bb2 | G2+Eb3 | Ab2+D3 | A2 Bb2 | C3 Bb2 | Ab2, -',0,-3);
  l('Q',1468,'G4+Bb4 | F4+B4:3 F4+B4 | B4 C5 Db5 D5 | Eb4+Eb5 | C5 Db5 | A4 Bb4',0,-4);
  // Muted bows gradually give way to divided tremolo. Long tremolos
  // here are continuous swells, not a machine-gun series of attacks.
  l('V',1464,"F5^ Eb5^:1 Db5^:1 | Bb5:2 Ab5 G5 | Bb5^ Ab5^ F5^ Eb5^ | Cb6 Bb5 | C6+G6 C6+F6 | - B4+B5^ C5+C6^ D5+D6^ | - G5+G6:2 F5+F6 | - | C5 Db5 | F#5 G5");
  l('W',1464,"F4:2 Eb4 Db4 | Bb4:2 Ab4 G4 | Bb4 Ab4 F4 Eb4 | Cb5 Bb4 | - | -:3 B4 | B4 C5 Db5 D5 | Eb5 | E5 F5 | C5+Eb5 C5+D5");
  l('W',1464,'Ab3+F4 | Eb4+F4 | ~ | Eb4+F4 | Bb3+Eb4 | B3+F4 | B3 C4 Db4 D4 | Eb4+G4 | E4+G4 F4+Ab4 | F#4+Ab4 E4+G4',0,-5);
  l('C',1464,'Db2+Db3+Ab3 | C2+C3+Ab3 | Cb2+Cb3+Ab3 | Bb1+Bb2+Ab3 | G1+Bb2+G3 | Ab1+Ab2+F3 | A1+A2+Eb3 Bb1+Bb2+G3 | C2+C3+G3 Bb1+Bb2+G3 | Ab1+Ab2+G3 Ab1+Ab2+Ab3 | Ab1+Ab2+A3 F1+F2+E3',0,-3);
  l('F',1467,'- Eb5+Gb5 F5+Ab5 F#5+A5 | C6+Eb6:3 C6+Db6');
  l('L',1467,'- F4+Ab4 G4+Bb4 G#4+B4 | A4+C5 -',-2);
  l('F',1471,'- Eb5 F5 G5 | C6 | ~:3 B5 | Bb5 | ~:3 A5 | Ab5:3 G5 | Bb5 Ab5 G5 F5');
  l('L',1471,'- F5 G5 A5 | D6 | ~:3 C#6 | C6 | ~:3 B5 | Bb5:3 A5 | C6 Bb5 A5 G5',-2,-5);
  l('L',1471,'C3 Bb2 | Ab2 | ~ F2 | F2 | Bb2 B2 | C3 Bb2 | Ab2',0,-3);

  // p. 211. Second soprano and divided chorus take over the rising
  // figure as the first soprano releases. The descent is sung pp.
  l('S',1474,'- Ab4 Bb4 C5 | Bb5:3 A5 | Ab5:3 G5 | Bb5 Ab5 G5 F5 | Bb5 | ~,');
  l('A',1474,'- Ab4 Bb4 C5 | Ab4 | G4,:1 -:3');
  l('Q',1474,'B4 C5 | Db5 D5 | D5 Eb5 E5:2 | B4 C5');
  l('Q',1474,'D4 Eb4 | E4 F4 | G4 | F4');
  l('Q',1476,'Eb4 Db4 | B3 C4');
  l('Q',1476,'C3 Bb2 | Ab2 | Bb2 -');
  l('V',1474,'B4 C5 | Db5 D5 | D5 Eb5 E5:2 | F4 -');
  l('W',1470,'G4 Ab4',0,-5);
  l('W',1474,'Ab4+Eb5 F4+C5 | Ab4+Db5 Ab4+D5 | G4 | B4 C5');
  l('W',1474,'D4 Eb4 | E4 F4 | Eb4+G4 Db4+G4 | B3+F4 C4+F4',0,-4);
  l('C',1474,'F1+F2+F3 F1+F2+F3 | Bb1+Bb2 B1+B2 | C2+C3 Bb1+Bb2 | Ab1+Ab2 Ab1+Ab2',0,-3);
  l('L',1476,'Eb4+G4 Db4+G4 | B3+F4 C4+F4',0,-6);

  // 208–209. Figures under the B-flat pedal alternate triplets and
  // sixteenths. The low and high hand cross without a duplicated apex.
  const waves=[
    'Bb1 Eb2 G2 Bb2 Eb3 G3 Bb3 Eb4 G4 Bb4 Eb5 G5',
    'Bb5 G5 Eb5 Bb4 G4 Eb4 Bb3 G3 Eb3 Bb2 G2 Eb2',
    'Bb1 Eb2 F2 Ab2 Bb2 D3 F3 Ab3 Bb3 D4 F4 Ab4 Bb4 D5 F5 Ab5',
    'Bb5 Ab5 F5 D5 Bb4 Ab4 F4 D4 Bb3 Ab3 F3 D3 Bb2 Ab2 F2 D2'
  ];
  function wave(bar,i,extra=0){
    const keys=waves[i].split(' '),d=4/keys.length;
    keys.forEach((k,j)=>{
      const crest=(i%2?keys.length-j:j)/keys.length;
      n('P',bar,j*d,d*(j===0?2.3:1.55),k,0,extra-12+5*crest+(j%3===0?2:0));
    });
  }
  for(let i=0;i<8;i++)wave(1478+i,i%4,i>=4?1:-1);
  // Celesta octave doublings reduced to their sounding upper line,
  // set back from the voices to retain the harp's ascending contour.
  l('P',1478,'Bb5 Bb4 Bb5 Bb4 | Bb5 C6 D6 Eb6 | Bb5 Bb4 Bb5 Bb4 | Bb5 D6 Eb6 F6 | Bb5 Bb4 G5 G4 | F5 F4 Eb5 Eb4 | - D5 G5 F5 | Bb5 C5:1.5 Bb5:.25 Bb4:.75',12,-17);
  l('P',1478,'Bb4 - | Bb4 C5 D5 Eb5 | Bb4 - | Bb4 D5 Eb5 F5',12,-15);
  l('A',1478,'Bb4 G5 | Eb5 Eb5 | - D5 G5 F5 | C5 Bb4 | ~ | Bb4 | Bb4 | ~,');
  l('B',1478,'- Bb3 C4 D4 | Bb4:3 Ab4');
  l('B',1482,'- F4 Ab4 G4 | C4 Bb3 | ~');
  l('A',1480,'C4! Ab4! | G4! F4! | Eb4 | ~ | Ab4 C5 | Bb4 Ab4 | G4 -');
  l('Q',1480,'C4! Ab4! | G4! F4! | Eb4 -');
  l('Q',1480,'Bb3 C4 | Bb3 Ab3 | G3 Bb3');
  l('B',1484,'Bb2 Ab3 | G3 F3 | Eb3 -');
  l('Q',1484,'Bb2 Ab3 | G3 F3 | Eb3 -');
  h('F',1478,1486,'Bb5',0,-5);
  h('L',1478,1486,'C6',-2,-7);
  h('F',1478,1482,'Bb4',0,-4);
  h('L',1478,1482,'C5',-2,-5);
  l('F',1482,'- Bb4 C5 D5 | Ab5:3 G5 | F5 Bb4 | ~');
  l('L',1482,'- C5 D5 E5 | Bb5:3 A5 | G5 C5 | ~',-2);
  l('L',1482,'Bb2 | ~ | Bb2 Ab3 | G3 F3',0,-3);
  l('H',1478,'- F4 G4 A4 | Eb5^:3 D5 | C5 F4 | ~ - | - C5 Eb5 D5 | G4 F4',-7);
  l('V',1478,'Bb5 | Bb5 C6 D6^ Eb6 | Bb5 | Bb5 D6 Eb6^ F6 | Bb5 Ab6 | G6 F6 | - Eb6 G6 F6 | C6 Bb5');
  l('W',1478,'Bb4 | Bb4 C5 D5^ Eb5 | Bb4 | Bb4 D5 Eb5^ F5 | Bb4 Ab5 | G5 F5 | - D5 G5 F5 | C5 Bb4');
  l('W',1478,"Eb4+F4.:1 - | - | Ab3 C4 | Bb3 Ab3 | G3 Bb3 | ~ | Ab4 C5 | Bb4 Ab4",0,-4);
  l('C',1478,'Bb1+Bb2+G3+Eb4.:1 - | - | Bb1+C4 F4 | Eb4 D4 | Bb2 | ~ | Bb2 Ab3 | G3 F3');
  for(let i=0;i<4;i++)roll('K',1480+i,0,4,'Bb2',20,[-22,-18,-14,-10][i],[-17,-14,-10,-6][i]);


  // pp. 212–213. The high B-flat is suspended over the answering
  // trombones and tenors. Their half-note pulse is in 2/2 at 210.
  for(const part of ['B','Q'])l(part,1486,'Bb3 G4 | F4 Eb4,');
  l('R',1486,'Bb2+Bb3 G3+G4 | F3+F4 Eb3+Eb4 | - D3+D4! Eb3+Eb4! F3+F4! | B2+B3 | ~,:1 -:3');
  l('F',1486,'Bb4+Bb5 | B4+B5:3 C5+C6 | C5+C6 | - D6 F6 Eb6 | B5 | C6!:3 Db6 | Db6');
  l('L',1486,'C5+F5+G5 | C#5+F5+G5:3 D5+F5+G5 | D5+F5+G5 | - E5 G5 F5 | C#5+F5 | D5+F#5:3 Eb5+F#5 | Eb5+F#5 | F5:3 Gb5',-2);
  h('L',1486,1490,'Eb2',0,-4);
  h('C',1486,1490,'Eb1+Eb2',0,-3);
  // Measured upper-string pulse, with divisi reduced to two lines.
  l('V',1486,"Bb4+Bb5':.25 Bb4+Bb5':.25 Bb4+Bb5':.25 Bb4+Bb5':.25 Bb4+Bb5:3 | B4+B5^:2 C5+C6^ | C5+C6^ C5+C6 | - D5+D6! F5+F6! Eb5+Eb6! | B4+B5 B4+B5 | C5+C6!:3 Db5+Db6 | Db5+Db6! Db5+Db6");
  l('W',1486,'Eb5+G5 Eb5+G5 | Eb5+G5 Eb5+G5 | Eb5+G5 Eb5+G5 | C5+F5 C5+F5 | Eb5+Ab5 Eb5+Ab5 | E5+Ab5 E5+Ab5 | E5+Bb5 E5+Bb5 | Ab5+Cb6 Ab5+Cb6');
  l('P',1489,'- D5+D6 F5+F6 Eb5+Eb6');
  // The horn G-flat is the choir's C-flat, enharmonic to the high B natural.
  l('Q',1490,'Cb4! Ab4 | G4 F4,');
  l('Q',1490,'Cb3! Ab3 | G3 F3,');
  l('L',1490,'Ab1+Ab2 | ~ | G1+G2 | Gb1+Gb2',0,-1);
  l('C',1490,'Ab2 | ~ | G2 | Gb2',0,-2);
  l('H',1489,'G3+G4 | Gb3+Gb4! Eb4+Eb5 | D4+D5 C4+C5 | - E4+E5! G4+G5 F4+F5 | B3+B4',-7);
  l('T',1492,'- E4 G4 F4 | B3',-7,-1);
  // Four desks reinforce this short figure at the octave. The rise
  // is chromatic across bars, while the 'E-wig' cantus sustains above.
  const rise='- Eb6 Gb6 Fb6 | - E6 G6 F6 | - E6 G6 F6 | - F#6 A6 G6 | - F#6 A6 G6';
  l('F',1493,rise,0,-2);
  l('V',1493,rise);
  l('P',1493,rise,-12);
  l('W',1494,'- E5 G5 F5 | - E5 G5 F5 | - F#5 A5 G5 | - F#5 A5 G5');
  l('S',1494,'D5! | Bb5 | A5 | G5, | - F#5! | A5 G5 | F5 | E5,');


  l('S',1494,'D4 | Bb4 | A4 | G4, | - F#4 | A4 G4 | F4 | E4,',0,-4);
  l('Q',1494,'D4+D5! | Bb4+Bb5 | A4+A5 | G4+G5, | - F#4+F#5! | A4+A5^ G4+G5^ | F4+F5^ | E4+E5,');
  l('L',1494,'F2+Bb4+D5 | ~ | D3+F#4+A4 | G2+B3+D4');
  l('C',1494,'Bb2+D3+F3+Bb3 | ~ | D2+D3+A3 | G1+G2+B2');
  l('H',1494,'F4+C5 | ~ | E4+C#5! | D4+D5',-7);
  l('T',1494,'A3+A4! | F4+F5 | E4+E5! | D4+D5!',-7);
  l('O',1494,'Bb2+D3+F3+Bb4+D5+F5 | ~ | D3+A3+D4+F#4+A4 | G2+B2+D3+G3+D4+G4');

  // pp. 213–214. Piano and harps share the triplet run over C.
  // Melodic passing notes and changed rhythm of the first descending
  // figure are explicit. The ritard is in the conductor, not in the grid.
  l('P',1498,'C2 E2 G2 C3 E3 G3 C4 E4 G4 C5:.25 E5:.25 G5:.25 C6:.25 | E6:.25 C6:.25 G5:.25 E5:.25 C5 G4 E4 C4 G3 E3 C3 G2 E2 | Eb6 D6 C6 F5 D5 C5 F4 D4 C4 F3 D3 C3 | G6 E6 C6 G5 E5 C5 G4 E4 C4 G3 E3 C3');
  l('F',1498,'E6 | ~ | F6 | G6 | A5+G6 | A5+G6 | G6+Bb6 | Bb6! G6 F6 Eb6');
  l('L',1498,'G4+C5+E5 | ~ | C5+F5 | C5+E5 | F5+A5 | G5+A5 | G5+Bb5 | Bb5 F5');
  h('O',1498,1502,'C3+C4+C5');
  l('O',1498,'E3+G3+E4+G4 | ~ | F3+F4 | E3+G3+E4 | F3+A3+C4+A4+C5 | A3+C#4+G4+A4 | Eb3+G3+Bb3+Eb4+Bb4');
  l('O',1503,'F4:3 E4');
  h('R',1498,1502,'C2',0,-2);
  h('L',1498,1502,'C2',0,-3);
  l('H',1498,'G4+G5 | ~ | C5+G5 | B4+G5 | G4+E5 | G#4+E5 | - F3+F4! G3+G4! Ab3+Ab4! | Ab4+Eb5:3 D5',-7);
  l('T',1498,'- C#4+C#5 | E5^ D5^ | C5 | B4 | - C5! | D5! E5! | F5! | ~:1 D5! C5! Bb4!',-7);
  l('A',1498,'E4 | ~ | F4 | G4 | A4 | ~ | Bb4 | ~');
  l('B',1498,'C4+E4 | ~ | C4+F4 | C4+E4 | F4+A4 | G4+A4');
  l('B',1500,'C4 | C4:3 C4 | F3+C4 | F3+C#4:3 E3+C#4',0,-2);
  l('V',1498,'C6+E6 C6+E6 | C6+E6 C6+E6 | C6+F6 C6+F6 | C6+E6 C6+E6 | G6+A6 G6+A6 | C#5+G6+A6 C#5+G6+A6 | Bb4+G6+Bb6! Bb4+G6+Bb6! | Bb6! G6! F6! Eb6!');
  l('W',1498,'E5+G5 E5+G5 | E5+G5 E5+G5 | F5+Ab5 F5+Ab5 | E5+G5 E5+G5 | A4+A5+C6 A4+A5+C6 | C#5+A5+C#6 C#5+A5+C#6 | G5+Bb5! G5+Bb5! | G5+Bb5! G5+G6! F5+F6! Eb5+Eb6!');
  l('C',1498,'C2+G2+C3+E3 C2+G2+C3+E3 | C2+E3+G3 C2+E3+G3 | C2+F3+Ab3 C2+F3+Ab3 | C2+E3+G3 C2+E3+G3 | - F2! G2! A2! | F2+F3:3 E2+E3 | - Bb2! C3! Db3! | Eb2+Eb3+Bb3:3 Eb3+Bb3');
  l('L',1502,'- F2! G2! A2! | F2+F3:3 E2+E3 | Eb2+Eb3 | ~');
  l('R',1502,'- F1+F2! G1+G2! A1+A2! | F2+F3:3 E2+E3 | - Bb2+Bb3! C3+C4! Db3+Db4! | Eb3+Bb3+Db4:3 Eb3+Bb3+C4');
  h('R',1504,1506,'Eb2',0,-4);
  for(const id of ['B','Q']){
    l(id,1504,'- Bb3! C4! Db4! | Eb4+G4:3 Eb4+G4,');
    l(id,1504,'- Bb3! C4! Db4! | Ab3+Db4:3 Ab3,',-12,-2);
  }
  // Anticipation of the next choral entry, initially piano.
  l('Q',1504,'Bb4 | ~,',0,-8);
  l('P',1504,'Bb5 Bb4 Bb5 Bb4 | Bb5 G5 C6 Bb5',12,-10);
  // The GM kick decays too quickly for the bass-drum tremolo. Timpani
  // keep the roll while the bass drum colours only the large beats.
  for(const [i,v] of [[0,-38],[2,-34],[4,-31],[6,-20],[7,-21]])n('D',1498+i,0,1,36,0,v);
  for(let i=0;i<2;i++)roll('K',1504+i,0,4,'Eb2',24,-20+i*9,-10+i*9);


  // p. 215. The two choruses overlap through "Vergängliche". The
  // orchestra clears completely here, leaving only full organ. In 214
  // the sudden piano belongs to the upper voices, not the bass entry.
  const answer='C5! | C5 C5 | C5:3 Db5 | C5,:2 - | - A4 | Bb4 C5 | Eb5 | D5,';
  l('A',1506,answer);
  l('S',1506,answer,0,-2);
  l('Q',1506,answer,0,-2);
  l('A',1506,'Ab4 | Ab4 Ab4 | Bb4:3 Ab4 | Bb4 - | - F4 | G4 A4 | G4+Bb4 | G4+Bb4,',0,-2);
  l('Q',1506,'C5 | C5 C5 | Ab4+Bb4:3 Ab4+Db5 | Ab4+Bb4 - | - F4+A4 | G4+Bb4 A4+C5 | G4+Bb4 | G4+Bb4,',0,-3);
  l('B',1506,'Eb4 | Eb4+Bb4 Eb4+Bb4 | E4+C5:3 E4 | E4, - | - Eb4+F4 | Eb4+F4 Eb4+F4 | Eb4+G4 | Eb4+G4,');
  l('B',1506,'Ab3+C4 | Ab3+C4 Ab3+C4 | Gb3+Bb3:3 Gb3+Bb3 | Gb3+Bb3, - | - F3 | F3+G3 F3+A3',0,-2);
  l('Q',1506,'Eb4+Bb4 | C4+Eb4 C4+Eb4 | Bb3+E4 | ~ Bb3+Eb4 | A3+E4, -',0,-3);
  l('Q',1506,'Ab3+C4 | Ab3+C4 Ab3+C4 | Gb3+Bb3 | ~ Gb3+Bb3 | F3+A3, -',0,-4);
  l('O',1506,'Ab2+Ab3+C4+Eb4+Ab4+C5! | ~ | Gb2+Gb3+C4+E4+Bb4+C5 | ~ | F2+F3+C4+F4+A4 | F2+F3+C4+G4+Bb4 A4');
  h('O',1511.5,1512,'F2+F3+C4',0,-3);

  // "Das Ewig-Weibliche", the climbing bass and the children's
  // repeated A-flat are independent from the principal upper line.
  const bass='- Eb3 | F3 G3 | Bb3:3 Ab3 | Bb3 C4 F4:2 | - C4 | D4 Eb4 | Bb3+C4 | - F3! G3! Ab3!';
  l('B',1512,bass,0,3);
  l('Q',1512,bass,0,1);
  l('Q',1512,'- Eb3 | F3 G3 | Bb3:3 Ab3 | Bb3 C4 G4:2 | - C4 | D4 Eb4 | Eb4 | - F4 G4 Ab4');
  const women='- C5 | D5 Eb5 | G5:3 G5 | G5, - | - D5 | Eb5 F5';
  l('A',1514,women);
  l('Q',1514,women);
  l('S',1514,women,0,-2);
  l('S',1514,'- Ab4 | Ab4 Ab4 | Ab4:3 Ab4 | Ab4, - | - Ab4 | Ab4 Ab4',0,-4);
  l('A',1514,'- C5 | D5 Eb5 | Eb5:3 Eb5 | Eb5, - | - Bb4+C5 | C5+Eb5 C5+F5',0,-3);
  l('Q',1514,'- Eb4 | Eb4 Eb4 | C5:3 C5 | C5, - | - Ab4+C5 | Ab4+C5 Ab4+C5',0,-3);
  l('B',1515,'- C4 G4:2 | - C4 | D4 Eb4 | Eb4+Ab4 | - F4 G4 Ab4');
  l('V',1512,'Eb6 | D6 | ~ C6^ | D6^ Eb6^ | G6 | ~ | G6 Eb6^ | Eb6^ F6^');
  l('W',1512,'Eb5 | D5 | ~ C5^ | D5^ Eb5^ | G5 | ~ | G5 Eb5^ | Eb5^ F5^');
  for(let j=0;j<4;j++)roll('K',1512+j,0,4,'Bb2',16,j===0?-4:-17+j,-20+2*j);
  l('F',1516,'G5+G6! | ~');
  l('L',1516,'C4+Eb4+G4+Eb5 | ~',0,-3);
  l('H',1516,'G4+Bb4+Eb5 | ~',-7,-6);
  l('O',1516,'G3+C4+Eb4+G4 | ~');
  l('W',1516,'C4+Eb4+Ab4 C4+Eb4+Ab4 | C4+Eb4+Ab4 C4+Eb4+Ab4',0,-5);
  l('C',1516,'C3+G3+Eb4 C3+G3+Eb4 | C3+G3+Eb4 C3+G3+Eb4',0,-4);

  // p. 216. A full bar of vocal rest before the accented half-note
  // triplet. The last "hin-an" is detached from the long swell.
  l('S',1520,'Ab5! | ~, - | - | Ab5! | G5 | ~ | ~, - | - F5! | Eb5^');
  l('A',1520,'F5+Ab5! | ~, - | - | Ab5! | G5 | ~ | ~, - | - F5! | Eb5^');
  l('A',1520,'C5+F5 | ~ - | - | C5+F5 | Bb4+Eb5 | ~ | ~, - | - Bb4+Eb5! | Bb4+Eb5^',0,-3);
  l('B',1520,'Ab4+C5! | ~, - | - | D4! Eb4! F4! | Eb4+Ab4 | ~ | ~, - | - Bb3+Ab4! | Eb4+G4^');
  l('B',1520,'Bb3+Eb4 | ~, - | - | D4! Eb4! F4! | Bb3+Eb4 | ~ | Bb3, - | - Bb3! | Eb4^',0,-3);
  l('Q',1520,'Ab5+F5 | ~, - | - | Ab5+F5 | G5+Eb5 | ~ | ~, - | - F5! | Eb5^',0,-3);
  l('Q',1520,'Bb3+Ab4 | ~, - | - | D4! Eb4! F4! | Bb3+Ab4 | ~ | ~, - | - Ab4! | G4^',0,-3);
  l('F',1520,'Ab5+Ab6! | ~ - | - F6! | G6! Ab6! | G5+Bb5 | ~ | F6 | G6! F6! | Eb6!:1 -');
  l('L',1520,'Bb2+F4+Ab4+Ab5 | ~ - | - F5 | G5! Ab5! | Bb2+Eb4+G4+Bb4 | ~ | ~ | ~ | Eb5+G5!:1 -');
  l('H',1520,'Eb5^:3 Bb4 | D5 C5 | - Bb4^ A4^ Eb4^ | G4 | G4+Bb4+Eb5 | ~ | G4+Eb5 | ~ | Bb4+Eb5!:1 -',-7);
  l('R',1520,'Ab4:3 Eb4 | G4^ F4 | - Eb4! D4! Ab3! | C4^ | Bb2+Ab3+C4 | ~ | Bb2+F3+Ab3 | ~ | Eb3+G3+Eb4!:1 -');
  // Trumpets' upper octave is kept for the long handover to the
  // distant players. It is paired with trombones in the written lower octave.
  l('T',1524,'Bb3+Bb4! F3+F4 | - F3+F4 G3+G4 A3+A4 | D4+D5 | D4+D5 C4+C5',5,2);
  l('O',1520,'Bb2+Bb3+Eb4+Ab4 | ~ -');
  l('V',1520,'Ab6 | ~ | Ab6 F6^ | G6^ Ab6^ | Bb4+Bb6 Bb4+Bb6 | Bb4+Bb6 Bb4+Bb6 | C7 C7 | C7 C7 | Eb7!');
  l('W',1520,'Ab5 | ~ | Ab5 F5^ | G5^ Ab5^ | G5+Bb5+Eb6 G5+Bb5+Eb6 | G5+Bb5+Eb6 G5+Bb5+Eb6 | Ab5+Eb6 Ab5+Eb6 | G5+Eb6 G5+D6 | Bb5!');
  l('C',1520,'Bb1+Bb2+F3+Ab3 Bb1+Bb2+F3+Ab3 | Bb1+Bb2+F3+Ab3 Bb1+Bb2+F3+Ab3 | - | - | Bb1+Bb2+F3+Bb3 Bb1+Bb2+F3+Bb3 | Bb1+Bb2+F3+Bb3 Bb1+Bb2+F3+Bb3 | Bb1+Bb2+F3+Bb3 Bb1+Bb2+F3+Bb3 | Bb1+Bb2+F3+Bb3 Bb1+Bb2+F3+Bb3');
  for(const [i,x,y] of [[0,-1,-10],[1,-9,-23],[4,-23,-18],[5,-17,-13],[6,-12,-7],[7,-6,1]])
    roll('K',1520+i,0,4,'Bb2',18,x,y);
  n('K',1528,0,1,'Eb2',0,4,'!');
  for(const [i,v] of [[0,-45],[2,-35],[3,-27]])n('D',1524+i,0,1,35,0,v);
  n('D',1528,0,3,52,0,-5,'!');


  // pp. 216–217. Isoliert postiert. F trumpets and tenor-clef
  // trombones carry the very broad call. Leave the choir silent beyond
  // its notated release. Strings and bassoons keep the low E-flat.
  h('C',1528,1538,'Eb1+Eb2+Eb3',0,2);
  h('L',1528,1552,'Eb2+Eb3',0,-5);
  h('O',1528,1534.25,'Eb2+Eb3',0,-1);
  l('O',1528,'G3+Eb4+Bb4! | ~ | C4+Eb4+Ab4+C5+Eb5+Ab5 | Bb3+Eb4+G4+Bb4+Eb5+G5 Ab3+Eb4+Ab4+C5+F5',0,-2);
  // Keep the main trumpet call in the higher register, with the
  // lower octave and inner notes projected by the three trombones.
  l('T',1528,'Bb4! | F4^ | Eb5! | D5! C5! | Bb4! | C5^ | F4^ | Eb5! | ~ | D5 C5',5,5);
  l('T',1528,'D4+F4 | Bb3+D4 | G4+Bb4 | F4+Bb4 Eb4+G4 | D4+F4 | Eb4+G4 | Bb3+D4 | G4+Bb4 | ~ | F4+Bb4 Eb4+G4',5,-3);
  l('R',1528,'G3+Bb3+Eb4! | Eb3+G3+Bb3 | C4+Eb4+Ab4! | Bb3+Eb4+G4 Ab3+Eb4+F4 | G3+Bb3+Eb4 | Ab3+C4+F4 | Eb3+G3+Bb3 | C4+Eb4+Ab4! | ~ | Bb3+Eb4+G4 Ab3+Eb4+F4 | Eb3+G3+Eb4!:1 -');
  l('R',1532,'Eb3.:1 -:1 C3+Ab3:2 | Bb2+G3 F3+Eb4 | G3+Eb4:1.5 F3+D4:.5 Eb3+C4:2 | Eb4 | D4! C4^ | Bb3',0,1);

  // 219. The chromatic change E-flat major -> F# diminished seventh
  // takes 2, 1, then 3 bars to answer. Winds and harmonium are tied
  // through the responses. The brass and low pizzicati punctuate them.
  h('R',1538,1552,'Eb2',0,-3);
  h('O',1538,1547.25,'Eb2',0,-3);
  for(const [a,b,peak] of [[1538,1541,0],[1541,1543,2],[1543,1547,3]]){
    h('F',a,a+1,'Bb5',0,peak); h('F',a+1,b,'C6',0,peak);
    h('L',a,a+1,'Eb5+G5+Bb5',0,-3); h('L',a+1,b,'F#5+A5+C6',0,-2);
    h('O',a,a+1,'Eb4+G4+Bb4+Eb5+G5',0,-2);
    h('O',a+1,b,'Eb4+F#4+A4+C5+F#5',0,-3);
    h('H',a,a+1,'Bb4+D5+F5',-7,1); h('H',a+1,b,'Bb4+C#5+E5+G5',-7,2);
    h('T',a,a+1,'Bb4+D5+F5',5,peak-4); h('T',a+1,b,'Bb4+C#5+E5+G5',5,peak-5);
  }
  l('R',1539,'- Eb3! | Bb2! C4! | - Eb3! | Bb2! C4! | -:1.5 F3:.5 Eb3:2 | Eb4! | D4!:3 C4^ | Bb3^ | ~ C4 | Ab3!:3 G3! | F3 | Eb3 | ~',0,3);
  for(const [bar,extra] of [[1539,0],[1541,1],[1543,4]]){
    l('K',bar,'- Eb3! | Bb2!',0,extra);
    l('C',bar,"- Eb2+Eb3' | Bb1+Bb2' Bb2+Eb4'",0,extra);
    l('P',bar,"- Eb2+Eb3' | Bb1+Bb2' Bb2+Eb4'",0,extra);
    n('D',bar+1,2,1.8,49,0,extra-20);
    n('W',bar+1,2,.58,'C4',0,extra-4,"'");
  }
  h('F',1547,1550,'D6',0,-1);h('F',1550,1552,'Eb6',0,3);
  h('L',1547,1550,'F5+Ab5+Bb5',0,-3);h('L',1550,1552,'Eb5+G5+Bb5',0,-1);
  h('H',1547,1550,'C5+Eb5+F5+A5',-7);h('H',1550,1552,'Bb4+D5+F5+Bb5',-7);
  h('T',1547,1550,'C5+Eb5+F5+A5',5,-4);
  h('O',1547,1550,'Eb4+Ab4+Bb4+D5+F5+Ab5',0,-3);
  h('O',1550,1552,'Eb4+G4+Bb4+Eb5+G5+Bb5',0,-1);
  h('V',1550,1552,'Eb5+G5+Bb5+Eb6',0,-6);
  h('W',1550,1552,'Eb4+Bb4+Eb5',0,-5);

  // 220. Pesante. The remote choir of brass gives way to the main
  // orchestra before its last three calls. The pedal moves to B-flat
  // before the tonic return. The grace attacks of the upper strings
  // are deliberately short and land on the downbeat.
  l('T',1552,'- G3+G4! | D3+D4! Bb3+Bb4^ | C4+C5 | Bb3+Bb4:1.5 A3+A4:.5 G3+G4:2 | G4+G5 | ~ | F4+F5^ | Eb4+Eb5,',5,4);
  l('H',1556,'- Bb4! | Eb5! F4! | G4:1.5 A4:.5 Bb4:2 | Bb3,',-7,4);
  l('R',1556,'- Eb3+Eb4! | Ab3+Ab4! Bb2+Bb3! | C3+C4:1.5 D3+D4:.5 Eb3+Eb4:2 | Eb2+Eb3,');
  l('F',1552,'Eb6^ | ~ Bb5 | Ab6 | ~ | G6 | ~ | ~ | F6,',0,-4);
  l('L',1552,'Eb3+G5+Bb5+Eb6 | Eb3+G5+Bb5+Eb6 Eb3+Eb5+G5+Bb5 | Ab3+Ab5 | ~ | Eb3+G5+Bb5 | ~ | Bb2+G5+Bb5 | Bb2+F5+Ab5,',0,-3);
  l('V',1552,'Eb5:.13 Eb6 | ~ Bb5 | Eb5:.13 Ab6 | ~ | Eb5:.13 G6 | ~ | ~ | F6,',0,-3);
  l('W',1552,'Eb4:.15 Eb5+Eb6 | ~ Bb4+Bb5 | Eb4:.13 Ab5+Ab6 | ~ | Eb4:.13 G5+G6 | ~ | ~ | F5+F6,',0,-6);
  l('O',1552,'Eb2+Eb3+G3+Bb3+Eb4+G4+Bb4+Eb5+G5! | ~ | Eb2+Eb3+Ab3+C4+Eb4+Ab4+C5+Ab5 | ~ | Eb2+Eb3+G3+Bb3+Eb4+G4+Bb4+G5 | ~ | Bb2+Eb3+G3+Bb3+Eb4+G4+Bb4+G5 | Bb2+F3+Ab3+Bb3+F4+Ab4+Bb4+F5,',0,-3);
  l('C',1556,'Eb2+Eb3 | ~ | Bb1+Bb2 | ~,',0,2);
  n('D',1552,0,3,52,0,-13,'!');
  for(const [i,v] of [[0,-40],[2,-41],[4,-34],[6,-30],[7,-23]])n('D',1552+i,0,1,35,0,v);

  // pp. 218. Three great spans of the final E-flat, not 12 repeated
  // chords. The melody is rearticulated by remote players in 1561,
  // 1565 and 1570. The organ releases before the final eighth note.
  const chord={
    F:'Eb6+G6', L:'Eb3+G5+Bb5', H:'F4+Bb4+D5',
    V:'Eb6+G6', W:'Bb4+Eb5+G5', C:'Eb1+Eb2+Bb3',
    O:'Eb2+Eb3+G3+Bb3+Eb4+G4+Bb4+Eb5+G5'
  };
  for(const id of ['F','L','H','V','W','C']){
    const shift=id==='H'?-7:0,weight='VWF'.includes(id)?-5:-2;
    h(id,1560,1563.875,chord[id],shift,weight,'!');
    h(id,1563.96875,1567.96875,chord[id],shift,weight);
    const stop='VWC'.includes(id)?1568.25:1572;
    h(id,1567.96875,stop,chord[id],shift,weight);
  }
  h('O',1560,1572,chord.O,0,-5,'!');
  h('R',1560,1572,'Eb2',0,-2,'!');
  h('R',1560,1564,'Eb3',0,-3);
  for(const bar of [1561,1565]){
    l('T',bar,'Bb4! | F4! | G4+G5!',-7,9);
    l('R',bar,'Eb4! | Bb3! | C5!',0,6);
  }
  h('T',1568,1572,'F4+Bb4+D5',-7,1);
  h('R',1568,1572,'Eb3+G3+Bb3',0,-3);
  h('T',1570,1572,'Bb4',5,4,'!');
  h('R',1570,1572,'Eb4',0,3,'!');
  for(let i=0;i<12;i++){
    const accent=[0,4,8].includes(i);
    const level=[-9,-13,-12,-11,-8,-12,-11,-10,-6,-10,-9,-6][i];
    roll('K',1560+i,0,4,'Eb2',[18,19,19,18,19,18,19,19,18,19,18,17][i],level,level+2);
    if(accent){
      n('D',1560+i,0,3,52,0,-10,'!');
      n('D',1560+i,0,1,49,0,-8,'!');
      n('D',1560+i,0,1,35,0,-7,'!');
    }
  }
  // Eighth + eighth rest + quarter rest + half rest. Keep all seven
  // eighths of the silence on export so the native releases can decay.
  for(const [id,keys,weight] of [
    ['F','Eb6+G6',-1],['L','Eb3+G5+Bb5',-2],['H','Eb3+Bb3+Eb4+G4',0],
    ['T','Eb4+G4+Eb5',5],['R','Eb2+Eb3+G3+Bb3+Eb4',0],
    ['V','Eb5+Bb5+G6',-2],['W','Eb4+G4+Bb4',-1],['C','Eb1+Eb2+Bb2+Eb3',1],
    ['K','Eb2',3],['D',35,2]
  ])n(id,1572,0,.5,keys,0,weight,'!');
  // Stagger the breath over the organ while Choir II's lower voices
  // continue. Preserve the written rests and all original attacks.
  for(const e of s.notes){
    if(e.bar>=1506&&e.bar<=1510&&'SABQO'.includes(e.id)){
      if(e.bar===1506)e.offsetMs=({S:10,A:0,B:4,Q:8,O:5})[e.id];
      if(Math.abs(e.left+e.d-s.at(1509.5))<.001)e.liftMs=({S:4,A:26,B:-14,Q:12})[e.id];
      if(Math.abs(e.left+e.d-s.at(1510.5))<.001)e.liftMs=-25;
    }
    if(e.bar>=1528&&e.bar<1538&&'TR'.includes(e.id))e.offsetMs=e.id==='T'?6:7;
    if(e.bar>=1561&&e.bar<1568&&'TR'.includes(e.id))e.offsetMs=6;
    if(Math.abs(e.left+e.d-s.at(1572))<.001&&'FLHTR'.includes(e.id))
      e.liftMs=({F:51,L:42,H:25,T:45,R:30})[e.id];
    if(e.bar===1572){
      e.liftMs=({D:-14,K:-9,C:-36,R:-20,T:0,H:-17,W:-14,V:-17,L:-4,F:2})[e.id];
      if('TD'.includes(e.id))e.weight-=2;
    }
  }
  return s;
}
function create(Project){return notation().create(Project);}
module.exports={fx:require('../tools/ensemble-mix.cjs').hall('mahler-finale'),title,create,notation};
