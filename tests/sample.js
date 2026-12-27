'use strict';
// A small, deterministic fixture for editing tests. Not shipped with the app.
function sampleProject(){
    const P=typeof module!=='undefined'?require('../js/project'):Project,p=P.create(),track=P.track;
    p.title='四轨测试';p.bpm=96;
    p.tracks.push(track('0:33',1),track('0:48',2),track('128:0',3));
    function put(i,midiNote,startTime,dur,velocity) {
      p.tracks[i].notes.push({midiNote,startTime,endTime:startTime+dur,velocity});
    }
    [[60,64,67],[57,60,64],[57,60,65],[59,62,67]].forEach(([a,b,c],bar)=>{
      const t=bar*4, bass=[48,45,41,43][bar];
      [a,b,c,b,a,c,b,c].forEach((n,i)=>put(0,n,t+i*.5,i===7?.5:.45,[94,70,81,68,93,73,84,64][i]-bar*2));
      put(1,bass,t,1.45,87); put(1,bass+7,t+1.5,.43,71); put(1,bass,t+2,1,88); put(1,bass+7,t+3.5,.44,68);
      // Keep third and fifth audible under the broken piano voicing.
      const guide=[[55,76],[52,72],[48,69],[50,71]][bar];
      put(2,guide[0],t,3.88,43);
      put(2,guide[1],t,1.9,51);put(2,guide[1],t+2,1.9,59);
      for (let beat=0; beat<4; beat++) put(3,beat%2?38:36,t+beat,.25,beat%2?68:82);
    });
    return p;
  }
if(typeof module!=='undefined')module.exports=sampleProject;

// Exercise the same menu and pointer paths as the track view button. The
// repeated target in rapid-switch tests requests a return to the overlay.
function testView(target,exact=false){
  const id=!exact&&Arrangement.mode()===target?'roll':target;
  const tap=b=>{
    // Keep the shared timeline activity tracker balanced. A click alone
    // does not release the pointer held during the menu interaction.
    const init={bubbles:true,cancelable:true,pointerType:'mouse',pointerId:1,button:0,isPrimary:true};
    b.dispatchEvent(new PointerEvent('pointerdown',{...init,buttons:1}));
    b.dispatchEvent(new PointerEvent('pointerup',{...init,buttons:0}));
    b.click();
  };
  tap($('viewMode'));
  const item=document.querySelector('#menu.viewModes:not([hidden]) [data-view="'+id+'"]');
  if(!item)throw Error('Missing view option '+id);
  tap(item);
}
