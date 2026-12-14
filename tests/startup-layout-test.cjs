'use strict';
const assert = require('node:assert/strict');
const { start, save } = require('./audio-harness.cjs');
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

        // V6: verify actual control placement, disclosure and transport visibility.
        const v6 = await p.evaluate(() => {
          const box = (selector) =>
            document.querySelector(selector).getBoundingClientRect().toJSON();
          const settings = document.getElementById('workspaceControls');
          return {
            active: document.body.classList.contains('v6-layout'),
            open: settings.open,
            signature: (document.querySelector('.console-quick') || settings).contains(
              document.getElementById('metroSigGroup'),
            ),
            directTempo: !!document.querySelector('.console-quick #bpmDisplay'),
            presets: settings.contains(document.getElementById('workspacePresetBar')),
            audio: !!document.getElementById('soundBank').closest('.v6-audio-controls'),
            audioBelowNav: document
              .getElementById('workspaceNav')
              .nextElementSibling?.contains(document.getElementById('soundBank')),
            utilityButtons: [
              '#toolSwitchLink',
              '#fullscreenBtn',
              '#index2SettingsBtn',
              '#directAccountBtn',
            ].map(box),
            transport: !!document.getElementById('playBtn').closest('.v6-audio'),
            timer: !!document.getElementById('trainTimer').closest('.v6-audio'),
            settings: box('#workspaceControls'),
            quick: document.querySelector('.console-quick') ? box('.console-quick') : null,
            sound: box('.v6-audio-controls'),
            stage: box('.v6-stage'),
            play: box('#playBtn'),
            tabs: [...document.querySelectorAll('#workspaceNav button')].map((e) =>
              e.getBoundingClientRect().toJSON(),
            ),
            tuner: box('#toolSwitchLink'),
            icons: box('#headerAccountActions'),
          };
        });
        for (const key of ['active', 'signature', 'presets', 'audio', 'transport', 'timer'])
          assert.equal(v6[key], true, 'V6 ' + key);
        assert.equal(v6.directTempo, theme === 'dark');
        assert.equal(v6.open, !v6.directTempo);
        assert.equal(!!v6.audioBelowNav, width === 390 && v6.directTempo);
        assert(v6.play.height > 0 && v6.play.bottom <= 901, 'Playback stays inside the viewport');
        if (width === 390) {
          if (v6.directTempo) {
            for (const icon of v6.utilityButtons) {
              assert(
                Math.abs(icon.top - v6.utilityButtons[0].top) <= 1,
                'Utility icons share one row',
              );
              assert(
                Math.abs(icon.width - 44) <= 1 && Math.abs(icon.height - 44) <= 1,
                'Equal utility targets',
              );
            }
            assert(
              v6.tabs.every((tab) => Math.abs(tab.top - v6.tabs[0].top) <= 1),
              'Six tabs in one row',
            );
          } else {
            assert(v6.tuner.bottom <= v6.icons.top + 1, 'Tuner above app icons on mobile');
            assert(
              Math.abs(v6.tabs[0].top - v6.tabs[2].top) < 2 && v6.tabs[3].top > v6.tabs[0].top,
              'Six tabs in two rows',
            );
          }
          assert(v6.settings.bottom <= v6.stage.top + 1);
        } else if (v6.directTempo) {
          assert(
            v6.stage.bottom <= v6.settings.top + 1,
            'Advanced settings below the PC visualizer',
          );
          assert(Math.abs(v6.quick.top - v6.sound.top) <= 1, 'PC control deck shares one row');
          assert(
            v6.quick.right <= v6.sound.left + 1 && v6.quick.width >= 500,
            'Tempo deck has usable width',
          );
          assert(v6.sound.bottom <= v6.stage.top + 1, 'Control deck above the PC visualizer');
          assert(Math.abs(v6.play.x + v6.play.width / 2 - width / 2) <= 1, 'Centered PC playback');
          assert(v6.settings.height <= 40, 'Compact PC advanced disclosure');
          assert(
            v6.tabs.every((tab) => Math.abs(tab.width - v6.tabs[0].width) <= 1),
            'Equal PC navigation widths',
          );
        } else assert(v6.settings.right <= v6.stage.left + 1);
        const summary = p.locator('#workspaceControls>summary');
        if (v6.open) await summary.click();
        await p.waitForFunction(() => !document.getElementById('workspaceControls').open);
        if (width === 1440) {
          const label = p.locator('.v6-settings-label');
          assert.equal(
            await label.evaluate((e) => getComputedStyle(e).writingMode),
            theme === 'dark' ? 'horizontal-tb' : 'vertical-rl',
          );
          assert.equal(await label.evaluate((e) => getComputedStyle(e).transform), 'none');
        }
        await summary.click();
        await p.waitForFunction(() => document.getElementById('workspaceControls').open);
        await p.screenshot({
          path:
            (process.env.TEST_OUTPUT_DIR || 'tests/results') +
            '/v6-' +
            width +
            '-' +
            theme +
            '.png',
          animations: 'disabled',
        });
        for (const name of [
          'Track',
          'Multipiste',
          'Entraînement',
          'Polyrythmie',
          'Séquenceur',
          'Métronome',
        ])
          await p.getByRole('tab', { name, exact: true }).click();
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
      const summary = p.locator('#workspaceControls>summary');
      const stage = p.locator('.v6-stage');
      const geometry = () =>
        p.evaluate(() => {
          const box = (selector) =>
            document.querySelector(selector).getBoundingClientRect().toJSON();
          return {
            open: document.getElementById('workspaceControls').open,
            nav: box('#workspaceNav'),
            soundStrip: box('.v6-audio-controls'),
            quick: document.querySelector('.console-quick') ? box('.console-quick') : null,
            settingsSummary: box('#workspaceControls>summary'),
            soundBelowNav: document
              .getElementById('workspaceNav')
              .nextElementSibling?.classList.contains('v6-audio-controls'),
            figure: document.querySelector('.console-signal-figure')
              ? box('.console-signal-figure')
              : null,
            transportRows: getComputedStyle(document.querySelector('.v6-transport'))
              .gridTemplateRows,
            iconSizes: [...document.querySelectorAll('#workspaceNav button svg')].map((e) =>
              e.getBoundingClientRect().toJSON(),
            ),
            tabs: [...document.querySelectorAll('#workspaceNav button')].map((e) =>
              e.getBoundingClientRect().toJSON(),
            ),
            stage: box('.v6-stage'),
            circle: box('#sequencerContainer'),
            measure: box('.v6-stage-head'),
            main: box('.main-grid'),
            audio: box('.v6-audio'),
            play: box('#playBtn'),
            transport: box('.v6-transport'),
            timer: box('#workspaceTimer'),
            timerLabel: box('.v6-transport .workspace-timer-label'),
            timerValue: box('#trainTimer'),
            bank: box('.v6-audio-controls .numbox-button'),
            volume: box('.v6-audio-controls .volume-row'),
            audioLabels: [
              ...document.querySelectorAll('.v6-audio-controls .control-group > label'),
            ].map((e) => e.getBoundingClientRect().toJSON()),
            overflow: document.documentElement.scrollWidth > innerWidth,
          };
        });
      const initial = await geometry();
      if (theme === 'dark') {
        assert(initial.quick.height <= 106, 'Compact mobile tempo deck');
        assert(
          initial.settingsSummary.height >= 30 && initial.settingsSummary.height <= 34,
          'Compact mobile advanced disclosure',
        );
      }
      assert.equal(
        initial.open,
        height > 700 && theme !== 'dark',
        JSON.stringify({ width, height, theme, initial }),
      );
      for (const open of [initial.open, !initial.open]) {
        if ((await geometry()).open !== open) await summary.click();
        await p.waitForFunction(
          (open) => document.getElementById('workspaceControls').open === open,
          open,
        );
        await stage.scrollIntoViewIfNeeded();
        await p.waitForFunction(
          () => document.getElementById('sequencerContainer').offsetWidth >= 160,
        );
        await p.locator('#sequencerContainer').scrollIntoViewIfNeeded();
        const g = await geometry();
        assert(!g.overflow, JSON.stringify({ width, height, theme, g }));
        assert.equal(g.tabs.length, 6);
        for (const [i, tab] of g.tabs.entries()) {
          assert(Math.abs(tab.width - g.tabs[0].width) <= 1, JSON.stringify(g.tabs));
          assert(Math.abs(tab.height - g.tabs[0].height) <= 1, JSON.stringify(g.tabs));
          if (theme === 'dark') {
            assert(Math.abs(tab.top - g.tabs[0].top) <= 1, JSON.stringify(g.tabs));
            assert(tab.width >= 44 && tab.height >= 44, 'Equal usable icon targets');
            assert(
              Math.abs(g.iconSizes[i].width - 22) <= 1 && Math.abs(g.iconSizes[i].height - 22) <= 1,
              'Equal icon dimensions',
            );
          } else {
            assert(Math.abs(tab.left - g.tabs[i % 3].left) <= 1, JSON.stringify(g.tabs));
            assert(Math.abs(tab.top - g.tabs[i < 3 ? 0 : 3].top) <= 1, JSON.stringify(g.tabs));
          }
        }
        if (theme === 'dark') {
          for (const i of [1, 2, 3, 4, 5])
            assert(Math.abs(g.tabs[i].left - g.tabs[i - 1].right - 4) <= 1, JSON.stringify(g.tabs));
          assert(
            g.soundBelowNav &&
              g.soundStrip.top >= g.nav.bottom - 1 &&
              g.soundStrip.bottom <= g.main.top + 1,
            JSON.stringify(g),
          );
          assert(g.soundStrip.height <= 56, 'One horizontal sound strip');
          assert(g.transportRows.trim().split(/\s+/).length === 1, 'Transport uses one row');
          assert(
            Math.abs(g.play.top + g.play.height / 2 - g.timer.top - g.timer.height / 2) <= 2,
            JSON.stringify(g),
          );
          assert(
            g.figure &&
              Math.abs(g.play.top + g.play.height / 2 - g.figure.top - g.figure.height / 2) <= 2,
            JSON.stringify(g),
          );
          assert(g.audio.height <= 62, 'Compact transport');
          // Reproduce reordered native controls after fullscreen/resize. Must not add a row.
          await p.evaluate(() => {
            const t = document.querySelector('.v6-transport');
            t.append(t.querySelector('.visu-bottom'));
          });
          const moved = await geometry();
          for (const key of ['play', 'timer', 'figure', 'audio', 'stage', 'circle'])
            assert.deepEqual(
              moved[key],
              g[key],
              'Stable transport when native children are reordered',
            );
        } else {
          assert(Math.abs(g.tabs[3].top - g.tabs[0].bottom - 5) <= 1, JSON.stringify(g.tabs));
          for (const i of [1, 2, 4, 5])
            assert(Math.abs(g.tabs[i].left - g.tabs[i - 1].right - 5) <= 1, JSON.stringify(g.tabs));
        }
        assert(g.stage.height >= 219, JSON.stringify({ width, height, theme, g }));
        assert(g.circle.height >= 160 && g.circle.width >= 160, JSON.stringify(g));
        assert(g.measure.bottom <= g.circle.top + 1, JSON.stringify(g));
        assert(g.play.height >= 40 && g.play.bottom <= height + 1, JSON.stringify(g));
        assert(Math.abs(g.play.left + g.play.width / 2 - width / 2) <= 1, JSON.stringify(g));
        assert(g.timer.left >= g.play.right - 1, JSON.stringify(g));
        assert(g.timerLabel.right <= g.audio.right + 1, JSON.stringify(g));
        assert(g.timerValue.right <= g.audio.right + 1, JSON.stringify(g));
        assert(g.timerValue.left >= g.play.right - 1, JSON.stringify(g));
        assert(Math.abs(g.bank.width - g.volume.width) <= 1, JSON.stringify(g));
        assert(Math.abs(g.bank.top - g.volume.top) <= 1, JSON.stringify(g));
        assert.equal(g.audioLabels.length, 2);
        assert(Math.abs(g.audioLabels[0].top - g.audioLabels[1].top) <= 1, JSON.stringify(g));
        assert(g.audio.height <= 132, JSON.stringify(g));
        assert(g.audio.top >= g.main.bottom - 1, JSON.stringify(g));
        assert(
          g.circle.top >= g.main.top - 1 && g.circle.bottom <= g.main.bottom + 1,
          JSON.stringify(g),
        );
        await p.screenshot({
          path:
            (process.env.TEST_OUTPUT_DIR || 'tests/results') +
            `/v6-phone-${width}-${height}-${theme}-${open ? 'open' : 'closed'}.png`,
          animations: 'disabled',
        });
      }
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
    console.log('PASS six startup layouts below CLS 0.1, real navigation and fail-open recovery');
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
