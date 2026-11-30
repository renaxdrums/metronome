'use strict';
const assert = require('node:assert/strict');
const { start, save } = require('../tests/audio-harness.cjs');

(async () => {
  if (!process.env.TEST_URL) throw Error('Provide the built release URL in TEST_URL.');
  const h = await start();
  try {
    const p = await h.browser.newPage();
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    await p.addInitScript(() => {
      window.__policyViolations = [];
      document.addEventListener('securitypolicyviolation', (event) => {
        window.__policyViolations.push({
          directive: event.effectiveDirective,
          blocked: event.blockedURI,
        });
      });
    });
    await p.goto(h.url);
    assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').count(), 1);
    await p.waitForFunction(() => window.RENAX_SONGS && window.RENAX_FEEDBACK);
    const preview = await p.evaluate(async () => {
      const frame = document.createElement('iframe');
      frame.style.display = 'none';
      const ready = new Promise((resolve) => (frame.onload = resolve));
      frame.src = location.href;
      document.body.append(frame);
      await ready;
      const { createAudioAdapter } = await import('./prototypes/amorce/audio-adapter.mjs');
      const adapter = await createAudioAdapter(frame);
      const deadline = performance.now() + 20000;
      while (!adapter.ready()) {
        if (performance.now() > deadline) throw Error('Preview voices not ready');
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      const context = new OfflineAudioContext(1, 48000, 48000);
      adapter.configure(context);
      adapter.count(1, 0.1, 1, true, 0.5);
      const rendered = await context.startRendering();
      const peak = Math.max(...rendered.getChannelData(0));
      frame.remove();
      return { peak, samples: rendered.length };
    });
    assert(preview.peak > 0.001);
    assert.equal(preview.samples, 48000);
    assert.deepEqual(await p.evaluate(() => window.__policyViolations), []);
    if (process.env.RENAX_TEST_ANDROID_CSP === '1') {
      const external = 'https://example.invalid/renax-frame';
      let requested = false;
      await p.route(external, (route) => {
        requested = true;
        return route.abort();
      });
      await p.evaluate((url) => {
        const frame = document.createElement('iframe');
        frame.src = url;
        document.body.append(frame);
      }, external);
      await p.waitForFunction(() =>
        window.__policyViolations.some((v) => v.directive === 'frame-src'),
      );
      assert.equal(requested, false, 'Android CSP allowed an external frame request');
      console.log('PASS Android CSP permits local audio rendering and blocks external frames');
      return;
    }
    // Firebase Auth loads GAPI for its popup/iframe transport. Exercise the
    // built page's policy without opening an account or using credentials.
    const googleAuthScript = 'https://apis.google.com/js/api.js?renax-csp-probe';
    await p.route(googleAuthScript, (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: 'window.__googleAuthTransportLoaded = true;',
      }),
    );
    const googleAuthTransport = await p.evaluate(
      (url) =>
        new Promise((resolve) => {
          const script = document.createElement('script');
          script.onload = () => resolve(window.__googleAuthTransportLoaded === true);
          script.onerror = () => resolve(false);
          script.src = url;
          document.head.append(script);
        }),
      googleAuthScript,
    );
    assert.equal(googleAuthTransport, true, 'Production CSP blocks Firebase Google Auth transport');
    assert.deepEqual(await p.evaluate(() => window.__policyViolations), []);
    const cdnProbe = await p.evaluate(async () => {
      const bad = 'https://cdn.jsdelivr.net/npm/unapproved-renax-csp-probe@1.0.0/index.js';
      const script = document.createElement('script');
      script.src = bad;
      document.head.append(script);
      let fetchRejected = false;
      try {
        await fetch(bad);
      } catch {
        fetchRejected = true;
      }
      return { bad, fetchRejected };
    });
    await p.waitForFunction(
      () =>
        window.__policyViolations.some((v) => v.directive === 'connect-src') &&
        window.__policyViolations.some((v) => v.directive === 'script-src-elem'),
    );
    assert(cdnProbe.fetchRejected);
    const policy = await p
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    for (const prefix of Object.values(require('../network-origins.js')))
      assert(policy.includes(prefix));
    assert(!policy.split(/\s+/).includes('https://cdn.jsdelivr.net'));
    await p.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.__unexpectedInlineExecution = 1';
      document.head.append(script);
    });
    await p.waitForFunction(() => window.__policyViolations.some((v) => v.blocked === 'inline'));
    assert.equal(await p.evaluate(() => window.__unexpectedInlineExecution), undefined);
    assert.deepEqual(errors, []);
    save('production-csp-results.json', {
      preview,
      googleAuthTransport,
      blockedInline: true,
      unapprovedCdnBlocked: true,
      errors,
    });
    console.log(
      'PASS version-pinned CDN CSP, blocked unapproved scripts/connections, working vocal bridge and blocked inline script',
    );
  } finally {
    await h.browser.close();
    h.server?.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
