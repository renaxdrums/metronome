// Keep existing select elements and their change handlers; customize their presentation.
(() => {
  const style=document.createElement('style');style.textContent=`
  .numbox-menu{background:#29292f;border-color:#45454e;border-radius:6px;scrollbar-width:thin;scrollbar-color:#00c6d9 #29292f;max-height:220px;}
  .numbox-menu::-webkit-scrollbar{width:5px;}.numbox-menu::-webkit-scrollbar-thumb{background:#00c6d9;border-radius:6px;}.numbox-menu::-webkit-scrollbar-track{background:#29292f;}
  .numbox-option{min-height:var(--compact-option-height,32px);height:var(--compact-option-height,32px);box-sizing:border-box;padding:2px 9px;font-size:12px;line-height:18px;}.numbox-option.active{background:#00c6d922;color:#00c6d9;}
  .compact-select{min-width:0;}.compact-select .numbox-button{width:100%;color:var(--text);font-family:var(--font);font-size:12px;font-weight:600;}
  .numbox-menu.compact-floating{position:fixed;z-index:5000;box-sizing:border-box;box-shadow:0 8px 24px #0007;}
  `;document.head.append(style);
  function enhance(select){
    if(select.closest('.console-arrival-replica')||numboxWidgets.has(select))return;
    const rect=select.getBoundingClientRect();getComputedStyle(select);
    const numeric=/^\d+$/.test(select.options[0]?.textContent.trim()||'');
    enhanceNumboxSelect(select);
    const wrap=select.parentElement,button=wrap.querySelector('.numbox-button');
    if(!numeric||!['activeNumerator','activeDenominator','polyNumerator','polyDenominator'].includes(select.id)){
      wrap.classList.add('compact-select');
      if(select.closest('.training-section')){
        // Supply intrinsic sizes without overriding the training component CSS.
        wrap.style.setProperty('--training-native-width',rect.width?rect.width+'px':'100%');
        button.style.setProperty('--training-native-height',Math.max(30,rect.height||32)+'px');
      }else{
        // The V6 sidebar must not change the preset selector's intrinsic width
        // when the same control returns to a legacy desktop workspace.
        const v6Preset=select.closest('#workspacePresetBar')&&select.closest('.v6-music')&&innerWidth>1100;
        wrap.style.width=v6Preset?'240px':rect.width?rect.width+'px':'100%';
        button.style.height=Math.max(30,rect.height||32)+'px';
      }
      wrap.style.flex='1 1 auto';
    }
    const label=select.getAttribute('aria-label')||document.querySelector('label[for="'+select.id+'"]')?.textContent||select.closest('label')?.firstChild?.textContent||select.id;
    if(label&&!select.hasAttribute('aria-label'))select.setAttribute('aria-label',label.trim());numboxWidgets.get(select)?.sync();button.disabled=select.disabled;
  }
  document.querySelectorAll('select').forEach(enhance);
  const observer=new MutationObserver(records=>{
    const rebuilds=new Set();
    for(const record of records){
      if(record.target.closest?.('.console-arrival-replica'))continue;
      if(record.type==='attributes'){
        if(record.target.tagName!=='SELECT')continue;
        const widget=record.target.parentElement?.querySelector('.numbox-button');
        if(widget&&widget.disabled!==record.target.disabled)widget.disabled=record.target.disabled;
        continue;
      }
      if(record.target.tagName==='SELECT'&&record.target.isConnected)rebuilds.add(record.target);
      for(const node of record.addedNodes){
        if(node.nodeType!==1||!node.isConnected||node.closest('.console-arrival-replica'))continue;
        if(node.matches('select'))enhance(node);
        node.querySelectorAll('select').forEach(enhance);
      }
    }
    // Hundreds of option insertions arrive together when a song is rendered.
    // Rebuild each connected select once, rather than once per option.
    for(const select of rebuilds)numboxWidgets.get(select)?.rebuild();
  });
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  function positionMenu(button){
    const wrap=button.closest('.numbox-custom');
    if(!wrap?.classList.contains('open')||(wrap.classList.contains('sound-bank-cards')&&!wrap.classList.contains('multi-sound-bank')))return;
    const menu=wrap.querySelector('.numbox-menu'),rect=button.getBoundingClientRect(),optionCount=menu.querySelectorAll('.numbox-option').length;
    menu.classList.add('compact-floating');
    if(wrap.classList.contains('multi-sound-bank')){
      // Track cards can sit at any scroll position. Keep the menu in its own
      // top-layer DOM, but size it against the actual viewport on every opening.
      const below=Math.max(0,innerHeight-rect.bottom-8),above=Math.max(0,rect.top-8);
      const down=innerWidth>1100?below>=Math.min(220,above):above<48&&below>above,available=down?below:above;
      const width=Math.min(innerWidth-16,Math.max(rect.width,280));
      const height=Math.min(220,Math.max(0,available-4));
      Object.assign(menu.style,{
        width:width+'px',
        left:Math.max(8,Math.min(rect.left,innerWidth-width-8))+'px',
        top:Math.max(8,down?rect.bottom+4:rect.top-height-4)+'px',
        maxHeight:height+'px',
        overflowY:'auto'
      });
      return;
    }
    // Only the two Citron editors opt into bounded, touch-sized lists. Other
    // controls retain their approved placement, sizing and top-layer behavior.
    const localLimit=parseFloat(getComputedStyle(menu).getPropertyValue('--editor-menu-limit')),bounded=Number.isFinite(localLimit);
    const metric=!!wrap.querySelector(':scope > :is(#activeNumerator,#activeDenominator)');
    const upward=(metric&&innerWidth<=1100)||matchMedia('(max-width:600px), (max-width:1100px) and (max-height:600px) and (pointer:coarse)').matches;
    const below=Math.max(0,innerHeight-rect.bottom-12),above=Math.max(0,rect.top-12),available=upward?above:Math.max(below,above),shortMenu=optionCount<=8;
    menu.style.setProperty('--compact-option-height',bounded?'44px':shortMenu?Math.max(18,Math.min(32,Math.floor((available-8)/Math.max(1,optionCount))))+'px':'32px');
    const originalHeight=Math.min(menu.scrollHeight,shortMenu?available:Math.min(220,available));
    menu.style.width=Math.min(innerWidth-16,Math.max(rect.width,wrap.classList.contains('compact-select')?140:64))+'px';
    const desired=Math.min(menu.scrollHeight,localLimit),down=bounded?(below>=desired||below>=above):(!upward&&innerHeight-rect.bottom-8>=originalHeight);
    const height=bounded?Math.min(desired,down?below:above):originalHeight;
    menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-parseFloat(menu.style.width)-8))+'px';
    menu.style.top=(down?rect.bottom+4:Math.max(8,rect.top-height-4))+'px';
    menu.style.maxHeight=height+'px';
  }
  document.addEventListener('renax-position-numbox',event=>{if(event.detail?.button)positionMenu(event.detail.button);});
  document.addEventListener('click',event=>{const button=event.target.closest('.numbox-button');if(button)setTimeout(()=>positionMenu(button),0);},true);
  // Metric controls are enhanced before this module. Position them in the
  // opening microtask, before active-option scrolling can move their panel.
  const metricWraps=['activeNumerator','activeDenominator'].map(id=>document.getElementById(id)?.closest('.numbox-custom')).filter(Boolean);
  const metricObserver=new MutationObserver(records=>{
    for(const record of records){const button=record.target.querySelector('.numbox-button');if(button)positionMenu(button);}
  });
  for(const wrap of metricWraps)metricObserver.observe(wrap,{attributes:true,attributeFilter:['class']});
  document.addEventListener('scroll',event=>{
    if(event.target.closest?.('.numbox-menu'))return;
    for(const wrap of [...metricWraps,...document.querySelectorAll('.multi-sound-bank.open')]){
      const button=wrap.querySelector('.numbox-button');if(button)positionMenu(button);
    }
  },true);
  window.addEventListener('resize',()=>{
    // The automatic first-gesture fullscreen request may finish after a sound
    // menu has opened. Its resize must not interrupt that keyboard session.
    const keep=document.documentElement.dataset.renaxAutoFullscreenPending==='true'?document.querySelector('.sound-bank-cards.open'):null;
    closeAllNumboxes(keep);
    if(!keep)return;
    const trigger=keep.querySelector('.numbox-button'),menu=keep.querySelector('.numbox-menu');
    if(!trigger?.getClientRects().length||!menu){closeAllNumboxes();return;}
    const focused=document.activeElement;
    if(typeof menu.showPopover==='function'&&!menu.matches(':popover-open')){menu.setAttribute('popover','manual');menu.showPopover();}
    if(focused===document.body||focused===document.documentElement){
      menu.querySelector('.numbox-option.active')?.focus({preventScroll:true});
      if(!menu.contains(document.activeElement))trigger.focus({preventScroll:true});
    }
    positionMenu(trigger);
  });
  const fullscreen=document.createElement('button');fullscreen.type='button';fullscreen.className='index2-header-btn';fullscreen.id='fullscreenBtn';fullscreen.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg>';Object.assign(fullscreen.style,{width:'32px',height:'32px',minHeight:'32px',padding:'0',display:'flex',alignItems:'center',justifyContent:'center'});fullscreen.setAttribute('aria-label','Plein écran');fullscreen.title='Plein écran';document.querySelector('.index2-header-actions').prepend(fullscreen);
  const settings=document.getElementById('index2SettingsBtn');settings.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m10 3-.6 2.4-2 .9-2.2-.7-2 3.4 1.7 1.7v2.6L3.2 15l2 3.4 2.2-.7 2 .9L10 21h4l.6-2.4 2-.9 2.2.7 2-3.4-1.7-1.7v-2.6L20.8 9l-2-3.4-2.2.7-2-.9L14 3Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const iconStyle=document.createElement('style');iconStyle.textContent='header :is(#fullscreenBtn,#index2SettingsBtn,#directAccountBtn){width:32px;height:32px;min-height:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;color:var(--orange);}header :is(#fullscreenBtn,#index2SettingsBtn,#directAccountBtn) svg{width:18px;height:18px;}#directAccountDialog::backdrop{background:rgba(0,0,0,.55);}';document.head.append(iconStyle);
  if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen){fullscreen.hidden=true;fullscreen.style.display='none';return;}
  fullscreen.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{fullscreen.title='Plein écran indisponible dans ce navigateur';}});
  document.addEventListener('fullscreenchange',()=>{const active=!!document.fullscreenElement;fullscreen.setAttribute('aria-label',active?'Quitter le plein écran':'Plein écran');fullscreen.title=active?'Quitter le plein écran':'Plein écran';fullscreen.setAttribute('aria-pressed',String(active));window.dispatchEvent(new Event('resize'));});
})();
