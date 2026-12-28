/* Accessible select presentation. No audio, storage or navigation dependencies. */
(() => {
  'use strict';
  /** @type {WeakMap<HTMLSelectElement, RenaxNumboxWidget>} */
  const widgets = new WeakMap();
  let sequence = 0;

  /** @param {Element} wrap @param {boolean} [restoreFocus] */
  function close(wrap, restoreFocus = false) {
    const menu = wrap.querySelector('.numbox-menu');
    if (
      menu instanceof HTMLElement &&
      typeof menu.hidePopover === 'function' &&
      menu.matches(':popover-open')
    )
      menu.hidePopover();
    wrap.classList.remove('open');
    const trigger = /** @type {HTMLButtonElement | null} */ (wrap.querySelector('.numbox-button'));
    trigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger?.focus();
  }

  /** @param {Element | null} [except] */
  function closeAll(except = null) {
    document.querySelectorAll('.numbox-custom.open').forEach((wrap) => {
      if (wrap !== except) close(wrap);
    });
  }

  /** @param {HTMLSelectElement | null} candidate */
  function enhance(candidate) {
    if (!candidate || widgets.has(candidate)) return;
    const select = candidate;
    const wrap = document.createElement('div');
    wrap.className = 'numbox-custom';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'numbox-button';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const value = document.createElement('span');
    const userValue = !!select.closest('[data-no-translate]');
    if (userValue) value.dataset.noTranslate = '';
    const menu = document.createElement('div');
    menu.className = 'numbox-menu';
    menu.id = 'numbox-options-' + ++sequence;
    menu.setAttribute('role', 'listbox');
    trigger.id = menu.id + '-trigger';
    menu.setAttribute('aria-labelledby', trigger.id);
    trigger.setAttribute('aria-controls', menu.id);
    trigger.append(value);
    select.before(wrap);
    wrap.append(select, trigger, menu);
    select.classList.add('numbox-native');
    select.tabIndex = -1;

    const items = () => [
      .../** @type {NodeListOf<HTMLButtonElement>} */ (
        menu.querySelectorAll('.numbox-option:not(:disabled)')
      ),
    ];
    /** @type {Map<string, HTMLButtonElement[]>} */
    let optionItems = new Map();
    /** @type {HTMLButtonElement[]} */
    let selectedItems = [];
    function sync() {
      value.textContent = select.options[select.selectedIndex]?.textContent || select.value;
      const label =
        select.getAttribute('aria-label') || select.labels?.[0]?.firstChild?.textContent?.trim();
      if (label) trigger.setAttribute('aria-label', label + ' : ' + value.textContent);
      for (const item of selectedItems) {
        item.classList.remove('active');
        item.setAttribute('aria-selected', 'false');
      }
      selectedItems = optionItems.get(select.value) || [];
      for (const item of selectedItems) {
        item.classList.add('active');
        item.setAttribute('aria-selected', 'true');
      }
    }
    /** @type {string | null} */
    let optionSignature = null;
    function rebuild() {
      const signature = JSON.stringify(
        [...select.options].map((option) => [
          option.value,
          option.textContent,
          option.disabled,
          option.hidden,
        ]),
      );
      if (signature === optionSignature) {
        sync();
        return;
      }
      optionSignature = signature;
      optionItems = new Map();
      selectedItems = [];
      const focused = menu.contains(document.activeElement)
        ? /** @type {HTMLButtonElement} */ (document.activeElement).dataset.value
        : null;
      const fragment = document.createDocumentFragment();
      for (const option of select.options) {
        if (option.hidden) continue;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'numbox-option';
        item.dataset.value = option.value;
        item.textContent = option.textContent;
        if (userValue) item.dataset.noTranslate = '';
        item.disabled = option.disabled;
        item.tabIndex = -1;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', 'false');
        const sameValue = optionItems.get(option.value) || [];
        sameValue.push(item);
        optionItems.set(option.value, sameValue);
        item.addEventListener('click', (event) => {
          event.stopPropagation();
          const previousValue = select.value;
          select.value = option.value;
          select.dispatchEvent(
            new CustomEvent('change', { bubbles: true, detail: { previousValue } }),
          );
          sync();
          close(wrap, true);
        });
        fragment.append(item);
      }
      menu.replaceChildren(fragment);
      sync();
      if (focused !== null)
        [.../** @type {HTMLCollectionOf<HTMLButtonElement>} */ (menu.children)]
          .find((item) => item.dataset.value === focused)
          ?.focus({ preventScroll: true });
    }
    function open() {
      select.dispatchEvent(new Event('renax-options-request'));
      closeAll(wrap);
      wrap.classList.add('open');
      document.dispatchEvent(
        new CustomEvent('renax-position-numbox', { detail: { button: trigger } }),
      );
      trigger.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(() =>
        menu.querySelector('.active')?.scrollIntoView({ block: 'nearest' }),
      );
    }
    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      if (wrap.classList.contains('open')) close(wrap);
      else open();
    });
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && wrap.classList.contains('open')) {
        event.preventDefault();
        event.stopPropagation();
        close(wrap, true);
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      // A click also invokes the existing floating-menu placement listener.
      const wasOpen = wrap.classList.contains('open');
      if (!wasOpen) trigger.click();
      const options = items();
      if (!options.length) return;
      const index = options.findIndex((item) => item.dataset.value === select.value);
      const selectedIndex = index < 0 ? 0 : index;
      const target =
        event.key === 'Home'
          ? options[0]
          : event.key === 'End'
            ? options.at(-1)
            : wasOpen && event.key === 'ArrowDown'
              ? options[(selectedIndex + 1) % options.length]
              : wasOpen && event.key === 'ArrowUp'
                ? options[(selectedIndex - 1 + options.length) % options.length]
                : options[selectedIndex];
      target?.focus();
      target?.scrollIntoView({ block: 'nearest' });
    });
    let search = '';
    /** @type {number | undefined} */ let searchTimer;
    menu.addEventListener('keydown', (event) => {
      event.stopPropagation();
      // The bank-card Alt+Arrow handler already used this key to reorder the card.
      // Do not move focus a second time after that handler rebuilt the list.
      if (event.defaultPrevented) return;
      const options = items();
      if (!options.length) return;
      const index = options.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
      if (event.key === 'Tab') {
        close(wrap);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        close(wrap, true);
        return;
      }
      if (['Enter', ' '].includes(event.key)) {
        event.preventDefault();
        /** @type {HTMLElement | null} */ (document.activeElement)?.click();
        return;
      }
      let next;
      if (event.key === 'Home') next = options[0];
      if (event.key === 'End') next = options.at(-1);
      if (event.key === 'ArrowDown') next = options[(index + 1) % options.length];
      if (event.key === 'ArrowUp') next = options[(index - 1 + options.length) % options.length];
      if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
        clearTimeout(searchTimer);
        search += event.key.toLocaleLowerCase();
        searchTimer = setTimeout(() => {
          search = '';
        }, 600);
        next = options.find((item) =>
          /** @type {string} */ (item.textContent).trim().toLocaleLowerCase().startsWith(search),
        );
      }
      if (next) {
        event.preventDefault();
        next.focus();
        next.scrollIntoView({ block: 'nearest' });
      }
    });
    select.addEventListener('change', sync);
    widgets.set(select, { sync, rebuild });
    rebuild();
  }
  document.addEventListener('click', () => closeAll());

  // Keep menus in their original DOM/theme while painting them in the browser's
  // top layer. A future stacking context, transform or clipping ancestor must
  // never put an open numbox behind navigation. Includes virtual training menus.
  const foreground = new MutationObserver((records) => {
    for (const record of records) {
      const wrap = record.target;
      if (!(wrap instanceof HTMLElement) || !wrap.classList.contains('numbox-custom')) continue;
      const menu = wrap.querySelector('.numbox-menu');
      if (!(menu instanceof HTMLElement) || typeof menu.showPopover !== 'function') continue;
      if (wrap.classList.contains('open') && wrap.isConnected) {
        menu.setAttribute('popover', 'manual');
        if (!menu.matches(':popover-open')) menu.showPopover();
      } else if (menu.matches(':popover-open')) {
        menu.hidePopover();
      }
    }
  });
  foreground.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  window.RENAX_NUMBOX = Object.freeze({ widgets, enhance, closeAll });
})();
