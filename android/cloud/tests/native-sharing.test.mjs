import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertShareSession, readOwnedShares, readShare, createShare, changeShare,
  publicNativeShareLink, parseNativeShareLink,
} from '../web/android-cloud-sharing.mjs';

const owner={uid:'alice',scope:'user:alice',generation:3,token:5,ready:true};
const guest={uid:null,scope:'guest',generation:2,token:4,ready:true};
const token=n=>n.toString(16).padStart(32,'0');
const payload=JSON.stringify({id:'playlist',name:'Démo',songs:[]});
const shareDoc={schema:1,revision:1,payload,revoked:false};
const meta=(n,extra={})=>({shareId:token(n),profileId:'playlist',revision:1,revoked:false,...extra});
const same=session=>assertShareSession(session,session);
const rejectCode=code=>error=>error.code===code;

test('canonical sharing links use only the public RENAX URL',()=>{
  const id=token(1),link='https://renaxdrums.github.io/metronome/#renax-share='+id;
  assert.equal(publicNativeShareLink(id),link);
  assert.equal(parseNativeShareLink(link),id);
  for(const other of [
    null,1,id,'#renax-share='+id,link+'\n',link+'?x=1',link+'#x',
    link.replace('https:','http:'),link.replace('github.io','github.io.evil.example'),
    link.replace('github.io','github.io:443'),link.replace('metronome/','metronome/index.html'),
    link.replace('metronome/#','metronome/?x=1#'),link.replace('https://','https://user@'),
    'https://appassets.androidplatform.net/app/index.html#renax-share='+id,
    publicNativeShareLink(token(10)).slice(0,-1)+'A'
  ])assert.equal(parseNativeShareLink(other),null);
  for(const bad of [null,1,'',token(1)+'\n',token(10).toUpperCase()])
    assert.throws(()=>publicNativeShareLink(bad),rejectCode('cloud/invalid-request'));
});

test('share session validates guest and owner, rejects every scope or identity transition',()=>{
  assert.doesNotThrow(()=>assertShareSession(owner,owner));
  assert.doesNotThrow(()=>assertShareSession(guest,guest));
  for(const next of [
    guest,{...owner,uid:'bob',scope:'user:bob'},{...owner,scope:'guest'},
    {...owner,token:6},{...owner,generation:4},{...owner,ready:false},
    {...owner,token:-1},{...owner,uid:'alice\n',scope:'user:alice\n'}
  ])assert.throws(()=>assertShareSession(owner,next),rejectCode('cloud/stale-session'));
  assert.throws(()=>assertShareSession({...guest,scope:'user:null'},{...guest,scope:'user:null'}),rejectCode('cloud/stale-session'));
  assert.throws(()=>assertShareSession({...owner,ready:false},owner),rejectCode('cloud/stale-session'));
});

test('owner scan follows native cursor, keeps revoked stubs and repeated profile IDs',async()=>{
  const full=Array.from({length:8},(_,i)=>meta(i+1));
  const tail=[meta(9,{revoked:true,revision:2})];
  const pages=[{shares:full,nextCursor:token(8)},{shares:tail,nextCursor:null}];
  const calls=[];
  const result=await readOwnedShares(async(op,args)=>{calls.push([op,args]);return pages.shift();},owner,same);
  assert.deepEqual(result,[...full,...tail]);
  assert.deepEqual(calls,[
    ['listOwnedShares',{uid:'alice',generation:3,afterId:null,pageSize:8}],
    ['listOwnedShares',{uid:'alice',generation:3,afterId:token(8),pageSize:8}]
  ]);
});

test('owner scan permits empty terminal page following an exact full page',async()=>{
  const expected=Array.from({length:8},(_,i)=>meta(i+1));
  const pages=[{shares:expected,nextCursor:token(8)},{shares:[],nextCursor:null}];
  assert.deepEqual(await readOwnedShares(async()=>pages.shift(),owner,same),expected);
  assert.deepEqual(await readOwnedShares(async()=>({shares:[],nextCursor:null}),owner,same),[]);
});

test('owner scan accepts 100 lifetime shares including revoked stubs; denies 101',async()=>{
  for(const count of [100,101]){
    const all=Array.from({length:count},(_,i)=>meta(i+1));
    let offset=0;
    const run=readOwnedShares(async()=>{
      const shares=all.slice(offset,offset+8);offset+=8;
      return {shares,nextCursor:shares.length===8?shares.at(-1).shareId:null};
    },owner,same);
    if(count===100)assert.equal((await run).length,100);
    else await assert.rejects(run,rejectCode('cloud/invalid-response'));
  }
});

test('owner scan rejects malformed, repeated, descending, or incomplete pages',async()=>{
  const full=Array.from({length:8},(_,i)=>meta(i+1));
  const first={shares:full,nextCursor:token(8)};
  for(const pages of [
    [{shares:full,nextCursor:null}],
    [{shares:[meta(1)],nextCursor:token(1)}],
    [{shares:full,nextCursor:token(7)}],
    [first,{shares:[meta(8)],nextCursor:null}],
    [{shares:[meta(2),meta(1)],nextCursor:null}],
    [{shares:[{...meta(1),ownerUid:'other'}],nextCursor:null}],
    [{shares:[meta(1,{profileId:''})],nextCursor:null}],
    [{shares:[meta(1,{revision:0})],nextCursor:null}],
    [{shares:[meta(1,{revoked:'false'})],nextCursor:null}],
    [{shares:[meta(1,{shareId:'wrong'})],nextCursor:null}],
    [{shares:[...full,meta(9)],nextCursor:null}],
    [{shares:[]}],
  ])await assert.rejects(readOwnedShares(async()=>pages.shift(),owner,same),rejectCode('cloud/invalid-response'));
});

test('owned share scan exposes no partial data after transport failure or switched account',async()=>{
  const full=Array.from({length:8},(_,i)=>meta(i+1));
  let calls=0;
  const network=Object.assign(new Error('offline'),{code:'cloud/network'});
  await assert.rejects(readOwnedShares(async()=>{
    if(++calls===1)return {shares:full,nextCursor:token(8)};
    throw network;
  },owner,same),error=>error===network);
  assert.equal(calls,2);
  let live=owner;calls=0;
  await assert.rejects(readOwnedShares(async()=>{
    ++calls;live={...owner,token:owner.token+1};return {shares:full,nextCursor:token(8)};
  },owner,s=>assertShareSession(s,live)),rejectCode('cloud/stale-session'));
  assert.equal(calls,1);
});

test('guest and owner read the same public document with their exact native scope',async()=>{
  for(const session of [guest,owner]){
    const result=await readShare(async(op,args)=>{
      assert.equal(op,'readShare');
      assert.deepEqual(args,{uid:session.uid,generation:session.generation,token:token(1)});
      return shareDoc;
    },session,same,token(1));
    assert.deepEqual(result,shareDoc);
  }
  let calls=0;
  await assert.rejects(readOwnedShares(async()=>{calls++;},guest,same),rejectCode('auth/not-signed-in'));
  assert.equal(calls,0);
});

test('public read fails closed on revoked, oversize, malformed or unexpected response data',async()=>{
  const tooBigUtf8=JSON.stringify({id:'playlist',name:'€'.repeat(340000),songs:[]});
  const tooDeep=JSON.stringify({id:'playlist',name:'X',songs:[],deep:Array.from({length:35}).reduce(acc=>[acc],0)});
  for(const result of [
    {...shareDoc,schema:2},{...shareDoc,revision:0},{...shareDoc,revision:1.2},
    {...shareDoc,revoked:true},{...shareDoc,payload:'null'},
    {...shareDoc,payload:JSON.stringify({id:'playlist',name:'X',songs:{}})},
    {...shareDoc,payload:tooBigUtf8},{...shareDoc,payload:tooDeep},
    {...shareDoc,payload:'a'.repeat(800001)},{...shareDoc,ownerUid:'alice'}
  ])await assert.rejects(readShare(async()=>result,owner,same,token(1)),rejectCode('cloud/invalid-response'));
  let calls=0;
  await assert.rejects(readShare(async()=>{calls++;},guest,same,'fake'),rejectCode('cloud/invalid-request'));
  assert.equal(calls,0);
});

test('create requires owner, original matching profile, valid payload, exact token ACK and revision 1',async()=>{
  const id=token(1);
  assert.deepEqual(await createShare(async(op,args)=>{
    assert.equal(op,'createShare');
    assert.deepEqual(args,{uid:'alice',generation:3,token:id,profileId:'playlist',payload});
    return {shareId:id,revision:1};
  },owner,same,id,'playlist',payload),{shareId:id,revision:1});
  let calls=0;
  const noCall=async()=>{calls++;};
  await assert.rejects(createShare(noCall,guest,same,id,'playlist',payload),rejectCode('auth/not-signed-in'));
  for(const [profile,body] of [
    ['other',payload],['shared_'+token(1),JSON.stringify({id:'shared_'+token(1),name:'X',songs:[]})],
    ['playlist','{}'],['playlist',JSON.stringify({id:'playlist',name:'€'.repeat(340000),songs:[]})]
  ])await assert.rejects(createShare(noCall,owner,same,id,profile,body),rejectCode('cloud/invalid-request'));
  assert.equal(calls,0);
  for(const ack of [{shareId:token(2),revision:1},{shareId:id,revision:2},{shareId:id,revision:1,revoked:false}])
    await assert.rejects(createShare(async()=>ack,owner,same,id,'playlist',payload),rejectCode('cloud/invalid-response'));
});

test('change accepts exact updates and native unchanged-payload response; revoke requires true and empties payload',async()=>{
  const id=token(1);
  for(const [ack,revision] of [
    [{shareId:id,revision:1},1],
    [{shareId:id,revision:3,revoked:false},3]
  ]){
    assert.deepEqual(await changeShare(async(op,args)=>{
      assert.equal(op,'changeShare');
      assert.deepEqual(args,{uid:'alice',generation:3,token:id,profileId:'playlist',payload,revoke:false});
      return ack;
    },owner,same,id,'playlist',payload,false),{shareId:id,revision,revoked:false});
  }
  const revoked=await changeShare(async(op,args)=>{
    assert.equal(op,'changeShare');
    assert.deepEqual(args,{uid:'alice',generation:3,token:id,profileId:'playlist',payload:null,revoke:true});
    return {shareId:id,revision:2,revoked:true};
  },owner,same,id,'playlist','',true);
  assert.deepEqual(revoked,{shareId:id,revision:2,revoked:true});
  for(const ack of [{shareId:id,revision:2},{shareId:id,revision:1,revoked:true},{shareId:id,revision:2,revoked:false}])
    await assert.rejects(changeShare(async()=>ack,owner,same,id,'playlist',null,true),rejectCode('cloud/invalid-response'));
  let calls=0;
  await assert.rejects(changeShare(async()=>{calls++;},owner,same,id,'playlist',payload,true),rejectCode('cloud/invalid-request'));
  await assert.rejects(changeShare(async()=>{calls++;},guest,same,id,'playlist',null,true),rejectCode('auth/not-signed-in'));
  assert.equal(calls,0);
});

test('every read/write rejects account changes after response; a stale session is never retried',async()=>{
  const id=token(1);
  for(const [fn,args,ack] of [
    [readShare,[id],shareDoc],
    [createShare,[id,'playlist',payload],{shareId:id,revision:1}],
    [changeShare,[id,'playlist',null,true],{shareId:id,revision:2,revoked:true}]
  ]){
    let live=owner,calls=0;
    await assert.rejects(fn(async()=>{calls++;live={...owner,generation:4};return ack;},owner,s=>assertShareSession(s,live),...args),rejectCode('cloud/stale-session'));
    assert.equal(calls,1);
  }
  let calls=0;
  await assert.rejects(readShare(async()=>{calls++;throw Object.assign(new Error('network'),{code:'cloud/network'});},guest,()=>{if(calls)throw Object.assign(new Error('stale'),{code:'cloud/stale-session'});},id),rejectCode('cloud/stale-session'));
});

test('lost ACK and quota/App Check errors are propagated, no automatic retry or fallback write',async()=>{
  const id=token(1);
  for(const code of ['cloud/deadline','cloud/resource-exhausted','cloud/permission-denied','cloud/unavailable','cloud/app-check-unavailable']){
    const err=Object.assign(new Error(code),{code});
    let calls=0;
    const failed=async()=>{calls++;throw err;};
    await assert.rejects(createShare(failed,owner,same,id,'playlist',payload),error=>error===err);
    assert.equal(calls,1);
    await assert.rejects(changeShare(failed,owner,same,id,'playlist',payload,false),error=>error===err);
    assert.equal(calls,2);
  }
});
