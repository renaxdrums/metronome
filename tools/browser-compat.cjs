/* Explicit compatibility probe; browser engines must be installed with Playwright. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const engines = require('playwright');
const { start } = require('../tests/audio-harness.cjs');

(async () => {
  const h = await start();
  await h.browser.close();
  const results = [];
  const firstGestures = [];
  try {
    for (const name of (process.env.COMPAT_ENGINES || 'chromium,firefox,webkit').split(',')) {
      const browser = await engines[name].launch({
        headless: true,
        // The CI browser explicitly grants autoplay; physical-device permission
        // handling remains a separate check, including bounded activation failure.
        ...(name === 'firefox'
          ? {
              firefoxUserPrefs: {
                'media.autoplay.default': 0,
                'media.autoplay.block-webaudio': false,
              },
            }
          : {}),
        ...(name === 'chromium'
          ? process.env.CHROME_PATH
            ? { executablePath: process.env.CHROME_PATH }
            : { channel: 'chrome' }
          : {}),
      });
      try {
        // Exercise the real first-gesture fullscreen path separately. Firefox
        // fullscreen changes the actual headless screen size, beyond its viewport.
        const native = await browser.newPage({
          viewport: { width: 390, height: 900 },
          serviceWorkers: 'block',
        });
        await native.addInitScript(() => {
          localStorage.setItem('renax.arrival.enabled.v1', 'false');
          const original = Element.prototype.requestFullscreen;
          if (original)
            Element.prototype.requestFullscreen = function (...args) {
              const attempt = Reflect.apply(original, this, args);
              window.__qaFullscreenAttempt = attempt;
              return attempt;
            };
        });
        await native.goto(h.url + '/?tool=metronome');
        await native.waitForFunction(() => window.RENAX_SONGS && window.RENAX_I18N);
        await native.locator('#index2SettingsBtn').click();
        await native.evaluate(async () => {
          try {
            await window.__qaFullscreenAttempt;
          } catch {}
        });
        await native.locator('[data-appearance=dark]').waitFor({ state: 'visible' });
        firstGestures.push(
          await native.evaluate(() => ({
            width: innerWidth,
            entered: !!document.fullscreenElement,
            preferencesVisible: true,
          })),
        );
        firstGestures[firstGestures.length - 1].browser = name;
        await native.close();
        const nativeTuner = await browser.newPage({
          viewport: { width: 390, height: 900 },
          serviceWorkers: 'block',
        });
        await nativeTuner.addInitScript(() => {
          localStorage.setItem('renax.arrival.enabled.v1', 'false');
          const original = Element.prototype.requestFullscreen;
          if (original)
            Element.prototype.requestFullscreen = function (...args) {
              const attempt = Reflect.apply(original, this, args);
              window.__qaFullscreenAttempt = attempt;
              return attempt;
            };
        });
        await nativeTuner.goto(h.url + '/?tool=tuner');
        await nativeTuner.waitForFunction(() => window.RENAX_TOOLS?.current === 'tuner');
        await nativeTuner.locator('#tunerSettingsOpen').click();
        await nativeTuner.evaluate(async () => {
          try {
            await window.__qaFullscreenAttempt;
          } catch {}
        });
        await nativeTuner.locator('#tunerTemperamentSettings > summary').click();
        await nativeTuner.locator('#tunerSettingsClose').click();
        assert.equal(
          await nativeTuner.locator('#tunerSettingsDialog').evaluate((node) => node.open),
          false,
        );
        firstGestures[firstGestures.length - 1].tunerSettingsUsable = true;
        await nativeTuner.close();
        console.log('PASS tuner first-gesture fullscreen/settings ' + name);
        for (const width of [1440, 390]) {
          const p = await browser.newPage({
            viewport: { width, height: 900 },
            serviceWorkers: 'block',
          });
          const errors = [];
          p.on('pageerror', (error) => errors.push(error.message));
          await p.addInitScript(() => {
            localStorage.setItem('renax.arrival.enabled.v1', 'false');
            // A denied permission keeps the intended viewport. The native
            // fullscreen path above remains unmodified and independently tested.
            if (Element.prototype.requestFullscreen)
              Element.prototype.requestFullscreen = () =>
                Promise.reject(
                  new DOMException(
                    'Fixed viewport test: fullscreen permission denied',
                    'NotAllowedError',
                  ),
                );
          });
          await p.goto(h.url + '/?tool=metronome');
          await p.waitForFunction(() => window.RENAX_SONGS && window.RENAX_I18N);
          assert.equal(await p.evaluate(() => innerWidth), width);
          for (const theme of ['dark', 'light', 'ivory']) {
            await p.locator('#index2SettingsBtn').click();
            try {
              await p.locator('[data-appearance=' + theme + ']').click();
            } catch (error) {
              const state = await p.evaluate(() => {
                const panel = document.getElementById('index2SettingsPanel');
                return {
                  ready: document.readyState,
                  width: innerWidth,
                  mobilePane: document.body.dataset.mobilePane,
                  panelClass: panel.className,
                  panelDisplay: getComputedStyle(panel).display,
                  panelVisibility: getComputedStyle(panel).visibility,
                  panelHidden: panel.hidden,
                  workspace: document.body.dataset.workspace,
                };
              });
              console.error(
                JSON.stringify({ browser: name, width, theme, failed: 'settings', state, errors }),
              );
              const out = process.env.TEST_OUTPUT_DIR || path.join(__dirname, '../tests/results');
              fs.mkdirSync(out, { recursive: true });
              await p.screenshot({
                path: path.join(out, name + '-' + width + '-settings-failure.png'),
              });
              throw error;
            }
            await p.locator('#index2SettingsClose').click();
            assert.equal(await p.evaluate(() => innerWidth), width);
            for (const tab of [
              'Métronome',
              'Polyrythmie',
              'Entraînement',
              'Séquenceur',
              'Multipiste',
              'Track',
            ]) {
              await p.getByRole('tab', { name: tab, exact: true }).click();
              assert(
                await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
                name + '/' + width + '/' + theme + '/' + tab,
              );
            }
          }
          await p.getByRole('tab', { name: 'Métronome', exact: true }).click();
          if (!(await p.evaluate(() => !!(window.AudioContext || window.webkitAudioContext)))) {
            await p.locator('#playBtn').click();
            await p.waitForFunction(() =>
              RENAX_FEEDBACK.diagnostics.some((entry) => entry.detail.includes('Web Audio')),
            );
            assert.equal(await p.evaluate(() => playbackStarting), false);
            assert.deepEqual(errors, []);
            results.push({
              browser: name,
              version: browser.version(),
              width,
              themes: 3,
              modules: 6,
              audioUnavailable: true,
              gracefulFailure: true,
              errors,
            });
            await p.close();
            console.log(
              'PASS layout/degraded mode ' +
                name +
                ' ' +
                width +
                '; audio unavailable in this engine',
            );
            continue;
          }
          await p.locator('#playBtn').click();
          try {
            await p.waitForFunction(() => isPlaying && audioCtx.state === 'running');
          } catch (error) {
            const diagnostic = await p.evaluate(() => ({
              playing: isPlaying,
              audioState: audioCtx?.state,
              errors: window.RENAX_FEEDBACK?.diagnostics,
              contextAvailable: !!(window.AudioContext || window.webkitAudioContext),
            }));
            results.push({ browser: name, width, failed: 'playback', diagnostic, errors });
            console.error(JSON.stringify(diagnostic));
            throw error;
          }
          await p.locator('#playBtn').click();
          await p.waitForFunction(() => !isPlaying);
          const exported = await p.evaluate(async () => {
            const song = {
              id: 'compat',
              name: 'Compatibility',
              sections: [
                {
                  id: 's',
                  label: 'Part',
                  count: 1,
                  measure: {
                    numerator: 4,
                    denominator: 4,
                    tempo: 120,
                    beatSubdivisions: [1, 1, 1, 1],
                    beatStates: [[1], [1], [1], [1]],
                  },
                },
              ],
            };
            const before = JSON.stringify(song);
            const audio = await RENAX_MP3_EXPORT.isolatedRender(song, 'claves', 0.8);
            const midi = RENAX_MIDI_EXPORT.exportSong(song);
            return {
              duration: audio.score.duration,
              ticks: midi.report.ticks,
              unchanged: JSON.stringify(song) === before,
            };
          });
          assert.equal(exported.duration, 2);
          assert.equal(exported.ticks, 26880); // Four quarter notes at 6720 PPQ.
          assert(exported.unchanged);
          assert.deepEqual(errors, []);
          results.push({
            browser: name,
            version: browser.version(),
            width,
            themes: 3,
            modules: 6,
            playback: true,
            exported,
            errors,
          });
          await p.close();
          console.log('PASS compatibility ' + name + ' ' + width);
        }
        const tunerPage = await browser.newPage({
          viewport: { width: 390, height: 900 },
          serviceWorkers: 'block',
        });
        const tunerErrors = [];
        tunerPage.on('pageerror', (error) => tunerErrors.push(error.message));
        await tunerPage.addInitScript(() => {
          localStorage.setItem('renax.arrival.enabled.v1', 'false');
          // As in the metronome layout checks, keep a fixed viewport. The real
          // first-gesture fullscreen path is exercised independently above.
          if (Element.prototype.requestFullscreen)
            Element.prototype.requestFullscreen = () =>
              Promise.reject(new DOMException('Fixed viewport test', 'NotAllowedError'));
        });
        await tunerPage.goto(h.url + '/?tool=tuner');
        await tunerPage.waitForFunction(() => window.RENAX_TOOLS?.current === 'tuner');
        await tunerPage.locator('#tunerSettingsOpen').click();
        assert.equal(
          await tunerPage.locator('#tunerSettingsDialog').evaluate((node) => node.open),
          true,
        );
        assert.equal(await tunerPage.evaluate(() => innerWidth), 390);
        await tunerPage.locator('#tunerA4').fill('442.5');
        await tunerPage.locator('#tunerA4').press('Tab');
        assert.equal(await tunerPage.locator('#tunerA4Slider').inputValue(), '442.5');
        await tunerPage.locator('#tunerTemperamentSettings > summary').click();
        const temperamentControl = tunerPage.locator('.numbox-custom').filter({
          has: tunerPage.locator('#tunerTemperament'),
        });
        // Use the visible control: a hidden native select is not the keyboard
        // target musicians interact with, particularly in Firefox.
        await temperamentControl.locator('.numbox-button').click();
        await tunerPage.keyboard.press('Escape');
        assert.equal(
          await tunerPage.locator('#tunerSettingsDialog').evaluate((node) => node.open),
          true,
          'Escape closes the open menu before its containing dialog',
        );
        await temperamentControl.locator('.numbox-button').click();
        await temperamentControl.locator('[data-value=pythagorean]').click();
        assert.equal(await tunerPage.locator('#tunerTemperament').inputValue(), 'pythagorean');
        await tunerPage.keyboard.press('Escape');
        await tunerPage
          .waitForFunction(() => document.activeElement.id === 'tunerSettingsOpen', null, {
            timeout: 5000,
          })
          .catch(async (error) => {
            console.error(
              'Tuner dialog focus diagnostic',
              await tunerPage.evaluate(() => ({
                open: document.getElementById('tunerSettingsDialog').open,
                activeTag: document.activeElement?.tagName,
                activeId: document.activeElement?.id,
                activeClass: document.activeElement?.className,
                activeText: document.activeElement?.textContent?.slice(0, 100),
                expanded: [
                  ...document.querySelectorAll('.numbox-button[aria-expanded="true"]'),
                ].map((node) => node.id),
              })),
            );
            throw error;
          });
        assert.equal(
          await tunerPage.evaluate(() => document.activeElement.id),
          'tunerSettingsOpen',
        );
        await tunerPage.locator('#toolSwitchLink').click();
        await tunerPage.waitForFunction(() => window.RENAX_TOOLS.current === 'metronome');
        assert.equal(await tunerPage.locator('#workspaceNav [role=tab]').count(), 6);
        assert.deepEqual(tunerErrors, []);
        await tunerPage.close();
        console.log('PASS tuner navigation/settings ' + name);
      } finally {
        await browser.close();
      }
    }
  } finally {
    const out = process.env.TEST_OUTPUT_DIR || path.join(__dirname, '../tests/results');
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(
      path.join(out, 'browser-first-gesture.json'),
      JSON.stringify(firstGestures, null, 2) + '\n',
    );
    fs.writeFileSync(
      path.join(out, 'browser-compat.json'),
      JSON.stringify(results, null, 2) + '\n',
    );
    h.server?.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
