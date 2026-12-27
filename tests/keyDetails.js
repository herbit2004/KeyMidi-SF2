'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const settle=async()=>{await frame();await Promise.allSettled(dialog.getAnimations({subtree:true}).map(x=>x.finished));};
  const en=I18n.lang==='en';
  const p=Project.create();p.tracks[0].channel=4;
  p.tracks[0].notes=[60,64,67].map(midiNote=>({midiNote,startTime:0,endTime:2,velocity:100}));
  loadProject(p);await frame();
  const rows=()=>s.current.notes,choose=async()=>{
    s.selected=new Set([rows()[1]]);s.change('selection');await frame();
    $('editNotes').click();await frame();
    const item=$$('#menu button').find(b=>b.innerText.includes(en?'Note properties':'音符属性'));
    check(item&&!item.disabled,'Menu');item.click();await settle();
    check($('kdPitch')?.textContent==='E4'&&$('kdExtra').inert,'Properties');
  };
  await choose();
  const saved=JSON.stringify(s.p);
  const field=name=>$('ask').elements[name];
  const set=(name,v)=>{
    const f=field(name);f.value=v;f.dispatchEvent(new Event('input',{bubbles:true}));
  };
  const extraVisible=()=>$('kdExtra').getAttribute('aria-hidden')==='false';
  const show=async()=>{
    const toggle=$('kdToggle');toggle.click();await settle();
    check(toggle.getAttribute('aria-expanded')==='true'&&!$('kdExtra').inert,'Disclosure');
    check(!!field('source').labels?.length&&extraVisible(),'Missing accessible label');
    if(en)check(!/[\u3400-\u9fff]/.test($('keyDetails').innerText.replace(displayTrackName(s.current),'')),'Untranslated note editor');
  };
  set('vel',90);await show();set('source',48);set('attack',9371);set('lift',252);
  check(field('vel').value==='73'&&field('release').value==='1'&&$('kdFrom').textContent==='C3','14-bit entry');
  set('vel',100);check(+field('attack').value===12827,'LSB retained');
  for(const width of [320,390,1280]){
    window.frameElement.style.width=width+'px';await frame();
    check(dialog.scrollWidth<=dialog.clientWidth+1&&$('keyDetails').scrollWidth<=$('keyDetails').clientWidth+1,'Overflow at '+width);
  }
  if(new URLSearchParams(parent.location.search).has('stage')){
    const frame=window.frameElement;frame.style.transform='none';frame.style.width=(+new URLSearchParams(parent.location.search).get('stage')||780)+'px';return;
  }
  $('cancel').click();await settle();
  check(saved===JSON.stringify(s.p),'Cancel');
  await choose();await show();set('source',48);set('attack',9371);set('lift',252);
  $('ask').requestSubmit();await settle();
  const added=JSON.stringify(s.p);
  const verify=p=>{
    const pairs=[...KeyPressure.prefixes(p.tracks,p)];
    check(pairs.length===3&&pairs.every(([,x])=>x.n.midiNote===64),'Wrong key');
    const pos=pairs.map(([e,x])=>[e.number,e.value,x.off].join('/')).sort().join(' ');
    check(pos==='84/48/false 88/124/true 88/27/false','Unexpected controls '+pos);
  };
  verify(s.p);for(const fmt of [0,1])verify(Midi.read(Midi.write(s.p,fmt).buffer).project);
  s.history();check(JSON.stringify(s.p)===saved,'Undo');s.history(true);check(JSON.stringify(s.p)===added,'Redo');
  report('Properties · 320/390/1280 · 14-bit entry · chord routing · SMF 0/1 · undo');
  Lanes.list('notes');await settle();
  const row=$$('.eventList [data-edit]')[1];row.click();await settle();
  check(field('source').value==='48'&&field('attack').value==='9371','Reopen');
  await show();set('at',1);set('lift','');set('attack','');set('source',60);
  $('ask').requestSubmit();await settle();
  check(s.current.events.length===1&&s.current.events[0].beat===1&&s.current.events[0].value===60,'Control follows key');
  const buttons=$$('.eventList [data-edit]'),hit=buttons.find(b=>b.textContent.includes('E4'));
  check(hit,'Moved note');
  hit.closest('[data-index]').querySelector('[data-delete]').click();await settle();
  check(rows().length===2&&!s.current.events.length,'Removed keys must not leave a CC');
  report('Event list · edit / move / clear / remove');
};
