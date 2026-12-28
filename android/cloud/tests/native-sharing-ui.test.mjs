import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';

const token='a'.repeat(32),url='https://renaxdrums.github.io/metronome/#renax-share='+token;
const documentFor=(revision,name='Received')=>({schema:1,revision,payload:JSON.stringify({id:'profile',name,songs:[]}),revoked:false});
const user=(uid='alice',n=1)=>({uid,generation:n,token:n,scope:'user:'+uid,ready:true});
const guest={uid:null,generation:2,token:2,scope:'guest',ready:true};
function same(a,b){
  assert.equal(a.uid,b.uid);assert.equal(a.token,b.token);assert.equal(a.generation,b.generation);assert.equal(a.scope,b.scope);assert.ok(b.ready);
}
class Element extends EventTarget{
  constructor(tag){super();this.tag=tag;this.children=[];this.attributes={};this.textContent='';this.value='';this.open=false;}
  setAttribute(k,v){this.attributes[k]=v;}
  append(...elements){for(const e of elements){e.parent=this;this.children.push(e);}}
  after(e){const i=this.parent.children.indexOf(this);e.parent=this.parent;this.parent.children.splice(i+1,0,e);}
  remove(){if(this.parent){const i=this.parent.children.indexOf(this);if(i>=0)this.parent.children.splice(i,1);this.parent=null;}}
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatchEvent(new Event('close'));}
  focus(){} select(){}
}
function find(root,predicate){
  if(predicate(root))return root;
  for(const node of root.children){const found=find(node,predicate);if(found)return found;}
}
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
async function harness(t,{initial=user(),rpc=async()=>{throw Error('Unexpected RPC');}}={}){
  const root=await mkdtemp(join(tmpdir(),'renax-share-ui-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const sources=[
    ['../web/playlist-sharing-native.mjs','controller.mjs'],
    ['../web/android-cloud-sharing.mjs','android-cloud-sharing.mjs'],
    ['../../../playlist-sharing-core.mjs','playlist-sharing-core.mjs']
  ];
  for(const [src,dst] of sources)await copyFile(fileURLToPath(new URL(src,import.meta.url)),join(root,dst));
  let current=initial,writes=0,flushTick;
  const calls=[],local=new Map(),body=new Element('body'),window=new EventTarget();
  const api={library:{version:1,activeProfile:'profile',profiles:[{id:'profile',name:'Original',songs:[]}]},
    validateLibrary(lib){assert.ok(Array.isArray(lib.profiles));},preparing:false,flushPending(){return true;},
    replaceLibrary(lib){this.library=lib;},restoreNavigation(){}};
  const storage={ready:Promise.resolve(),get scope(){return current.scope;},
    readOnly:false,rawToken:0,write(){writes++;this.rawToken++;}};
  window.RENAX_STORAGE=storage;window.RENAX_SONGS=api;
  window.RENAX_NATIVE_SHARE_SESSION={
    snapshot:()=>({...current}),
    async run(session,action){
      const check=s=>same(s,current);
      check(session);
      const result=await action(session,async (op,args)=>{
        check(session);calls.push({op,args});
        return rpc(op,args,local);
      },check);
      check(session);
      return result;
    }
  };
  const globals={window,document:{body,activeElement:null,createElement:tag=>new Element(tag)},
    localStorage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)},
    navigator:{onLine:true},crypto:{randomUUID},
    CustomEvent:class extends Event{constructor(name,opts){super(name);this.detail=opts.detail;}},
    setInterval:fn=>{flushTick=fn;return 0;},isPlaying:false};
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  await import(pathToFileURL(join(root,'controller.mjs')));
  const share=window.RENAX_PLAYLIST_SHARING;
  return {share,storage,api,calls,local,body,writes:()=>writes,flush:()=>flushTick(),
    changeSession(value){current=value;window.dispatchEvent(new Event('renax-cloud-account-ready'));},
    async click(label){const button=find(body,e=>e.tag==='button'&&e.textContent===label);assert.ok(button,label);button.onclick();await settle();},
    has(label){return Boolean(find(body,e=>e.tag==='button'&&e.textContent===label));}};
}
test('guest chooser permits receiving a canonical link without creating a share',async t=>{
  const h=await harness(t,{initial:guest,rpc:async (op)=>{assert.equal(op,'readShare');return documentFor(1);}});
  h.share.share('profile');assert.ok(h.has('Recevoir un lien'));assert.ok(!h.has('Publier / actualiser'));assert.equal(h.calls.length,0);
  await h.click('Recevoir un lien');
  const input=find(h.body,e=>e.tag==='input');input.value=url;
  await h.click('Recevoir');
  assert.equal(h.calls.length,1);assert.equal(h.calls[0].args.uid,null);
  assert.equal(h.api.library.profiles.find(p=>p.id==='shared_'+token).name,'Received');
  assert.equal(h.writes(),1);
});
test('lost creation acknowledgement retains one token and scans before retry',async t=>{
  let stored=null,created=0;
  const h=await harness(t,{rpc:async(op,args,local)=>{
    if(op==='listOwnedShares')return {shares:stored?[stored]:[],nextCursor:null};
    if(op==='createShare'){
      created++;
      assert.ok([...local.values()].some(value=>value.includes(args.token)));
      stored={shareId:args.token,profileId:args.profileId,revision:1,revoked:false};
      throw Error('Acknowledgement lost');
    }
    if(op==='changeShare'){
      assert.equal(args.token,stored.shareId);
      return {shareId:stored.shareId,revision:1};
    }
    assert.fail(op);
  }});
  h.share.share('profile');assert.equal(h.calls.length,0);await h.click('Publier / actualiser');
  assert.equal(created,1);
  h.share.share('profile');await h.click('Publier / actualiser');
  assert.equal(created,1);
  assert.deepEqual(h.calls.map(x=>x.op),['listOwnedShares','createShare','listOwnedShares','changeShare']);
  assert.ok(find(h.body,e=>e.tag==='input'&&e.value.endsWith(stored.shareId)));
});
test('account change during native read prevents importing into new account',async t=>{
  let release;
  const h=await harness(t,{rpc:async()=>new Promise(resolve=>{release=resolve;})});
  const result=h.share.importLink(url);
  await settle();
  h.changeSession(user('bob',3));
  release(documentFor(1));
  await result;
  assert.equal(h.writes(),0);
  assert.equal(h.api.library.profiles.length,1);
});
test('deferred old account document never crosses account and older revisions do not overwrite',async t=>{
  let revision=2;
  const h=await harness(t,{rpc:async()=>documentFor(revision,'v'+revision)});
  globalThis.isPlaying=true;
  await h.share.importLink(url);assert.equal(h.writes(),0);
  h.changeSession(user('bob',3));
  globalThis.isPlaying=false;await h.flush();assert.equal(h.writes(),0);
  await h.share.importLink(url);assert.equal(h.writes(),1);
  revision=1;await h.share.importLink(url);assert.equal(h.writes(),1);
  assert.equal(h.api.library.profiles.find(p=>p.id==='shared_'+token).name,'v2');
});
test('received playlist can be manually refreshed by its share dialog, never republished',async t=>{
  let revision=1;
  const h=await harness(t,{rpc:async(op,args)=>{
    assert.equal(op,'readShare');assert.equal(args.token,token);
    return documentFor(revision,'v'+revision);
  }});
  await h.share.importLink(url);
  revision=2;
  h.share.share('shared_'+token);
  assert.ok(h.has('Actualiser cette playlist'));assert.ok(!h.has('Publier / actualiser'));
  await h.click('Actualiser cette playlist');
  assert.equal(h.api.library.profiles.find(p=>p.id==='shared_'+token).name,'v2');
  assert.deepEqual(h.calls.map(x=>x.op),['readShare','readShare']);
});
test('same server revision repairs locally restored content',async t=>{
  const h=await harness(t,{rpc:async()=>documentFor(3,'current')});
  await h.share.importLink(url);
  const old=h.api.library.profiles.find(p=>p.id==='shared_'+token);
  old.name='restored older local value';
  await h.share.importLink(url);
  assert.equal(h.api.library.profiles.find(p=>p.id==='shared_'+token).name,'current');
  assert.equal(h.writes(),2);
});
test('revocation sends empty payload and preserves the local playlist',async t=>{
  let row={shareId:token,profileId:'profile',revision:1,revoked:false};
  const h=await harness(t,{rpc:async(op,args)=>{
    if(op==='listOwnedShares')return {shares:[row],nextCursor:null};
    if(op==='changeShare'){
      assert.equal(args.token,token);
      if(args.revoke){assert.equal(args.payload,null);row={...row,revision:2,revoked:true};}
      return {shareId:token,revision:row.revision,revoked:row.revoked};
    }
    assert.fail(op);
  }});
  h.share.share('profile');await h.click('Publier / actualiser');
  await h.click('Désactiver ce lien');await h.click('Désactiver');
  assert.equal(row.revoked,true);assert.equal(h.api.library.profiles[0].name,'Original');
  assert.equal(h.writes(),0);
});
