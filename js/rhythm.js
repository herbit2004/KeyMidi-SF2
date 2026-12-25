'use strict';

// George Gershwin, I Got Rhythm. New World Music Corp., New York, 1930.
// Plate S-354-4, pp. 2–5. See THIRD_PARTY.md for the source edition.
// The two vocal lines below are instrumental. The band parts and solo
// are written for this project. All positions use sounding pitch.
const Rhythm=(()=>{
  const title='I Got Rhythm',leadPatch='0:26',soloBar=63,returnBar=103,bars=136;
  const form=[
    [1,'主题'],[9,'双管对答'],[17,'桥段'],[25,'主题收束'],
    [35,'小调间奏'],[45,'风琴接句'],[53,'铜管齐奏'],[soloBar,'吉他独奏'],
    [79,'独奏转折'],[87,'独奏高潮'],[95,'鼓组对答'],[returnBar,'主题再现'],
    [119,'铜管桥段'],[127,'全奏终曲']
  ];
  const at=(bar,offset=0)=>(bar-1)*4+offset;
  const grid=b=>Math.round(b*480)/480;
  // A light long-short feel at this tempo. Preserve the triplets played
  // over the swinging eighths. The score is quantized once to the SMF grid.
  const swing=x=>x%1===.5?x+.101:x;
  function note(track,beat,midiNote,length,velocity){
    const n={startTime:grid(beat),endTime:grid(beat+length),midiNote,velocity};
    track.notes.push(n);
    return n;
  }
  function cc(t,number,beat,value){
    t.events.push({type:'cc',beat:grid(beat),number,value});
  }
  function contour(t,number,points,density=4){
    let previous;
    function emit(beat,v){
      const value=Math.round(v);
      if(value===previous)return;
      if(number==null)t.events.push({type:'bend',beat:grid(beat),value});
      else cc(t,number,beat,value);
      previous=value;
    }
    emit(...points[0]);
    for(let j=1;j<points.length;j++){
      const [a,x]=points[j-1],[b,y]=points[j];
      const steps=Math.max(1,Math.ceil(density*(b-a)));
      for(let i=1;i<=steps;i++)emit(a+(b-a)*i/steps,x+(y-x)*i/steps);
    }
  }
  const gestures={
    up:[[0,-1650],[.08,-560],[.19,0]],
    lip:[[0,0],[.22,680],[.42,460],[.56,0]],
    fall:[[0,0],[.68,0],[.84,-720],[.99,-4100],[1,0]],
    scoop:[[0,-4700],[.11,-1290],[.21,160],[.30,0]],
    blue:[[0,0],[.31,1370],[.51,1080],[.83,0]],
    half:[[0,0],[.11,220],[.30,4220],[.40,4096],[.98,4096],[1,0]],
    full:[[0,0],[.09,130],[.18,5820],[.31,8191],[.98,8191],[1,0]],
    back:[[0,8191],[.21,8191],[.42,6800],[.62,1000],[.71,0]],
    arch:[[0,0],[.09,60],[.30,8150],[.54,8191],[.77,3900],[.86,0]]
  };
  function voice(t,b,pitch,dur,v,art){
    const n=note(t,b,pitch,dur,v);
    const pos=x=>n.startTime+(n.endTime-n.startTime)*x;
    if(gestures[art])contour(t,null,gestures[art].map(([x,y])=>[pos(x),y]),38);
    if(art==='sing' || dur>1.25 && ['full','half','up','arch','scoop'].includes(art)){
      contour(t,1,[[pos(0),0],[pos(.36),0],[pos(.72),32],[pos(.95),20],[pos(1),0]],9);
    }
  }
  // Tuple order is offset (quarters), MIDI pitch, sounding length, velocity,
  // optional articulation. An offset can run past a barline in long lines.
  function line(t,bar,entries,delay=5){
    for(const [x,p,d,v,a] of entries)voice(t,at(bar,swing(x))+delay/480,p,d,v,a);
  }

  // Refrain, pp. 4–5. Ties are joined here before articulation. A1 and
  // A2 have different releases. The last A has ten bars, including the
  // extra two-bar answer and the two different printed endings.
  const motif=[
    [[1,65,1.5],[2.5,67,1.5]],[[0,70,1.5],[1.5,72,2.5]],
    [[1,72,1.5],[2.5,70,1.5]],[[0,67,1.5],[1.5,65,2.5]],
    [[1,65,1.5],[2.5,67,1.5]],[[0,70,1.5],[1.5,72,1],[2.5,75,1],[3.5,72,.5]]
  ];
  const answer=[[0,74,1],[1,74,1],[2,72,.5],[2.5,74,.5],[3,72,1]];
  const bridge=[
    [[1,74,1.5],[2.5,74,1.5]],[[0,74,1.5],[1.5,76,2.5]],
    [[1,74,1.5],[2.5,74,1.5]],[[0,74,1.5],[1.5,67,2.5]],
    [[1,72,1.5],[2.5,72,1.5]],[[0,72,1.5],[1.5,74,2.5]],
    [[1,72,1.5],[2.5,72,1.5]],[[0,72,4]]
  ];
  function refrain(last){
    return [
      ...motif,answer,[[0,70,3]],...motif,answer,[[0,70,4]],...bridge,
      ...motif,[...answer.slice(0,4),[3,75,1]],[[0,77,2.5],[2.5,75,1],[3.5,71,.5]],
      answer,[[0,70,last?3:4]]
    ];
  }
  // Verse from pp. 2–3, set between the opening head and the guitar.
  const short=[[0,70,1],[1,67,1],[2,70,2]];
  const verseStart=[short,[[0,72,1],[1,72,2],[3,67,1]],short,[[0,73,4]],short];
  const verseCall=[[[0,74,1],[2,62,1],[3,62,1]],[[0,65,1],[1,65,1],[2,62,2]],
    [[0,63,1],[1,65,1],[2,67,1],[3,70,1]]];
  const verse=[
    ...verseStart,[[0,74,1],[1,74,2],[3,70,1]],[[0,67,7]],[],
    ...verseStart,[[0,74,1],[1,74,2],[3,74,1]],[[0,70,7]],[],
    ...verseCall,[[0,73,4]],...verseCall,[[0,72,4]]
  ];
  // Velocity contours mirror the accents, echoes and breathing of the
  // printed phrase. Keep every attack on the same tick when voices double.
  function tune(t,bar,notes,velocity,art,octave=0){
    for(const [i,[offset,key,len]] of notes.entries()){
      const start=swing(offset),span=swing(offset+len)-start;
      const v=velocity[i],long=len>=2;
      const gate=long?.91:len<1?.93:len===1?(i===0?.74:.88):i===0?.94:.83;
      voice(t,at(bar,start),key+octave,span*gate,v,i===0 && art?art:long?'sing':null);
    }
  }
  function melody({sax,brass,guitar,organ}){
    const touch=[
      [105,88],[101,110],[98,87],[94,100],[107,93],[102,95,112,83],[102,91,84,93,96],[103],
      [100,85],[97,108],[103,91],[99,104],[106,90],[105,94,111,83],[105,96,87,92,100],[107],
      [108,90],[98,111],[103,86],[96,99],[100,87],[97,113],[106,92],[105],
      [109,94],[98,108],[103,90],[96,103],[108,93],[104,94,114,85],[101,94,85,98,107],
      [114,100,88],[107,98,87,96,101],[111]
    ];
    for(const last of [false,true]){
      const begin=last?returnBar:1;
      for(const [i,notes] of refrain(last).entries()){
        const soloist=last?(i>=8 && i<16 || i>=24?brass:sax):
          (i>=8 && i<12 || i>=16 && i<20?brass:sax);
        const accent=[0,4,10,16,20,24,28,31].includes(i)?'up':
          [7,15,23].includes(i)?'fall':null;
        const v=touch[i].map(x=>x+(last?3:0)-(soloist===brass?5:0));
        // Shorten the last trumpet note for the grace note on the last
        // page. The tenor holds the complete end of the sung phrase.
        tune(soloist,begin+i,last && i===33?[[0,70,1.8]]:notes,v,accent);
        if(last && (i===1 || i===5 || i===6 || i===7 || i>=24)){
          tune(soloist===sax?brass:sax,begin+i,notes,v.map(x=>x-15));
        }
      }
    }
    for(const [i,notes] of verse.entries()){
      const t=i<8?guitar:i<16?organ:i<20?sax:brass;
      tune(t,37+i,notes,[[98,80,90],[92,94,78],[95,82,94,105],[100]][i%4],
        i%4===0 && t!==organ?'up':i%4===3 && t!==organ?'sing':null);
    }
  }

  // Concert Bb. The left hand is supplied by the bass. Roots below are
  // followed by a Rhodes voicing and a short upper guitar voicing.
  const shapes={
    Bb:  [34,[50,55,60,65],[60,62,67]],      // 6/9
    BbM9: [34,[50,53,57,60],[57,60,65]],      // Bb major 9
    Bb7: [34,[50,56,60,67],[56,62,67]],
    Gm:  [31,[53,58,62,69],[58,62,65]],
    Gm6: [31,[52,58,62,67],[58,62,64]],
    G7:  [31,[53,59,62,69],[59,65,69]],
    Gx:  [31,[53,59,63,70],[59,65,70]],
    G9b: [31,[53,59,62,68],[59,65,68]],
    Cm:  [36,[51,55,58,62],[58,62,67]],
    C7:  [36,[52,58,62,69],[58,64,69]],
    C9:  [36,[52,55,58,62],[58,62,64]],
    Calt:[36,[52,58,61,68],[58,61,68]],
    Cs:  [36,[53,58,62,67],[58,62,67]],
    Cdim:[36,[51,57,60,66],[57,63,66]],
    Csd: [37,[52,55,58,61],[58,61,64]],
    Dm:  [38,[53,57,60,64],[57,60,65]],
    D7:  [38,[54,60,64,69],[60,64,66]],
    Dsus:[38,[55,60,64,69],[60,64,67]],
    Dalt:[38,[54,60,63,69],[60,63,66]],
    Dd:  [38,[56,59,62,65],[59,62,65]],
    Ed:  [40,[52,55,58,61],[58,61,67]],
    Eb:  [39,[50,55,58,65],[58,62,67]],
    Eb7: [39,[49,55,58,65],[55,61,65]],
    Ebm: [39,[54,58,60,63],[58,60,66]],
    F:   [29,[51,55,57,62],[57,62,67]],
    F7:  [29,[51,57,60,65],[57,60,63]],
    Fs:  [29,[51,55,58,60],[58,60,67]],
    Fx:  [29,[51,57,61,66],[57,61,66]],
    Fm:  [29,[51,56,60,65],[56,60,63]],
    Fp:  [29,[53,57,61,65],[57,61,65]],
    Ab:  [32,[51,56,60,65],[56,60,65]],
    Gb:  [30,[49,54,58,63],[58,61,66]],
    Gb7: [30,[52,58,61,68],[58,64,68]],
    Db:  [37,[53,56,61,65],[56,61,65]],
    Am:  [33,[51,55,60,64],[55,60,63]]
  };
  const first='Bb/Gm Cm/F Cs/Ed Cm/F7 Bb/Gm Cm/Cm/F7/Ebm';
  const head=first+' Bb/F7 Bb/Csd/Csd/F7 '+first+
    ' Bb/F7 BbM9 D7/Dsus Dd/D7 G7/Gx Dm/G7 C7/Bb Cdim/C9 Calt F/F/Fs/F7 '+
    first+' Bb/Fm G7 C9/F7 ';
  const chart=[
    head+'Bb/Ab/Gb/Db',
    'Gm/D7 D7/Dalt Gm Cm Gm6 Eb7 Gm/Eb Gm6/Fp Gm Gm',
    'Gm Cm Gm6 Eb7 Gm Cm/F BbM9 Bb',
    'D7 Fp/D7 Cm Eb7 D7 Fp/Dalt Cm F7 Ed/Gb7 F7/Fs/Dd/F7',
    // 32-bar blowing chorus. More movement under the second eight
    // and a suspended dominant just before the stop-time break.
    'Bb/G7 Cm/F Dm/G9b Cm/F7 Fm/Bb7 Eb/Ebm Dm/G7 Cm/F',
    'BbM9/Gx Cm/F Dm/G7 Cm/Fx Fm/Bb7 Eb/Ed Bb/G9b Cm/F7',
    'D7 Am/Dalt G7 Dm/Gx C7 Cdim/C9 Fs F/Fx',
    'Bb/Gm Cm/F Dm/Gx Cm/F7 Fm/Bb7 Eb/Ebm Bb/G7 Cm/Fx',
    'Bb Bb7 Eb Ed Dm/G7 Cm/F7 Bb/Gx Fs/F7',
    head+'Bb'
  ].join(' ').split(' ').map(bar=>bar.split('/').map(key=>shapes[key]));
  const chord=(bar,offset=0)=>{
    const changes=chart[bar-1];
    return changes[Math.floor(offset*changes.length/4)];
  };
  function comp({keys,chops,organ}){
    // [beat, held quarters, touch]. Leave space on the two and four for
    // the snare, and let the offbeats answer the lead in the empty corners.
    const figures=[
      [[0,.56,77],[1.5,.32,56],[2.5,.83,68]],
      [[.5,.29,63],[2,.62,74],[3.5,.26,52]],
      [[0,.73,71],[1.5,.26,61],[2,.62,68],[3,.31,54]],
      [[.5,.90,62],[2.5,.44,70]],
      [[0,1.16,68],[2,.31,79],[3.5,.25,62]],
      [[0,.35,69],[1,.33,53],[2.5,.63,77],[3.5,.22,54]],
      [[0,.43,72],[1.5,.34,62],[2,.52,76],[3.5,.22,54]],
      [[.5,.5,64],[1.5,.28,57],[2,.95,74]],
      [[0,.82,73],[2.5,.68,64]],
      [[0,.48,77],[2,.52,71],[3,.78,65]]
    ];
    const patterns=[0,1,4,3,2,6,7,5, 8,5,1,4,7,6,9,0, 3,6,8,2,5,3,4,1, 0,3,7,4,2,6,9,5,8,6];
    const slaps=[
      [1,3],[.5,1.5,3],[1,2.5],[1,3,3.5],[.5,2,3],[1,3.5],[1.5,3],[1,2.5,3.5]
    ];
    const strike=(t,bar,x,pitches,d,v,lag=4,spread=4)=>{
      pitches.forEach((pitch,j)=>{
        const brush=(lag+j*spread)/480;
        note(t,at(bar,swing(x))+brush,pitch,d-brush,v+(j===pitches.length-1?3:j===1?-4:0));
      });
    };
    for(let b=1;b<=bars;b++){
      const i=b>=returnBar?b-returnBar:b-1;
      const verse=b>=35 && b<soloBar,solo=b>=soloBar && b<95;
      const trades=b>=95 && b<returnBar,hit=trades && b%2;
      if(b===136){
        strike(keys,b,0,[50,53,58,62],1.74,78);
        strike(keys,b,2,[50,55,60,65,70,74],2,96);
        strike(chops,b,2,[58,62,65,70],1.27,91);
        strike(organ,b,2,[58,62,67,74],1.8,83);
        continue;
      }
      if(b===34 || b===62){
        for(let k=0;k<4;k++)strike(keys,b,k,chord(b,k)[1],.62,83-k*4);
        continue;
      }
      if(trades){
        if(hit)for(const k of [0,.5,1.5,3])strike(keys,b,k,chord(b,k)[1],k===1.5?.8:.24,k===0?84:76);
        if(b===102)strike(keys,b,0,chord(b)[1],1.2,89);
        continue;
      }
      let pattern=figures[patterns[i%34]];
      if(verse)pattern=b<=36?figures[4]:b<53?
        (b%2?[[0,1.16,71],[2,1.1,65]]:[[.5,.56,58],[2,1.46,72]]):figures[b%2?4:7];
      if(solo)pattern=figures[[3,4,8,7,6,1,3,9,0,1,4,5,7,8,0,5][(b-soloBar)%16]];
      if(b>=returnBar)pattern=figures[(patterns[i]+3)%10];
      if(b===1)pattern=[[0,.53,85],[1,.32,70],[2.5,.52,77]];
      if(i===5 || i===13 || i===29)pattern=[[0,.56,76],[1.5,.27,63],[2.5,.46,77],[3.5,.30,70]];
      if(b===53 || b===57)pattern=[[0,.54,86],[2,.37,69],[3,.39,64]];
      if(b===61)pattern=[[0,.29,93],[.5,.29,72],[1.5,.28,79],[2,.41,85],[3,.4,82]];
      if(b===94)pattern=[[0,.85,81],[2,.36,87],[3.5,.32,93]];
      for(const [j,[x,d,v]] of pattern.entries()){
        const shape=chord(b,x)[1];
        const pitches=j===1 && !verse && d<.5?shape.slice(0,3):shape;
        strike(keys,b,x,pitches,d,v+(solo?-4:b>=returnBar?3:0),4+(i*7+j*3)%8,3);
      }
      if(b>=37 && b<53 && b%2===1 && chart[b-1].length===1){
        cc(keys,64,at(b,.30),92);cc(keys,64,at(b,1.88),0);
        cc(keys,64,at(b,2.29),93);cc(keys,64,at(b,3.89),0);
      }
      if(b<=2 || verse && b<45 || [53,57,61,94].includes(b))continue;
      for(const x of slaps[(b+Math.floor(b/8))%8]){
        if(solo && (x%1 || b%4===1))continue;
        const grip=chord(b,x)[2];
        strike(chops,b,x,x%1?grip.slice(0,2):grip,.18+(x%1?.01:.1),
          (x%1?51:67)+(b*3+2*x)%8,7,5);
      }
    }
    // Held organ answers to the short Rhodes. The organ steps forward
    // alone for the second phrase of the verse.
    for(const [b,x,d,v] of [
      [8,1,1.75,62],[10,2,1.84,69],[12,2.5,1.24,68],[16,0,3.4,74],
      [17,0,1.65,66],[19,0,1.81,70],[21,0,1.9,69],[23,0,3.72,70],
      [26,2,1.62,66],[28,2,1.93,72],[30,0,1.88,68],[31,2,1.84,68],[32,0,3.73,72],
      [38,0,3.6,61],[40,0,3.76,67],[43,0,3.75,62],[55,0,3.6,69],[59,0,3.68,72],
      [67,2,1.62,57],[68,0,1.87,60],[75,2,1.8,66],[76,0,1.83,61],
      [79,0,3.7,65],[81,0,3.76,65],[83,0,3.61,70],[85,0,3.8,76],
      [91,2,1.7,71],[92,0,1.55,72],[92,2,1.84,73],[93,2,1.81,71],
      [104,0,1.86,67],[106,2,1.8,65],[110,0,.93,68],[112,2,1.66,72],[116,0,1.91,72],
      [118,0,3.6,71],[121,0,1.84,76],[123,0,1.74,74],[125,0,3.62,74],
      [128,0,1.85,68],[130,0,1.68,66],[133,2,1.74,73],[134,0,3.74,80],[135,2,1.85,74]
    ]){
      const a=at(b,swing(x));
      strike(organ,b,x,chord(b,x)[1].slice(0,3),d,v);
      contour(organ,11,[[a,81],[a+d*.61,113],[a+d,89]],5);
    }
    for(const b of [45,53,136])cc(organ,11,at(b),127);
  }

  function bassPart(t){
    // Four targets per bar. Play pickups to individual chord changes, and
    // open the line from a two-feel into walking quarters under the solo.
    const headLine=[
      [34,41,43,35],[36,43,41,37],[36,38,40,37],[36,43,41,33],
      [34,38,43,37],[36,43,41,39],[38,34,29,33],[34,37,40,41],
      [34,38,31,35],[36,39,41,35],[36,43,40,37],[36,38,41,45],
      [46,41,43,35],[36,40,41,39],[38,41,29,33],[34,46,45,39],
      [38,42,45,40],[38,41,42,32],[31,35,38,37],[38,33,31,35],
      [36,40,34,31],[36,39,40,37],[36,40,42,40],[41,36,29,33],
      [34,41,43,35],[36,39,41,42],[43,38,40,37],[36,43,41,33],
      [34,38,43,37],[36,43,41,39],[38,41,44,32],[31,38,41,35],
      [36,40,41,33],[34,32,30,37]
    ];
    const middle=[
      [31,38,42,45],[38,33,36,42],
      [31,38,43,35],[36,43,36,32],[31,38,40,38],[39,46,39,32],
      [31,38,39,38],[31,40,41,42],[43,38,31,38],[31,38,43,32],
      [31,34,38,37],[36,39,43,32],[31,34,40,38],[39,46,39,32],
      [31,34,38,31],[36,39,41,33],[34,41,46,41],[34,36,37,39],
      [38,45,33,33],[29,33,38,37],[36,43,46,40],[39,34,35,36],
      [38,45,33,33],[29,33,38,37],[36,39,43,34],[29,36,41,45],
      [40,43,42,40],[41,36,38,41]
    ];
    const walking=[
      [34,38,31,35],[36,39,41,40],[38,41,43,37],[36,31,29,33],
      [41,36,34,40],[39,43,42,39],[38,33,31,35],[36,43,41,33],
      [34,36,43,37],[36,40,41,39],[38,36,31,35],[36,39,41,40],
      [41,36,34,38],[39,43,40,37],[34,38,43,37],[36,39,41,39],
      [38,42,45,40],[33,36,38,42],[43,38,35,37],[38,33,31,35],
      [36,40,43,41],[36,39,40,42],[41,43,46,43],[41,36,29,33],
      [34,38,43,37],[36,39,41,39],[38,41,43,35],[36,38,41,45],
      [41,36,34,38],[39,43,42,39],[38,34,31,35],[36,40,41,33]
    ];
    const endLine=headLine.map(row=>row.slice());
    for(const [bar,...row] of [[1,34,38,43,35],[4,36,39,41,45],[5,46,41,43,37],
      [9,34,41,43,37],[12,36,31,29,33],[13,34,38,43,35],[16,34,36,37,39],
      [18,38,41,42,44],[19,43,38,35,37],[22,36,42,43,37],[23,36,40,42,41],
      [25,34,38,31,35],[27,36,43,40,37],[30,36,43,41,39],[31,34,38,41,32],
      [32,31,35,38,37],[33,36,43,41,33],[34,34,41,34,46]])endLine[bar-1]=row;
    const stops=[[34,41,46],[39,46,43],[38,45,43],[34,41,43]];
    for(const [index,row] of [...headLine,...middle,...walking, ...Array(8).fill(null),...endLine].entries()){
      const b=index+1;
      if(b===136){line(t,b,[[0,34,1.69,101],[2,34,1.76,112]],0);continue;}
      if(!row){
        if(b%2){
          const [lo,mid,hi]=stops[(b-95)/2];
          line(t,b,[[0,lo,.31,108],[.5,mid,.24,87],[1.5,hi,.78,100],[3,lo,.36,94]],0);
        }else if(b===102)line(t,b,[[0,29,.8,104],[3,41,.25,96],[3.5,33,.32,81]],0);
        continue;
      }
      const funk=b<=16 || b>=25 && b<=33 || b>=87 && b<94 || b>=103 && b<=118;
      const half=b>=37 && b<=52;
      if(half){
        line(t,b,[[0,row[0],1.31,93],[1.5,row[1],.28,68],[2,row[2],.85,86],[3.5,row[3],.3,73]],3);
        continue;
      }
      if([53,57].includes(b)){
        line(t,b,[[0,38,.57,107],[2,33,.42,86],[3,33,.44,83]],0);continue;
      }
      if(b===94){line(t,b,[[0,36,1.52,96],[2,41,.52,99],[3.5,33,.27,88]],0);continue;}
      for(const [j,pitch] of row.entries()){
        let x=j,d=.88,v=[96,81,90,84][j]+(index*3+j*5)%6;
        if(funk){
          const push=(b+j)%3;
          if(j===1 && push!==0 || j===3 && push===1){x+=.5;d=.31;v-=6;}
          else if(j===0)d=b%4===1 && (b+1)%3?1.24:.58;
          else if(j===2)d=b%2?.65:.86;
          else d=.52;
        }else if([34,61,62].includes(b))d=.65;
        else if(j===3 && b%4===2)d=.48;
        const lag=(index*7+j*3)%7;
        note(t,at(b,swing(x))+lag/480,pitch,d,v);
        if(!funk && j===3 && b%4===2 && b!==34 && b!==62){
          note(t,at(b,3.61),pitch+((b%8===2)?1:-1),.29,64);
        }
      }
    }
  }

  function drums(t){
    // Closed hat and cross-stick give way to the ride cymbal and snare.
    // Repeated fills are deliberately different on the way back.
    const kick=[
      [0,1.5,2.5],[0,2,3.5],[0,.5,2.5],[0,1.5,2,3.5],
      [0,2.5,3.5],[0,.5,1.5,2.5],[0,1.5,3],[0,2,2.5]
    ];
    const ghost=[[.5,2.5],[2.5],[1.5,2.5],[.5],[2.5],[.5,2.5],[1.5],[]];
    const fills={
      // Offset, drum, velocity. Rests after fills give the next entrance room.
      4:[[3,38,94],[3.5,40,53]],
      8:[[2.5,38,63],[3,47,87],[3.5,45,85]],
      16:[[2,38,85],[2+1/3,38,55],[2+2/3,48,80],[3,45,95],[3.5,41,103]],
      24:[[2.5,38,58],[3,38,95],[3.5,38,69]],
      32:[[2.5,50,75],[3,48,95],[3.5,45,88]],
      34:[[2,47,89],[3,43,83]],
      36:[[2.5,38,46],[3,37,85],[3.5,44,76]],
      44:[[2.5,37,62],[3,48,80],[3.5,45,68]],
      52:[[2,38,65],[2.5,38,79],[3,47,88],[3.5,43,94]],
      60:[[2.5,38,69],[3,38,97],[3.5,38,59]],
      62:[[1,40,98],[1.5,38,61],[2,50,88],[2.5,48,81],[3,45,102],[3.5,41,106]],
      70:[[2.5,38,53],[3,38,84],[3.5,48,74]],
      78:[[2,38,80],[2.5,38,59],[3,50,86],[3+1/3,47,77],[3+2/3,41,92]],
      86:[[2.5,48,71],[3,45,92],[3.5,38,91]],
      94:[[2,38,98],[2.5,38,62],[3,47,97],[3.5,40,111]],
      110:[[2,38,88],[2.5,50,77],[3,47,80],[3.5,43,99]],
      118:[[1.5,38,60],[2,38,88],[2.5,48,82],[3,45,83],[3.5,41,100]],
      126:[[2,38,88],[2+1/3,38,69],[2+2/3,47,87],[3,45,90],[3+1/3,43,88],[3+2/3,41,99]],
      134:[[2.5,38,98],[3,50,88],[3.5,45,102]],
      135:[[2,38,102],[2.5,38,79],[3,45,101],[3.5,41,109]]
    };
    const breaks=[
      [[0,38,80],[.5,38,58],[1,48,96],[1.5,47,82],[2,36,98],[2.5,43,97],[3,38,98],[3.5,36,91]],
      [[0,36,104],[0,53,91],[.5,38,82],[1,38,103],[1.5,38,57],[2,50,91],[2+1/3,48,89],[2+2/3,47,89],[3,45,95],[3.5,43,99]],
      [[0,38,100],[1/3,38,57],[2/3,36,90],[1,47,96],[1+1/3,45,89],[1+2/3,36,86],[2,38,107],[2.5,38,63],[3,41,102],[3.5,36,93]],
      [[0,36,108],[0,49,86],[1,38,66],[1.5,38,50],[2,38,86],[2+1/3,38,63],[2+2/3,48,87],[3,45,103],[3.5,43,103]]
    ];
    for(let b=1;b<=bars;b++){
      const hit=(x,n,v,lag=0)=>{
        const dur=n===49||n===57?1.86:n===51?(x%1?.34:.53):n===46?.35:n===36?.29:.19;
        note(t,at(b,swing(x))+lag/480,n,dur,v);
      };
      if(b>=95 && b<=102){
        if(b%2){
          for(const x of [0,.5,1.5,3]){
            hit(x,36,x===0?110:94);hit(x,x===1.5?46:42,79);
            if(x===.5 || x===3)hit(x,38,98,5);
          }
        }else for(const stroke of breaks[(b-96)/2])hit(...stroke);
        continue;
      }
      if(b===136){
        hit(0,36,112);hit(0,49,95);hit(1.5,38,57);hit(2,38,116);hit(2,36,117);hit(2,57,101);
        continue;
      }
      const quiet=b>=35 && b<=52,walk=b>=63 && b<=86;
      const ride=walk || b>=17 && b<=32 || b>=111 && b<=134;
      const figure=(b-1+Math.floor((b-1)/8)*3)%8;
      const fill=fills[b],end=fill?.[0][0]??4;
      const stop=[53,57].includes(b);
      const crash=[1,9,17,25,31,35,45,53,61,63,79,87,93,103,111,119,127,133].includes(b);
      if(crash)hit(0,b%4===1?49:57,quiet?57:80+b%6);
      const kicks=stop?[0,2,3]:b===34||b===62?[0,2]:b===61?[0,1.5,2,3]:
        walk?(b%2?[0,2.5]:[0,2]):quiet?[0,1.5,2.5]:kick[figure];
      for(const x of kicks)hit(x,36,(x===0?109:x%1?86:97)-(walk?18:quiet?9:0)-(b>=87 && b<95?4:0)+(b*5+x*2)%6);
      if(!stop){
        for(const x of ride?[0,1,1.5,2,3,3.5]:[0,.5,1,1.5,2,2.5,3,3.5]){
          if(x>=end || x===0 && crash)continue;
          const open=!ride && !quiet && x===3.5 && b%3===2;
          const v=(x%1?51:x%2?78:66)+(x*6+b*7)%9-(quiet?11:0);
          hit(x,ride?(b%4===0 && x===1?53:51):open?46:42,v,3+(x*2+b)%5);
        }
        if(ride)for(const x of [1,3])if(x<end)hit(x,44,74,4);
        for(const x of [1,3])if(x<end && !(walk && x===1 && b%4<2)){
          hit(x,quiet?37:38,(quiet?79:walk?73:90)+(x===3?5:0)+b%4,10);
        }
        for(const x of ghost[figure])if(x<end && !quiet)hit(x,38,(walk?47:37)+(b+2*x)%10,7);
        if(b>=103 && b<135)for(const x of [1,3])if(x<end)hit(x,54,61+(b%5),10);
      }else{hit(0,38,95);hit(2,42,79);hit(3,42,74);}
      if(fill)for(const stroke of fill)hit(...stroke);
    }
  }

  function solo(t){
    // First eight. A short blues answer to the vocal, descending in thirds
    // the second time. Let the rhythm section finish the sentences.
    // A brighter sample starts in the last, high register of the solo.
    const play=(b,notes)=>line(t,b,notes.map(([x,k,d,v,...rest])=>
      [x,k,d,b>=87 && k>=74?Math.round(v*(k>=79?.85:.91)):v,...rest]),8);
    play(63,[[0,62,.86,107,'scoop'],[1,65,.43,98],[1.5,67,1.26,103,'blue'],[3,65,.45,86],[3.5,62,.35,89],
             [4,60,1.18,97,'sing'],[5.5,58,.34,81],[6,57,.53,92],[6.5,60,.34,94],[7,62,.55,103]]);
    play(65,[[.5,65,.36,99],[1,69,.52,95],[1.5,70,.32,102],[2,70,1.64,111,'full'],
             [4,70,.91,97,'back'],[5,67,.54,87],[5.5,63,.37,91],[6,60,.68,94],[7.5,60,.36,80]]);
    play(67,[[0,65,.47,103],[.5,68,.34,98],[1,70,1.26,110,'up'],[2.5,68,.34,97],[3,65,.55,94],[3.5,62,.35,90],
             [4,63,1.18,105,'sing'],[5.5,60,.34,86],[6,58,.62,94],[7,54,.83,91,'blue']]);
    play(69,[[0,53,.87,103],[1,57,.55,86],[1.5,60,.32,85],[2,62,.74,99,'up'],[3,59,.51,93],[3.5,62,.32,93],
             [4,63,.87,98],[5,67,.48,102],[5.5,65,.32,91],[6,60,1.49,93,'sing']]);

    // Second eight. Pair a bent single note with the same high voice on
    // another string, then move the answer to the top of the neck.
    play(71,[[0,65,.28,93],[.5,67,.33,101],[1,68,1.24,112,'full'],[2.5,70,.34,104],[3,74,.34,106],[3.5,70,.31,92],
             [4,67,.94,102,'blue'],[5.5,63,.30,91],[6,65,.55,99],[6.5,67,.34,89],[7,69,.35,95],[7.5,70,.34,91]]);
    play(73,[[0,72,.55,107],[.5,74,.36,97],[1,77,.33,106],[1.5,74,.31,88],[2,75,1.65,112,'half'],
             [4,75,.79,104],[5,72,.5,98],[5.5,70,.32,89],[6,69,.5,93],[6.5,66,.32,89],[7,65,.74,99]]);
    play(75,[[.5,65,.31,99],[1,68,.50,103],[1.5,72,.34,94],[2,74,.74,106,'scoop'],[3,72,.48,92],[3.5,68,.34,91],
             [4,67,.81,113],[5,63,.47,87],[5.5,62,.35,90],[6,61,.91,103,'blue'],[7,58,.77,99]]);
    play(77,[[0,58,.32,94],[.5,62,.35,93],[1,65,.44,96],[1.5,67,.32,100],[2,68,1.75,115,'arch'],
             [4,67,.56,104],[4.5,63,.35,91],[5,60,.56,87],[5.5,58,.34,88],[6,57,.82,101],[7.5,61,.31,86]]);

    // Bridge. A longer singing line on the guide tones. A triplet run leads
    // into a breath, then a double stop above the suspended F chord.
    play(79,[[0,62,.75,100,'up'],[1,66,1.38,105,'sing'],[2.5,69,.35,96],[3,72,.71,103],
             [4,71,.49,88],[4.5,69,.32,96],[5,67,.47,93],[5.5,65,.32,91],[6,66,1.39,111,'blue']]);
    play(81,[[0,67,1.8,111,'scoop'],[2,71,.56,98],[2.5,74,.32,102],[3,77,.75,109],
             [4,76,.5,89],[4.5,74,.33,96],[5,72,.53,93],[5.5,70,.34,92],[6,71,1.18,106,'lip'],[7.5,68,.35,94]]);
    play(83,[[0,67,.62,103],[1,64,.28,96],[1+1/3,65,.28,84],[1+2/3,67,.29,91],[2,70,.28,102],
             [2+1/3,72,.28,96],[2+2/3,73,.27,91],[3,74,.72,114,'blue'],
             [4.5,72,.32,97],[5,69,.54,94],[5.5,66,.33,96],[6,64,.38,101],[6.5,62,.35,88],[7,60,.6,98]]);
    play(85,[[0,58,.88,103],[0,65,.88,109],[1.5,58,.27,89],[1.5,65,.27,99],[2,60,.88,96],[2,67,.88,102],
             [3,62,.5,93],[3.5,63,.35,88],[4,65,1.35,110,'sing'],[5.5,69,.3,91],[6,72,.51,101],[6.5,73,.29,93],
             [7,75,.47,109],[7.5,76,.35,91]]);

    // Last eight. Answer the first bend an octave up. The horns leave the
    // last two beats clear for the pickup into the break.
    play(87,[[0,77,.33,114],[.5,74,.33,99],[1,70,.52,110],[1.5,67,.28,97],[2,68,1.73,118,'full'],
             [4,70,.72,103],[5,72,.5,100],[5.5,75,.33,97],[6,77,.91,114,'up'],[7,75,.47,96],[7.5,72,.31,91]]);
    play(89,[[0,74,.37,111],[.5,77,.33,97],[1,79,1.69,120,'half'],[3,79,.53,109],[3.5,77,.33,102],
             [4,75,.7,102],[5,72,.55,101],[5.5,70,.32,96],[6,69,.5,94],[6.5,67,.32,92],[7,65,.78,96]]);
    play(91,[[0,65,.26,101],[.5,68,.33,94],[1,70,.29,106],[1.5,72,.32,95],[2,74,1.67,113,'arch'],
             [4,75,.84,112],[5,70,.53,103],[5.5,67,.35,94],[6,66,.86,107,'blue'],[7,63,.53,92],[7.5,60,.29,88]]);
    play(93,[[0,62,.53,110],[.5,65,.34,98],[1,70,.28,111],[1.5,74,.3,90],[2,77,.84,113,'lip'],
             [3,74,.51,94],[3.5,71,.32,96],[4,72,1.55,118,'scoop'],[6,69,.44,106],[6.5,65,.33,94],[7,63,.47,97],[7.5,60,.31,92]]);
    contour(t,7,[[at(63),112],[at(71),114],[at(78),107],[at(83),113],
      [at(87),110],[at(93),112],[at(94,3.9),108]],2);
    cc(t,7,at(103),98);
    for(const [b,d] of [[64,4],[68,3.5],[77,3.9],[80,4],[84,3.8],[91,4.2]]){
      const a=at(b);
      contour(t,11,[[a,121],[a+d*.4,104],[a+d*.9,126],[a+d,127]],5);
    }
  }

  function responses({sax,brass,bone,guitar,organ}){
    // Call-and-response in the gaps around the head. Trombone is a
    // separately articulated bottom voice, kept below the upper horns.
    const pair=(b,top,bottom,player=brass)=>{
      line(player,b,top);
      line(bone,b,top.map(([x,,d,v],i)=>[x,bottom[i],d*.93,v-6]),10);
    };
    pair(2,[[2.5,65,.32,78],[3,67,.51,86],[3.5,69,.28,74]],[51,53,57]);
    pair(4,[[2.5,63,.29,83],[3,60,.28,79],[3.5,57,.33,88]],[51,48,45]);
    line(guitar,8,[[1.5,58,.35,86],[2,61,.55,92,'blue'],[2.5,62,.35,91],[3,65,.42,97],[3.5,67,.32,87]]);
    pair(10,[[2.5,63,.32,87],[3,62,.49,86],[3.5,60,.29,88]],[55,53,51],sax);
    pair(12,[[2,57,.47,85],[2.5,60,.29,79],[3,63,.67,91]],[48,51,53],sax);
    pair(16,[[1,65,.53,83],[1.5,68,.3,87],[2,67,.51,82],[2.5,65,.24,74],[3,62,.48,86],[3.5,61,.32,77]],
      [58,60,58,57,53,52]);
    for(const [b,n,k,lo] of [[18,69,66,54],[20,71,67,55],[22,76,72,60],[24,69,65,53]]){
      pair(b,[[2.5,n,.33,84],[3,k,.48,91],[3.5,n,.28,78]],[lo,lo-3,lo],b<21?sax:brass);
    }
    for(const [b,p,d] of [[25,58,1.6],[26,60,.84],[27,60,1.6],[28,58,.86],[29,58,1.6],[30,60,.84]]){
      line(bone,b,[[0,p,d,82,'up']]);
    }
    pair(32,[[1,71,.33,95],[1.5,74,.31,82],[2,77,.39,92]],[59,62,65]);
    pair(34,[[0,65,.61,92],[1,63,.58,87],[2,61,.62,90],[3,65,.79,93]],[50,48,46,49]);

    // Instrumental frame of the verse (pp. 2 and 3).
    pair(35,[[0,74,.36,97],[.5,74,.76,90],[1.5,74,.28,91],[2,77,.51,103],[3,75,.7,95],
      [4,74,.61,103],[5,62,1.81,87]],[58,58,58,62,60,59,54],sax);
    line(brass,36,[[1,66,.45,78],[2,69,.42,86],[3,72,.28,90],[3.5,69,.25,82]]);
    line(sax,40,[[2,58,.41,87],[2.5,61,.33,81],[3,63,.71,94,'up']]);
    pair(43,[[2,69,.41,84],[3,70,.46,88],[3.5,74,.29,78],[4,72,.5,88],[4.5,70,.27,80],[5,67,1.37,93,'sing']],
      [54,55,58,57,55,51]);
    line(guitar,48,[[1.5,58,.33,83],[2,61,.55,91],[2.5,63,.29,96],[3,66,.8,99,'blue']]);
    line(guitar,51,[[2,62,.53,89],[2.5,65,.31,83],[3,67,.49,91],[3.5,69,.31,86],[4,70,1.4,102,'sing'],
      [5.5,65,.32,88],[6,62,.85,90],[7.5,60,.32,80]]);
    for(const b of [53,57]){
      pair(b,[[0,69,.53,93],[2,54,.35,81],[3,54,.33,77],[4,57,.57,88],[5,57,.47,84],[6,54,1.52,89]],
        [54,45,45,49,49,45],b===53?brass:sax);
      line(bone,b+2,[[0,48,.67,74],[1,50,.83,80],[2,51,.72,85],[3,55,.86,89]]);
    }
    pair(61,[[0,77,.35,97],[.5,77,.59,92],[1.5,77,.31,94],[2,80,.53,103],[3,78,.61,98],[4,77,1.25,108,'fall']],
      [53,53,53,56,54,53]);
    line(sax,61,[[0,65,.35,94],[.5,65,.69,88],[1.5,65,.31,91],[2,68,.53,102],[3,66,.61,96],[4,65,1.21,104,'fall']]);

    // Thin backing figures under the solo. Avoid doubling the picked line.
    for(const [b,key,low] of [[70,63,51],[74,69,51],[78,69,53],[86,63,51]]){
      pair(b,[[2,key,.39,75],[2.5,key,.29,63],[3,key,.48,79]],[low,low,low],sax);
    }
    for(const [b,notes] of [[79,[66,64,62]],[81,[67,65,62]],[83,[64,62,60]],[85,[63,60,58]]]){
      line(brass,b,[[0,notes[0],.69,77],[1.5,notes[1],.32,66],[2,notes[2],1.27,73]]);
    }
    for(const [b,top,mid,low] of [[87,74,65,58],[89,72,65,53],[91,72,68,53],[93,74,65,58]]){
      for(const [part,k,v] of [[brass,top,77],[sax,mid,81],[bone,low,82]]){
        line(part,b,[[0,k,.36,v],[1.5,k,.27,v-9],[2,k,.34,v-4]]);
      }
    }
    // One bar for the band, one for the drummer, four times.
    const hits=[
      [[70,74,77,74],[62,65,70,65],[53,58,62,58]],
      [[70,75,79,77],[63,67,70,67],[55,58,63,58]],
      [[69,72,74,77],[65,69,71,71],[53,57,59,62]],
      [[74,77,79,82],[65,70,71,74],[58,62,65,67]]
    ];
    for(const [j,voicing] of hits.entries()){
      for(const [k,part] of [brass,sax,bone].entries()){
        const [a,b,c,d]=voicing[k];
        line(part,95+2*j,[[0,a,.31,103],[.5,b,.31,88],[1.5,c,.8,108,'up'],[3,d,.4,108,'fall']],k*4);
      }
    }
    line(organ,102,[[0,57,.91,93],[0,63,.92,89],[0,67,.93,95]]);

    // The last refrain reverses the call and answer and adds brass harmony.
    for(const [b,who,hi,lo] of [[103,brass,70,58],[105,brass,72,60],[107,brass,74,58],
      [111,sax,62,53],[113,sax,65,52],[115,sax,62,53],[117,sax,65,53]]){
      pair(b,[[0,hi,.41,89],[2,hi,.31,83],[3.5,hi,.29,81]],[lo,lo,lo],who);
    }
    line(guitar,110,[[1.5,62,.28,89],[2,65,.33,93],[2.5,67,.34,97],[3,68,.88,102,'half']]);
    line(guitar,118,[[1,70,.49,104],[1.5,68,.33,87],[2,65,.5,91],[2.5,62,.33,90],[3,58,.76,102]]);
    for(const [i,n] of bridge.entries()){
      const tones=[[69,69],[68,69],[71,71],[69,59],[64,65],[66,64],[66,66],[69]][i];
      const lows=[[54,55],[56,54],[55,56],[53,50],[52,50],[51,52],[52,52],[51]][i];
      line(brass,119+i,n.map(([x,,d],j)=>[x,tones[j],d*.78,j?87:94]),3);
      line(bone,119+i,n.map(([x,,d],j)=>[x,lows[j],d*.76,j?85:91]),6);
    }
    const closing=[[50,55],[51,57],[53,52],[51,57],[50,55],[51,57,57,54],
      [50,50,51,53,56],[59,55,53],[52,52,51,53,57],[50]];
    for(const [i,bar] of refrain(true).slice(24).entries()){
      line(bone,127+i,bar.map(([x,,d],j)=>[x,closing[i][j],d*.78,j?89:96]),4);
    }
    line(guitar,136,[[0,65,1.41,105],[1.5,69,.28,89],[2,70,1.81,116,'sing']]);
    line(brass,136,[[1.8,81,.15,78],[2,82,1.15,112,'up']]);
  }

  function create(Project){
    const p=Project.create();
    p.title=title;p.key='Bb';p.bpm=178;
    p.tempos=[[9,180],[17,182],[25,180],[35,168],[45,170],[53,174],[61,178],
      [63,182],[71,184],[79,182],[87,186],[95,184],[103,182],[119,184],[127,186],
      [133,182],[134,178],[135,172],[135.5,166],[136,154],[136.5,136]]
      .map(([bar,bpm])=>({beat:at(bar),bpm}));
    p.sections=form.map(([b,name],i)=>({start:at(b),end:at(form[i+1]?.[0]||bars+1),name}));
    p.tracks=[];
    function part(name,patch,channel,level,volume,pan,send,extra={}){
      const t=Project.track(patch,p.tracks.length,{name,channel,level,pan,roomSend:send,...extra});
      cc(t,7,0,volume);p.tracks.push(t);
      return t;
    }
    const tone=(release,brightness=0,attack=0)=>({tone:{attack,release,brightness,resonance:0}});
    const band={
      sax:part('萨克斯','0:66',0,.98,111,-.10,.40,tone(123,-4,9)),
      brass:part('小号','0:56',1,.91,101,.26,.39,tone(116,-5,6)),
      guitar:part('主奏吉他',leadPatch,2,.90,102,.11,.32,{echoSend:.095,chorusSend:.15,...tone(151)}),
      keys:part('电钢琴','0:4',3,.71,88,-.38,.21,{chorusSend:.19}),
      bass:part('指弹贝斯','0:33',4,.80,97,0,.04,tone(82,-6)),
      kit:part('鼓组','128:0',9,.84,104,0,.14),
      chops:part('切音吉他','0:28',5,.79,93,.50,.16,tone(80)),
      organ:part('风琴','0:17',6,.79,99,.26,.29,{color:'#adcb70',chorusSend:.18,...tone(125,-2)}),
      bone:part('长号','0:57',7,.75,90,-.35,.32,{color:'#7fcbea',...tone(103,-4,6)})
    };
    melody(band);comp(band);bassPart(band.bass);drums(band.kit);
    solo(band.guitar);responses(band);
    for(const [b,n] of [[1,116],[5,123],[9,113],[13,121],[17,119],[21,118],[25,124],[29,125],
      [53,116],[57,120],[103,125],[107,127],[111,124],[115,120],[119,124],[123,120],[127,127],[131,127]]){
      for(const horn of [band.sax,band.brass]){
        const a=at(b);
        contour(horn,11,[[a,114],[a+4,n],[a+6.7,n-9],[a+10,114],[a+13,n],[a+15.87,103]]);
      }
    }
    contour(band.keys,7,[[at(33),88],[at(35),97],[at(45),85],[at(53),91],[at(63),87],
      [at(87),93],[at(95),89],[at(103),86],[at(135),97]],1);
    contour(band.organ,7,[[at(43),97],[at(45),115],[at(52,3),114],[at(53),90],[at(103),96]],2);
    const end=at(bars+1);
    for(const t of p.tracks){
      t.notes.sort((a,b)=>a.startTime-b.startTime||a.midiNote-b.midiNote);
      // Do not leave a bent string, closed expression pedal or active
      // modulation on a channel when a player starts a new take at the end.
      if(t===band.organ || t===band.keys || t===band.guitar || t===band.bass){
        contour(t,11,[[end-1.84,123],[end-.63,109],[end-.14,63],[end-.04,38]],7);
      }
      if(t.events.some(e=>e.type==='cc' && e.number===11))cc(t,11,end-1/p.ppq,127);
      t.events.sort(Project.events.compare);
      t.clips=p.sections.filter(c=>t.notes.some(n=>n.startTime>=c.start && n.startTime<c.end)
        || t.events.some(e=>e.beat>=c.start && e.beat<c.end)).map(c=>({...c}));
    }
    Project.events.compile(p);
    return p;
  }
  return {title,create,leadPatch,soloStart:at(soloBar),reprise:at(returnBar)};
})();
if(typeof module!=='undefined')module.exports=Rhythm;
