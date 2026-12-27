'use strict';
// Chamber setting of Li Fangyuan's 1895 lute score, not an orchestral
// transcription. See docs/xunyang.md for source, tuning and timbre choices.
const chapters=require('./xunyang-score');
const title='浔阳琵琶 · 春江花月夜',ppq=1440;
const tone={合:57,四:59,一:61,上:62,尺:64,工:66,凡:67,六:69,五:71,仕:74,伬:76,仜:78};
const roots={G:43,A:45,B:47,D:50,E:52};
const names={a:'弹拨',b:'竹管',c:'弦乐',d:'鼓与锣'};
const desks={
//   GM     name           color      gain CC7  pan room  atk tail dark
  p:[15, '琵琶 · 弦身',    '#dfac6d',1.56,113, -.08,.36,  2,164,-3],
  l:[106,'琵琶 · 指甲',    '#c28769', .72, 88, -.08,.23,  1, 89,-7],
  z:[107,'筝 · 泛音',      '#72cfb2',1.05, 94,  .27,.36, 10,208,-10],
  h:[46, '竖琴 · 水纹',    '#77b8d8',1.72,112,  .34,.35,  5,335,-1],
  x:[75, '箫 · 低声',      '#8cd1ca',1.52,108, -.22,.44, 32,178,-4],
  f:[73, '笛 · 高声',      '#bfadff',1.43,110,  .09,.39, 16,125,-3],
  s:[41, '中提琴 · 吟唱',  '#ef9b98',1.26, 99, -.30,.39, 29,188,-6],
  w:[49, '弦群 · 余晖',    '#abace3',1.66,104, -.05,.34, 71,281,-3],
  c:[42, '大提琴 · 长弓',  '#d08eb5',1.45,101,  .19,.27, 54,180,-4],
  m:[48, '小锣与木鱼',     '#d8be83',1.20, 93,  .39,.36,  2,230,-3],
  q:[45, '低弦 · 拨奏',    '#86be92',1.46,107,  .05,.22,  3,131,-3],
  d:[116,'堂鼓 · 远近',    '#dd8484',1.23, 99, -.33,.27,  3,149,-4]
};
const tick=b=>Math.round(b*ppq)/ppq;
const blend=(a,b,u)=>a+(b-a)*(.5-.5*Math.cos(Math.PI*u));
const bound=(x,a,b)=>Math.max(a,Math.min(x,b));
function line(words){
  const list=[];
  words.forEach((word,i)=>{
    if(word==='_')return;
    if(word==='-'){
      if(list.at(-1)?.end!==i)throw Error('Orphan tie in '+words);
      list.at(-1).end=i+1;
      return;
    }
    const grace=word.startsWith('^'),dotted=word.includes('.');
    const chars=[...word.replace(/[.^]/g,'')];
    const times=grace?[0,.115]:dotted?[0,.75]:chars.length===3?[0,.25,.50]:chars.map((_,j)=>j/chars.length);
    if(chars.length!==times.length)throw Error(word);
    chars.forEach((k,j)=>{
      if(!tone[k])throw Error('Unmapped pitch '+k);
      list.push({at:i+times[j],end:i+(times[j+1]??1),pitch:tone[k],grace:grace&&j===0});
    });
  });
  return list;
}
// A singer may stay on a pitch across the inner pulse or pick up the
// second half early. Measure endpoints are shared with the accompaniment.
const inflections={
  1:[1.31,1.89,2.83],2:[1.2,2.21,3.15],3:[1.21,2.11,3.08],
  5:[1.12,2.53,3.21],7:[.87,1.75,2.9],8:[1.36,2.4,3.38],
  10:[1.19,2.22,3.17],11:[.69,1.64,2.56],13:[.63,1.93,2.78],14:[1.46,2.07,3.26],
  16:[1.21,2.61,3.09],17:[.72,1.98,2.8],18:[1.27,2.3,3.37],20:[1.35,2.08,3.45],
  21:[1.47,2.36,3.24],22:[.66,1.52,2.61],24:[1.24,2.08,3.51],
  25:[.75,1.51,2.98],29:[1.41,2.22,3.42],30:[1.35,1.92,2.94],
  34:[.55,1.52,3.27],36:[.78,1.88,2.54],39:[.62,1.87,3.04],
  40:[1.24,2.12,2.8],41:[1.24,2.03,3.32],44:[1.43,2.24,3.04],
  45:[.63,1.95,2.75],48:[1.22,2.27,3.34],49:[1.39,1.93,3.19],
  50:[1.28,2.33,2.91],54:[1.47,2.31,2.86],56:[.72,1.88,2.57],
  57:[1.32,2.51,3.13],59:[.7,1.63,2.83],60:[1.4,2.44,3.24],
  61:[1.26,2.63,3.14],63:[.79,1.33,2.79],64:[1.41,2.09,3.41],
  66:[.71,1.87,2.98],68:[1.19,2.76,3.23],69:[1.34,2.04,3.05],
  70:[1.44,2.34,3.18],73:[1.23,1.99,3.26],76:[.56,1.85,2.85],
  78:[1.37,2.19,2.94],80:[.68,1.96,3.38],81:[1.36,2.09,3.39],
  84:[1.48,2.02,2.75],85:[.64,1.65,2.86],88:[.82,1.72,2.85],
  89:[1.22,2.64,3.23],90:[1.42,2.1,3.28],92:[1.46,2.13,3.52],
  94:[.62,1.55,2.97],95:[1.22,2.53,3.09],97:[1.3,2.37,2.86],
  98:[1.44,1.96,2.62],100:[1.21,2.23,3.12],101:[.66,1.67,2.55],
  104:[1.44,2.46,3.15],105:[.66,1.45,2.82],108:[1.16,2.35,3.09],
  110:[1.36,2.01,2.68],113:[1.28,2.39,3.22],116:[1.32,2.71,3.43],
  117:[.69,1.62,2.76],118:[1.24,2.01,3.45],119:[.54,1.65,3.07],
  120:[1.35,2.16,3.34],121:[1.31,2.32,3.17],123:[1.2,1.87,3.12],
  124:[.68,1.94,2.62],126:[1.34,1.93,3.32],128:[1.43,2.12,2.75],
  130:[.61,1.62,2.98],132:[1.27,2.36,3.09],135:[1.4,2.24,2.81],
  137:[.66,1.99,2.67],139:[1.32,2.05,3.35],141:[1.45,2.13,2.71],
  144:[1.43,2.23,3.44],145:[.65,1.46,2.63],146:[1.49,2.16,3.32],
  149:[.57,1.75,2.59],151:[1.42,2.21,2.94],152:[1.47,2.26,3.32],
  154:[1.39,2.23,3.24],155:[.69,1.87,2.65],156:[1.34,2.07,2.84],
  157:[.62,1.96,2.66],158:[1.5,2.14,3.29],161:[1.19,2.41,3.26],
  162:[.74,1.93,3.34],164:[1.23,2.18,3.32],166:[1.42,1.95,2.73],
  170:[1.39,2.23,2.91],172:[1.23,2.38,3.29],175:[.78,1.47,2.75],
  178:[1.12,2.48,3.14],179:[1.39,2.06,3.4],181:[1.33,2.54,3.19],
  183:[1.28,1.88,3.23],186:[1.23,2.02,2.79],189:[.65,1.95,3.28],
  193:[1.31,1.96,2.86],195:[1.27,1.97,2.83],197:[1.32,2.24,3.29],
  201:[.73,1.78,3.13],205:[1.31,1.94,3.25],208:[.74,1.93,2.71],
  210:[1.43,2.03,3.28],212:[1.26,1.98,3.41],214:[.57,1.9,2.5],
  216:[1.49,2.24,2.68],218:[1.28,1.87,3.29],219:[.65,1.59,2.79],
  221:[1.21,2.18,3.51],222:[1.52,2.44,3.05],223:[1.35,1.84,2.82],224:[1.45,2.1,3.47]
};
function phrasing(notes,pos){
  function at(b){
    const u=Math.floor(b/4)*4,shape=inflections[1+(pos+u)/4];
    if(!shape)return b;
    const i=Math.floor(b-u),grid=[0,...shape,4];
    return u+grid[i]+(b-u-i)*(grid[i+1]-grid[i]);
  }
  return notes.map(n=>({...n,metric:n.at,at:at(n.at),end:at(n.end)}));
}
function mapScore(p){
  const rows=[],knots=[];
  let pos=0;
  for(const [index,section] of chapters.entries()){
    const start=pos;
    for(const [i,r] of section.rows.entries()){
      const duration=r.bars.length*4,end=pos+duration;
      const final=i===section.rows.length-1;
      const lead=phrasing(line(r.bars.flat()),pos),last=lead.at(-1);
      const n=index+1;
      rows.push({...r,start:pos,end,n,i,lead,final});
      for(const [j,pace] of r.tempo.entries()){
        const speed=pace*[0,1.12,1.19,1.15,1.12,1.11,1.13,1.12,1.10,1.06,1.04][n];
        // Time spent on each internal rest, repeated attack and long
        // note matters. The melody and the answering parts share a clock.
        const notes=lead.filter(v=>v.at>=j*4&&v.at<(j+1)*4);
        const pivot=notes.findLast(v=>v.end-v.at>=1.5);
        const b=pos+j*4,peak=notes.length>6?1.052:notes.length<4?.965:1.014;
        const release=j===r.tempo.length-1;
        const u=pivot?Math.min(3,pivot.at-j*4+.6):2.35;
        const head=(!i&&!j&&n<=7)?.94:1;
        knots.push([b,speed*head],[b+u*.74,speed*peak]);
        if(release){
          const land=Math.max(u,Math.min(last.at-j*4,3));
          if(land<2.9)knots.push([b+land,speed*(final?.89:.97)]);
          knots.push([b+3.42,speed*(final?(n===9?.94:.76):last.end-last.at>1?.87:.96)]);
        }else knots.push([b+3.15,speed*(pivot?.92:peak)]);
      }
      pos=end;
    }
    p.sections.push({name:section.title,start,end:pos});
  }
  p.midiEnd=pos;
  knots.push([pos,29]);
  let last,j=0;
  for(let step=0;step<pos*4;step++){
    const b=step/4+.125;
    while(b>=knots[j+1][0])j++;
    const [a,u]=knots[j],[e,v]=knots[j+1];
    const bpm=Math.round(1/blend(1/u,1/v,(b-a)/(e-a)));
    if(!step)p.bpm=bpm;
    else if(last!==bpm)p.tempos.push({beat:step/4,bpm});
    last=bpm;
  }
  return rows;
}
function perform(p,rows,clock){
  const notes=Object.fromEntries(Object.keys(desks).map(k=>[k,[]]));
  function put(k,at,end,midiNote,velocity,mode='part'){
    notes[k].push({at,end,midiNote,velocity:Math.round(velocity),mode});
  }
  // Selected fingerings, in absolute milliseconds from the downstroke.
  const rolls=new Map([
    ['4:1',[[0,119,212,298,372],[0,-11,-8,-6,3]]],
    ['11:3',[[0,84,168,260],[-3,-11,-8,1]]],
    ['16:1',[[0,109,198,279,365],[0,-13,-10,-8,0]]],
    ['28:0',[[0,95,173,266],[0,-9,-5,1]]],
    ['31:1',[[0,111,201,274,344],[-5,-14,-8,-5,1]]],
    ['41:0',[[0,101,191,266,351],[1,-13,-10,-9,-4]]],
    ['61:1',[[0,108,199,283,362],[0,-15,-12,-6,0]]],
    ['69:0',[[0,95,176,267],[-4,-13,-9,2]]],
    ['81:1',[[0,91,167,239],[0,-17,-10,-4]]],
    ['92:0',[[0,116,205,287,379],[-7,-14,-10,-8,1]]],
    ['103:2',[[0,91,176,251],[0,-8,-6,2]]],
    ['114:2',[[0,108,196,278,364],[0,-16,-11,-6,2]]],
    ['124:1',[[0,103,198,296,375],[-4,-13,-11,-7,2]]],
    ['138:2',[[0,107,192,283],[-3,-14,-11,0]]],
    ['161:1',[[0,89,159,224,295],[1,-13,-9,-6,2]]],
    ['172:3',[[0,87,161,228],[0,-11,-5,-1]]],
    ['193:1',[[0,82,160],[-2,-15,2]]],
    ['205:0',[[0,78,151,227],[-2,-17,-11,2]]],
    ['221:0',[[0,143,241,325,416],[-5,-15,-12,-9,-3]]],
    ['223:0',[[0,125,233,331,422],[0,-6,-10,-13,-8]]]
  ]);
  const taps=new Map(Object.entries({
    '5:2':'六','13:1':'尺','16:3':'四','20:2':'六','21:3':'六','23:0':'尺',
    '38:2':'五','44:3':'凡','48:3':'六','50:2':'五','52:1':'仕','54:0':'六',
    '58:1':'尺','62:1':'上','64:2':'五','72:1':'五',
    '84:2':'五','90:2':'六','96:3':'五','98:0':'六','108:1':'四','118:1':'五',
    '120:1':'仕','121:1':'仕','124:2':'仕','128:2':'六','132:2':'凡','142:3':'六',
    '145:2':'五','152:2':'五','154:1':'仕','158:2':'四','165:2':'五','169:1':'凡',
    '178:2':'六','181:1':'仕','184:3':'五','188:1':'六','197:1':'六','202:2':'六',
    '208:2':'仕','212:1':'凡','218:3':'尺','222:1':'凡'
  }));
  function flick(k,a,tap,v){
    const on=clock.seconds(a),d=k==='s'?.067:k==='x'?.086:.059;
    put(k,a,clock.beat(on+d-.008),tone[tap],v-17,'brush');
    return clock.beat(on+d);
  }
  function sing(k,offset,phrase,lo,peak,finish,main){
    const length=phrase.at(-1).end;
    const wind=k==='x'||k==='f',bow=k==='s';
    const high=phrase.findIndex(a=>a.pitch===Math.max(...phrase.map(b=>b.pitch)));
    const crest=bound(phrase[high].at/length,.38,.73);
    for(const [j,n] of phrase.entries()){
      const b=n.at+offset,e=n.end+offset,held=n.end-n.at;
      const sec=clock.seconds(e)-clock.seconds(b);
      const last=phrase[j-1],next=phrase[j+1];
      const join=next?.at===n.end,repeat=join&&n.pitch===next.pitch;
      const landing=last&&last.end-last.at<.75&&held>=1;
      const meter=n.metric??n.at;
      const stress=meter%4===0?4:meter%2===0?2:meter%1===0?0:-3;
      const step=n.at/length;
      let v=step<crest?blend(lo,peak,step/crest):blend(peak,finish,(step-crest)/(1-crest));
      v+=stress+(landing?4:0)+(n.grace?-19:0);
      if(last?.pitch===n.pitch&&last.end===n.at&&meter%1)v-=5;
      // Rearticulate repeated pitches. Keep the air moving between
      // slurred neighbours. A bow joins notes sooner than a tongue.
      const gap=!join?(bow?.070:.105):repeat?(wind?.084:.063):bow?.011:wind?.025:.04;
      const shorter=bound(gap+(repeat&&held>=.9?.072:0),.008,sec*.29);
      const start=!last||last.end!==n.at;
      const delay=n.grace?0:bow?(start?.012:.006):wind?(start?.019:.006):
        k==='z'?.012:main&&n.at%4===0?0:.003;
      const on=b+Math.min(held*.06,clock.beat(clock.seconds(b)+delay)-b);
      const off=clock.beat(clock.seconds(e)-shorter);
      const shift=k==='x'?(main?0:-12):0;
      const mode=main?(landing?'land':start?'first':'lead'):'answer';
      const bar=Math.floor(b/4)+1;
      const pitch=n.pitch+shift;
      const tap=main&&taps.get(bar+':'+(meter%4));
      const played=tap&&sec>.265?flick(k,on,tap,v):on;
      const roll=main&&k==='p'&&rolls.get(bar+':'+(meter%4));
      if(roll){
        // One short sequence of fingers before a ringing thumb stroke.
        const time=clock.seconds(played);
        const gesture=roll[0];
        for(const [j,ms] of gesture.entries()){
          const a=clock.beat(time+ms/1000);
          const e=j+1===gesture.length?off:clock.beat(time+gesture[j+1]/1000-.014);
          if(e<=a)throw Error('Roll too long '+bar);
          put(k,a,e,pitch,v+roll[1][j],j+1===gesture.length?mode:'brush');
          if(j===0||j===gesture.length-1)put('l',a,Math.min(e,a+.1),pitch,v-15);
        }
        continue;
      }
      put(k,played,off,pitch,v,mode);
      // Only accents get the hard nail. The body continues to ring.
      if(k==='p'&&(main||stress>0)&&!n.grace&&v>=43){
        put('l',played,Math.min(off,played+(repeat?.13:.23)),n.pitch,v-(stress>1?9:17));
      }
    }
  }
  for(const row of rows){
    const {start,end,n,i,lead,voice,level,reply}=row;
    sing(voice,start,lead,...level,true);
    for(const [k,b,phrase,v] of reply){
      const answer=line(phrase.split(' '));
      if(start+b+answer.at(-1).end>end)throw Error('Long reply '+n+' / '+i);
      sing(k,start+b,answer,v-3,v+8,v-7,false);
    }
    const crest=level[1];
    for(const [j,base] of row.ground.entries()){
      if(base==='-')continue;
      const key=base.toUpperCase(),m=roots[key],sustained=base!==key;
      const at=start+j*4,mid=j>0&&j<row.ground.length-1;
      const life=crest-32+(mid?2:-5);
      if(sustained){
        const open=(n===1||n===7||row.final);
        put('c',at+.03,at+(open?3.52:3.98),m,life-(open?6:0));
        if(!open||n===5||n===9){
          put('w',at+.12,at+3.87,m+12,life-9);
          put('w',at+.29,at+3.84,m+(key==='B'?19:7),life-12);
        }
      }else{
        if(n===1||(!mid&&row.final&&n<9))put('c',at+.02,at+2.85,m,life);
        else put('q',at,at+(crest>90?.64:1.25),m,life+1);
        if(mid&&(n===5||n>=8||n===6&&i>=2)){
          const next=row.ground[j+1].toUpperCase();
          const approach=roots[next]||m;
          const p=at+(approach>m?2.5:2);
          put('q',p,p+.52,m+12,life-9);
        }
      }
    }
  }
  // Independent inner voices. Each gesture has an explicit entry,
  // length and register. Bar numbers refer to this setting.
  function wave(bar,b,notesInOrder,length,v,span=2.3){
    const t=(bar-1)*4+b;
    for(const [i,m] of notesInOrder.entries()){
      const x=i/(notesInOrder.length-1);
      const a=t+length*(.86*x+.14*x*x);
      put('h',a,a+span,m,v+6*Math.sin(Math.PI*x)-3*x);
    }
  }
  const ribbon=[
    [8,2,[47,52,55,59],1.66,38],[11,1.5,[43,50,55,59,64,67],2.4,47],
    [18,2,[47,54,59,62],1.73,40],[24,0,[43,50,59,62,67],1.45,44],
    [31,.5,[47,54,62,66,69,71],2.7,42],[37,1,[50,57,62,64,69,74],1.66,42],
    [46,.75,[45,52,57,62,64],2.1,38],[49,.5,[45,52,57,64],1.4,40],
    [56,2,[43,50,55,62,67],1.75,45],[59,3,[45,52,57,62,69,74],1.26,55],
    [70,2.5,[47,54,59,62,66,71,74],1.4,60],[75,0,[45,52,57,64,69],1.7,47],
    [83,2,[59,64,67,71,74,79],1.48,54],[88,1,[45,52,57,64,69],2.2,44],
    [93,2,[47,54,59,64],1.19,42],[100,0,[43,50,55,59,62,67],1.38,55],
    [101,2,[52,59,64,67,71,76],1.55,54],[105,3,[47,54,59,62,66,71],1.7,57],
    [113,3,[43,50,55,59,62],1.1,41],[120,1.5,[50,57,62,66,69],2,42],
    [134,1,[43,50,55,62],1.45,41],[140,2.5,[50,57,64,69,74],1.5,47],
    [148,0,[43,50,55,59,62],1.4,45],[157,1,[43,50,55,59,62,67],1.56,44],
    [163,2,[43,50,55,59,62,67],2.1,56],[168,3,[50,57,62,64,69,74],1.7,55],
    [173,1,[47,54,59,62,66,71],1.38,55],[177,2,[43,50,55,62],1.4,44],
    [181,1.5,[43,50,55,59,62,67,71,74,79],1.89,62],
    [189,2,[50,57,62,64,69,74],1.34,57],[192,2,[47,54,59,62,66,71],1.52,57],
    [195,1,[47,54,59,62,66,71,74,78],1.96,65],[197,1,[45,52,57,62,64,69],1.3,60],
    [202,0,[47,54,59,62,66,71,74],1.74,62],[204,1,[50,57,62,64,69,74,76],1.6,58],
    [211,2,[50,57,62,64,69],2,45],[217,0,[43,50,55,59,62,67],2.77,37],
    [220,1,[50,57,62,69],1.5,32],[224,3.5,[45,52,57,64],1.17,30,1.2]
  ];
  for(const gesture of ribbon)wave(...gesture);
  // Sustain a few long open fifths across the bar line. The parts
  // withdraw on the bend back to 合. No repeated chord loop underneath.
  for(const [bar,b,len,low,high,v] of [
    [18,1,5,50,57,33],[28,2,6,45,52,39],[38,1,6,43,50,40],
    [51,3,8,47,54,39],[53,3.5,8,50,57,43],[56,2,6,43,50,48],
    [62,1.5,5,47,54,42],[69,2,6,50,57,49],[72,0,9,47,54,53],
    [75,2,6,45,52,46],[79,1,7,50,57,48],[90,2,5,50,57,34],
    [92,2.5,6,43,50,44],[97,0,7,47,54,47],[100,.5,7,43,50,54],
    [102,2,4,45,52,57],[104,1,6,50,57,52],[125,.5,7,50,57,36],
    [132,1,5,50,57,38],[134,0,7,52,59,41],[143,.5,6,43,50,46],
    [153,3,5,47,54,41],[156,1,4,50,57,45],[160,1,8,43,50,48],
    [163,1,4,50,57,47],[166,0,6,50,57,51],[171,2,6,47,54,46],
    [174,0,4,50,57,46],[181,1,8,43,50,49],[184,1,6,47,54,55],
    [187,2,6,52,59,52],[191,1,6,45,52,53],[193,0,5,43,50,55],
    [195,2,5,50,57,53],[197,0,8,50,57,55],[200,2,6,45,52,51],
    [202,0,7,47,54,56],[204,0,8,50,57,60],[208,0,8,45,52,45],
    [212,0,7,45,52,39],[216,.5,6,45,52,32]
  ]){
    const a=(bar-1)*4+b;
    put('w',a,a+len,low,v);
    put('w',a+.16,a+len-.08,high,v-4);
  }
  // Drum and clapper answer a gesture or announce a crossing. Numbers
  // are measured from 1 on the page, and from 0 within a bar.
  function knocks(bar,strokes){
    for(const [t,v,m=48] of strokes){
      // The opening calls share one moving pulse with the right hand.
      const at=(bar-1)*4+t;
      const b=bar<=10?phrasing([{at,end:at}],0)[0].at:at;
      put('d',b,b+.35,m,v);
    }
  }
  knocks(1,[[0,62],[2,37],[3,46],[5,42],[6,40],[7,49],[8,57],[9,40],[10,59],[11,64],[11.5,48],[12,66,43]]);
  knocks(6,[[2,37],[2.5,42],[3,47],[3.5,45],[4,54,43]]);
  knocks(10,[[0,43],[1,38],[2,46],[2.5,41],[3,51],[3.5,44],[4,61,43]]);
  knocks(35,[[1.5,41],[2.5,49],[3,44],[4,57,43]]);
  knocks(57,[[3.5,43],[4,51,43]]);
  knocks(67,[[2.5,37],[3.5,48],[4,58,43]]);
  knocks(71,[[2,51],[3,47],[4,60,43]]);
  knocks(75,[[2.5,51],[3,45],[3.5,57],[4,60,43]]);
  knocks(83,[[2,56],[2.5,47],[3,54],[3.5,49],[4,62,43]]);
  knocks(95,[[3,48],[4,63,43]]);
  knocks(99,[[1.5,47],[2,59],[3,53],[3.5,46],[4,64,43]]);
  knocks(102,[[2,59],[3.5,57],[4,76,43],[5,44],[5.5,54],[6,65],[6.5,48],[8,67,43]]);
  knocks(107,[[2,54],[3,44],[4,57,43]]);
  knocks(115,[[2,40,48]]);
  knocks(139,[[2.5,40],[3.5,45],[4,51,43]]);
  knocks(151,[[3,38],[4,50,43]]);
  knocks(159,[[2,50],[3.5,57],[4,64,43]]);
  knocks(163,[[1,48],[2,59],[3,47],[3.5,54],[4,66,43]]);
  knocks(167,[[1.5,54],[2,60],[3,48],[4,69,43],[5.5,58],[7,51]]);
  knocks(171,[[2,64],[2.5,52],[3,59],[3.5,55],[4,71,43]]);
  knocks(182,[[2.5,55],[3.5,64],[4,68,43]]);
  knocks(186,[[1.5,51],[2.5,60],[3,51],[4,68,43]]);
  knocks(190,[[2,62],[3,51],[3.5,47],[4,69,43],[5,55],[6,58],[7,54],[7.5,60],[8,78,43]]);
  knocks(195,[[2.5,57],[3.5,65],[4,74,43],[5.5,55],[7,59],[8,66,43]]);
  knocks(199,[[1.5,60],[2,65],[3,55],[4,75,43],[5,55],[6.5,60],[7,50],[7.5,57],[8,71,43]]);
  knocks(203,[[2,60],[3,57],[4,75,43],[6,62],[7.5,66],[8,79,43],[9.5,68],
    [10,62],[10.5,56],[11,71],[11.5,63],[12,85,43],[13.5,63],[14.5,61],[15,56],[16,76,43]]);
  knocks(207,[[1,54],[2,65],[2.5,52],[3,63],[4,73,43]]);
  knocks(211,[[2.5,48],[3.5,55],[4,62,43]]);
  knocks(216,[[0,43,43],[3,34],[5,32]]);
  for(const [bar,v] of [[4,27],[16,22],[36,31],[68,32],[100,35],[116,18],[152,24],[192,32],[207,41],[212,26],[221,19]]){
    put('m',(bar-1)*4,(bar-1)*4+2,52,v);
  }
  for(const [bar,pattern] of [
    [20,[0,2,3.5,4,6]],[40,[1.5,2,4,6.5]],[55,[2.5,4,6]],[72,[0,2.5,4,6,7.5]],
    [79,[2,3.5,4,6,7]],[94,[2,3.5,4]],[101,[2,3,4,5.5,6,7.5]],
    [135,[2,4,6.5]],[159,[2,3,4,6,7.5]],[165,[0,1.5,2,4,5.5,7]],
    [169,[0,2,4,6,7.5]],[181,[2,3,4,6.5]],[185,[0,2,4,5.5,6]],
    [193,[0,1.5,2,4,6.5]],[197,[0,2.5,4,6,7.5]],[201,[0,1.5,2,4,5.5,7]],
    [205,[0,2,3,4,6.5]],[209,[0,2,3.5,4]]
  ])for(const at of pattern){
    const b=(bar-1)*4+at;
    put('m',b,b+.18,at%2===0?77:76,(bar>180?45:38)-(at%2===0?0:6));
  }
  for(const [k,part] of Object.entries(notes)){
    part.sort((a,b)=>a.at-b.at||a.midiNote-b.midiNote);
    const prev=new Map();
    for(const n of part){
      const last=prev.get(n.midiNote);
      if(last&&last.end>=n.at)last.end=n.at-1/ppq;
      if(last&&last.end-last.at<.02)throw Error('Check unison '+k+' at '+n.at);
      if(n.at<0||n.end>p.midiEnd||n.end<=n.at)throw Error(k+' outside score '+n.at);
      prev.set(n.midiNote,n);
    }
  }
  return notes;
}

// Gentle bends at a new breath and after leaning into the long note.
// Pitch remains centred across a tremolo or a double stop. The shape
// follows seconds so a ritardando never slows down the left hand.
function controls(k,t,part,cc7,clock,rows){
  const events=new Map(),set=(beat,value,number)=>{
    const e={beat:tick(Math.max(0,beat)),value:Math.round(value),type:number?'cc':'bend'};
    if(number)e.number=number;
    events.set((number||0)+'/'+e.beat,e);
  };
  set(0,cc7,7);set(0,106,11);
  const air=k==='x'||k==='f',bow=k==='s'||k==='c';
  const open=air||bow||k==='p'||k==='z';
  if(!['d','m','l'].includes(k)){
    for(const r of rows){
      const energy=r.level[1]-70;
      const lead=r.voice===k;
      const x=lead?107:k==='w'||k==='c'?104:96;
      const taps=lead?(air||bow?9:6):4;
      const start=x+energy*.19-(r.i===0?6:0);
      const peak=bound(x+energy*.3+8,88,125),floor=x-(r.final?15:5);
      for(let j=0;j<=taps;j++){
        const u=j/taps;
        const y=u<.57?blend(start,peak,u/.57):blend(peak,floor,(u-.57)/.43);
        set(r.start+u*(r.end-r.start-.16),y,11);
      }
      if(open)set(r.start,bound((air?55:52)+energy*.25+(lead?3:-4),40,67),74);
    }
  }
  if(air||bow){
    // Let the air rise after a new breath and give up some pressure
    // before a rest. Replace interior guide knots, retaining the level
    // of the next onset and the existing phrase contour.
    const shape=[...events.values()].filter(e=>e.number===11).sort((a,b)=>a.beat-b.beat);
    for(const [i,n] of part.entries()){
      const a=clock.seconds(n.at),b=clock.seconds(n.end),length=b-a;
      if(length<.74)continue;
      const breathe=!part[i+1]||clock.seconds(part[i+1].at)-b>.15;
      const value=shape.findLast(e=>e.beat<=n.at).value;
      for(const e of shape)if(e.beat>=n.at&&e.beat<n.end)events.delete('11/'+e.beat);
      const span=Math.ceil(length*6);
      for(let j=0;j<=span;j++){
        const u=j/span;
        const apex=n.mode==='first'?.56:.39;
        const y=u<apex?blend(value-(air?9:6),value+4,u/apex):
          blend(value+4,value-(breathe?18:4),(u-apex)/(1-apex));
        set(clock.beat(a+length*u),Math.min(126,y),11);
      }
      if(part[i+1]&&breathe)set(n.end+.08,value,11);
    }
  }
  if(open){
    for(const {at,end,mode,velocity} of part){
      const on=clock.seconds(at),dur=clock.seconds(end)-on;
      if(dur<.285)continue;
      const sing=mode==='land'||mode==='first';
      const pluck=k==='p'||k==='z';
      if((sing&&air)||(mode==='land'&&k==='s')){
        set(at,-(k==='x'?340:226));
        set(clock.beat(on+.047),k==='x'?-135:-84);
        set(clock.beat(on+.104),0);
      }
      if((pluck&&!sing)||dur<(sing?.53:.88))continue;
      const delay=pluck?.28:k==='f'?.19:sing?.26:.36;
      const len=Math.min(2.1,dur-delay-.047);
      if(len<.22)continue;
      const amp=(k==='s'?222:k==='x'?146:pluck?261:103)*bound(velocity/72,.62,1.15);
      const cycles=k==='s'?4.5:k==='x'?3.66:4.22;
      const count=Math.ceil(len*28);
      for(let i=1;i<=count;i++){
        const u=i/count,angle=2*Math.PI*u*len*(cycles+.6*u);
        const bend=amp*Math.sin(Math.PI*u)**.8*(pluck?.85+.68*Math.sin(angle):Math.sin(angle));
        set(clock.beat(on+delay+len*u),i===count?0:bend);
      }
    }
  }
  const last=new Map();
  t.events=[...events.values()].sort((a,b)=>a.beat-b.beat).filter(e=>{
    const key=e.number||0;
    if(e.value===last.get(key))return false;
    last.set(key,e.value);return true;
  });
}
function create(Project){
  const p={...Project.create(),title,key:'G',ppq};
  const rows=mapScore(p),clock=Project.clock(p);
  const score=perform(p,rows,clock);
  p.folders=Object.entries(names).map(([id,name])=>({id,name,mute:false,solo:false,level:1}));
  p.tracks=Object.entries(desks).map(([k,desk],channel)=>{
    const [program,name,color,level,cc7,pan,roomSend,attack,release,brightness]=desk;
    const bank=channel===9?128:0;
    const folder='plzh'.includes(k)?'a':'xf'.includes(k)?'b':'swcq'.includes(k)?'c':'d';
    const t=Project.track(bank+':'+program,channel,{name,color,level,channel,pan,roomSend,
      tone:{attack,release,brightness,resonance:0},folder});
    t.notes=score[k].map(({at,end,midiNote,velocity})=>({startTime:tick(at),endTime:tick(end),midiNote,
      velocity,release:Math.round(velocity*(k==='p'?.67:.54))}));
    controls(k,t,score[k],cc7,clock,rows);
    t.events.sort(Project.events.compare);
    t.clips=p.sections.filter(s=>t.notes.some(n=>n.startTime>=s.start&&n.startTime<s.end)).map(s=>({...s}));
    return t;
  });
  Project.events.compile(p);
  return p;
}
module.exports={title,create,line};
