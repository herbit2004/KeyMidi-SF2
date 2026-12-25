'use strict';

// Resolve before the first paint, including in the standalone HTML. A preview
// link can override the local preference without writing to it on page load.
const Appearance=(()=>{
  const key='keymidi.sf2.theme';
  const root=document.documentElement;
  const requested=new URLSearchParams(location.search).get('theme') || root.dataset.theme;
  const valid=v=>v==='light' || v==='dark';
  let saved;
  try{saved=localStorage.getItem(key);}catch{}
  const colors={
    base:['#18191d','#ffffff'],
    accidental:['#101114','#f5f6fb'],
    natural:['#141518','#ffffff'],
    scaleRoot:['#b295ff22','#785dfa1f'],
    scaleNote:['#a5baff0c','#668aff0b'],
    rootEdge:['#c3b4ff','#8362ed'],
    scaleEdge:['#9086bf','#c2bcf4'],
    aim:['#60dbff14','#9874ff17'],
    heard:['#66eaca0f','#12cbb81a'],
    keyLit:['#b9eddf','#c7f5ec'],
    ruler:['#191a1f','#f7f8fc'],
    keys:['#212228','#fff'],
    octave:['#2a2b31','#e2e5ef'],
    keyInk:['#11232b','#163e43'],
    rootInk:['#f2f5fa','#313446'],
    noteInk:['#aeb4be','#70768a'],
    lane:['#16171b','#fcfcff'],
    grid:['#ffffff0b','#2226570d'],
    fine:['#ffffff04','#22265706'],
    tick:['#8d96a3','#7c8192'],
    bar:['#373840','#dce0ed'],
    measure:['#edf0f6','#2a3045'],
    rangeLabel:['#8c91a7','#73798d'],
    loopFill:['#a494ff0d','#7158fb0b'],
    loop:['#bcadff','#8871f4'],
    range:['#5e6377','#c2c6d5'],
    loopEdge:['#b7a6ff75','#795cfe60'],
    rangeEdge:['#ffffff24','#565c751f'],
    loopText:['#1a1928','#27214c'],
    dashes:['#34353e','#e4e6f0'],
    divider:['#434751','#dce0ed'],
    laneInk:['#9da5b2','#676e83'],
    hairline:['#ffffff12','#2e315513'],
    selected:['#ffd352','#079fb4'],
    hover:['#ffffffcc','#5747cb'],
    sounding:['#effaff','#079d89'],
    tail:['#13141a88','#ffffff99'],
    muted:['#f6f6fc99','#4b53689c'],
    lowInk:['#e6f4ff','#414862'],
    ink:['#0f1a23','#12152d'],
    highlight:['#fff','#38315c'],
    ramp:['#fff1b7','#4f419a'],
    boxFill:['#54d8ff3d','#0bbfd522'],
    box:['#5bdefa','#0cb7ca'],
    liveWave:['#c099ff','#854ded'],
    playWave:['#54ead2','#00ab99'],
    baseline:['#ffffff22','#636a9029'],
    inspect:['#ffffff77','#444d7688'],
    tempo:['#c1afff','#7956dd'],
    text:['#f2ca86','#ac6621'],
    event:['#6be6cd','#107f7e'],
    label:['#1d1f29','#eeeff8'],
    labelInk:['#cdccd8','#30364a'],
    time:['#e9c186','#ad661c'],
    laneShade:['#14151bdc','#fafbffec'],
    value:['#9da4b1','#61687c'],
    beat:['#ffffff0e','#51447217'],
    ghost:['#aaadbf','#8f92a3'],
    section:['#b8adff','#9073ea'],
    blackKey:['#0004','#3d45670e'],
    zoneInk:['#afb0bf','#61677e'],
    zoneTick:['#ffffff19','#42487020'],
    zones:[['#b3a0ff70','#79dec666','#8cb4ff70','#9cc8ff4f'],['#9575fc77','#24c5b66b','#558eff70','#849aff4f']],
  };
  // Keep canvas styling out of the frame loop and preserve project RGB values.
  const palettes=[0,1].map(i=>Object.fromEntries(Object.entries(colors).map(([k,v])=>[k,v[i]])));
  const swatches={
    '#73a6ff':'#8177fa','#55daba':'#20c5b1','#acd971':'#ef9abf','#ff797d':'#ff815f',
    '#b6b7c2':'#85869d','#bd98ff':'#ac70ee','#90ee90':'#59b88b','#b7d1e0':'#6296c5',
    '#4fd9d3':'#12b9c4','#f0e68c':'#d5ac32','#e1bfe4':'#bd80ce','#62c8ff':'#4898ef',
    '#68e2b3':'#20bd94','#ffb476':'#f09e52','#bc9cff':'#a676f0','#c9df6b':'#94bc38'
  };
  let light,palette;
  function set(value){
    root.dataset.theme=value;
    light=value==='light';
    palette=palettes[+light];
    document.querySelector('meta[name="theme-color"]').content=light?'#f5f6fb':'#101114';
  }
  set(valid(requested)?requested:valid(saved)?saved:'dark');
  const label=()=>light?'切换到深色':'切换到浅色';
  function sync(){
    buttonIcon($('theme'),light?'moon':'sun',label());
  }
  function toggle(){
    const value=light?'dark':'light';
    set(value);
    try{localStorage.setItem(key,value);}catch{}
    if(valid(requested) && /^https?:$/.test(location.protocol)){
      const url=new URL(location.href);
      url.searchParams.set('theme',value);
      try{history.replaceState(history.state,'',url);}catch{}
    }
    sync();
    // Never rebuild the session, bank or audio graph while switching.
    invalidate('appearance');
    if(!s.running && !s.live.size && !matchMedia('(prefers-reduced-motion:reduce)').matches){
      $('studio').animate([{opacity:.68},{opacity:1}],{duration:200,easing:'ease-out'});
    }
  }
  function init(){
    sync();
    $('theme').onclick=toggle;
    $('theme').onkeydown=e=>{if(e.code==='Enter' || e.code==='Space')e.stopPropagation();};
  }
  return {init,toggle,label,get light(){return light;},get palette(){return palette;},
    color:c=>light && Object.hasOwn(swatches,c)?swatches[c]:c};
})();
