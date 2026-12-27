'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const engine=require('../js/palette-search'),Keys=require('../js/shortcut-bindings'),P=require('../js/project');
function registry(en=false,saved={}){
  const ctx=vm.createContext({
    URL,document:{baseURI:'https://example.test/?lang='+(en?'en':'ch'),documentElement:{}},
    navigator:{platform:'MacIntel'},localStorage:{getItem:key=>key.includes('shortcuts')?JSON.stringify(saved):null},
    actionIcons:new Map(),Arrangement:{action(){},visible(){return false;}},
    s:{selected:new Set(),undoList:[],redoList:[],clipboard:[],p:P.create(),current:{notes:[]}},
    roll:{},trackDrag:null,dialog:{open:false},flyouts:{close(){}},PortableZip:{},ShortcutBindings:Keys,
    $:()=>({hidden:true}),PaletteSearch:engine
  });
  for(const f of ['i18n','en-ui','en-edit','en-library','portable','revisions','shortcuts','palette'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/'+f+'.js'),'utf8'),ctx,{filename:f});
  ctx.commands=vm.runInContext('Shortcuts',ctx);
  return ctx;
}
test('v3.0 · One registry backs Chinese, English, initials, keyboard chords and full-width queries',()=>{
  for(const en of [false,true]){
    const ctx=registry(en);ctx.s.current.notes.push({midiNote:64});
    const all=ctx.commands.list(true),index=engine.index(all);
    assert.ok(all.length>=50);assert.ok(!index.some(r=>r.id==='palette'));
    if(en)for(const c of all)assert.doesNotMatch(c.label+c.group,/[\u3400-\u9fff]/);
    for(const [query,id] of [['混音台','mixer'],['MiXeR','mixer'],['hyt','mixer'],['hun yin tai','mixer'],['快捷键','shortcuts'],
      ['zdykjj','shortcuts'],['热键','shortcuts'],['导出音频','bounce'],['dcyp','bounce'],['render wav','bounce'],
      ['ＭＩＤＩ 导出','midi'],['Ctrl+S','save'],['cmd z','undo'],['⌘ ⇧ Z','redo'],['sf2 音色','ui.bank'],
      ['gzBj','ui.drums'],['瀑布','perform'],['鼓机','ui.drums'],['添加音轨','ui.add'],['量化','ui.compose'],['曲库','ui.catalog'],
      ['分轨','ui.parts'],['合轨','ui.roll'],['片段','ui.clips'],['track lanes','ui.parts'],['分轨音频','bounce']])
      assert.equal(engine.search(index,query)[0]?.id,id,query+' '+en);
    assert.equal(engine.search(index,'does-not-exist-778345').length,0);
    assert.equal(engine.search(index,'？！').length,0);
  }
});

test('v3.0 · Existing custom shortcuts win. Bare playing keys, sustain, ARIA typing and composition remain untouched',()=>{
  const a=registry().commands;
  assert.equal(a.match({code:'KeyK',ctrlKey:true}),'palette');
  assert.equal(a.match({code:'KeyK',metaKey:true}),'palette');
  assert.equal(a.match({code:'KeyK',metaKey:true,isComposing:true}),null);
  assert.equal(a.handle({code:'KeyK',ctrlKey:true,target:{closest:()=>true}}),false);
  const symbols={'-':'Minus','[':'BracketLeft',']':'BracketRight','=':'Equal','\\':'Backslash',',':'Comma','.':'Period',';':'Semicolon','/':'Slash'};
  for(const layout of P.keys)for(const raw of [...layout,'Space','k']){
    const code=/^[a-z]$/.test(raw)?'Key'+raw.toUpperCase():/^\d$/.test(raw)?'Digit'+raw:symbols[raw]||raw;
    assert.equal(a.match({code}),null,code);
  }
  const b=registry(false,{metronome:'Mod+KeyK',copy:'Alt+KeyC'}).commands;
  assert.equal(b.match({code:'KeyK',metaKey:true}),'metronome');assert.equal(b.shortcut('palette'),'');
  assert.equal(b.match({code:'KeyC',altKey:true}),'copy');
  const c=registry(true,{palette:'Mod+Shift+KeyK'}).commands;
  assert.equal(c.match({code:'KeyK',ctrlKey:true}),null);
  assert.equal(c.match({code:'KeyK',metaKey:true,shiftKey:true}),'palette');
});

test('v3.0 · Extensions can register aliases and dynamic eligibility without modifying search code',()=>{
  const ctx=registry(true),cmd=ctx.commands;
  let ready=false,hits=0;
  cmd.register({id:'extra.score',label:'Staff notation',group:'Score',search:['五线谱','乐谱','MusicXML'],initials:'wxp yp',icon:'note',
    run:()=>hits++,enabled:()=>ready});
  const find=q=>engine.search(engine.index(cmd.list(true)),q)[0];
  assert.equal(find('五线谱').id,'extra.score');assert.equal(find('wxp').enabled,false);
  assert.equal(cmd.run('extra.score'),false);assert.equal(hits,0);
  ready=true;assert.equal(find('MUSICXML').icon,'note');assert.equal(cmd.run('extra.score'),true);assert.equal(hits,1);
  assert.equal(Object.hasOwn(cmd.list().find(a=>a.id==='extra.score'),'search'),false);
  ctx.s.recording=true;assert.equal(find('wxp').enabled,false);assert.ok(find('节拍器').enabled);
});

test('v3.0 · Navigation wraps, skips unavailable items and keeps recent commands unique',()=>{
  const actions=[{id:'a',label:'A',enabled:false},{id:'b',label:'B',enabled:true},{id:'c',label:'C',enabled:false},{id:'d',label:'D',enabled:true}];
  assert.equal(engine.next(actions,1,1),3);assert.equal(engine.next(actions,3,1),1);
  assert.equal(engine.next(actions,-1,-1),3);assert.equal(engine.next([],0,1),-1);
  assert.equal(engine.next(actions.map(a=>({...a,enabled:false})),0,1),-1);
  const records=engine.index(actions);
  assert.deepEqual(engine.search(records,'',['d','d','b']).map(r=>r.id),['d','b','a','c']);
  assert.equal(records[0].id,'a');
});
