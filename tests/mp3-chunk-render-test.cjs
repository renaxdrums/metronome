const fs = require('fs');
const { start } = require('./audio-harness.cjs');
(async () => {
  const h = await start();
  try {
    const p = await h.browser.newPage();
    let reference = false;
    await p.route('**/song-export.js*', (r) => {
      let source = fs.readFileSync(require('path').join(__dirname, '..', 'song-export.js'), 'utf8');
      source = source.replace('duration>=120', reference ? 'duration>=Infinity' : 'duration>=1');
      return r.fulfill({ contentType: 'text/javascript', body: source });
    });
    await p.exposeFunction('referenceMode', (v) => (reference = v));
    await p.goto(h.url);
    const results = await p.evaluate(async () => {
      const rows = [];
      const a = { id: 'a', label: 'Long', count: 8, measure: createMeasure(4, 4, 120) },
        b = {
          id: 'b',
          label: 'Curve',
          count: 3,
          measure: createMeasure(3, 8, 90),
          tempoRamp: { enabled: true, endTempo: 180, curve: 'linear-up' },
        };
      a.measure.beatSubdivisions = [1, 3, 5, 7];
      a.measure.beatStates = [[1], [2, 1, 3], [1, 0, 3, 1, 2], [1, 2, 3, 0, 1, 2, 3]];
      const song = { id: 's', name: 'Boundary', sections: [a, b] };
      for (const bank of ['clic', 'cloche', 'proDigital']) {
        await window.referenceMode(false);
        const chunk = await RENAX_MP3_EXPORT.isolatedRender(song, bank, 1);
        await window.referenceMode(true);
        const full = await RENAX_MP3_EXPORT.isolatedRender(song, bank, 1);
        let max = 0,
          energy = 0;
        for (let i = 0; i < chunk.pcm.length; i++) {
          max = Math.max(max, Math.abs(chunk.pcm[i] - full.pcm[i]));
          energy += (chunk.pcm[i] - full.pcm[i]) ** 2;
        }
        rows.push({
          bank,
          frames: chunk.pcm.length,
          max,
          rms: Math.sqrt(energy / chunk.pcm.length),
          scoreEqual: JSON.stringify(chunk.score) === JSON.stringify(full.score),
        });
      }
      return rows;
    });
    console.log(results);
    if (results.some((r) => r.max > 1e-5 || !r.scoreEqual)) throw Error('Chunk boundary mismatch');
    await p.close();
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
