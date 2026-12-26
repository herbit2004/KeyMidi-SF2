'use strict';

// Bindings are physical KeyboardEvent codes. Mod accepts either Ctrl or Cmd.
// Keep unmodified performance keys, sustain and navigation out of this table.
class ShortcutBindings {
  static key(e){
    if(!e.code || e.isComposing || e.ctrlKey && e.metaKey || e.getModifierState?.('AltGraph') ||
       /^(?:Shift|Control|Alt|Meta)(Right|Left)$/.test(e.code))return null;
    return (e.ctrlKey||e.metaKey?'Mod+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+e.code;
  }
  static valid(key){
    if(typeof key!=='string' || key.length>32)return false;
    if(key==='' || /^(Enter|Home|Delete|F[234789]|F10)$/.test(key))return true;
    if(!/^(?:Mod\+(?:Alt\+)?|Alt\+)(?:Shift\+)?(?:Key[A-Z]|Digit\d|Slash|Comma|Period|Semicolon|Minus|Equal|BracketLeft|BracketRight|Quote|Backslash|Backquote|Enter)$/.test(key))return false;
    // Protect browser navigation, close/reload, tab control, accessibility
    // and OS actions. Existing app defaults such as Mod+S stay available.
    return !/^(?:Mod\+(?:Shift\+)?(?:Key[QWRTNPHF]|Digit\d|Minus|Equal|BracketLeft|BracketRight|Comma)|Mod\+Shift\+Key[CIJ]|Alt\+(?:Shift\+)?Key[F]|Mod\+Alt\+(?:Shift\+)?Key[ICJQW])$/.test(key);
  }
  static display(key,mac=false){
    if(!key)return '';
    const glyph={Mod:mac?'⌘':'Ctrl',Alt:mac?'⌥':'Alt',Shift:'⇧',BracketLeft:'[',BracketRight:']',
      Comma:',',Period:'.',Slash:'/',Semicolon:';',Backslash:'\\',Minus:'−',Equal:'=',Quote:"'",Backquote:'\x60'};
    return key.split('+').map(code=>glyph[code]||code.replace(/^(?:Digit|Key)/,'')).join(' ');
  }
  constructor(){
    this.defaults=new Map();
    this.aliases=new Map();
    this.current=new Map();
    this.byKey=new Map();
  }
  register(id,key='',aliases=[]){
    if(!/^[a-zA-Z][\w.-]{0,79}$/.test(id)||this.defaults.has(id))throw Error('重复或无效的命令');
    if([key,...aliases].some(k=>!ShortcutBindings.valid(k)))throw Error('快捷键已保留');
    this.defaults.set(id,key);
    this.aliases.set(id,aliases);
    const check=this.inspect(this.defaults);
    if(!check.ok){this.defaults.delete(id);this.aliases.delete(id);throw Error('快捷键冲突');}
    this.current.set(id,key);
    if(!this.set(this.current))this.set(this.defaults);
  }
  inspect(values){
    const byKey=new Map();
    for(const [id,primary] of this.defaults){
      const key=values.get(id);
      if(!ShortcutBindings.valid(key))return {ok:false,id,reason:'reserved'};
      for(const k of key===primary?[key,...this.aliases.get(id)]:[key]){
        if(!k)continue;
        if(byKey.has(k))return {ok:false,id,reason:'conflict',owner:byKey.get(k),key:k};
        byKey.set(k,id);
      }
    }
    return {ok:true,byKey};
  }
  set(values){
    const check=this.inspect(values);
    if(!check.ok)return false;
    this.current=new Map([...this.defaults.keys()].map(id=>[id,values.get(id)]));
    this.byKey=check.byKey;
    return true;
  }
  apply(saved){
    const next=new Map(this.defaults);
    if(saved && typeof saved==='object')for(const [id,key] of Object.entries(saved)){
      if(this.defaults.has(id))next.set(id,key);
    }
    if(this.set(next))return true;
    this.set(this.defaults);return false;
  }
  changed(){
    return Object.fromEntries([...this.current].filter(([k,v])=>v!==this.defaults.get(k)));
  }
  match(e){
    const key=ShortcutBindings.key(e);
    if(!key)return null;
    return this.byKey.get(key)||null;
  }
}
if(typeof module!=='undefined')module.exports=ShortcutBindings;
