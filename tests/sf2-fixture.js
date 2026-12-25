'use strict';
// A minimal in-memory SoundFont for exercising the parts of the reader that
// the bundled GM set does not cover. The two plain test tones are generated here.
function layerFixture({tones=[200,400]}={}){
  const ascii=s=>Array.from(s,c=>c.charCodeAt(0));
  const fixed=(s,n)=>ascii(s.padEnd(n,'\0').slice(0,n));
  const word=n=>[n&255,(n>>8)&255];
  const dword=n=>[...word(n),...word(n>>16)];
  const chunk=(id,body)=>[...ascii(id),...dword(body.length),...body,...(body.length%2?[0]:[])];
  const group=(id,...children)=>chunk('LIST',[...ascii(id),...children.flat()]);
  const row=(...v)=>v.flatMap(word);
  const info=group('INFO',chunk('ifil',row(2,4)),chunk('INAM',ascii('Zone test\0')));
  const length=800,guard=46,stride=length+guard;
  const hi=[],lo=[];
  const header=(name,offset)=>[...fixed(name,20),...dword(offset),...dword(offset+length),
    ...dword(offset+40),...dword(offset+length-40),...dword(16000),60,0,...row(0,1)];
  for(const hz of tones){
    for(let i=0;i<stride;i++){
      const v=i<length?Math.round(Math.sin(2*Math.PI*hz*i/16000)*1234567):0;
      hi.push(...word(v>>8));lo.push(v&255);
    }
  }
  const sampleData=group('sdta',chunk('smpl',hi),chunk('sm24',lo));
  // Preset and instrument global zones trim note ranges and add together.
  const pgen=row(43,48+(72<<8),17,30,41,0,0,0);
  const igen=row(17,20,54,1,43,32+(64<<8),44,1+(64<<8),53,0,
    43,52+(84<<8),44,65+(127<<8),54,3,53,1,0,0);
  const tables=group('pdta',
    chunk('phdr',[...fixed('Dual Layer',20),...row(4,0,0),...Array(12).fill(0),...fixed('EOP',20),...row(0,0,2),...Array(12).fill(0)]),
    chunk('pbag',row(0,0,2,0,3,0)),chunk('pmod',Array(10).fill(0)),chunk('pgen',pgen),
    chunk('inst',[...fixed('Test',20),...word(0),...fixed('EOI',20),...word(3)]),
    chunk('ibag',row(0,0,2,0,5,0,9,0)),chunk('imod',Array(10).fill(0)),chunk('igen',igen),
    chunk('shdr',[...header('soft',0),...header('hard',stride),...fixed('EOS',46)]));
  return new Uint8Array(chunk('RIFF',[...ascii('sfbk'),...info,...sampleData,...tables])).buffer;
}
if(typeof module!=='undefined')module.exports=layerFixture;
