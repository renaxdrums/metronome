import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import * as syncCore from '../../../sync-core.js';
import {validateStatus,assertSession,readAllRecords,commitRecord} from '../web/android-cloud-sync.mjs';
import {createNativeShareGate} from '../web/android-cloud-share-gate.mjs';

const user=uid=>({uid,email:null,emailVerified:false,providerData:[{providerId:'google.com'}]});
const status=(uid,generation=1,extra={})=>({busy:false,available:true,remember:false,generation,account:uid?user(uid):null,...extra});
const session={uid:'a',generation:1,token:3,scope:'user:a',ready:true};
const record=(over={})=>({revision:2,deleted:false,payload:'{"type":"catalog","profileIds":[]}',operationId:'op-2',device:'device',updatedAt:null,modifiedAt:0,...over});
const catalog=record();
const page=(entries={},cursor=null)=>({records:entries,nextCursor:cursor});
const same=()=>assertSession(session,session);
const rejectCode=code=>error=>error.code===code;

test('auth snapshots distinguish busy from signed-out and reject malformed identities',()=>{
  assert.equal(validateStatus(status(null,3,{busy:true})).busy,true);
  assert.equal(validateStatus(status(null)).account,null);
  assert.equal(validateStatus(status('alice')).account.uid,'alice');
  assert.throws(()=>validateStatus(status('alice',3,{busy:true})),rejectCode('cloud/invalid-response'));
  assert.throws(()=>validateStatus(status('alice:other')),rejectCode('cloud/invalid-response'));
  assert.throws(()=>validateStatus(status('alice',-1)),rejectCode('cloud/invalid-response'));
});

test('record scan uses exact scope and generation and completes only on empty page',async()=>{
  const results=[page({catalog},'catalog'),page({'profile_%5B%22p%22%5D':record()},'profile_%5B%22p%22%5D'),page()];
  const calls=[];
  const data=await readAllRecords(async(op,args)=>{calls.push([op,args]);return results.shift();},session,same);
  assert.equal(Object.keys(data).length,2);
  assert.deepEqual(calls.map(x=>x[1].afterId),[null,'catalog','profile_%5B%22p%22%5D']);
  assert.ok(calls.every(([op,args])=>op==='listRecords'&&args.uid==='a'&&args.generation===1&&args.pageSize===1));
});
test('stale generation and scope are checked before and after each page',async()=>{
  let current={...session};
  let count=0;
  await assert.rejects(readAllRecords(async()=>{++count;current={...current,generation:2};return page({catalog},'catalog');},session,s=>assertSession(s,current)),rejectCode('cloud/stale-session'));
  assert.equal(count,1);
  assert.throws(()=>assertSession(session,{...session,scope:'guest'}),rejectCode('cloud/stale-session'));
  assert.throws(()=>assertSession(session,{...session,token:4}),rejectCode('cloud/stale-session'));
});
test('bad pages fail closed: repeated cursor, premature end, invalid ID, byte/count caps',async()=>{
  for(const pages of [
    [page({catalog},'catalog'),page({catalog},'catalog')],
    [page({catalog})],
    [page({'__invalid':catalog},'__invalid')],
    [page({catalog},'other')],
    [page({catalog:record({revision:0})},'catalog')],
    [page({catalog:record({payload:'not json'})},'catalog')],
  ])await assert.rejects(readAllRecords(async()=>pages.shift(),session,same),rejectCode('cloud/invalid-response'));
  await assert.rejects(readAllRecords(async()=>page({catalog},'catalog'),session,same,{maxRecords:0}),rejectCode('cloud/invalid-response'));
  await assert.rejects(readAllRecords(async()=>page({catalog},'catalog'),session,same,{maxChars:10}),rejectCode('cloud/invalid-response'));
});
test('write ACK must exactly match operation, payload, expected revision, and session',async()=>{
  const pending={expected:1,payload:catalog.payload,deleted:false,operationId:'op-2'};
  const a=await commitRecord(async(op,args)=>{assert.equal(op,'writeRecord');assert.deepEqual(args,{uid:'a',generation:1,id:'catalog',expectedRevision:1,payload:catalog.payload,deleted:false,operationId:'op-2',device:'device'});return {record:catalog};},session,same,'catalog',pending,'device');
  assert.deepEqual(a.record,catalog);
  for(const result of [{record:record({revision:3})},{record:record({operationId:'other'})},{record:record({payload:'{}'})},{record:catalog,conflict:catalog}])
    await assert.rejects(commitRecord(async()=>result,session,same,'catalog',pending,'device'),rejectCode('cloud/invalid-response'));
  const tombstone=record({revision:0,deleted:true,payload:null,operationId:'',device:''});
  assert.deepEqual(await commitRecord(async()=>({conflict:tombstone}),session,same,'catalog',pending,'device'),{conflict:tombstone});
  let current=session;
  await assert.rejects(commitRecord(async()=>{current={...session,token:10};return {record:catalog};},session,s=>assertSession(s,current),'catalog',pending,'device'),rejectCode('cloud/stale-session'));
});

// Evaluate the exact runtime body used by the generated asset with a narrow,
// deliberately fake DOM/storage/native implementation. No service access.
const runtime=fs.readFileSync(new URL('../web/account-runtime.inc',import.meta.url),'utf8');
function harness(){
  const root={style:{visibility:''},inert:false},events=[],switches=[],calls=[],storage={scope:'guest',healthy:true,state:syncCore.blankState({profiles:[],version:1})};
  let now=1000000;
  let activePlayback=false;
  storage.update=next=>{storage.state=next;};
  storage.reconcile=()=>{};
  let response=status(null);
  const win={dispatchEvent(e){events.push(e.type);}};
  const ctx=vm.createContext({
    window:win,Event:class{constructor(type){this.type=type;}},document:{getElementById:id=>id==='songsRoot'?root:null},
    storage,api:{flushPending:()=>true},core:syncCore,blank:()=>({}),validateStatus,assertSession,createNativeShareGate,readAllRecords,commitRecord,
    deferApply:next=>storage.update(next),playing:()=>activePlayback,guestLibraryForAutomaticRecovery:()=>null,
    localStorage:{getItem:()=>null},guestAutoOwnerKey:"owner",Date:{now:()=>now},
    call:async(op,args)=>{calls.push([op,args]);return typeof response==='function'?response(op,args):response;},ready:async()=>true,
    clearTimeout(){},setTimeout(){},say(){},renderPanel(){},queue(){},friendly:e=>e.message,
    navigator:{onLine:true}
  });
  storage.switchScope=async(next)=>{switches.push(next);storage.scope=next;};
  vm.runInContext("let account=null,generation=0,nativeGeneration=null,verifiedRemote=null,confirmed=false,timer=null,running=false,authBusy=false,deferred=false,firstStatus=true,guestRecoveryUid=null,remember=false,message='local',lastRemoteScan=0,retry=0,device='device';\n"+runtime+"\nwindow.test={settleStatus,refreshIdentity,authAction,authenticate,getSession,verifiedForAccount,sync};",ctx);
  return {win,storage,root,events,switches,calls,setResponse:r=>response=r,advance:ms=>now+=ms,setPlaying:value=>activePlayback=value};
}
test('busy auth never switches into guest, settled status changes scope only with native confirmation',async()=>{
  const h=harness();
  const a=status('alice',3);h.setResponse(a);
  await h.win.test.settleStatus(a);
  assert.equal(h.storage.scope,'user:alice');
  assert.equal(h.win.__renaxCloudAccountReady,true);
  assert.equal(h.root.inert,false);
  await h.win.test.settleStatus(status(null,4,{busy:true}));
  assert.equal(h.storage.scope,'user:alice');
  assert.equal(h.win.__renaxCloudAccountReady,false);
  assert.deepEqual(h.switches,['user:alice']);
});
test('identity discrepancy during scope transition rolls back to guest and keeps ready false',async()=>{
  const h=harness();
  h.setResponse(status('bob',9));
  await assert.rejects(h.win.test.settleStatus(status('alice',8)),rejectCode('cloud/stale-session'));
  assert.equal(h.storage.scope,'guest');
  assert.equal(h.win.__renaxCloudAccountReady,false);
  assert.deepEqual(h.switches,['user:alice','guest']);
  assert.equal(h.root.inert,false);
});
test('rollback failure keeps Track quarantined instead of revealing wrong account',async()=>{
  const h=harness();
  h.storage.switchScope=async(next)=>{if(next==='guest')throw Error('local failure');h.storage.scope=next;};
  h.setResponse(status('bob',9));
  await assert.rejects(h.win.test.settleStatus(status('alice',8)),rejectCode('cloud/stale-session'));
  assert.equal(h.win.__renaxCloudAccountReady,false);
  assert.equal(h.root.inert,true);
  assert.equal(h.root.style.visibility,'hidden');
});

test('integrated account controller shares one lock with auth, and verifies guest status',async()=>{
  const h=harness();h.setResponse(status(null,3));
  await h.win.test.settleStatus(status(null,3));
  const gate=h.win.RENAX_NATIVE_SHARE_SESSION, session=gate.snapshot();
  assert.equal(session.uid,null);assert.equal(session.ready,true);
  let release,started;
  const wait=new Promise(resolve=>{release=resolve;}),begin=new Promise(resolve=>{started=resolve;});
  h.setResponse((op)=>op==='status'?status(null,3):(started(),wait));
  const task=gate.run(session,(s,invoke)=>invoke('readShare',{uid:s.uid,generation:s.generation,token:'a'.repeat(32)}));
  await begin;
  assert.equal(await h.win.test.refreshIdentity(),false);
  await assert.rejects(h.win.test.authAction('googleSignIn',{}),rejectCode('cloud/busy'));
  release({schema:1});await task;
  assert.equal(h.calls.filter(([op])=>op==='readShare').length,1);
});

test('interrupted logout hides previous account until a settled guest session',async()=>{
  const h=harness();const alice=status('alice',3);h.setResponse(alice);
  await h.win.test.settleStatus(alice);
  let reject,started,dispatched=false;
  const wait=new Promise((_resolve,no)=>{reject=no;}),begin=new Promise(resolve=>{started=resolve;});
  h.setResponse(op=>{
    if(op==='signOut'){dispatched=true;started();return wait;}
    return dispatched?status(null,4,{busy:true}):alice;
  });
  const task=h.win.test.authAction('signOut');await begin;
  assert.equal(h.root.inert,true);assert.equal(h.root.style.visibility,'hidden');
  reject(Object.assign(Error('no acknowledgement'),{code:'cloud/deadline'}));await task;
  assert.equal(h.storage.scope,'user:alice');assert.equal(h.root.inert,true);
  assert.equal(h.win.__renaxCloudAccountReady,false);
  h.setResponse(status(null,5));assert.equal(await h.win.test.refreshIdentity(),true);
  assert.equal(h.storage.scope,'guest');assert.equal(h.root.inert,false);
});
test('failed logout with confirmed original identity reopens only that scope',async()=>{
  const h=harness();const alice=status('alice',3);h.setResponse(alice);
  await h.win.test.settleStatus(alice);
  h.setResponse(op=>{if(op==='signOut')throw Error('logout failed');return alice;});
  await h.win.test.authAction('signOut');
  assert.equal(h.storage.scope,'user:alice');assert.equal(h.root.inert,false);
  assert.equal(h.win.__renaxCloudAccountReady,true);
});


test('first scan, repeated edits, manual refresh and periodic due scan retain revision-checked writes',async()=>{
  const h=harness();let remote=catalog;
  h.setResponse((op,args)=>{
    if(op==='status')return status('alice',3);
    if(op==='listRecords')return args.afterId===null?page({catalog:remote},'catalog'):page();
    if(op==='writeRecord'){
      assert.equal(args.expectedRevision,remote.revision);
      remote=record({revision:remote.revision+1,operationId:args.operationId,payload:args.payload});
      return {record:remote};
    }
    throw Error(op);
  });
  const count=op=>h.calls.filter(x=>x[0]===op).length;
  await h.win.test.settleStatus(status('alice',3));
  await h.win.test.sync();assert.equal(count('listRecords'),2);
  for(let i=0;i<5;i++){
    h.storage.state.pending.catalog={expected:remote.revision,payload:JSON.stringify({type:'catalog',profileIds:['p'+i]}),deleted:false,operationId:'edit-'+i,modifiedAt:i+10};
    h.advance(1000);await h.win.test.sync();
    assert.equal(Object.keys(h.storage.state.pending).length,0);
  }
  assert.equal(count('listRecords'),2);assert.equal(count('writeRecord'),5);
  await h.win.test.sync(true);assert.equal(count('listRecords'),4);
  h.advance(299999);await h.win.test.sync();assert.equal(count('listRecords'),4);
  h.advance(1);await h.win.test.sync();assert.equal(count('listRecords'),6);
});

test('write-only path merges concurrent server revision and retries without a full scan',async()=>{
  const h=harness();let remote=record({payload:'{"type":"song","song":{"id":"s"}}'});
  const id='song_s';let conflict=true;
  h.setResponse((op,args)=>{
    if(op==='status')return status('alice',3);
    if(op==='listRecords')return args.afterId===null?page({[id]:remote},id):page();
    if(op==='writeRecord'){
      if(conflict){conflict=false;remote=record({revision:3,payload:'{"type":"song","song":{"id":"s","name":"remote"}}',modifiedAt:1});return {conflict:remote};}
      assert.equal(args.expectedRevision,3);
      remote=record({revision:4,payload:args.payload,operationId:args.operationId});return {record:remote};
    }
    throw Error(op);
  });
  await h.win.test.settleStatus(status('alice',3));await h.win.test.sync();
  const payload='{"type":"song","song":{"id":"s","name":"local"}}';
  h.storage.state.pending[id]={expected:2,payload,deleted:false,operationId:'edit-local',modifiedAt:999};
  await h.win.test.sync();assert.equal(h.storage.state.pending[id].expected,3);
  await h.win.test.sync();assert.equal(h.storage.state.base[id].payload,payload);
  assert.equal(Object.keys(h.storage.state.pending).length,0);
  assert.equal(h.calls.filter(x=>x[0]==='listRecords').length,2);
});

test('failed complete refresh prevents writes until a complete scan succeeds again',async()=>{
  const h=harness();let fail=false;
  h.setResponse((op,args)=>{
    if(op==='status')return status('alice',3);
    if(op==='listRecords'){
      if(fail&&args.afterId!==null)throw Error('interrupted scan');
      return args.afterId===null?page({catalog},'catalog'):page();
    }
    if(op==='writeRecord')return {record:record({revision:3,payload:args.payload,operationId:args.operationId})};
    throw Error(op);
  });
  await h.win.test.settleStatus(status('alice',3));await h.win.test.sync();
  h.storage.state.pending.catalog={expected:2,payload:'{"type":"catalog","profileIds":["p"]}',deleted:false,operationId:'edit',modifiedAt:20};
  fail=true;await h.win.test.sync(true);await h.win.test.sync();
  assert.equal(h.calls.filter(x=>x[0]==='writeRecord').length,0);
  assert.equal(h.win.test.verifiedForAccount(),false);assert.ok(h.storage.state.pending.catalog);
  fail=false;await h.win.test.sync();assert.equal(h.calls.filter(x=>x[0]==='writeRecord').length,1);
});
