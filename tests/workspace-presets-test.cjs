const assert=require('node:assert/strict');
const {start}=require('./audio-harness.cjs');
(async()=>{
 const h=await start(),page=await h.browser.newPage({viewport:{width:390,height:844}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(h.url);
  await page.waitForFunction(()=>window.RENAX_WORKSPACE&&window.RENAX_WORKSPACE_PRESETS&&window.RENAX_EXPERIENCE);
  const essential=page.locator('#experienceSwitch [data-experience-mode=essential]');
  const pro=page.locator('#experienceSwitch [data-experience-mode=pro]');
  await essential.click();
  assert.equal(await page.locator('body').getAttribute('data-experience'),'essential');
  assert.equal(await page.locator('#workspaceNav').isVisible(),false);
  assert.equal(await page.evaluate(()=>RENAX_WORKSPACE.current),'metronome');
  await pro.click();
  assert.equal(await page.locator('#workspaceNav').isVisible(),true);
  assert.equal(await pro.getAttribute('aria-pressed'),'true');
  for(const kind of ['metronome','polyrhythm','training','sequence']){
   await page.evaluate(kind=>RENAX_WORKSPACE.go(kind),kind);
   await page.waitForFunction(kind=>document.body.dataset.workspace===kind,kind);
   const panel=page.locator('#workspacePresetBar');
   assert(await panel.isVisible(),'Missing preset bar: '+kind);
   await panel.locator('[data-preset-action=create]').click();
   assert.equal(await page.evaluate(kind=>RENAX_WORKSPACE_PRESETS.libraries[kind].length,kind),1);
  }
  assert.equal(await page.evaluate(()=>Object.values(RENAX_WORKSPACE_PRESETS.libraries).map(list=>list.length).join(',')),'1,1,1,1');
  // A sequence preset must preserve the additional repeating/phase metadata.
  await page.evaluate(()=>{
   measures[0].repeatCount='3';
   measures[0].phaseSteps=2;
   measures[0].phaseDivision=16;
  });
  await page.locator('#workspacePresetBar [data-preset-action=save]').click();
  await page.evaluate(()=>{delete measures[0].repeatCount;delete measures[0].phaseSteps;});
  await page.locator('#workspacePresetBar [data-preset-action=load]').click();
  const restored=await page.evaluate(()=>({repeat:measures[0].repeatCount,phase:measures[0].phaseSteps}));
  assert.deepEqual(restored,{repeat:'3',phase:2});
  await page.reload();
  await page.waitForFunction(()=>window.RENAX_WORKSPACE_PRESETS&&window.RENAX_EXPERIENCE);
  assert.equal(await page.evaluate(()=>RENAX_EXPERIENCE.mode),'pro');
  assert.equal(await page.evaluate(()=>Object.values(RENAX_WORKSPACE_PRESETS.libraries).map(list=>list.length).join(',')),'1,1,1,1');
  assert.deepEqual(errors,[]);
  console.log('PASS four isolated preset libraries, sequence metadata, mobile mode switch and storage');
 }finally{await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
