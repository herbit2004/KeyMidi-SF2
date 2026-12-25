'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

const source=readFileSync(require.resolve('../js/appearance.js'),'utf8');
function start(search='',saved,blocked=false){
  const dataset={},meta={};
  const writes=[];
  const view=vm.runInNewContext(source+'\nAppearance',{
    URLSearchParams,location:{search},
    localStorage:{
      getItem(){if(blocked)throw Error('Storage blocked');return saved;},
      setItem(...args){writes.push(args);}
    },
    document:{documentElement:{dataset},querySelector:()=>meta}
  });
  return {dataset,view,meta,writes};
}

test('首次打开、无效参数及存储被禁用时保留深色音轨配色',()=>{
  for(const args of [[],['?theme=invalid','other'],['',null,true]]){
    const {dataset,view,meta}=start(...args);
    assert.equal(dataset.theme,'dark');
    assert.equal(view.light,false);
    assert.equal(meta.content,'#101114');
    for(const color of ['#73a6ff','#55daba','#acd971','#ff797d'])assert.equal(view.color(color),color);
  }
});

test('预览链接只影响当前页面，沿用本机偏好且不重写用户音轨色值',()=>{
  const dark=start('?v=1.6.0&theme=dark','light');
  const preview=start('?theme=light','dark');
  assert.equal(dark.view.light,false);
  assert.equal(preview.view.light,true);
  assert.equal(start('','light').view.light,true);
  assert.equal(start('?theme=light',null,true).view.light,true);
  assert.equal(preview.view.color('#5f071e'),'#5f071e');
  assert.equal(dark.writes.length+preview.writes.length,0);
  for(const v of [dark.view,preview.view])assert.notEqual(v.palette.liveWave,v.palette.playWave);
});
