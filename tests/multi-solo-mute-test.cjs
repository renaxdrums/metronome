const assert=require('node:assert/strict');
const {start}=require('./audio-harness.cjs');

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
 }finally{await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
