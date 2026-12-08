const assert = require('node:assert/strict');
const { start } = require('./audio-harness.cjs');
(async () => {
  const h = await start();
  try {
    const p = await h.browser.newPage();
    await p.goto(h.url);
    const rows = await p.evaluate(async () => {
      RENAX_WORKSPACE.go('multi');
      document.querySelector('#multiPresetLibrary .multi-preset-open').click();
      const bank = SOUND_BANKS.userMetroclic,
        original = bank.play,
        rows = [];
      let captured = [];
      bank.play = (out, time, state, first, context) =>
        captured.push({ gain: out.gain.value, state, first, context });
      try {
        for (const count of [1, 2, 4, 16, 64]) {
          const add = document.querySelector('#multiControls .multi-add');
          while (measures.length < count) add.click();
          for (const t of measures) {
            t.bank = 'userMetroclic';
            t.volume = 1;
            t.mute = false;
            t.beatStates = t.beatStates.map((s) => s.map(() => 3));
          }
          masterVolume = 1;
          captured = [];
          await RENAX_MULTI.start();
          RENAX_MULTI.stop();
          if (captured.length < count) throw Error('Missing scheduled tracks');
          const first = captured.slice(0, count);
          audioCtx = new OfflineAudioContext(1, 48000, 48000);
          for (const hit of first) {
            const out = audioCtx.createGain();
            out.gain.value = hit.gain;
            out.connect(audioCtx.destination);
            original.call(bank, out, 0.1, hit.state, hit.first, hit.context);
          }
          const pcm = (await audioCtx.startRendering()).getChannelData(0);
          let peak = 0;
          for (const x of pcm) peak = Math.max(peak, Math.abs(x));
          rows.push({ count, peak, gain: first[0].gain });
          await audioCtx.close().catch(() => {});
          audioCtx = null;
        }
        return rows;
      } finally {
        bank.play = original;
      }
    });
    for (const row of rows) {
      assert(row.peak < 1, JSON.stringify(row));
      assert(Math.abs(row.peak - rows[0].peak) < 1e-5, JSON.stringify(rows));
    }
    assert.equal(rows.at(-1).count, 64);
    console.log(
      'PASS actual Multi scheduling gains: 1/2/4/16/64 coincident tracks stay below clipping and preserve solo amplitude',
      rows,
    );
    await p.close();
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
