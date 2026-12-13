/* Sound-bank cards: direct press/drag, touch hold, persistent order. */
(()=>{function init(){
 const select=document.getElementById('soundBank'),wrap=select.closest('.numbox-custom');if(!wrap)return false;if(wrap.classList.contains('sound-bank-cards'))return true;
 const list=wrap.querySelector('.numbox-menu'),toggle=wrap.querySelector('.numbox-button'),storageKey='renax.soundBankOrder.v1';
 wrap.classList.add('sound-bank-cards');let drag=null,suppressUntil=0;
 const style=document.createElement('style');style.textContent=`
 .sound-bank-cards:not(.multi-sound-bank){width:100%!important;min-width:0}
 .sound-bank-cards .numbox-menu{position:fixed!important;z-index:10000!important;padding:8px!important;background:#17171d!important;border:1px solid #3d3d47;border-radius:8px;box-shadow:0 12px 30px #0009;overflow:auto!important;overscroll-behavior:contain;box-sizing:border-box}
 .sound-bank-cards:not(.multi-sound-bank) .numbox-menu{max-height:none!important}
 .sound-bank-cards .numbox-option{display:flex!important;align-items:center;gap:12px;width:100%;min-height:44px!important;margin:0 0 6px!important;padding:10px 12px!important;background:#24242c!important;border:1px solid #3b3b45!important;border-radius:7px;color:var(--text)!important;text-align:left;font:600 12px/1.3 var(--font);cursor:grab;touch-action:pan-y;user-select:none}
 .sound-bank-cards .numbox-option:last-child{margin-bottom:0!important}
 .sound-bank-cards .numbox-option:hover{background:#303039!important;border-color:#656570!important}
 .sound-bank-cards .numbox-option.active{background:#303038!important;border-color:var(--orange)!important}
 .sound-bank-cards .numbox-option svg{width:19px;height:19px;flex:0 0 19px;fill:none;stroke:var(--orange);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
 .sound-bank-cards .numbox-option span{pointer-events:none}
 .sound-bank-cards .numbox-option.dragging{opacity:.55;border-color:var(--orange)!important;cursor:grabbing;touch-action:none}
 .sound-bank-cards .numbox-option:focus-visible{outline:2px solid var(--cyan);outline-offset:1px}
 `;document.head.append(style);
 function reorder(keys){const selected=select.value,options=[...select.options];options.sort((a,b)=>{if(a.value==='addLocalSamples')return 1;if(b.value==='addLocalSamples')return -1;const ai=keys.indexOf(a.value),bi=keys.indexOf(b.value);return(ai<0?999:ai)-(bi<0?999:bi)});for(const o of options)select.append(o);select.value=selected;numboxWidgets.get(select)?.rebuild();}
 // Conserver l'ordre validé des huit premiers sons, même si le navigateur a mémorisé un ancien tri.
 // Les autres sons conservent leur ordre personnel éventuel, puis leur ordre existant.
 const approvedOrder=['userMetroclic','userTicking','userDrumsticks','voiceMale','voiceFemale','userElectric','userViii','userWater'];
 let savedOrder=null;
 try{savedOrder=JSON.parse(localStorage.getItem(storageKey)||'null');}catch{}
 reorder(Array.isArray(savedOrder)?[...approvedOrder,...savedOrder.filter(key=>!approvedOrder.includes(key))]:approvedOrder);
 function save(){const visible=[...list.querySelectorAll('.numbox-option')].map(x=>x.dataset.value);let i=0;const keys=[...select.options].map(option=>option.hidden?option.value:visible[i++]);try{localStorage.setItem(storageKey,JSON.stringify(keys));}catch{}reorder(keys);}
 function icon(key){if(key==='addLocalSamples')return '<path d="M12 5v14M5 12h14"/>';if(/tambourine/i.test(key))return '<circle cx="12" cy="12" r="8"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>';if(/hihat/i.test(key))return '<path d="M3 8q9-4 18 0M3 11q9-4 18 0M12 4v17M7 21h10"/>';if(/kick|snare/i.test(key))return '<ellipse cx="12" cy="7" rx="9" ry="4"/><path d="M3 7v10c0 5 18 5 18 0V7M7 11v7M17 11v7"/>';if(/voice/i.test(key))return '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>';if(/water/i.test(key))return '<path d="M12 2C9 7 5 10 5 14a7 7 0 0 0 14 0c0-4-4-7-7-12Z"/>';if(/stick|claves/i.test(key))return '<path d="m4 3 15 17M20 3 5 20M3 4l2-2M19 2l2 2"/>';if(/cowbell|cloche/i.test(key))return '<path d="M8 4h8l4 16H4L8 4ZM5 16h14"/>';if(/triangle/i.test(key))return '<path d="m11 3-9 17h20L13 4M18 13l-5 4"/>';return '<path d="M3 12h3l3-8 6 16 3-8h3"/>';}
 // Arrow navigation in a sound bank changes the selected sound immediately, without closing the list.
 // Alt+Arrow keeps its existing reorder behavior; ordinary numboxes are untouched.
 // One delegated recovery listener, not one document listener per Multi track.
 // A DOM rebuild can leave focus on body while the sound menu remains open.
 // Never take keys away from another focused control or a closed menu.
 const arrowHandlers=new WeakMap();
 document.addEventListener('keydown',event=>{
  if(document.activeElement!==document.body&&document.activeElement!==document.documentElement)return;
  const openMenus=[...document.querySelectorAll('.sound-bank-cards.open')].filter(item=>item.getClientRects().length);
  if(openMenus.length!==1)return;
  const menu=openMenus[0].querySelector('.numbox-menu');
  arrowHandlers.get(menu)?.(event,true);
 },true);
 function enableArrowSelection(menu){
  if(menu.dataset.arrowSoundSelection)return;
  const wrap=menu.closest('.numbox-custom'),field=wrap?.querySelector('select.numbox-native');
  const trigger=wrap?.querySelector('.numbox-button');
  if(!field||!trigger)return;
  menu.dataset.arrowSoundSelection='1';
  const handleArrow=(event,recover=false)=>{
   if(!['ArrowDown','ArrowUp'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
   const focused=document.activeElement;
   if(!recover&&focused!==trigger&&!menu.contains(focused))return;
   if(recover&&!wrap.classList.contains('open'))return;
   const options=[...menu.querySelectorAll('.numbox-option:not(:disabled)')]
     .filter(item=>item.dataset.value!=='addLocalSamples');
   if(!options.length)return;
   // The native selection is authoritative: popover autofocus and rebuilt cards
   // may temporarily focus a different option without changing the selected sound.
   const selectedIndex=options.findIndex(item=>item.dataset.value===field.value);
   const index=selectedIndex<0?(event.key==='ArrowDown'?-1:0):selectedIndex;
   const next=options[(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length];
   event.preventDefault();
   // This bank owns its arrow selection: don't let the generic numbox only move focus.
   event.stopImmediatePropagation();
   if(!wrap.classList.contains('open'))trigger.click();
   // Open the top-layer popover before focusing a card; its observer normally
   // runs in a later microtask and may otherwise override the keyboard focus.
   function focusSelected(currentWrap){
    if(!currentWrap.isConnected||!currentWrap.classList.contains('open'))return;
    const currentMenu=currentWrap.querySelector('.numbox-menu');
    const currentField=currentWrap.querySelector('select.numbox-native');
    if(!currentMenu||!currentField)return;
    if(typeof currentMenu.showPopover==='function'&&!currentMenu.matches(':popover-open')){
     currentMenu.setAttribute('popover','manual');currentMenu.showPopover();
    }
    const card=[...currentMenu.querySelectorAll('.numbox-option:not(:disabled)')].find(item=>item.dataset.value===currentField.value);
    card?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest'});
   }
   const nextValue=next.dataset.value;
   if(field.value===nextValue){focusSelected(wrap);return;}
   const previousValue=field.value;
   field.value=nextValue;
   const trackId=wrap.closest('.multi-track')?.dataset.trackId;
   field.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{previousValue}}));
   if(wrap.isConnected)focusSelected(wrap);
   // Multipiste rebuilds its track on change; keep keyboard focus on the new sound control.
   if(trackId&&!wrap.isConnected){
    // The numbox trigger is added by a MutationObserver after the track rerender.
    queueMicrotask(()=>{
     const current=[...document.querySelectorAll('#multiTracks .multi-track')].find(item=>item.dataset.trackId===trackId);
     const control=current?.querySelector('.multi-bank-row .numbox-button');
     if(!control)return;
     control.click();
     const currentWrap=control.closest('.numbox-custom');
     if(currentWrap)focusSelected(currentWrap);
    });
   }
  };
  // Capture before the shared numbox keyboard handler, leaving its other menus intact.
  arrowHandlers.set(menu,handleArrow);
  menu.addEventListener('keydown',handleArrow,true);
  trigger.addEventListener('keydown',handleArrow,true);
 }
 function decorateList(menu,canReorder=false){enableArrowSelection(menu);for(const item of menu.querySelectorAll('.numbox-option')){if(item.dataset.bankCard)return;item.dataset.bankCard='1';const label=item.textContent;item.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icon(item.dataset.value)+'</svg><span></span>';item.querySelector('span').textContent=label;item.setAttribute('aria-label',label);if(item.dataset.value==='addLocalSamples'){item.title='Choisir des fichiers audio locaux';continue;}if(!canReorder)continue;item.title='Appuyer et glisser pour déplacer · Alt + flèche pour réordonner';
 item.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 item.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={item,id:e.pointerId,x:e.clientX,y:e.clientY,active:false,touch:e.pointerType==='touch',timer:null};if(drag.touch)drag.timer=setTimeout(()=>activate(),260);});
 item.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const dist=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);if(!drag.active){if(drag.touch&&dist>8){clearTimeout(drag.timer);drag=null;return;}if(!drag.touch&&dist>6)activate();}if(!drag?.active)return;e.preventDefault();const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.numbox-option');if(target&&target!==drag.item&&list.contains(target)){const r=target.getBoundingClientRect();list.insertBefore(drag.item,e.clientY<r.top+r.height/2?target:target.nextSibling);}const bounds=list.getBoundingClientRect();if(e.clientY<bounds.top+35)list.scrollTop-=12;else if(e.clientY>bounds.bottom-35)list.scrollTop+=12;});
 item.addEventListener('pointerup',finish);item.addEventListener('pointercancel',()=>finish(null));
 item.addEventListener('keydown',e=>{if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const sibling=e.key==='ArrowUp'?item.previousElementSibling:item.nextElementSibling;if(!sibling)return;const key=item.dataset.value;list.insertBefore(item,e.key==='ArrowUp'?sibling:sibling.nextSibling);save();list.querySelector('[data-value="'+key+'"]')?.focus();});
 }}
 function decorate(){decorateList(list,true);}
 // Track lists reuse the same card styles and icons; their native select owns the sound.
 // Observe DOM additions once, so rerendered/new tracks do not retain per-track observers.
 function decorateMulti(wrap){
  if(!wrap.matches('.multi-bank-row .numbox-custom')||wrap.closest('.console-arrival-replica'))return;
  wrap.classList.add('sound-bank-cards','multi-sound-bank');
  const menu=wrap.querySelector('.numbox-menu');if(menu)decorateList(menu);
 }
 new MutationObserver(records=>{
  const wrappers=new Set();
  for(const record of records){
   const current=record.target.closest?.('.multi-sound-bank');if(current)wrappers.add(current);
   for(const node of record.addedNodes){
    if(node.nodeType!==1||!node.isConnected)continue;
    if(node.matches('.numbox-custom'))wrappers.add(node);
    for(const wrap of node.querySelectorAll('.multi-bank-row .numbox-custom'))wrappers.add(wrap);
   }
  }
  for(const wrap of wrappers)decorateMulti(wrap);
 }).observe(document.body,{childList:true,subtree:true});
 document.querySelectorAll('.multi-bank-row .numbox-custom').forEach(decorateMulti);
 function activate(){if(!drag)return;drag.active=true;drag.item.classList.add('dragging');drag.item.setPointerCapture(drag.id);}
 function finish(event){if(!drag)return;const active=drag.active;clearTimeout(drag.timer);drag.item.classList.remove('dragging');if(drag.item.hasPointerCapture(drag.id))drag.item.releasePointerCapture(drag.id);drag=null;if(active){suppressUntil=Date.now()+400;if(event)save();}}
 function position(){if(!wrap.classList.contains('open'))return;const r=toggle.getBoundingClientRect(),width=Math.min(Math.max(r.width,250),innerWidth-16),below=innerHeight-r.bottom-8,above=r.top-8;const down=innerWidth>1100&&below>=Math.min(300,above),height=Math.min(420,Math.max(80,down?below:above));const wanted={width:width+'px',height:height+'px','max-height':height+'px',left:Math.min(Math.max(8,r.left),innerWidth-width-8)+'px',top:(down?r.bottom+4:r.top-height-4)+'px'};for(const [key,value] of Object.entries(wanted)){const pixel=Math.round(parseFloat(value))+'px';if(list.style.getPropertyValue(key)!==pixel||list.style.getPropertyPriority(key)!=='important')list.style.setProperty(key,pixel,'important');}}
 new MutationObserver(decorate).observe(list,{childList:true});new MutationObserver(position).observe(wrap,{attributes:true,attributeFilter:['class']});new MutationObserver(position).observe(list,{attributes:true,attributeFilter:['style']});window.addEventListener('resize',position);document.addEventListener('scroll',position,true);decorate();
return true;}
if(!init()){const observer=new MutationObserver(()=>{if(init())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});}
})();
