'use strict';

// Georges Bizet, Carmen, no. 5. Choudens, 1875, A.C. 3082, pp. 49–59.
// Cross-checked against The University Society, 1910, pp. 976–980
// (IMSLP #13991). Use the longer 1875 form, including the choral repeat
// of the refrain and Carmen's second cadence in each stanza. The seating,
// distribution, embellishment, articulation and tempo map are for this chamber reading.
const score=require('../tools/phrasing.cjs');
const title='Habanera';
const form=[
  [1,'大提琴序奏'],[4,'单簧管独唱'],[12,'半音下行'],[20,'弦乐应答'],
  [28,'大调副歌'],[37,'两次警告'],[44,'木管复唱'],[53,'华彩与停顿'],
  [60,'弦乐间奏'],[64,'小提琴独唱'],[72,'木管接句'],[80,'高声部应答'],
  [88,'副歌再现'],[97,'双簧管回声'],[104,'全奏复唱'],[113,'最后的警告']
];
// Choudens marks quarter = 72. Start there and take both fermatas.
// The four-note pulse belongs to the whole group. Let the tempo follow
// a complete four-bar thought or an actual fermata. A change of player
// or the next bar alone is no reason to push or pull a note.
const tempos=[
  [6,74],[7,75],[8,72],[10,75],[11,72,4],[12,70],[13,73],[15,75],[16,72],
  [17,74],[19,70],[19,64,5],[20,72],[22,74],[25,76],[27,72,4],
  [28,73],[30,75],[32,73],[34,76],[36,72],[37,75],[40,72],[41,74],
  [43,68],[43,56,3],[43,38,5],[43,61,7],[44,76],[47,78],[48,75],[50,78],
  [52,73],[53,75],[56,72],[57,75],[59,69],[59,41,4],[59,64,6],
  [60,73],[63,68,4],[64,72],[66,76],[68,74],[70,77],[72,72],[73,75],
  [75,77],[76,74],[78,76],[79,70,4],[79,65,6],[80,75],[82,77],[85,78],
  [87,73,4],[88,75],[90,77],[92,75],[94,78],[96,74],[97,77],[100,73],
  [101,76],[103,67],[103,52,3],[103,34,5],[103,60,7],[104,78],[107,80],
  [108,77],[110,79],[112,75],[113,78],[116,75],[117,78],[119,70],
  [119,37,4],[119,59,6],[120,62],[120,48,3],[120,42,5]
];

// Durations here are sixteenths. A change of bow, breath or tongue
// affects the release. All players share the same written attacks.
function player({note,envelope},t){
  const bow=t.channel===1;
  return (b,rows,trim=0,octave=0)=>{
    rows.forEach(([on,k,len,v,art],i)=>{
      const next=rows[i+1];
      const link=art==='legato',short=art==='short',long=len>=3;
      const repeat=next&&next[1]===k&&len<2;
      const gap=short?.36*len:link?.045:long?.36:len<1?.08:
        repeat?(i===1?.34:i===2?.14:.22):len===1?.12:.19;
      const d=Math.max(.25,len-gap),weight=v+trim;
      const before=t.notes.at(-1),n=note(t,b,on,k+octave,d,weight);
      n.release=short?62:link?30:Math.round(25+weight*.28);
      if(long){
        const crest=bow?.62:.39;
        envelope(t,11,b,[[on,102],[on+d*.2,114],[on+d*crest,124],
          [on+d*.77,112],[on+d,link?103:77],[on+d+.025,127]]);
        envelope(t,1,b,[[on,0],[on+d*.31,0],[on+d*.7,bow?27:16],[on+d,0]]);
      }else if(!short&&len>=1.25&&t.channel<4){
        const lean=link||art==='lean';
        // Swell inside the slur and lift gently before a repeated note.
        envelope(t,11,b,[[on,lean?102:114],[on+d*(bow?.57:.34),126],
          [on+d,link?109:repeat?79:91],[on+d+.025,127]]);
      }
      if(art==='lean' || art==='port'){
        const amount=art==='port'?-880:-380;
        envelope(t,null,b,[[on,amount],[on+d*.13,-105],[on+d*.25,48],[on+d*.36,0]]);
      }else if(bow && before && before.endTime<=n.startTime && before.endTime>n.startTime-.12 && before.midiNote!==n.midiNote && len>1){
        // A finger change on a single bow, smaller than a quarter tone.
        const dy=before.midiNote-n.midiNote;
        const lift=Math.sign(dy)*Math.min(480,105+Math.abs(dy)*65);
        envelope(t,null,b,[[on,lift],[on+d*.16,lift*.26],[on+d*.32,0]]);
      }
    });
  };
}

// The low D never leaves the first beat. The upper pair changes strings
// at each shift of harmony. In the answering tutti the bassoon takes the
// long D or E from the chorus while the cello keeps the dance in motion.
function ground({note,envelope,cc},cello,hair){
  // Four weights, three bow lengths. The middle pickup stays slurred
  // into the F or G. Release the last A early where the singer breathes.
  //                D    top   end    D  A  F  A
  const strokes={
    open:        [1.92,1.52,1.11,   79,59,73,61],
    lift:        [1.44,1.70, .82,   69,56,77,54],
    breath:      [2.12,1.15, .64,   74,51,64,48],
    anchor:      [1.71,1.37,1.16,   78,55,70,59],
    under:       [1.47,1.65, .89,   70,52,68,52],
    urge:        [1.25,1.24,1.41,   73,58,77,65],
    lean:        [2.02,1.74, .78,   77,60,75,52],
    release:     [1.57,1.01, .69,   69,54,65,50],
    call:        [1.98,1.22,1.15,   84,63,75,69],
    bounce:      [1.24,1.41, .85,   76,56,81,56],
    gather:      [1.53,1.18,1.58,   77,62,78,68]
  };
  // D, then one slur across the strings, then a separate up-bow. Do not
  // re-accent the middle of the slur or add pitch slides to open D and A.
  const verse=['under','anchor','lift','urge','lean','under','gather','breath'];
  const reply=['anchor','lift','urge','release','lean','under','gather','breath'];
  const chorus=['under','anchor','lift','urge','lean','under','bounce','gather','call'];
  const warning=['release','bounce','gather','call','under','urge'];
  const parts=['open','lift','breath',...verse,...reply,...reply,...chorus,...warning,
    'stop',...chorus,...warning,'stop','call'];
  const bridge=['bounce','under','breath'];
  const arc=[
    124,118,113,109,114,117,120,111,116,119,111,112,116,119,123,114,116,119,106,
    116,115,117,112,117,120,123,110,111,115,119,121,111,118,114,119,125,104,114,117,
    123,109,115,123,114,118,122,124,116,118,121,122,126,108,114,117,122,112,118,125,120
  ];
  const bow=(b,start,d,key,v,energy,colour,kind)=>{
    const n=note(cello,b,start,key,d,v);
    const join=kind==='join',up=kind==='up',low=kind==='root';
    n.release=join?27:up?43:low?58:36;
    const peak=join?energy-9:up?energy-5:energy;
    const crest=join?.82:up?.28:low?.18:.52;
    envelope(cello,11,b,[
      [start,peak-(join?23:up?11:low?6:21)],[start+crest*d,peak],
      [start+(join?.87:low?.53:.75)*d,peak-(join?0:low?11:14)],[start+d,peak-(join?3:up?35:low?55:49)]
    ]);
    // Let the pressure crest move forward on the down-bow. The
    // stopped note sings inside the stroke, then darkens at the lift.
    cc(cello,74,b,start,colour+(low?5:join?-2:-4));
    if(!join){
      cc(cello,74,b,start+d*crest,colour+(low?-3:up?1:7));
      cc(cello,74,b,start+d*.80,colour-(low?12:8));
    }
    // The small GM cello sustains a single cycle on the A and F.
    // Bring in the longer grain of a bowed section at the heel of the
    // bow. Under the singer the cello takes the pickups alone.
    // This layer has its own GM channel, including on SMF export.
    const exposed=b<=3||b>=60&&b<=63||b===120;
    if(exposed||low||kind==='top'||join&&v>=65){
      const length=low?Math.min(d*.82,1.7):join?d*.77:d*.88;
      const weight=Math.round((v+(join?-5:up?-6:low?0:-5))*energy/124);
      const layer=note(hair,b,start,key,length,weight);
      layer.release=low?49:31;
    }
    if(kind==='top'&&d>1.6){
      envelope(cello,1,b,[[start+d*.29,0],[start+d*.62,12],[start+d,0]]);
    }
  };
  for(let bar=1;bar<=120;bar++){
    const second=bar>60,b=second?bar-60:bar;
    const major=bar>=20&&bar<=63||bar>=80;
    const sub=major?[24,25,26,32,33,34,40,41,42,48,49,50,56,57,58].includes(b):
      [8,9,10,16,17,18].includes(b);
    const lower=sub?(major?47:46):45;
    const dominant=major?[27,35,51].includes(b):[11,19].includes(b);
    const upper=sub||dominant?55:major?54:53;
    const energy=arc[b-1],tutti=b>=44&&b<=59;
    if(bar===120){
      bow(bar,0,1.32,50,93,125,66,'root');
      bow(bar,3,.88,38,71,118,57,'join');
      bow(bar,4,1.86,50,98,127,68,'root');
      continue;
    }
    const stroke=second&&b<=3?bridge[b-1]:parts[b-1];
    if(stroke==='stop'){
      bow(bar,0,b===43?1.53:5.51,38,b===43?83:89,energy,61,'root');
      continue;
    }
    const [d,top,end,root,a,f,lift]=strokes[stroke];
    const shade=tutti?5:second&&b<20?-2:second?2:0;
    const weight=tutti?65:stroke==='breath'?56:stroke==='under'?58:62;
    bow(bar,0,d+(second?-.02:.14),38,root+shade,energy,weight,'root');
    bow(bar,3,.975,lower,a+shade,energy,weight-5,'join');
    bow(bar,4,top+(second?.17:.11),upper,f+shade,energy,weight-1,'top');
    bow(bar,6,end-(second?.08:0),lower,lift+shade,energy,weight-4,'up');
  }
  cc(cello,74,120,7.5,64);
}

// The strings damp the chords before the next wind consonant. In the
// minor verse, the three pairs below trace the inner parts of the vocal
// score without doubling the solo's chromatic top line.
function pizzicato({note},pizz){
  return (b,x,keys,v,d=1.13)=>{
    keys.forEach((k,i)=>{
      const lift=x===6,lean=x===4;
      const length=lift?d-.28:lean?d-.08:d+.09;
      note(pizz,b,x,k,length,v-(lift?4:0)-(i===0?0:2));
    });
  };
}
function verse(start,lead,other,pl,second){
  const triplet=4/3;
  for(let j=0;j<4;j++){
    const b=start+4*j,answer=j%2;
    const sing=j===2?other:lead;
    const rise=(second?[0,5,8,4]:[-4,2,5,0])[j];
    const under=answer?[62,64]:[62,65];
    if(j){
      // Choudens pp. 49, 50 and 55. Only the first E4 (8, 68) has
      // an eighth rest after it. The later E4 and D4 fill beat one.
      const release=j===3?other:lead;
      release(b,[[0,answer?64:62,j===1?2:4,79,answer?'lean':'port']]);
      pl(b,0,answer?[58,62]:[53,57],62);
    }
    sing(b,[[4,74,2,83,'lean'],[6,73,2,76,'legato']],rise);
    sing(b+1,[[0,72,triplet,81],[triplet,72,triplet,70],[2*triplet,72,triplet,78],
      [4,71,2,80,'legato'],[6,70,2,74,'legato']],rise);
    // Tie the eighth to its sixteenth in 6 and 66. Elsewhere the
    // two tied sixteenths leave a sixteenth rest before the next A.
    sing(b+2,[[0,69,j===0?3:2,85,'legato'],[3,69,1,70],
      [4,answer?67:68,2,78,'legato'],[6,answer?65:67,2,74,'legato']],rise);
    // A sixteenth triplet followed by two straight sixteenths.
    // F–G–F resolves through E, E–F–E through D.
    const [k,above,below]=answer?[64,65,62]:[65,67,64];
    sing(b+3,[[0,k,2/3,80,'legato'],[2/3,above,2/3,74,'legato'],
      [4/3,k,2/3,70,'legato'],[2,below,1,75,'legato'],[3,k,1,70,'legato'],
      [4,above,2,77],[6,k,2,71,'legato']],rise);
    const v=63+Math.floor(rise*.7);
    for(const x of [4,6])pl(b,x,under,v-(x===6?5:0));
    for(const x of [0,4,6])pl(b+1,x,under,v-(x===0?0:x===4?3:7));
    pl(b+2,0,under,v+1);
    for(const x of [4,6])pl(b+2,x,answer?[58,62]:[57,62],v-4);
    for(const x of [0,4,6])pl(b+3,x,answer?[55,61]:[57,62],v-(x?6:1));
  }
}

// pp leggiero in the 1875 chorus. Place the upper echo away from the
// held solo calls. The second pair of calls grows to E5, then falls away.
function calls(b,solo,echo,inner,pl,second){
  const r=4/3;
  solo(b,[[0,62,6,80,'lean']]);
  const notes=[66,69,74,71,64,76,69,74];
  notes.forEach((k,i)=>solo(b+i+1,[[i%2?0:4,k,i===7?2:i%2?6:4,
    [81,89,85,88,83,96,82,87][i],i%2?'lean':'port']]));
  for(let j=0;j<2;j++){
    const a=b+4*j,trim=j?1:-3;
    echo(a,[[4,74,2,69],[6,73,2,64]],trim,12);
    echo(a+1,[[0,72,r,66],[r,72,r,60],[2*r,72,r,63],[4,71,2,68],[6,70,2,60]],trim,12);
    echo(a+2,[[0,69,2,71],[3,69,1,61],[4,j?67:68,2,66],[6,j?66:67,2,62]],trim,12);
    const k=j?64:66;
    echo(a+3,[[0,k,2,65,'legato'],[2,k-2,1,59,'legato'],[3,k,1,62,'legato'],
      [4,k+(j?2:1),2,66],[6,k,2,61]],trim,12);
    inner(a,[[4,j?62:59,2,64],[6,j?62:59,2,58]],trim);
    inner(a+1,[[0,j?62:59,3,63],[4,j?59:57,2,61],[6,j?59:55,2,59]],trim);
    inner(a+2,[[0,j?57:54,3,66],[4,j?55:52,3,59]],trim);
    inner(a+3,[[0,j?55:54,2,65],[2,j?54:52,2,60],[4,j?55:54,3,63]],trim);
    const chord=j?[59,62,67]:[57,62,66];
    pl(a,0,j?[55,59,64]:[54,62],66);
    for(const x of [4,6])pl(a,x,chord,62);
    for(const x of [0,4,6])pl(a+1,x,chord,62);
    pl(a+2,0,chord,65);
    pl(a+2,4,j?[57,61,64]:[57,62,66],61);
    for(const x of [0,4,6])pl(a+3,x,j?[55,61,64]:[57,62,66],61);
  }
  echo(b+8,[[0,62,1.9,74]],second?1:-3,12);
}

// A written solo and a choral answer have the same outline. Their
// upbeats differ and the latter carries a separate tenor and bass line.
function refrain(b,solo,pl,octave,trim){
  const sing=(i,rows)=>solo(b+i,rows,trim,octave);
  sing(0,[[3,69,1,72],[4,62,2,84],[6,64,2,74]]);
  sing(1,[[0,66,3,82],[3,69,1,73],[4,66,2,78],[6,64,2,70]]);
  sing(2,[[0,62,3,83],[3,64,1,69],[4,66,2,74],[6,67,2,78]]);
  sing(3,[[0,69,1,82],[1,69,1,73],[2,69,1,77],[3,69,1,70],[4,71,2,87],[6,69,2,75]]);
  sing(4,[[0,67,2,81],[3,71,1,72],[4,64,2,80],[6,66,2,74]]);
  sing(5,[[0,67,3,82],[3,71,1,77],[4,67,2,83],[6,66,2,75]]);
  sing(6,[[0,64,3,84,'legato'],[3,66,1,77,'legato'],[4,67,1,80],[6,69,2,79]]);
  sing(7,[[0,71,1,84],[1,71,1,76],[2,71,1,80],[3,71,1,73],[4,73,2,91],[6,71,2,80]]);
  sing(8,[[0,69,octave?1.9:6,89,'lean']]);
  const a=[62,66],g=[64,67],h=[66,69],v=65+Math.round(trim*.55);
  const shapes=[
    [[57,66],[62],[57,64]],[[62,66],a,[57,64]],[[54,62],a,g],
    [h,[67,71],h],[g,[64],[57,66]],[g,g,[57,66]],[[55,64],g,h],[g,h,g],[a]
  ];
  for(const [i,row] of shapes.entries())row.forEach((keys,j)=>{
    if(i===0 && !j && octave)return;
    pl(b+i,[0,4,6][j],keys,v-(j===0?0:j===1?4:7));
  });
}
function warning(b,upper,lower,reed,pl,trim){
  const reply=b%60===40 || b%60===56;
  const parts=reply?[[83,88,90,91],[71,67,71,76],[59,64,66,67]]:
    [[81,86,88,90],[69,66,69,74],[57,62,64,66]];
  for(const [i,sing] of [upper,lower,reed].entries()){
    const keys=parts[i];
    const v=trim-[1,2,5][i];
    sing(b,[[3,keys[0],1,81,'legato'],[4,keys[1],2,93,'short'],[6,keys[2],2,87,'short']],v);
    sing(b+1,[[0,keys[3],1.9,98,'short']],v);
  }
  pl(b,4,reply?[64,71]:[62,69],80);pl(b,6,reply?[66,74]:[64,73],78);
  pl(b+1,0,reply?[67,71,76]:[66,69,74],85);
}
function answer(b,solo,pl,varied,second){
  const sing=(i,rows)=>solo(b+i,rows,(second?3:0)+(varied?3:0));
  sing(0,[[3,69,1,72],[4,66,2,77],[6,64,2,72]]);
  sing(1,[[0,62,3,81],[3,64,1,68],[4,66,2,75],[6,67,2,78]]);
  sing(2,[[0,69,1,83],[1,69,1,73],[2,69,1,77],[3,69,1,75],[4,74,2,90],
    ...(varied?[[6,73,2/3,76,'legato'],[6+2/3,74,2/3,73,'legato'],[7+1/3,73,2/3,70,'legato']]:[[6,73,2,76]])]);
  sing(3,varied?[[0,67,6,90,'lean']]:[[0,69,.5,68,'legato'],[.5,67,5.5,87,'lean']]);
  sing(4,[[3,71,1,73],[4,67,2,79],[6,66,2,72]]);
  sing(5,[[0,64,2,81],[2,66,1,73],[4,67,2,84],[6,69,2,88]]);
  sing(6,varied?[[0,73,1,94,'legato'],[1,71,1,84,'legato'],[2,68,1,80],[3,69,1,84],
    [4,78,2,101,'lean'],[6,76,2/3,83,'legato'],[6+2/3,78,2/3,85,'legato'],[7+1/3,76,2/3,78,'legato']]:
    [[0,73,4/3,91],[4/3,71,4/3,83],[8/3,69,4/3,77],[4,67,1,84,'legato'],
      [5,69,.5,77,'legato'],[5.5,66,1.5,87],[7,64,1,76]]);
  sing(7,[[0,varied?74:62,varied&&!second?9.6:5.8,varied?99:85,'lean']]);
  const chords=[
    [null,[62,66],[57,64]],[[54,62],[62,66],[64,67]],[[66,69],[67,71],[66,69]],
    [[64,67]],[null,[64,67],[57,66]],[[55,64],[64,67],[66,69]],[[62,66,69]]
  ];
  for(const [i,row] of chords.entries())row.forEach((keys,j)=>{
    if(keys)pl(b+i,[0,4,6][j],keys,(i===6?78:64)+(varied?3:0)-j*2);
  });
}
function choir(b,tenor,bass){
  const phrases=[
    [[3,69,1,68],[4,66,2,75],[6,69,2,68]],
    [[0,74,3,73],[3,76,1,69],[4,74,2,70],[6,69,2,62]],
    [[0,66,3,67],[3,69,1,61],[4,71,2,71],[6,73,2,72]],
    [[0,74,1,73],[1,74,1,62],[2,74,1,67],[3,74,1,61],[4,76,2,77],[6,74,2,67]],
    [[0,73,2,72],[3,71,1,61],[4,67,2,68],[6,71,2,64]],
    [[0,73,3,72],[3,76,1,63],[4,73,2,69],[6,71,2,66]],
    [[0,67,3,67,'legato'],[3,71,1,64],[4,73,1,72],[6,74,2,71]],
    [[0,76,1,75],[1,76,1,66],[2,76,1,68],[3,76,1,65],[4,78,2,80],[6,76,2,71]],
    [[0,74,2,77]]
  ];
  phrases.forEach((row,i)=>tenor(b+i,row,-3,b===44?0:-12));
  for(const i of [1,2,3,4,5,6,7,8]){
    const k=i<4 || i===8?50:52;
    bass(b+i,i===3?[[0,k,3.7,69],[4,k,3.5,65]]:[[0,k,i===8?1.9:i===4?5.6:7.5,68]]);
  }
}
function create(Project){
  const writer=score(Project,{title,bars:120,form,bpm:72,tempos,key:'Dm',meter:[2,4]});
  const {part}=writer;
  const tone=(color,attack,release,brightness)=>({color,tone:{attack,release,brightness,resonance:0}});
  const clarinet=part('单簧管','0:71',0,1,103,57,.24,tone('#eda968',30,202,-11));
  const violin=part('小提琴','0:40',1,.96,96,45,.24,tone('#ee85ab',36,202,-15));
  const flute=part('长笛','0:73',2,.95,98,75,.26,tone('#73cfc4',13,114,-7));
  const oboe=part('双簧管','0:68',3,.96,102,70,.23,tone('#afa3ed',6,103,-4));
  const bassoon=part('巴松管','0:70',4,.99,101,78,.18,tone('#c2cd75',7,112,-4));
  const pizz=part('弦乐拨奏','0:45',5,.96,83,52,.16,tone('#7baaf0',0,148,-2));
  const cello=part('大提琴','0:42',6,.99,94,66,.22,tone('#d89377',43,337,-2));
  const hair=part('低弦轻弓','0:44',7,.99,75,60,.20,tone('#c5a17a',3,196,2));
  for(const [bar,level] of [[4,51],[20,54],[28,50],[44,55],[60,64],[64,48],[80,51],[88,49],[104,57],[119,66]]){
    writer.cc(hair,7,bar,0,level);
  }
  for(const [bar,level] of [[4,76],[20,75],[28,76],[44,74],[60,79],[64,77],[80,75],[88,76],[104,74],[119,83]]){
    writer.cc(cello,7,bar,0,level);
  }
  // The chorus marked pp leggiero sits behind the sustained calls on
  // p. 50. Give the second answer more weight, then restore the headroom
  // for the refrain. Keep changes in CC7 so SMF playback follows the arc.
  for(const [t,points] of [
    [violin,[[20,77],[24,82],[27,87],[29,96],[44,91],[53,96]]],
    [flute,[[80,81],[84,85],[87,90],[89,98],[104,94],[113,98]]]
  ])for(const [bar,value] of points)writer.cc(t,7,bar,0,value);
  const [cl,vn,fl,ob,bs]=[clarinet,violin,flute,oboe,bassoon].map(t=>player(writer,t));
  const pl=pizzicato(writer,pizz);
  ground(writer,cello,hair);
  for(const shift of [0,60]){
    const second=shift===60,solo=second?vn:cl,partner=second?cl:vn;
    verse(4+shift,solo,second?ob:vn,pl,second);
    calls(20+shift,solo,second?fl:vn,bs,pl,second);
    refrain(28+shift,solo,pl,0,second?3:0);
    answer(37+shift,solo,pl,false,second);
    refrain(44+shift,second?fl:vn,pl,12,second?1:-2);
    choir(44+shift,second?cl:ob,bs);
    answer(53+shift,solo,pl,true,second);
    for(const i of [36,40,52,56]){
      warning(i+shift,fl,second?ob:partner,bs,pl,(second?1:-2)+(i>50?2:0));
    }
    partner(59+shift,[[0,57,5.55,78,'lean']]);
    ob(59+shift,[[0,66,5.55,73,'lean']]);
    bs(59+shift,[[0,50,5.55,74]]);
    partner(60+shift,[[0,66,second?5.7:6.95,84,'lean']]);
    ob(60+shift,[[0,69,second?5.7:6.95,81,'lean']]);
    bs(60+shift,[[0,50,second?5.7:6.95,82]]);
    pl(60+shift,0,[54,57,62],86);
  }
  fl(60,[[0,74,1.8,84],[3,81,1,71,'legato'],[4,90,2,86,'short'],[6,81,2,76,'short']]);
  vn(61,[[0,74,2,75],[3,69,1,62,'legato'],[4,76,2,78],[6,69,2,66,'short']]);
  cl(62,[[0,62,2,68],[3,57,1,57,'legato'],[4,66,2,69],[6,57,2,56,'short']]);
  bs(63,[[0,50,2,67],[3,45,1,54,'legato'],[4,54,2,64],[6,45,2,53,'short']]);
  fl(120,[[0,74,2,87],[3,81,1,82,'legato'],[4,90,1.8,94,'short']]);
  pl(120,4,[50,57,62,66,74],94,1.5);
  // Keep the tacet tracks out of the cello prelude in the clip editor.
  for(const t of [clarinet,violin,flute,oboe,bassoon,pizz]){
    const first=t.notes[0].startTime;
    const start=form.filter(([bar])=>(bar-1)*2<=first).at(-1)[0];
    for(const event of t.events)if(!event.beat)event.beat=(start-1)*2;
  }
  const p=writer.finish();
  p.midiEnd=240;
  for(const [bar,key] of [[20,'D'],[64,'Dm'],[80,'D']])Project.events.setKey(p,key,(bar-1)*2);
  return p;
}
module.exports={title,create};
