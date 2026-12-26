'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Keys=require('../js/shortcut-bindings'),Project=require('../js/project');
const defaults=()=>{
  const keys=new Keys();keys.register('duplicate','Mod+KeyD');keys.register('undo','Mod+KeyZ');
  keys.register('redo','Mod+Shift+KeyZ',['Mod+KeyY']);keys.register('empty');
  return keys;
};
test('Both keyboard layouts, pedal and navigation remain playable and unavailable as command bindings',()=>{
  const code=name=>/^[a-z]$/.test(name)?'Key'+name.toUpperCase():/^\d$/.test(name)?'Digit'+name:name;
  for(const layout of Project.keys)for(const key of layout)assert.equal(Keys.valid(code(key)),false,key);
  for(const key of ['Space','Ctrl+KeyD','ArrowRight','Escape','Numpad0','Tab','Backspace','Shift+KeyZ','Mod+Shift+KeyI',
    'Mod+KeyW','Mod+KeyQ','Mod+KeyR','Mod+KeyT','Alt+F4','Shift+Tab','Mod+Space','Mod+Backspace','F5','Mod+F1'])
    assert.equal(Keys.valid(key),false,key);
  for(const key of ['F2','Enter','Home','Delete','Mod+KeyK','Alt+Shift+KeyD','Mod+Alt+KeyV','Mod+Slash',''])
    assert.ok(Keys.valid(key),key);
  assert.equal(Keys.key({code:'KeyC',isComposing:true}),null);
  assert.equal(Keys.key({code:'KeyC',ctrlKey:true,altKey:true,getModifierState:s=>s==='AltGraph'}),null);
});
test('Ctrl and Command share physical shortcuts. Modifiers, alternate redo and conflicts are unambiguous.',()=>{
  const k=defaults();
  assert.equal(k.match({code:'KeyD',ctrlKey:true}),'duplicate');
  assert.equal(k.match({code:'KeyD',metaKey:true}),'duplicate');
  assert.equal(k.match({code:'KeyY',metaKey:true}),'redo');
  assert.equal(k.match({code:'KeyZ',ctrlKey:true,shiftKey:true}),'redo');
  assert.equal(k.match({code:'KeyD',metaKey:true,altKey:true}),null);
  const edit=new Map(k.current);edit.set('empty','Mod+KeyY');
  assert.deepEqual(k.inspect(edit),{ok:false,id:'empty',reason:'conflict',owner:'redo',key:'Mod+KeyY'});
  assert.equal(k.set(edit),false);assert.equal(k.match({code:'KeyY',ctrlKey:true}),'redo');
  edit.set('redo','Alt+KeyE');assert.equal(k.set(edit),true);
  assert.equal(k.match({code:'KeyY',ctrlKey:true}),'empty');
  assert.equal(k.match({code:'KeyZ',metaKey:true,shiftKey:true}),null);
  assert.equal(Keys.display('Mod+Shift+KeyZ',true),'⌘ ⇧ Z');assert.equal(Keys.display('Alt+Digit9',false),'Alt 9');
});
test('Valid preferences survive ordering, unbind and swapped shortcuts. Invalid storage falls back atomically.',()=>{
  const k=defaults();
  const prefs={undo:'Mod+KeyD',duplicate:'Mod+KeyZ',empty:'Alt+KeyA',redo:''};
  assert.ok(k.apply(prefs));assert.deepEqual(k.changed(),prefs);
  assert.equal(k.match({code:'KeyY',ctrlKey:true}),null);
  assert.equal(k.match({code:'KeyD',ctrlKey:true}),'undo');
  assert.equal(k.apply({...prefs,empty:'Mod+KeyZ'}),false);assert.deepEqual(k.changed(),{});
  assert.equal(k.apply({duplicate:'Space'}),false);
  assert.equal(k.apply({undo:42}),false);
  assert.throws(()=>k.register('undo','Mod+KeyE'));
  assert.throws(()=>k.register('other','Mod+KeyD'));
  assert.throws(()=>k.register('invalid','Escape'));
  assert.equal(k.match({code:'KeyZ',metaKey:true}),'undo');
  assert.equal(k.inspect(k.current).ok,true);
});
function registry(saved={}){
  const ctx=vm.createContext({
    URL,document:{baseURI:'https://example.test/?lang=en',documentElement:{}},
    navigator:{platform:'MacIntel'},localStorage:{getItem:key=>key.includes('shortcuts')?JSON.stringify(saved):null},
    actionIcons:new Map(),Arrangement:{action(){}},s:{selected:new Set(),undoList:[],redoList:[],clipboard:[]},
    roll:{},trackDrag:null,dialog:{open:false},flyouts:{close(){}},PortableZip:{},ShortcutBindings:Keys
  });
  for(const f of ['i18n','en-ui','en-edit','en-library','portable','revisions','shortcuts'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/'+f+'.js'),'utf8'),ctx,{filename:f});
  ctx.shortcuts=vm.runInContext('Shortcuts',ctx);
  return ctx;
}
test('Command search gets localized names, current keys, contextual eligibility and a callable registration interface',()=>{
  const env=registry({duplicate:'Alt+KeyD',extra:'Mod+Shift+KeyB'}),cmd=env.shortcuts;
  for(const action of cmd.list())assert.doesNotMatch(action.label+' '+action.group,/[\u3400-\u9fff]/);
  assert.equal(cmd.shortcut('duplicate'),'⌥ D');assert.equal(cmd.hint('⌘ D'),'⌥ D');
  assert.equal(cmd.run('duplicate'),false);
  let hits=0;
  env.Arrangement.action=id=>id==='duplicate'?{run:()=>hits++,enabled:true}:null;
  assert.equal(cmd.run('duplicate'),true);assert.equal(hits,1);
  cmd.register({id:'extra',label:'Palette',group:'Workspace',key:'Mod+KeyK',run:()=>hits++});
  assert.equal(cmd.shortcut('extra'),'⌘ ⇧ B');
  assert.equal(cmd.list().find(c=>c.id==='extra').enabled,true);
  const e={code:'KeyB',ctrlKey:true,shiftKey:true,preventDefault(){}};
  assert.equal(cmd.handle(e),true);assert.equal(hits,2);
  assert.equal(cmd.handle({...e,repeat:true}),true);assert.equal(hits,2);
  assert.equal(cmd.handle({...e,target:{closest:()=>true}}),false);
  env.dialog.open=true;assert.equal(cmd.handle(e),false);assert.equal(cmd.run('extra'),false);
  env.dialog.open=false;env.s.recording=true;assert.equal(cmd.run('extra'),false);
  assert.equal(cmd.list().find(c=>c.id==='extra').enabled,false);
  env.s.recording=false;env.roll.down=true;assert.equal(cmd.run('extra'),false);
  assert.equal(hits,2);
});
