const { start, save } = require('./audio-harness.cjs');
(async () => {
  const h = await start();
  try {
    const p = await h.browser.newPage();
    await p.goto(h.url);
    const rows = await p.evaluate(async () => {
      await initAudio();
      await prepareAllVoiceAudio();
      for (const b of Object.keys(SOUND_BANKS)) await ensureInstrumentBankReady(b);
      getAudioMixDestination = (c) => c.destination;
      const rows = [];
      for (const bank of Object.keys(SOUND_BANKS)) {
        let worst = { peak: 0 };
        for (const d of [2, 4, 8, 16, 32])
          for (const n of allowedSubdivisions(d))
            for (const state of [1, 2, 3]) {
              const dt = ((60 / 999) * 4) / d;
              audioCtx = new OfflineAudioContext(1, Math.ceil(0.4 + 20 * dt + 2) * 48000, 48000);
              currentBank = bank;
              masterVolume = 1;
              const group = SOUND_BANKS[bank].isVoice && d >= 16 ? d / 4 : 1;
              for (let b = 0; b < 20; b++)
                for (let sub = 0; sub < n; sub++)
                  playClick(state, 0.4 + (b + sub / n) * dt, sub === 0, {
                    mode: 'metronome',
                    isMainBeat: sub === 0,
                    beatNumber: b % group === 0 ? Math.floor(b / group) + 1 : 0,
                    subIndex: sub,
                    beatDurationSec: dt * group,
                  });
              const pcm = (await audioCtx.startRendering()).getChannelData(0);
              let peak = 0;
              for (const x of pcm) peak = Math.max(peak, Math.abs(x));
              if (peak > worst.peak) worst = { peak, d, n, state };
            }
        rows.push({ bank, ...worst, peakDb: 20 * Math.log10(worst.peak) });
      }
      return rows;
    });
    save('audio-dense999-results.json', rows);
    console.log(rows);
    if (rows.some((r) => r.peak > Math.pow(10, -0.5 / 20)))
      throw Error('Dense 999 BPM input exceeds headroom');
    await p.close();
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
