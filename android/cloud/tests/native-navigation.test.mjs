/*
 * Native WebView navigation regression: exercise the exact build adapter
 * against the approved web sources and the real history controller. This VM
 * has no Android/browser/Firebase dependency; page paint is not being tested.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createCloudTransport} from '../web/android-cloud-bridge.mjs';

const repo=fileURLToPath(new URL('../../../',import.meta.url));
const documentURL='https://appassets.androidplatform.net/app/index.html';
const original=Object.fromEntries(['musician-tools.mjs','navigation-history.js','index.html']
  .map(name=>[name,readFileSync(join(repo,name),'utf8')]));

function generated(t, production=false) {
  const dir=mkdtempSync(join(tmpdir(),'renax-native-navigation-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for(const [name,value] of Object.entries(original))writeFileSync(join(dir,name),value);
  if(production){
    const require=createRequire(import.meta.url);
    // Use the same versioning/minification routine as the Android production build.
    require('../../../tools/version-release.cjs')(dir);
  }
  const command=[
    '-c',
    'import sys; from pathlib import Path; sys.path.insert(0,sys.argv[1]); from adapt_account import adapt_native_tool_navigation; adapt_native_tool_navigation(Path(sys.argv[2]))',
    join(repo,'android','cloud'),dir
  ];
  let built=spawnSync(process.env.npm_config_python||'python3',command,{encoding:'utf8'});
  if(built.error?.code==='ENOENT')built=spawnSync('python',command,{encoding:'utf8'});
  assert.equal(built.status,0,built.error?.message||built.stderr);
  return Object.fromEntries(Object.keys(original).map(name=>[name,readFileSync(join(dir,name),'utf8')]));
}

class Element {
  constructor() {
    this.dataset={}; this.innerHTML='RENAX'; this.textContent='RENAX';
    this.hidden=false; this.inert=false; this.href=''; this.attributes=new Map();
    const classes=new Set();
    this.classList={contains:name=>classes.has(name),toggle:(name,on)=>{
      if(on)classes.add(name);else classes.delete(name);
    }};
    this.children={};
  }
  querySelector(selector){return this.children[selector]??null;}
  setAttribute(name,val){this.attributes.set(name,val);}
  getAttribute(name){return this.attributes.get(name)??'M0 0';}
  focus(){}
}

function harness(initialState=null) {
  const document=new EventTarget();
  const window=new EventTarget();
  const root=document.documentElement=new Element();
  root.dataset.tool='metronome'; // exact native URL has no ?tool
  document.body=new Element();
  document.body.dataset.workspace='metronome';document.body.dataset.mobilePane='visu';
  document.title='RENAX DRUMS — Métronome';
  const tuner=new Element(),link=new Element(),nav=new Element(),mobileBrand=new Element(),heading=new Element(),tunerTitle=new Element();
  const settings=new Element(),backdrop=new Element(),icon=new Element(),span=new Element(),selected=new Element(),metro=new Element();
  link.children['svg path']=icon;link.children.span=span;
  link.dataset.toolLink='tuner';
  nav.children['[aria-selected=true]']=selected;
  const ids={tunerRoot:tuner,toolSwitchLink:link,workspaceNav:nav,tunerTitle,index2SettingsPanel:settings,index2SettingsBackdrop:backdrop};
  document.getElementById=name=>ids[name]??null;
  document.querySelector=selector=>({
    '#workspaceNav [data-workspace="metronome"] svg path':icon,
    '.header-center h2':heading,'.brand-mobile':mobileBrand,
    '#workspaceNav [aria-selected=true] span':selected
  }[selector]??null);
  document.querySelectorAll=selector=>selector==='[data-tool-link]'?[link]:[nav,metro];

  const location={href:documentURL,origin:new URL(documentURL).origin};
  const entries=[{state:structuredClone(initialState),url:documentURL}];
  let position=0;
  const pop=()=>{location.href=entries[position].url;const e=new Event('popstate');
    Object.defineProperty(e,'state',{value:structuredClone(entries[position].state)});window.dispatchEvent(e);};
  function entry(state,url) {
    return {state:structuredClone(state),url:url===undefined?location.href:new URL(url,location.href).href};
  }
  const history={
    get state(){return structuredClone(entries[position].state);},
    replaceState(state,_title,url){entries[position]=entry(state,url);location.href=entries[position].url;},
    pushState(state,_title,url){entries.splice(position+1);entries.push(entry(state,url));position++;location.href=entries[position].url;},
    back(){if(position>0){position--;pop();}},forward(){if(position+1<entries.length){position++;pop();}}
  };
  window.location=location;window.top=window;window.setTimeout=setTimeout;window.clearTimeout=clearTimeout;
  window.RENAX_WORKSPACE={go:workspace=>document.body.dataset.workspace=workspace};
  window.RENAX_SONGS={
    navigation:{pane:'songs',view:'home',profile:null},
    restoreNavigation(state){this.navigation=structuredClone(state);}
  };
  const realm=vm.createContext({
    window,document,location,history,Event,URL,innerWidth:1440,
    setTimeout,clearTimeout,stopMetronome(){},endTraining(){},
    createTuner:()=>({closeSettings(){},stop(){}}),
    switchTab:tab=>document.body.dataset.mobilePane=tab
  });
  const runHistory=source=>vm.runInContext(source,realm);
  const runTools=source=>{
    const code=source.replace(/^\s*import\s*\{\s*createTuner\s*\}\s*from\s*['"][^'"]+['"]\s*;/,'');
    assert.notEqual(code,source,'VM must exercise the actual tools module with only its tuner import stubbed');
    vm.runInContext(code,realm);
  };
  return {window,history,location,root,metro,tuner,link,document,runHistory,runTools,
    get position(){return position;},get entries(){return entries;}};
}

test('generated cloud Android shell keeps bridge document while switching tools and traversing navigation history',t=>{
  const assets=generated(t),h=harness();
  const nativeTransport=createCloudTransport(h.window);
  assert.equal(typeof h.window.__renaxCloudAcceptNonce,'function');
  h.runHistory(assets['navigation-history.js']); // classic script runs before deferred module
  h.runTools(assets['musician-tools.mjs']);
  assert.equal(h.window.RENAX_TOOLS.current,'metronome');
  assert.equal(h.link.href,'/app/index.html');
  function verify(tool,depth){
    assert.equal(h.window.RENAX_TOOLS.current,tool);
    assert.equal(h.root.dataset.tool,tool);
    assert.equal(h.tuner.hidden,tool!=='tuner');
    assert.equal(h.metro.inert,tool!=='metronome');
    assert.equal(h.history.state.renaxNavigation.screen.tool,tool);
    assert.equal(h.history.state.renaxNavigation.depth,depth);
    assert.equal(h.location.href,documentURL);
  }
  verify('metronome',0);
  h.window.RENAX_TOOLS.show('tuner');verify('tuner',1);
  h.window.RENAX_TOOLS.show('metronome');verify('metronome',2);
  h.history.back();verify('tuner',1);
  h.history.back();verify('metronome',0);
  h.history.forward();verify('tuner',1);
  h.history.forward();verify('metronome',2);
  assert.equal(h.entries.length,3);
  assert(h.entries.every(entry=>entry.url===documentURL));
  assert.equal(h.window.__renaxCloudAcceptNonce('00000000-0000-0000-0000-000000000001'),true);
  // No fake port handshake; avoid creating an unhandled ready waiter.
  assert.equal(typeof nativeTransport.call,'function');
});

test('native history restores tuner before deferred tools module initializes',t=>{
  const assets=generated(t),h=harness({renaxNavigation:{version:2,depth:2,screen:{
    workspace:'tracks',tool:'tuner',tab:'seq',settings:false,
    songs:{pane:'songs',view:'playlist',profile:'a'}
  }}});
  h.runHistory(assets['navigation-history.js']);
  assert.equal(h.root.dataset.tool,'tuner');
  assert.equal(h.history.state.renaxNavigation.screen.tool,'tuner','early capture must not overwrite remembered tuner');
  h.runTools(assets['musician-tools.mjs']);
  assert.equal(h.window.RENAX_TOOLS.current,'tuner');
  assert.equal(h.window.RENAX_SONGS.navigation.profile,'a');
  assert.equal(h.document.body.dataset.workspace,'tracks');
  assert.equal(h.document.body.dataset.mobilePane,'seq');
  assert.equal(h.location.href,documentURL);
});

test('adapter replaces only native initial link in HTML, preserving inline scripts and web originals',t=>{
  const assets=generated(t);
  const index=assets['index.html'];
  assert.match(index,/<a\b[^>]*\bid="toolSwitchLink"[^>]*\bhref="\/app\/index\.html"/);
  assert.equal(index,original['index.html'].replace('href="?tool=tuner"','href="/app/index.html"'));
  for(const [name,value] of Object.entries(original))assert.equal(readFileSync(join(repo,name),'utf8'),value);
});

test('negative control: original public web tool navigation deliberately changes URL and breaks native nonce guard',()=>{
  const h=harness();
  createCloudTransport(h.window);
  h.runHistory(original['navigation-history.js']);h.runTools(original['musician-tools.mjs']);
  h.window.RENAX_TOOLS.show('tuner');
  assert.equal(h.location.href,documentURL+'?tool=tuner');
  assert.equal(h.window.__renaxCloudAcceptNonce('00000000-0000-0000-0000-000000000001'),false);
});


test('native navigation on production-minified assets preserves the bridge URL and history',
  {skip:process.env.RENAX_TEST_PRODUCTION_MINIFIER!=='1'},t=>{
  const assets=generated(t,true),h=harness();
  createCloudTransport(h.window);
  h.runHistory(assets['navigation-history.js']);h.runTools(assets['musician-tools.mjs']);
  h.window.RENAX_TOOLS.show('tuner');
  assert.equal(h.location.href,documentURL);
  assert.equal(h.history.state.renaxNavigation.screen.tool,'tuner');
  h.history.back();assert.equal(h.window.RENAX_TOOLS.current,'metronome');
  h.history.forward();assert.equal(h.window.RENAX_TOOLS.current,'tuner');
  assert.equal(h.window.__renaxCloudAcceptNonce('00000000-0000-0000-0000-000000000001'),true);
});
