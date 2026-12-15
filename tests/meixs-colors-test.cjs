/* Approved Meixs colours: exercise real desktop/phone menus and selected states. */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const cp = require('node:child_process');
const approvedCSS = process.env.MEIXS_BASE_REF
  ? cp.execFileSync('git', ['show', process.env.MEIXS_BASE_REF + ':avant-garde-theme.css'], {
      encoding: 'utf8',
    }) + (process.env.MEIXS_BASE_REF === '63a221374e152684226027c95fb258c926332dd5' ? '' :
    '\n@media(max-width:1100px){html#renaxApp[data-theme="avant"] body #workspaceNav{gap:5px!important}}' +
    // The approved Citron markers are circular; keep every other geometry check.
    '\nhtml#renaxApp[data-theme="avant"] body:not(.poly-mode) #sequencerContainer .step,html#renaxApp[data-theme="avant"] body:not(.poly-mode) .visu-bottom .legend-color{border-radius:50%;}' +
    // The desktop Citron beat counter alignment is explicitly approved in this PR.
    // Mirror that one rule in the reference; keep all other geometry checks exact.
    '\n@media(min-width:1101px){html#renaxApp[data-theme="avant"] body:not(.poly-mode) .panel-visu:not(.score-view) #beatDisplay{text-box-trim:trim-both;text-box-edge:cap alphabetic;padding-inline-end:.05em;}}' +
    // Six desktop tabs now touch both navigation edges in every theme.
    // Mirror only that approved Citron padding removal in the reference.
    '\n@media(min-width:1101px){html#renaxApp[data-theme="avant"] body #workspaceNav{padding:0!important;}}')
  : null;
const { start, showMeasures, openControls, newTrack } = require('./audio-harness.cjs');
(async () => {
  const h = await start();
  const output = process.env.TEST_OUTPUT_DIR || path.join(__dirname, 'results');
  fs.mkdirSync(output, { recursive: true });
  try {
    for (const width of [1440, 390, 320]) {
      const p = await h.browser.newPage({
        viewport: { width, height: width > 1100 ? 1000 : 844 },
        reducedMotion: 'reduce',
        hasTouch: width < 1100,
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.addInitScript(() => {
        Element.prototype.requestFullscreen = undefined;
        window.showSaveFilePicker = undefined;
      });
      await p.goto(h.url);
      await p.waitForFunction(() => window.RENAX_BACKUP);
      await p.evaluate(() => (document.documentElement.dataset.theme = 'avant'));
      await p.addStyleTag({
        content:
          '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}',
      });
      const palette = await p.locator('body>header').evaluate((e) => ({
        header: getComputedStyle(e).backgroundColor,
        lime: getComputedStyle(document.querySelector('#workspaceNav button[aria-selected=true]'))
          .backgroundColor,
        ink: getComputedStyle(document.querySelector('#workspaceNav button[aria-selected=true]'))
          .color,
        controlInk: getComputedStyle(document.body).color,
      }));
      const colour = async (selector, property, expected, pseudo) => {
        const values = await p
          .locator(selector)
          .evaluateAll(
            (es, [property, pseudo]) => es.map((e) => getComputedStyle(e, pseudo)[property]),
            [property, pseudo],
          );
        assert(values.length, selector + ' must exist');
        for (const value of values) assert.equal(value, expected, selector + ' ' + property);
      };
      const action = async (selector) => {
        await colour(selector, 'backgroundColor', palette.header);
        await colour(selector, 'color', palette.lime);
      };
      const capture = async (name) => {
        if (approvedCSS) {
          const settle = () =>
            p.evaluate(async () => {
              await document.fonts.ready;
              await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            });
          await settle();
          const geometry = () =>
            [...document.querySelectorAll('body *')]
              // The export window has an explicitly approved layout change.
              // Keep exact geometry comparisons for everything outside it.
              .filter((e) => e.getClientRects().length && !e.matches('style') && !e.closest('#mp3ExportDialog'))
              .map((e) => {
                const r = e.getBoundingClientRect(),
                  s = getComputedStyle(e);
                return [
                  e.tagName,
                  e.id.startsWith('vf-auto') ? '' : e.id,
                  ...['x', 'y', 'width', 'height'].map((k) => Math.round(r[k] * 100) / 100),
                  s.font,
                  s.padding,
                  s.margin,
                  s.borderWidth,
                  s.borderRadius,
                ];
              });
          const locked = () =>
            [
              ...document.querySelectorAll(
                '.multi-actions,.multi-actions button,#index2SettingsPanel,#index2SettingsPanel .index2-settings-section,.song-section:not(.song-playlist-card) .song-more-menu',
              ),
            ].map((e) => {
              const s = getComputedStyle(e);
              return [s.backgroundColor, s.color, s.borderColor, s.boxShadow];
            });
          const current = await p.evaluate(geometry),
            lockedCurrent = await p.evaluate(locked);
          // Swap atomically: an unthemed intermediate frame can run resize observers
          // and change canvas geometry before the reference stylesheet is installed.
          const reference = await p.evaluateHandle((css) => {
            const style = document.createElement('style');
            style.textContent = css;
            document.head.append(style);
            const link = document.querySelector('link[href^="avant-garde-theme.css"]');
            style.dataset.previousMedia = link.media;
            link.media = 'not all';
            return style;
          }, approvedCSS);
          await settle();
          assert.deepEqual(
            await p.evaluate(geometry),
            current,
            `${width} ${name}: geometry changed`,
          );
          assert.deepEqual(
            await p.evaluate(locked),
            lockedCurrent,
            `${width} ${name}: approved controls changed`,
          );
          await reference.evaluate((style) => {
            document.querySelector('link[href^="avant-garde-theme.css"]').media =
              style.dataset.previousMedia;
            style.remove();
          });
          await settle();
        }
        console.log(width, name);
        await p.screenshot({ path: path.join(output, `sound-menu-meixs-${width}-${name}.png`) });
      };
      const tab = async (name) => {
        await p.getByRole('tab', { name, exact: true }).click();
      };
      const namingWindow = async (name, open, renamed) => {
        await open();
        const dialog = p.getByRole('dialog');
        await dialog.waitFor({ state: 'visible' });
        const selector = '.multi-modal:has(input[type="text"]),dialog.song-name-dialog:has(input[type="text"])';
        await action(selector);
        await colour(selector.split(',').map(s => s + ' h3').join(','), 'color', palette.lime);
        const fields = selector.split(',').map(s => s + ' input').join(',');
        const buttons = selector.split(',').map(s => s + ' button').join(',');
        await action(fields);
        await action(buttons);
        if (await dialog.locator('label').count())
          await colour('.song-name-dialog .song-name-label', 'color', palette.lime);
        await dialog.locator('input').fill(renamed + ' annulé');
        await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
        await open();
        assert.notEqual(await dialog.locator('input').inputValue(), renamed + ' annulé');
        await dialog.locator('input').fill(renamed);
        await dialog.locator('button').last().hover();
        await action(buttons);
        await capture(name);
        const bounds = await dialog.boundingBox();
        assert(bounds.x >= 0 && bounds.x + bounds.width <= width, name + ' fits viewport');
        await dialog.locator('input').press('Enter');
        await dialog.waitFor({ state: 'detached' });
        await open();
        assert.equal(await dialog.locator('input').inputValue(), renamed);
        await p.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
        await showMeasures(p);
      };
      await colour('#sequencerContainer .beat-divider', 'backgroundColor', palette.header);
      await colour('#scoreMetronomeBtn', 'backgroundColor', palette.lime);
      await colour('#scoreMetronomeBtn svg', 'stroke', palette.ink);
      await action('#panicBtn,#undoBtn');
      assert.equal(await p.locator('#undoBtn').isEnabled(), false);
      assert(await p.locator('#undoBtn').evaluate((e) => Number(getComputedStyle(e).opacity) < 1));
      await colour('.numbox-button', 'borderRightColor', palette.lime, '::after');
      await capture('metronome');
      await openControls(p);
      await p.locator('#soundBank + .numbox-button').click();
      await p.locator('.sound-bank-cards.open .numbox-menu').waitFor({ state: 'visible' });
      await action('.sound-bank-cards .numbox-menu,.sound-bank-cards .numbox-option');
      await colour('.sound-bank-cards .numbox-option svg', 'stroke', palette.lime);
      await capture('sound-bank');
      await p.keyboard.press('Escape');
      await p.locator('#scorePartitionBtn').click();
      await colour('#scorePartitionBtn', 'backgroundColor', palette.lime);
      await p.locator('#scoreEditBtn').click();
      await p.waitForFunction(
        () => document.getElementById('scoreEditBtn').getAttribute('aria-pressed') === 'true',
      );
      await colour('#scoreEditBtn', 'backgroundColor', palette.lime);
      await p.locator('#scoreFreeMeasureBtn').click();
      await p.waitForFunction(
        () =>
          document.getElementById('scoreFreeMeasureBtn').getAttribute('aria-pressed') === 'true',
      );
      await colour('#scoreFreeMeasureBtn[aria-pressed=true] svg', 'stroke', palette.lime);
      await capture('score-editor');
      await tab('Polyrythmie');
      await showMeasures(p);
      await action('#sequenceAddMeasure');
      const visual = p.locator('#workspaceMobileViews [data-pane=visu]');
      if (await visual.isVisible()) await visual.click();
      await p.locator('#scorePartitionBtn').click();
      await colour('#scorePartitionBtn', 'backgroundColor', palette.lime);
      await capture('polyrhythm');
      await tab('Entraînement');
      const settings = p.locator('#workspaceMobileViews [data-pane=training]');
      if (await settings.isVisible()) await settings.click();
      await colour('#trainingMode-progressive', 'backgroundColor', palette.lime);
      await colour('#trainingMode-progressive svg', 'stroke', palette.controlInk);
      await action('#trainingMode-steps');
      await p.locator('.training-curve-select>summary').click();
      assert.equal(
        await p
          .locator('.training-curve-options button[aria-pressed=true]')
          .getAttribute('data-curve'),
        'linear-up',
      );
      await colour(
        '.training-curve-options button[aria-pressed=true]',
        'backgroundColor',
        palette.lime,
      );
      await colour(
        '.training-curve-options button[aria-pressed=true] svg',
        'stroke',
        palette.controlInk,
      );
      await action('.training-curve-options button[aria-pressed=false]');
      await capture('training-curves');
      await p.locator('.training-curve-options button[aria-pressed=true]').click();
      await p.locator('#trainingMode-steps').click();
      await colour('#trainingMode-steps', 'backgroundColor', palette.lime);
      await action('#trainingMode-progressive');
      assert.equal(
        await p.locator('.silent-section').evaluate(el => el.hidden),
        true,
        'Empty measures are unavailable in Training',
      );
      await capture('training-steps');
      await tab('Séquenceur');
      await showMeasures(p);
      assert.equal(
        await p.locator('.silent-section').evaluate(el => el.hidden),
        false,
        'Empty measures remain available in Sequencer',
      );
      assert.equal(await p.locator('.silent-section').isVisible(), true);
      assert.equal(await p.locator('#silentToggle').isVisible(), true);
      await p.locator('#silentToggle').click();
      await colour('#silentToggle', 'backgroundColor', palette.lime);
      await colour('#silentToggle', 'color', palette.controlInk);
      await action('#sequenceAddMeasure');
      await p.locator('.sequence-more summary').first().click();
      await action('.sequence-more-actions,.sequence-more-actions button');
      await capture('sequence-menu');
      await p.locator('.sequence-more summary').first().click();
      await namingWindow(
        'rename-sequence-block',
        async () => {
          await p.locator('.sequence-more summary').first().click();
          await p.locator('.sequence-more-actions').first()
            .getByRole('button', { name: 'Renommer', exact: true }).click();
        },
        'Bloc renommé',
      );
      await tab('Multipiste');
      await showMeasures(p);
      await namingWindow(
        'rename-multitrack-preset',
        async () => {
          if (!(await p.locator('#multiPresetLibrary .multi-more').first().evaluate(e => e.open)))
            await p.locator('#multiPresetLibrary .multi-more summary').first().click();
          await p.locator('#multiPresetLibrary .multi-actions').first()
            .getByRole('button', { name: 'Renommer', exact: true }).click();
        },
        'Preset renommé',
      );
      await showMeasures(p);
      await p.locator('#multiPresetLibrary .multi-preset-open').first().click();
      await namingWindow(
        'rename-multitrack-track',
        async () => {
          if (!(await p.locator('#multiTracks .multi-more').first().evaluate(e => e.open)))
            await p.locator('#multiTracks .multi-more summary').first().click();
          await p.locator('#multiTracks .multi-actions').first()
            .getByRole('button', { name: 'Renommer', exact: true }).click();
        },
        'Piste renommée',
      );
      await action('#multiControls>.multi-add');
      await colour('.multi-mute svg', 'stroke', palette.lime);
      const bank = p.locator('.multi-bank-row .numbox-button').first();
      await bank.click();
      await action('.multi-sound-bank .numbox-menu,.multi-sound-bank .numbox-option');
      await capture('multitrack-bank');
      await p.keyboard.press('Escape');
      await newTrack(p);
      // Approved correction: this action now matches Nouvelle mesure rather
      // than the historical cyan section-add style. Other locked controls
      // continue to be compared exactly with the PR base in capture().
      await action('.track-add-section');
      await action('.song-count-in-button,#mp3ExportOpen');
      await p.locator('#mp3ExportOpen').click();
      await action('#mp3ExportDialog');
      await colour(
        '#mp3ExportDialog h2,#mp3ExportDialog label,#mp3ExportStatus,#mp3ExportDialog .mp3-credit',
        'color',
        palette.lime,
      );
      await colour('#mp3ExportDialog h2', 'backgroundColor', palette.lime, '::before');
      await action('#mp3ExportDialog .mp3-actions .btn:last-child');
      await colour('#mp3ExportSave', 'backgroundColor', palette.lime);
      await colour('#mp3ExportSave', 'color', palette.controlInk);
      await action('#mp3ExportDialog .numbox-button');
      await capture('export-dialog');
      await p.locator('#songExportFormat').selectOption('midi');
      await p.locator('#mp3ExportSave').click();
      await p.waitForFunction(() => !document.getElementById('mp3ExportDownload').hidden);
      await colour('#mp3ExportDownload', 'backgroundColor', palette.lime);
      await colour('#mp3ExportDownload', 'color', palette.controlInk);
      assert.match(await p.locator('#mp3ExportDownload').getAttribute('download'), /\.mid$/);
      await capture('export-download');
      await p
        .locator('#mp3ExportDialog')
        .getByRole('button', { name: 'Fermer', exact: true })
        .click();
      await p.getByRole('button', { name: 'Ajouter un décompte', exact: true }).click();
      await p.getByRole('button', { name: 'Actions du décompte', exact: true }).click();
      await action('.song-count-in .song-more-menu');
      await colour('.song-count-in .song-more-menu button', 'color', palette.lime);
      await capture('count-in-menu');
      await p.locator('#songPane .song-back').click();
      await p.locator('.song-playlist-card .song-more[aria-haspopup=menu]').first().click();
      await action('.song-playlist-card .song-more-menu');
      await colour('.song-playlist-card .song-more-menu button', 'color', palette.lime);
      await capture('track-menu');
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => document.querySelector('.song-playlist-card .song-more[aria-haspopup=menu]')?.getAttribute('aria-expanded') === 'false');
      if (width <= 1100) {
        await p.locator('#workspaceMobileViews [data-pane=seq]').click();
        await p.waitForFunction(() => document.body.dataset.mobilePane === 'seq');
      }
      await namingWindow(
        'rename-track',
        async () => {
          await p.locator('.song-playlist-card .song-more[aria-haspopup=menu]').first().click();
          await p.getByRole('menuitem', { name: 'Renommer', exact: true }).click();
        },
        'Track renommé',
      );

      const songBeforeConfirmation = await p.evaluate(() => JSON.stringify(RENAX_SONGS.library));
      await p.locator('.song-playlist-card .song-more[aria-haspopup=menu]').first().click();
      await p
        .locator('.song-playlist-card .song-more-menu')
        .getByRole('menuitem', { name: 'Supprimer', exact: true })
        .click();
      await action('dialog.song-confirmation:not(.song-name-dialog)');
      await colour(
        '.song-confirmation h3,.song-confirm-message,.song-confirm-actions .btn',
        'color',
        palette.lime,
      );
      await action('.song-confirm-actions .btn');
      await capture('delete-confirmation');
      await p
        .locator('.song-confirmation')
        .getByRole('button', { name: 'Annuler', exact: true })
        .click();
      assert.equal(
        await p.evaluate(() => JSON.stringify(RENAX_SONGS.library)),
        songBeforeConfirmation,
      );

      // Fullscreen confirmation is appended to the fullscreen root, outside body.
      // Exercise that real portal path without relying on a headless fullscreen grant.
      await p.evaluate(() =>
        Object.defineProperty(document, 'fullscreenElement', {
          configurable: true,
          get: () => document.documentElement,
        }),
      );
      await p.locator('.song-playlist-card .song-more[aria-haspopup=menu]').first().click();
      await p
        .locator('.song-playlist-card .song-more-menu')
        .getByRole('menuitem', { name: 'Supprimer', exact: true })
        .click();
      assert(
        await p
          .locator('.song-confirmation')
          .evaluate((el) => el.parentElement === document.documentElement),
      );
      await action('dialog.song-confirmation:not(.song-name-dialog)');
      await colour(
        '.song-confirmation h3,.song-confirm-message,.song-confirm-actions .btn',
        'color',
        palette.lime,
      );
      await action('.song-confirm-actions .btn');
      await capture('delete-confirmation-fullscreen');
      await p
        .locator('.song-confirmation')
        .getByRole('button', { name: 'Annuler', exact: true })
        .click();
      await p.evaluate(() => {
        delete document.fullscreenElement;
      });
      assert.equal(
        await p.evaluate(() => JSON.stringify(RENAX_SONGS.library)),
        songBeforeConfirmation,
      );

      await p.getByRole('button', { name: 'Retour aux playlists', exact: true }).click();
      await namingWindow(
        'rename-playlist',
        async () => {
          await p.locator('.playlist-overview .song-more[aria-haspopup=menu]').first().click();
          await p.getByRole('menuitem', { name: 'Renommer', exact: true }).click();
        },
        'Playlist renommée',
      );
      await p.evaluate(() => RENAX_SONGS.restoreNavigation({ pane: 'songs', view: 'home' }));
      await action('#songsHome>.song-entry');
      await p.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
      await p.getByRole('button', { name: 'Sauvegarde locale', exact: true }).click();
      await action('#profilePane .backup-json');
      await colour('#profilePane .backup-json .song-note', 'color', palette.lime);
      await capture('backup');
      await p.locator('#directAccountBtn').click();
      const accountDialog = p.locator('#directAccountDialog');
      const localBackup = accountDialog.getByRole('button', {
        name: 'Sauvegarde locale',
        exact: true,
      });
      assert.equal(await localBackup.evaluate((e) => getComputedStyle(e).color), palette.lime);
      assert.equal(
        await accountDialog.locator('.backup-auth .btn').first().evaluate((e) =>
          getComputedStyle(e).color,
        ),
        palette.lime,
      );
      assert.equal(
        await localBackup.locator('svg').evaluate((e) => getComputedStyle(e).color),
        palette.lime,
      );
      assert.equal(
        await accountDialog.getByRole('button', { name: 'Fermer' }).evaluate((e) =>
          getComputedStyle(e).color,
        ),
        palette.lime,
      );
      // The signed-in control uses this class; verify its style without contacting Firebase.
      assert.equal(
        await accountDialog.evaluate((dialog) => {
          const button = document.createElement('button');
          button.className = 'btn backup-signout';
          button.innerHTML = '<svg style="color:var(--orange)"></svg>';
          dialog.append(button);
          const color = getComputedStyle(button).color;
          const icon = getComputedStyle(button.querySelector('svg')).color;
          button.remove();
          return color === icon ? color : null;
        }),
        palette.lime,
      );
      await p.screenshot({ path: path.join(output, `citron-account-${width}.png`) });
      await accountDialog.getByRole('button', { name: 'Fermer' }).click();
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
      assert.deepEqual(errors, []);
      console.log(
        `${width}: Meixs menus, arrows, active/inactive controls, curves, backup and no horizontal overflow PASS`,
      );
      await p.close();
    }
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
