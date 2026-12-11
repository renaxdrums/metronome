'use strict';
const assert = require('node:assert/strict');
const { start, save, showMeasures } = require('./audio-harness.cjs');

(async () => {
  const runtime = await start();
  const results = [];
  try {
    for (const viewport of [{width:1280,height:850},{width:390,height:740}]) {
      const page = await runtime.browser.newPage({viewport});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(runtime.url);
      await page.getByRole('tab',{name:'Séquenceur',exact:true}).click();
      await showMeasures(page);
      const loop = page.locator('#sequencePlaybackMode');
      assert.equal(await loop.count(),1,'Only one loop toggle exists');
      assert(await loop.isVisible(),'Loop icon must be visible in Sequencer');
      assert.equal(await loop.locator('svg').count(),1,'Single loop icon');
      assert.equal(await loop.textContent(),'','No extra text or alternate one-shot button');
      assert.equal(await loop.getAttribute('aria-pressed'),'true','Loop is the default');
      assert.equal(await page.locator('#sequencePane .sequence-playback-options').count(),0,'No second mode selector');
      const overflow = await page.locator('#sequencePane').evaluate(el => el.scrollWidth - el.clientWidth);
      assert(overflow <= 1, 'Sequencer must not overflow horizontally: '+overflow);

      for (const [mode,preview,counts,expected] of [
        ['once',false,[13],52],
        ['once',true,[13],52],
        ['once',false,[13,2],58],
        ['loop',false,[13],60],
        ['loop',true,[13],60]
      ]) {
        const expectedPressed=String(mode==='loop');
        if(await loop.getAttribute('aria-pressed')!==expectedPressed)await loop.click();
        assert.equal(await loop.getAttribute('aria-pressed'),expectedPressed,'Single loop icon toggles the requested mode');
        const actual = await page.evaluate(({mode,preview,counts,expected}) => {
          const previous = { audioCtx, playClick, scheduleVisualUpdate, timeout:window.setTimeout,
            measures, metronomeMeasures, appMode, currentBank, isPlaying, playbackStarting,
            loopedMeasure, playingMeasureIndex, currentStepInMeasure, nextNoteTime,
            silentModeEnabled };
          let clock=0;
          const events=[], timers=[];
          try {
            window.setTimeout=(fn,delay)=>{timers.push({fn,delay});return timers.length;};
            scheduleVisualUpdate=()=>{};
            audioCtx={get currentTime(){return clock;}};
            currentBank='clic';
            appMode='metronome';
            isPlaying=false;
            playbackStarting=false;
            training.active=false;
            training.engaged=false;
            silentModeEnabled=false;
            measures=counts.map((count,i)=>{
              const m=createMeasure(i===0?4:3,4,120);
              m.repeatCount=String(count);
              return m;
            });
            metronomeMeasures=measures;
            loopedMeasure=preview?measures[0]:null;
            playingMeasureIndex=0;
            currentStepInMeasure=0;
            nextNoteTime=.1;
            playClick=(state,time,first,context)=>{
              if(context.subIndex===0)events.push({time,index:playingMeasureIndex});
            };
            for(let tick=0;tick<1600 && events.length<expected+8;tick++){
              scheduler();
              clock+=.1;
            }
            return {count:events.length,events:events.slice(0,5),nextNoteTime,stops:timers.filter(t=>t.delay>300).length};
          }finally{
            stopMetronome();
            window.setTimeout=previous.timeout;
            audioCtx=previous.audioCtx;
            playClick=previous.playClick;
            scheduleVisualUpdate=previous.scheduleVisualUpdate;
            measures=previous.measures;
            metronomeMeasures=previous.metronomeMeasures;
            appMode=previous.appMode;
            currentBank=previous.currentBank;
            isPlaying=previous.isPlaying;
            playbackStarting=previous.playbackStarting;
            loopedMeasure=previous.loopedMeasure;
            playingMeasureIndex=previous.playingMeasureIndex;
            currentStepInMeasure=previous.currentStepInMeasure;
            nextNoteTime=previous.nextNoteTime;
            silentModeEnabled=previous.silentModeEnabled;
          }
        },{mode,preview,counts,expected});
        if(mode==='once')assert.equal(actual.count,expected,`One-shot ${counts.join('+')} preview=${preview}: no extra beat`);
        else assert(actual.count>=expected,`Loop ${counts.join('+')} preview=${preview}: playback must continue`);
        results.push({viewport:viewport.width,mode,preview,counts,beats:actual.count});
      }
      assert.deepEqual(errors,[],'No browser errors');
      await page.close();
    }
  }finally{
    await runtime.browser.close();
    runtime.server?.close();
  }
  save('sequence-playback-mode-results.json',results);
  console.log(results);
})().catch(error=>{console.error(error);process.exitCode=1;});
