import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativeShareGate} from '../web/android-cloud-share-gate.mjs';

const guest = {uid:null,generation:1,token:2,scope:'guest',ready:true};
const owner = {uid:'owner',generation:2,token:3,scope:'user:owner',ready:true};
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function setup(initial=guest,overrides={}){
  let current={...initial};const events=[],calls=[];
  const gate=createNativeShareGate({
    snapshot:()=>({...current}),accountBusy:()=>false,checkStatus:async()=>{},
    call:async(op,args)=>{calls.push([op,args]);return 'ok';},onBusy:x=>events.push(x),...overrides,
  });
  return {gate,events,calls,change:v=>{current={...v};}};
}
const args=s=>({uid:s.uid,generation:s.generation,token:'a'.repeat(32)});
test('guest share operation acquires, validates and releases a single lock',async()=>{
  const {gate,events,calls}=setup();
  const result=await gate.run(gate.snapshot(),(s,invoke)=>invoke('readShare',args(s)));
  assert.equal(result,'ok');assert.equal(gate.busy,false);assert.deepEqual(events,[true,false]);assert.equal(calls.length,1);
});
test('auth/sync activity prevents remote share before status or RPC',async()=>{
  const {gate,events}=setup(owner,{accountBusy:()=>true,checkStatus:async()=>assert.fail()});
  await assert.rejects(gate.run(gate.snapshot(),()=>assert.fail()),{code:'cloud/busy'});
  assert.deepEqual(events,[]);
});
test('parallel runs cannot overlap the first native RPC',async()=>{
  const d=deferred();const {gate}=setup(guest,{call:()=>d.promise});
  const first=gate.run(gate.snapshot(),(s,invoke)=>invoke('readShare',args(s)));
  assert.equal(gate.busy,true);
  await assert.rejects(gate.run(gate.snapshot(),()=>assert.fail()),{code:'cloud/busy'});
  d.resolve('yes');assert.equal(await first,'yes');assert.equal(gate.busy,false);
});
test('status changes scope and prevents callback',async()=>{
  let h;h=setup(guest,{checkStatus:async()=>h.change(owner)});
  await assert.rejects(h.gate.run(h.gate.snapshot(),()=>assert.fail()),{code:'cloud/stale-session'});
  assert.equal(h.gate.busy,false);assert.equal(h.calls.length,0);
});
test('account changes during RPC suppress stale reply and unlock',async()=>{
  const d=deferred(),started=deferred();const h=setup(owner,{call:()=>{started.resolve();return d.promise;}});
  const first=h.gate.run(h.gate.snapshot(),(s,invoke)=>invoke('readShare',args(s)));
  await started.promise;h.change(guest);d.resolve('old account');
  await assert.rejects(first,{code:'cloud/stale-session'});assert.equal(h.gate.busy,false);
});
test('gate rejects auth operations and user/generation spoofing',async()=>{
  const {gate,calls}=setup(owner);
  for(const [op,a] of [['signOut',args(owner)],['readShare',args(guest)],['readShare',{...args(owner),generation:99}]])
    await assert.rejects(gate.run(gate.snapshot(),(_s,invoke)=>invoke(op,a)),{code:'cloud/invalid-request'});
  assert.equal(calls.length,0);
});
test('expired callback cannot invoke a native operation after lock release',async()=>{
  const {gate,calls}=setup();let later;
  await gate.run(gate.snapshot(),(s,invoke)=>{later=()=>invoke('readShare',args(s));});
  await assert.rejects(later(),{code:'cloud/invalid-request'});assert.equal(calls.length,0);
});
test('second RPC inside a transaction is rejected until first settles',async()=>{
  const d=deferred();const {gate}=setup(owner,{call:()=>d.promise});
  await gate.run(gate.snapshot(),async(s,invoke)=>{
    const first=invoke('readShare',args(s));
    await assert.rejects(invoke('readShare',args(s)),{code:'cloud/busy'});
    d.resolve('yes');await first;
  });
  assert.equal(gate.busy,false);
});
