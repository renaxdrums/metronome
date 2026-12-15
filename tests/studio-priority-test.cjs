'use strict';

const assert = require('node:assert/strict');
const { start, save } = require('./audio-harness.cjs');

// The shared musical deck must give musical values precedence over audio settings,
// without hiding a control or clipping extended tempo and signature values.
(async () => {
  const h = await start();
  const results = [];
  try {
    for (const [width, height] of [
      [320, 640],
      [360, 670],
      [390, 844],
      [430, 932],
      [834, 1112],
      [1440, 900],
      [844, 390],
      [858, 600],
    ]) {
      const portrait = width <= 1100 && height > width;
      const p = await h.browser.newPage({
        viewport: { width, height },
        hasTouch: width <= 1100,
        reducedMotion: 'reduce',
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(h.url);
      await p.waitForFunction(
        () =>
          window.RENAX_WORKSPACE &&
          !document.documentElement.hasAttribute('data-workspace-loading'),
      );
      for (const theme of ['dark', 'ivory', 'avant', 'light']) {
        await p.evaluate(
          (value) => document.querySelector('[data-appearance="' + value + '"]').click(),
          theme,
        );
        for (const tempo of [76, 120, 999]) {
          await p.evaluate((value) => {
            const slider = document.getElementById('bpmSlider');
            slider.value = String(value);
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            for (const [id, signature] of [
              ['activeNumerator', '20'],
              ['activeDenominator', '32'],
            ]) {
              const select = document.getElementById(id);
              select.value = signature;
              select.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }, tempo);
          const g = await p.evaluate(() => {
            const box = (e) => {
              const r = e.getBoundingClientRect();
              return {
                x: r.x,
                y: r.y,
                w: r.width,
                h: r.height,
                right: r.right,
                bottom: r.bottom,
                font: parseFloat(getComputedStyle(e).fontSize),
              };
            };
            const query = (s) => box(document.querySelector(s));
            const bpm = document.getElementById('bpmDisplay');
            const range = document.createRange();
            range.selectNodeContents(bpm);
            const text = range.getBoundingClientRect();
            const signature = [...document.querySelectorAll('#metroSigGroup .numbox-button')].map(
              (e) => ({
                ...box(e),
                text: e.textContent.trim(),
                scroll: e.firstElementChild.scrollWidth,
                client: e.firstElementChild.clientWidth,
              }),
            );
            return {
              tempo: query('.workspace-tempo-group'),
              metric: query('.studio-metric'),
              bpm: box(bpm),
              bpmText: bpm.textContent.trim(),
              bpmTextRight: text.right,
              tap: query('#tapBtn'),
              signature,
              bank: query('.studio-deck .control-group:has(#soundBank) .numbox-button'),
              volume: query('#volumeValue'),
              volumeRow: query('.volume-row'),
              fader: query('#tempoFader'),
              range: query('#tempoRangeTrigger'),
              master: masterVolume,
              stage: query('.panel-visu'),
              deck: query('.studio-deck'),
              overflow: document.documentElement.scrollWidth > innerWidth,
            };
          });
          const where = JSON.stringify({ width, height, theme, tempo, g });
          assert.equal(g.overflow, false, where);
          assert(
            g.tap.right <= g.range.x + 1 || g.range.right <= g.tap.x + 1 ||
            g.tap.bottom <= g.range.y + 1 || g.range.bottom <= g.tap.y + 1,
            'Tap Tempo must not overlap the BPM range: ' + where,
          );
          assert(g.bpmText.startsWith(String(tempo)), where);
          assert(g.bpmTextRight <= g.tap.x + 1, where);
          assert.equal(g.master, 1, where);
          assert.equal(g.volume.w, 0, where);
          assert(g.bpm.font >= g.bank.font * 2, where);
          assert.deepEqual(
            g.signature.map((b) => b.text),
            ['20', '32'],
            where,
          );
          assert(
            g.signature.every((b) => b.scroll <= b.client + 1 && b.font > g.bank.font),
            where,
          );
          if (portrait) {
            assert(g.tempo.w > g.metric.w * 1.25, where);
            assert(g.tap.w <= g.tempo.w * 0.34 && g.tap.h >= 30, where);
            assert(g.bank.h === g.signature[0].h && g.bank.font < g.signature[0].font, where);
            assert(Math.abs(g.bank.y - g.signature[0].y) <= 1, where);
            assert(g.bank.bottom <= g.tempo.y + 1 && g.metric.bottom <= g.tempo.y + 1, where);
            assert(
              g.signature.every((b) => b.x >= g.metric.x - 1 && b.right <= g.metric.right + 1),
              where,
            );
            assert(g.stage.h > g.deck.h, where);
            assert(g.fader.w >= 150 && g.range.x >= g.fader.right, where);
          }
          results.push({ width, height, theme, tempo });
        }
      }
      assert.deepEqual(errors, []);
      await p.close();
    }
    save('studio-priority-results.json', { results });
    console.log('PASS musical priority, readable extended values, no overlap:', results.length);
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
