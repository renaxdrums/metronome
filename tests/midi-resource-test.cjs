// Encoder characterization: validation/navigation are covered by browser boundary tests.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { save } = require('./audio-harness.cjs');
const root = path.resolve(__dirname, '..');
function encoder(source) {
  const context = vm.createContext({ Blob, TextEncoder });
  context.window = context;
  context.RENAX_SONGS = { validateLibrary() {}, playbackSections: (song) => song.sections };
  vm.runInContext(fs.readFileSync(path.join(root, 'song-tempo-ramp.js'), 'utf8'), context);
  vm.runInContext(source, context);
  return context;
}
function song(count, silent = false, ramp = false) {
  return {
    id: 's',
    name: 'Été 🎵',
    sections: [
      {
        id: 'a',
        label: 'Intro',
        count,
        measure: {
          numerator: 3,
          denominator: 8,
          tempo: 120,
          beatSubdivisions: [2, 3, 1],
          beatStates: silent ? [[0, 0], [0, 0, 0], [0]] : [[3, 1], [1, 2, 1], [1]],
        },
        ...(ramp ? { tempoRamp: { enabled: true, endTempo: 180 } } : {}),
      },
    ],
  };
}
(async () => {
  const context = encoder(fs.readFileSync(path.join(root, 'midi-export.js'), 'utf8'));
  const fixture = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'fixtures/midi-5291936.json'), 'utf8'),
  );
  for (const [name, value] of Object.entries({
    normal: song(4),
    silent: song(4, true),
    ramp: song(4, false, true),
    silentRamp: song(4, true, true),
  })) {
    const data = Buffer.from(await context.RENAX_MIDI_EXPORT.exportSong(value).blob.arrayBuffer());
    assert.equal(crypto.createHash('sha256').update(data).digest('hex'), fixture[name], name);
  }
  function noteTicks(data) {
    const ppq = data.readUInt16BE(12),
      notes = [];
    let offset = 22,
      tick = 0;
    const variable = () => {
      let value = 0,
        byte;
      do {
        byte = data[offset++];
        value = value * 128 + (byte & 127);
      } while (byte & 128);
      return value;
    };
    while (offset < data.length) {
      tick += variable();
      const status = data[offset++];
      if (status === 255) {
        offset++;
        const length = variable();
        offset += length;
      } else if (status === 0x99 || status === 0x89) {
        offset++;
        const velocity = data[offset++];
        if (status === 0x99 && velocity) notes.push(tick);
      } else throw Error('Unexpected MIDI event ' + status + ' at byte ' + (offset - 1));
    }
    return { ppq, notes };
  }
  for (const subdivisions of [3, 5, 7]) {
    const value = song(1000);
    value.sections[0].measure.beatSubdivisions = [subdivisions, subdivisions, subdivisions];
    value.sections[0].measure.beatStates = Array.from({ length: 3 }, () =>
      Array(subdivisions).fill(1),
    );
    const data = Buffer.from(await context.RENAX_MIDI_EXPORT.exportSong(value).blob.arrayBuffer());
    const actual = noteTicks(data),
      beatTicks = actual.ppq / 2;
    assert.equal(actual.ppq, 6720);
    assert.equal(actual.notes.length, 1000 * 3 * subdivisions);
    for (let i = 0; i < actual.notes.length; i++) {
      const bar = Math.floor(i / (3 * subdivisions)),
        beat = Math.floor(i / subdivisions) % 3,
        sub = i % subdivisions;
      assert.equal(
        actual.notes[i],
        (bar * 3 + beat) * beatTicks + (sub * beatTicks) / subdivisions,
      );
    }
  }
  const timings = [];
  for (const value of [song(1000000000), song(1000000000, true), song(1000000000, true, true)]) {
    context.input = value;
    const before = JSON.stringify(value),
      begin = performance.now();
    assert.throws(
      () => vm.runInContext('RENAX_MIDI_EXPORT.exportSong(input)', context, { timeout: 1500 }),
      /trop long/,
    );
    timings.push(performance.now() - begin);
    assert.equal(JSON.stringify(value), before);
  }
  save('midi-resource-results.json', {
    baseline: fixture.baseline,
    identicalFiles: 4,
    rejectedOversizedFiles: 3,
    rejectionMs: timings,
  });
  console.log(
    'PASS four MIDI files identical to baseline; huge audible/silent/ramped inputs rejected without mutation',
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
