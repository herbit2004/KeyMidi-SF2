'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const ProjectVault=require('../js/vault'),Project=global.Project=require('../js/project');
const Session=require('../js/session');
test('版本摘要独立于内容，UTF-8 大小、音轨数和音符数准确',()=>{
  const p=require('./sample')();
  const text=Project.json(p,'test',{},0);
  const m=ProjectVault.describe(p,text);
  assert.equal(m.tracks,4);assert.equal(m.notes,76);assert.equal(m.bytes,Buffer.byteLength(text));
  assert.equal(m.title,p.title);assert.equal(m.text,undefined);
  assert.notEqual(ProjectVault.key(),ProjectVault.key());
});
test('撤销跨工程切换时本地身份一并还原，导出不包含本机 ID',()=>{
  const audio={silence(){}};
  const session=new Session(audio,()=>{},()=>{});
  const a={work:'work-A'},b={work:'work-B'};
  session.load(Project.create(),a);session.load(Project.create(),b);
  assert.equal(session.documentRef,b);session.history();assert.equal(session.documentRef,a);
  session.history(true);assert.equal(session.documentRef,b);
  assert.ok(!Project.json(session.p).includes('work-B'));
});
test('禁用存储和配额错误可恢复，失败不会留住被拒绝的数据库连接',async()=>{
  await assert.rejects(new ProjectVault(null).database(),/JSON/);
  assert.match(ProjectVault.message({name:'QuotaExceededError'}),/空间不足/);
  assert.match(ProjectVault.message({name:'SecurityError'}),/本地存储/);
  let attempts=0;
  const fake=new ProjectVault({open(){attempts++;throw Error('blocked');}});
  await assert.rejects(fake.database());await assert.rejects(fake.database());assert.equal(attempts,2);
});
