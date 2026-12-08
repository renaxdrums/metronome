const assert=require('node:assert/strict');
const {start}=require('./audio-harness.cjs');
(async()=>{
 const h=await start(),page=await h.browser.newPage({viewport:{width:390,height:844}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(h.url);
  await page.waitForFunction(()=>window.RENAX_WORKSPACE&&window.RENAX_WORKSPACE_PRESETS&&window.RENAX_EXPERIENCE);
  const switcher=page.locator('#experienceToggle[role=switch]');
  assert.equal(await switcher.getAttribute('aria-checked'),'true','Pro is enabled by default');
  assert.equal(await page.locator('#experienceSwitch [data-experience-mode]').count(),0,'Old segmented buttons removed');
  await switcher.click();
  assert.equal(await page.locator('body').getAttribute('data-experience'),'essential');
  assert.equal(await page.locator('#workspaceNav').isVisible(),false);
  assert.equal(await page.locator('#workspacePresetBar').isVisible(),false,'Essential must never display presets');
  assert.equal(await page.evaluate(()=>RENAX_WORKSPACE.current),'metronome');
  assert.equal(await switcher.getAttribute('aria-checked'),'false','Essential is the left/off position');
  await switcher.click();
  assert.equal(await page.locator('#workspaceNav').isVisible(),true);
  assert.equal(await switcher.getAttribute('aria-checked'),'true','Pro is the right/on position');
  assert.equal(await page.locator('#workspacePresetBar').evaluate(el=>el.open),false,'Pro presets collapsed by default');
  for(const kind of ['metronome','polyrhythm','training','sequence']){
   await page.evaluate(kind=>RENAX_WORKSPACE.go(kind),kind);
   await page.waitForFunction(kind=>document.body.dataset.workspace===kind,kind);
   const panel=page.locator('#workspacePresetBar');
   assert(await panel.isVisible(),'Missing Pro preset bar: '+kind);
   assert.equal(await panel.evaluate(el=>el.open),false,'Preset bar should remain folded when switching modules: '+kind);
   const layout=await panel.evaluate(el=>({parent:el.parentElement.id,previous:el.previousElementSibling?.id}));
   if(kind==='sequence')assert.equal(layout.parent,'sequencePane','Sequence presets belong to visible mobile measures');
   else assert.equal(layout.previous,'workspaceControls','Presets belong below music settings: '+kind);
   await panel.locator('summary').click();
   await panel.locator('[data-preset-action=create]').click();
   assert.equal(await page.evaluate(kind=>RENAX_WORKSPACE_PRESETS.libraries[kind].length,kind),1);
   await panel.locator('summary').click();
  }
  assert.equal(await page.evaluate(()=>Object.values(RENAX_WORKSPACE_PRESETS.libraries).map(list=>list.length).join(',')),'1,1,1,1');
  // A sequence preset must preserve the additional repeating/phase metadata.
  await page.evaluate(()=>{
   measures[0].repeatCount='3';
   measures[0].phaseSteps=2;
   measures[0].phaseDivision=16;
  });
  await page.locator('#workspacePresetBar summary').click();
  await page.locator('#workspacePresetBar [data-preset-action=save]').click();
  await page.evaluate(()=>{delete measures[0].repeatCount;delete measures[0].phaseSteps;});
  await page.locator('#workspacePresetBar [data-preset-action=load]').click();
  const restored=await page.evaluate(()=>({repeat:measures[0].repeatCount,phase:measures[0].phaseSteps}));
  assert.deepEqual(restored,{repeat:'3',phase:2});
  await page.locator('#workspacePresetBar summary').click();
  // Save As from Preset 1 must create Preset 2 without rewriting Preset 1.
  await page.evaluate(()=>RENAX_WORKSPACE.go('metronome'));
  await page.waitForFunction(()=>document.body.dataset.workspace==='metronome');
  const bar=page.locator('#workspacePresetBar');
  await bar.locator('summary').click();
  const original=await page.evaluate(()=>RENAX_WORKSPACE_PRESETS.libraries.metronome[0]);
  await page.evaluate(()=>{measures[0].tempo=142;renderActiveMeasure();});
  await bar.locator('input[aria-label="Nom du preset"]').fill('Preset 2');
  await bar.locator('[data-preset-action=save]').click();
  const snapshots=await page.evaluate(()=>RENAX_WORKSPACE_PRESETS.libraries.metronome);
  assert.equal(snapshots.length,2,'Save As creates a second preset');
  assert.deepEqual(snapshots[0],original,'Save As must preserve every original field');
  assert.equal(snapshots[1].name,'Preset 2');
  assert.equal(snapshots[1].state.measures[0].tempo,142);
  // Even with Preset 2 selected, naming Preset 1 updates Preset 1 only.
  await page.evaluate(()=>{measures[0].tempo=156;renderActiveMeasure();});
  await bar.locator('input[aria-label="Nom du preset"]').fill('preset 1');
  await bar.locator('[data-preset-action=save]').click();
  const updated=await page.evaluate(()=>RENAX_WORKSPACE_PRESETS.libraries.metronome);
  assert.equal(updated.length,2,'Same name must not create another preset');
  assert.equal(updated[0].state.measures[0].tempo,156,'Preset 1 saved under its existing name');
  assert.equal(updated[1].state.measures[0].tempo,142,'Preset 2 must remain unchanged');
  assert.equal(await bar.locator('select').inputValue(),original.id,'Saving by name selects the matching preset');
  await bar.locator('[data-preset-action=load]').click();
  assert.equal(await page.evaluate(()=>measures[0].tempo),156,'Updated Preset 1 restored');
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await bar.evaluate(el=>el.previousElementSibling?.classList.contains('visu-toolbar')),true,'Desktop presets below toolbar');
  await page.reload();
  await page.waitForFunction(()=>window.RENAX_WORKSPACE_PRESETS&&window.RENAX_EXPERIENCE);
  assert.equal(await page.evaluate(()=>RENAX_EXPERIENCE.mode),'pro');
  assert.equal(await page.locator('#experienceToggle').getAttribute('aria-checked'),'true','Switch position is persisted on reload');
  assert.equal(await page.evaluate(()=>Object.values(RENAX_WORKSPACE_PRESETS.libraries).map(list=>list.length).join(',')),'2,1,1,1');
  assert.equal(await page.locator('#workspacePresetBar').evaluate(el=>el.open),false,'Disclosure remains folded after reload');
  assert.deepEqual(errors,[]);
  console.log('PASS mobile Essential/Pro switch, persistence, independent presets, responsive Pro disclosure and name-based saves');
 }finally{await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
