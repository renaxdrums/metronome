const assert = require('node:assert/strict');
const { start, openTracks } = require('./audio-harness.cjs');

// Focused regression for multi-block selection: preserve collapsed editors.
(async () => {
  const h = await start();
  const page = await h.browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(h.url);
    await page.waitForFunction(() => window.RENAX_SONGS && window.RENAX_WORKSPACE);
    const measure = tempo => ({
      numerator: 4, denominator: 4, tempo,
      beatSubdivisions: [1, 1, 1, 1],
      beatStates: [[3], [1], [1], [1]],
    });
    const sections = [120, 135, 148].map((bpm, index) => ({
      id: 'b' + index, label: 'Bloc ' + (index + 1), count: 4, measure: measure(bpm),
    }));
    await page.evaluate(sections => {
      RENAX_SONGS.replaceLibrary({
        version: 1, activeProfile: 'p', profiles: [{
          id: 'p', name: 'Tests', songs: [{ id: 's', name: 'Track test', sections }],
        }],
      });
    }, sections);
    await openTracks(page);
    await page.evaluate(() => RENAX_SONGS.restoreNavigation({
      pane: 'songs', view: 'detail', profile: 'p', song: 's', section: null,
    }));
    const cards = page.locator('#songPane .song-section[data-section-id]');
    assert.equal(await cards.count(), 3);
    assert.equal(await page.locator('#songPane .song-section.collapsed').count(), 3);

    // Ctrl+A works without a prior click/anchor and leaves editors collapsed.
    await cards.first().focus();
    await page.keyboard.press('Control+a');
    assert.equal(await page.locator('#songPane .song-multi-selected').count(), 3);
    assert.equal(await page.locator('#songPane .song-section.collapsed').count(), 3);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#songPane .song-multi-selected').count(), 0);

    // Mouse drag builds an inclusive range without opening any editor.
    const first = await cards.nth(0).boundingBox();
    const last = await cards.nth(2).boundingBox();
    assert(first && last, 'Track blocks must be visible');
    await page.mouse.move(first.x + 28, first.y + 18);
    await page.mouse.down();
    await page.mouse.move(last.x + 28, last.y + 18, { steps: 8 });
    await page.mouse.up();
    assert.equal(await page.locator('#songPane .song-multi-selected').count(), 3);
    assert.equal(await page.locator('#songPane .song-section.collapsed').count(), 3);
    assert.equal(await page.evaluate(() => RENAX_SONGS.library.profiles[0].songs[0].sections.length), 3);
    assert.deepEqual(errors, []);
    console.log('PASS Track Ctrl+A, Escape, drag range and collapsed-state preservation');
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
