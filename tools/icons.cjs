'use strict';
// Rerun only after changing the original four vector paths. Supports the
// straight-line SVG commands in KeyMidi's own 36 x 36 mark. No image library.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {checksum}=require('../js/audio-file.js');
const asset=name=>path.join(__dirname,'../assets',name);
const svg=fs.readFileSync(asset('keymidi.svg'),'utf8');
function polygon(d){
  const tokens=d.match(/[a-z]|-?\d+(?:\.\d+)?/ig),points=[];
  if(tokens.join('')!==d.replace(/[ ,]/g,''))throw Error('Unexpected SVG path');
  let x=0,y=0;
  while(tokens.length){
    switch(tokens.shift()){
      case 'M':case 'L':x=Number(tokens.shift());y=Number(tokens.shift());break;
      case 'l':x+=Number(tokens.shift());y+=Number(tokens.shift());break;
      case 'h':x+=Number(tokens.shift());break;
      case 'v':y+=Number(tokens.shift());break;
      case 'H':x=Number(tokens.shift());break;
      case 'z':return points;
      default:throw Error('Only straight edges are supported.');
    }
    points.push([x,y]);
  }
  throw Error('Expected a closed path');
}
const shapes=[...svg.matchAll(/<path fill="#([0-9a-f]{6})" d="([^"]+)"/g)].map(([,rgb,d])=>[Buffer.from(rgb,'hex'),polygon(d)]);
if(!svg.includes('viewBox="0 0 36 36"')||shapes.length!==4)throw Error('Check the logo viewBox and paths');
function chunk(name,data){
  const buf=Buffer.alloc(12+data.length);
  buf.writeUInt32BE(data.length);buf.write(name,4);data.copy(buf,8);
  buf.writeUInt32BE(checksum(buf.subarray(4,-4)),buf.length-4);
  return buf;
}
function png(n,frame){
  const header=Buffer.alloc(13);
  header.writeUInt32BE(n);header.writeUInt32BE(n,4);header.set([8,2],8);
  const bg=[16,17,20],rows=Buffer.alloc(n*(n*3+1));
  // Subpixel scanlines at 8x resolution. The original shapes do not overlap.
  const unit=frame/(n*8),pad=(frame-36)/2;
  for(let y=0;y<n;y++){
    const samples=new Int32Array(3*n);
    for(let a=0;a<8;a++){
      const v=(8*y+a+.5)*unit-pad;
      for(const [rgb,points] of shapes){
        const hits=[];
        let [x0,y0]=points.at(-1);
        for(const [x1,y1] of points){
          if((y0>v)!==(y1>v))hits.push(Math.ceil((pad+x0+(v-y0)*(x1-x0)/(y1-y0))/unit-.5));
          x0=x1;y0=y1;
        }
        if(!hits.length)continue;
        if(hits.length!==2)throw Error('Expected one span per row');
        for(let x=Math.min(...hits);x<Math.max(...hits);x++)
          for(let c=0;c<3;c++)samples[(x>>3)*3+c]+=rgb[c]-bg[c];
      }
    }
    for(let j=0;j<samples.length;j++)rows[y*(n*3+1)+1+j]=Math.round(bg[j%3]+samples[j]/64);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',zlib.deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
for(const n of [180,192,512])fs.writeFileSync(asset('keymidi-'+n+'.png'),png(n,44));
fs.writeFileSync(asset('keymidi-maskable.png'),png(512,56));
