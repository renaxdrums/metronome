/* Only included in the Gradle cloud build. Existing local controls stay available. */
(() => {
  'use strict';
  const style = document.createElement('style');
  const hide = '#backupAccount .backup-auth,#backupAccount .backup-choices>label,#backupAccount .backup-choices>button:not([aria-controls="backup-local"]){display:none!important}';
  document.head.append(style);
  function adapt() {
    const ready = window.__renaxCloudAccountReady === true;
    const css = ready ? '' : hide;
    if (style.textContent !== css) style.textContent = css;
    for (const selector of ['#latencyIdentifyOutputs', '#latencyStatus', '[data-i18n-key="latency.identifyHelp"]']) {
      document.querySelector(selector)?.remove();
    }
    const root = document.getElementById('backupAccount');
    if (!root) return;
    if (ready) {
      root.querySelector('#renaxOpenOnlineAccount')?.remove();
      return;
    }
    const hint = root.querySelector('.backup-hint');
    const localHint = 'Connexion en ligne indisponible. Les sauvegardes locales restent accessibles.';
    if (hint && hint.textContent !== localHint) hint.textContent = localHint;
    if (!root.querySelector('#renaxOpenOnlineAccount')) {
      const link = document.createElement('a');
      link.id = 'renaxOpenOnlineAccount';
      link.className = 'btn';
      link.textContent = 'Compte en ligne sur le site';
      link.href = 'https://appassets.androidplatform.net/open-website';
      root.append(link);
    }
  }
  window.addEventListener('renax-cloud-account-ready', adapt);
  new MutationObserver(adapt).observe(document.body, {childList: true, subtree: true});
  adapt();
})();
