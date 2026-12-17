'use strict';
const assert = require('node:assert/strict');
const {start, showMeasures} = require('./audio-harness.cjs');

(async () => {
 const h=await start();
 try {
  const page=await h.browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  try {
   await page.goto(h.url);
   await page.evaluate(()=>RENAX_WORKSPACE.go('multi'));
   await showMeasures(page);
   await page.locator('#multiPresetLibrary .multi-preset-open').first().click();
   const bank=page.locator('#multiTracks .multi-track').first().locator('.multi-bank-row select');
   const choices=await bank.locator('option:not([disabled])').evaluateAll(options=>options.map(o=>o.value).filter(value=>value!=='addLocalSamples'));
   assert(choices.length>1);
   await page.evaluate(()=>RENAX_MULTI.start());
   await page.waitForFunction(()=>isPlaying&&RENAX_MULTI.generation>0);
   const before=await page.evaluate(()=>RENAX_MULTI.generation);
   const selected=await bank.inputValue();
   const next=choices.includes('clic')&&selected!=='clic'?'clic':choices.find(value=>value!==selected);
   const trigger=page.locator('#multiTracks .multi-track').first().locator('.multi-bank-row .numbox-button');
   await trigger.click();
   const menu=page.locator('#multiTracks .multi-track').first().locator('.multi-bank-row .numbox-menu');
   await page.waitForFunction(()=>document.querySelector('.multi-bank-row .numbox-menu:popover-open'));
   const bounds=await menu.evaluate(element=>element.getBoundingClientRect().toJSON());
   assert(bounds.left>=0&&bounds.right<=390&&bounds.top>=0&&bounds.bottom<=844,JSON.stringify(bounds));
   assert(await menu.evaluate(element=>element.contains(document.elementFromPoint(element.getBoundingClientRect().left+20,element.getBoundingClientRect().top+20))));
   await menu.locator('.numbox-option').evaluateAll((options,value)=>options.find(o=>o.dataset.value===value)?.click(),next);
   await page.waitForFunction(value=>document.querySelector('#multiTracks .multi-bank-row select')?.value===value&&!document.querySelector('#multiTracks .multi-bank-row select')?.disabled,next);
   const after=await page.evaluate(()=>({playing:isPlaying,generation:RENAX_MULTI.generation,bank:document.querySelector('#multiTracks .multi-bank-row select')?.value}));
   assert.equal(after.playing,true);
   assert.equal(after.generation,before,'Sound changes must keep the transport and cursor generation');
   assert.equal(after.bank,next);
  } finally {await page.close();}
 } finally {await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
