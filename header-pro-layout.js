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
    ['fullscreenBtn', primary],
    ['directAccountBtn', account],
    ['index2SettingsBtn', account]
  ];
  function arrange() {
    for (const [id, host] of positions) {
      const control = document.getElementById(id);
      if (control && control.parentElement !== host) host.append(control);
    }
  }

  arrange();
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
