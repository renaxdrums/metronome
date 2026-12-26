'use strict';
const assert = require('node:assert/strict');
const { start, showMeasures } = require('./audio-harness.cjs');


// Reproduce the legacy WebView contract: neither API methods nor its selector.
async function verifyLegacyWebView(runtime) {
  const page = await runtime.browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      for (const name of ['showPopover', 'hidePopover', 'togglePopover']) {
        Object.defineProperty(HTMLElement.prototype, name, { configurable: true, value: undefined });
      }
      const matches = Element.prototype.matches;
      Element.prototype.matches = function(selector) {
        if (selector.includes(':popover-open')) throw new DOMException('Unsupported selector', 'SyntaxError');
        return matches.call(this, selector);
      };
    });
    await page.goto(runtime.url);
    await page.waitForFunction(() => window.RENAX_WORKSPACE && document.querySelector('#renaxGuideToggle'));
    // Settle the automatic first-gesture fullscreen transition before showing help.
    await page.locator('#workspaceNav [data-workspace=metronome]').tap();
    await page.waitForFunction(() => !document.documentElement.dataset.renaxAutoFullscreenPending);
    await page.evaluate(() => document.fonts.ready);
    const guide = page.locator('#renaxGuideToggle');
    const tooltip = page.locator('#renaxGuideTooltip');
    const bpm = page.locator('#bpmDisplay');
    await guide.tap();
    assert(await tooltip.isVisible());
    await bpm.tap();
    await page.waitForFunction(() => !document.querySelector('#renaxGuideTooltip').hidden &&
      document.querySelector('#renaxGuideTooltip strong').textContent === 'Tempo (BPM)');
    assert(await tooltip.isVisible(), 'Legacy tooltip uses fixed positioning');
    await bpm.tap();
    assert(await page.locator('#renaxTempoDialog').isVisible(), 'Second tap opens tempo entry');
    await page.locator('#renaxTempoDialog [data-tempo-cancel]').tap();
    await guide.tap();
    assert.equal(await guide.getAttribute('aria-pressed'), 'false');
    const wrap = page.locator('.numbox-custom:has(> #activeNumerator)');
    const trigger = wrap.locator('> .numbox-button');
    await trigger.tap();
    await wrap.locator('.numbox-option[data-value="7"]').tap();
    await page.waitForFunction(() => document.getElementById('activeNumerator').value === '7');
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    await page.locator('#workspaceNav [data-workspace=polyrhythm]').tap();
    await page.waitForFunction(() => document.body.dataset.workspace === 'polyrhythm');
    assert.equal(await page.locator('.app-error-notice').count(), 0);
    assert.deepEqual(errors, [], 'Legacy WebView must not query unsupported :popover-open');
  } finally { await page.close(); }
}

// Regression for the guide stealing clicks from the Training timer, particularly
// in the short landscape transport. Check real hit targets, not only CSS rules.
async function verifyGuidePlacement(runtime) {
  const viewports = [[1365,850],[1101,700],[834,1112],[390,844],[320,740],[768,355],[667,320]];
  for (const [width,height] of viewports) {
    const page = await runtime.browser.newPage({ viewport:{width,height}, hasTouch:width<=1100 });
    try {
      await page.goto(runtime.url);
      await page.waitForFunction(() => window.RENAX_WORKSPACE && document.querySelector('#renaxGuideToggle'));
      await page.evaluate(() => document.fonts.ready);
      for (const theme of ['dark','light','ivory','avant']) {
        await page.evaluate(theme => document.documentElement.dataset.theme=theme, theme);
        for (const workspace of ['metronome','polyrhythm','training','sequence','multi','tracks']) {
          await page.evaluate(workspace => RENAX_WORKSPACE.go(workspace), workspace);
          const trainingPane=page.locator('#workspaceMobileViews [data-pane=training]');
          if(workspace==='training' && await trainingPane.isVisible()) await trainingPane.click();
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          const result = await page.evaluate(() => {
            const guide=document.getElementById('renaxGuideToggle'), transport=document.querySelector('.studio-transport');
            const footer=guide.closest('footer');
            const bounds=element => element?.getBoundingClientRect().toJSON();
            const visible=element => !!element?.getClientRects().length && getComputedStyle(element).visibility==='visible';
            const hit=element => {
              const r=element.getBoundingClientRect();
              return !!element.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            };
            const controls=[...transport.querySelectorAll('#playBtn,#trainBtn,#studioChooseTrack,#workspaceTimer')].filter(visible);
            const overlaps=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
            const g=bounds(guide), f=bounds(footer), t=bounds(transport);
            const train=controls.find(element=>element.id==='trainBtn');
            let trainingLabel=null;
            if(train){
              const labels=[...train.querySelectorAll('.train-label-full,.train-label-compact')].filter(visible);
              const label=labels[0],range=document.createRange(),b=bounds(train);
              range.selectNodeContents(label);
              const text=range.getBoundingClientRect();
              trainingLabel={count:labels.length,compact:label.classList.contains('train-label-compact'),
                lines:range.getClientRects().length,inside:text.left>=b.left-1&&text.right<=b.right+1&&text.top>=b.top-1&&text.bottom<=b.bottom+1,
                accessible:train.getAttribute('aria-label')};
            }
            const play=controls.find(element=>element.id==='playBtn');
            const choose=controls.find(element=>element.id==='studioChooseTrack');
            const timerLabel=transport.querySelector('.workspace-timer-label');
            const measureLabel=element=>{
              const range=document.createRange();
              range.selectNodeContents(element);
              const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
              return {lines:new Set(rects.map(r=>Math.round(r.top))).size,rect:range.getBoundingClientRect().toJSON()};
            };
            let playLabel=null;
            if(play){
              const style=getComputedStyle(play), after=getComputedStyle(play,'::after'), before=getComputedStyle(play,'::before');
              const px=value=>Number.parseFloat(value)||0;
              const ctx=document.createElement('canvas').getContext('2d');
              ctx.font=after.font;
              const label=after.content.replace(/^"|"$/g,'')||play.dataset.transportLabel||'';
              playLabel={label,nowrap:after.whiteSpace==='nowrap',textWidth:ctx.measureText(label).width+px(after.letterSpacing)*label.length,
                available:play.clientWidth-px(style.paddingLeft)-px(style.paddingRight)-px(before.width)-px(before.borderLeftWidth)-px(before.borderRightWidth)-2*px(style.columnGap)};
            }
            return {playLabel,chooseLabel:choose?measureLabel(choose):null,
              timerLabel:visible(timerLabel)?measureLabel(timerLabel):null,guide:g,footer:f,transport:t,viewport:{width:innerWidth,height:innerHeight},guideHit:hit(guide),trainingLabel,
              controls:controls.map(element=>({id:element.id,bounds:bounds(element),hit:hit(element),overlap:overlaps(g,bounds(element))}))};
          });
          const context=JSON.stringify({width,height,theme,workspace,result});
          assert(result.guide.width>0 && result.guide.height>0 && result.guideHit,context);
          assert(result.guide.left>=0 && result.guide.top>=0 && result.guide.right<=result.viewport.width+1 && result.guide.bottom<=result.viewport.height+1,context);
          assert(result.footer.right-result.guide.right<=16 && result.guide.right<=result.footer.right+1,context);
          for (const control of result.controls) {
            assert(!control.overlap && control.hit,context);
            if(control.id!=='workspaceTimer') assert(Math.abs((control.bounds.left+control.bounds.right)/2-(result.transport.left+result.transport.right)/2)<=2,context);
          }
          const narrow=width<=380||(width<=1100&&height<=600&&width>height);
          if(narrow && result.playLabel){
            assert(result.playLabel.nowrap,context);
            if(workspace==='tracks') assert.match(result.playLabel.label,/^(Lire|Play)$/,context);
            if(/^(Lire|Play|Stop|Arrêter)$/.test(result.playLabel.label)) assert(result.playLabel.textWidth<=result.playLabel.available+1,context);
          }
          if(narrow && result.chooseLabel){
            const r=result.chooseLabel.rect, b=result.controls.find(c=>c.id==='studioChooseTrack').bounds;
            assert(result.chooseLabel.lines<=2 && r.top>=b.top-1 && r.bottom<=b.bottom+1 && r.left>=b.left-1 && r.right<=b.right+1,context);
          }
          if((width<=500||narrow) && result.timerLabel){
            assert(result.timerLabel.lines===1,context);
            assert(result.timerLabel.rect.right<=result.guide.left+1,context);
            const center=result.controls.find(c=>c.id!=='workspaceTimer');
            if(center) assert(result.timerLabel.rect.left>=center.bounds.right-1,context);
          }
          if(workspace==='training'){
            const label=result.trainingLabel;
            const compact=width<=500||(width<=1100&&height<=600&&width>height);
            assert(label && label.count===1 && label.compact===compact && label.inside,context);
            if(compact) assert.equal(label.lines,1,context);
            assert.equal(label.accessible,"Démarrer l'entraînement",context);
          }
          const timerControl=result.controls.find(control=>control.id==='workspaceTimer');
          const transportControl=result.controls.find(control=>control.id!=='workspaceTimer');
          if(timerControl && transportControl) assert(timerControl.bounds.left>=transportControl.bounds.right-1,context);
          if(workspace==='metronome'||workspace==='training') {
            const guide=page.locator('#renaxGuideToggle');
            await guide.click();
            assert.equal(await guide.getAttribute('aria-pressed'),'true',context);
            await guide.click();
            assert.equal(await guide.getAttribute('aria-pressed'),'false',context);
          }
        }
      }
      console.log(`Guide placement: ${width}x${height}, four themes, six workspaces, PASS`);
    } finally { await page.close(); }
  }
}

(async () => {
  const runtime = await start({ onboarding: true });
  const errors = [];
  try {
    await verifyLegacyWebView(runtime);
    for (const viewport of [{ width: 1365, height: 850 }, { width: 390, height: 844 }]) {
      const touch = viewport.width < 500;
      const page = await runtime.browser.newPage({ viewport, hasTouch: touch, isMobile: touch });
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(runtime.url);
      await page.waitForFunction(() => window.RENAX_WORKSPACE_PRESETS && window.RENAX_MULTI && window.RENAX_SONGS);
      assert.deepEqual(await page.evaluate(() => measures.map(m => [m.numerator, m.denominator, m.tempo, m.beatSubdivisions])),
        [[4, 4, 120, [1, 1, 1, 1]]]);
      const libraries = await page.evaluate(() => window.RENAX_WORKSPACE_PRESETS.libraries);
      assert.deepEqual(libraries.metronome.map(p => p.name), ['Preset Démo 1', 'Preset Démo 2']);
      assert.deepEqual(libraries.metronome[1].state.measures[0].beatStates, [[1,1],[1,0,3,3],[1,2,0,3],[1,1,3,0]]);
      assert.deepEqual(libraries.polyrhythm[0].state.measures[0].polyVoices.map(v => v.count), [5,4,3]);
      assert.equal(libraries.training.length, 0);
      assert.equal(libraries.sequence[0].name, 'Démo');
      const guide = page.locator('#renaxGuideToggle');
      assert(await guide.isVisible(), 'Guide button is visible');
      const guideBounds = await guide.boundingBox();
      const playBounds = await page.locator('#playBtn').boundingBox();
      assert(guideBounds && playBounds && Math.abs(playBounds.x + playBounds.width / 2 - viewport.width / 2) <= 2);
      assert(guideBounds.x >= playBounds.x + playBounds.width, 'Guide does not cover Play');
      await guide.click();
      assert.equal(await guide.getAttribute('aria-pressed'), 'true');
      const bpm = page.locator('#bpmDisplay');
      if (touch) await bpm.tap(); else await bpm.hover();
      await page.waitForFunction(() => !document.querySelector('#renaxGuideTooltip').hidden &&
        document.querySelector('#renaxGuideTooltip strong').textContent === 'Tempo (BPM)');
      const tipBox = await page.locator('#renaxGuideTooltip').boundingBox();
      assert(tipBox && tipBox.x >= 0 && tipBox.y >= 0 && tipBox.x + tipBox.width <= viewport.width + 1 &&
        tipBox.y + tipBox.height <= viewport.height + 1);
      const inspect = async (control, title, detail) => {
        if (touch) await control.tap(); else await control.hover();
        await page.waitForFunction(({ title, detail }) => {
          const tip = document.querySelector('#renaxGuideTooltip');
          return !tip.hidden && tip.querySelector('strong').textContent === title &&
            tip.querySelector('span').textContent === detail;
        }, { title, detail });
      };
      const numerator = 'Nombre de temps dans la mesure.';
      const denominator = 'Indique la figure de note qui sert d’unité de base pour construire la mesure.';
      await inspect(page.locator('.numbox-custom:has(> #activeNumerator) > .numbox-button'), 'Numérateur', numerator);
      await inspect(page.locator('.numbox-custom:has(> #activeDenominator) > .numbox-button'), 'Dénominateur', denominator);
      await inspect(page.locator('#trainTimer'), 'Chronomètre', 'Indique le temps écoulé depuis le démarrage du métronome.');
      if (!touch) await inspect(page.locator('#workspaceNav [data-workspace=sequence]'), 'Séquenceur', '');
      await guide.click();
      assert.equal(await guide.getAttribute('aria-pressed'), 'false');
      await bpm.click();
      const entry = page.locator('#renaxTempoInput');
      assert(await entry.isVisible(), 'Manual tempo entry opens');
      await entry.fill('138');
      await entry.press('Enter');
      await page.waitForFunction(() => document.querySelector('#bpmSlider').value === '138' && measures[0].tempo === 138);
      await bpm.click();
      await entry.fill('1000');
      await entry.press('Enter');
      assert(await entry.isVisible(), 'Out-of-range tempo rejected');
      await entry.fill('120');
      await entry.press('Enter');
      await page.waitForFunction(() => measures[0].tempo === 120);
      await page.evaluate(() => RENAX_WORKSPACE.go('sequence'));
      await showMeasures(page);
      assert.deepEqual(await page.evaluate(() => measures.map(m => [m.numerator,m.denominator,m.tempo,m.beatSubdivisions])),
        [[4,4,120,[1,1,1,1]],[5,8,120,[1,1,1,1,1]]]);
      await guide.click();
      const blockNum = page.locator('.sequence-signature-row .numbox-button').first();
      const blockDen = page.locator('.sequence-signature-row .numbox-button').nth(1);
      await inspect(blockNum, 'Numérateur', numerator);
      await inspect(blockDen, 'Dénominateur', denominator);
      await guide.click();
      await page.locator('#sequenceAddMeasure').click();
      assert.deepEqual(await page.evaluate(() => measures[2].beatSubdivisions), [1,1,1,1]);
      await page.evaluate(() => RENAX_WORKSPACE.go('multi'));
      const multi = await page.evaluate(() => JSON.parse(localStorage.getItem('renax.multimetro.v1')));
      assert.equal(multi.presets[0].name, 'Démo');
      assert.deepEqual(multi.tracks.map(t => [t.bank,t.numerator,t.denominator,t.volume,t.mute]),
        [['userElectric',4,4,.76,false],['gospelKick',4,4,1,false],['gospelSnare',4,4,1,false],
         ['beep',5,8,.61,false],['userViii',7,8,1,false],['voiceMale',4,4,1,true]]);
      // Actual Multipiste interaction: the guide must neither obscure its
      // tools nor prevent the user from switching panes or editing the score.
      const partition=page.locator('#scorePartitionBtn');
      if(await partition.getAttribute('aria-pressed')!=='true') await partition.click();
      await page.waitForFunction(()=>document.querySelector('#rhythmScore svg') && !document.querySelector('#scoreEditBtn').hidden);
      const pencil=page.locator('#scoreEditBtn');
      const noToolbarOverlap=async()=>{
        const collisions=await page.evaluate(()=>{
          const tip=document.querySelector('#renaxGuideTooltip').getBoundingClientRect();
          return ['#scoreMetronomeBtn','#scorePartitionBtn','#scoreEditBtn','#panicBtn','#undoBtn'].filter(selector=>{
            const b=document.querySelector(selector)?.getBoundingClientRect();
            return b&&b.width&&b.height&&tip.left<b.right&&tip.right>b.left&&tip.top<b.bottom&&tip.bottom>b.top;
          });
        });
        assert.deepEqual(collisions,[],'Guide must not cover the partition toolbar');
      };
      await guide.click();
      assert.equal(await guide.getAttribute('aria-pressed'),'true');
      if(touch){
        const tracksTab=page.locator('#workspaceMobileViews [data-pane=seq]');
        await inspect(tracksTab,'Pistes','Affiche les pistes : ajoute une piste, sélectionne-la et règle son rythme, son niveau et son son.');
        assert.equal(await page.evaluate(()=>document.body.dataset.mobilePane),'visu');
        assert(await page.locator('#renaxGuideTooltip .guide-touch-hint').isVisible());
        await noToolbarOverlap();
        await tracksTab.tap();
        await page.waitForFunction(()=>document.body.dataset.mobilePane==='seq');
        await page.evaluate(()=>RENAX_WORKSPACE.go('multi'));
        await page.waitForFunction(()=>document.body.dataset.mobilePane==='visu');
      }
      await inspect(pencil,'Éditer la partition','Ouvre les outils de notation pour modifier les figures, les silences et les subdivisions. Touche une note pour la sélectionner.');
      assert.equal(await pencil.getAttribute('aria-pressed'),'false');
      if(touch){
        await noToolbarOverlap();
        await pencil.tap();
      }else await pencil.click();
      await page.waitForFunction(()=>document.querySelector('#scoreEditBtn').getAttribute('aria-pressed')==='true' &&
        !document.querySelector('#rhythmEditor').hidden && document.querySelector('#rhythmEditor').children.length>0);
      assert(await page.locator('#rhythmEditor').isVisible(),'Editor opens with the guide still active');
      assert.equal(await guide.getAttribute('aria-pressed'),'true');
      await guide.click();
      if(touch) await pencil.tap();else await pencil.click();
      await page.waitForFunction(()=>document.querySelector('#rhythmEditor').hidden);
      if(touch) await pencil.tap();else await pencil.click();
      await page.waitForFunction(()=>!document.querySelector('#rhythmEditor').hidden);
      console.log('Multipiste guide and native score editor: '+viewport.width+'x'+viewport.height+' PASS');
      const playlist = await page.evaluate(() => RENAX_SONGS.library.profiles[0]);
      assert.equal(playlist.name, 'Démo Playlist');
      assert.equal(playlist.songs[0].name, 'Démo');
      assert.equal(playlist.songs[0].amorce, true);
      assert.deepEqual(playlist.songs[0].countIn, { count:1, numerator:4, denominator:4 });
      assert.deepEqual(playlist.songs[0].sections.map(s => s.count), [2,2,2,2,2,1,2,1]);
      assert(playlist.songs[0].sections.every(s => s.measure.tempo === 120 && s.measure.numerator === 4 && s.measure.denominator === 4));
      await page.close();
    }
    const page = await runtime.browser.newPage();
    await page.addInitScript(() => {
      localStorage.setItem('renax.workspacePresets.v1', JSON.stringify({
        version:1,libraries:{metronome:[],polyrhythm:[],training:[],sequence:[]},selected:{}
      }));
      localStorage.setItem('renax.multimetro.v1', JSON.stringify({version:1,tracks:[],presets:[],selectedPreset:'',bpm:120}));
      localStorage.setItem('renax-drums-songs-v1', JSON.stringify({version:1,activeProfile:'mine',profiles:[{id:'mine',name:'Ma playlist',songs:[]}]}));
    });
    await page.goto(runtime.url);
    await page.waitForFunction(() => window.RENAX_WORKSPACE_PRESETS && window.RENAX_SONGS);
    assert(Object.values(await page.evaluate(() => window.RENAX_WORKSPACE_PRESETS.libraries)).every(p => p.length === 0));
    assert.equal(await page.evaluate(() => RENAX_SONGS.library.profiles[0].name), 'Ma playlist');
    await page.evaluate(() => RENAX_WORKSPACE.go('sequence'));
    assert.equal(await page.evaluate(() => measures.length), 1);
    await page.evaluate(() => RENAX_WORKSPACE.go('multi'));
    assert.notEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('renax.multimetro.v1')).presets[0]?.name), 'Démo');
    assert.deepEqual(errors, []);
    await page.close();
    await verifyGuidePlacement(runtime);
    console.log('Onboarding demo, guide and existing-library preservation checks passed.');
  } finally {
    await runtime.browser.close();
    runtime.server?.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
