'use strict';
// Amy M. Beach, Symphony in E minor "Gaelic", Op. 32, movement II.
// A. P. Schmidt, Boston, 1897, plate S.436, printed pp. 78–112.
// Written pitches, not concert ones. B is flat on the F-major staves,
// F is sharp for the B-flat clarinets, F horns read without a signature.
// A natural or altered pitch is explicit at every attack. Durations count
// sixteenths, ~ ties a note into the next one, . / > / ! shape gate and accent.
// Each | starts the next measure. A stand-alone * pads the rest of the bar.
const signature={Cl:{F:1},H:{},H2:{},Eh:{},Ti:{},Tri:{}};
const transpose={Cl:-2,H:-7,H2:-7,Eh:-7,Db:-12,Pic:12};
const meter=m=>m===0?2:m<=18||m>=168&&m<=194?24:8;
const edges=[0];
for(let m=0;m<=213;m++)edges.push(edges[m]+meter(m));
const beat=(m,x=0)=>(edges[m]+x)/4;
function pitch(part,key){
  const m=/^([A-G])(bb|b|n|#|x)?(\d)$/.exec(key);
  if(!m)throw Error('Unknown note '+part+' '+key);
  const [,pc,a,oct]=m;
  const alter=a?{b:-1,bb:-2,n:0,'#':1,x:2}[a]:(signature[part]||{B:-1})[pc]||0;
  return 12*(+oct+1)+'C D EF G A B'.indexOf(pc)+alter+(transpose[part]||0);
}
function notation(){
  const attacks=[],last=new Map();
  function line(part,from,text,step=2,style=''){
    for(const [i,s] of text.trim().split('|').entries()){
      const m=from+i,len=meter(m);
      let at=0;
      if(!s.trim())continue;
      for(const item of s.trim().split(/\s+/)){
        if(item==='*'){at=len;break;}
        const [name,value]=item.split(':'),d=value==='*'?len-at:value?({t:2/3,u:4/3,s:1/3}[value]||Number(value)):step;
        if(!(d>0)||at+d>len+1e-7)throw Error(part+' m.'+m+' at '+at+' + '+d+' '+item+' / '+len);
        const key=name.replace(/[.>!_]/g,''),art=name.slice(key.length);
        if(key!=='-')for(const tone of key.split('+')){
          const tie=tone[0]==='~',n=pitch(part,tie?tone.slice(1):tone),id=part+'-'+n;
          const prior=last.get(id);
          if(tie){
            if(!prior||Math.abs(prior.pos+prior.d-edges[m]-at)>1e-7)throw Error('Tie '+part+' m.'+m+' '+item);
            prior.d+=d;
          }else{
            const e={part,m,at,pos:edges[m]+at,d,n,art,style};
            attacks.push(e);last.set(id,e);
          }
        }
        at+=d;
      }
      if(Math.abs(at-len)>1e-6)throw Error(part+' m.'+m+' '+at+' / '+len+' · '+s);
    }
  }
  const staff=(p,d=2,s='')=>(m,notes,step=d,style=s)=>line(p,m,notes,step,style);
  const H=staff('H'),H2=staff('H2'),Ob=staff('Ob'),Cl=staff('Cl'),Fg=staff('Fg'),Fl=staff('Fl'),
    Eh=staff('Eh'),Pic=staff('Pic'),Ti=staff('Ti'),Tri=staff('Tri'),
    I=staff('I'),II=staff('II'),Va=staff('Va'),Vc=staff('Vc'),Db=staff('Db');

  // p. 78. The anacrusis is a written eighth on horn I. The four string
  // desks enter successively, with the bass waiting until the second bar.
  H(0,'D4 | G4:3 A4:1 G4 G4:6 ~G4:3 A4:1 G4 G4 A4 B4 | E5:12 ~E5:4 D5 C5:4 B4 | A4:6 C5:6 ~C5:3 D5:1 C5 D4:4 C5');
  I(1,'-:18 C4:6 | ~C4:3 D4:1 C4 C4 D4 E4 F4:4 G4 A4 B4 C5 | D5:6 ~D5:3 E5:1 D5 A5:4 G5 F5 E5 D5');
  II(1,'-:6 G3:3 A3:1 G3 A3:6 ~A3:4 A3 | A3:4 A3 C4:4 C4 C4 A3 A3+D4 C4:4 F4 | F4 D4 D4 F4:6 ~F4:3 G4:1 F4 A4 G4 F4');
  Va(1,'-:6 E3:4 E3 E3:3 F3:1 E3 E3:4 E3 | F3:4 C3 A3:4 A3 F3:3 G3:1 F3 F3 G3 A3 | B3 F3 F3 A3:6 B3:4 B3 D4:4 G3');
  Vc(1,'-:12 A2:4 A2 G2:3 A2:1 G2 | F2:4 F2 E2:3 F2:1 E2 C2:4 D3 C3:4 C3 | B2:3 C3:1 B2 A2:4 A2 G2:6 B2:6');
  Db(2,'-:16 D3 C3:4 C3 | B2:3 C3:1 B2 A2:4 A2 G2:6 B2:6');

  // p. 79. The solo oboe takes the horn's tune. The simultaneous
  // clarinet and bassoon pairs articulate downbeats and light replies.
  H(4,'~C5:6 ~C5 B4 Bb4 A4:6 Bn4 *');
  I(4,'E5 D5 C5 D5:4 A4 B4:4 D4 A4:4 E4 | F4 *');
  II(4,'F4:4 F4 F4 E4 Eb4 D4:6 En4:6 | F4 *');
  Va(4,'A3:6 B3:4 F#3 G3:6 B3:6 | A3 *');
  for(const low of [Vc,Db])low(4,'C3:12 ~C3:3 D3:1 C3 C3:4 C3 | F2 *');

  const pair=(...chords)=>chords.map(c=>c+'_:4 '+c+'.').join(' ');
  const obA='F4:3 G4:1 F4 F4:3 G4:1 A4 D5:6 C5:4 B4';
  const obB='A4:3 F4:1 A4 G4:3 C4:1 G4 F4:6 ~F4 - ';
  Ob(4,'-:22 C4 | '+obA+' | '+obB+'C4 | '+obA+' | '+obB.replace('C4:1','D4:1')+'C5');
  Ob(9,'D5:3 E5:1 C5 D5:3 E5:1 C5 F5:6 E5:4 F5 | D5:3 C5:1 A4 A4:3 B4:1 C5 D5:6 ~D5 - E4 | '+obA+' | '+obB+'C5');
  Cl(5,pair('A3+D4','B3+E4','C4+E4','D4+F4'));
  Cl(6,pair('D4+G4')+' D4+G4_:4 D4+F4. D4+G4:4 B3 B3:4 A3');
  Cl(6,'-:18 D4:3 E4:1 D4');
  Cl(7,'G3+D4:4 D4 B3+E4:4 E4+G4 G4:3 A4:1 G4 F4:4 C4+F4');
  Cl(7,'-:12 E4:4 E4 *');
  Cl(8,'B3+G4:4 E4+G4 E4+~G4:4 D4+F4 D4+G4:4 C4+D4 B3+D4:3 D4+G4:1 G4+B4');
  Cl(9,pair('F4+A4','F4+C5','G4+B4','G4+D5'));
  Cl(10,'E4+G4_:4 F4+B4. G4+B4:4 F4+B4 E4+B4:4 E4+A4 F4+C5:4 F4+B4');
  Cl(11,'G4_:4 F4+G4. E4+G4_:4 D4+G4. C4+G4_:4 C4+C5. F4 B4 A4');
  Cl(11,'-:18 C4:4 C4.');
  Cl(12,'B3+G4:4 C#4+G4 D4+G4:4 D4+F4 D4+G4:4 G4+B4 B4+D5:3 A4+C5:1 G4+B4');
  Fg(5,pair('F3','F3','F3+G3','F3+G3'));
  Fg(6,'F3+A3:4 A2+F3 C3+G3_:4 C3+B3 A3:4 F3 C3+F3:4 B2+E3');
  Fg(6,'-:12 F3:3 E3:1 D3 *');
  Fg(7,'A2+F3:4 A2+A3 D3+F3:4 C3+A3 Bn2+G3:4 Bn2+G3 C3+G3:4 C#3+G3');
  Fg(8,'D3+F3:4 Cn3+A3 B2+G3:4 C3+B3 A3:4 C3 F2+C3:4 -');
  Fg(8,'-:12 C3:3 A2:1 G2 *');
  Fg(9,pair('B3+C4','G3+C4','A3+C4','A2+C4'));
  Fg(10,'B2+B3:4 C3+A3 D3+A3:4 C3+A3 B2+A3:4 B2+G3 C3+D4:4 C3+B3');
  Fg(11,'D3+A3:4 C3+F3 B2+F3:4 A2+F3 G2+F3:4 G2+D3 C3:4 C#3+E3');
  Fg(12,'D3+F3:4 G2+G3 Cn3+G3:4 C3+B3 C4:3 A3:1 D4 C4 *');
  Fg(12,'-:12 F2:6 ~F2 *');
  Fl(12,'-:22 C6');

  // p. 80. The flute doubles the oboe an octave higher. The second horn
  // staff enters only at the cadence. The held fermata is on the fourth pulse.
  Fl(13,'D6:3 E6:1 C6 D6:3 E6:1 C6 F6:6 E6:4 F6 | D6:3 C6:1 A5 A5 B5 C6 D6:6 ~D6:4 -');
  Ob(13,'D5:3 E5:1 C5 D5:3 E5:1 C5 F5:6 E5:4 F5 | D5:3 C5:1 A4 A4 B4 C5 D5:6 ~D5:4 E4 | '+obA);
  Ob(16,'A4:3 F4:1 A4 G4:3 D4:1 G4 F4:6 ~F4 - D4:1 G4:1 | F4:6 ~F4:3 D4:1 G4 F4:6 ~F4:3 D4:1 G4 | F4:12 ~F4:12');
  Cl(13,pair('F4+A4','F4+A#4','G4+B4','An4+B4'));
  Cl(14,'G4+B4:4 G4+D5 G4+B4 G4 G4 G4:3 A4:1 G4 E4+F4:4 E4+F4');
  Cl(14,'-:10 D4 E4:4 E4 *');
  Cl(15,'G4_:4 G4. G4 A4 G4 G4:3 A4:1 G4 G4 D5 C5');
  Cl(15,'E4_:4 E4. E4:4 E4 E4:4 E4 E4:4 E4');
  Cl(16,'D#4+B4_:4 E4+B4. E4+A4:4 F4+A4 G4:3 F#4:1 Fn4 E4+G4:4 E4+A4');
  Cl(17,'G4 F#4 Fn4 C4+E4:4 C4+E4 D4 C4 B3+D4 A3+C4:4 A3+C4 | C4:6 B3:12 E4:6');
  Cl(17,'D4:4 B3 * | F3:12 F3:12');
  Fg(13,pair('B3+C4','B3+C4','A3+C4','A3+C#4'));
  Fg(14,'A3+D4:4 A3+Cn4 F3+C4:4 F3+A3 Bn2+A3:4 Bn2+A3 Bn2+G#3:4 Bn2+G#3');
  Fg(15,pair('B2+G#3')+' A2+A3_:4 A2+F3. G2+B3_:4 G2+F3. G#2+F3_:4 G#2+F3.');
  Fg(16,'A2+F3_:4 A2+F3. B2+G3:4 C3+B3 C3+A3:4 F2+A3 B2+B3:4 B2+E3');
  Fg(17,'A2+F3:4 F2+F3 B2+F3:4 C3+E3 A3 G3 F3 G2+D3:4 G2+C#3 | D2+D3:12 *');
  Fg(17,'-:12 C3:4 F2 *');
  H(13,'D5:6 D#5:6 E5:12 | ~E5 - G4 C5:4 C5 ~C5:3 D5:1 C5 B4:4 -');
  H2(14,'-:10 C4+E4 F#3+E4:4 F#3+E4 F#3+D#4:4 -');
  I(18,'-:6 A3:6 E4:6 D4:6');
  II(18,'-:6 G3:12 B3:6');Va(18,'-:6 F3:12 F3:6');
  for(const low of [Vc,Db])low(18,'D3:12 C3:6 B2:6');
  function grace(part,m,at,key,d=.32){
    const pos=edges[m]+at;
    const prior=attacks.find(e=>e.part===part&&e.pos+e.d===pos);
    if(!prior||prior.d<=d)throw Error('Grace at '+part+' m.'+m);
    prior.d-=d;
    attacks.push({part,m,at:at-d,pos:pos-d,d,n:pitch(part,key),art:'',style:'grace'});
  }
  grace('Ob',5,12,'F4');grace('Ob',7,12,'F4');grace('Ob',9,12,'C5');

  // Schmidt p. 81. The first ledger line runs through the head in all
  // eight bars, including m. 20. The trill continues without a step down.
  function trill(play,m,main,upper,finish){
    const pulses=finish?10:12;
    play(m,Array.from({length:pulses},(_,i)=>i%2?upper:main).concat(finish||[]).join(' '),2/3,'trill');
  }
  Ob(19,'F4 *');Cl(19,'A3+D4 *');
  for(let m=19;m<27;m++)trill(I,m,'C4','D4');
  II(19,'A3:6 -');Va(19,'F3:6 -');Vc(19,'F2:6 -');Db(19,'F2:6 -');
  II(21,'-:4 F5+A5 - | - B4+D5 D5+G5 - | - Ab4+Bn4 Bn4+F5 - | - Gb4+B4 B4+Eb5 - | - Ab4+D5 - G4+Db5 | Gb4+C5 F4+Bn4 E4+B4 Eb4+A4');
  Va(21,'-:4 F4+A4 - | - E4 B4 - | - D4 Ab4 - | - Eb4 Gb4 - | - F4 - En4 | Eb4 D4 Db4 C4');
  for(let m=21;m<=24;m++)Vc(m,'-:4 C4 -');
  Vc(25,'- Bn3 - Bb3 | A3 Ab3 G3 Gb3');
  I(27,'Bn3 C4 Bn3 C4 Bn3 C4 Bn3 C4 | Bn3 C4 C#4 D4 D4 Eb4 En4 F4 | F#4 G4 G#4 A4 B4 Bn4 C5 C#5 | D5 D#5 E5 F5 E5 F5 G5 G#5',1,'light');
  II(27,'D4+Ab4 * | Bn3 - D4 - | E4 - E4+B4 - | F4+A4 - E4+D5 -');
  Va(27,'Bn3 * | Ab3 - Bn3 - | B3 - G3 - | An3 - E3+D4 -');
  Vc(27,'F3 Ab3 G3 Gb3');Db(27,'- Ab3 G3 Gb3');
  for(const low of [Vc,Db])low(28,'F3 E3 Eb3 D3 | Db3 - C3 - | Bn2 - Bb2 -');
  Fl(31,'A5 B5 B5 A5 A5:4',1);Cl(31,'-:4 B4 C5 C5 B4',1);
  H(31,'-:4 G#4 G#4');H2(31,'-:4 E3+B3 E3+B3');
  I(31,'A5. B5. B5. A5. A4.:2 E5.:2',1);
  II(31,'E4+C#5 - A4.:1 B4.:1 B4.:1 A4.:1');Va(31,'E3+C#4 - C#4 -');
  Vc(31,'A2 - - E3');Db(31,'A2 *');

  // p. 82. Wind trills answer the rising chromatic scale. A last
  // accented sixteenth leaves space for the strings' change of bow.
  for(const high of [I,Fl]){
    high(32,'A5. E5. A5. C#6.');
    trill(high,33,'D6','E6');trill(high,34,'E6','F6',['D6','E6']);
  }
  Fl(35,'F6. *');I(35,'F6!:1 -:5 F4');
  Cl(32,'B4. F4. B4. D#5.');trill(Cl,33,'E5','F5');trill(Cl,34,'F#5','G5',['E5','F#5']);
  Cl(35,'G5. *');
  Fg(32,'A3 B3 B3 A3 A3 B3 B3 A3 | B3 A3 A3 G3 G3.:2 G2.:2',1);
  Fg(32,'-:4 E4. E4. | D4 D4:4 F3 | C3+E3:4 C2+C3:4 | F2+C3. *');
  H(32,'- G#4+E5. - G#4+E5. | A4+F5. A4+F5:4 A4+F5 | F4+E5 F4+D5:4 F4+E5 | E4+C5 *');
  H2(32,'- E3+B3. - E3+B3. | D3+C4. D3+C4:4 D3+C4 | G3+B3 G3+B3:4 G3+B3 | C3+C4 *');
  Ti(34,'C3. C3. - C3. | F2. *');
  II(32,'C#5. E4. C#5. A5.');
  II(33,'B5. C6. C6. B5. C6. B5. B5. A5. | A5 G5 G5 B5 B5 A5 A5 G5 | F5> F4 G4 F4 F4 F4 G4 A4',1);
  Va(32,'A3. B3. B3. A3. E4.:2 C#5.:2 | D5.:2 D4.:2 E5. D5. D5. Cn5. | C5 B4 B4 D5 D5 C5 C5 B4',1);
  Va(35,'A4> C3 - A3');
  Vc(32,'A2 - A3.:1 B3.:1 B3.:1 A3.:1 | G3.:1 A3.:1 A3.:1 G3.:1 G2. D4. | C4. C4. C3. C3. | - A3 - D3');
  Db(32,'- E3. A2. - | - G3. G2. - | - C4. C3. C3. | F3> - D3 -');
  // The opening repeat runs from m. 36 to the end of the first ending,
  // m. 55. On the second pass jump from m. 52 to m. 56.
  I(36,'- F4 - E4 | - F4 - E4');
  II(36,'D5 F4 D5 D5 C5 E4 C5 B4 | A4:t B4:t A4:t F4. A4. G4:t A4:t G4:t C4. G4.',1);
  Va(36,'- G3 - G3 | - A3 - B3');
  Vc(36,'- B2 - C3 | - C3 - C3');
  Db(36,'B2 - C3 - | F3 - C3 -');

  // p. 83. The chromatic response passes from the first violins to
  // both winds. At A the piccolo doubles the 8va firsts in real unison.
  I(38,'- C4 E4 F4 G#4 A4 C5 E5 | F5 G5 G5 F5 G5 F5 G5 A5 | D6 F5 D6 D6 C6 C6 Bn5 Bn5 | A5 Bn5 Bn5 A5 Bn5 A5 Bn5 C6',1,'light');
  I(42,'F6 F6 F6 F6 E6 E6 D6 D6 | A6 Bn6 Bn6 G6 A6 Bn6 Bn6 G6',1);
  II(38,'F4:1 -:1 C4 C5 A4 | F4 A4 A4 A4 | - F5 E5 D5 | C5 A4 - A4 | - A5 G5 F5');
  II(43,'A5 Bn5 Bn5 G5 A5 Bn5 Bn5 G5',1);
  Va(38,'A3 C3 E4 E4 | F4 C4 F4 C4 | - A4 G#4 G#4 | A4 C4 - C4 | - C5 Bn4 G4 | F4. D4. F4. D4.');
  Vc(38,'C3 A3 C4 B3 | A3 - C4 - | Bn3 - E3 - | A3 - E4 - | D4 - G3 - | C3. G3. C3. G3.');
  Db(38,'F3 - C3 C3 | F3 - C4 - | Bn3 - E3 - | A3 - E4 - | D4 - G3 - | C3. G3. C3. G3.');
  Cl(39,'-:4 D4+G4:4 | ~G4:4 F4:4 | D4+F4:4 *');Cl(40,'E4:8');
  Fg(39,'-:4 C3+A3:4 | Bn2+~A3:4 E3+G#3:4 | A2+A3:4 *');
  Fl(41,'- C5+E5. E5+A5. C5+E5. | F5+C6. F5+A5. G5+E6. F5+D6. | D6+F6. G5+D6. D6+F6. G5+D6.');
  H(41,'-:4 B4+E5:4 | C5+~E5 C5+E5. C5+D5. C5+D5. | C5+D5:8');
  H2(41,'-:4 B3+G4:4 | A3+~G4 A3+G4. D4+F#4. D4+F#4. | G3+D4:8');
  Pic(43,'A5:1 Bn5 G5:1 A5:1 Bn5 G5:1');
  Cl(43,'E5+G5. A4+E5. E5+G5. A4+E5.');
  Fg(43,'D4+F4. G3+D4. D4+F4. G3+D4.');
  Ti(43,'C3 G2 C3 G2');

  // p. 84. On the tenor-clef bassoon staff, the bass clef returns
  // only after the full rest in m. 48.
  Pic(44,'C6:4 Bn5 C6 Bn5 C6 | A5:t Bn5:t A5:t G5 E5 E5 F5 F5 G5 | A5:4 ~A5:2 -:2',1);
  Fl(44,'E6+G6:6 E6+G6 | C6+E6 C6+E6 E5+C6:1 F5+D6:1 F5+D6:1 G5+E6:1 | A5+F6 A5 F5+A5 F5+Bn5');
  Fl(47,'C6:t D6:t C6:t Bn5 C6 G5:2 -:2 | Ab5:t B5:t Ab5:t G5 Ab5 Bn4:2 -:2 | C5 Db5 Db5 C5 C5 *',1);
  Fl(47,'E5 *');
  Ob(47,'-:4 G5:4 | Ab5 - Bn4:4 | C5:1 -:3 Ab4:4');
  Cl(44,'F5+A5:6 F5+A5 | D5+F5 D5+F5 D5+F5:1 E5+G5:1 E5+G5:1 F5+A5:1 | G5+B5:4 G4+B4 C#5 | F4+D5:4 *');
  Cl(46,'-:6 ~G4');
  Cl(49,'- F4+A4 Fn4:1 G4:1 -:1 Ab4:1');Cl(49,'-:4 Bb4 Bb4');
  Fg(44,'E4+G4 C4+E4:4 E4+G4 | G3+E4 - G3+E4 - | A3+F4 - G3+D4:4 | ~G3+E4 *');
  Fg(49,'- C3+G3 Ab2+Ab3 Ab2+Ab3');
  H(44,'B4+~D5 B4+E5. B4+D5. G4+B4. | - G4+B4 - G4+B4 | ~G4+C5 A4+C5 - A4+C5 | G4+B4 - Ab4+Bb4:4');
  H(48,'~Bb4 Eb5:4 D5 | ~D5 *');H(48,'G4:4 F#4:4 | G4 *');
  H2(44,'~G3+~D4 G3+D4. G3+D4. G3+D4. | - G3+D4 - G3+D4 | ~G3+E4 G3+E4 - G3+D4 | G3+D4 - Bb3+D4:4 | Eb3+Eb4:4 D3+C4:4 | G3+B3 *');
  Ti(44,'C3 G2 C3 G2 | C3 - C3 - | C3 - C3 G2 | C3 *');
  I(44,'C7 C7 C7 C7 Bn6 C7 Bn6 C7 | A6:t Bn6:t A6:t G6. E6. E6. F6. F6. G6. | A6 F6 G6 A6 A5 G6 G6 Bn5',1);
  II(44,'C6 C6 C6 C6 Bn5 C6 Bn5 C6 | A5:t Bn5:t A5:t G5. E5. E5. F5. F5. G5. | A5 D5 E5 F5 A4 E5 E5 Bn4',1);
  I(47,'C6:t D6:t C6:t Bn5. C6. G5. C6. C6. G5. | Ab5:t B5:t Ab5:t G5. Ab5. Bn4. E5. E5. Bn4. | C5 Db5 Db5 C5 C5 Db5 C5 F5',1);
  II(47,'C5 - C5.:1 G4.:1 G4.:1 C5.:1 | Ab4 - Ab4.:1 F4.:1 F4.:1 G4.:1 | E4 - Eb4:1 F4:1 Ab4:1 Gb4:1');
  Va(44,'G4 E4 G4 E4 | G3+E4 G3+E4 G3+E4 G3+E4 | A3+F4 A3+F4 G3+F4 G3+F4');
  Va(47,'G3+E4 G3+E4 - G3+Eb4 | - Eb3+C4 - G3+A3 | - G3+E4 - Ab3');
  for(const low of [Vc,Db])low(44,'C3 G3 C3 G3 | C3 G3 C3 G3 | C3 G3 C3 G3 | C3 - Eb3 - | Ab2 - G2 - | C3 - Ab2 -');

  // p. 85. First ending, mm. 53–55. Short written rests in the
  // interlocking sixteenths keep violin II's answer clear.
  Fl(50,'Db5:t Eb5:t Db5:t G4:1 Ab4:1 Ab4 G4 | ~G4 *');
  Ob(50,'F4 *');
  Cl(50,'G4+Bb4> - Bb3 A3 | F3+~A3 * | - F3+A3 G3+Bb3:4 | F3+A3 *');
  Cl(50,'-:4 G3:4');
  Fg(50,'Db3+Ab3> * | - E3+G3 F3+Ab3:4 | E3+G3 *');
  H(53,'- G4. D5:4 | ~D5 G4. D5. G4 | ~G4 *');
  Ti(51,'- C3 C3 - | - C3 C3 - | -:6 C3 | C3 - C3 C3 | F2 *');
  const ripple='C4:t D4:t C4:t Bn3. C4. Bn3. E4. E4. Bn3.';
  I(50,'Db5 F4 G4 Ab4 Bn3 E4 E4 Bn3 | '+ripple+' | '+ripple,1);
  I(53,'C4. Bn3. C4. Bn3. C4:.5 * | - Bn3. C4. Bn3. C4.:2 C4.:2 | -:6 F4:2',1);
  II(50,'F4 - Ab3:1 Ab3:1 G3:1 G3:1 | C4:1 *');
  II(53,'-:5 Bn3. C4. Bn3. | C4. -:4 G4. C5. A4. | F4 F4 G4 F4 G4 F4 G4 A4',1);
  Va(50,'- F3+Db4 F3 F3 | E3 E3+G3 - F3+Ab3 | - E3+G3 - F3+Ab3 | E3+G3 - - E3+G3 | E3+B3 - E3+B3 E3+B3 | A3 A3 - A3');
  for(const low of [Vc,Db])low(50,'Db3 - G2 - | C3 - C3 - | C3 - C3 - | C3 - - C3 | C3 - C3 C3');
  Vc(55,'- C3 - D3');Db(55,'F3 - D3 -');

  // p. 86. Second ending. The flute's dotted pattern is under a
  // triplet bracket. Each group fills a quarter, not a dotted quarter.
  Cl(56,'F3+A3 * | -:6 D5 | D5+Fn5:8 | G5:8 | G5 Dn5+Fn5:4 B4+E5 | ~B4+~E5 A4+Eb5:4 Bb4+D5');
  Cl(59,'D5:4 Db5:4 | ~Db5 *');
  H(56,'- G4. D5:4 | ~D5 G4. D5. D5. | Eb5:8 | C5:4 D5:4 | ~D5 Eb5:4 C5 | ~C5 Bn4:4 Bb4');
  Ti(56,'-:4 C3 *');
  I(56,'C4. Bn3. C4. Bn3. C4:.5 * | - A3 B3 A3 B3.:.5 *',1);
  II(56,'-:5 Bn3. C4. Bn3. | B3:.5 -:4.5 A3 B3 A3',1);
  Va(56,'E3+G3 *');
  for(const low of [Vc,Db])low(56,'C3 - - C3 | B2 - - B2 | Ab2 *');
  Fl(57,'-:6 Eb5 | Ab5 B5:t Ab5:u Ab5 B5:t C6:u | F6:8 | ~F6:8');
  Fl(59,'C6:4 Bn5:4 | ~Bn5 C6+Eb6:4 Ab5+D6 | ~Ab5+~D6 G5+Db6:4 Ab5+C6');
  Fg(58,'-:4 Eb4:4 | D4:4 Db4:4 | ~Db4 C4:4 -');
  for(let m=58;m<=60;m++)II(m,'Ab3 G3 Ab3 G3 Ab3 G3 Ab3 G3',1,'light');
  II(61,'Ab3 G3 Ab3 G3 Ab3:.5 *',1,'light');
  I(61,'-:5 G3 Ab3 C4',1);
  Va(60,'-:6 Ab4 | ~Ab4 G4:4 Ab4');

  // p. 87. Slurs at the repeated wind notes and the tied bassoon under
  // the first violin figure lead into the triplet exchanges.
  Fl(62,'G5+Bn5:8 | Ab5+C6 Ab5+Ab6. Ab5+Eb6. Ab5+C6. | Db5+Bn5:8 | C5+C6 Eb5+Eb6:4 D#5+D#6 | En5+En6 *');
  Ob(64,'G5:8 | Ab5 Eb5. G#5. D#5 | En5 *');
  Cl(62,'A4+C#5:8 | Bb4+D5 Bb4+Bb5. Bb4+Fn5. Bb4+D5. | A4+Eb5:8 | Bb4+D5:4 Bb4+Db5 Cb5 | Bb4+Db5 *');
  Fg(62,'Eb3. Db4. Eb3. Db4. | C4_:4 * | Eb3. Db4. Eb3. Db4. | C4:4 Bn3:4 | ~Bn3 - E3:4 | ~E3:4 E3:4');
  H(62,'Bb4:8 | Bn4 Bb4. Eb5. Bb4. | Bb4:8 | ~Bb4:8 | Bn4 *');
  I(62,'F4 G4 G4 Eb4 F4 G4 G4 Eb4',1,'light');
  I(63,'D4 Eb4 Ab4 C5 G4 Ab4 C5 Eb5 | F5 G5 G5 Eb5 F5 G5 G5 Eb5 | G5 Ab5 Ab5 Eb5 G5 G#5 G#5 D#5',1);
  I(66,'En5 F#5:t En5:u En5 F#5:t G#5:u | C#6:4 Bn5:3 A5:1');
  II(63,'- Eb4 C5 Ab4 | G4 Eb5 G4 Eb5 | Ab4 - G4:1 G#4:1 G#4:1 Bn4:1');
  II(66,'G#4 - Bn4 A4:t G#4:u | F#4 G#4:t A4:u Bn4 C#5:t D#5:u');
  Va(62,'Eb4 - Eb3 Db4 | C4 C4 Eb3 C4 | Db4 Eb3 Db4 Eb3 | C4 - Bn3 Bn3');
  Va(66,'Bn3 Bn3+G#4:4 Bn3+E4 | C#4+E4 C#4+E4 D#4+F#4 Bn3+F#4');
  for(const low of [Vc,Db])low(62,'Ab2 - Ab2 - | Ab2 * | Ab2 - Ab2 - | Ab2 - Bn2 Bn2');
  Vc(66,'- Bn3 G#4 En4 | C#4 A3 F#3. Bn3.');
  Db(66,'En3 - En3 - | E3:6 E3');

  // p. 88. Triplet figures pass from second to first violins, then
  // the clarinets answer in contrary motion above the timpani roll.
  Fl(70,'-:4 Bn5:4 | ~Bn5:4 Bn5:4');
  trill(Fl,72,'E6','F6');trill(Fl,73,'E6','F6',['D6','E6']);Fl(74,'F6. *');
  Ob(68,'E4 F#4:t E4:u E4 F#4:t G4:u | C5:4 Bn4:3 A4:1 | G4 Bn4:4 F#4 | G4 Bn4:4 F#4 | G4 C5:4 E5');
  trill(Ob,73,'E5','F5',['D5','E5']);Ob(74,'F5. *');
  Cl(68,'- F#3+C#4:4 C#4+F#4 | Cn4+F4:4 C#4+E#4:4 | ~C#4+F4 *');
  Cl(71,'A4:1.5 F4:.5 A4 C#5 D5:t C#5:u | A4+F5. F4+D5. C5+A5. A4+F5.');
  Cl(71,'-:4 G#4:4');
  Cl(73,'C6> A5 F5 D5 C5 A4',4/3);
  Cl(73,'E5 C5 A4 F4:4',4/3);Cl(74,'G4. *');
  Fg(68,'~E3 *');
  Fg(71,'E2+E3:4 D2+D3:4 | C2+C3:8 | ~C2+~C3 C2+C3:4 C2+C3 | F2+F3. *');
  H(69,'B4:4 A#4:4 | F#4 - F#4:4 | ~F#4 F#4:4 F#4 | Fn4 B4:4 B4 | ~B4 B4. B4. B4. | C5. *');
  H2(72,'- D4+F4:4 D4+F4 | G3+~F4 G3+F4. G3+F4. G3+F4. | C4+E4. *');
  Ti(72,'C3 C3 - C3');trill(Ti,73,'C3','C3');Ti(74,'F2. *');
  I(68,'G#5:4 Gn5:4 | ~G5:4 D#5:u E5:u F#5:u | E5 - Bn4 C5:t Bn4:u | E5 - Bn4 C5:t Bn4:u | E5 C5:t C5:u G5 E5:t E5:u');
  I(73,'B5 G5 E5 C5 B4 G4',4/3);I(74,'F4> F4 G4 F4 G4 F4 G4 A4',1,'light');
  II(68,'E5:4 E4 F#4:t Gn4:u | Cn5>:4 Bn4:3 A4:1');
  II(70,'G4 E4:t G4:u F#4:4 | G4 E4:t G4:u F#4:4 | G4 E4:t E4:u Bb4 G4:t G4:u');
  II(73,'D5 B4 G4 E4 D4 B3',4/3);II(74,'A3. - E4. Eb4.');
  Va(68,'E4 Bn3 Gn4 E4 | A#3:4 Bn3 D#4 | E4 Bn3. D#4. Bn3. | E4 Bn3:4 Bn3 | B3:4 G3+E4:4 | ~G3+~E4:4 C3 C4 | C4> A3 - C4.');
  Vc(68,'Bn3 E3 - E3 | - E3 E3 E3 | E3. Bn3. E3. Bn3. | E3 Bn3 D3 Bn3 | C3 B3 C3:4 | ~C3:4 C3:4 | F3. C3. - F3');
  Db(68,'E3 - E3 - | E3 - E3 E3 | E3 - E3 - | E3 - D3 D3 | C3 - C3:4 | ~C3:4 C3:4 | F3. - F3. -');

  // p. 89. Triangle and timpani remain separate from the string trills.
  const runA='D5 F4 D5 D5 C5 E4 C5 B4';
  const runB='A4:t B4:t A4:t F4 A4 G4:t A4:t G4:t C4 G4';
  I(75,runA+' | '+runB+' | F4 C4 E4 F4 G#4 A4 C5 E5',1);
  const twoTrills=(play,m,a,b,c,d)=>play(m,[a,b,a,b,a,b,c,d,c,d,c,d].join(' '),2/3,'trill');
  twoTrills(I,78,'F5','G5','F#5','G5');
  twoTrills(I,79,'G5','A5','G#5','A5');
  twoTrills(I,80,'A5','B5','C6','D6');
  II(75,'D4:4 En4:4 | F4 C4 Bn3 Bb3 | A3 - G#4:1 A4:1 A4:1 Gn4:1');
  II(78,'F4 G4 G4 F4 A4 G4 B4 A4 | D5 F4 F4 D5 Db5 E4 C5 B4 | '+runB,1);
  Va(75,'C4 B3 A3 G3 | F3 A3 D3 E3 | F3 - - C4 | C4 C4 F3 F3 | ~F3 F3 F3 F3 | ~F3 C3 C4 C3');
  Vc(75,'- F3 - C3 | ~C3 C3:4 C3 | ~C3 C4:4 B3 | A3:4 Eb4:4 | D4:4 Db4:4 | C4:4 B3:4');
  Db(75,'F3 - F3 - | F3 - F3 - | F3 *');
  for(let m=78;m<=80;m++){Db(m,'F3 F3 - F3');Ti(m,'F2 F2 - F2');}
  Tri(78,'A5:4 A5:4 | -:4 A5:4 | A5:4 A5:4');
  H2(80,'- G3+G4 G3+G4 G3+G4');H(80,'-:6 F4+B4');
  Cl(80,'-:4 C4+A4. C4+A4.');Ob(80,'- A4 C5 E5.');

  // p. 90. The upper semiquaver line grows out of a trill. Separate
  // pizzicato changes on the two bass desks, a beat apart.
  Pic(82,'G#5:8 | A5 F5. A5. C5. | F5_:4 A5 C6:1 D6:1 | E6 A5:1 C6:1 D5. A5. | F5.:1 *');
  Fl(81,'- F6+A6. A5+F6. F5+A5. | E5+G#5:8 | F5+A5 A5+G6. A5+D6. F5+A5.');
  Fl(84,'D6:t E6:t D6:t C6:1 A5:1 F5+A5 G5+B5:1 A5+C6:1 | B5+D6 A5:1 B5:1 D5. E5+A5.');
  Fl(84,'A5:3 *');
  Fl(86,'F5.:1 -:3 C6:t Db6:t C6:t Db6:t B5:t C6:t');
  Ob(81,'C5. A5. F5. A4. | G#4:8 | A4 A5. F5. C5.');
  Ob(83,'- F5 C5 A4');
  Ob(84,'D5:t E5:t D5:t C5:1 A4:1 F4+A4 G4+B4:1 A4+C5:1 | B4+D5 A4+C5:1 B4+D5:1 B4+D5. B4+E5.');
  Ob(84,'A4:3 *');
  Ob(86,'A4+F5.:1 -:3 C5:t Db5:t C5:t Db5:t B4:t C5:t');
  Cl(81,'B3+G4. - B4+G5. D5+B5. | F5+A#5:8 | G5+B5 B4+G5. B4+D5. G4+B4.');
  Cl(84,'G4+B4:4 B4+D5 A4+C5:1 B4+D5:1 | C5+E5 B4:1 C5:1 C5. C5. | G4+B4_:4 Ab4+Bb4:4');
  Cl(85,'- E4 E4 F4');
  Fg(81,'- C3+C4:4 C3+C4 | C3+C4:8 | ~C3+~C4 * | F2+F3:6 F2+F3 | ~F2+~F3 F2+G3:4 C3+C4');
  Fg(86,'C4:8');Fg(86,'F3:4 Eb3:4');
  H(81,'E4+C5:6 C5+E5 | B4+G5:8 | C5+~G5 C5+E5:4 G4+C5 | E4+G4 E4+G4 C5 G4 | A4 F4+A4:4 F4+B4 | E4+C5 - Eb4+Db5:4');
  H2(81,'G3+G4:6 C3+E4 | C3+F4:8 | ~C3+E4 C3+G4:4 C3+E4 | - C3+G3:4 C3+G3 | ~C3+~G3 C3+G3:4 C3+G3 | ~C3+~G3 - Eb3:4');
  Tri(81,'- A5 A5 A5 | A5 *');trill(Ti,81,'F2','F2');
  for(let m=82;m<=85;m++){Ti(m,'F2 C3 F2 C3');Db(m,'F3 C4 F3 C4');}
  Ti(86,'F2 *');
  I(81,'C6 D6 C6 D6 C6 D6 C#6 D6 C#6 D6 Bn5 C#6',2/3,'trill');
  I(82,'D6 E6 E6 Cn6 D6 E6 E6 C6 | F6 F6 F6 F6 E6 F6 E6 F6 | D6:t E6:t D6:t C6 A5 A5 A5 B5 C6 | E6 G5 A5 B5 D5 A5 A5 E5 | F5:t G5:t F5:t E5 F5 C5 F5 F5 C5',1);
  II(81,'F4 A4 C5 E5 F5 A5 F5 A5 | D5 E5 E5 C5 D5 E5 E5 C5 | F5 F5 F5 F5 E5 F5 E5 F5',1);
  II(84,'D5:t E5:t D5:t C5 A4 A4 A4 B4 C5 | D5 G4 A4 B4 D4 A4 A4 E4',1);
  II(86,'F4 - C5 -');
  Va(81,'C4 F4+A4 F4+A4 F4+A4 | E4+G#4 E4+G#4 E4+G#4 E4+G#4 | F4+A4 A3+F4 F4+A4 A3+F4 | A3+F4 A3+F4 A3+F4 C4 | B3+D4 B3+D4 B3+D4 B3+E4 | A3+F4 A3+F4 - Ab3+Gb4');
  Vc(81,'A3 - C4 C3 | C3 C3 F2 C3 | F2 C3 F2 C3 | F2 C3 F2 C3 | F2 C3 F2 C3 | F2 - Ab2 -');
  Db(81,'F3 - - F3');Db(86,'F3 - Ab2 -');

  // p. 91. Release trills on separate wind desks. At the third bar,
  // the violas pick up the figure just as the upper strings let go.
  Fl(87,'Db6. * | -:4 Db5:t Eb5:t Db5:t Eb5:t C5:t Db5:t | B4 *');
  Ob(87,'Db5> - En5:t F5:t E5:t F5:t D#5:t E5:t | F5:1 *');
  Cl(87,'G4+Bb4> - D5:t Eb5:t D5:t Eb5:t C#5:t D5:t | G4+Bn4:1 *');
  Cl(87,'-:4 F4:4');
  Fg(87,'Db3+Db4:4 C4 B3 | F3+A3 A3+C4 Ab3 Db3 | Gb3 - E3:1 An3:1 An3:1 E3:1 | F3.:1 *');
  Fg(87,'-:4 C3:4 | -:4 Db4:4 | ~Db4 *');
  H(87,'Eb4+C5 - F4+B4:4 | En4+C5 *');
  H2(87,'Ab3 - F3:4 | ~F3 *');
  Ti(87,'-:4 C3 - | F2 *');Tri(89,'-:6 A5 | - A5 - A5 | - A5 - A5');
  I(87,'Db5:t Eb5:t Db5:t C5 Db5 En4 A4 A4 E4 | F4 Gb4 Gb4 F4 F4 Gb4 Gb4 Ab4 | Gb4 B3 C4 Db4 -:2 C4:2',1);
  I(90,'- C4 - Db4 | - C4 - Db4');
  II(87,'Db5:t Eb5:t Db5:t C5 Db5 C5 C5 C5 C5 | F4 -:3 Ab3 B3 B3 Cb4',1);
  II(89,'B3 - - B3 | - A3 - B3 | - A3 - B3');
  Va(87,'- Ab3+F4 - B3+C4 | - An3+C4 - Db3+Db4 | - B3. E3:1 A3:1 A3:1 E3:1');
  for(let m=90;m<=91;m++)Va(m,'F3:t G3:t F3:t E3. F3. E3. A3. A3. E3.',1);
  for(const bass of [Vc,Db])bass(87,'Db3. - C3 - | F3 - Db3 - | Gb3 - C3 -');
  Vc(90,'F2 - F2 - | F2 - F2 -');Db(90,'F3 - F2 - | F2 - F2 -');

  // p. 92. D. Solo horn, with three different grids in the strings.
  H(94,'-:4 G#4:4 | ~G#4:4 G#4:4 | ~G#4:3 A#4:1 G#4:4 | ~G#4 A#4:4 B4 | E5:8 | ~E5:8');
  Fg(98,'- E3. C#4. A3. | E4. *');Ob(99,'- C#4. A4. E4.');
  Tri(94,'- A5 *');I(94,'- C#4 *');II(94,'- A3 *');
  for(let m=92;m<=95;m++)Va(m,'E3. A3. A3. E3. E3. A3. A3. E3.',1);
  for(let m=96;m<=98;m++){
    const low=m===98?'Gn3':'G#3';
    Va(m,[low,'C#4','C#4',low,low,'C#4','C#4',low].join(' '),1);
    Vc(m,'E2 C#3 E2 C#3 E2 C#3',4/3);
  }
  Va(99,'G3 E4 E4 G3 G3 E4 E4 G3',1);
  Vc(94,'E2 E3 *');Vc(99,'C#2 A2 C#2 A2 C#2 A2',4/3);
  Db(94,'E2 * || E2 E3 * | E3 - E3 - | E3 * | C#3 - C#3 -');

  // p. 93. Clarinet I sings against the end of the horn line;
  // oboe I and first violins then present it at a different interval.
  Cl(100,'Eb5:3 Fn5:1 Eb5:4 | ~Eb5 Fn5:4 Gb5 | Cb6:6 Ab5 | Fn5:4 ~Fn5:u Gb5:u Ab5:u | Gb5:4 * | -:4 Bb4:4');
  H(100,'~E5:4 D#5:4 | ~D#5 C#5:4 B4 | A#4:8 | ~A#4 D#4:4 A#4 | G#4:4 *');
  Ob(100,'C#5. *');Fg(105,'-:4 G#3:4');
  for(const high of [Ob,I]){
    high(103,'-:6 G#5 | A5:3 Bn5:1 G#5:4 | ~G#5 A5 Bn5 G#5');
    high(106,'C#6:8 | ~C#6 B#5:4 C#6 | A5:4 G#5:4 | ~G#5 E5 F#5 G#5 | A5:8 | ~A5:8');
  }
  II(100,'-:4 B#3 C#4 E4 G#4 | D#4 E4 G#4 C#5 B#4 C#5 E5 G#5 | A4 A5 F#5 D#5 B#4 A4 F#4 D#4 | F#5 D#5 B#4 A4 F#4 D#4 B#3 D#4 | E4 C#4 C#4 E4 G#4:4',1,'light');
  II(105,'~G#4 A4 Bn4 G#4');
  Va(100,'G3 G#3 C#4 E4 E3:u C#4:u E3:u | C#4:u E3:u C#4:u E3:u C#4:u E3:u',1);
  for(let m=102;m<=103;m++)Va(m,'B#3 F#3 B#3 F#3 B#3 F#3',4/3);
  for(let m=100;m<=103;m++)Vc(m,'C#2 G#2 C#2 G#2 C#2 G#2',4/3);
  Va(104,'C#4. E3. E3. C#4. E4. G#3. G#3. E4. | B#3 D#3 D#3 B#3 D#4 F#3 F#3 D#4',1);
  Vc(104,'C#2. G#2:4 G#2. | C#2. G#2:4 G#2.');
  Db(100,'C#3 * | C#3 * | C#3 - C#3 - | -:4 C#3 - | C#3:8 | ~C#3:4 C#3:4');

  // p. 94. The cor anglais has its own staff here. The opening of the
  // last bar sets up its solo, beneath a very high flute diminuendo.
  Fl(107,'-:6 G#5 | C#6:3 D#6:1 C#6:4 | ~C#6:4 D#6 E6 | A6:8 | ~A6:4 ~A6:1 E6:1 F6:1 G6:1');
  Cl(106,'Cb5:3 Db5:1 Bb4:4 | ~Bb4 Gb4. Bb4. Eb5. | F#5:8 | D#4. F4. D#4. F4. | F4+A4. F4+A4. *');
  Fg(106,'A3:3 Bn3:1 G#3:4 | ~G#3 E3. G#3. C#4. | E4:8 | C#2+C#3. G#2+G#3. C#2+C#3. G#2+G#3. | A2+A3. A2+A3. *');
  Eh(111,'-:4 E4:4');
  H(108,'-:4 G#4+B4:4 | ~G#4+~B4:4 A#4+C#5 B4+D#5 | B4+E5:8 | ~B4+~E5 G#4+Dn5:4 G#4+B4.');
  H2(108,'-:4 G#3+D#4:4 | ~G#3+~D#4:4 G#3+D#4:4 | G3+E4:8 | ~G3+~E4 E3+B3:4 E3+E4.');
  II(106,'C#5:8 | ~C#5 B#4:4 C#5 | A4:4 G#4:4 | ~G#4 C#5 D#5 E5');
  II(110,'E5. Gn4. Gn4. E5. A5. Gn5. F5. E5. | A4.:2 *',1);
  Va(106,'C#4 E3 E3 C#4 E4 G#3 G#3 E4 | E4 G#3 G#3 E4 E4 G#3 G#3 E4 | E4 C#4 C#4 E4 E4 C#4 C#4 E4 | E4 G#3 G#3 E4 C#4 G#3 G#3 C#4',1);
  Va(110,'C#4. C#4. C#4. E4. A4> Gn4. F4. E4. | A4. G4. F4. E4. A3.:2 *',1);
  Vc(106,'C#2 G#2:4 G#2. | C#3. E3. G#3. C#4. | E4_:4 C#3:4 | ~C#3 G#3. C#3. G#3. | A2. A3. * | -:4 A3.:1 Gn3.:1 F3.:1 E3.:1');
  Db(106,'~C#3:4 C#3:4 | ~C#3:4 C#3:4 | ~C#3 C#3:4 C#3 | ~C#3 C#3:4 C#3 | A2:8 | ~A2:4 *');

  // p. 95. The two treble lines dovetail in a short canon.
  Fl(112,'F6> *');Ob(112,'A5> *');I(112,'A5 *');
  Eh(112,'A4:3 B4:1 A4:4 | ~A4 B4:4 C5 | F5:8 | ~F5 E5:4 D5 | C5:4 *');
  Ob(114,'C#5:3 D5:1 C#5:4 | ~C#5 D5:4 E5 | F5 *');
  H(112,'An4+Cn5> *');H2(112,'A3+E4> *');
  for(const high of [Fl,I])high(116,'D5:3 E5:1 D5:4 | ~D5 F5 G#5:u A5:u D6:u');
  Cl(116,'-:4 B4. G4. | B4+E5. G4+B4. B4+G5. G4+E5.');
  Fg(114,'- D3. G3. B3. | - A2. E3. A3. | D2+D3:4 * | D3 A3:4 A3');
  Fg(117,'D2:4 C2:4');
  H(116,'-:4 A4+C5:4 | ~A4+~C5 A4+C5 C5+E5 C5+E5');
  H2(116,'-:4 A3+E4:4 | ~A3+~E4 A3+E4 G3+A4 G3+A4');
  II(112,'- A3. A3. D4. D4. A3. A3. D4. | D4 A3 A3 D4 D4 A3 A3 D4 | E4 G3 G3 E4 G4 E4 E4 G4 | B4 C#4 C#4 B4 A4 A3 A3 A4 | F4 D4 D4 F4 A4 F4 F4 A4 | D5 A4 A4 D5 F5 D5 D5 F5',1);
  Va(112,'- F3:4 F3 | ~F3 F3:4 F3 | G3 B3 C#4 C#4 | G3+E4 G3 E4 C#4');
  Va(116,'D4 A3 A3 D4 F4 D4 D4 F4 | F4 D4 D4 F4 A4 F4 F4 A4',1);
  Vc(112,'D3> A2:4 A2. | D2. A2:4 A2 | D2. D3. G3. B3 | D2 A2 E3 A3 | - D3 A3:4 | D3 A3 C3 A3');
  Db(112,'D3 * | D3 - D3 - | D3 * | D3 - D3 - | D3 * | D3:4 C3:4');

  // p. 96. E. The rebound after the forte is marked piano. Upper winds
  // and first violins use true triplet sixteenths, the English horn and
  // clarinets use the dotted triplet figure instead.
  Fl(118,'F6:8 | Bn5 C6 D6 E6 | A5+E6. A5+E6. G#5+E6. G#5+E6.');
  Fl(121,'A5+E6. A5+E6. A5+F#6>:t Bb5+G6:t A5+F#6:t Gn5+E6:1 A5+F#6:1 | G5+G6 G5+D6. F#5+D6. F#5+D6. | G5+D6. G5+D6. G5+E6>:t Ab5+Fn6:t G5+E6:t Fn5+D6:1 G5+E6:1');
  Ob(118,'- A4 F5 D5 | Bn4 C5 D5 E5 | E5+A5. E5+A5. E5+G#5. E5+G#5.');
  Ob(121,'E5+A5. E5+A5. F#5+A5>:t G5+Bb5:t F#5+A5:t En5+G5:1 F#5+A5:1 | G5+B5 D5+G5. D5+F#5. D5+F#5. | D5+G5. D5+G5. En5+G5>:t F5+Ab5:t En5+G5:t D5+Fn5:1 E5+G5:1');
  Cl(118,'G5+B5:4 E5+G5 C#5+E5. | A#4+C#5. * | D5 B4:t D5:u C#5_:4 | D5 B4:t D5:u E4_:4 | Cn5 A4:t C5:u B4_:4 | C5 A4:t C5:u D4_:4');
  Fg(118,'- F3 A3 D4. | - E3 Bn3 E3');Fg(118,'Bn1:8 | E2:8');
  Fg(120,'A2+C4. C4+E4. Bn3+E4. Bn3+E4. | C4+E4. C4+E4. D3+D4. D3+D4. | Bb3+D4. Bb3+D4. A3+D4. A3+D4. | B3+D4. B3+D4. C3+C4. C3+C4.');
  Eh(120,'G5 E5:t G5:u F#5_:4 | G5 E5:t G5:u A4_:4 | Fn5 D5:t F5:u E5_:4 | F5 D5:t F5:u G4_:4');
  H(118,'C5+E5:8 | B4+D#5 B4+D#5:4 B4+D#5 | B4+E5 - B4+D#5 - | B4+E5 - A4+C#5 - | A4+Dn5 - A4+C#5 - | A4+D5 - G4+B4 -');
  H2(118,'F#3+A4:8 | B3+~A4 B3+A4:4 B3+F#4 | E4+G4 - B3+F#4 - | E4+G4 - A3+E4 - | D4+Fn4 - A3+E4 - | D4+F4 - G3+D4 -');
  Ti(123,'-:4 C3 C3');
  I(118,'F6:6 D6 | Bn5 C6 D6 E6');
  I(120,'E6 E6 E6 E6 E6 E6 E6 E6 | E6 E6 E6 E6 F#6>:t G6:t F#6:t E6 F#6 | G6 D6 D6 D6 D6 D6 D6 D6 | D6 D6 D6 D6 E6>:t Fn6:t E6:t D6 E6',1);
  II(118,'D6 A5 F5 D5 A4 F5 D5 A4 | G#4 Bn4 E4 G#4 Bn4 E5 F#5 G#5',1);
  II(120,'A5 - E5. G#5:t E5:u | A5_:4 D5. A5:t D6:u | Gn5_:4 D5. F#5:t D5:u | G5_:4 C5. G5:t C6:u');
  Va(118,'A4 F5 D5 A4 F4 A4 F4 F4 | E4 D4 C4 Bn3 E4 D4 C4 Bn3 | C4 E4 E4 C4 Bn3 E4 E4 Bn3 | C4 E4 E4 C4 A3 D4 D4 A3 | Bb3 D4 D4 B3 A3 D4 D4 A3 | B3 D4 D4 B3 G3 C4 C4 G3',1);
  Vc(118,'Bn2:8 | E3:8 | A2 E3 A2 E3 | A2 E3 D2 D3 | G2 D3 G2 D3 | G2 D3 C2 C3');
  Db(118,'Bn2:8 | E3:8 | A2 - A3 - | A3 - D3 - | G3 - G3 - | G3 - C3 -');

  // p. 97. The switch back to arco precedes the low chromatic rise.
  Pic(124,'-:4 C5 E5:t C5:u | D5 F5:t D5:u E5 G5:t E5:u | F5:1 G5:1 Ab5 Ab5>:4 | ~Ab5 An5> B5> Bn5> | C6 - G5:1 Ab5:1 Ab5:1 B5:1 | Ab5 - Bn4:1 E5 Bn4:1',2);
  Fl(124,'Ab5+F6:4 G5+E6:4 | F5+D6:4 G5+E6:4 | Ab5+F6:4 F6+Ab6>:4 | ~F6+~Ab6 F6+An6> F6+B6> F6+G6> | E6+G6 * | -:4 Bn4+Bn5:1 E5+E6:1 E5+E6:1 Bn4+Bn5:1');
  Ob(124,'F5+Ab5:4 E5+G5:4 | F5 D5:t F5:u G5 E5:t G5:u | Ab5:1 G5:1 Ab5 F5+Ab5>:4 | ~F5+~Ab5 F5+An5> F5+B5> F5+Bn5>');
  Ob(125,'D5 - E5 - | F5 F5 *');
  Ob(128,'C6:8 | ~C6 *');Ob(128,'E5 - G5:1 Ab5:1 Ab5:1 B5:1 | Ab5 Ab5 G5:4');
  Cl(124,'Bb4+D5_:4 A4+D5_:4 | G4+D5_:4 A4+D5_:4 | Bb4+D5_:4 G5+Bb5>:4 | ~G5+~Bb5 G5+Bn5> G5+C6> G5+C#6> | F5+D6 - F4+D5:4 | G4+Bb4:4 G4+A4:4');
  Fg(124,'C3+C4:4 C3+C4:4 | C3+C4:4 C3+C4:4 | F2+F3:4 Db2+Db3>:4 | ~Db2+~Db3 Db2+F3> Db2+F3> Db2+G3> | C2+G3 - C3+G3:4 | ~C3+Ab3:4 C3+G3:4');
  Eh(124,'Eb5:4 D5:4 | C5:4 D5:4 | Eb5:4 Eb4>:4 | ~Eb4 C4> C4> D4> | D4 *');
  H(124,'G4+Cn5 - G4+B4 G4+B4 | G4+A4 G4+A4 G4+B4 G4+B4 | G4+C5:4 C5+Eb5>:4 | ~C5+~Eb5 C5> C5> C5+D5> | B4+D5 G4+B4 - G4+B4 | - G4+C5 - A4+C5');
  H2(124,'C4+Eb4 - G3+D4 G3+D4 | G3+C4 G3+C4 G3+D4 G3+D4 | C4+Eb4:4 Ab3+Ab4>:4 | ~Ab3+~Ab4 Ab3+Ab4> Ab3+Ab4> Ab3+D4> | G3+D4 G3+D4 - G3+D4 | - G3+Eb4 - G3+Eb4');
  Ti(124,'F2 C3 - C3 | - C3 - C3 | F2 * | - F2> F2> F2>');
  I(124,'F6:4 C6. E6:t C6:u | D6. F6:t D6:u E6. G6:t E6:u');
  I(126,'F6 G6 Ab6 Ab6 Ab6 Ab6 Ab6 Ab6 | Ab6:2 An6:2 B6:2 Bn6:2 | C7:2 -:2 G6 Ab6 Ab6 B6 | Ab6:2 -:2 Bn5 E6 E6 Bn5',1);
  II(124,'Ab5 F5:t Ab5:u G5. E5:t G5:u | F5. D5:t F5:u G5. E5:t G5:u');
  II(126,'Ab5 G5 F5 F5 Ab5 Ab5 Db6 Db6 | F6 F6 F6 F6 F6 F6 F6 F6 | C6:2 -:2 G5 Ab5 Ab5 B5 | Ab5:2 -:2 Bn4 E5 E5 Bn4',1);
  Va(124,'F3 C4 C4 C4 C4 C4 C4 C4 | C4 C4 C4 C4 C4 C4 C4 C4 | C4:2 -:2 Db4+F4 Db4+F4 Db4+F4 Db4+F4 | Db4+F4 Db4+F4 Db4+F4 Db4+F4 F3+F4 F3+F4 G3+F4 G3+F4',1);
  Vc(124,'F2 C3 - C3 | - C3 F2 C3');Db(124,'F3 - F3 - | F3 - F3 -');
  Vc(126,'F2 - Db3>:4');Db(126,'F3 - Db3>:4');
  for(const bass of [Vc,Db])bass(127,'~Db3 Db3> Db3> Db3>');

  // p. 98. Con fuoco gives way to very quiet, alternating gestures.
  Pic(130,'C5:t D5:t C5:t Bn4:1 C5:1 C5. -');
  Fl(130,'C5+C6:t D5+D6:t C5+C6:t Bn4+Bn5:1 C5+C6:1 G4+G5:1 Ab4+Ab5:1 Ab4+Ab5:1 B4+B5:1');
  Fl(131,'Ab4+Ab5:1 -:3 Bn4+Bn5:1 E5+E6:1 E5+E6:1 Bn4+Bn5:1 | C5+C6:8 | ~C5+~C6:8 | ~C5+~C6:4 *');
  Ob(130,'~G5 E5 *');Ob(130,'C5:t D5:t C5:t Bn4:1 C5:1 C5:4 | ~C5 F4 Ab4 G4 | E4 *');
  Cl(130,'F4+A4:4 F4+A4:1 Bb4:1 Bb4:1 C5:1 | G4+Bb4 *');
  Fg(130,'~C3+~G3:4 G3+E4:4 | Ab3+F4 - G3+F4:4 | ~G3+E4:4 *');
  H(130,'- G4+B4:4 G4+B4 | - G4+C5 A4+~C5 A4+C5 | G4:3 A4:1 G4:4 | ~G4:3 A4:1 B4:4 | ~B4:4 E5:4 | ~E5:4 D5:4');
  H(132,'B4. *');H2(130,'- G3+D4:4 G3+D4 | - G3+Eb4 G3+D4 G3+D4 | ~G3+~D4 *');
  for(const bass of [Ti,Vc,Db])bass(128,'C3 - C3 - | '+(bass===Ti?'-:4':'C3 -')+' C3 - | C3 - C3 - | '+(bass===Ti?'-:4':'C3 -')+' C3 - | C3 C3 * | C3 C3 * | C3 C3 *');
  I(130,'C6 -:3 G5 Ab5 Ab5 B5 | Ab5:t B5:t Ab5:t G5 Ab5 Bn4 E5 E5 Bn4 | Bn4 E5 C5 E5 * | D#4 G4 E4 G4 * | Bn3 E4 C4 E4 * | -:4 Bn3 E4 C4 E4',1);
  II(130,'C5 -:3 G4 Ab4 Ab4 B4 | Ab4:t B4:t Ab4:t G4 Ab4 Ab4 F4 F4 G4 | E4:2 -:2 F#4 C5 G4 C5 | -:4 Bn3 E4 C4 E4 | -:4 Bn3 E4 C4 E4',1);
  Va(128,'G3+E4 G3+E4 - G3+E4 | Ab3+F4 Ab3+F4 - G3+F4 | G3+E4 G3+E4 - G3+E4 | Ab3+F4 Ab3+F4 - G3+F4 | G3+E4 G3+E4 * | G3+C4 G3+C4 * | E3+G3 E3+G3 * | Bn3:1 E4:1 C4:1 E4:1 *');

  // p. 99. This passage thins out to a single viola line in ppp.
  H(136,'~D5 *');Ti(136,'- C3 *');
  Eh(136,'-:4 C5:4 | ~C5:4 B4:4 | ~B4 *');
  Cl(136,'-:4 G#3:1 A3:1 G#3:1 A3:1 | C#4:1 D4:1 C#4:1 D4:1 * | -:4 F3+Cn4. F3+Cn4. | -:4 F3+C4. F3+C4.');
  Cl(140,'-:4 B3 B3 | -:4 Bb3 Bb3');for(let m=140;m<=141;m++)Cl(m,'-:4 F3 G3 F3 G3',1);
  Fg(138,'-:4 Db4:4 | ~Db4:4 C4:4 | ~C4:8 | ~C4:4 *');
  II(136,'Bn3 C4 Bn3 C4 * | Bn3 C4 Bn3 C4 * | A3 Bb3 A3 Bb3 * | A3 B3 A3 B3 * | G#3 A3 G#3 A3 * | Gn3 Ab3 Gn3 Ab3 *',1);
  for(let m=136;m<=139;m++)Va(m,'-:4 F#3 G3 F#3 G3',1);
  Va(140,'-:4 E3 Fn3 E3 F3 | -:4 E3 F3 E3 F3 | E3 F3 E3 F3 E3 F3 E3 F3 | E3 F3 E3 F3 E3 F3 F#3 G3',1);
  for(const m of [136,138,140]){Vc(m,'C2 C3 *');Db(m,'C3 C4 *');}
  Vc(141,'C2 C3 *');

  // p. 100. F. Successive semitone shifts through the pizzicato chords
  // accompany a six-bar cello trill. The upper note changes at the natural.
  Va(144,'Ab3. * | Ab3+Db4 * | - F4 Ab4 - | - C4 Gb4 - | - B3 Fb4 - | - B3 En4 - | - Eb4 Cb4 Eb4 | Gb4 *');
  for(let m=144;m<=149;m++)trill(Vc,m,'Ab3','B3');
  Ob(145,'- F4. Ab4. Db5. | F5. - - C5. | Eb5. - - B4. | Db5. - - Ab4. | C5. - - Gn4. | Bn4:8 | ~Bn4:8');
  Cl(145,'- Bb3+Eb4. Eb4+G4. G4+Bb4. | Bb4+Eb5. - - Fn4+Ab4. | Ab4+C5. - - D4+Ab4. | Eb4+Gb4. - - Gb4+Bb4. | Gb4+An4. - - Gb4+A4. | Fn4+Ab4:8 | ~Fn4+~Ab4:8');
  Fg(148,'B3. - - B3. | B3. - - B3.');
  for(const low of [Vc,Fg])for(let m=150;m<=151;m++)trill(low,m,'A3','Bn3');
  for(let m=146;m<=149;m++)Tri(m,'-:4 A5 -');
  Fl(150,'-:4 Eb5:4 | ~Eb5:4 Eb5:4');
  I(145,'Ab4+F5 * | - Db5 F5 - | - B4 Eb5 - | - Ab4 Db5 - | - Gn4 C5 - | - Cb5 Gb4 Cb5 | Eb5 Eb4+Cb5 Gb4+Gb5 Gb4+Eb5');
  II(145,'F4+Db5 * | - Ab4 Db5 - | - Gb4 B4 - | - Fb4 Ab4 - | - En4 Gn4 - | - Gb4 Eb4 Gb4 | Cb5 Gb4 Cb5 Cb5');
  Db(150,'-:6 A3 | - A3 - A3');

  // p. 101. Pass the trill from the cellos to the violas and clarinets.
  // At the poco a poco più animato the hand-off is to violin II.
  Fl(152,'~Eb5:2 F5 Eb5 F5 Eb5 F5 G5 | C6:6 B5 Ab5 | G5:t Ab5:t G5:t B4 G5 F5:t G5:t F5:t Bn4 F5',1);
  Ob(152,'Bb4 G4. Bb4. -');Ob(155,'G5:t Ab5:t G5:t G5 G5 F5:t G5:t F5:t F5 F5',1);
  Cl(152,'~Fn4+An4. Fn4. A4. - | - Bb4. D5. G5. | C5:4 C#5:4');
  Cl(152,'-:4 C4 D4 C4 D4 C4 D4',2/3,'trill');
  for(let m=153;m<=155;m++)trill(Cl,m,m===155?'C#4':'C4','D4');
  Fg(152,'Bb3 * ||| - Bn3. F4. Bn3. | C4. C3. *');
  H(152,'-:6 Bb4+D5 | A4+Eb5:6 A4+Eb5 | Bb4+D5:4 A4+Eb5:4 | A4+Eb5:6 A4+Eb5 | C5+En5:4 D5+F5:4 | E5:4 D5:4');
  H(157,'- G4:4 G4');
  Tri(152,'-:4 A5 - | A5 * | - A5 - A5 | - A5 A5 A5 | A5 - - A5 | A5 - - A5');
  Ti(156,'C3 * | C3 - C3 -');
  I(152,'Gn4+Gn5 * | - Ab4+C5 C5+F5 - | - B4+G5 - Bn4+F5 | - G5 - F5');
  II(152,'Bb4+Eb5 * | - D4 Ab4 - | - Eb4+G4 - D4+Ab4 | - D4+Ab4 - D4+Ab4');
  for(let m=152;m<=155;m++)trill(Va,m,m===155?'Bn3':'B3','C4');
  Vc(152,'B3 * | -:4 B3 - | - B3 - B3 | - Bn3 - Bn3');
  Db(152,'B3 * || -:6 B3 | - Bn3 - Bn3');
  for(const bass of [Db,Vc])bass(156,'C4 - C3 - | C3 - C3 -');
  Fl(156,'- C6+A6 Db6+E6 Db6+G6 | C6 C6+F6 B5 G5+E6');
  Ob(156,'- C5+An5 C5+B5 B5 | A5 C5+A5 C5+G5 B5');
  Cl(156,'D4 G5 A5 F5 | G5 D5+G5 D5+A5 D5+A5');
  I(156,'An5:t B5:t An5:t F5. A5. G5:t A5:t G5:t Db5. G5. | F5:t G5:t F5:t C5. F5. E5:t F5:t E5:t B4. E5.',1);
  for(let m=156;m<=157;m++){trill(II,m,'C4','D4');trill(Va,m,'C4','D4');}

  // p. 102. The chromatic run passes through the section, moving from
  // low strings to the upper lines. The four brass parts stay distinct.
  Fl(158,'F5+D6 E5+C6 E5+C6 F5+B5 | B5 A5 G5 F5 | E5 * | G5 - A5:1 B5:1 Bn5:1 C6:1 | Db6 Db6 B5 B5 | E6 E6 Db6 Db6');
  Ob(158,'C5+A5 C5+C6 C5+C6 C5+B5 | F5 C5+A5 D5+G5 F5 | G4+E5 * | G4+Db5 - A4:1 B4:1 Bn4:1 C5:1 | Db5 E5+Db5 E5+Db5 E5+Db5 | B4+G5 B4+G5 B4+B5 -');
  Cl(158,'G5 D5+F5 D5+F5 E5 | E5 B4+B5 A4+A5 G4+G5 | F4+F5 - F4:1 G4:1 G#4:1 A4:1 | A4+C5 * | F4+C5 F4+C5 A4+Eb5 A4+Eb5 | F5+A5 F5+A5 Eb5+A5 Eb5+A5');
  Fg(158,'- C2+C3 C2+C3 C2+C3 | C2+C3 C2+C3 C2+C3 C2+C3 | Db2+Db3 Db2+Db3 * | E2+E3 E2+E3 * | G2+G3 G2+G3 B2+B3 B2+B3 | Db3+Db4 Db3+Db4 E3+E4 E3+E4');
  H(158,'~G4+C5 G4+B4 G4+B4 A4+C5 | A4+C5 G4+B4 F4+A4 E4+G4 | F4+B4 - F4+B4 F4+B4 | -:4 Ab4+D5 Ab4+D5 | -:4 Ab4+B4 Ab4+B4 | B4+D5 B4+D5 Ab4+D5 Ab4+D5');
  H2(158,'- G3 G3 G3 | G3 G3 G3 G3 | Ab3+D4 - Ab3+D4 Ab3+D4 | -:4 B3+F4 B3+F4 | -:4 F3+D4 F3+D4 | Ab3+F4 Ab3+F4 B3+F4 B3+F4');
  for(let m=158;m<=159;m++)Tri(m,'A5 A5 A5 A5 A5 A5 A5 A5',1,'trill');
  Tri(160,'A5 * | A5 *');Ti(158,'- C3 C3 C3 | C3 C3 C3 C3 | G2 *');
  I(158,'D5 E5 C5 D5 C5 D5 B4 C5 | B4 C5 A4 B4 G4 A4 F4 G4 | E4:2 -:2 E4 F4 F#4 G4 | -:4 A4 B4 Bn4 C5',1);
  for(const play of [II,Va])trill(play,158,'C4','D4');
  II(159,'F4 G4 E4 F4 D4 E4 C4 D4 | B3:2 * | G4 Ab4 An4 B4 *',1);
  Va(159,'D4 E4 C4 D4 B3 C4 A3 B3 | G3 Ab3 An3 B3 *',1);
  for(const play of [I,II])play(162,'Db5 Dn5 Eb5 En5 F5 F#5 G5 Ab5 | An5 B5 Bn5 C6 Db6 Db6 Dn6 Eb6 | En6:2 *',1);
  Va(161,'Db4+G4 Db4+G4 * | E4+B4 E4+B4 Db4+E4 Db4+E4 | E4+G4 E4+G4 G3+G4 G3+G4 | E4 *');
  for(const bass of [Db,Vc])bass(158,'C3 C3 C3 C3 | C3 C3 C3 C3 | Db3 Db3 * | E3 E3 * | G3 G3 B3 B3 | Db4 Db4 E4 E4 | G4 *');

  // p. 103. The sforzando is followed by a full, held bar of silence.
  // The mute and the 8va over the first desk start after the caesura.
  Pic(164,'-:4 Db5 Dn5 Eb5 En5 | F5 F#5 G5 Ab5 An5 B5 Bn5 C6 | Db6!:2 *',1);
  Fl(164,'F#5 G5 Ab5 An5 B5 Bn5 C6 Db6 | Dn6 Eb6 En6 F6 F#6 G6 Ab6 An6 | B6!:2 *',1);
  Ob(164,'F#4 G4 Ab4 An4 B4 Bn4 C5 Db5 | Dn5 Eb5 En5 F5 F#5 G5 Ab5 An5 | B5!:2 *',1);
  Cl(164,'B4 C5 C#5 D5 Eb5 En5 Fn5 F#5 | G5 Ab5 An5 Bb5 Bn5 C6 Db6 Dn6 | Eb6!:2 *',1);
  Fg(164,'G3 * || G2+G3! *');
  H(164,'B4+F5:8 | ~B4+~F5 B4+F5 B4+F5 B4+F5 | B4+F5! *');
  H2(164,'D4+Ab4:8 | ~D4+~Ab4 D4+Ab4 D4+Ab4 D4+Ab4 | D4+Ab4! *');
  Tri(166,'A5 *');Ti(166,'G2! *');
  for(const play of [I,II])play(166,'E4+Db5+B5! *');
  Va(166,'G3+Db4+B4! *');for(const play of [Vc,Db])play(166,'G2! *');
  H(168,'Ab4:4 ~Ab4:1.5 Bb4:.5 Ab4:6 ~Ab4:4 Bb4 Ab4:4 Bb4 | Bn4:12 ~Bn4 *');
  Cl(169,'-:4 Ab3 An3:4 Eb4 Gb4:4 Ab4 An4:4 D5');
  I(168,'-:12 Db6+B6:8 * | -:12 C#6+A6:8 *');
  II(168,'-:12 E5+G5:8 * | -:12 E5+G5:8 *');
  Va(168,'-:6 G3+Db4:4 G3+Db4 * | -:6 G3+C#4:4 G3+C#4 *');
  Vc(168,'-:6 B2+E3:4 B2+E3 * | -:6 A2+E3:4 A2+E3 *');

  // p. 104. The same expressive figure reaches clarinet, flute and
  // English horn. The first violin's octave line ends before the last
  // dotted quarter on the page. A two-stroke tremolo is kept measured.
  Cl(170,'Eb5:4 ~Eb5:1.5 Fn5:.5 Eb5:6 ~Eb5:4 D5 Eb5:4 Fn5 | Gb5:12 ~Gb5:4 *');
  Fl(171,'-:4 F#5 G5:4 C6 C#6:4 D#6 E6:4 G6 | Ab6:12 ~Ab6 *');
  Eh(171,'-:6 Ab4:12 Ab4:6 | ~Ab4:3 Bb4:1 Ab4 Ab4:3 Bb4:1 C5 F5:6 Eb5:4 Db5 | C5:3 Ab4:1 C5 Bb4:3 Eb4:1 Bb4 Ab4:6 ~Ab4 - Eb5');
  I(170,'-:12 Db6+Ab6:8 *');II(170,'-:12 Fb5+Ab5:8 *');
  const held=(chord)=>'-:6 '+chord+':10 '+chord+':6 '+chord;
  I(171,held('C#6+G6'));II(171,held('En5+G5'));
  Va(170,'-:6 Ab3+Db4:4 Ab3+Db4 *');Vc(170,'-:6 B2+Fb3:4 B2+Fb3 *');Db(170,'-:6 B2:4 *');
  for(const [play,chord] of [[Va,'G3+C#4'],[Vc,'A2+E3'],[Db,'A2']])play(171,chord+':4 - '+chord+':4 - -:6 '+chord+':4 -');
  // Each string group spans one dotted quarter. A pair or a triplet of
  // pitches within it divides that span into 4+2 or 2+2+2 sixteenths.
  function bow(play,m,...groups){
    const tokens=[];
    for(const group of groups){
      const notes=group.split(' ');
      for(const [i,key] of notes.entries())tokens.push(...Array(i?2:8-2*notes.length).fill(key));
    }
    play(m,tokens.join(' '),1,'bow');
  }
  bow(I,172,'Db6+Ab6','Db6+Ab6','Db6+G6','C6+Gb6');
  bow(II,172,'F5+Ab5','F5+Ab5','En5+G5','Eb5+Ab5');
  bow(I,173,'Db6+F6','B5+Eb6','Ab5+Db6','Db5+Ab5');
  bow(II,173,'F5+Ab5','C5+Gb5','Db5+F5','F4+Ab4');
  const plucks=(...chords)=>chords.map(c=>{const [a,b=a]=c.split(' ');return a+':4 '+b;}).join(' ');
  Va(172,plucks('Ab3+Db4','Ab3+Db4','G3+Db4','Ab3+C4'));
  Vc(172,plucks('Ab2+F3','Ab2+F3','Ab2+En3','Ab2+Eb3'));
  Va(173,plucks('Ab3+Db4','Ab3+C4','Ab3+Db4 Db4+F4','Ab3+Db4'));
  Vc(173,plucks('Ab2+F3','Ab2+Gb3','Ab2+F3','Ab2+F3'));
  Db(172,'Ab2 -:16 Ab2 * | Ab2 -:4 Ab2 -:10 Ab2 *');

  // p. 105. Senza cresc. Only the English horn swells at the start.
  const english='F5:3 G5:1 Eb5 F5:3 G5:1 Eb5 Ab5:6 G5:4 Ab5 | F5:3 Eb5:1 C5 C5 Db5 Eb5 F5:6 ~F5 - F5';
  Eh(174,english);Eh(176,'~'+english);
  Ob(177,'-:22 E4');
  Cl(176,'Ab4:12 G4:6 Fn4:4 Fn4 | Eb4:6 ~Eb4 Fn4 Eb4 ~Eb4 Fn4 Eb4 D4:4 D4');
  Cl(176,'C4:4 D4 C4:4 D4 Bb3:6 Bn3:4 Bn3 | C4:4 Bb3 Bb3:4 Bb3 C4:6 C4:4 C4');
  Fg(176,'Ab2:16 F2+F3 F2+Gb3:4 F2+F3');
  Fg(177,'F3:6 F3:6 ~F3 Gn3 F3 E3 F3 G3');Fg(177,'F2:6 F2:10 F2 F2:4 F2');
  Ti(176,'-:18 F2 F2 F2 F2 F2 F2',1,'trill');
  Ti(177,Array(24).fill('F2').join(' '),1,'trill');
  bow(I,174,'Eb5+Ab5','En5+Ab5','F5+Ab5','C5+F5 Db5+F5');
  bow(II,174,'Gb4+Ab4','Gb4+Ab4','F4+Ab4','F4+Ab4');
  bow(I,175,'Db5','Ab4 Gb4 Ab4','B4','F4 Eb4 F4');
  bow(II,175,'Db4+B4 Db4+Ab4','Db4+F4 Db4+Eb4 Db4+F4','B3+F4','B3+Db4 B3+C4 B3+Db4');
  bow(I,176,'Eb4+Gb4','Eb4+Gb4','Db4+F4','Eb4');
  bow(II,176,'B3 C4','B3 C4','Ab3','An3');
  bow(I,177,'Db4','Db4 Eb4 Db4','Db4 Eb4 Db4','C4');
  bow(II,177,'B3 Ab3','Ab3','B3','B3');
  Va(174,plucks('C4+Eb4','C4+Gb4','Db4+F4','C4+F4 Db4+F4'));
  Va(175,plucks('B3+Db4 Ab3+Db4','Ab3+Db4','B3+Db4 F3+B3','F3+B3 B3'));
  Va(176,plucks('B3 C4','B3 C4')+' Ab3 -:4 Gb3:1 Gb3:1 Gb3:1 Gb3:1 F3:1 F3:1');
  bow(Va,177,'F3','F3','F3 Gn3 F3','En3 F3 Gn3');
  Vc(174,plucks('Ab2+Eb3','Ab2+Ab3','Ab2+Ab3','Ab2+F3'));
  Vc(175,plucks('F2+F3','Db3','Db3','Db3'));
  Db(174,'Ab2:4 - Ab2:4 -:6 - Ab3:4 - | F3:4 - '+plucks('Db3','Db3','Db3'));
  Vc(176,plucks('Ab2','Ab2','Ab2 F2','F2'));Db(176,plucks('Db3','Db3','Db3 F2','F2'));
  for(const bass of [Vc,Db])bass(177,plucks('F2','F2','F2','F2'));

  // p. 106. G. Remove the mutes. Keep the two clarinet countermelodies
  // on the same track but separate their rhythm and their ties.
  Fl(181,'-:22 D6');
  Ob(178,'F4:3 G4:1 F4 F4:3 G4:1 A4 D5:6 C5:4 B4 | A4:3 F4:1 A4 G4:3 C4:1 G4 F4:6 ~F4 - C5 | D5:3 E5:1 C5 D5:3 E5:1 C5 F5:6 E5:4 F5 | D5:3 C5:1 A4 A4:3 B4:1 C5 D5:6 ~D5 - D5');
  Cl(178,'Bn3+D4:4 G3+B3 G3+B3:4 ~B3 E4:4 C4 A3+C4:4 G3+C4');
  Cl(178,'-:12 B3:3 A3:1 A3 *');
  Cl(179,'B3+D4:4 C#4 Cn4:4 C4+D4 D4:6 ~D4+B3 - B3+G4');
  Cl(179,'-:12 C4:3 B3:1 A3 *');
  Cl(180,plucks('A3+F4_ A3+F4.','A3+F4_ A3+F4.','G3+G4 D4','D4_ D4.'));
  Cl(181,'B3:6 ~B3:3 C4:1 D4 E4:4 D4 C4:3 D4:1 B3');
  Fg(178,plucks('F2+F3 F2+C3','F2+C#3_ F2+C#3.','F2+D3_ F2+D3.')+' F2+Cn3 F2+D3 F2+E3');
  Fg(179,plucks('F2+C3 F2+D3','F2+E3 F2+C3','F2+C3_ F2+C3.')+' F2+C3 - F2+C3');
  Fg(180,plucks(...Array(4).fill('F2+C3_ F2+C3.')));
  Fg(181,plucks('F2+C3_ F2+C#3.','F2+D3_ F2+D3.','F2+D3_ F2+D3.','F2+D3_ F2+D3.'));
  Eh(178,'En5:4 G4 C5:4 E4 E4:3 D4:1 C5 B4 C5 D5 | G4:4 F#4 Fn4:3 G4:1 F4 F4:3 E4:1 D4 E4 G4 E5 | F5:4 D5 G4:3 D5:1 F5 F5:3 E5:1 D5 E5 G5 E5 | C5:6 ~C5:3 D5:1 E5 F5:4 E5 D5:3 E5:1 C5');
  H(181,'-:22 C5');
  Ti(178,'F2 -:4 F2 -:10 F2 * | F2 -:4 F2 - F2 F2 - F2 F2 *');
  I(178,'C4 * | -:16 F4 F4:4 F4 | '+plucks('E4','E4','F4 G4','A4')+' | '+plucks('F4','F4 A4','B4 A4','G4 F4'));
  II(178,'An3 * | -:16 G3 A3:4 A3 | '+plucks('G3','G3 C4','C4','C4')+' | '+plucks('A3','A3 F4','D4 C4','B3 A3'));
  bow(Va,178,'C3','C#3','C#3','Cn3 D3 E3');
  bow(Va,179,'C3 D3','E3 C3','C3','C3');
  Va(180,plucks('C3','C3','F3 C3','C3')+' | '+plucks('C3 C#3','D3','D3','D3'));
  const pedal=plucks('F2','F2','F2','F2');
  for(const bass of [Vc,Db,Ti])for(let m=bass===Ti?180:178;m<=181;m++)bass(m,pedal);

  // p. 107. The principal flutes are an octave above the oboes. Strings
  // return to the bow successively as the horns resume the counterpoint.
  Fl(182,'~D6:3 E6:1 C6 D6:3 E6:1 C6 F6:6 E6:4 F6 | D6:3 C6:1 A5 A5 B5 C6 D6:6 ~D6:4 C6 | A5:6 ~A5 G5 F5 F5:4 *');
  Ob(182,'~D5:3 E5:1 C5 D5:3 E5:1 C5 F5:6 E5:4 F5 | D5:3 C5:1 A4 A4 B4 C5 D5:6 ~D5 - E4 | F4:3 G4:1 F4 F4:3 G4:1 A4 D5:6 C5:4 B4 | A4:3 F4:1 A4 G4:6 ~G4:3 G4:1 B4 A4:6');
  Cl(182,'A3:4 *');
  Cl(184,'-:10 B3+Fn4 '+plucks('C4+E4_ C4+E4.','E4_ E4.')+' | '+plucks('B3+D4 B3+E4','C4+E4','C4+F4','D4+F4'));
  Fg(182,'F2+G3:4 *');Fg(184,'-:10 F2+F3 '+plucks('B2+F3_ B2+F3.','G2+G3_ G2+G3.')+' | '+plucks('C3+A3_ C3+F3.','C3+G3_ C3+G3.','C3+G3_ C3+G3.','C3+A3_ C3+A3.'));
  Eh(182,'B4 - - F5:6 ~F5:3 E5:1 A5 G5 F5 E5 | F5:3 E5:1 D5 C5 A4 G4 G4 F4 F5 F5:3 E5:1 D5 | C5:4 B4 Bb4:3 C5:1 Bb4 A4 Bn4 C5 E5:4 D5 | C5 B4 A4 C5:3 A4:1 C5 B4:6 ~B4:3 B4:1 D5');
  H(182,'B4:4 D5 F5:6 ~F5:3 E5:1 C5 E5 D5 C5 | C5:4 D5 C5 A4 G4 C5:4 A4 *');
  H(182,'-:4 B4 B4:4 B4 C5:4 - G4:4 G4 | A4:3 G4:1 E4 E4 F4 - G4 F4 F4 A4:3 G4:1 F4 | E4:6 ~E4:4 *');
  H2(182,'-:4 G3+D4 '+plucks('G3+D4 G3+G4','G3+G4 G3+E4','G3+G4 G3+E4')+' | C4:4 B3 A3 C4 C4 C4:4 C4 B3:4 -');
  H2(183,'-:8 F3 E3 D3:4 D3 G3:4 G3 | A3:4 Ab3 G3:4 *');
  Ti(182,'F2:4 F2 F2:4 F2 F2:4 - F2:4 - | F2:4 -:8 G2:4 G2 C3:4 - || -:6 C3:4 -:8 C3:4 -');
  I(182,'E4 - C5 D5:3 E5:1 C5 F5:6 E5:4 F5 | D5:3 C5:1 A4 A4 B4 C5 D5:6 ~D5:4 E4 | F4:4 E4 Eb4:4 Eb4 D4 En4 F4 A4:4 G4 | F4 - D4 D4 - F4 E4 - E4 G4 - E4');
  II(182,'G3 - E4 B4:4 B4 B4:3 A4:1 D5 C5 B4 A4 | B4:3 A4:1 G4 F4 D4 C4 C4 B3 B4 B4:3 A4:1 G4 | F4 A3 A3 A3:4 A3 D4:4 D4 D4:4 D4 | C4 - A3 B3 - B3 B3 - C4 C4 - C4');
  Va(182,'B3 - G3+E4 G3+E4:4 G3+E4 C4:4 A3+F4 C4:4 C4 | D4:3 C4:1 A3 A3 B3 F3 F3:4 D4 D4:3 C4:1 B3 | A3 F3 F3 F3 G3 A3 F3:4 F3 G3:4 G3 | A3 - F3 G3 - G3 G3 - G3 A3 - A3');
  for(const bass of [Vc,Db])bass(182,'F2:4 F2 F2:4 F2 F2:4 F2 F3:4 F3 | F3:4 E3 D3 B2 A2 G2:4 G2 C3:4 C3 | D3:4 Db3 C3:4 F2 B2:4 B2 G2:4 G2 | C3:12 C3:6 ~C3:4 C3');

  // Two small notes on the approach to the last dotted figure.
  // Give them the end of the preceding eighth, preserving its release.
  for(const [part,main,upper] of [['Eh','F5','G5'],['II','B4','C5']]){
    grace(part,183,18,main,.45);
    grace(part,183,18,upper,.225);
  }

  // p. 108. The brass and bassoons cut off before the paired solo
  // clarinets, leaving just the pizzicato punctuation underneath them.
  Fl(186,'-:3 A5:1 C6 B5:6 ~B5:3 C6:1 D6 B5+D6:3 C6+E6:1 D6+F6 | F6+A6:18 F6+A6:6 | ~F6+~A6 *');
  Ob(186,'~A4 * | -:4 D5 D5:6 ~D5 D5_ D5_ D5_ D5_ D5_ | F5+A5. *');
  Cl(186,'D4+G4:3 B4:1 D5 C5:6 ~C5:3 D5:1 E5 C5+E5:3 D5+F5:1 E5+G5 | G5+B5:18 G5+B5:6 | ~G5+~B5 -:4 G5+B5:12 F5+A5:4 E5+G5');
  Cl(189,'~E5+~G5:9 D5+F5:1 C5+E5 E5+G5:9 B4+D5:1 A4+C5 | C5+E5:6 ~E5:4 *');
  Fg(186,plucks('C3+A3_ C3+A3.','C3+B3_ C3+B3.','C3+B3_ C3+G3.','C3+G3_ C3+G3.')+' | C2+C3:14 C2+C3_ C2+C3_ C2+C3_ C2+C3_ C2+C3_ | C2+C3. *');
  Eh(186,'C5 * | -:4 F5 F5:6 ~F5 F5_ F5_ E5_ F5_ C5_ | F5. *');
  H(186,'-:4 G4+C5 E5:3 C5:1 E5 D5:4 C5 C5:4 C5');H(186,'-:6 A4:4 A4 A4:4 A4 A4:4 A4');
  H(187,'~A4+~C5 F4+A4. A4+C5. F4+A4. A4+C5. C5+F5. C5+F5_:6 C5_ C5+F5_ C5+F5_ | C5+F5. *');
  H2(186,'-:4 G3+E4 '+plucks('G3+F4','G3+F4','G3+F4')+' | ~G3+~F4 G3+C4. G3+F4. G3+C4. G3+F4. G3+A4. G3+A4_:6 G3+A4_ G3+A4_ G3+A4_ | G3+A4. *');
  Ti(186,'-:4 C3 C3:4 C3 C3:4 - C3:4 C3');
  Ti(187,Array(12).fill('C3').join(' ')+' C3:2 C3:2 C3:2 C3:2 C3:2 C3:2',1,'trill');
  Ti(188,'C3. -:10 C3! *');
  I(186,'F4 -:1 A4:1 C5 B4:6 ~B4:3 C5:1 D5 D5:3 E5:1 F5 | A5:14 D5_ F5_ A5_ B5_ D6_ | F6. -:10 G3+D4+B4! * | -:6 G3+D4+B4 -:10 G3+F4 * | -:6 D4:4 *');
  II(186,'C4 - F4 A4:3 F4:1 A4 G4:3 A4:1 B4 B4:3 C5:1 D5 | F5:14 D4_ F4_ A4_ B4_ D5_ | F5. -:10 G3+D4+B4! * | -:6 G3+F4 -:10 G3+D4 * | -:6 B3:4 *');
  Va(186,'A3 - A3 D4:4 B3+D4 B3+D4:4 G3+F4 G3+F4:4 G3+D4 | ~G3+~D4 - B4+D5 B4+D5:8 B4+D5_ B4+D5_ D4_ D4+B4_ D4+B4_ | D4+B4. -:10 G3+F4! * | -:6 G3+F4 -:10 B3+D4 * | -:6 G3:4 *');
  for(const bass of [Vc,Db])bass(186,'C3:6 ~C3:4 C3 C3:4 C3 C3:4 C3 | C3:14 C3_ C3_ C3_ C3_ C3_ | C3. -:10 C3 * | -:6 C3 -:10 C3 * | -:6 C3:4 *');

  // p. 109. The paired reed solos dissolve into the rallentando. A
  // slow trill is measured in thirty-seconds rather than fast triplets.
  Ob(190,'-:6 D5:12 G4:6 | B4:6 ~B4:4 F4 A4:6 ~A4:4 E4 | G4:6 ~G4:4 D4 Db4:6 ~Db4 Eb4 Db4 | Db4:10 Eb4 Db4:10 Eb4 | Db4:24');
  Eh(190,'-:6 E5:3 F5:1 D5 C5:3 D5:1 B4 A4:3 B4:1 G4 | A4:3 B4:1 G4 A4:4 -:5 F#4:1 A4 G4:6 | -:4 E4 Fn4:6 ~F4:4 E4 F4 G4 F4 | F4:10 G4 F4:10 G4 | F4:24');
  Ti(193,'-:6 C3 -:10 C3 *');
  for(const [play,n] of [[I,'Db4'],[II,'B3'],[Va,'E3'],[Vc,'C3'],[Db,'C3']])play(192,'-:18 '+n+' *');
  I(193,'-:4 B3 Db4 -:8 B3 Db4 *');II(193,'-:4 G3 B3 -:8 G3 B3 *');
  for(const bass of [Vc,Db])bass(193,'F2 -:10 F2 * | F2 *');
  const shake=(a,b,d)=>Array(d).fill(a+' '+b).join(' ');
  Va(193,shake('E3','F3',24)+' | '+shake('E3','F3',12)+' E3:2 -:4 G3+B3:6',.5,'trill');
  I(194,'-:12 '+shake('G4','An4',6)+' '+shake('F4','G4',6),.5,'trill');
  II(194,'-:6 '+shake('B3','C4',12)+' '+shake('Db5','Eb5',6),.5,'trill');

  // p. 110. Allegro vivace. The lower strings place the second and
  // fourth eighths lightly while the violins run up in non legato.
  Ob(195,'C4> *');Eh(195,'~F4 *');
  Fl(200,'- F#5 A5 G5 B5 F#5+A5 A5+C6 G5+B5',1);
  Cl(197,'- A3+F4:4 A3+F4 | ~A3+~F4 F4+C5:4 F4+C5 | ~F4+~C5:1 G#4:1 B4:1 A4:1 C5:1 B4:1 D5:1 C5:1 | C5+E5. F4+A4. C5+E5. F4+A4.');
  Fg(197,'- C3+B3:4 C3+B3 | ~C3+~B3 C3+G3:4 C3+G3 | ~C3+~G3 G3+B3 G3+B3 G3+B3 | G3+B3. G3+B3. G3+B3. G3+B3.');
  H2(196,'G3+G4:8 | ~G3+~G4:4 G3+G4:4 | ~G3+~G4 G3+G4:4 G3+G4 | ~G3+~G4 G3+G4 G3+G4 G3+G4 | G3+G4 G3+G4 G3+G4 G3+G4');
  Ti(195,'- C3 - C3 | - C3 - C3 | - C3 C3 C3 | C3 C3 C3 C3 | F2 C3 F2 C3 | F2 C3 F2 C3');
  I(195,'E4 E4 F4 E4 F4 E4 F4 G4 | G4 G4 A4 G4 A4 G4 A4 B4 | B4 B4 C5 D5 E5 E5 F5 F#5 | G5 G5 A5 B5 C6 C#6 D6 D#6',1,'light');
  II(195,'C5 C4 Dn4 C4 D4 C4 D4 E4 | E4 E4 F4 E4 F4 E4 F4 G4 | G4 G4 A4 B4 C5 C5 D5 D#5 | E5 E5 F5 G5 E5 E5 F5 F#5',1,'light');
  for(let m=199;m<=200;m++){trill(I,m,'E6','F6');trill(II,m,'G5','A5');}
  Va(195,'~G3+~B3 B3 - B3 | - B3 - B3 | - B3 - B3 | B3 B3 B3 B3 | - C3+B3 C3+B3 - | - C3+B3 C3+B3 -');
  Vc(195,'- C3 - C3 | - C3 - C3 | - C3 - C3 | F2 C3 F2 C3');
  Db(195,'F2 - F3 - | F3 - F3 - | F3 - F3 - | F3 - F3 -');
  for(const bass of [Vc,Db])bass(199,'F2 - - F2 | F2 - - F2');

  // p. 111. Flute, oboe and string trills have different durations
  // and turns. The third horn alone has the low held C at the end.
  Pic(201,'- F#5 A5 G5 B5 A5 C6 B5 | Db6:4 C6:4 | Fn5:4 *',1);
  Fl(201,'B5+Db6 E5+G5. B5+Db6:4 | ~B5+~Db6 E5+G5. E5+C6. G5+E6. | F5+F6:8 | ~F5+~F6:4 C5+C6:4 | ~C5+~C6 *');
  trill(Ob,201,'E5','F5');trill(Ob,202,'E5','F5',['D5','E5']);Ob(203,'F5:8 | ~F5 *');
  Cl(201,'C5+Eb5:6 F4+A4. | C5+Eb5:4 C5+D5. C5+D5. | B4+D5 * | -:4 B4:1 F4:1 F4:1 B4:1 | G4 *');
  for(let m=201;m<=202;m++){Fg(m,'G3+B3. G3+B3. G3+B3. G3+B3.');H2(m,'G3+G4 G3+G4 G3+G4 G3+G4');}
  Fg(203,'F3+A3 - A3:4 | B3 - C3+B3:4 | ~C3+A3 *');
  H(203,'-:4 C5:4 | ~C5:4 G4:4 | ~G4 *');
  H2(203,'G3+G4 * || -:4 C4:4 | ~C4:4 G3:4 | ~G3 *');
  Tri(201,'- A5 - A5 | A5 A5 A5 A5');
  Ti(201,'F2 C3 F2 C3 | F2 C3 F2 C3');
  for(const [play,n] of [[Tri,'A5'],[Ti,'F2'],[Db,'F2']])for(let m=203;m<=207;m++)play(m,(m%2?'':'-:4 ')+n+' *');
  trill(I,201,'E6','F6');trill(I,202,'E6','F6',['D6','E6']);
  trill(II,201,'G5','A5');trill(II,202,'G5','A5',['F5','G5']);
  I(203,'F6:4 C6. Db6. Db6. Eb6. | Db6.:2 -:2 C6 C6 C6 C6 | A5:2 -:2 C5. Db5. Db5. Eb5. | Db5:t Eb5:t Db5:t C5. Db5. En4. A4. A4. E4.',1);
  II(203,'F5:8 | ~F5:4 E5.:1 A5.:1 A5.:1 E5.:1 | F5:t G5:t F5:t E5.:1 F5.:1 F4. F4. | F4_:4 C5:1 C5:1 C5:1 C5:1');
  Va(201,'- C3+B3 C3+B3 C3+B3 | C3+B3 C3+B3 C3+B3 C3+B3 | C3+A3 A3+F4 - A3+F4 | - B3+F4 - B3+C4 | - A3+C4 A3 A3 | B3 A3:1 B3:1 B3.:1 C3.:1 C3.:1 B3.:1');
  Vc(201,'F2 - F2 - | - F2 - F2 | F2 - F3 - | F3 - F2 - | F2 - F3 - | F3 - F2 -');
  Db(201,'F2 - F2 - | - F2 - F2');

  // p. 112. A rising solo figure changes hands three times, then the
  // final three dry, separated chords lead to a fermata on the rest.
  Pic(211,'A5. * | C6. * | F6. *');
  Fl(209,'Bn4 C5 E5 F5 G#5 A5 Bn5 C6',1);
  trill(Fl,210,'F6','G6',['E6','F6']);Fl(211,'A6 * | A5+C6. * | A5+F6. *');
  Ob(211,'F5+A5. * | E5+A5. * | F5+A5. *');
  Cl(207,'-:6 D4. | G4. B4. D5. G5. | B5. * || G4+B4. * | F4+B4. * | G4+B4. *');
  Fg(211,'D3+Bn3. * | C3+Bb3. * | F2+A3. *');
  H2(212,'G3+G4. * | G3+G4. *');
  Tri(212,'A5. * | A5. *');Ti(212,'C3. * | F2. *');
  I(207,'E4. F4. E4. F4. * | Bn4 C5 Bn4 C5 *',1);
  II(207,'A4. - G#4.:1 A4.:1 G#4.:1 A4.:1 | -:4 E5:1 F5:1 G#5:1 A5:1');
  Va(207,'C3+A3. *');Vc(207,'F2 *');
  I(210,'- A4 C5 F5 | A5 * | C5+C6 * | F5+F6 *');
  II(210,'- F4 F4 A4 | F5 * | E5+A5 * | C5+A5 *');
  Va(210,'- C4 A3 C4 | F4 * | B3+E4 * | A3+F4 *');
  Vc(210,'- C3 A2 F3');Db(210,'-:6 F3');
  for(const bass of [Vc,Db])bass(211,'D3 * | C3 * | F2 *');

  return attacks;
}
module.exports={notation,meter,edges,beat,pitch};
