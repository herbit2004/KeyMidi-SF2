'use strict';

// Transforms for independent surfaces. The console slides at its own bottom
// edge because stretching the entire editor moves its toolbar and timeline.
const Motion=(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const active=new Map();
  const ease='cubic-bezier(.22,.75,.24,1)';
  const enabled=()=>!reduced.matches && !document.hidden && !!Element.prototype.animate;
  function rect(el){
    const {left:x,top:y,width:w,height:h}=el.getBoundingClientRect();
    return w&&h?{x,y,w,h,opacity:+getComputedStyle(el).opacity}:null;
  }
  function cancel(el){
    const task=active.get(el);
    if(!task)return;
    active.delete(el);
    task.animation.cancel();task.cleanup?.();
  }
  function run(el,frames,ms,cleanup,easing=ease){
    const animation=el.animate(frames,{duration:ms,easing,fill:'both'});
    active.set(el,{animation,cleanup});
    animation.onfinish=()=>{if(active.get(el)?.animation===animation)cancel(el);};
  }
  function finish(){for(const el of [...active.keys()])cancel(el);}
  function delta(start,end){
    return 'translate('+(start.x-end.x)+'px,'+(start.y-end.y)+'px) scale('+start.w/end.w+','+start.h/end.h+')';
  }
  const still='translate(0,0) scale(1,1)';
  function rack(change){
    const el=document.getElementById('effects');
    const opening=el.hidden;
    // Use the painted edge on reversal, not the eventual target. Read the
    // current margin before cancellation, then measure the intrinsic height
    // just once. The keyboard and the timeline origin should never move.
    const prior=active.has(el)?getComputedStyle(el):null;
    const start=prior?parseFloat(prior.marginTop):null;
    const opacity=prior?+prior.opacity:opening?0:1;
    cancel(el);
    change();
    el.classList.add('rackSliding');
    el.inert=!opening;
    const margin=parseFloat(getComputedStyle(el).marginTop),height=el.offsetHeight;
    const closed=-height,finish=opening?margin:closed;
    const from=start??(opening?closed:margin);
    const frame=(marginTop,opacity)=>({
      marginTop:marginTop+'px',opacity,
      clipPath:'inset('+Math.max(0,-marginTop)+'px 0 0 0 round 16px)'
    });
    const distance=Math.min(1,Math.abs(finish-from)/Math.max(1,height+margin));
    run(el,[frame(from,opacity),frame(finish,opening?1:0)],145+105*distance,()=>{
      el.inert=false;el.classList.remove('rackSliding');
      if(roll.suspended)Arrangement.measure();else roll.resize();
    });
  }
  // Docked panels move the right edge of the real editor. A scale on
  // #score would also stretch its fixed track rail, notes and hit targets.
  // A negative trailing margin works both in normal flex flow and on a
  // right-anchored overlay. Keep the panel mounted until the exit finishes.
  const docking=()=>!!document.querySelector('.dockSliding');
  function dock(el,show){
    if(el.hidden!==show)return;
    if(!enabled()){finish();el.hidden=!show;return;}
    const reversing=el.classList.contains('dockSliding');
    const prior=reversing?getComputedStyle(el):null;
    const from=prior?parseFloat(prior.marginRight):null;
    const opacity=prior?+prior.opacity:show?0:1;
    cancel(el);
    el.hidden=!show;
    el.classList.add('dockSliding');el.inert=!show;
    const css=getComputedStyle(el);
    const outside=-(parseFloat(css.width)+parseFloat(css.marginLeft));
    const start=from??(show?outside:0);
    const at=(x,opacity)=>({marginRight:x+'px',opacity});
    run(el,[at(start,opacity),at(show?0:outside,show?1:0)],265,()=>{
      el.classList.remove('dockSliding');el.inert=false;
      if(docking())return;
      // Only replace backing pixels once both drawers are at rest.
      if(roll.suspended)Arrangement.measure();else roll.resize();
    },'cubic-bezier(.28,.06,.24,1)');
  }
  // Expansion changes the available editor height. Scaling its parent would
  // briefly rescale every icon, track and ruler and reveal the keyboard at
  // its final position. Instead let one moving edge push the controls below
  // it. On reversal, measure the currently painted edge before cancelling.
  const sizing=()=>$('studio').classList.contains('editorSizing');
  function expand(change){
    const studio=$('studio'),editor=$('editor'),rail=$('tracks'),rack=$('effects');
    const piano=document.querySelector('.performance'),quick=$('quickHarmony');
    const before=rect(editor),scroll=rail.scrollTop;
    const from=rect(quick);
    for(const el of [editor,rack,piano,quick])cancel(el);
    change();
    const after=rect(editor),to=rect(quick);
    if(!before || !after)return;
    const opening=document.body.classList.contains('expanded');
    studio.classList.add('editorSizing');
    piano.inert=rack.inert=opening;
    const ms=155+120*Math.min(1,Math.abs(before.h-after.h)/Math.max(1,piano.offsetHeight));
    if(from || to){
      const gap=parseFloat(getComputedStyle(quick.parentNode).columnGap)||0;
      const key=b=>({opacity:b?.opacity??0,width:(b?.w||0)+'px',marginRight:b?'0px':-gap+'px'});
      quick.classList.add('quickSizing');quick.inert=!to;
      run(quick,[key(from),key(to)],ms,()=>{quick.inert=false;quick.classList.remove('quickSizing');});
    }
    const edge=b=>({height:b.h+'px',marginInline:b.x+'px'});
    run(editor,[edge(before),edge(after)],ms,()=>{
      studio.classList.remove('editorSizing');
      piano.inert=rack.inert=false;
      if(roll.suspended)Arrangement.measure();else roll.resize();
    });
    rail.scrollTop=scroll;
  }
  function move(kind,change){
    if(!enabled()){finish();change();return;}
    if(kind==='rack'){if(sizing())cancel($('editor'));return rack(change);}
    if(kind==='expand')return expand(change);
    if(kind==='mode' && active.has($('effects')))cancel($('effects'));
    const selectors={
      mode:['#score','#stage','.controls','.keyBed','#effects','#mixer','#harmonyPanel'],
      scope:['#scope']
    }[kind];
    const nodes=selectors.map(q=>document.querySelector(q));
    // A transformed ancestor changes the containing block of a fixed exit.
    // Finish only that parent when a different nested panel is interrupted.
    if(kind==='mode')cancel(document.getElementById('editor'));
    const first=nodes.map(rect);
    nodes.forEach(cancel);
    change();
    const last=nodes.map(rect);
    const time=kind==='mode'?310:kind==='scope'?240:270;
    const horizontal=kind==='mode';
    const start=horizontal?'translate(18px,0) scale(.985,1)':'translate(0,-9px) scale(1,.91)';
    const finishAt=horizontal?'translate(-15px,0) scale(.985,1)':'translate(0,-7px) scale(1,.93)';
    const origin={transformOrigin:'0 0'};
    nodes.forEach((el,i)=>{
      const a=first[i],b=last[i];
      if(a && b){
        if(Math.abs(a.w-b.w)+Math.abs(a.h-b.h)+Math.abs(a.x-b.x)+Math.abs(a.y-b.y)<.25 && a.opacity===1)return;
        run(el,[{...origin,transform:delta(a,b),opacity:a.opacity},{...origin,transform:still,opacity:1}],time);
      }else if(a){
        const exiting=el.id==='harmonyPanel'||el.id==='mixer'||el.id==='stage'?'translate(20px,0) scale(.99,1)':finishAt;
        for(const k of ['x','y','w','h'])el.style.setProperty('--exit-'+k,a[k]+'px');
        el.classList.add('departing');el.inert=true;
        run(el,[{...origin,transform:still,opacity:a.opacity},{...origin,transform:exiting,opacity:0}],Math.round(time*.71),()=>{
          el.classList.remove('departing');el.inert=false;
          for(const k of ['x','y','w','h'])el.style.removeProperty('--exit-'+k);
        });
      }else if(b){
        const entering=el.id==='score'?'translate(-15px,0) scale(.99,1)':start;
        run(el,[{...origin,opacity:0,transform:entering},{...origin,opacity:1,transform:still}],time);
      }
    });
  }
  let lastPlot;
  function lane(roll,update){
    const c=roll.canvas;
    if(!enabled()||!c.clientWidth){update();return;}
    if(lastPlot)cancel(lastPlot);
    const previous=roll.height;
    // Only a temporary bitmap is needed for the old plot. The real cursor
    // and live playback remain on the original timeline.
    cancel(c);
    const layer=document.createElement('canvas');
    layer.width=c.width;layer.height=c.height;
    layer.getContext('2d').drawImage(c,0,0);
    layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    lastPlot=layer;c.after(layer);update();
    const origin={transformOrigin:'50% '+roll.ruler+'px'};
    const factor=roll.height/previous;
    run(layer,[{...origin,opacity:1,transform:'scaleY(1)'},{...origin,opacity:0,transform:'scaleY('+factor+')'}],185,()=>{layer.remove();lastPlot=null;});
    run(c,[{...origin,opacity:.5,transform:'scaleY('+(1/factor)+')'},{...origin,opacity:1,transform:'scaleY(1)'}],230);
  }
  function switchPlot(target){
    cancel($('roll'));cancel($('clipsPane'));
    if(lastPlot)cancel(lastPlot);
    if(enabled())run(target,[{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'none'}],175);
  }
  function settleForEditing(){
    cancel($('clipsPane'));
    // Pointer coordinates must be in the final canvas space for the full drag.
    if(lastPlot)cancel(lastPlot);
    for(const el of active.keys())if(!el.inert && (el.id==='roll' || el.contains($('roll'))))cancel(el);
  }
  const settled=()=>Promise.allSettled([...active.values()].map(a=>a.animation.finished));
  window.addEventListener('resize',finish);
  reduced.addEventListener('change',finish);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();});
  return {move,dock,docking,sizing,lane,switchPlot,finish,settled,settleForEditing,enabled};
})();
