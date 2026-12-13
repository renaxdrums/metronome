const assert = require('node:assert/strict');
const { start } = require('./audio-harness.cjs');

(async () => {
  const harness = await start();
  try {
    const page = await harness.browser.newPage();
    await page.goto(harness.url);
    await page.getByRole('tab', { name: 'Entraînement', exact: true }).click();
    const toggle = page.locator('#trainingCountIn');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await page.evaluate(() => {
      window.countInTimes = [];
      const original = playCountIn;
      playCountIn = (time, accent) => {
        window.countInTimes.push({ time, accent });
        original(time, accent);
      };
    });
    for (const mode of ['Progressif', 'Par paliers']) {
      await page.getByRole('tab', { name: mode, exact: true }).click();
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
      await page.locator('#trainStart').fill('120');
      if (mode === 'Progressif') await page.locator('#trainEnd').fill('140');
      await page.locator('#trainBtn').click();
      await page.waitForFunction(() => isPlaying && window.countInTimes.length === 4);
      const observed = await page.evaluate(() => ({
        notes: window.countInTimes.slice(),
        clock: training.audioStartTime,
        first: nextNoteTime,
        duration: training.duration,
        timer: document.getElementById('trainTimer').textContent,
      }));
      assert.equal(observed.notes[0].accent, true);
      assert(observed.notes.slice(1).every((note) => !note.accent));
      for (let i = 1; i < 4; i++)
        assert(Math.abs(observed.notes[i].time - observed.notes[i - 1].time - 0.5) < 1e-6);
      assert(Math.abs(observed.clock - observed.notes[0].time - 2) < 1e-6);
      assert(observed.first >= observed.clock);
      assert(['4', '3'].includes(observed.timer), observed.timer);
      assert.equal(await toggle.isDisabled(), true);
      await page.locator('#trainBtn').click();
      await page.waitForFunction(() => !training.engaged);
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      await page.evaluate(() => {
        window.countInTimes = [];
      });
      await page.locator('#trainBtn').click();
      await page.waitForFunction(() => isPlaying);
      assert.equal(await page.evaluate(() => window.countInTimes.length), 0);
      await page.locator('#trainBtn').click();
      await page.waitForFunction(() => !training.engaged);
    }
    await page.close();
    console.log('PASS four-beat count-in is optional in both training modes');
  } finally {
    await harness.browser.close();
    harness.server?.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
