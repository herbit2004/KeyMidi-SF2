'use strict';
// Amy Beach · Gaelic Symphony, Op. 32 · II. Alla Siciliana.
// The transcription lives in gaelic-score.js. This is the performance:
// form, conductor, desks, expression and orchestra seating.
const {notation,meter,edges}=require('./gaelic-score');
const title='Gaelic Symphony · II. Alla Siciliana';
const ppq=960;
const tick=value=>Math.round(value*ppq)/ppq;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const order=[];
let end=0;
for(const [start,last,again] of [[0,55,false],[36,52,true],[56,213,false]]){
  for(let m=start;m<=last;m++){
    const len=meter(m);
    order.push({m,again,start:end,end:end+len/4,len});
    end+=len/4;
  }
}
function at(m,offset=0,again=false){
  if(m===214)return end;
  const item=order.find(x=>x.m===m && x.again===again);
  if(!item)throw Error('Unknown Gaelic measure '+m);
  return item.start+offset/4;
}
const form=[
  [0,'Alla Siciliana · Corno I'],[4,'Oboe solo'],[13,'Flauto e oboe'],
  [19,'Allegro vivace'],[36,'Pizzicato · I'],[43,'A · Piccolo'],[53,'Prima volta'],
  [36,'Pizzicato · II',true],[43,'A · Ripresa',true],[56,'Seconda volta'],
  [58,'B · Sempre staccato'],[66,'Arco'],[74,'C · Con fuoco'],
  [82,'Fortissimo'],[96,'D · Espressivo'],[108,'Corno inglese'],
  [120,'E · Piano'],[128,'Con fuoco'],[136,'Più dimin.'],
  [144,'F · Trillo'],[156,'Poco a poco più animato'],
  [168,'Tempo I · Con sordini'],[178,'G · Senza sordini'],
  [186,'Crescendo'],[188,'Clarinetti soli'],[190,'Sempre dim.'],
  [195,'Allegro vivace · Non legato'],[203,'Sempre pp']
];
// Input points are [printed bar, target, sixteenth in that bar].
// Interpolation takes place in the written score, so a second ending
// can have its own direction without stretching the repeated passage.
function shape(points){
  const knots=points.map(([m,v,offset=0])=>[edges[m]+offset,v]);
  if(knots.some(([x,v],i)=>!Number.isFinite(x+v)||i&&x<=knots[i-1][0]))throw Error('Unordered Gaelic curve');
  return x=>{
    if(x<=knots[0][0])return knots[0][1];
    if(x>=knots.at(-1)[0])return knots.at(-1)[1];
    let lo=0,hi=knots.length-1;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(knots[mid][0]<=x)lo=mid;else hi=mid;}
    const [a,v]=knots[lo],[b,w]=knots[hi],u=(x-a)/(b-a);
    return v+(w-v)*u;
  };
}
// The opening dotted quarter = 40 is quarter = 60. In the scherzo
// the beat is a quarter = 132. A fermata lengthens the interval already
// printed, leaving every note, marker and barline on the same MIDI grid.
const tempo=shape([
  [0,60],[1,60],[1,61,18],[2,62],[2,60,18],[3,60],[3,59,12],[4,58],
  [4,55,12],[4,54,18],[4,59,22],[5,60],[5,62,12],[6,60],[6,58,18],
  [6,60,22],[7,61],[7,62,12],[8,60],[8,58,18],[8,61,22],[9,62],
  [9,63,12],[10,62],[10,58,16],[10,60,22],[11,61],[12,60],
  [12,58,18],[12,62,22],[13,62],[13,64,12],[14,61],[14,60,6],
  [14,54,12],[14,47,16],[14,36,18],[14,32,20],[14,57,22],
  [15,60],[15,61,12],[16,59],[16,58,15],[17,57],[17,55,12],
  [17,49,18],[18,51],[18,54,12],[18,49,22],[19,132],
  [26,132],[31,135],[35,132],[36,132],[39,132],[43,135],[46,133],
  [49,132],[52,130],[53,132],[55,132],[56,131],[58,132],[64,134],
  [67,132],[71,133],[74,136],[78,132],[82,136],[86,133],[91,130],
  [96,132],[100,131],[103,132],[108,134],[112,132],[118,134],[120,132],
  [124,132],[128,136],[131,133],[136,132],[141,130],[144,132],[152,132],
  [156,132],[160,139],[164,146],[166,151],[166,151,6],[167,71],[167,71,6],
  [168,60],[169,59],[169,62,14],[170,61],[171,59],[171,61,12],[172,60],
  [172,62,12],[173,59],[173,58,18],[174,61],[175,60],[175,58,18],
  [176,60],[177,59],[177,57,18],[177,60,22],[178,60],[178,62,12],[179,59],
  [179,58,18],[180,62],[181,61],[181,59,18],[182,62],[182,64,12],
  [183,61],[183,58,18],[183,60,22],[184,61],[185,62],[186,63],
  [187,65],[187,63,18],[188,60],[188,58,6],[189,59],[190,57],
  [191,56],[192,55],[193,54],[194,53],[194,48,12],[194,41,16],[194,31,18],
  [194,29,22],[195,132],[199,132],[202,134],[204,132],[207,130],[210,132],
  [213,132],[213,72,2],[213,72,6]
]);
function conduct(p){
  const sections=form.map(([m,name,again])=>({start:at(m,0,again),name}));
  p.sections=sections.map(({start,name},i)=>({start,end:sections[i+1]?.start??end,name}));
  p.markers=sections.map(({start,name})=>({beat:start,text:name,type:6}));
  for(const [m,t,x=0] of [
    [14,'Poco rall.',12],[15,'A tempo · Dolce'],[17,'Rall.',18],
    [78,'Poco a poco cresc.'],[94,'Corno I solo',4],[100,'Clarinetto I solo'],
    [111,'Corno inglese solo',4],[167,'Fermata'],[174,'Senza cresc.'],
    [194,'Rall.',12],[213,'Fermata',4]
  ])p.markers.push({beat:at(m,x),text:t,type:7});
  p.markers.sort((a,b)=>a.beat-b.beat);
  // An explicit 1/8 pickup keeps the printed downbeat at beat 0.5 in
  // editors that have no anacrusis field. Only this first bar is shortened.
  p.beatsPerMeasure=1;p.denominator=8;
  p.meters=[1,19,168,195].map(m=>({beat:at(m),...(meter(m)===24?
    {beatsPerMeasure:12,denominator:8,clickClocks:36}:
    {beatsPerMeasure:2,denominator:4,clickClocks:24})}));
  let last;
  for(const {m,start,len,again} of order){
    const step=len===24 || m===213?2:4;
    for(let x=0;x<len;x+=step){
      const pulse=tempo(edges[m]+x);
      const bpm=Math.round(10*(pulse+(again&&m>=40&&m<52?.8:0)))/10;
      if(start+x===0)p.bpm=bpm;
      else if(last!==bpm)p.tempos.push({beat:start+x/4,bpm});
      last=bpm;
    }
  }
}
const folders={cor:'圆号',wood:'木管',string:'弦乐',perc:'打击乐'};
// Each engraved staff owns one independent channel. The two clarinet
// parts, for example, can play a dyad without affecting either bassoon.
// Slot 10 is GM percussion. Program and channel below are zero based.
// id, folder, channel, bank:program, name, colour, CC7, pan, tail in ms, CC91
const desks=[
  ['H','cor',0,'0:60','圆号 I · II','#f7ba62',100,52,246,34],
  ['H2','cor',7,'0:60','圆号 III · IV','#e5925c',92,55,216,30],
  ['Ob','wood',1,'0:68','双簧管','#65d9c2',108,69,235,29],
  ['Cl','wood',2,'0:71','降 B 单簧管','#75bffd',110,58,225,28],
  ['Fg','wood',3,'0:70','大管','#a9a9ff',114,74,210,25],
  ['Fl','wood',4,'0:73','长笛','#73d8ee',100,53,225,33],
  ['Eh','wood',5,'0:69','英国管','#67cc98',112,72,270,30],
  ['Pic','wood',6,'0:72','短笛','#99e8df',87,50,195,32],
  ['I','string',10,'0:48','第一小提琴','#f398af',122,42,216,28],
  ['II','string',11,'0:48','第二小提琴','#dba3ea',119,52,208,26],
  ['Va','string',12,'0:41','中提琴','#bc97ec',104,70,216,23],
  ['Vc','string',13,'0:42','大提琴','#ea9680',100,82,250,23],
  ['Db','string',14,'0:43','低音提琴','#eead76',103,77,305,19],
  ['Ti','perc',8,'0:47','定音鼓 · F G C','#c6d276',96,73,436,19],
  ['Tri','perc',9,'128:0','三角铁','#e7d991',119,81,518,24]
];
// Positions are in the source, including the first ending. The program
// is chased on the first sounding attack in each new technique. Thus
// repeats, seeks and the two different endings need no hard-coded reset.
const bowing={
  I:[[27,40],[35,45,6],[38,40,1],[55,45,6],[56,40],[89,45,6],[103,40,6],
    [145,45],[156,40],[168,48],[179,45,16],[182,48,4],[188,45,12],[194,40,12],[210,45,2]],
  II:[[21,45,4],[31,40,4],[38,45,2],[43,40],[63,45,2],[65,40,4],[89,45,6],[100,40,4],
    [145,45],[156,40],[168,48],[179,45,16],[182,48,4],[188,45,12],[194,40,6],[210,45,2]],
  Va:[[21,45,4],[32,41],[35,45,2],[43,41],[51,45,2],[60,41,6],[62,45,4],[66,41,2],
    [134,45],[135,41],[145,45],[152,41],[168,45,6],[176,41,18],[180,45,4],
    [182,41,4],[188,45,12],[193,41],[195,45,2],[199,41,2],[210,45,2]],
  Vc:[[21,45,4],[32,42,4],[35,45,2],[66,42,2],[81,45,4],[96,42],[120,45],[124,42,6],
    [134,45],[144,42],[153,45,4],[157,42,4],[168,45,6],[182,42,4],[188,45,12]],
  Db:[[27,45,2],[34,43,2],[35,45,4],[66,43,4],[81,45,6],[96,43],[112,45],[117,43],
    [120,45,4],[124,43,4],[134,45],[157,43,4],[170,45,6],[182,43,4],[188,45,12]]
};
function patch(part,base,pos){
  const change=bowing[part]?.findLast(([m,,x=0])=>pos>=edges[m]+x-1e-6);
  return change?'0:'+change[1]:base;
}

// Phrase peaks are anchored to the swells and accents in the engraving.
// The second statement of the scherzo starts a shade lighter, then gains
// weight into A. There is no random timing, detune or velocity process.
const dynamic=shape([
  [0,66],[1,66],[1,67,12],[2,72],[2,76,18],[3,81],[3,78,12],[4,71],
  [4,57,12],[4,50,20],[5,60],[5,64,12],[6,61],[6,57,20],[7,61],
  [7,71,12],[8,68],[8,61,16],[9,63],[9,76,12],[10,74],[10,66,14],
  [10,61,22],[11,64],[12,68],[12,60,10],[12,67,20],[13,78],
  [13,85,16],[14,89],[14,82,8],[14,71,16],[14,62,20],[14,54,22],
  [15,56],[15,62,12],[16,60],[16,65,10],[16,56,20],[17,56],
  [17,49,18],[18,52],[18,48,10],[18,54,22],[19,57],[19,49,4],
  [21,53],[25,56],[27,57],[29,67],[31,79],[32,82],[34,89],[35,92],
  [35,57,2],[36,55],[38,59],[40,71],[41,76],[42,86],[43,85],[46,86],
  [47,77],[49,64],[50,65],[51,57],[52,65],[53,50],[55,55],[56,51],
  [57,60],[58,70],[60,78],[62,57],[64,67],[66,76],[68,71],[69,79],
  [70,68],[72,79],[73,88],[74,92],[74,60,2],[75,58],[77,64],[78,68],
  [80,80],[81,85],[82,98],[84,95],[86,81],[87,78],[88,70],[89,61],
  [91,51],[92,56],[94,52],[96,61],[98,64],[100,72],[102,76],
  [104,68],[106,78],[107,72],[108,77],[109,83],[111,74],[112,62],
  [114,69],[116,74],[118,90],[119,83],[119,69,6],[120,62],[123,68],
  [124,70],[126,80],[128,98],[129,96],[130,89],[132,72],[134,59],
  [136,56],[138,51],[141,45],[143,45],[144,51],[145,52],[148,53],
  [150,56],[151,63],[152,59],[153,58],[155,67],[156,77],[158,78],
  [160,87],[161,85],[164,90],[166,101],[167,59],[168,61],[168,58,12],
  [169,62],[169,68,14],[170,75],[171,64],[172,60],[172,69,14],
  [173,64],[173,56,18],[174,60],[174,71,18],[175,77],[176,76],
  [177,70],[177,57,18],[178,57],[178,63,14],[179,56],[179,51,14],
  [180,61],[180,72,14],[181,77],[181,73,16],[182,77],[182,86,12],
  [183,79],[183,68,18],[184,74],[184,62,12],[185,65],[186,76],
  [187,89],[187,91,12],[188,94],[188,85,6],[189,81],[189,71,18],
  [190,74],[191,64],[192,57],[193,51],[194,51],[194,46,13],[194,51,22],
  [195,54],[196,51],[199,56],[202,60],[203,53],[205,52],[207,53],
  [209,56],[210,59],[211,55],[212,53],[213,55],[214,50]
]);
// Local breath and bow shapes act on CC11, including sustained notes.
// Values are relative to the ensemble, not new notes or timing offsets.
const line={
  H:shape([[0,5],[1,9],[1,6,10],[1,13,21],[2,12],[2,9,10],[2,4,21],
    [3,8],[3,11,8],[3,6,18],[4,5],[4,-4,12],[4,-10,20],[5,0],
    [13,2],[14,-3],[18,0],[43,-4],[88,-3],[92,0],[94,6,4],[95,10],
    [96,8],[97,12,4],[98,8],[99,14],[101,6],[102,10],[103,7],[104,-2],[108,0],
    [134,3],[135,8],[136,0],[167,0],[168,7],[168,12,17],[169,8],
    [169,-5,13],[170,0],[181,4],[183,1],[184,-3],[186,0],[203,6],[205,-7]]),
  Ob:shape([[0,0],[4,2,21],[5,8],[5,13,13],[6,7],[6,-3,18],[7,6],
    [7,12,14],[8,7],[8,2,18],[9,7],[9,10,13],[10,8],[10,1,18],
    [11,8],[11,11,14],[12,6],[12,0,19],[13,6],[14,2],[14,8,22],
    [15,12,12],[16,7],[16,-1,18],[17,6],[18,1],[18,-10,22],[19,0],
    [100,0],[104,7],[106,9],[108,5],[111,-4],[112,-7],[114,7],[116,1],
    [118,0],[168,0],[177,3,22],[178,7],[178,13,12],[179,6],[179,-2,16],
    [180,8],[180,11,14],[181,7],[182,4],[182,7,12],[183,-2,14],[184,7],
    [184,9,12],[185,4],[186,0],[188,0],[190,8,6],[191,4],[191,-2,16],
    [192,5],[193,1],[194,0],[194,-10,22],[195,0]]),
  Eh:shape([[110,0],[111,6],[112,8],[113,5],[114,12],[115,9],[116,-4],
    [120,4],[123,3],[127,0],[135,7],[138,-5],[170,0],[171,6,6],[172,8],
    [172,15,14],[173,6],[173,-3,18],[174,4],[174,11,17],[175,8],[176,11],
    [177,9],[177,1,18],[178,5],[179,1],[180,5],[182,2],[184,-2],[188,0],
    [190,8,6],[191,5],[192,1],[193,4],[194,-1],[194,-13,22],[195,0]]),
  Cl:shape([[0,-4],[5,-5],[13,-2],[18,1],[19,0],[98,0],[100,7],
    [101,11],[102,13],[103,6],[104,0],[106,9],[108,1],[111,0],[120,3],[124,0],
    [168,0],[169,4,4],[170,12],[170,6,12],[171,5],[171,-6,14],[172,0],
    [176,-3],[181,5],[183,0],[187,-3],[188,8,6],[189,4],[189,0,18],[190,-5],
    [191,0],[207,4],[209,0]]),
  Fl:shape([[0,0],[14,2],[17,0],[100,0],[107,7],[110,9],[111,-3],[114,0],
    [166,-3],[171,4,3],[171,14,15],[172,5],[172,-7,13],[173,0],[180,0],[183,-2],
    [184,-7],[187,1],[190,0],[209,9],[211,2],[213,-1]]),
  Fg:shape([[0,-3],[14,0],[30,0],[99,3],[101,0],[137,3],[138,11,4],
    [139,8],[140,3],[141,-3],[144,0],[171,0],[177,4],[178,0],[213,0]])
};
function foreground(id,m){
  switch(id){
    case 'H':return m<5||m>=94&&m<=104||m>=132&&m<=136||m===168||m===169||m>=203&&m<=205;
    case 'Ob':return m>=4&&m<19||m>=103&&m<=112||m>=114&&m<=116||
      m>=177&&m<=185||m>=190&&m<=195||m===201||m===202;
    case 'Eh':return m>=111&&m<=116||m>=120&&m<=123||m===136||m===137||
      m>=171&&m<=185||m>=190&&m<=195;
    case 'Cl':return m>=100&&m<=108||m===136||m===137||m===169||m===170||m===171||
      m===181||m===186||m===188||m===189||m===190||m===207||m===208;
    case 'Fg':return m>=138&&m<=141;
    case 'Fl':return m>=107&&m<=112||m===171||m===172||m===209||m===210;
    case 'I':return m===2||m===3||m>=27&&m<=35||m>=38&&m<=49||
      m>=62&&m<=73||m>=81&&m<=88||m>=103&&m<=118||m>=156&&m<=164;
    case 'II':return m===36||m===37||m>=58&&m<=61||m>=75&&m<=80||m>=100&&m<=104;
    default:return false;
  }
}
// Balance octave doublings where several desks share the high register.
// A second swell for the repeated A is led by the strings, with the
// piccolo supplying colour rather than another equally loud attack.
const tutti=shape([
  [33,0],[35,3],[35,0,2],[39,0],[41,1],[42,3],[43,5],[44,7],[45,4],[46,6],[47,2],[48,0],
  [71,0],[73,3],[74,2],[74,0,2],[80,0],[81,2],[82,14],[83,15],[84,11],[85,5],[87,0],
  [116,0],[118,4],[120,0],[125,0],[127,9],[128,11],[129,10],[131,0],
  [158,0],[161,4],[163,7],[165,6],[165,8,6],[166,17],[167,0],
  [181,0],[182,3],[183,1],[184,0],[186,1],[187,9],[188,8],[188,1,6],[189,0]
]);
// In the return at G the English horn and oboe are in dialogue over
// pizzicato. Phrase their held notes across each dotted pulse, letting
// the accompaniment show through between the answering swells.
const breath=shape([
  [178,0],[179,2],[179,0,18],[180,6],[180,12,5],[180,7,11],[180,9,17],[180,15,22],
  [181,14],[181,10,4],[181,17,8],[181,9,13],[181,16,19],[181,13,22],
  [182,10],[182,16,5],[182,8,11],[182,13,17],[182,16,22],
  [183,9],[183,15,5],[183,8,13],[183,16,20],[184,10],[184,7,6],[184,12,10],
  [184,6,15],[184,10,20],[185,7],[185,12,6],[185,4,13],[185,11,21],
  [186,6],[186,11,5],[186,8,9],[186,14,13],[186,7,20],
  [187,11],[187,15,5],[187,8,11],[187,13,16],[187,6,21],
  [188,9],[188,12,6],[188,7,10],[188,13,16],[188,15,20],
  [189,8],[189,13,6],[189,16,10],[189,7,14],[189,14,20],[190,5],[190,0,6]
]);
const windDepth={Ob:1,Eh:.89,Fl:1.12,Cl:1.08,Fg:.73};
function express(part,m,pos,again){
  const d=dynamic(pos),f=foreground(part,m);
  const extra=(line[part]?.(pos)??0)+(f?3:0)+(again&&m<41?-3:0);
  let trim=tutti(pos)+breath(pos)*(windDepth[part]??0);
  if(m>=41&&m<=47){
    const weight={Pic:1.52,Fl:1.12,I:.88,II:.44,Cl:.38}[part]??0;
    trim+=weight*(tutti(pos)+(again?1.5:0));
  }
  if(m>=179&&m<=183&&(part==='I'||part==='II'||part==='Va'))trim-=3;
  return clamp(Math.round(94+.43*(d-50)+extra-trim),72,124);
}
// Page 81. One continuous trill over eight bars. The violin section
// carries it. Save the solo samples' distinct attack for the run in m.27.
const firstTrill=e=>e.part==='I'&&e.style==='trill'&&e.m>=19&&e.m<27;
function trillBows(notes){
  // Relative duration of each turn under a single bow. Enter deliberately,
  // ease back for the pizzicato answers and accelerate into the run. Each
  // pair of measures lands on the conductor. No timing jitter in other parts.
  const turns=[
    [1.68,1.36,1.10,1,.90,.81,.78,.81,.86,.89,.88,.93],
    [1.24,1.16,1.09,1,.95,.95,.90,.85,.86,.87,.94,1.03],
    [1.02,.97,.91,.87,.84,.81,.86,.90,.99,1.08,1.19,1.25],
    [1.21,1.12,1.06,1,.94,.88,.85,.82,.78,.75,.80,.90]
  ];
  for(const [j,weights] of turns.entries()){
    const start=at(19+2*j),stop=at(21+2*j);
    const unit=(stop-start)/weights.reduce((a,b)=>a+b);
    let beat=start;
    for(const [i,weight] of weights.entries()){
      const k=2*(j*weights.length+i),c=notes[k],d=notes[k+1];
      const len=weight*unit,up=beat+len*(i===0?.56:.50);
      c.startTime=tick(beat);d.startTime=tick(up);
      // Let the next attack start speaking before lifting the old finger.
      // End the ornament cleanly before the new program and the B natural.
      c.endTime=tick(up+.056);
      d.endTime=tick(beat+len+(k===notes.length-2?-.025:.046));
      beat+=len;
    }
  }
}
const mutedBow=e=>e.style==='bow'&&(e.part==='I'||e.part==='II')&&e.m>=172&&e.m<178;
function velocity(e,pg,density){
  const {part,m,pos,at:x,d,art,style,again,n}=e;
  const slow=meter(m)===24,pulse=slow?6:4;
  const down=Math.abs(x)<1e-6,off=Math.abs(x/pulse-Math.round(x/pulse))>.001;
  const lead=foreground(part,m);
  const small=style==='grace'||style==='trill'||style==='bow';
  const weight=down?3:off?-2:1;
  let v=dynamic(pos)+weight+(lead?5:0)+(again?(m<41?-3:1):0);
  if(art==='>')v+=6;
  if(art==='!')v+=9;
  if(art==='_')v+=2;
  if(art==='.')v-=1;
  if(style==='grace')v-=12;
  if(style==='light')v-=3;
  if(firstTrill(e)){
    // Lean into each pair of bars, without accenting each successive C.
    const bow=Math.sin(Math.PI*(((m-19)%2)*8+x)/16);
    v+=-weight-5+4*bow+(n===62?2:0)+(m===19&&down?4:0);
  }else if(style==='trill')v+=Math.round(x*1.5)%2?-9:-5;
  if(mutedBow(e)){
    // Pp. 104–105. Keep the muted divisions soft under the English
    // horn. Trade bow pressure over pairs of dotted quarters.
    const hand=part==='II'?-1:1;
    v+=-weight-9+hand*2*Math.sin(Math.PI*x/6);
  }else if(style==='bow')v+=Math.floor(x)%2?-6:-3;
  if(!small&&d<=1)v-=2;
  if(pg==='0:48')v+=9;
  if(pg==='0:45')v+=n>=64?6:n<42?-6:0;
  if(part==='H'&&!lead)v-=6;
  if(part==='H2')v-=6;
  if(part==='Ob'&&n>=74)v-=4;
  if(part==='Fg'&&n<50)v+=3;
  if(part==='Ti')v+=style==='trill'?-9:-5;
  if(part==='Tri')v+=10;
  if(part==='Db'&&slow)v-=2;
  if(part==='I'||part==='II'){
    if(m>=168&&m<178)v-=m<174?10:6;
    if(n>=84)v-=4;
  }
  if((part==='Fl'||part==='Pic')&&n>=88)v-=5;
  if(m>=42&&m<=46&&n>=85)v-=part==='Pic'?5:3;
  if(m>=180&&m<=189&&windDepth[part])v-=2;
  if(m>=174&&m<=177&&(part==='I'||part==='II'||part==='Va'))v-=4;
  // Avoid a false accent when the two wind pairs, four horns and divisi
  // arrive together. Solo entries and sparse answers retain their weight.
  if(density>7)v-=Math.min(8,(density-7)*.56)*(lead?.6:1);
  return clamp(Math.round(v),37,111);
}

// Compute releases in seconds so a breath before a cadence stays short
// even at a fermata. We keep the score attack on its exact PPQ tick.
function release(clock,e,pg,next){
  const {part,m,d,art,style,on}=e;
  const stop=tick(on+d/4),start=clock.seconds(on),length=clock.seconds(stop)-start;
  const connected=next&&Math.abs(next.on-stop)<.5/ppq;
  const lead=foreground(part,m),slow=meter(m)===24;
  let held;
  if(pg==='0:45')held=Math.min(length*.85,part==='Db'||part==='Vc'?.36:.27);
  else if(part==='Ti'||part==='Tri')held=Math.min(.29,length*.87);
  else if(style==='trill'||style==='grace')held=length*.92;
  else if(mutedBow(e)&&connected&&mutedBow(next))held=length*.98;
  else if(style==='bow')held=length*.85;
  else if(art==='.')held=length*(slow?.57:.54);
  else if(art==='!')held=Math.min(length*.78,.27);
  else if(art==='_')held=length*.94;
  else if(style==='light')held=length*.75;
  else if(slow&&d>=2){
    if(connected){
      const breath=lead?.015:.032;
      held=length-Math.min(breath,length*.085);
    }else held=length-Math.min(lead?.087:.118,length*.17);
  }else if(slow)held=length*.91;
  else if(lead&&connected)held=length*.96;
  else if(d>=4)held=length-Math.min(.063,length*.12);
  else held=length*(connected?.84:.74);
  if(m===166||m>=211)held=Math.min(held,.13);
  return Math.min(stop,Math.max(on+1/ppq,tick(clock.beat(start+held))));
}
function color(part,m){
  if((part==='I'||part==='II')&&m>=168&&m<178)return 47;
  if(m>=41&&m<=47){
    const shade={Pic:47,Fl:53,I:54,II:58,Cl:58}[part];
    if(shade)return shade;
  }
  if(m>=180&&m<=190&&windDepth[part])return part==='Fl'?54:58;
  if(part==='Pic')return 55;
  if(part==='Fl'&&m>=161&&m<=172)return 56;
  if(part==='H'||part==='H2')return m>=168&&m<178?57:61;
  return m>=166&&m<178?59:64;
}
function gain(part,cc7,pg){
  if(pg==='0:40')return part==='I'?100:98;
  if(pg==='0:45')return part==='I'||part==='II'?114:104;
  return cc7;
}
function perform(p,Project){
  const written=notation(),byBar=new Map(),layers=new Map(),parts=new Map();
  for(const n of written){
    if(!byBar.has(n.m))byBar.set(n.m,[]);
    byBar.get(n.m).push(n);
  }
  for(const {m,start,again} of order){
    for(const e of byBar.get(m)||[]){
      const on=tick(start+e.at/4);
      layers.set(on,(layers.get(on)||0)+1);
      if(!parts.has(e.part))parts.set(e.part,[]);
      parts.get(e.part).push({...e,on,again});
    }
  }
  const clock=Project.clock(p);
  for(const [id,group,channel,base,name,ink,cc7,pan,tail,room] of desks){
    const data=parts.get(id).sort((a,b)=>a.on-b.on||a.n-b.n);
    const track=Project.track(base,p.tracks.length,{
      name,channel,color:ink,folder:'beach-'+group,
      clefs:[id==='Va'?'C':id==='Tri'?'percussion':['Fg','Db','Vc','Ti'].includes(id)?'F':'G'],
      tone:{attack:0,release:tail,brightness:0,resonance:0}
    });
    p.tracks.push(track);
    const {events,notes}=track;
    const sent=new Map();
    function cc(b,number,value){
      if(sent.get(number)===value)return;
      events.push({type:'cc',beat:tick(b),number,value});
      sent.set(number,value);
    }
    cc(0,7,cc7);cc(0,10,pan);cc(0,91,room);
    cc(0,74,color(id,0));
    let pg=base,k=0;
    for(let i=0;i<data.length;i++){
      const e=data[i],{m,on,n,pos,art,style}=e;
      if(k<=i){
        k=i+1;
        while(k<data.length&&data[k].on===on)k++;
      }
      const desired=patch(id,base,pos);
      if(pg!==desired){
        pg=desired;
        events.push({type:'program',beat:on,value:Number(pg.split(':')[1])});
        cc(on,7,gain(id,cc7,pg));
      }
      cc(on,74,color(id,m));
      const note={midiNote:n,startTime:on,endTime:release(clock,e,pg,data[k]),velocity:velocity(e,pg,layers.get(on))};
      if(art||style==='grace'){
        const flag=style==='grace'?'grace':art==='.'?'staccato':art==='_'?'tenuto':'accent';
        note.notation={[flag]:true};
      }
      notes.push(note);
    }
    if(id==='I')trillBows(notes.filter((_,i)=>firstTrill(data[i])));
    // Emit expression only inside sounding passages. Re-entering a
    // phrase restores its current level immediately, also on a repeat.
    let index=0,until=-1;
    for(const {m,start,len,again} of order){
      const step=len===24?1:2;
      for(let x=0;x<len;x+=step){
        const b=start+x/4;
        while(index<notes.length&&notes[index].startTime<b+step/4){
          until=Math.max(until,notes[index++].endTime);
        }
        if(until<=b)continue;
        const value=express(id,m,edges[m]+x,again);
        cc(b,11,value);
      }
    }
    events.sort(Project.events.compare);
    track.clips=p.sections.filter(s=>notes.some(n=>n.startTime>=s.start&&n.startTime<s.end)).map(s=>({...s}));
  }
}
function create(Project){
  const p={...Project.create(),title,key:'F',ppq,midiEnd:end,tracks:[],
    folders:Object.entries(folders).map(([id,name])=>({id:'beach-'+id,name,level:1,mute:false,solo:false}))};
  conduct(p);
  perform(p,Project);
  Project.events.compile(p);
  return require('../tools/ensemble-mix.cjs')('gaelic',p);
}
module.exports={fx:require('../tools/ensemble-mix.cjs').hall('gaelic'),title,create,at,order};
