const path = require('node:path'),
  cp = require('node:child_process'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { start, save } = require('./audio-harness.cjs');
const normalizeVisualReference = require('./visual-reference-normalizations.cjs');
const baseline = process.env.INVARIANCE_REF || '396287e3a921891b27e608f2e5f363091b5fe1c7',
  root = path.resolve(__dirname, '..'),
  cache = new Map();
const referenceAgainstItself = process.env.INVARIANCE_SELF === '1';
// Compare the accepted Zone Proto layout against its exact source commit.
// Keep the historical PCM checks independent of the visual reference.
const visualBaseline = '63a221374e152684226027c95fb258c926332dd5';
const referenceAgainstNew = visualBaseline !== baseline;
// Detaching Audio Lab must not alter the legacy particle overlay CSS.
// The browser can report fractional used sizes for an unchanged 100% rule.
const particleRule = (ref) =>
  cp
    .execFileSync('git', ['show', ref + ':app-base.css'], { cwd: root, encoding: 'utf8' })
    .match(/#particleCanvas\s*\{[^}]*\}/)?.[0];
assert.equal(
  particleRule('HEAD'),
  particleRule(baseline),
  'Particle overlay CSS must match the historical reference',
);
const pixelThreshold = 0; // Maximum over every pixel and RGBA channel; no pixel-count allowance.
// Approved bug fix: historical references have a dark training disclosure in ivory.
// Correct only its parent selector in the reference; never mask pixels, raise the
// threshold, or copy a modified stylesheet wholesale. The phone-rotation test
// independently checks the original ivory surface and fails on the old bug.
const ivoryControlsBefore =
  'html#renaxApp[data-theme=ivory] .panel-visu :is(.visu-toolbar,#workspaceControls){';
const ivoryControlsAfter =
  'html#renaxApp[data-theme=ivory] :is(.panel-visu,.panel-training) :is(.visu-toolbar,#workspaceControls){';
const correctedReferenceFiles = new Set();
// The approved desktop navigation now occupies one row. Apply only its exact
// layout declarations to the historical page, then keep the zero-pixel and
// computed-style comparisons for every legacy workspace.
const approvedDesktopNav = {
  'workspace-layout.css': [
    [
      [
        '#workspaceNav{display:flex;gap:6px;padding:10px 0 12px;flex-shrink:0;align-items:center}',
        '#workspaceNav{display:flex;gap:6px;padding:10px 0 12px;flex-shrink:0;align-items:center;justify-content:center}',
      ],
      '#workspaceNav{display:flex;gap:6px;padding:10px 0 12px;flex-shrink:0;align-items:center;justify-content:space-between;width:100%;min-width:0}',
    ],
  ],
  'console-theme.css': [
    [
      [
        'grid-template-columns:repeat(6,minmax(0,1fr));width:100%;gap:clamp(8px,.65vw,14px)',
        'grid-template-columns:repeat(7,minmax(0,1fr));width:100%;gap:clamp(4px,.6vw,10px)',
        'grid-template-columns:repeat(6,minmax(0,1fr));width:100%;gap:clamp(4px,.6vw,10px)',
      ],
      'grid-template-columns:repeat(auto-fit,minmax(120px,1fr));width:100%;gap:clamp(4px,.6vw,10px)',
    ],
  ],
  'ivory-theme.css': [
    [
      'display:grid!important;grid-template-columns:180px minmax(0,1fr);grid-template-rows:66px minmax(0,1fr) 20px;',
      'display:grid!important;grid-template-columns:minmax(0,1fr);grid-template-rows:66px auto minmax(0,1fr) 20px;',
    ],
    [
      'column-gap:26px;row-gap:22px;padding:22px 26px 12px!important',
      'column-gap:0;row-gap:10px;padding:22px 26px 12px!important',
    ],
    [
      [
        'grid-column:1;grid-row:2;display:flex!important;flex-direction:column;align-items:stretch;justify-content:flex-start;',
        'grid-column:1;grid-row:2;display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr));align-items:center;justify-content:stretch;',
        'grid-column:1;grid-row:2;display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr));align-items:center;justify-content:stretch;',
      ],
      'grid-column:1;grid-row:2;display:grid!important;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));align-items:center;justify-content:stretch;',
    ],
    [
      'gap:10px!important;padding:16px 0 0!important;min-width:0;',
      'gap:clamp(4px,.6vw,10px)!important;padding:0!important;min-width:0;',
    ],
    [
      '#workspaceNav button{justify-content:flex-start;min-height:48px;',
      '#workspaceNav button{justify-content:center;min-width:0;min-height:44px;',
    ],
    ['font-size:12px;gap:13px}', 'font-size:12px;gap:6px;white-space:nowrap}'],
    ['body>.main-grid{grid-column:2;grid-row:2;', 'body>.main-grid{grid-column:1;grid-row:3;'],
    ['body>footer{grid-column:1/-1;grid-row:3;', 'body>footer{grid-column:1;grid-row:4;'],
    [
      'grid-template-columns:166px minmax(0,1fr);column-gap:22px;',
      'grid-template-columns:minmax(0,1fr);column-gap:0;',
    ],
    [
      'body{grid-template-columns:180px minmax(0,1fr)!important}',
      'body{grid-template-columns:minmax(0,1fr)!important}',
    ],
  ],
  'renax-pulse-ivory.css': [
    [
      'grid-template-columns:186px minmax(0,1fr)!important;column-gap:24px!important',
      'grid-template-columns:minmax(0,1fr)!important;column-gap:0!important',
    ],
    [
      '#workspaceNav{gap:9px!important;padding-top:12px!important}',
      '#workspaceNav{gap:clamp(4px,.6vw,10px)!important;padding-top:0!important}',
    ],
    [
      '#workspaceNav button{min-height:51px!important;padding:11px 14px!important;gap:10px!important}',
      '#workspaceNav button{min-height:44px!important;padding:6px clamp(4px,.6vw,10px)!important;gap:6px!important}',
    ],
    [
      'body>#workspaceNav{min-height:520px!important}',
      'body>#workspaceNav{min-height:44px!important}',
    ],
  ],
};
// Approved mobile header and Ivory spacing changes. Normalize only these exact
// declarations/labels; keep the strict pixel and computed-style gates elsewhere.
const mobileBrandCSS = `
    .brand-mobile { display:none; }
    .brand-mobile .title-orange { color:var(--mobile-brand-accent,var(--orange)); }
    @media(max-width:1100px){
      html[data-theme=light],html[data-theme=ivory]{--mobile-brand-color:var(--text);}
      html[data-theme=avant]{--mobile-brand-accent:var(--ag-lime);}
      body>header .brand .brand-desktop{display:none;}
      body>header .brand .brand-mobile{display:inline;color:var(--mobile-brand-color,#fff);}
      body>header .header-center{display:none;}
    }
`;
const mobileBrandHTML =
  '<h1><span class="brand-desktop">RENAX DRUMS</span><span class="brand-mobile">Métro<span class="title-orange">nome</span></span></h1>';
// Approved tempo stability fix: reserve three digits so the native range never
// moves under the pointer at 99/100 BPM. Normalize only this exact reference
// declaration; tempo-fader-test independently exercises the original failure.
const tempoDisplayBefore =
  '.visu-toolbar .tempo-display{grid-row:2;grid-column:1;display:flex;align-items:baseline;';
const tempoDisplayAfter =
  '.visu-toolbar .tempo-display{grid-row:2;grid-column:1;display:grid;grid-template-columns:3ch auto;align-items:baseline;';
const cascadeProbe = process.env.CASCADE_PROBE || '';
assert(['', 'remove-important', 'layers-only', 'layers-without-important'].includes(cascadeProbe));
const probeLayers = {
  'app-base.css': 'base',
  'accessibility.css': 'components',
  'training-modes.css': 'components',
  'navigation-index.css': 'layout',
};
async function restoreProbe(page) {
  if (!cascadeProbe) return;
  await page.evaluate(() => {
    for (const { link, style } of window.__cascadeProbe || []) {
      style.remove();
      link.disabled = false;
    }
    window.__cascadeProbe = [];
  });
}
async function applyProbe(page) {
  if (!cascadeProbe) return;
  const sources = Object.fromEntries(
    Object.entries(probeLayers).map(([file, layer]) => {
      let body = cp.execFileSync('git', ['show', baseline + ':' + file], {
        cwd: root,
        encoding: 'utf8',
      });
      if (cascadeProbe !== 'layers-only') body = body.replace(/!\s*important\b/gi, '');
      if (cascadeProbe !== 'remove-important')
        body = '@layer base, components, layout, themes;\n@layer ' + layer + ' {\n' + body + '\n}';
      return [file, body];
    }),
  );
  await page.evaluate((sources) => {
    window.__cascadeProbe = [];
    for (const link of document.querySelectorAll('link[rel=stylesheet]')) {
      const body = sources[new URL(link.href).pathname.split('/').pop()];
      if (body === undefined) continue;
      const style = document.createElement('style');
      style.textContent = body;
      link.before(style);
      link.disabled = true;
      window.__cascadeProbe.push({ link, style });
    }
  }, sources);
}
async function baselineRoute(page, url, ref = baseline) {
  await page.route(url + '/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname,
      file = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
    const cacheKey = ref + ':' + file;
    if (!cache.has(cacheKey)) {
      try {
        cache.set(
          cacheKey,
          cp.execFileSync('git', ['show', ref + ':' + file], {
            cwd: root,
            maxBuffer: 16 * 1024 * 1024,
            stdio: ['ignore', 'pipe', 'ignore'],
          }),
        );
      } catch {
        cache.set(cacheKey, null);
      }
    }
    let body = cache.get(cacheKey);
    if (!body) return route.fulfill({ status: 404, body: 'Not found' });
    if (ref === visualBaseline || referenceAgainstNew) {
      const contentType = /\.html$/.test(file)
        ? 'text/html'
        : /\.(js|mjs)$/.test(file)
          ? 'text/javascript'
          : /\.css$/.test(file)
            ? 'text/css'
            : /\.json$/.test(file)
              ? 'application/json'
              : /\.wav$/.test(file)
                ? 'audio/wav'
                : /\.svg$/.test(file)
                  ? 'image/svg+xml'
                  : 'application/octet-stream';
      return route.fulfill({ body, contentType });
    }
    if (['avant-garde-theme.css', 'renax-pulse-ivory.css', 'backup-index2.css'].includes(file)) {
      const normalized = normalizeVisualReference(body.toString(), file);
      if (normalized !== body.toString()) {
        body = Buffer.from(normalized);
        correctedReferenceFiles.add(file);
      }
    }
    if (file === 'index.html') {
      const original = body.toString();
      // The main metronome now contains exactly six workspaces. Preserve the
      // historical six-tab reference rather than reintroducing Audio Lab.
      // The detached Audio Lab editor is covered separately by its UI tests.
      assert(original.includes('</nav>\n  <div class="main-grid"'));
      // PR base includes Audio Lab; the older PCM baseline predates it.
      // Preserve both references without loosening the visual comparison.
      let withoutAudioLab = original;
      if (original.includes('data-workspace="audio-lab"')) {
        assert(original.includes('<section id="audioLabRoot"'));
        withoutAudioLab = original
          .replace(/<button type="button" data-workspace="audio-lab"[^]*?<\/button>/, '')
          .replace(/^  <link rel="stylesheet" href="audio-lab\/ui\/audio-lab\.css[^\n]*\n/m, '')
          .replace(/^<script type="module" src="audio-lab\/ui\/audio-lab\.mjs[^\n]*\n/m, '')
          .replace(
            /\n\n  <!-- Audio Lab occupies the central editor, leaving the historical sequencer untouched\. -->\n  <section id="audioLabRoot"[^]*?\n  <\/section>\n/,
            '',
          );
      }
      assert(!withoutAudioLab.includes('data-workspace="audio-lab"'));
      assert(!withoutAudioLab.includes('id="audioLabRoot"'));
      const normalized = withoutAudioLab
        .replace('<h1>RENAX DRUMS</h1>', mobileBrandHTML)
        .replace('aria-pressed="false">Meixs</button>', 'aria-pressed="false">Citron</button>');
      body = Buffer.from(normalized);
      correctedReferenceFiles.add('index.html:six-workspaces-without-audio-lab');
    }
    if (file === 'workspace-layout.js') {
      const original = body.toString();
      const oldItems =
        "const items=['metronome','polyrhythm','training','sequence','multi','tracks','audio-lab'];";
      if (original.includes(oldItems)) {
        const newItems =
          "const items=[...nav.querySelectorAll('[data-workspace]')].map(button=>button.dataset.workspace);";
        const oldGo = 'function go(next){if(next===page';
        const newGo = 'function go(next){if(!buttons.has(next))return;if(next===page';
        assert.equal(original.split(oldItems).length, 2);
        assert.equal(original.split(oldGo).length, 2);
        body = Buffer.from(original.replace(oldItems, newItems).replace(oldGo, newGo));
        correctedReferenceFiles.add('workspace-layout.js:six-tab-navigation');
      }
    }
    if (file === 'app-base.css' && !body.toString().includes('.brand-mobile')) {
      body = Buffer.from(body.toString() + mobileBrandCSS);
    }
    if (file === 'renax-pulse-ivory.css') {
      body = Buffer.from(
        body
          .toString()
          .replace(
            'grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:7px!important;padding:5px 0 9px!important',
            'grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important;padding:5px 0 9px!important',
          )
          .replace(
            'gap:4px!important;padding:2px 0 5px!important;',
            'gap:5px!important;padding:2px 0 5px!important;',
          ),
      );
    }
    if (file === 'workspace-layout.css' && body.toString().includes(tempoDisplayBefore)) {
      const original = body.toString();
      assert.equal(original.split(tempoDisplayBefore).length, 2);
      body = Buffer.from(original.replace(tempoDisplayBefore, tempoDisplayAfter));
      correctedReferenceFiles.add(file);
    }
    if (file === 'renax-pulse-ivory.css' && body.toString().includes(ivoryControlsBefore)) {
      const original = body.toString();
      assert.equal(original.split(ivoryControlsBefore).length, 2);
      body = Buffer.from(original.replace(ivoryControlsBefore, ivoryControlsAfter));
      correctedReferenceFiles.add(file);
    }
    if (file === 'entry-sequence-edit-transport.css' || file === 'index.html') {
      const original = body.toString();
      const oldDisplay = '#playBtn{position:relative;display:inline-flex!important;';
      if (original.includes(oldDisplay)) {
        assert.equal(original.split(oldDisplay).length, 2);
        body = Buffer.from(
          original.replace(
            oldDisplay,
            '#playBtn[hidden]{--play-button-display:none;}\n#playBtn{position:relative;display:var(--play-button-display,inline-flex)!important;',
          ),
        );
        correctedReferenceFiles.add(file);
      }
    }
    if (approvedDesktopNav[file]) {
      let reference = body.toString();
      const current = fs.readFileSync(path.join(root, file), 'utf8');
      for (const [before, after] of approvedDesktopNav[file]) {
        const beforeForms = Array.isArray(before) ? before : [before];
        const beforeMatches = beforeForms.map((form) => [form, reference.split(form).length - 1]);
        const afterMatches = reference.split(after).length - 1;
        // A Chromium route may be revalidated after this exact reference has
        // already been normalized.  Both forms are explicitly approved; any
        // third declaration remains a hard failure, so visual coverage is not
        // weakened by making this fixture normalization idempotent.
        assert(
          (beforeMatches.some(([, matches]) => matches === 1) && afterMatches === 0) ||
            (beforeMatches.every(([, matches]) => matches === 0) && afterMatches === 1),
          `Reference navigation declaration changed: ${file}: ${beforeForms.join(' | ')}`,
        );
        assert.equal(
          current.split(after).length,
          2,
          `Current navigation declaration changed: ${file}`,
        );
        const matchedBefore = beforeMatches.find(([, matches]) => matches === 1)?.[0];
        if (matchedBefore) reference = reference.replace(matchedBefore, after);
      }
      body = Buffer.from(reference);
      correctedReferenceFiles.add(file + ':approved-desktop-navigation');
    }
    const contentType = /\.html$/.test(file)
      ? 'text/html'
      : /\.(js|mjs)$/.test(file)
        ? 'text/javascript'
        : /\.css$/.test(file)
          ? 'text/css'
          : /\.json$/.test(file)
            ? 'application/json'
            : /\.wav$/.test(file)
              ? 'audio/wav'
              : /\.svg$/.test(file)
                ? 'image/svg+xml'
                : 'application/octet-stream';
    await route.fulfill({ body, contentType });
  });
}
(async () => {
  const h = await start({
      // Repaint complete tiles: partial rasterization changes native range-border
      // antialiasing after workspace/theme changes despite identical styles and geometry.
      // Keep every pixel, the strict computed-style gate and the existing threshold.
      launchArgs: [
        '--disable-gpu',
        '--disable-lcd-text',
        '--force-color-profile=srgb',
        '--disable-partial-raster',
      ],
    }),
    pcm = [],
    visuals = [],
    styleDiffs = [],
    styleComparisons = [];
  try {
    const pages = [];
    for (const before of [true, false]) {
      const p = await h.browser.newPage();
      if (before || referenceAgainstItself) await baselineRoute(p, h.url);
      await p.addInitScript(() => {
        let seed = 42;
        Math.random = () => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        };
      });
      await p.goto(h.url);
      await p.evaluate(() => prepareAllVoiceAudio());
      await p.waitForFunction(() => allVoiceAudioReady);
      if (before && !referenceAgainstItself)
        await p.evaluate(() => {
          // Approved change: two uses the same vowel timing as all other numbers.
          // The independent two regression checks both shifts and unchanged PCM.
          for (const [gender, onset] of Object.entries({ male: 0.175, female: 0.095 })) {
            voiceLoudnessGain(
              VOICE_METRONOME_BUFFERS[gender]['2'],
              VOICE_ATTACK_SECONDS[gender][2],
            );
            VOICE_ATTACK_SECONDS[gender][2] = onset;
          }
        });
      await p.evaluate(async () => {
        for (const bank of Object.keys(SOUND_BANKS)) await ensureInstrumentBankReady(bank);
      });
      pages.push(p);
    }
    if (process.env.VISUAL_ONLY !== '1')
      for (const rate of [44100, 48000]) {
        const outputs = [];
        for (const p of pages)
          outputs.push(
            await p.evaluate(async (rate) => {
              const hashes = {};
              for (const bank of Object.keys(SOUND_BANKS).sort()) {
                let seed = 42;
                Math.random = () => {
                  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
                  return seed / 4294967296;
                };
                audioCtx = new OfflineAudioContext(1, rate * 4, rate);
                for (const first of [false, true])
                  for (const state of [1, 2, 3])
                    SOUND_BANKS[bank].play(
                      audioCtx.destination,
                      0.4 + (state - 1) * 0.5 + (first ? 1.5 : 0),
                      state,
                      first,
                      { beatNumber: state, subIndex: 0, beatDurationSec: 0.5 },
                    );
                const x = (await audioCtx.startRendering()).getChannelData(0);
                const attackDigest = await crypto.subtle.digest(
                  'SHA-256',
                  x.slice(Math.round(rate * 0.4), Math.round(rate * 0.48)).buffer,
                );
                const digest = await crypto.subtle.digest('SHA-256', x.buffer);
                hashes[bank] = {
                  sha256: [...new Uint8Array(digest)]
                    .map((b) => b.toString(16).padStart(2, '0'))
                    .join(''),
                  samples: x.length,
                  attackSha256: [...new Uint8Array(attackDigest)]
                    .map((b) => b.toString(16).padStart(2, '0'))
                    .join(''),
                };
              }
              return hashes;
            }, rate),
          );
        for (const bank of Object.keys(outputs[0])) {
          if (['cloche', 'proCowbell'].includes(bank)) {
            // Approved full resonance: the independent bell test checks the
            // complete decay and overlapping hits. Its attack stays identical.
            assert.equal(
              outputs[1][bank].attackSha256,
              outputs[0][bank].attackSha256,
              bank + ' attack changed at ' + rate,
            );
          } else
            assert.deepEqual(outputs[1][bank], outputs[0][bank], bank + ' PCM changed at ' + rate);
        }
        pcm.push({ rate, banks: outputs[1], identicalExceptBellResonance: true });
      }
    for (const p of pages) await p.close();
    // The user requested a new polyrhythm layout. Its old pixel geometry is no
    // longer the reference; verify its replacement's sample timing, preserved
    // beats, all lanes, staff and viewport bounds through real interactions.
    // The approved V6 metronome is independently checked by startup-layout-test
    // and theme-navigation-test. Every unchanged workspace retains the exact
    // historical pixel/style gate; audio invariance remains unchanged.
    if (process.env.PCM_ONLY !== '1')
      cp.execFileSync(process.execPath, [path.join(__dirname, 'poly-layout-sample-test.cjs')], {
        cwd: root,
        env: process.env,
        stdio: 'inherit',
      });
    if (process.env.PCM_ONLY !== '1')
      for (const [width, height] of [
        [1440, 1000],
        [834, 1112],
        [390, 844],
      ]) {
        // Mobile navigation is intentionally redesigned; mobile geometry is covered
        // by production responsive tests. Keep strict invariance on desktop.
        if (width < 1100) continue;
        const views = [];
        for (const before of [true, false]) {
          const p = await h.browser.newPage({
            viewport: { width, height },
            deviceScaleFactor: 1,
            hasTouch: width < 1100,
            reducedMotion: 'reduce',
          });
          if (before || referenceAgainstItself) await baselineRoute(p, h.url, visualBaseline);

          await p.goto(h.url);
          if (before && !referenceAgainstItself && !referenceAgainstNew)
            await require('./tool-navigation-reference.cjs')(p);
          // User-approved global header adjustment: align only these two header
          // selectors in the historical comparison. All remaining pixels and
          // computed properties must still match the original three themes.
          if (before && !referenceAgainstItself && !referenceAgainstNew)
            await p.addStyleTag({
              content:
                'html#renaxApp body>header .header-left .brand>p{display:none!important}' +
                'html#renaxApp body>header .header-left .brand h1{' +
                'font-size:10.5px!important;letter-spacing:.12em!important;' +
                'line-height:1.25!important}',
            });
          if (before && !referenceAgainstItself) {
            // Approved onboarding addition: reproduce ONLY the new guide button
            // in the historical reference. Keep every other pixel/style strict.
            await p.addStyleTag({
              content:
                // Approved centered numeric value, with symmetric chevron clearance.
                'html#renaxApp body[data-studio=unified] .studio-deck .studio-metric .numbox-button{--studio-metric-button-padding:4px 12px}' +
                'html#renaxApp body[data-studio=unified] footer:has(#renaxGuideToggle){position:relative}' +
                '#renaxGuideToggle{display:grid;place-items:center;position:absolute;right:4px;bottom:18px;width:38px;height:38px;padding:0;flex:0 0 38px;border:1px solid var(--studio-line,var(--border));border-radius:12px;background:var(--studio-surface,var(--panel));color:var(--studio-muted,var(--text));cursor:pointer;transition:background .15s,color .15s,border-color .15s}' +
                '#renaxGuideToggle svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round}',
            });
            await p.evaluate(() => {
              const guide = document.createElement('button');
              guide.id = 'renaxGuideToggle';
              guide.type = 'button';
              guide.setAttribute('aria-pressed', 'false');
              guide.setAttribute('aria-label', 'Activer le guide interactif');
              guide.title = 'Guide interactif';
              guide.innerHTML =
                '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></svg>';
              document.querySelector('footer').append(guide);
            });
          }
          await p.evaluate(() => prepareAllVoiceAudio());
          await p.waitForFunction(() => allVoiceAudioReady && window.RENAX_SONGS);
          await p.waitForFunction(() =>
            document.getElementById('audioReadyWrap').classList.contains('fade-out'),
          );
          await p.evaluate(() => document.fonts.ready);
          await p.addStyleTag({
            content:
              '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}',
          });
          views.push(p);
        }
        for (const theme of ['dark', 'light', 'ivory'])
          for (const module of ['Entraînement', 'Séquenceur', 'Multipiste', 'Track']) {
            const shots = [];
            for (const [i, p] of views.entries()) {
              await p.bringToFront();
              if (i) await restoreProbe(p);
              const settingsPanel = p.locator('#index2SettingsPanel');
              await p.locator('#index2SettingsBtn').click();
              await settingsPanel.waitFor({ state: 'visible' });
              await p.locator('[data-appearance=' + theme + ']').click();
              await p.locator('#index2SettingsClose').click();
              await settingsPanel.waitFor({ state: 'hidden' });
              await p.waitForFunction(
                (expected) => document.documentElement.dataset.theme === expected,
                theme,
              );
              if (!i || referenceAgainstItself) {
                // Approved Track-only change: no play control for a new empty library.
                // Normalize exactly this button on the reference page;
                // keep strict pixel and computed-style checks everywhere else.
                await p.evaluate((module) => {
                  playBtn.hidden = module === 'Track';
                  if (module === 'Track') {
                    if (RENAX_SONGS.library.profiles.some((profile) => profile.songs.length))
                      throw Error('Expected an empty Track library for visual reference');
                  }
                }, module);
              }
              await p.getByRole('tab', { name: module, exact: true }).click();
              if (!i && !referenceAgainstItself && !referenceAgainstNew)
                await require('./workspace-controls-reference.cjs')(p, module);
              if (
                !i &&
                !referenceAgainstItself &&
                !referenceAgainstNew &&
                module === 'Séquenceur' &&
                (await p.locator('#measureList .measure-repeat-row').count()) === 0
              ) {
                // The new count field is approved. Reproduce only its initial
                // DOM and scoped CSS in the historical baseline, preserving
                // strict pixel and computed-style checks for everything else.
                await p.addStyleTag({
                  content:
                    '#measureList .measure-repeat-row{max-width:100%;cursor:default;}' +
                    '#measureList .measure-repeat-input{width:120px!important;min-width:80px;max-width:100%;box-sizing:border-box;}',
                });
                await p.evaluate(() => {
                  const cards = [...document.querySelectorAll('#measureList .measure-card')];
                  if (!cards.length) throw Error('Expected sequencer cards in visual baseline');
                  cards.forEach((card, index) => {
                    const tempo = card.querySelector('.measure-tempo-row');
                    if (!tempo || card.querySelector('.measure-repeat-row'))
                      throw Error('Unexpected historical sequencer card markup');
                    const row = document.createElement('div');
                    row.className = 'measure-tempo-row measure-repeat-row';
                    const label = document.createElement('label');
                    label.className = 'measure-tempo-label';
                    label.textContent = 'MESURES';
                    label.htmlFor = 'sequenceRepeatCount-' + index;
                    const input = document.createElement('input');
                    input.id = label.htmlFor;
                    input.type = 'text';
                    input.inputMode = 'numeric';
                    input.autocomplete = 'off';
                    input.spellcheck = false;
                    input.className = 'measure-tempo-input measure-repeat-input';
                    input.value = '1';
                    input.setAttribute(
                      'aria-label',
                      'Nombre de mesures répétées du bloc ' + (index + 1),
                    );
                    input.title = 'Nombre entier positif de mesures, sans plafond prédéfini';
                    row.append(label, input);
                    tempo.after(row);
                  });
                });
              }
              if (
                !i &&
                !referenceAgainstItself &&
                !referenceAgainstNew &&
                module === 'Séquenceur'
              ) {
                await require('./sequence-phase-reference.cjs')(p);
                // New approved control only: compare its precise geometry and
                // styling while keeping strict reference checks for all other UI.
                await require('./sequence-parallel-reference.cjs')(p);
              }
              if ((!i || referenceAgainstItself) && module === 'Track')
                await p.evaluate(() => {
                  playBtn.dataset.songTransport = 'true';
                  playBtn.textContent = 'Lire le morceau';
                });
              if (i) await applyProbe(p);
              await p.mouse.move(0, 0);
              await p.evaluate(() => {
                document.activeElement?.blur();
              });
              await p.evaluate(() => document.fonts.ready);
              await p.evaluate(
                () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
              );
              if (!i && !referenceAgainstItself && module === 'Entraînement') {
                // Approved compact mobile label: on desktop the full label is unchanged.
                // Recreate only its inline wrapper in the historical reference.
                // The exact pixels and every rendered computed property stay mandatory.
                await p.evaluate(() => {
                  const button = document.getElementById('trainBtn');
                  if (button.querySelector('.train-label-full')) return;
                  if (
                    button.children.length ||
                    button.textContent.trim() !== "Démarrer l'entraînement"
                  )
                    throw Error('Unexpected historical training button');
                  const label = document.createElement('span');
                  label.className = 'train-label-full';
                  label.textContent = button.textContent;
                  button.replaceChildren(label);
                });
              }
              const name = [width, theme, module, i ? 'after' : 'before'].join('-') + '.png';
              shots.push(
                await p.screenshot({
                  path: path.join(process.env.TEST_OUTPUT_DIR || 'tests/results/invariance', name),
                  animations: 'disabled',
                  mask: [p.locator('canvas')],
                }),
              );
            }
            const maxChannelDifference = await views[1].evaluate(
              async (encoded) => {
                const images = await Promise.all(
                  encoded.map(async (b64) => {
                    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
                    return createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                  }),
                );
                if (images[0].width !== images[1].width || images[0].height !== images[1].height)
                  return 255;
                const canvas = document.createElement('canvas');
                canvas.width = images[0].width;
                canvas.height = images[0].height;
                const context = canvas.getContext('2d', { willReadFrequently: true });
                const pixels = images.map((img) => {
                  context.clearRect(0, 0, canvas.width, canvas.height);
                  context.drawImage(img, 0, 0);
                  img.close();
                  return context.getImageData(0, 0, canvas.width, canvas.height).data;
                });
                let max = 0;
                for (let i = 0; i < pixels[0].length; i++)
                  max = Math.max(max, Math.abs(pixels[0][i] - pixels[1][i]));
                return max;
              },
              shots.map((bytes) => bytes.toString('base64')),
            );
            const equal = maxChannelDifference <= pixelThreshold;
            visuals.push({
              width,
              height,
              theme,
              module,
              identical: maxChannelDifference === 0,
              withinThreshold: equal,
              maxChannelDifference,
            });
            {
              // Computed-style equality is required even when the pixel gate passes.
              const maps = [];
              for (const p of views)
                maps.push(
                  await p.evaluate(() => {
                    const out = {};
                    for (const e of document.body.querySelectorAll('*')) {
                      const b = e.getBoundingClientRect();
                      const s = getComputedStyle(e);
                      if (!b.width || !b.height || s.visibility !== 'visible') continue;
                      // Principal rendered UI only: native select/input replicas are clipped and transparent.
                      let transparent = false;
                      for (let ancestor = e; ancestor; ancestor = ancestor.parentElement)
                        if (getComputedStyle(ancestor).opacity === '0') {
                          transparent = true;
                          break;
                        }
                      if (transparent) continue;
                      let parts = [],
                        current = e;
                      while (current && current !== document.body) {
                        parts.unshift(
                          current.id && !/^numbox-options-\d+-trigger$/.test(current.id)
                            ? '#' + current.id
                            : current.tagName.toLowerCase() +
                                ':nth-child(' +
                                ([...current.parentElement.children].indexOf(current) + 1) +
                                ')',
                        );
                        // Generated numbox IDs depend on unrelated controls elsewhere.
                        // Keep the exact structural path and all computed properties.
                        if (current.id && !/^numbox-options-\d+-trigger$/.test(current.id)) break;
                        current = current.parentElement;
                      }
                      out[parts.join(' > ')] = Object.fromEntries(
                        [
                          'color',
                          'background-color',
                          'background',
                          'border',
                          'border-top',
                          'border-right',
                          'border-bottom',
                          'border-left',
                          'margin',
                          'margin-top',
                          'margin-right',
                          'margin-bottom',
                          'margin-left',
                          'padding',
                          'padding-left',
                          'padding-right',
                          'visibility',
                          'font-size',
                          'font-family',
                          'font-weight',
                          'display',
                          'height',
                          'min-height',
                          'max-height',
                          'width',
                          'min-width',
                          'padding-top',
                          'padding-bottom',
                          'opacity',
                          'border-color',
                          'border-radius',
                          'border-width',
                          'box-shadow',
                          'outline-color',
                          'outline-width',
                        ].map((k) => [k, s.getPropertyValue(k)]),
                      );
                      // Chromium can return a fractional used size for an unchanged
                      // 100% overlay. Compare exact painted device pixels and backing
                      // bitmap dimensions; all other computed styles stay strict.
                      if (e.id === 'particleCanvas') {
                        const values = out[parts.join(' > ')];
                        const dpr = window.devicePixelRatio || 1;
                        for (const property of ['width', 'height']) {
                          const used = Number.parseFloat(values[property]);
                          if (!Number.isFinite(used)) throw Error('Invalid canvas dimension');
                          values[property] = Math.round(used * dpr) + ' device-pixels';
                        }
                        values['bitmap-width'] = String(e.width);
                        values['bitmap-height'] = String(e.height);
                      }
                      if (
                        e.id === 'sequencerContainer' &&
                        document.body.dataset.workspace === 'tracks' &&
                        typeof e.computedStyleMap === 'function'
                      ) {
                        // Chromium can expose different resolved auto margins with identical
                        // computed CSS, geometry and pixels after the empty transport disappears.
                        // Compare the actual computed auto value, and additionally require exact bounds.
                        const values = out[parts.join(' > ')],
                          typed = e.computedStyleMap();
                        for (const property of [
                          'margin',
                          'margin-top',
                          'margin-right',
                          'margin-bottom',
                          'margin-left',
                        ])
                          if (typed.get(property)?.toString() === 'auto') values[property] = 'auto';
                        values['track-ring-bounds'] = [b.x, b.y, b.width, b.height].join(',');
                      }
                      if (
                        e.id === 'sequencerContainer' &&
                        document.body.dataset.workspace === 'metronome'
                      ) {
                        // Resolved auto margins differ under the approved nav geometry.
                        // Require exact element bounds and zero screenshot differences.
                        const values = out[parts.join(' > ')];
                        for (const property of [
                          'margin',
                          'margin-top',
                          'margin-right',
                          'margin-bottom',
                          'margin-left',
                        ])
                          values[property] = 'compared-via-bounds';
                        values['metronome-sequencer-bounds'] = [b.x, b.y, b.width, b.height].join(
                          ',',
                        );
                      }
                    }
                    return out;
                  }),
                );
              const beforeDifferences = styleDiffs.length;
              const selectors = new Set([...Object.keys(maps[0]), ...Object.keys(maps[1])]);
              for (const selector of selectors) {
                const values = maps[0][selector],
                  after = maps[1][selector];
                const changed =
                  !values || !after
                    ? ['element']
                    : Object.keys(values).filter((k) => values[k] !== after[k]);
                if (changed.length)
                  styleDiffs.push({
                    width,
                    theme,
                    module,
                    selector,
                    changes: changed.map((k) => ({
                      property: k,
                      before: values?.[k] ?? 'absent',
                      after: after?.[k] ?? 'absent',
                    })),
                  });
              }
              styleComparisons.push({
                width,
                height,
                theme,
                module,
                elements: selectors.size,
                identical: styleDiffs.length === beforeDifferences,
              });
            }
          }
        for (const p of views) await p.close();
      }
    save('quality-invariance-results.json', {
      baseline,
      visualBaseline,
      referenceAgainstItself,
      approvedReferenceCorrection: {
        trackTransport:
          'Empty Track has no play control; unchanged modules remain strictly compared',
        metronomeV6: 'Approved geometry is exercised by startup-layout and theme-navigation tests',
        counting: 'Only the male/female T onset of two changes; original loudness is preserved',
        issue:
          'Ivory training controls retain their themed surface; tempo digits reserve a stable native fader origin',
        files: [...correctedReferenceFiles],
        before: ivoryControlsBefore,
        after: ivoryControlsAfter,
        tempoBefore: tempoDisplayBefore,
        tempoAfter: tempoDisplayAfter,
      },
      cascadeProbe,
      pixelThreshold,
      partialRasterization: false,
      pcm,
      visuals,
      styleComparisons,
      styleDiffs,
    });
    if (styleDiffs.length) console.error('Computed-style differences:', JSON.stringify(styleDiffs));
    assert.equal(
      styleDiffs.length,
      0,
      'Computed styles differ; inspect quality-invariance-results.json',
    );
    assert(
      visuals.every((v) => v.withinThreshold),
      'Screenshots differ; inspect quality-invariance-results.json',
    );
    console.log(
      (pcm.length
        ? 'PASS unchanged PCM except approved bell decay, unchanged attacks at both rates; '
        : 'PASS visual-only validation; ') +
        visuals.length +
        ' baseline screenshot and strict computed-style comparisons; maximum channel difference: ' +
        Math.max(0, ...visuals.map((v) => v.maxChannelDifference)) +
        '/255 (limit ' +
        pixelThreshold +
        '/255, no pixel-count allowance)',
    );
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
