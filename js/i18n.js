'use strict';

// Chinese copy lives beside its controls. The dictionaries and rules translate
// UI strings only. Files, source preset names, model values and MIDI never pass
// through this adapter on their way to storage or export.
const I18n=(()=>{
  const exact=new Map(),patterns=[],cache=new Map();
  const storage='keymidi.sf2.language',han=/[\u3400-\u9fff、]/u;
  const valid=value=>value==='en'?'en':/^(?:ch|zh|zh-CN)$/i.test(value)?'zh-CN':null;
  let lang='zh-CN';
  if(typeof document!=='undefined'){
    try{lang=valid(localStorage.getItem(storage))||lang;}catch{}
    lang=valid(new URL(document.baseURI).searchParams.get('lang'))||lang;
    document.documentElement.lang=lang;
  }
  function add(entries,rules=[]){
    for(const [name,label] of Object.entries(entries))exact.set(name,label);
    patterns.push(...rules);cache.clear();
  }
  function en(value){
    if(typeof value!=='string' || !han.test(value))return value;
    const text=value.trim();
    let result=exact.get(text)??cache.get(text);
    if(result===undefined){
      result=text;
      // Limit work on very long error logs and untrusted file metadata.
      if(text.length<=2048){
        for(const [re,format] of patterns){
          if(re.test(text)){result=text.replace(re,format);break;}
        }
      }
      if(cache.size>=2048)cache.clear();
      if(text.length<=512)cache.set(text,result);
    }
    if(value===text)return result;
    const pos=value.indexOf(text);
    return value.slice(0,pos)+result+value.slice(pos+text.length);
  }
  const t=value=>lang==='en'?en(value):value;
  const originals=new WeakMap();
  const attrs=['aria-label','aria-description','aria-valuetext','title','placeholder','alt','label'];
  const skip='[translate="no"],script,style,svg,template,textarea,[contenteditable=true]';
  function update(node,key,current){
    if(!current)return;
    const history=originals.get(node),record=history?.get(key);
    if(record && record.output===current){
      if(lang==='en')return;
      history.delete(key);
      current=record.source;
    }else if(lang==='zh-CN')return;
    else{
      if(record)history.delete(key);
      if(!han.test(current))return;
      const output=en(current);
      if(output===current)return;
      if(!history)originals.set(node,new Map());
      originals.get(node).set(key,{source:current,output});
      current=output;
    }
    if(key)node.setAttribute(key,current);
    else{
      const p=node.parentElement;
      // Browser option.value defaults to the visible text.
      if(p.localName==='option' && !p.hasAttribute('value'))p.value=p.value;
      node.data=current;
    }
  }
  function visit(node){
    if(node.nodeType===3){update(node,'',node.data);return;}
    if(node.nodeType!==1 || node.matches(skip))return;
    for(const attr of attrs)if(node.hasAttribute(attr))update(node,attr,node.getAttribute(attr));
    for(let child=node.firstChild;child;child=child.nextSibling)visit(child);
  }
  let observer;
  function apply(){
    observer?.disconnect();
    document.documentElement.lang=lang;
    const button=document.getElementById('language');
    button.title=lang==='en'?'Switch to Chinese':'切换至英文 · Switch to English';
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(lang==='en'));
    visit(document.body);
    if(lang!=='en')return;
    // Only changed text and accessible labels need translation. Keyboard
    // highlights, canvas, meters, position transforms and style are ignored.
    observer??=new MutationObserver(batch=>{
      const pending=new Set();
      for(const m of batch){
        if(m.type==='attributes'){
          if(!m.target.closest(skip))update(m.target,m.attributeName,m.target.getAttribute(m.attributeName));
        }else if(m.type==='characterData')pending.add(m.target);
        else for(const child of m.addedNodes)pending.add(child);
      }
      for(const node of pending){
        if(!node.isConnected || !node.parentElement || pending.has(node.parentElement))continue;
        if(node.nodeType===3 && !han.test(node.data))continue;
        if(!node.parentElement.closest(skip))visit(node);
      }
      observer.takeRecords(); // Ignore only the writes just made during this synchronous pass.
    });
    observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:attrs});
  }
  function bind(refresh){
    const button=document.getElementById('language');
    button.onkeydown=e=>{
      if(e.code==='Enter'||e.code==='Space')e.stopPropagation();
    };
    button.onclick=e=>{
      // Give transport shortcuts back after a pointer click. Keyboard users
      // can activate the focused language switch with Space or Enter.
      if(e.detail)button.blur();
      lang=lang==='en'?'zh-CN':'en';
      try{localStorage.setItem(storage,lang);}catch{}
      // A language deep link is an initial override. An explicit switch wins
      // on refresh without dropping the rest of the shared project URL.
      const url=new URL(location.href);
      if(url.searchParams.has('lang')){
        url.searchParams.set('lang',lang==='en'?'en':'ch');
        try{history.replaceState(history.state,'',url);}catch{}
      }
      apply();refresh();
    };
    apply();
  }
  // Popovers must be localized before their first position measurement.
  function prepare(root){if(lang==='en')visit(root);}
  return {add,en,t,bind,prepare,get lang(){return lang;}};
})();
if(typeof module!=='undefined')module.exports=I18n;
