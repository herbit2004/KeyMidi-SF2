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
  function finish(){replacements.clear();for(const el of [...active.keys()])cancel(el);}
  // Reveal only the changed content, never the transport, a playing key
  // or the pointer target of an in-progress edit. Reuse the last painted
  // opacity when a second selection arrives before the first one settles.
  const reveals=new WeakSet(),frames=new WeakMap(),lastBox=new WeakMap();
  const replacements=new Map();
  function reveal(el,offset=4){
    if(!el || !enabled() || !el.isConnected || el.hidden)return;
    if(active.has(el) && !reveals.has(el))return;
    const prior=active.has(el)?getComputedStyle(el):null;
    const opacity=prior?Math.min(.76,+prior.opacity):.46;
    const translate=prior?prior.translate:'0 '+offset+'px';
    cancel(el);reveals.add(el);
    run(el,[{opacity,translate},{opacity:1,translate:'0 0'}],180,()=>reveals.delete(el));
  }
  const shown=el=>el.tagName==='DIALOG'?el.open:!el.hidden;
  function painted(el,box){
    const previous=frames.get(el);
    if(!previous)return box;
    const {from,to,animation}=previous;
    const u=animation.effect.getComputedTiming().progress??0;
    const at=k=>from[k]+(to[k]-from[k])*u;
    return {x:at('x'),y:at('y'),w:at('w'),h:at('h')};
  }
  // Resize the painted silhouette, not the live controls. The clip shrinks
  // into the new surface. On contraction a solid spread fills the part of
  // the old card outside the new bounds. No control clones, ID duplication,
  // scaled text, delayed input, focus changes or layout writes per frame.
  function bridge(el,from,to,content){
    if(!to)return;
    lastBox.set(el,to);
    if(!from || !enabled())return;
    // Menus can move between unrelated anchors and scroll the first frame.
    // Any mask inherited from a previous menu would also clip hit testing.
    if(el.tagName!=='DIALOG'){
      if(content){cancel(el);reveal(el,2);}
      return;
    }
    const dx=from.x-to.x,dy=from.y-to.y;
    const edges=[dy,to.w-from.w-dx,to.h-from.h-dy,dx];
    const dist=Math.max(...edges.map(Math.abs));
    if(content)for(const node of el.children)if(node.tagName!=='STYLE' && !node.hidden)reveal(node,3);
    if(dist<1 || active.has(el) && !frames.has(el))return;
    cancel(el);
    const css=getComputedStyle(el),radius=css.borderTopLeftRadius;
    const mask=a=>'inset('+a.map(n=>n.toFixed(2)+'px').join(' ')+' round '+radius+')';
    const spill=Math.max(0,-Math.min(...edges));
    const shadow='0 0 0 '+Math.ceil(spill)+'px '+css.backgroundColor;
    run(el,[
      {clipPath:mask(edges),boxShadow:shadow},
      {clipPath:mask([0,0,0,0]),boxShadow:shadow}
    ],155+Math.min(95,dist*.32),()=>frames.delete(el));
    frames.set(el,{from,to,animation:active.get(el).animation});
  }
  // Layout classes, translations and dynamically populated controls are
  // installed synchronously by each tool. Read their final size before paint.
  function replacing(el){
    if(!enabled() || replacements.has(el))return;
    const old=painted(el,rect(el));
    if(!old || (!shown(el) && old.opacity<.05))return;
    replacements.set(el,old);
    queueMicrotask(()=>flush(el));
  }
  function flush(el){
    const old=replacements.get(el);
    if(!old)return;
    replacements.delete(el);
    if(!shown(el) || !enabled())return;
    bridge(el,old,rect(el),true);
  }
  const watcher=new ResizeObserver(changes=>{
    for(const {target:el} of changes){
      if(!shown(el)){lastBox.delete(el);continue;}
      const b=rect(el),a=lastBox.get(el);
      if(!b || replacements.has(el))continue;
      if(!a || !enabled() || Math.abs(a.w-b.w)+Math.abs(a.h-b.h)<1){lastBox.set(el,b);continue;}
      bridge(el,painted(el,a),b,false);
    }
  });
  const dialogTarget=document.getElementById('dialog');
  if(dialogTarget)watcher.observe(dialogTarget);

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
  // A rail takes space above an editable view. Lay out the final canvas once,
  // then move it from the edge that was actually painted (also on reversal).
  function inset(view,panel,change){
    if(!enabled()||!view.clientWidth){cancel(view);cancel(panel);change();return;}
    const from=rect(view),prior=rect(panel),origin={transformOrigin:'0 0'};
    cancel(view);cancel(panel);change();
    const to=rect(view),next=rect(panel);
    if(from&&to&&(Math.abs(from.h-to.h)>.1||Math.abs(from.y-to.y)>.1))
      run(view,[{...origin,transform:delta(from,to)},{...origin,transform:still}],195);
    if(next){
      const before=prior?delta(prior,next):'translateY(-8px)';
      run(panel,[{...origin,opacity:prior?.opacity||0,transform:before},{...origin,opacity:1,transform:still}],175);
    }else if(prior){
      panel.inert=true;panel.classList.add('railLeaving');
      const base=rect(panel);
      run(panel,[{...origin,opacity:prior.opacity,transform:base?delta(prior,base):still},
        {...origin,opacity:0,transform:'translateY(-8px)'}],145,()=>{
          panel.classList.remove('railLeaving');panel.inert=false;
        });
    }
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
  // All score views have one physical viewport. Keep the stationary
  // controls live. Blend the actual outgoing pixels (including an
  // interrupted blend) instead of making a stop at an intermediate view.
  function switchPlot(change){
    const shell=$('rollPane'),tools=document.querySelector('.toolbar');
    const clip=!$('clipsPane').hidden,source=$(clip?'clipCanvas':'roll');
    if(!enabled() || !source.clientWidth || !source.clientHeight){
      if(lastPlot)cancel(lastPlot);
      change();return;
    }
    const children=[...tools.children].filter(el=>!el.classList.contains('spacer'));
    const old=children.map(rect),bounds=rect(tools),view=rect(shell);
    const layer=document.createElement('canvas');
    layer.className='plotPrevious';layer.setAttribute('aria-hidden','true');
    const ratio=Math.min(2,source.width/source.clientWidth);
    layer.width=Math.round(shell.clientWidth*ratio);layer.height=Math.round(shell.clientHeight*ratio);
    const p=layer.getContext('2d');
    const copy=(el,b)=>{
      if(!b)return;
      p.globalAlpha=b.opacity;
      p.drawImage(el,(b.x-view.x)*layer.width/view.w,(b.y-view.y)*layer.height/view.h,
        b.w*layer.width/view.w,b.h*layer.height/view.h);
    };
    copy(source,rect(source));
    if(lastPlot){copy(lastPlot,rect(lastPlot));cancel(lastPlot);}
    for(const el of children)cancel(el);
    cancel($('roll'));cancel($('clipsPane'));
    change();
    const next=children.map(rect);
    const swapping=clip!==!$('clipsPane').hidden;
    if(swapping){
      // Read both layouts before starting anything. Outgoing buttons are
      // out of flow, inert and never cloned, so rapid clicks can reverse.
      children.forEach((el,i)=>{
        const a=old[i],b=next[i];
        if(a && !b){
          for(const [key,v] of Object.entries({x:a.x-bounds.x,y:a.y-bounds.y,width:a.w,height:a.h}))
            el.style.setProperty('--plot-'+key,v+'px');
          el.classList.add('plotExit');el.inert=true;
          run(el,[{opacity:a.opacity,translate:'0 0'},{opacity:0,translate:'0 -4px'}],125,()=>{
            el.classList.remove('plotExit');el.inert=false;
            for(const key of ['x','y','width','height'])el.style.removeProperty('--plot-'+key);
          });
        }else if(b && !a){
          run(el,[{opacity:0,translate:'0 4px'},{opacity:0,offset:.16},{opacity:b.opacity,translate:'0 0'}],210);
        }else if(b && a && Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+Math.abs(a.opacity-b.opacity)>.001){
          run(el,[{opacity:a.opacity,translate:(a.x-b.x)+'px '+(a.y-b.y)+'px'},{opacity:b.opacity,translate:'0 0'}],215);
        }
      });
    }
    lastPlot=layer;shell.append(layer);
    run(layer,[{opacity:1},{opacity:0}],225,()=>{layer.remove();if(lastPlot===layer)lastPlot=null;},'cubic-bezier(.32,0,.18,1)');
  }
  // Keep the previous viewport only for structural changes, such as
  // adding or removing a lane. Pointer drawing stays fully synchronous.
  const surfaces=new WeakMap();
  function canvasChange(canvas,update){
    const host=canvas.parentElement;
    if(!enabled() || !canvas.width || !host?.clientWidth || !canvas.clientHeight)return update();
    const footer=canvas.id==='clipCanvas'?$('clipFooter').offsetHeight:0;
    const width=canvas.clientWidth,height=Math.min(host.clientHeight-footer,canvas.clientHeight);
    if(!width || height<=0)return update();
    const x=canvas.width/width,y=canvas.height/canvas.clientHeight;
    const snap=document.createElement('canvas');
    snap.width=canvas.width;snap.height=Math.round(height*y);
    const pen=snap.getContext('2d');
    pen.drawImage(canvas,0,host.scrollTop*y,width*x,snap.height,0,0,snap.width,snap.height);
    const last=surfaces.get(canvas);
    if(last){
      pen.globalAlpha=Number(getComputedStyle(last).opacity);
      pen.drawImage(last,0,0,snap.width,snap.height);cancel(last);
    }
    const result=update();
    snap.setAttribute('aria-hidden','true');snap.className='plotPrevious';
    snap.style.cssText='top:'+host.scrollTop+'px;bottom:auto;width:'+Math.min(width,host.clientWidth)+'px;height:'+Math.min(height,host.clientHeight)+'px';
    host.append(snap);surfaces.set(canvas,snap);
    run(snap,[{opacity:1},{opacity:0}],175,()=>{snap.remove();surfaces.delete(canvas);});
    return result;
  }
  // Track headers and the canvas underneath have the same row geometry.
  // Retire only the old, already painted rows. There is never more than
  // one live set of buttons or a duplicate track ID.
  function trackChange(box,canvas){
    if(!enabled() || !box.clientHeight)return;
    const old=box.parentElement.querySelector('.retiredTracks');
    if(old)cancel(old);
    const prior=document.createElement('div'),scroll=box.scrollTop;
    prior.className='retiredTracks';prior.inert=true;prior.setAttribute('aria-hidden','true');
    prior.style.top=box.offsetTop+'px';prior.style.height=box.offsetHeight+'px';
    prior.append(...box.children);
    box.after(prior);prior.scrollTop=scroll;
    if(canvas)canvasChange(canvas,()=>{});
    run(prior,[{opacity:1},{opacity:0}],175,()=>prior.remove());
  }
  function settleForEditing(){
    cancel($('clipsPane'));
    for(const el of [$('clipCanvas'),$('roll')]){
      const old=surfaces.get(el);
      if(old)cancel(old);
    }
    // Pointer coordinates must be in the final canvas space for the full drag.
    if(lastPlot)cancel(lastPlot);
    for(const el of active.keys())if(!el.inert && (el.id==='roll' || el.contains($('roll'))))cancel(el);
  }
  const settled=async()=>{
    await Promise.resolve();
    return Promise.allSettled([...active.values()].map(a=>a.animation.finished));
  };
  // A viewport resize moves the dialog's origin. Its old coordinates are
  // no longer a content transition, and can be wholly outside the window.
  window.addEventListener('resize',()=>{
    finish();
    if(dialogTarget)lastBox.delete(dialogTarget);
  });
  reduced.addEventListener('change',finish);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();});
  return {move,dock,docking,sizing,lane,reveal,replacing,inset,switchPlot,canvasChange,trackChange,finish,settled,settleForEditing,enabled};
})();
