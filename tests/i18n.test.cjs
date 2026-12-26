'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const SoundFont=require('../js/sf2'),Project=require('../js/project');
const root=path.join(__dirname,'..');
function locale(search='',preference){
  const document={baseURI:'https://example.test/'+search,documentElement:{}};
  const localStorage={getItem(key){
    assert.equal(key,'keymidi.sf2.language');
    if(preference instanceof Error)throw preference;
    return preference;
  }};
  const env=vm.createContext({URL,document,localStorage});
  for(const module of ['i18n','en-ui','en-edit','en-library']){
    const file=path.join(root,'js',module+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),env,{filename:file});
  }
  return vm.runInContext('({I18n,GM_NAMES,document})',env);
}

test('语言由网址、本机偏好、中文默认值依次决定，存储被禁用时可离线启动',()=>{
  for(const [url,pref,expected] of [
    ['',null,'zh-CN'],['','en','en'],['?lang=en','zh-CN','en'],['?lang=ch','en','zh-CN'],
    ['?lang=zh','en','zh-CN'],['?lang=en',new Error('blocked'),'en'],
    ['',new Error('blocked'),'zh-CN'],['?demo=ferry&lang=unknown','en','en']
  ]){
    const {I18n,document}=locale(url,pref);
    assert.equal(document.documentElement.lang,expected);
    assert.equal(I18n.lang,expected);
    assert.equal(I18n.t('播放 / 暂停  Enter'),expected==='en'?'Play / Pause  Enter':'播放 / 暂停  Enter');
  }
});
test('真实 TimGM6mb 的每个 bank:program 都有对应中英文名称，旧乐器名仍可查询',()=>{
  const {I18n,GM_NAMES}=locale('?lang=en');
  const bytes=fs.readFileSync(path.join(root,'assets/TimGM6mb.sf2'));
  const bank=new SoundFont(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
  assert.equal(bank.presets.length,136);
  assert.deepEqual(Object.keys(GM_NAMES).sort(),[...bank.index.keys()].sort());
  for(const p of bank.presets){
    const [ch,en]=GM_NAMES[p.key];
    assert.equal(I18n.t(ch),en,p.key);
    assert.doesNotMatch(en,/[\u3400-\u9fff]/);
    assert.equal(I18n.t(p.key),p.key);
  }
  for(const a of Project.library){
    assert.doesNotMatch(I18n.t(a.old),/[\u3400-\u9fff]/,a.old);
    assert.ok(GM_NAMES[a.patch],a.id);
  }
});
test('内置工程的曲名、声部、段落及试听位置可用英文显示，不改动项目',()=>{
  const {I18n}=locale('?lang=en');
  const known=new Set(['rhythm','ferry','st-louis','georgia','aint','basin','james','dorma','clair','swan','bells','habanera-jazz','habanera']);
  for(const row of require('../songs/index.json')){
    if(!known.has(row.id))continue; // Adding a third-party score needs no dictionary edit.
    const p=Project.parse(require('../songs/'+row.file)),original=JSON.stringify(p);
    const labels=[row.title,row.credit,row.style,...row.spots.map(s=>s.title),...p.sections.map(s=>s.name),
      ...p.markers.map(m=>m.text),...p.tracks.flatMap(t=>[t.name,...t.clips.map(s=>s.name)])];
    for(const label of labels)assert.doesNotMatch(I18n.t(label),/[\u3400-\u9fff]/,row.id+' '+label);
    assert.equal(JSON.stringify(p),original);
  }
});
test('动态消息保留原有空格，文件和未知名称原样显示',()=>{
  const {I18n}=locale('?lang=en');
  for(const [input,expected] of [
    ['  新建 ','  New '],['\t1 个音符\n','\t1 note\n'],['5 个音符','5 notes'],
    ['转位段落甲 91','转位段落甲 91'],['夜航试听.mp3','夜航试听.mp3'],['C#maj7/G#','C#maj7/G#'],
    ['加载失败.sf2','加载失败.sf2'],['0:27','0:27'],['__proto__','__proto__']
  ])assert.equal(I18n.t(input),expected);
});
