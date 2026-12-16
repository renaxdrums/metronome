'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {start,save,showMeasures}=require('./audio-harness.cjs');

async function assertSettingsForeground(page,context){
 const panel=page.locator('#index2SettingsPanel');
 await panel.waitFor({state:'visible'});
 await page.evaluate(()=>{
  const obstruction=document.createElement('div');
  obstruction.id='settings-foreground-obstruction';
  obstruction.style.cssText='position:fixed;inset:0;z-index:11000;background:transparent;';
  document.body.append(obstruction);
 });
 const result=await panel.evaluate(element=>{
  const bounds=element.getBoundingClientRect(),blocked=[];
  for(const fx of [.15,.5,.85])for(const fy of [.08,.25,.5,.75,.92]){
   const x=bounds.left+bounds.width*fx,y=bounds.top+bounds.height*fy;
   const hit=document.elementFromPoint(x,y);
   if(!hit||!element.contains(hit))blocked.push({x,y,hit:hit?.id||hit?.className});
  }
  return {blocked,bounds:bounds.toJSON(),zIndex:getComputedStyle(element).zIndex};
 });
 await page.locator('#settings-foreground-obstruction').evaluate(element=>element.remove());
 assert.deepEqual(result.blocked,[],JSON.stringify({context,result}));
}

(async()=>{
 const h=await start(),results=[],out=path.join(process.env.TEST_OUTPUT_DIR||'tests/results','theme-audit');
 fs.mkdirSync(out,{recursive:true});
 try{
  for(const [width,height] of [[320,844],[390,844],[390,600],[834,1112],[1440,1000]]){
   const p=await h.browser.newPage({viewport:{width,height},hasTouch:width<=1100,reducedMotion:'reduce'}),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(h.url);await p.waitForFunction(()=>window.RENAX_WORKSPACE&&window.RENAX_SONGS&&window.RENAX_DIALOGS);
   for(const theme of ['dark','light','ivory','avant']){
    await p.locator('#index2SettingsBtn').click();
    await p.locator('[data-appearance='+theme+']').click();
    await assertSettingsForeground(p,{width,height,theme,workspace:'appearance'});
    assert.equal(await p.locator('#index2SettingsPanel').getAttribute('aria-modal'),'false');
    assert.equal(await p.locator('[data-appearance=avant]').textContent(),'Citron');
    // A single physical click both closes preferences and opens the requested workspace.
    for(const workspace of ['metronome','polyrhythm','training','sequence','multi','tracks']){
     if(await p.locator('#index2SettingsBtn').getAttribute('aria-expanded')==='false')await p.locator('#index2SettingsBtn').click();
     await assertSettingsForeground(p,{width,height,theme,workspace});
     const button=p.locator('#workspaceNav [data-workspace='+workspace+']');
     assert.equal(await button.evaluate(e=>!!e.closest('[inert]')),false);
     await button.click();
     await p.waitForFunction(workspace=>RENAX_WORKSPACE.current===workspace&&document.getElementById('index2SettingsBtn').getAttribute('aria-expanded')==='false',workspace);
     assert.equal(await p.locator('#index2SettingsPanel').evaluate(e=>e.classList.contains('open')||e.classList.contains('mobile-active')),false);
     assert.equal(await button.getAttribute('aria-selected'),'true');
     await p.mouse.move(0,0);
     await p.evaluate(()=>document.fonts.ready);
     const layout=await p.evaluate(()=>{
      const nav=document.getElementById('workspaceNav'),style=getComputedStyle(nav),brand=document.querySelector('body>header .brand h1');
      return {gap:style.gap,navBackground:style.backgroundColor,header:brand.innerText,waveOpacity:getComputedStyle(document.getElementById('renaxHeaderWave')).opacity,overflow:document.documentElement.scrollWidth>innerWidth,
       tabs:[...nav.children].map(e=>{const b=e.getBoundingClientRect();return {name:e.textContent,x:b.x,y:b.y,width:b.width,height:b.height};})};
     });
     if(width<=1100)assert.equal(layout.gap,'4px',theme+' mobile spacing');
     assert.equal(layout.overflow,false,theme+' '+workspace+' horizontal overflow');
     assert.equal(layout.header.replace(/\s/g,'').toLowerCase(),'renaxdrums');
     if(workspace==='metronome'){
      const v6=await p.evaluate(()=>{const box=id=>document.getElementById(id).getBoundingClientRect();const play=box('playBtn'),settings=box('workspaceControls');return {active:document.body.dataset.studio==='unified',playVisible:play.width>0&&play.height>0,playBottom:play.bottom,settingsTop:settings.top,settingsBottom:settings.bottom,stageHeight:document.querySelector('.panel-visu')?.getBoundingClientRect().height||0};});
      assert(v6.active&&v6.playVisible&&v6.playBottom<=height+1&&v6.stageHeight>0,JSON.stringify({theme,width,height,v6}));
     }
     if(theme==='avant'&&width<=1100)assert.equal(layout.navBackground,'rgb(234, 233, 224)');
     if(theme==='avant')assert.equal(layout.waveOpacity,'0.85');
     results.push({width,height,theme,workspace,...layout});
     if(height!==600)await p.screenshot({path:path.join(out,[theme,width,workspace].join('-')+'.png'),animations:'disabled'});
    }
    // Native confirmation dialogs remain modal and clicks inside them do not close settings.
    await p.locator('#index2SettingsBtn').click();
    await p.evaluate(()=>{window.__themeConfirm=RENAX_DIALOGS.confirm({messageKey:'cloud.cancel'});});
    assert.equal(await p.locator('#renaxCloudConfirm').evaluate(e=>e.matches(':modal')),true);
    await p.locator('#renaxCloudConfirm button').first().click();
    assert.equal(await p.locator('#index2SettingsBtn').getAttribute('aria-expanded'),'true');
    await p.locator('#index2SettingsClose').press('Escape');
    await p.waitForFunction(()=>document.getElementById('index2SettingsBtn').getAttribute('aria-expanded')==='false');
    // Keyboard activation follows exactly the same navigation path.
    await p.locator('#index2SettingsBtn').click();
    await p.locator('#workspaceNav [data-workspace=metronome]').focus();
    await p.keyboard.press('Enter');
    assert.equal(await p.locator('#index2SettingsBtn').getAttribute('aria-expanded'),'false');
    assert.equal(await p.evaluate(()=>RENAX_WORKSPACE.current),'metronome');
    // Essential must actually hide Pro navigation in every inherited theme rule.
    // The title, switch and four utilities must not compete for the same pixels.
    await p.locator('#experienceToggle').click();
    assert.equal(await p.locator('#experienceToggle').getAttribute('aria-checked'),'false');
    assert.equal(await p.locator('#workspaceNav').isVisible(),false,theme+' Essential hides Pro navigation');
    const headerIssues=await p.evaluate(()=>{
     const rect=e=>e.getBoundingClientRect();
     const overlap=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;
     const mode=rect(document.getElementById('experienceToggle')),title=rect(document.getElementById('studioWorkspaceTitle'));
     const issues=[];
     if(overlap(mode,title))issues.push('mode/title');
     for(const el of document.querySelectorAll('#headerTools :is(.index2-header-btn,.tool-nav-link)')){
      const r=rect(el);if(r.width&&r.height&&(overlap(mode,r)||overlap(title,r)||r.left<0||r.right>innerWidth+1))issues.push(el.id);
     }
     return issues;
    });
    assert.deepEqual(headerIssues,[],JSON.stringify({theme,width,height}));
    await p.locator('#experienceToggle').click();
    assert.equal(await p.locator('#experienceToggle').getAttribute('aria-checked'),'true');
    assert(await p.locator('#workspaceNav').isVisible());
   }
   assert.deepEqual(errors,[]);await p.close();
  }
  const p=await h.browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'no-preference'});
  await p.goto(h.url);await p.waitForFunction(()=>window.RENAX_WORKSPACE&&window.RENAX_SONGS);
  await p.evaluate(()=>{
   document.documentElement.dataset.theme='avant';
   const measure=createMeasure(4,4,120);measure.beatStates=[[1,0],[2,0],[3,0],[0,0]];
   RENAX_SONGS.replaceLibrary({version:1,activeProfile:'p',profiles:[{id:'p',name:'Test',songs:[{id:'s',name:'Tempos',sections:[{id:'a',label:'Bloc',count:5,measure,tempoRamp:{enabled:true,endTempo:180,curve:'linear-up'}}]}]}]});
   RENAX_WORKSPACE.go('tracks');RENAX_SONGS.restoreNavigation({pane:'songs',view:'detail',profile:'p',song:'s',section:'a'});
  });await showMeasures(p);
  async function target(value){
   await p.locator('.song-ramp-target .numbox-button').click();
   await p.locator('.song-ramp-target .numbox-option[data-value="'+value+'"]').click();
  }
  await target(84);
  assert.equal(await p.locator('.song-curve-select>summary').textContent(),'Descente linéaire');
  assert.deepEqual(await p.evaluate(()=>{const s=RENAX_SONGS.library.profiles[0].songs[0].sections[0];return [s.measure.tempo,s.tempoRamp.endTempo,s.tempoRamp.curve];}),[120,84,'linear-down']);
  const flash=await p.locator('.song-curve-select>summary').evaluate(e=>{const s=getComputedStyle(e);return {name:s.animationName,count:s.animationIterationCount,duration:s.animationDuration};});
  assert.deepEqual(flash,{name:'song-curve-change',count:'3',duration:'0.4s'});
  await target(150);
  assert.equal(await p.locator('.song-curve-select>summary').textContent(),'Montée linéaire');
  // Choosing a non-linear shape remains explicit; no automatic substitution is allowed.
  await p.locator('.song-curve-select>summary').click();await p.locator('[data-song-curve=round-up]').click();
  await target(84);
  assert.equal(await p.locator('.song-curve-select>summary').textContent(),'Montée arrondie');
  assert.equal(await p.evaluate(()=>RENAX_SONGS.library.profiles[0].songs[0].sections[0].tempoRamp.endTempo),150);
  await p.reload();await p.waitForFunction(()=>window.RENAX_WORKSPACE&&window.RENAX_SONGS);
  assert.equal(await p.evaluate(()=>RENAX_SONGS.library.profiles[0].songs[0].sections[0].tempoRamp.curve),'round-up');
  await p.locator('#workspaceNav [data-workspace=metronome]').click();
  await p.evaluate(()=>{document.documentElement.dataset.theme='avant';const m=measures[activeMeasureIndex];m.beatStates=[[1,0],[2,0],[3,0],[0,0]];renderActiveMeasure();});
  const colours=await p.locator('#sequencerContainer .step').evaluateAll(es=>es.map(e=>({bg:getComputedStyle(e).backgroundColor,text:getComputedStyle(e.firstChild).color})));
  const markerRadii=await p.locator('#sequencerContainer .step,.visu-bottom .legend-color').evaluateAll(es=>es.map(e=>getComputedStyle(e).borderRadius));
  assert(markerRadii.length>0&&markerRadii.every(radius=>radius==='50%'),'Approved Citron markers remain circular');
  assert.deepEqual(colours.slice(0,3),[{bg:'rgb(215, 242, 24)',text:'rgb(22, 26, 21)'},{bg:'rgb(168, 232, 72)',text:'rgb(22, 26, 21)'},{bg:'rgb(250, 118, 35)',text:'rgb(22, 26, 21)'}]);
  const particles=await p.evaluate(()=>{particles.length=0;emitBurst(0,1);return particles.map(p=>p.rgb);});
  assert(particles.length>0);for(const rgb of particles)assert.deepEqual(rgb,[215,242,24]);
  await p.locator('#sequencerContainer .step').first().evaluate(e=>e.classList.add('active'));
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('#sequencerContainer .step.active')).borderTopColor==='rgb(244, 242, 233)');
  const active=await p.locator('#sequencerContainer .step').first().evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,border:s.borderTopColor,filter:s.filter};});
  assert.deepEqual(active,{bg:'rgb(215, 242, 24)',border:'rgb(244, 242, 233)',filter:'none'});
  await p.screenshot({path:path.join(out,'citron-clicks.png')});
  await p.close();
  save('theme-navigation-results.json',{scenarios:results.length,settingsOneClick:true,keyboardNavigation:true,nativeDialogsModal:true,linearAutoDirection:true,manualCurvesPreserved:true,flash,clickColours:colours,results});
  console.log('PASS four themes: settings navigation, mobile gaps, headers, linear auto-direction, three highlights and Citron clicks/particles');
 }finally{await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
