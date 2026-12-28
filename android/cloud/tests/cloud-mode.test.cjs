'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('cloud mode keeps local controls until a settled native bridge and restores fallback on loss', () => {
  const elements = new Map(), listeners = new Map();
  const style = {textContent: ''};
  const hint = {textContent: 'Existing account text'};
  const root = {
    querySelector(selector) {
      return selector === '.backup-hint' ? hint : elements.get(selector) || null;
    },
    append(link) {
      elements.set('#' + link.id, link);
      link.remove = () => elements.delete('#' + link.id);
    }
  };
  let mutations;
  const window = {
    addEventListener(name, callback) {listeners.set(name, callback);}
  };
  const document = {
    head: {append(value) {assert.equal(value, style);}},
    body: {},
    createElement(tag) {return tag === 'style' ? style : {};},
    getElementById(id) {return id === 'backupAccount' ? root : null;},
    querySelector() {return null;}
  };
  class MutationObserver {
    constructor(callback) {mutations = callback;}
    observe() {}
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/android-cloud-mode.js'), 'utf8'),
    {window, document, MutationObserver});
  assert.match(style.textContent, /backup-auth/);
  assert.match(style.textContent, /not\(\[aria-controls="backup-local"\]\)/);
  assert.equal(elements.get('#renaxOpenOnlineAccount').href, 'https://appassets.androidplatform.net/open-website');
  mutations(); assert.equal(elements.size, 1);
  window.__renaxCloudAccountReady = true;
  listeners.get('renax-cloud-account-ready')();
  assert.equal(style.textContent, '');
  assert.equal(elements.size, 0);
  hint.textContent = 'Synchronisé';
  mutations();
  assert.equal(hint.textContent, 'Synchronisé');
  window.__renaxCloudAccountReady = false;
  listeners.get('renax-cloud-account-ready')();
  assert.match(style.textContent, /backup-auth/);
  assert.equal(elements.size, 1);
});
