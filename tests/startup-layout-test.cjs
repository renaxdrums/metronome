'use strict';
const assert = require('node:assert/strict');
const { start, save, newTrack } = require('./audio-harness.cjs');
const names = ['Métronome', 'Polyrythmie', 'Entraînement', 'Séquenceur', 'Multipiste', 'Track'];
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;
async function geometry(p) {
  return p.evaluate(() => {
    const box = (s) => {
      const e = document.querySelector(s),
        r = e?.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility === 'visible'
        ? r.toJSON()
        : null;
    };
    const union = (selectors) => {
      const boxes = selectors.map(box).filter(Boolean);
      if (!boxes.length) return null;
      const left = Math.min(...boxes.map((r) => r.left));
      const top = Math.min(...boxes.map((r) => r.top));
      const right = Math.max(...boxes.map((r) => r.right));
      const bottom = Math.max(...boxes.map((r) => r.bottom));
      return {
        x: left,
        y: top,
        left,
        top,
        right,
        bottom,
        width: right - left,
        height: bottom - top,
      };
    };
    return {
      title: document.querySelector('#studioWorkspaceTitle').textContent,
      titleAccent: document.querySelector('#studioWorkspaceTitle .title-orange')?.textContent,
      titleInk: getComputedStyle(document.querySelector('#studioWorkspaceTitle')).color,
      titleAccentInk:
        document.querySelector('#studioWorkspaceTitle .title-orange') &&
        getComputedStyle(document.querySelector('#studioWorkspaceTitle .title-orange')).color,
      selected: document.querySelector('#workspaceNav [aria-selected=true] span').textContent,
      pane: document.body.dataset.mobilePane,
      open: document.getElementById('workspaceControls').open,
      nav: box('#workspaceNav'),
      deck: box('.studio-deck'),
      main: box('.main-grid'),
      stage: box('.panel-visu'),
      side: box('.panel-training') || box('.panel-seq'),
      splitter: box('.studio-splitter'),
      circle: box('#sequencerContainer'),
      measure: box('.studio-stage-head'),
      caption: document.getElementById('activeMeasureLabel').getBoundingClientRect().toJSON(),
      captionVisible: box('#activeMeasureLabel') !== null,
      viewSwitch: box('#scoreViewSwitch'),
      editTools: box('.reset-undo-tools'),
      workbar: box('.studio-workbar'),
      measureInStage: document
        .querySelector('.panel-visu')
        .contains(document.getElementById('activeMeasureLabel')),
      settings: box('#workspaceControls>summary'),
      presets: box('#workspacePresetBar>summary'),
      fader: box('#tempoFader'),
      range: box('#tempoRangeTrigger'),
      metricControl: box('#metroSigGroup') || box('#polyControls'),
      tempo:
        box('.workspace-tempo-group') ||
        union(['.workspace-tempo-group>label', '#bpmDisplay', '#tapBtn', '.tempo-slider-row']),
      metric: box('.studio-metric') || union(['.studio-metric-label', '#metroSigGroup']),
      bank: box('.studio-deck .control-group:has(#soundBank) .numbox-button'),
      volume: box('.studio-deck .volume-row'),
      transport: box('.studio-transport'),
      play: box('#playBtn') || box('#trainBtn') || box('#studioChooseTrack'),
      timer: box('#workspaceTimer'),
      timerInStage: document
        .querySelector('.panel-visu')
        .contains(document.getElementById('workspaceTimer')),
      timerCount: document.querySelectorAll('#trainTimer').length,
      pulseBoxes: [...document.querySelectorAll('#sequencerContainer .step')].map((e) =>
        e.getBoundingClientRect().toJSON(),
      ),
      figure: box('.console-signal-figure'),
      timerLabel: box('.workspace-timer-label'),
      timerValue: box('#trainTimer'),
      tabs: [...document.querySelectorAll('#workspaceNav button')].map((e) =>
        e.getBoundingClientRect().toJSON(),
      ),
      icons: [...document.querySelectorAll('#workspaceNav button svg')].map((e) =>
        e.getBoundingClientRect().toJSON(),
      ),
      tools: ['#toolSwitchLink', '#fullscreenBtn', '#index2SettingsBtn', '#directAccountBtn'].map(
        box,
      ),
      audioBelowNav: document
        .getElementById('workspaceNav')
        .nextElementSibling?.contains(document.getElementById('soundBank')),
      transportRows: getComputedStyle(document.querySelector('.studio-transport')).gridTemplateRows,
      overflow: document.documentElement.scrollWidth > innerWidth,
      controlsCount: ['#playBtn', '#trainBtn', '#studioChooseTrack'].filter((s) => box(s)).length,
    };
  });
}
async function verifyWorkspaces(p, width, height, theme, capture) {
  let ref;
  const mobile = width <= 1100;
  const refined = theme === 'dark' && width <= 720 && height >= width;
  for (const name of names) {
    await p.getByRole('tab', { name, exact: true }).click();
    await p.waitForFunction(
      () =>
        document.querySelector('#studioWorkspaceTitle').textContent ===
        document.querySelector('#workspaceNav [aria-selected=true] span').textContent,
    );
    await p.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const g = await geometry(p),
      where = JSON.stringify({ name, width, height, theme, g });
    assert.equal(g.title, name, where);
    assert.equal(
      g.titleAccent,
      ['nome', 'rythmie', 'ment', 'ceur', 'piste', 'ck'][names.indexOf(name)],
      where,
    );
    assert.notEqual(g.titleInk, g.titleAccentInk, where);
    assert.equal(g.overflow, false, where);
    assert.equal(g.controlsCount, 1, where);
    assert(
      g.audioBelowNav && g.nav.bottom <= g.deck.top + 1 && g.deck.bottom <= g.main.top + 1,
      where,
    );
    assert(g.stage && g.circle && g.play && g.timer && g.fader && g.range, where);
    assert.equal(g.figure, null, 'No decorative transport illustration: ' + where);
    assert.equal(g.timerCount, 1, 'Only the native counter: ' + where);
    assert(g.stage.height >= 219, where);
    assert(
      g.circle.width >= 160 && g.circle.height >= 160 && near(g.circle.width, g.circle.height, 2),
      where,
    );
    assert(
      g.circle.left >= g.stage.left - 1 &&
        g.circle.right <= g.stage.right + 1 &&
        g.circle.top >= g.stage.top - 1 &&
        g.circle.bottom <= g.stage.bottom + 1,
      where,
    );
    assert(g.measureInStage && g.measure && g.caption && g.viewSwitch && g.editTools, where);
    assert.equal(g.captionVisible, false, 'Measure caption hidden in every workspace: ' + where);
    assert(g.caption.width > 0 && g.caption.height > 0, 'Stage geometry preserved: ' + where);
    assert(g.measure.top >= g.stage.top && g.measure.bottom <= g.circle.top + 1, where);
    if (mobile || name === 'Métronome') assert.equal(g.splitter, null, where);
    else {
      assert(g.splitter && g.side, where);
      assert(
        near(g.splitter.left + g.splitter.width / 2, (g.stage.right + g.side.left) / 2),
        where,
      );
    }
    if (!mobile) {
      assert(
        g.viewSwitch.left - g.stage.left >= 0 && g.viewSwitch.left - g.stage.left <= 20,
        where,
      );
      assert(
        g.stage.right - g.editTools.right >= -1 && g.stage.right - g.editTools.right <= 20,
        where,
      );
    }
    assert(near(g.caption.left + g.caption.width / 2, g.stage.left + g.stage.width / 2), where);
    assert(near(g.circle.left + g.circle.width / 2, g.stage.left + g.stage.width / 2), where);
    assert(g.viewSwitch.right <= g.caption.left && g.caption.right <= g.editTools.left, where);
    assert(
      near(g.viewSwitch.top, g.editTools.top) && near(g.viewSwitch.height, g.editTools.height),
      where,
    );
    assert(
      g.play.height >= 40 &&
        g.play.bottom <= height + 1 &&
        near(g.play.left + g.play.width / 2, width / 2),
      where,
    );
    if (name === 'Métronome') {
      assert(g.timerInStage && !g.timerLabel, 'Numeric timer in circular stage: ' + where);
      assert(g.stage.right - g.timer.right <= 14 && g.stage.right >= g.timer.right, where);
      assert(g.stage.bottom - g.timer.bottom <= 14 && g.stage.bottom >= g.timer.bottom, where);
      for (const pulse of g.pulseBoxes)
        assert(
          g.timer.right <= pulse.left ||
            g.timer.left >= pulse.right ||
            g.timer.bottom <= pulse.top ||
            g.timer.top >= pulse.bottom,
          'Timer cannot cover a beat: ' + where,
        );
    } else {
      assert(
        !g.timerInStage &&
          g.timerLabel &&
          g.timer.left >= g.play.right - 1 &&
          g.timerLabel.right <= g.transport.right + 1 &&
          g.timerValue.right <= g.transport.right + 1,
        where,
      );
      assert(near(g.play.top + g.play.height / 2, g.timer.top + g.timer.height / 2, 2), where);
    }
    assert.equal(g.transportRows.trim().split(/\s+/).length, 1, where);
    assert(g.transport.height <= 62 && !g.settings, where);
    if (['Multipiste', 'Track'].includes(name)) assert.equal(g.presets, null, where);
    else assert(g.presets && g.presets.height >= 30 && g.presets.height <= 34, where);
    assert.equal(g.tabs.length, 6);
    for (const [i, t] of g.tabs.entries()) {
      assert(
        near(t.width, g.tabs[0].width) &&
          near(t.height, g.tabs[0].height) &&
          near(t.top, g.tabs[0].top),
        where,
      );
      if (mobile) {
        assert(t.width >= 44 && t.height >= 44, where);
        const iconSize = refined ? 19 : 22;
        assert(near(g.icons[i].width, iconSize) && near(g.icons[i].height, iconSize), where);
        if (refined)
          assert(near(g.icons[i].left + g.icons[i].width / 2, t.left + t.width / 2), where);
      }
      if (i) assert(near(t.left, g.tabs[i - 1].right + 4), where);
    }
    assert(g.bank && !g.volume && g.metricControl, where);
    assert(near(g.bank.top, g.metricControl.top, 2), where);
    if (mobile) {
      assert.equal(g.pane, 'visu', where);
      assert(g.tempo.height <= 106, where);
      for (const icon of g.tools)
        assert(
          icon && near(icon.top, g.tools[0].top) && near(icon.width, 44) && near(icon.height, 44),
          where,
        );
      assert(g.bank.bottom <= g.tempo.top + 1 && g.metricControl.bottom <= g.tempo.top + 1, where);
      assert(g.stage.bottom <= (g.presets?.top ?? g.transport.top) + 1, where);
      if (name === 'Métronome') assert.equal(g.workbar, null, where);
      else assert(g.workbar && g.workbar.bottom <= g.stage.top + 1, where);
    }
    if (ref) {
      for (const k of ['nav', 'deck', 'play', 'transport'])
        for (const axis of ['x', 'y', 'width', 'height']) {
          const difference = 0;
          assert(near(g[k][axis], ref[k][axis] + difference), 'Shared position ' + k + ' ' + where);
        }
      for (const axis of ['x', 'width'])
        assert(near(g.main[axis], ref.main[axis]), 'Shared instrument bounds ' + where);
      assert(g.main.bottom >= ref.main.bottom - 1, 'No empty advanced controls row ' + where);
      if (mobile) {
        assert(
          near(g.main.top - ref.main.top, g.workbar.height + 4, 2),
          'Only the editor selector uses extra height ' + where,
        );
      } else assert(near(g.main.top, ref.main.top), where);
    } else ref = g;
    if (capture)
      await p.screenshot({
        path:
          (process.env.TEST_OUTPUT_DIR || 'tests/results') +
          '/studio-' +
          width +
          '-' +
          theme +
          '-' +
          name +
          '.png',
        animations: 'disabled',
      });
    if (mobile && name !== 'Métronome') {
      const editor = p.locator('#workspaceMobileViews button:last-child');
      await editor.click();
      assert(
        await p.locator(name === 'Entraînement' ? '.panel-training' : '.panel-seq').isVisible(),
        where,
      );
      assert(
        await p
          .locator(
            name === 'Entraînement'
              ? '#trainBtn'
              : name === 'Track'
                ? '#studioChooseTrack'
                : '#playBtn',
          )
          .isVisible(),
        where,
      );
      await p.locator('#workspaceMobileViews [data-pane=visu]').click();
      assert(await p.locator('#sequencerContainer').isVisible(), where);
    }
  }
  await p.getByRole('tab', { name: 'Métronome', exact: true }).click();
  const summary = p.locator('#tempoRangeTrigger');
  const initial = await geometry(p);
  assert.equal(initial.open, false);
  await summary.click();
  const open = await geometry(p);
  assert.equal(open.open, false);
  assert(await p.locator('#tempoRangeExtend').isVisible());
  assert(
    open.circle.width >= 160 &&
      open.circle.height >= 160 &&
      near(open.circle.width, initial.circle.width, 2),
  );
  assert(open.play.bottom <= height + 1);
  // Reordering native children may not change the transport or visualizer geometry.
  await p.evaluate(() => {
    const t = document.querySelector('.studio-transport');
    t.append(t.querySelector('.visu-bottom'));
  });
  const moved = await geometry(p);
  for (const k of ['play', 'timer', 'figure', 'transport', 'stage', 'circle'])
    assert.deepEqual(moved[k], open[k], 'Stable transport after child reorder');
  await summary.click();
  assert(!(await p.locator('#tempoRangePopup').isVisible()));
}
async function verifyDesktopSplitter(p) {
  const grip = p.locator('.studio-splitter');
  const select = async (name) => {
    await p.getByRole('tab', { name, exact: true }).click();
    await p.waitForFunction(
      () =>
        document.querySelector('#studioWorkspaceTitle').textContent ===
        document.querySelector('#workspaceNav [aria-selected=true] span').textContent,
    );
  };
  const drag = async (delta) => {
    const rect = await grip.boundingBox();
    assert(rect);
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + delta, y, { steps: 10 });
    await p.mouse.up();
    await p.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
  };
  const verifyGeometry = async () => {
    const g = await geometry(p);
    assert(g.stage && g.side && g.splitter && g.circle);
    assert(near(g.splitter.left + g.splitter.width / 2, (g.stage.right + g.side.left) / 2));
    assert(g.stage.width >= 319 && g.side.width >= 359);
    assert(near(g.circle.left + g.circle.width / 2, g.stage.left + g.stage.width / 2, 2));
    assert(g.viewSwitch.left - g.stage.left >= 0 && g.viewSwitch.left - g.stage.left <= 20);
    assert(g.stage.right - g.editTools.right >= -1 && g.stage.right - g.editTools.right <= 20);
    assert.equal(g.overflow, false);
    return g;
  };
  for (const name of names.slice(1)) {
    await select(name);
    const before = await verifyGeometry();
    await drag(-160);
    const smaller = await verifyGeometry();
    assert(smaller.stage.width < before.stage.width - 100);
    assert(smaller.side.width > before.side.width + 100);
    await drag(320);
    const larger = await verifyGeometry();
    assert(larger.stage.width > before.stage.width + 50);
    assert(larger.side.width < before.side.width - 50);
    await select('Métronome');
    assert.equal(await grip.isVisible(), false);
    await select(name);
    assert(near((await verifyGeometry()).stage.width, larger.stage.width));
    await grip.focus();
    await p.keyboard.press('ArrowLeft');
    assert(near((await verifyGeometry()).stage.width, larger.stage.width - 24, 2));
    if (name === 'Track') {
      const current = await verifyGeometry();
      // Exercise the real CSS breakpoint without depending on the host window manager.
      const viewport = await p.context().newCDPSession(p);
      await viewport.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 720,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await p.waitForFunction(
        () => getComputedStyle(document.querySelector('.studio-splitter')).display === 'none',
      );
      assert.equal(await grip.isVisible(), false);
      await viewport.send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await p.waitForFunction(() => !document.querySelector('.studio-splitter').hidden);
      assert(near((await verifyGeometry()).stage.width, current.stage.width, 2));
      await viewport.detach();
    }
    await grip.dblclick();
    const reset = await verifyGeometry();
    assert(near(reset.stage.width, before.stage.width));
    assert(near(reset.side.width, before.side.width));
    if (name === 'Track') {
      // A real editor used to freeze the Export button at its initial pixel width.
      await newTrack(p);
      await grip.focus();
      await p.keyboard.press('End');
      const detail = await p.evaluate(() => {
        const panel = document.querySelector('.panel-seq');
        const exportButton = document.querySelector('#mp3ExportOpen');
        const addButton = document.querySelector('.track-add-section:not(#mp3ExportOpen)');
        return {
          scroll: panel.scrollWidth - panel.clientWidth,
          exportWidth: exportButton.getBoundingClientRect().width,
          addWidth: addButton.getBoundingClientRect().width,
        };
      });
      assert(
        detail.scroll <= 2 && near(detail.exportWidth, detail.addWidth),
        JSON.stringify(detail),
      );
      await grip.dblclick();
    }
  }
  await select('Métronome');
}
(async () => {
  const h = await start(),
    runs = [];
  try {
    for (const width of [1440, 390])
      for (const theme of ['dark', 'light', 'ivory']) {
        const p = await h.browser.newPage({ viewport: { width, height: 900 } }),
          errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const cdp = await p.context().newCDPSession(p);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: width === 390 ? 4 : 1 });
        await p.addInitScript((theme) => {
          localStorage.setItem('renax-appearance', theme);
          window.__layout = { value: 0, revealedAt: null };
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) if (!e.hadRecentInput) __layout.value += e.value;
          }).observe({ type: 'layout-shift', buffered: true });
          new MutationObserver(() => {
            if (
              document.documentElement?.dataset.workspaceReady &&
              !document.documentElement.hasAttribute('data-workspace-loading') &&
              __layout.revealedAt === null
            )
              __layout.revealedAt = performance.now();
          }).observe(document, { attributes: true, subtree: true });
        }, theme);
        await p.goto(h.url);
        await p.waitForFunction(
          () =>
            window.RENAX_WORKSPACE &&
            !document.documentElement.hasAttribute('data-workspace-loading'),
        );
        await p.waitForTimeout(1100);
        const result = await p.evaluate(() => ({
          ...__layout,
          reason: document.documentElement.dataset.workspaceReady,
          loadingAt: performance.getEntriesByName('renax-workspace-loading')[0]?.startTime,
          visibleAt: performance.getEntriesByName('renax-workspace-visible')[0]?.startTime,
          busy: document.querySelector('.main-grid').hasAttribute('aria-busy'),
          overflow: document.documentElement.scrollWidth > innerWidth,
          visible: getComputedStyle(document.querySelector('.main-grid')).visibility,
        }));
        save('startup-layout-progress.json', {
          runs: [...runs, { width, theme, ...result, errors }],
        });
        assert(result.value < 0.1, JSON.stringify({ width, theme, ...result }));
        assert(
          result.reason === 'ready' &&
            result.revealedAt !== null &&
            result.visibleAt - result.loadingAt < 3000,
          'Must reveal normally within 3000 ms of entering the loading state; navigation latency is recorded separately',
        );
        assert.equal(result.busy, false);
        assert.equal(result.visible, 'visible');
        assert.equal(result.overflow, false);

        await verifyWorkspaces(p, width, 900, theme, true);
        if (width === 1440 && theme === 'dark') await verifyDesktopSplitter(p);
        assert.deepEqual(errors, []);
        runs.push({ width, theme, ...result, errors });
        await p.close();
      }
    // A phone can have a much shorter usable viewport than its physical display.
    // Exercise both disclosure states on real DOM geometry, including all themes.
    for (const [width, height, theme] of [
      [320, 740, 'dark'],
      [360, 640, 'dark'],
      [393, 652, 'dark'],
      [412, 684, 'dark'],
      [360, 640, 'light'],
      [360, 640, 'ivory'],
      [360, 640, 'avant'],
      [390, 844, 'dark'],
      [430, 932, 'dark'],
    ]) {
      const p = await h.browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
      });
      await p.addInitScript((theme) => localStorage.setItem('renax-appearance', theme), theme);
      await p.goto(h.url);
      await p.waitForFunction(
        () =>
          window.RENAX_WORKSPACE &&
          !document.documentElement.hasAttribute('data-workspace-loading'),
      );
      await verifyWorkspaces(p, width, height, theme, false);
      await p.close();
    }
    // A presentation script failure cannot leave the working core permanently hidden.
    const p = await h.browser.newPage();
    await p.route('**/workspace-layout.js*', (r) => r.abort());
    await p.goto(h.url);
    await p.waitForFunction(() => !document.documentElement.hasAttribute('data-workspace-loading'));
    assert(await p.locator('.main-grid').isVisible());
    assert.equal(
      await p.evaluate(() => document.documentElement.dataset.workspaceReady),
      'timeout',
    );
    assert.equal(await p.locator('.main-grid').getAttribute('aria-busy'), null);
    await p.close();
    save('startup-layout-results.json', { runs, failOpen: true });
    console.log(
      'PASS startup CLS < 0.1, shared layout for six modules, short phones, editor access and fail-open recovery',
    );
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
