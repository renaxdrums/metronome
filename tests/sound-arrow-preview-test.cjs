'use strict';
const assert=require('node:assert/strict');
const {start,openControls}=require('./audio-harness.cjs');

(async()=>{
 const harness=await start();
 const page=await harness.browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  // Exercise the real automatic first-gesture fullscreen request, but hold
  // its promise open so the resize/keyboard race is deterministic in CI.
  await page.addInitScript(()=>{
   const nativeRequest=Element.prototype.requestFullscreen;
   if(!nativeRequest)return;
   let release;
   const gate=new Promise(resolve=>{release=resolve;});
   window.releaseSoundTestFullscreen=release;
   Element.prototype.requestFullscreen=function(...args){
    return nativeRequest.apply(this,args).then(result=>gate.then(()=>result));
   };
  });
  await page.goto(harness.url);
  await openControls(page);
  const initial=await page.evaluate(()=>{
   const bank=document.getElementById('soundBank');
   window.soundArrowChanges=[];
   window.soundArrowPreviews=[];
   bank.addEventListener('change',()=>window.soundArrowChanges.push(bank.value));
   for(const [id,item] of Object.entries(SOUND_BANKS)){
    if(item.isVoice||typeof item.play!=='function')continue;
    const play=item.play;
    item.play=function(...args){window.soundArrowPreviews.push(id);return play.apply(this,args);};
   }
   return {value:bank.value,sounds:[...bank.options].filter(o=>!o.hidden&&o.value!=='addLocalSamples').map(o=>o.value)};
  });
  const button=page.locator('#soundBank').locator('..').locator('.numbox-button');
  await button.click();
  const next=initial.sounds[(initial.sounds.indexOf(initial.value)+1)%initial.sounds.length];
  const next2=initial.sounds[(initial.sounds.indexOf(initial.value)+2)%initial.sounds.length];
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#soundBank').inputValue(),next,'First arrow must select NEXT sound');
  await page.waitForFunction(id=>window.soundArrowPreviews.includes(id),next);
  await page.waitForFunction(()=>!document.fullscreenEnabled||!!document.fullscreenElement);
  await page.evaluate(()=>{if(document.fullscreenElement)window.dispatchEvent(new Event('resize'));});
  assert.equal(await button.getAttribute('aria-expanded'),'true','First-gesture fullscreen resize must not close the sound bank');
  assert.equal(await page.locator('#soundBank').inputValue(),next,'Fullscreen must preserve the selected sound');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#soundBank').inputValue(),next2);
  await page.waitForFunction(id=>window.soundArrowPreviews.includes(id),next2);
  await page.evaluate(()=>window.releaseSoundTestFullscreen?.());
  await page.waitForFunction(()=>!document.documentElement.dataset.renaxAutoFullscreenPending);
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.locator('#soundBank').inputValue(),next);
  assert.equal(await page.evaluate(()=>currentBank),next);
  assert.equal(await page.evaluate(()=>window.soundArrowChanges.length),3,'Each arrow changes sound without Enter');
  assert.equal(await button.getAttribute('aria-expanded'),'true','Arrows keep bank open');
  await page.keyboard.press('Alt+ArrowDown');
  assert.equal(await page.evaluate(()=>currentBank),next,'Alt+Arrow must only reorder, never switch bank');
  const expectedAfterReorder=await page.evaluate(()=>{
   const select=document.querySelector('#soundBank');
   const menu=select.closest('.numbox-custom').querySelector('.numbox-menu');
   const options=[...menu.querySelectorAll('.numbox-option:not(:disabled)')].filter(item=>item.dataset.value!=='addLocalSamples');
   const index=options.findIndex(item=>item.dataset.value===select.value);
   return options[(index+1)%options.length].dataset.value;
  });
  await page.keyboard.press('Escape');
  assert.equal(await button.getAttribute('aria-expanded'),'false');
  await button.focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#soundBank').inputValue(),expectedAfterReorder,'Arrow also works when dropdown starts closed');
  // A rebuilt menu or popover autofocus can leave focus on a stale card.
  // A normal arrow must advance from the native selected sound, not that card.
  const expectedWithStaleFocus=await page.evaluate(()=>{
   const select=document.querySelector('#soundBank');
   const menu=select.closest('.numbox-custom').querySelector('.numbox-menu');
   const options=[...menu.querySelectorAll('.numbox-option:not(:disabled)')].filter(item=>item.dataset.value!=='addLocalSamples');
   const index=options.findIndex(item=>item.dataset.value===select.value);
   options[(index-1+options.length)%options.length].focus({preventScroll:true});
   return options[(index+1)%options.length].dataset.value;
  });
  const changeCount=await page.evaluate(()=>window.soundArrowChanges.length);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#soundBank').inputValue(),expectedWithStaleFocus,'Arrow must advance from selected sound even when focus is stale');
  assert.equal(await page.evaluate(()=>window.soundArrowChanges.length),changeCount+1);
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.value),expectedWithStaleFocus,'Focus follows selected card');
  // Simulate transient loss of DOM focus while the popover stays open.
  const expectedWithLostFocus=await page.evaluate(()=>{
   const select=document.querySelector('#soundBank');
   const menu=select.closest('.numbox-custom').querySelector('.numbox-menu');
   const options=[...menu.querySelectorAll('.numbox-option:not(:disabled)')].filter(item=>item.dataset.value!=='addLocalSamples');
   const index=options.findIndex(item=>item.dataset.value===select.value);
   document.activeElement.blur();
   return options[(index+1)%options.length].dataset.value;
  });
  assert.equal(await page.evaluate(()=>document.activeElement===document.body),true);
  assert.equal(await button.getAttribute('aria-expanded'),'true');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#soundBank').inputValue(),expectedWithLostFocus,'Open sound menu recovers keyboard navigation after focus loss');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.value),expectedWithLostFocus);
  await page.keyboard.press('Escape');
  assert.equal(await button.getAttribute('aria-expanded'),'false');
  assert.equal(await button.evaluate(element=>element===document.activeElement),true);
  await button.click();
  await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
  assert.equal(await button.getAttribute('aria-expanded'),'false','Ordinary resize must still close the bank');
  assert.deepEqual(errors,[]);
  console.log('PASS: desktop bank arrow selection and audible preview, open/closed, Alt+Arrow protected');
 }finally{
  await harness.browser.close();
  harness.server?.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
