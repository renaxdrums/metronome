const assert=require('node:assert/strict');
const {start}=require('./audio-harness.cjs');

(async()=>{
 const runtime=await start();
 try{
  const page=await runtime.browser.newPage();
  try{
   await page.goto(runtime.url);
   const result=await page.evaluate(async()=>{
    RENAX_WORKSPACE.go('sequence');
    const original=metronomeMeasures[0].beatStates[0][0];
    metronomeMeasures[0].beatStates[0][0]=original===2?3:2;
    RENAX_EDIT_HISTORY.leaveWorkspace();
    RENAX_WORKSPACE.go('tracks');
    const library=JSON.parse(JSON.stringify(RENAX_SONGS.library));
    library.profiles[0].name='Track audit edit';
    RENAX_SONGS.replaceLibrary(library);RENAX_STORAGE.write(library);
    RENAX_WORKSPACE.go('sequence');document.querySelector('#undoBtn').click();
    const module={trackName:RENAX_SONGS.library.profiles[0].name,beat:metronomeMeasures[0].beatStates[0][0],original};
    metronomeMeasures[0].beatStates[0][0]=3;
    RENAX_EDIT_HISTORY.leaveWorkspace();
    await RENAX_STORAGE.switchScope('user:history-audit',{version:1,activeProfile:'default',profiles:[{id:'default',name:'Other account',songs:[]}]});
    document.querySelector('#undoBtn').click();
    const account={scope:RENAX_STORAGE.scope,name:RENAX_SONGS.library.profiles[0].name,undoDisabled:document.querySelector('#undoBtn').disabled};
    RENAX_WORKSPACE.go('multi');document.querySelector('#multiPresetLibrary .multi-preset-open')?.click();
    const add=document.querySelector('#multiControls .multi-add');
    for(let i=0;i<63;i++)add.click();
    const before=document.querySelectorAll('#multiTracks .multi-track-head').length;
    document.querySelector('#multiTracks .multi-actions button')?.click();
    const after=document.querySelectorAll('#multiTracks .multi-track-head').length;
    return {module,account,before,after,addDisabled:add.disabled};
   });
   assert.equal(result.module.trackName,'Track audit edit',JSON.stringify(result));
   assert.equal(result.module.beat,result.module.original,JSON.stringify(result));
   assert.equal(result.account.name,'Other account',JSON.stringify(result));
   assert.equal(result.account.undoDisabled,true,JSON.stringify(result));
   assert.equal(result.before,64,JSON.stringify(result));
   assert.equal(result.after,64,JSON.stringify(result));
   assert.equal(result.addDisabled,true,JSON.stringify(result));
   console.log('PASS isolated undo by module/account and 64-track creation/duplication limit');
  }finally{await page.close();}
 }finally{await runtime.browser.close();runtime.server?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
