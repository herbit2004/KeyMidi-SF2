'use strict';
// Node work counts and timing, not a browser latency or audio quality score.
// Optional local SMFs are read in memory. No source data is written.
const fs=require('node:fs'),path=require('node:path');
const {P,M,prepare,count,imported,shelf}=require('../tests/playback-harness.cjs');
const fmt=n=>Number(n.toFixed(3));
function probe(id,p,beat,warningCount=0){
  const {session:s,ctx,seek,audio}=prepare(p);
  const notes=p.tracks.flatMap(t=>t.notes);
  if(beat==null){
    const edges=notes.flatMap(n=>[[n.startTime,1],[n.endTime,-1]])
      .sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
    let total=0,peak=0;
    for(const [b,d] of edges)if((total+=d)>peak){peak=total;beat=b;}
    if(!peak)throw Error('No notes in '+id);
  }
  ctx.currentTime=42;
  s.noteOn('live',60,85,P.track('0:0',0));
  const [live]=audio.voices;
  if(!live)throw Error('No live layer');
  count.evaluations=ctx.params=0;
  seek(beat);
  const first={queued:s.playing.length,layers:audio.voices.size-1,
    sfMod:count.evaluations,paramCalls:ctx.params};
  // Withhold asynchronous 'ended' deliberately for eight immediate seeks.
  const ms=[];
  for(let i=0;i<7;i++){
    const start=performance.now();seek(beat);ms.push(performance.now()-start);
  }
  const row={id,notes:notes.length,controllers:p.tracks.reduce((n,t)=>n+(t.events?.length||0),0),
    beat:fmt(beat),...first,after8:audio.voices.size,held:audio.voices.has(live),
    medianMs:fmt(ms.sort((a,b)=>a-b)[3]),warningCount};
  s.stop();s.allOff();ctx.currentTime+=30;ctx.flush();
  return row;
}
const rows=[];
for(const id of ['gaelic','don-juan','mahler-viii','mahler-finale','rite-augurs','winter-wind']){
  rows.push(probe(id,shelf(id)));
}
for(const filename of process.argv.slice(2)){
  const bytes=fs.readFileSync(filename),id=path.basename(filename);
  const {project,warnings}=M.read(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),id);
  rows.push(probe(id,project,undefined,warnings.length));
}
rows.push(probe('SMF/4096',imported(4096,20),4));
console.log(JSON.stringify({node:process.version,rows},null,2));
