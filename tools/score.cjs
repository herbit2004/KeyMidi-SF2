'use strict';
// Optional build tool for the in-repo arrangements. The library itself only
// consumes data files. Hand-edited project JSON and SMF need no generator.
const fs=require('node:fs'),path=require('node:path');
const Project=global.Project=require('../js/project');
function serialize(score){
  const p=score.create(Project);
  for(const track of p.tracks){
    if(track.fontId==='ensemble')continue;
    track.fontId='builtin';
    track.fontName='TimGM6mb.sf2';
  }
  // Omit timestamp, device preferences and master volume from public copies.
  // A small number of lines keeps diffs localized to their owning track.
  const {tracks,...header}=p;
  if(score.fx)header.fx=score.fx;
  const parts=tracks.map(({notes,events,...fields})=>JSON.stringify(fields).slice(0,-1)+
    ',\n"notes":['+batches(notes)+'],\n"events":['+batches(events)+']}');
  const text=JSON.stringify(header).slice(0,-1)+',\n"tracks":[\n'+parts.join(',\n')+'\n]}\n';
  Project.parse(JSON.parse(text));
  return text;
}
function batches(rows){
  const parts=[];
  for(let i=0;i<rows.length;i+=16)parts.push(rows.slice(i,i+16).map(row=>JSON.stringify(row)).join(','));
  return parts.join(',\n');
}
if(require.main===module){
  for(const id of process.argv.slice(2)){
    if(!/^[a-z][a-z0-9-]*$/.test(id))throw Error('Invalid score ID');
    const text=serialize(require('../js/'+id));
    fs.writeFileSync(path.join(__dirname,'../songs/'+id+'.json'),text);
    console.log(id,Buffer.byteLength(text));
  }
}
module.exports=serialize;
