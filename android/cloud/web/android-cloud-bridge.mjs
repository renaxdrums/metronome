/*
 * Android cloud build only. A dedicated WebMessagePort transports bounded RPC
 * envelopes without exposing Firebase tokens, a JavascriptInterface, or the
 * export channel. Installed synchronously by the module import.
 */
const ORIGIN = 'https://appassets.androidplatform.net';
const DOCUMENT = ORIGIN + '/app/index.html';
const PREFIX = 'renax-cloud:';
const MARKER = '__renaxCloudAcceptNonce';
const CHUNK = 32768;
const REQUEST_LIMIT = 4 * 1024 * 1024;
const RESPONSE_LIMIT = 8 * 1024 * 1024;
const FRAME_LIMIT = 200000;
const NONCE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OPS = new Set([
  'status', 'signInEmail', 'createEmail', 'googleSignIn', 'googleLink',
  'resetPassword', 'verifyEmail', 'refreshAccount', 'signOut', 'deleteAccount',
  'listRecords', 'writeRecord', 'readShare', 'listOwnedShares', 'createShare', 'changeShare'
]);
const SERVER_ERRORS = new Set([
  'cloud/invalid-request', 'cloud/stale-session', 'cloud/unavailable',
  'cloud/permission-denied', 'cloud/resource-exhausted', 'cloud/network',
  'cloud/app-check-unavailable', 'cloud/deadline', 'cloud/internal',
  'auth/not-configured', 'auth/app-check-unavailable', 'auth/invalid-response',
  'auth/invalid-request', 'auth/local-storage', 'auth/busy', 'auth/user-not-found',
  'auth/not-signed-in', 'auth/deletion-unavailable', 'auth/unsupported-command',
  'auth/cancelled', 'auth/session-changed', 'auth/invalid-credential',
  'auth/no-google-account', 'auth/google-unavailable', 'auth/verification-not-sent',
  'auth/google-session-not-cleared', 'auth/network-request-failed',
  'auth/too-many-requests', 'auth/account-exists-with-different-credential',
  'auth/credential-already-in-use', 'auth/email-already-in-use',
  'auth/provider-already-linked', 'auth/requires-recent-login',
  'auth/operation-not-allowed', 'auth/invalid-email', 'auth/weak-password',
  'auth/user-disabled', 'auth/failed', 'auth/main-thread-required'
]);

function fault(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}
const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
function shape(value, keys) {
  return isObject(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}
function isHigh(n) { return n >= 0xd800 && n <= 0xdbff; }
function isLow(n) { return n >= 0xdc00 && n <= 0xdfff; }
function nextBoundary(str, start) {
  let end = Math.min(str.length, start + CHUNK);
  if (end < str.length && isHigh(str.charCodeAt(end - 1)) && isLow(str.charCodeAt(end))) end--;
  return end;
}
function closePort(port) {
  if (!port) return;
  try {
    port.onmessage = null;
    port.onmessageerror = null;
    port.close();
  } catch { /* No sensitive data in logs. */ }
}

/** Internal factory, also used to exercise the exact protocol with fake ports. */
export function createCloudTransport(host, {readyTimeout = 30000, requestTimeout = 180000} = {}) {
  let expectedNonce = null, acceptedNonce = null, port = null, pending = null, waiter = null;
  let disposed = false, calling = false;
  const trusted = () => !disposed && host.top === host &&
    host.location.origin === ORIGIN && host.location.href === DOCUMENT;
  const newId = () => {
    const bytes = host.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  };

  function finishWaiter(error) {
    if (!waiter) return;
    const grant = waiter;
    waiter = null;
    host.clearTimeout(grant.timer);
    if (error) grant.reject(fault(error));
    else grant.resolve(true);
  }

  function finishPending(error, result) {
    if (!pending) return;
    const request = pending;
    pending = null;
    host.clearTimeout(request.timer);
    // Drop assembled data as soon as the operation is settled.
    request.parts = null;
    if (error) request.reject(fault(error));
    else request.resolve(result);
  }

  function invalidate(code) {
    const stale = port;
    port = null;
    expectedNonce = null;
    closePort(stale);
    finishPending(code);
    finishWaiter(code);
  }

  function acceptNonce(nonce) {
    // Native invokes this exact marker before transferring a fresh channel.
    if (!trusted() || typeof nonce !== 'string' || !NONCE.test(nonce) ||
        nonce === acceptedNonce || nonce === expectedNonce) return false;
    if (port) invalidate('cloud/stale-session');
    expectedNonce = nonce;
    return true;
  }

  function receive(source, evt) {
    // Old callbacks may still be queued after close()/port replacement.
    if (source !== port || !port) return;
    if (evt.ports && evt.ports.length) {
      for (const extra of evt.ports) closePort(extra);
      invalidate('cloud/invalid-response');
      return;
    }
    if (!trusted() || !pending) { invalidate('cloud/invalid-response'); return; }
    const p = pending;
    let msg;
    try {
      if (typeof evt.data !== 'string' || evt.data.length > FRAME_LIMIT) throw fault('cloud/invalid-response');
      msg = JSON.parse(evt.data);
      if (!isObject(msg) || msg.id !== p.id || msg.seq !== p.seq) throw fault('cloud/invalid-response');
      switch (msg.kind) {
        case 'begin':
          if (!shape(msg, ['kind', 'id', 'seq', 'len']) || p.seq !== 0 ||
              !Number.isSafeInteger(msg.len) || msg.len < 1 || msg.len > RESPONSE_LIMIT) {
            throw fault('cloud/invalid-response');
          }
          p.expected = msg.len;
          p.parts = [];
          p.seq++;
          return;
        case 'chunk': {
          if (!shape(msg, ['kind', 'id', 'seq', 'data']) || p.parts === null ||
              typeof msg.data !== 'string') throw fault('cloud/invalid-response');
          const remain = p.expected - p.received;
          const size = msg.data.length;
          if (!size || size > CHUNK || size > remain ||
              (remain > CHUNK ? size < CHUNK - 1 : size !== remain)) {
            throw fault('cloud/invalid-response');
          }
          const previous = p.parts[p.parts.length - 1];
          if (previous && isHigh(previous.charCodeAt(previous.length - 1)) &&
              isLow(msg.data.charCodeAt(0))) throw fault('cloud/invalid-response');
          p.parts.push(msg.data);
          p.received += size;
          p.seq++;
          return;
        }
        case 'end': {
          if (!shape(msg, ['kind', 'id', 'seq']) || p.parts === null ||
              p.received !== p.expected) throw fault('cloud/invalid-response');
          const envelope = JSON.parse(p.parts.join(''));
          if (!shape(envelope, ['ok', 'result', 'error']) ||
              typeof envelope.ok !== 'boolean') throw fault('cloud/invalid-response');
          if (envelope.ok) {
            if (envelope.error !== null) throw fault('cloud/invalid-response');
            finishPending(null, envelope.result);
          } else {
            if (envelope.result !== null || !SERVER_ERRORS.has(envelope.error)) {
              throw fault('cloud/invalid-response');
            }
            finishPending(envelope.error);
          }
          return;
        }
        default: throw fault('cloud/invalid-response');
      }
    } catch { invalidate('cloud/invalid-response'); }
  }

  function onMessage(evt) {
    // Chromium's native WebView.postWebMessage sender has empty source origin
    // and null source. A DOM frame cannot satisfy this plus the injected nonce.
    // Native targets ORIGIN, and we additionally require the precise top-level
    // local document before binding the single transferred port.
    if (!trusted() || !expectedNonce || evt.data !== PREFIX + expectedNonce ||
        evt.origin !== '' || evt.source !== null || !evt.ports || evt.ports.length !== 1) return;
    const candidate = evt.ports[0];
    if (port || !candidate || typeof candidate.postMessage !== 'function' ||
        typeof candidate.close !== 'function') { closePort(candidate); return; }
    acceptedNonce = expectedNonce;
    expectedNonce = null; // Nonce is one-time, retained only for replay rejection.
    port = candidate;
    candidate.onmessage = message => receive(candidate, message);
    candidate.onmessageerror = () => { if (candidate === port) invalidate('cloud/transport'); };
    try {
      if (typeof candidate.start === 'function') candidate.start();
    } catch { invalidate('cloud/transport'); return; }
    finishWaiter(null);
  }

  function send(frame) {
    const raw = JSON.stringify(frame);
    if (raw.length > FRAME_LIMIT) throw fault('cloud/too-large');
    port.postMessage(raw);
  }

  function ready() {
    if (!trusted()) {
      if (port || pending || waiter) invalidate('cloud/stale-session');
      return Promise.reject(fault('cloud/unavailable'));
    }
    if (port) return Promise.resolve(true);
    if (!waiter) {
      let resolve, reject;
      const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
      waiter = {promise, resolve, reject,
        timer: host.setTimeout(() => finishWaiter('cloud/unavailable'), readyTimeout)};
    }
    return waiter.promise;
  }

  async function call(op, args = {}) {
    if (!OPS.has(op) || !isObject(args)) throw fault('cloud/invalid-request');
    // Reserve BEFORE serialization/readiness. Even during initialization a
    // caller cannot queue N multi-megabyte payloads or pending mutations.
    if (calling) throw fault('cloud/busy');
    calling = true;
    try {
      let body;
      try { body = JSON.stringify({op, args}); } catch { throw fault('cloud/invalid-request'); }
      if (!body || body.length > REQUEST_LIMIT) throw fault('cloud/too-large');
      await ready();
      if (!trusted() || !port) throw fault('cloud/unavailable');
      if (pending) throw fault('cloud/busy');
      let id;
      try { id = newId(); } catch { throw fault('cloud/unavailable'); }
      return await new Promise((resolve, reject) => {
        pending = {id, resolve, reject, expected: 0, received: 0, seq: 0, parts: null,
          timer: host.setTimeout(() => invalidate('cloud/timeout'), requestTimeout)};
        try {
          send({kind: 'begin', id, seq: 0, len: body.length});
          let start = 0, seq = 1;
          while (start < body.length) {
            const end = nextBoundary(body, start);
            send({kind: 'chunk', id, seq: seq++, data: body.slice(start, end)});
            start = end;
          }
          send({kind: 'end', id, seq});
        } catch { invalidate('cloud/transport'); }
        finally { body = null; } // Drop the serialized credentials/payload after transfer.
      });
    } finally { calling = false; }
  }

  function onPageHide() {
    invalidate('cloud/stale-session');
  }

  if (trusted()) {
    // Do not replace an installed marker. Only one transport may own a page.
    if (Object.prototype.hasOwnProperty.call(host, MARKER)) {
      disposed = true;
    } else {
      Object.defineProperty(host, MARKER, {value: acceptNonce, writable: false,
        configurable: false, enumerable: false});
      host.addEventListener('message', onMessage);
      host.addEventListener('pagehide', onPageHide);
    }
  }

  return {ready, call};
}

const transport = typeof window !== 'undefined' ? createCloudTransport(window) : null;
export const ready = () => transport ? transport.ready() : Promise.reject(fault('cloud/unavailable'));
export const call = (op, args) => transport ? transport.call(op, args) : Promise.reject(fault('cloud/unavailable'));
