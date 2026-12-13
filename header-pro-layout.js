/* RENAX Zone Proto — header composition only.
   Existing controls and event listeners are moved, never cloned. */
(() => {
  'use strict';
  const actions = document.querySelector('body > header .index2-header-actions');
  if (!actions || document.getElementById('headerTools')) return;

  const tools = document.createElement('div');
  tools.id = 'headerTools';
  tools.className = 'renax-header-tools';

  const primary = document.createElement('div');
  primary.id = 'headerPrimaryActions';
  primary.className = 'renax-header-primary';
  primary.setAttribute('role', 'group');
  primary.setAttribute('aria-label', 'Outils');

  const account = document.createElement('div');
  account.id = 'headerAccountActions';
  account.className = 'renax-header-account';
  account.setAttribute('role', 'group');
  account.setAttribute('aria-label', 'Compte et paramètres');

  tools.append(primary, account);
  actions.append(tools);

  const positions = [
    ['experienceSwitch', actions],
    ['toolSwitchLink', primary],
    ['fullscreenBtn', account],
    ['directAccountBtn', account],
    ['index2SettingsBtn', account]
  ];
  const compact = matchMedia('(max-width: 700px)');
  function sequence(parent, nodes) {
    let anchor = null;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (node.parentNode !== parent || node.nextSibling !== anchor) {
        parent.insertBefore(node, anchor);
      }
      anchor = node;
    }
  }
  function arrange() {
    for (const [id, host] of positions) {
      const control = document.getElementById(id);
      if (control && control.parentElement !== host) host.append(control);
    }
    const accountButton = document.getElementById('directAccountBtn');
    const settingsButton = document.getElementById('index2SettingsBtn');
    const fullscreenButton = document.getElementById('fullscreenBtn');
    // The compact-controls fallback sets 32px inline; let the responsive header rules size it.
    for (const property of ['width', 'height', 'min-height']) fullscreenButton?.style.removeProperty(property);
    const v6 = document.body.classList.contains('v6-layout');
    sequence(account, (compact.matches || v6 ? [fullscreenButton, settingsButton, accountButton] : [accountButton, fullscreenButton, settingsButton]).filter(Boolean));
    const experience = document.getElementById('experienceSwitch');
    if (compact.matches) {
      // Visual reading order: tuner (row one), mode and general tools (row two).
      // Matching DOM order keeps keyboard focus predictable.
      if (experience) sequence(actions, [primary, experience, account, tools]);
    } else {
      sequence(tools, [primary, account]);
      if (experience) sequence(actions, [experience, tools]);
    }
  }

  arrange();
  compact.addEventListener('change', arrange);
  let v6Header = document.body.classList.contains('v6-layout');
  new MutationObserver(() => {
    const active = document.body.classList.contains('v6-layout');
    if (active !== v6Header) { v6Header = active; arrange(); }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // The account button is injected later by the deferred backup module.
  // Watch only top-level additions to avoid cycles when moving controls.
  new MutationObserver(records => {
    if (records.some(record => [...record.addedNodes].some(node =>
      node.nodeType === 1 && (
        node.id === 'directAccountBtn' ||
        node.id === 'experienceSwitch' ||
        node.id === 'fullscreenBtn'
      )
    ))) arrange();
  }).observe(actions, { childList: true });

  document.documentElement.classList.add('renax-header-ready');
})();
