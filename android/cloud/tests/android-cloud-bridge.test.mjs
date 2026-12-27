import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createCloudTransport} from '../web/android-cloud-bridge.mjs';

const origin = 'https://appassets.androidplatform.net';
const nonce = '11223344-5566-7788-99aa-bbccddeeff00';
const nonce2 = 'ffeeccbb-aa99-8877-6655-443322110000';
const prefix = 'renax-cloud:';
const matches = code => error => error instanceof Error && error.code === code;

class Host {
  constructor(url = origin + '/app/index.html') {
    this.location = new URL(url);
    this.top = this;
    this.crypto = webcrypto;
    this.listeners = new Map();
    this.timers = new Map();
    this.nextTimer = 1;
  }
  addEventListener(name, fn) { this.listeners.set(name, fn); }
  emit(name, evt = {}) { this.listeners.get(name)?.(evt); }
  setTimeout(fn) { const id = this.nextTimer++; this.timers.set(id, fn); return id; }
  clearTimeout(id) { this.timers.delete(id); }
  expire() {
    const timers = [...this.timers.values()];
    this.timers.clear();
    for (const fn of timers) fn();
  }
}

class Port {
  constructor() { this.closed = false; this.frames = []; }
  start() {}
  close() { this.closed = true; }
  postMessage(raw) { assert.equal(this.closed, false); this.frames.push(JSON.parse(raw)); }
  receive(frame) { this.onmessage?.({data: JSON.stringify(frame)}); }
  raw(data) { this.onmessage?.({data}); }
  get id() { return this.frames[0].id; }
  request() {
    return JSON.parse(this.frames.filter(f => f.kind === 'chunk').map(f => f.data).join(''));
  }
  respond(value, id = this.id) {
    const raw = JSON.stringify(value);
    this.receive({kind:'begin', id, seq:0, len:raw.length});
    let start = 0, seq = 1;
    while (start < raw.length) {
      let end = Math.min(start + 32768, raw.length);
      const high = raw.charCodeAt(end - 1), low = raw.charCodeAt(end);
      if (end < raw.length && high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff) end--;
      this.receive({kind:'chunk', id, seq:seq++, data:raw.slice(start,end)});
      start = end;
    }
    this.receive({kind:'end',id,seq});
  }
}

function setup() {
  const host = new Host(), transport = createCloudTransport(host);
  return {host, transport};
}
function bind(host, n = nonce) {
  assert.equal(host.__renaxCloudAcceptNonce(n), true);
  const port = new Port();
  host.emit('message', {data:prefix+n, origin:'', source:null, ports:[port]});
  return port;
}
const turn = () => Promise.resolve();
const success = result => ({ok:true, result, error:null});
const failure = error => ({ok:false, result:null, error});

test('rejects remote/top-level alternate documents and subframes', async () => {
  for (const url of [origin+'/app/wrong.html', origin+'/app/index.html?foo=1', 'https://evil.example/app/index.html']) {
    const host = new Host(url), transport = createCloudTransport(host);
    assert.equal(host.__renaxCloudAcceptNonce, undefined);
    await assert.rejects(transport.ready(), matches('cloud/unavailable'));
  }
  const host = new Host(); host.top = {};
  await assert.rejects(createCloudTransport(host).ready(), matches('cloud/unavailable'));
});

test('nonce/origin/source/port count validation and one-time handshake', async () => {
  const {host,transport} = setup();
  const waiting = transport.ready();
  assert.equal(waiting, transport.ready());
  assert.equal(host.__renaxCloudAcceptNonce('short'), false);
  assert.equal(host.__renaxCloudAcceptNonce(nonce), true);
  const bad = new Port();
  for (const overrides of [
    {data:prefix+nonce2}, {origin:origin}, {origin:'null'}, {source:host},
    {ports:[]}, {ports:[bad,new Port()]}
  ]) host.emit('message',{data:prefix+nonce,origin:'',source:null,ports:[bad],...overrides});
  assert.equal(bad.onmessage, undefined);
  const port = new Port();
  host.emit('message',{data:prefix+nonce,origin:'',source:null,ports:[port]});
  assert.equal(await waiting,true);
  assert.equal(host.__renaxCloudAcceptNonce(nonce),false);
  host.emit('message',{data:prefix+nonce,origin:'',source:null,ports:[bad]});
  assert.equal(bad.onmessage,undefined);
});

test('ready timeout and late valid connection', async () => {
  const {host,transport} = setup(), waiting = transport.ready();
  host.expire();
  await assert.rejects(waiting,matches('cloud/unavailable'));
  bind(host);
  assert.equal(await transport.ready(),true);
});

test('request and multi-chunk response preserve escaped Unicode and exact length', async () => {
  const {host,transport}=setup(),port=bind(host);
  const sample='😀'.repeat(32768)+'\\"\n'.repeat(20000);
  const request=transport.call('writeRecord',{payload:sample});
  await turn();
  const frames=port.frames;
  assert.equal(frames[0].kind,'begin'); assert.equal(frames[0].len,JSON.stringify({op:'writeRecord',args:{payload:sample}}).length);
  assert.deepEqual(port.request(),{op:'writeRecord',args:{payload:sample}});
  assert.equal(frames.at(-1).kind,'end');
  frames.forEach((f,i)=>assert.equal(f.seq,i));
  for (const f of frames.filter(f=>f.kind==='chunk').slice(0,-1)) assert.ok(f.data.length>=32767&&f.data.length<=32768);
  port.respond(success({payload:sample}));
  assert.deepEqual(await request,{payload:sample});
  assert.equal(host.timers.size,0);
});

test('one RPC including pre-handshake, no queue or simultaneous request', async () => {
  const {host,transport}=setup();
  const first=transport.call('status');
  await assert.rejects(transport.call('status'),matches('cloud/busy'));
  const port=bind(host);
  await turn();
  await assert.rejects(transport.call('signOut'),matches('cloud/busy'));
  port.respond(success({busy:false}));
  assert.deepEqual(await first,{busy:false});
  port.frames=[];
  const again=transport.call('status');
  await turn(); port.respond(success({available:true}));
  assert.deepEqual(await again,{available:true});
});

test('oversize and unsupported request are refused without posting', async () => {
  const {host,transport}=setup(),port=bind(host);
  await assert.rejects(transport.call('genericFirestore',{path:'users'}),matches('cloud/invalid-request'));
  await assert.rejects(transport.call('status',[]),matches('cloud/invalid-request'));
  await assert.rejects(transport.call('writeRecord',{payload:'x'.repeat(4*1024*1024)}),matches('cloud/too-large'));
  assert.equal(port.frames.length,0);
});

test('known fixed server error is exposed without dropping a healthy port', async () => {
  const {host,transport}=setup(),port=bind(host);
  const call=transport.call('status'); await turn();
  port.respond(failure('auth/not-configured'));
  await assert.rejects(call,matches('auth/not-configured'));
  assert.equal(port.closed,false);
});

test('malformed frame or unexpected ID closes the channel', async () => {
  for (const scenario of [
    port=>port.raw('not JSON'),
    port=>port.raw('x'.repeat(200001)),
    port=>port.receive({kind:'begin',id:'unrelated',seq:0,len:10}),
    port=>port.receive({kind:'begin',id:port.id,seq:0,len:8*1024*1024+1}),
    port=>port.receive({kind:'begin',id:port.id,seq:1,len:10}),
    port=>{port.receive({kind:'begin',id:port.id,seq:0,len:10});port.receive({kind:'end',id:port.id,seq:1});},
    port=>{port.receive({kind:'begin',id:port.id,seq:0,len:40000});port.receive({kind:'chunk',id:port.id,seq:1,data:'x'});},
    port=>port.respond({ok:true,result:{},error:'leaked detail'}),
    port=>port.respond(failure('raw sensitive exception'))
  ]) {
    const {host,transport}=setup(),port=bind(host);
    const call=transport.call('status'); await turn(); scenario(port);
    await assert.rejects(call,matches('cloud/invalid-response'));
    assert.equal(port.closed,true);
    assert.equal(host.timers.size,0);
  }
});

test('stale port and queued callbacks cannot settle new document operation', async () => {
  const {host,transport}=setup(),old=bind(host);
  const before=transport.call('status'); await turn();
  const staleHandler=old.onmessage, oldId=old.id;
  const fresh=bind(host,nonce2);
  await assert.rejects(before,matches('cloud/stale-session'));
  assert.equal(old.closed,true);
  const after=transport.call('status'); await turn();
  staleHandler({data:JSON.stringify({kind:'begin',id:oldId,len:10,seq:0})});
  fresh.respond(success({generation:2}));
  assert.deepEqual(await after,{generation:2});
});

test('timeout closes port and a late response is ignored', async () => {
  const {host,transport}=setup(),port=bind(host);
  const call=transport.call('googleSignIn'); await turn();
  const staleHandler=port.onmessage;
  host.expire(); await assert.rejects(call,matches('cloud/timeout'));
  assert.equal(port.closed,true);
  staleHandler({data:'{}'});
  const replacement=bind(host,nonce2),next=transport.call('status');await turn();
  replacement.respond(success({account:null})); assert.deepEqual(await next,{account:null});
});

test('pagehide and changed document reject pending request', async () => {
  for (const scenario of ['hide','navigate']) {
    const {host,transport}=setup(),port=bind(host);
    const call=transport.call('status'); await turn();
    if (scenario==='hide') host.emit('pagehide');
    else {host.location=new URL(origin+'/app/other.html');port.respond(success({}));}
    await assert.rejects(call,matches(scenario==='hide'?'cloud/stale-session':'cloud/invalid-response'));
    assert.equal(port.closed,true);
  }
});

test('unexpected transferred channel on response is closed and request rejected', async () => {
  const {host,transport}=setup(),port=bind(host),extra=new Port();
  const call=transport.call('status');await turn();
  port.onmessage({data:'{}',ports:[extra]});
  await assert.rejects(call,matches('cloud/invalid-response'));
  assert.equal(port.closed,true);assert.equal(extra.closed,true);
});

test('rejects split surrogate pair across response chunks', async () => {
  const {host,transport}=setup(),port=bind(host);
  const call=transport.call('status');await turn();
  port.receive({kind:'begin',id:port.id,seq:0,len:32769});
  port.receive({kind:'chunk',id:port.id,seq:1,data:'a'.repeat(32767)+'\ud83d'});
  port.receive({kind:'chunk',id:port.id,seq:2,data:'\ude00'});
  await assert.rejects(call,matches('cloud/invalid-response'));
  assert.equal(port.closed,true);
});
