const assert=require('node:assert/strict');
const {start,showMeasures}=require('./audio-harness.cjs');

(async()=>{
 const h=await start();
 try{
  const p=await h.browser.newPage();
  try{
   await p.goto(h.url);
   await p.evaluate(()=>RENAX_WORKSPACE.go('multi'));
   await p.locator('#multiPresetLibrary .multi-preset-open').first().click();
   const mute=p.locator('#multiTracks .multi-mute').first();
   const solo=p.locator('#multiTracks .multi-solo').first();
   await p.evaluate(()=>{window.auditPlays=[];for(const bank of Object.values(SOUND_BANKS)){
    const original=bank.play;bank.play=function(...args){window.auditPlays.push({time:args[1],state:args[2]});return original.apply(this,args);};
   }});
   await mute.click();
   assert.equal(await mute.getAttribute('aria-pressed'),'true');
   assert.equal(await solo.getAttribute('aria-pressed'),'false');
   await solo.click();
   await p.waitForFunction(()=>isPlaying&&RENAX_MULTI.solo&&window.auditPlays.length>0);
   assert.equal(await mute.getAttribute('aria-pressed'),'false');
   assert.equal(await solo.getAttribute('aria-pressed'),'true');
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('renax.multimetro.v1')).tracks[0].mute),false);
   await mute.click();
   await p.waitForFunction(()=>isPlaying&&!RENAX_MULTI.solo);
   assert.equal(await mute.getAttribute('aria-pressed'),'true');
   assert.equal(await solo.getAttribute('aria-pressed'),'false');
   const count=await p.evaluate(()=>window.auditPlays.length);
   await p.waitForTimeout(650);
   assert.equal(await p.evaluate(()=>window.auditPlays.length),count,'Muted track must remain silent');
   await p.locator('#multiTracks .sequence-preview-play').first().click();
   await p.waitForFunction(()=>isPlaying&&RENAX_MULTI.solo&&JSON.parse(localStorage.getItem('renax.multimetro.v1')).tracks[0].mute===false);
   assert.equal(await mute.getAttribute('aria-pressed'),'false');
   assert.equal(await solo.getAttribute('aria-pressed'),'true');
   console.log('PASS Solo and Mute are exclusive during playback and in saved track state');
  }finally{await p.close();}
  const mobile=await h.browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  try{
   await mobile.goto(h.url);
   await mobile.evaluate(()=>RENAX_WORKSPACE.go('multi'));
   await showMeasures(mobile);
   await mobile.locator('#multiPresetLibrary .multi-preset-open').first().click();
   const bank=mobile.locator('#multiTracks .multi-track').first().locator('.multi-bank-row select');
   const choices=await bank.locator('option:not([disabled])').evaluateAll(options=>options.map(o=>o.value).filter(value=>value!=='addLocalSamples'));
   const selected=await bank.inputValue(),next=choices.includes('clic')&&selected!=='clic'?'clic':choices.find(value=>value!==selected);
   assert(next,'A second sound must be available');
   await mobile.evaluate(()=>RENAX_MULTI.start());
   await mobile.waitForFunction(()=>isPlaying&&RENAX_MULTI.generation>0);
   const generation=await mobile.evaluate(()=>RENAX_MULTI.generation);
   const trigger=mobile.locator('#multiTracks .multi-track').first().locator('.multi-bank-row .numbox-button');
   await trigger.click();
   const menu=mobile.locator('#multiTracks .multi-track').first().locator('.multi-bank-row .numbox-menu');
   await mobile.waitForFunction(()=>document.querySelector('.multi-bank-row .numbox-menu:popover-open'));
   const bounds=await menu.evaluate(element=>element.getBoundingClientRect().toJSON());
   assert(bounds.left>=0&&bounds.right<=390&&bounds.top>=0&&bounds.bottom<=844,JSON.stringify(bounds));
   assert(await menu.evaluate(element=>{const r=element.getBoundingClientRect();return element.contains(document.elementFromPoint(r.left+20,r.top+20));}));
   await menu.locator('.numbox-option').evaluateAll((options,value)=>options.find(o=>o.dataset.value===value)?.click(),next);
   await mobile.waitForFunction(value=>document.querySelector('#multiTracks .multi-bank-row select')?.value===value&&!document.querySelector('#multiTracks .multi-bank-row select')?.disabled,next);
   assert.equal(await mobile.evaluate(()=>isPlaying),true);
   assert.equal(await mobile.evaluate(()=>RENAX_MULTI.generation),generation,'Sound changes must keep the transport running');
   console.log('PASS mobile sound menu and live bank switching');
  }finally{await mobile.close();}
 }finally{await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
