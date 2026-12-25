const assert=require('assert');const {start}=require('./audio-harness.cjs');
async function controls(p){await p.getByRole('tab',{name:'Entraînement',exact:true}).click();const view=p.locator('#workspaceMobileViews [data-pane=training]');if(await view.isVisible())await view.click();}
// Check the actual rendered training caption, not just the button bounds.
async function assertTrainingCaption(page,active){
 const result=await page.locator('#trainBtn').evaluate(button=>{
  const labels=[...button.querySelectorAll('.train-label-full,.train-label-compact')].filter(x=>x.getClientRects().length);
  const label=labels[0];
  const range=document.createRange();range.selectNodeContents(label);
  const b=button.getBoundingClientRect(),t=range.getBoundingClientRect();
  return {visibleCount:labels.length,compact:label.classList.contains('train-label-compact'),text:label.textContent,aria:button.getAttribute('aria-label'),inside:t.left>=b.left-1&&t.right<=b.right+1&&t.top>=b.top-1&&t.bottom<=b.bottom+1,lines:range.getClientRects().length};
 });
 assert.equal(result.visibleCount,1,JSON.stringify(result));
 assert(result.inside,JSON.stringify(result));
 assert.equal(result.aria,active?"Arrêter l'entraînement":"Démarrer l'entraînement");
 if(result.compact){assert.equal(result.lines,1);assert.equal(result.text,active?'Arrêter':'Démarrer');}
 else assert.equal(result.text,active?"Arrêter l'entraînement":"Démarrer l'entraînement");
}
async function reset(p){const view=p.locator('#workspaceMobileViews [data-pane=visu]');if(!await p.locator('#panicBtn').isVisible()&&await view.isVisible())await view.click();await p.locator('#panicBtn').click();}

async function verifyMeasureSteps(page) {
  await page.getByRole('tab', { name: 'Par paliers', exact: true }).click();
  await page.locator('#trainIntervalUnit').selectOption('measures');
  await page.locator('#trainInterval').fill('8');
  await page.locator('#trainStep').fill('2');
  await page.locator('#trainStart').fill('80');
  await page.locator('#dirToggle [data-dir=up]').click();
  await page.evaluate(() => {
    measures.splice(0, measures.length, createMeasure(1, 16, 80));
    const playback = window.RENAX_PLAYBACK;
    window.measureBeatTimes = [];
    window.RENAX_PLAYBACK = {
      ...playback,
      get generation() { return playback.generation; },
      recordBeat(context, time) {
        window.measureBeatTimes.push(time);
        playback.recordBeat(context, time);
      },
    };
  });
  await page.locator('#trainBtn').click();
  await page.waitForFunction(() => window.measureBeatTimes.length >= 10 && tempo === 82);
  const times = await page.evaluate(() => window.measureBeatTimes.slice(0, 10));
  for (let i = 1; i <= 8; i++) {
    assert(Math.abs(times[i] - times[i-1] - (60 / 80) / 4) < 1e-6, `Measure ${i}`);
  }
  assert(Math.abs(times[9] - times[8] - (60 / 82) / 4) < 1e-6, 'The ninth measure starts at 82 BPM');
  await page.locator('#trainBtn').click();
}


(async()=>{const r=await start();try{for(const [width,height]of[[390,844],[768,355],[667,320],[1365,850]]){const p=await r.browser.newPage({viewport:{width,height},hasTouch:width<1100});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(r.url);await p.evaluate(()=>prepareAllVoiceAudio());await p.waitForFunction(()=>allVoiceAudioReady&&window.RENAX_TRAINING&&window.RENAX_SONGS);const modern=await p.evaluate(()=>!!window.RENAX_WORKSPACE);await controls(p);assert(await p.getByRole('tab',{name:'Progressif',exact:true}).isVisible());await assertTrainingCaption(p,false);if(width<1100){await p.locator('#trainBtn').scrollIntoViewIfNeeded();const panel=await p.locator('.studio-transport').boundingBox(),button=await p.locator('#trainBtn').boundingBox();assert(button.y>=panel.y-1&&button.y+button.height<=panel.y+panel.height+1,'Training start clipped');}if(process.env.TEST_OUTPUT_DIR)await p.screenshot({path:require('node:path').join(process.env.TEST_OUTPUT_DIR,'training-progressive-'+width+'.png')});
const values=await p.evaluate(()=>{const fn=RENAX_TRAINING.at;const run={mode:'progressive',curve:'linear-up',direction:'up',startBpm:80,endBpm:140,lowBpm:80,highBpm:140,duration:60000};return {linear:fn(run,30000),up:fn({...run,curve:'exponential-up'},30000),down:fn({...run,curve:'exponential-up',direction:'down',startBpm:140,endBpm:80},30000),start:fn(run,0),end:fn(run,60000),before:fn({mode:'steps',startBpm:80,direction:'up',stepBpm:4,stepMs:30000},29999),first:fn({mode:'steps',startBpm:80,direction:'up',stepBpm:4,stepMs:30000},30000),late:fn({mode:'steps',startBpm:80,direction:'up',stepBpm:4,stepMs:30000},91000),limitUp:fn({mode:'steps',startBpm:997,direction:'up',stepBpm:4,stepMs:30000},30000),limitDown:fn({mode:'steps',startBpm:4,direction:'down',stepBpm:4,stepMs:60000},60000)};});assert.equal(values.linear.bpm,110);assert.equal(values.up.bpm,91);assert.equal(values.down.bpm,91);assert.deepEqual(values.start,{bpm:80,done:false});assert.deepEqual(values.end,{bpm:140,done:true});assert.equal(values.before.bpm,80);assert.equal(values.first.bpm,84);assert.equal(values.late.bpm,92);assert.deepEqual(values.limitUp,{bpm:999,done:true});assert.deepEqual(values.limitDown,{bpm:2,done:true});
for(const [id,value]of [['trainStart','80'],['trainEnd','140'],['trainDuration','1']]){const input=p.locator('#'+id);await input.fill(value);await input.press('Enter');assert.equal(await input.inputValue(),value);assert.equal(await input.getAttribute('enterkeyhint'),'done');assert(await p.evaluate(id=>document.activeElement.id!==id,id));assert(await p.evaluate(()=>!isPlaying&&!training.engaged));}
await p.locator('.training-curve-select > summary').click();await p.locator('[data-curve=exponential-down]').click();assert(await p.locator('.training-curve-select > summary').getByText('Descente exponentielle',{exact:true}).isVisible());assert.equal(await p.locator('[data-curve=exponential-down] svg path').last().getAttribute('d'),'M6 4C10 14 16 18 28 18');await p.getByRole('tab',{name:'Par paliers',exact:true}).click();assert(!(await p.locator('#trainEnd').isVisible()));assert(!(await p.locator('#trainDuration').isVisible()));await p.locator('#trainStart').fill('80');await p.locator('#trainStep').fill('4');assert.deepEqual(await p.locator('#trainIntervalUnit option').evaluateAll(options=>options.map(option=>option.value)),['measures','seconds','minutes']);assert.equal(await p.locator('#trainIntervalUnit').inputValue(),'measures');await p.locator('#trainIntervalUnit').selectOption('seconds');await p.locator('#trainInterval').fill('30');for(const id of ['trainStep','trainInterval']){await p.locator('#'+id).press('Enter');assert(await p.evaluate(id=>document.activeElement.id!==id,id));assert(await p.evaluate(()=>!isPlaying));}if(process.env.TEST_OUTPUT_DIR)await p.screenshot({path:require('node:path').join(process.env.TEST_OUTPUT_DIR,'training-steps-'+width+'.png')});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
await p.locator('#trainBtn').click();await p.waitForFunction(()=>isPlaying&&training.active);await assertTrainingCaption(p,true);assert.equal(await p.evaluate(()=>tempo),80);await p.evaluate(()=>{training.audioStartTime=audioCtx.currentTime-30010/1000;trainingTick();});assert.equal(await p.evaluate(()=>tempo),84);await p.locator('#workspaceTimer').click();await p.keyboard.press('Space');assert(await p.evaluate(modern=>!isPlaying&&!training.active&&(modern?!training.engaged:training.engaged),modern),JSON.stringify(await p.evaluate(()=>({playing:isPlaying,engaged:training.engaged,active:training.active,focus:document.activeElement.tagName}))));if(width<1100){assert.equal(await p.locator('#mobileTabs button.active').getAttribute('data-tab'),'visu');await controls(p);assert.equal(await p.getByRole('tab',{name:'Par paliers',exact:true}).getAttribute('aria-selected'),'true');}if(!modern)await p.locator('#trainBtn').click();assert(await p.evaluate(()=>!training.engaged));await p.locator('#trainStart').fill('997');await p.locator('#trainBtn').click();await p.waitForFunction(()=>isPlaying);await p.evaluate(()=>{training.audioStartTime=audioCtx.currentTime-30010/1000;trainingTick();});assert(await p.evaluate(()=>!isPlaying&&!training.active&&!training.engaged&&tempo===999));assert(await p.getByText('Limite de 999 BPM atteinte — entraînement arrêté.',{exact:true}).count());if(width<1100)await controls(p);await assertTrainingCaption(p,false);if(modern)assert.equal(await p.locator('#panicBtn').getAttribute('aria-label'),'Réinitialiser');else assert.equal(await p.locator('#panicBtn').textContent(),'Reset');assert(await p.locator('#trainStart').isEnabled());await p.locator('#dirToggle [data-dir=down]').click();await p.locator('#trainStart').fill('4');await p.locator('#trainBtn').click();await p.waitForFunction(()=>isPlaying);await p.evaluate(()=>{training.audioStartTime=audioCtx.currentTime-30010/1000;trainingTick();});assert(await p.evaluate(()=>!isPlaying&&!training.engaged&&tempo===2));await reset(p);assert(await p.evaluate(()=>!training.engaged));if(width<1100)await controls(p);await p.locator('#trainIntervalUnit').selectOption('minutes');await p.locator('#trainInterval').fill('1');await p.locator('#dirToggle [data-dir=up]').click();await p.locator('#trainStart').fill('80');await p.locator('#trainBtn').click();await p.waitForFunction(()=>isPlaying);assert.equal(await p.evaluate(()=>training.run.stepMs),60000);await p.evaluate(()=>{training.audioStartTime=audioCtx.currentTime-60010/1000;trainingTick();});assert.equal(await p.evaluate(()=>tempo),84);await reset(p);if(width<1100)await controls(p);await p.getByRole('tab',{name:'Progressif',exact:true}).click();await p.locator('.training-curve-select > summary').click();await p.locator('[data-curve=linear-up]').click();await p.locator('#trainStart').fill('80');await p.locator('#trainEnd').fill('140');await p.locator('#trainDuration').fill('1');await p.locator('#trainBtn').click();await p.waitForFunction(()=>isPlaying);await p.evaluate(()=>{training.audioStartTime=audioCtx.currentTime-30010/1000;trainingTick();});assert.equal(await p.evaluate(()=>tempo),110);await p.evaluate(()=>{training.audioStartTime=audioCtx.currentTime-60010/1000;trainingTick();});assert(await p.evaluate(()=> !isPlaying&&!training.active&&!training.engaged));if(width<1100)await controls(p);await assertTrainingCaption(p,false);assert(await p.locator('#trainStart').isEnabled());await reset(p);if(width===1365)await verifyMeasureSteps(p);assert.deepEqual(errors,[]);console.log(width,'courbes, icônes, paliers exacts, STOP, limites 2/999, sortie OK');await p.close();}}finally{await r.browser.close();r.server?.close();}})().catch(e=>{console.error(e);process.exit(1)});
