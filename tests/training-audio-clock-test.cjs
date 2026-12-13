const assert=require('node:assert/strict');
const {start}=require('./audio-harness.cjs');

(async()=>{
 const h=await start();
 try{
  const p=await h.browser.newPage();
  try{
   await p.goto(h.url);
   await p.getByRole('tab',{name:'Entraînement',exact:true}).click();
   await p.getByRole('tab',{name:'Par paliers',exact:true}).click();
   await p.locator('#trainIntervalUnit').selectOption('seconds');
   await p.locator('#trainInterval').fill('30');
   await p.evaluate(()=>{
    const original=initAudio;
    initAudio=async(...args)=>{await new Promise(resolve=>setTimeout(resolve,300));return original(...args);};
   });
   await p.locator('#trainBtn').click();
   await p.waitForTimeout(100);
   const pending=await p.evaluate(()=>({playing:isPlaying,clock:training.audioStartTime,timer:training.intervalId}));
   assert.equal(pending.playing,false);
   assert.equal(pending.clock,null);
   assert.equal(pending.timer,null);
   await p.waitForFunction(()=>isPlaying&&Number.isFinite(training.audioStartTime));
   const before=await p.evaluate(()=>audioCtx.currentTime-training.audioStartTime);
   await p.evaluate(()=>audioCtx.suspend());
   await p.waitForTimeout(300);
   const frozen=await p.evaluate(()=>audioCtx.currentTime-training.audioStartTime);
   assert(Math.abs(frozen-before)<.05,JSON.stringify({before,frozen}));
   const anchor=await p.evaluate(()=>training.audioStartTime);
   await p.evaluate(()=>audioCtx.resume());
   // Audio device startup can lag the wall clock on a busy CI runner.
   // Observe the actual audio-clock advance, with a bounded deadline.
   await p.waitForFunction(({frozen,anchor})=>audioCtx.state==='running'&&training.audioStartTime===anchor&&audioCtx.currentTime-anchor-frozen>.2,{frozen,anchor},{timeout:1500});
   const resumed=await p.evaluate(()=>audioCtx.currentTime-training.audioStartTime);
   assert(resumed-frozen>.2,JSON.stringify({frozen,resumed}));
   assert.equal(await p.evaluate(()=>training.audioStartTime),anchor,'Resume must preserve the original training clock anchor');
   await p.locator('#trainBtn').click();
   console.log('PASS training clock waits for audio and freezes/resumes with AudioContext');
  }finally{await p.close();}
 }finally{await h.browser.close();h.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
