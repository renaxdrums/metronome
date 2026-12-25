(()=>{
/* Factory presets: independent copies, installed only on a fresh preset library. */
const renaxDemoState = (kind, variant=1) => {
 const simple=(numerator,denominator,states)=>({numerator,denominator,tempo:120,beatSubdivisions:states.map(beat=>beat.length),beatStates:states});
 const plain=(numerator,denominator)=>simple(numerator,denominator,Array.from({length:numerator},()=>[1]));
 let models;
 if(kind==='sequence')models=[plain(4,4),plain(5,8)];
 else if(kind==='polyrhythm'){
  const m=createPolyMeasure(5,4,120);m.polyVoiceCount=3;ensurePolyStates(m);m.polyVoices[2].count=3;ensurePolyStates(m);models=[m];
 }else models=[simple(4,4,variant===2?[[1,1],[1,0,3,3],[1,2,0,3],[1,1,3,0]]:[[1,1],[1,0,1,1],[1,1,0,1],[1,1,0,0]])];
 return {measures:models,index:0,bank:'userMetroclic',silent:false,click:3,quiet:1};
};
/* Workspace presentation: original musical controls and engines are reused. */
(()=>{
 const nativeMode=document.getElementById('modeSwitch'),songTabs=document.querySelector('.song-tabs'),multiTabs=document.querySelector('.multi-mode-tabs'),visu=document.querySelector('.panel-visu'),footer=document.querySelector('footer'),params=document.querySelector('.panel-params'),trainHost=document.getElementById('mobileTrainingHost'),_seqPanel=document.querySelector('.panel-seq');
 const desktop=matchMedia('(min-width:1101px)'),shortLandscape=matchMedia('(orientation:landscape) and (max-width:1100px) and (max-height:600px)');
 const controls=document.createElement('details');controls.id='workspaceControls';controls.hidden=true;controls.inert=true;
 controls.innerHTML='<summary>Réglages musicaux</summary><div class="workspace-controls-grid"></div>';
 controls.querySelector('div').append(...params.querySelectorAll(':scope > .control-group'));
 visu.querySelector('.visu-toolbar').after(controls);
 const musicGroups=[...controls.querySelector('.workspace-controls-grid').children];musicGroups.forEach((g,i)=>{g.classList.add('workspace-control-group');if(i===0)g.classList.add('workspace-tempo-group');});

 const timerGroup=document.createElement('div');timerGroup.id='workspaceTimer';timerGroup.setAttribute('role','timer');timerGroup.setAttribute('aria-labelledby','workspaceTimerLabel');timerGroup.innerHTML='<span id="workspaceTimerLabel" class="workspace-timer-label"><svg class="orange-ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="13" r="8"/><path d="M9 2h6M12 5V2M12 9v4l3 2"/></svg>Chronomètre</span>';const timer=document.getElementById('trainTimer');timer.before(timerGroup);timerGroup.append(timer);
 const tempoShortcut=document.createElement('button');tempoShortcut.id='workspaceTempoShortcut';tempoShortcut.type='button';tempoShortcut.hidden=true;
 tempoShortcut.setAttribute('aria-controls','workspaceControls');tempoShortcut.innerHTML='<strong></strong><span> BPM</span>';
 timerGroup.before(tempoShortcut);
 function syncTempoShortcut(){
  const value=bpmDisplay.textContent.match(/\d+/)?.[0]||String(bpmSlider.value);
  const number=tempoShortcut.querySelector('strong');if(number.textContent!==value)number.textContent=value;
  tempoShortcut.setAttribute('aria-label','Ouvrir les réglages musicaux, tempo '+value+' BPM');
  // The shared tempo controls are always directly accessible.
  tempoShortcut.hidden=true;
 }
 tempoShortcut.addEventListener('click',()=>{controls.open=true;syncTempoShortcut();document.getElementById('tempoFader')?.focus({preventScroll:true});controls.scrollIntoView({block:'nearest',behavior:'smooth'});});
 new MutationObserver(syncTempoShortcut).observe(bpmDisplay,{childList:true,subtree:true,characterData:true});
 bpmSlider.addEventListener('input',syncTempoShortcut);

 const silent=document.querySelector('.silent-section'),silentHome=document.createComment('silent-controls-home');silent.before(silentHome);
 const silentCollapse=document.createElement('button');silentCollapse.type='button';silentCollapse.className='silent-collapse';silentCollapse.textContent='Mesures vides';silentCollapse.setAttribute('aria-expanded','false');silentCollapse.setAttribute('aria-controls','silentSettings');silent.querySelector('.silent-head').prepend(silentCollapse);
 silentCollapse.onclick=()=>{const expanded=silent.classList.toggle('is-expanded');silentCollapse.setAttribute('aria-expanded',String(expanded));};
 const nav=document.getElementById('workspaceNav');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Espaces de travail');
 const items=[...nav.querySelectorAll('[data-workspace]')].map(button=>button.dataset.workspace);
 let page='metronome',changing=false;
 // Presentation mode only: never rebuild a musical model when switching.
 let experience='pro';
 try{if(localStorage.getItem('renax.experience.v1')==='essential')experience='essential';}catch{}
 document.body.dataset.experience=experience;
 // Each native workspace owns its musical model. The audio scheduler is reused.
 const musicalStates=new Map();
 const nativeWorkspaces=new Set(['metronome','training','sequence']);
 const initialBank=currentBank;
 function captureMusic(){return {measures:window.RENAX_SONGS?.loaded?.previous||metronomeMeasures,index:activeMeasureIndex,bank:currentBank,silent:silentModeEnabled,click:clickMeasures,quiet:silentMeasures};}
 musicalStates.set('metronome',captureMusic());
 function restoreMusic(workspace){
  let state=musicalStates.get(workspace);
  if(!state){
   if(workspace==='sequence'){
    try{
     const raw=localStorage.getItem('renax.workspacePresets.v1');
     // Do not change the first view of an existing personal preset library.
     if(raw===null||JSON.parse(raw)?.selected?.sequence==='renax-demo-sequence-v1'){
      const stored=raw&&JSON.parse(raw).libraries?.sequence?.find(p=>p.id==='renax-demo-sequence-v1');
      if(!raw)state=renaxDemoState('sequence');
      else if(stored){
       const candidate=stored.state;
       if(candidate&&Array.isArray(candidate.measures)&&candidate.measures.length>=1&&candidate.measures.length<=8&&
        Number.isInteger(candidate.index)&&candidate.index>=0&&candidate.index<candidate.measures.length&&SOUND_BANKS[candidate.bank]&&
        candidate.measures.every(m=>m&&Number.isInteger(m.numerator)&&m.numerator>=1&&m.numerator<=20&&[2,4,8,16,32].includes(m.denominator)&&Number.isFinite(m.tempo)&&m.tempo>=2&&m.tempo<=999&&Array.isArray(m.beatSubdivisions)&&m.beatSubdivisions.length===m.numerator&&Array.isArray(m.beatStates)&&m.beatStates.length===m.numerator&&m.beatSubdivisions.every((n,b)=>allowedSubdivisions(m.denominator).includes(n)&&Array.isArray(m.beatStates[b])&&m.beatStates[b].length===n&&m.beatStates[b].every(v=>[0,1,2,3].includes(v)))))
        state=JSON.parse(JSON.stringify(candidate));
      }
     }
    }catch{state=null;}
   }
   if(!state){const m=createMeasure(4,4,120);m.beatSubdivisions=[1,1,1,1];m.beatStates=[[1],[1],[1],[1]];state={measures:[m],index:0,bank:initialBank,silent:false,click:3,quiet:1};}
   musicalStates.set(workspace,state);
  }
  metronomeMeasures=state.measures;measures=metronomeMeasures;activeMeasureIndex=Math.max(0,Math.min(state.index,measures.length-1));playingMeasureIndex=activeMeasureIndex;currentStepInMeasure=0;
  currentBank=state.bank;soundBankSel.value=currentBank;syncNumbox(soundBankSel);
  clickMeasures=state.click;silentMeasures=state.quiet;clickMeasureCountSel.value=String(clickMeasures);silentMeasureCountSel.value=String(silentMeasures);syncNumbox(clickMeasureCountSel);syncNumbox(silentMeasureCountSel);setSilentMode(state.silent);
  measureCountSel.value=String(measures.length);closeBeatEditor();renderSequencerList();renderActiveMeasure();refreshMeasurePreviews();resetCustomizationTimer();
 }

 // One training transport, exposed in the appropriate view on each screen.
 const trainingButtonHome=document.createComment('training-button-home');trainBtn.before(trainingButtonHome);
 const trainingVisualButton=document.createElement('button');trainingVisualButton.id='trainingVisualBtn';trainingVisualButton.type='button';trainingVisualButton.className='btn btn-primary';
 playBtn.after(trainingVisualButton);trainingVisualButton.onclick=()=>trainBtn.click();
 function syncTrainingTransport(){const label=trainBtn.querySelector('.train-label-full').textContent; if(trainingVisualButton.textContent!==label)trainingVisualButton.textContent=label;trainingVisualButton.disabled=trainBtn.disabled;trainingVisualButton.setAttribute('aria-pressed',trainBtn.getAttribute('aria-pressed')||'false');trainingVisualButton.classList.toggle('active',trainBtn.classList.contains('active'));trainingVisualButton.title=trainBtn.title;}
 new MutationObserver(syncTrainingTransport).observe(trainBtn,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['disabled','aria-pressed','class','title']});syncTrainingTransport();
 playBtn.addEventListener('click',event=>{if(page!=='training')return;event.preventDefault();event.stopImmediatePropagation();trainBtn.click();},true);
 window.addEventListener('keydown',event=>{if(page!=='training'||event.code!=='Space'||isEditingField())return;event.preventDefault();event.stopImmediatePropagation();trainBtn.click();},true);
 const trainingTransportStyle=document.createElement('style');trainingTransportStyle.textContent=`
 #trainingVisualBtn{display:none!important}
 body[data-workspace=training] #playBtn{display:none!important}
 `;document.head.append(trainingTransportStyle);

 const buttons=new Map();

 // One composition, every workspace. Rehome native nodes once; no workspace-specific
 // transport or deck, no copies of controls or handlers. The context panel alone changes.
 const legacyToolbar=visu.querySelector('.visu-toolbar');
 const dialWrapper=visu.querySelector('.sequencer-wrapper'),measureInfo=legacyToolbar.querySelector('.visu-measure-info');
 const make=(className)=>{const element=document.createElement('div');element.className=className;return element;};
 const appendOnce=(parent,node)=>{if(node&&node.parentNode!==parent)parent.append(node);};
 const studioDeck=legacyToolbar;studioDeck.className='studio-deck';studioDeck.setAttribute('aria-label','Commandes musicales');
 const studioTransport=make('studio-transport'),studioOptions=make('studio-options'),stageHead=make('studio-stage-head'),studioWorkbar=make('studio-workbar');
 const signatureLabel=document.createElement('span');signatureLabel.className='studio-metric-label';signatureLabel.textContent='Signature';
 measureInfo.classList.add('studio-metric');
 measureInfo.prepend(signatureLabel);
 // A measure readout belongs to the instrument, not to the app navigation.
 // Reuse the original view and edit tools; the notation editor stays in the dial wrapper.
 stageHead.append(document.getElementById('scoreViewSwitch'),document.getElementById('activeMeasureLabel'),dialWrapper.querySelector('.reset-undo-tools'));
 visu.insertBefore(stageHead,dialWrapper);
 studioDeck.prepend(musicGroups[0]);studioDeck.append(musicGroups[1]);
 // Keep the original Tap Tempo button and handler; only its position changes on PC.
 const tapControl=document.getElementById('tapBtn');
 function placeTapControl(){
  const target=desktop.matches?studioDeck:musicGroups[0];
  if(tapControl.parentNode===target)return;
  const focused=document.activeElement===tapControl;
  target.append(tapControl);
  if(focused)tapControl.focus({preventScroll:true});
 }
 placeTapControl();desktop.addEventListener('change',placeTapControl);
 params.append(musicGroups[2]);
 controls.open=false;
 controls.querySelector('summary').textContent='Réglages musicaux';
 studioOptions.append(controls);footer.before(studioOptions);
 const heading=document.querySelector('header .header-center h2');
 heading.id='studioWorkspaceTitle';
 // Restore the original two-tone title using the native, theme-aware accent.
 const titleSplits={
  metronome:5,polyrhythm:4,training:{fr:8,en:4,es:7,de:5,it:6},
  sequence:{fr:6,en:6,es:6,de:5,it:6},multi:{fr:5,en:5,es:5,de:4,it:5},tracks:3
 };
 function renderStudioTitle(value,workspace){
  const lang=window.RENAX_I18N?.language||'fr',rule=titleSplits[workspace];
  const length=typeof rule==='number'?rule:rule?.[lang]??Math.ceil(value.length/2);
  const split=Math.min(value.length-1,Math.max(1,length)),tail=value.slice(split);
  if(heading.textContent===value&&heading.querySelector('.title-orange')?.textContent===tail)return;
  const accent=document.createElement('span');accent.className='title-orange';accent.textContent=tail;
  heading.replaceChildren(document.createTextNode(value.slice(0,split)),accent);
 }
 renderStudioTitle('Métronome','metronome');
 // Track library can have no playable item. Keep the transport in place with a
 // real route to the playlist instead of displaying a broken/empty Play button.
 const chooseTrack=document.createElement('button');chooseTrack.id='studioChooseTrack';chooseTrack.type='button';chooseTrack.className='btn';chooseTrack.textContent='Choisir un track';chooseTrack.hidden=true;
 chooseTrack.addEventListener('click',()=>{if(page==='tracks'){if(!desktop.matches)switchTab('seq');else document.getElementById('songsRoot')?.scrollIntoView({block:'nearest'});}});
 const syncTrackAction=()=>{chooseTrack.hidden=page!=='tracks'||!playBtn.hidden;};
 new MutationObserver(syncTrackAction).observe(playBtn,{attributes:true,attributeFilter:['hidden']});
 document.body.dataset.studio='unified';
 // Split only the five dual-panel desktop workspaces. Keep their original CSS
 // proportions until an explicit resize, and remember edits per tab in this session.
 const splitGrid=visu.parentElement,splitMedia=matchMedia('(min-width:1101px) and (any-pointer:fine)');
 const splitSizes=new Map(),splitter=make('studio-splitter');
 splitter.hidden=true;splitter.tabIndex=0;
 splitter.setAttribute('role','separator');
 splitter.setAttribute('aria-orientation','vertical');
 splitter.setAttribute('aria-label','Redimensionner les panneaux');
 splitter.title='Glisser pour redimensionner · double-clic pour réinitialiser';
 visu.id=visu.id||'studioVisualizer';splitter.setAttribute('aria-controls',visu.id);
 splitGrid.append(splitter);
 let splitWorkspace=null,splitWidth=0,splitDrag=null,splitFrame=0;
 const splitEnabled=()=>splitMedia.matches&&items.includes(page)&&page!=='metronome';
 const splitBounds=()=>{
  const width=splitGrid.clientWidth-(parseFloat(getComputedStyle(splitGrid).columnGap)||0);
  // The full-size sequence card has a wider fixed tempo/action row on PC.
  const sideMin=page==='sequence'&&innerWidth>1250?420:360;
  return {width,min:Math.min(320,width*.45),max:width-Math.min(sideMin,width*.45)};
 };
 function splitValue(bounds,left){
  const percent=value=>String(Math.round(value/bounds.width*100));
  splitter.setAttribute('aria-valuemin',percent(bounds.min));
  splitter.setAttribute('aria-valuemax',percent(bounds.max));
  splitter.setAttribute('aria-valuenow',percent(left));
 }
 function applySplit(ratio,bounds){
  if(ratio===undefined){
   splitGrid.style.removeProperty('--studio-columns');
   splitValue(bounds,visu.getBoundingClientRect().width);
   return;
  }
  const left=Math.round(Math.max(bounds.min,Math.min(bounds.max,ratio*bounds.width)));
  // Fractional tracks keep the original gap and scale with the window.
  splitGrid.style.setProperty('--studio-columns','minmax(0,'+left+'fr) minmax(0,'+(bounds.width-left)+'fr)');
  splitValue(bounds,left);
 }
 function endSplitDrag(cancel=false){
  if(!splitDrag)return;
  const drag=splitDrag;splitDrag=null;
  if(splitFrame){cancelAnimationFrame(splitFrame);splitFrame=0;}
  if(cancel){
   if(drag.original===undefined)splitSizes.delete(drag.workspace);
   else splitSizes.set(drag.workspace,drag.original);
   if(splitEnabled()&&page===drag.workspace)applySplit(drag.original,splitBounds());
  }
  splitGrid.removeAttribute('data-studio-resizing');
  if(splitter.hasPointerCapture(drag.id))splitter.releasePointerCapture(drag.id);
 }
 function syncSplitter(){
  const next=splitEnabled()?page:null,width=splitGrid.clientWidth;
  if(next===splitWorkspace&&width===splitWidth)return;
  if(splitDrag)endSplitDrag(true);
  splitWorkspace=next;splitWidth=width;splitter.hidden=next===null;
  if(!next){splitGrid.style.removeProperty('--studio-columns');return;}
  if(width>0)applySplit(splitSizes.get(next),splitBounds());
 }
 function setSplitLeft(left,bounds){
  const ratio=Math.max(bounds.min,Math.min(bounds.max,left))/bounds.width;
  splitSizes.set(page,ratio);applySplit(ratio,bounds);
 }
 function updateSplitDrag(){
  splitFrame=0;
  if(!splitDrag||!splitEnabled()||splitDrag.workspace!==page)return;
  const drag=splitDrag,delta=drag.x-drag.startX;
  if(!drag.moved&&Math.abs(delta)<2)return;
  drag.moved=true;setSplitLeft(drag.startLeft+delta,drag.bounds);
 }
 splitter.addEventListener('pointerdown',event=>{
  if(!splitEnabled()||event.pointerType!=='mouse'||event.button!==0||splitDrag)return;
  const bounds=splitBounds();if(bounds.width<=0)return;
  event.preventDefault();splitter.focus({preventScroll:true});
  splitDrag={id:event.pointerId,workspace:page,startX:event.clientX,x:event.clientX,startLeft:visu.getBoundingClientRect().width,bounds,original:splitSizes.get(page),moved:false};
  splitter.setPointerCapture(event.pointerId);splitGrid.dataset.studioResizing='';
 });
 splitter.addEventListener('pointermove',event=>{
  if(splitDrag?.id!==event.pointerId)return;
  splitDrag.x=event.clientX;
  if(!splitFrame)splitFrame=requestAnimationFrame(updateSplitDrag);
 });
 splitter.addEventListener('pointerup',event=>{
  if(splitDrag?.id!==event.pointerId)return;
  splitDrag.x=event.clientX;
  if(splitFrame)cancelAnimationFrame(splitFrame);
  updateSplitDrag();endSplitDrag();
 });
 splitter.addEventListener('pointercancel',event=>{if(splitDrag?.id===event.pointerId)endSplitDrag(true);});
 splitter.addEventListener('lostpointercapture',event=>{if(splitDrag?.id===event.pointerId)endSplitDrag(true);});
 function resetSplit(){
  if(!splitEnabled())return;
  splitSizes.delete(page);applySplit(undefined,splitBounds());
 }
 splitter.addEventListener('dblclick',event=>{event.preventDefault();resetSplit();});
 splitter.addEventListener('keydown',event=>{
  if(!splitEnabled()||!['ArrowLeft','ArrowRight','Home','End','Enter','Escape'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  if(event.key==='Escape'){endSplitDrag(true);return;}
  if(event.key==='Enter'){resetSplit();return;}
  const bounds=splitBounds(),step=event.shiftKey?80:24;
  if(bounds.width<=0)return;
  const left=visu.getBoundingClientRect().width;
  setSplitLeft(event.key==='Home'?bounds.min:event.key==='End'?bounds.max:left+(event.key==='ArrowLeft'?-step:step),bounds);
 });
 splitMedia.addEventListener('change',syncSplitter);
 new ResizeObserver(syncSplitter).observe(splitGrid);

 // Keep the labels and disclosed settings stable per workspace, without changing its model.
 const controlOpenByWorkspace=new Map();let shownWorkspace=null,wasDesktop=desktop.matches;
 function rememberControls(){if(shownWorkspace!==null)controlOpenByWorkspace.set(shownWorkspace,controls.open);}
 function restoreControls(workspace){shownWorkspace=workspace;controls.open=false;}
 let titleQueued=false;
 function syncStudioTitle(){
  if(titleQueued)return;titleQueued=true;
  queueMicrotask(()=>{titleQueued=false;
   const label=nav.querySelector('[aria-selected="true"] span');
   if(document.documentElement.dataset.tool!=='tuner'&&label)renderStudioTitle(label.textContent,label.closest('[data-workspace]').dataset.workspace);
   const caption=document.body.dataset.workspace==='polyrhythm'?'Voies':'Signature';const translated=window.RENAX_I18N?.t(caption)??caption;
   if(signatureLabel.textContent!==translated)signatureLabel.textContent=translated;
  });
 }
 new MutationObserver(syncStudioTitle).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-selected']});
 window.addEventListener('renax-language-changed',()=>requestAnimationFrame(syncStudioTitle));
 const consoleActive=()=>true;
 for(const id of items){const b=nav.querySelector('[data-workspace="'+id+'"]');b.onclick=()=>go(id);buttons.set(id,b);}
 // One-action Essential / Pro switch: compact in the existing header.
 const experienceSwitch=document.createElement('div');experienceSwitch.id='experienceSwitch';
 const experienceToggle=document.createElement('button');experienceToggle.id='experienceToggle';experienceToggle.type='button';
 experienceToggle.setAttribute('role','switch');
 experienceToggle.setAttribute('aria-label','Mode Pro (désactivé : Essential, activé : Pro)');
 experienceToggle.setAttribute('aria-checked',String(experience==='pro'));
 experienceToggle.innerHTML='<span class="experience-thumb" aria-hidden="true"></span><span class="experience-label experience-label--essential" aria-hidden="true">Essential</span><span class="experience-label experience-label--pro" aria-hidden="true">Pro</span>';
 experienceToggle.addEventListener('click',()=>setExperience(experience==='pro'?'essential':'pro'));
 experienceSwitch.dataset.experience=experience;
 experienceSwitch.append(experienceToggle);
 document.querySelector('.index2-header-actions').prepend(experienceSwitch);
 const experienceStyle=document.createElement('style');
 experienceStyle.textContent=`
 #experienceSwitch{display:inline-flex;flex:none;align-items:center;box-sizing:border-box}
 #experienceToggle{position:relative;isolation:isolate;display:grid;grid-template-columns:64px 38px;align-items:center;width:108px;height:36px;padding:3px;border:1px solid var(--border,#40404a);border-radius:999px;background:color-mix(in srgb,var(--text) 5%,var(--panel,#20212a));font:600 10.5px/1.2 var(--font);letter-spacing:-.01em;cursor:pointer;white-space:nowrap;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
 #experienceToggle .experience-thumb{position:absolute;z-index:0;top:3px;bottom:3px;left:3px;width:64px;border-radius:999px;background:var(--cyan);box-shadow:0 1px 5px #0004;transition:left 180ms ease,width 180ms ease}
 #experienceSwitch[data-experience=pro] .experience-thumb{left:67px;width:37px}
 #experienceToggle .experience-label{position:relative;z-index:1;text-align:center;color:var(--text-muted,var(--muted));transition:color 150ms ease;pointer-events:none}
 #experienceSwitch[data-experience=essential] .experience-label--essential,#experienceSwitch[data-experience=pro] .experience-label--pro{color:#17171b}
  html#renaxApp[data-theme=light] #experienceSwitch :is(.experience-label--essential,.experience-label--pro){color:var(--text-muted,var(--muted))}
  html#renaxApp[data-theme=light] #experienceSwitch[data-experience=essential] .experience-label--essential,html#renaxApp[data-theme=light] #experienceSwitch[data-experience=pro] .experience-label--pro{color:#fff}
 #experienceToggle:focus-visible{outline:2px solid var(--cyan);outline-offset:3px}
 @media(prefers-reduced-motion:reduce){#experienceToggle .experience-thumb,#experienceToggle .experience-label{transition:none}}
 body[data-experience=essential] #workspaceNav,
 body[data-experience=essential] #mobileTabs [data-tab=seq],
 body[data-experience=essential] #mobileTabs [data-tab=training],
 body[data-experience=essential] #modeSwitch [data-mode=polyrhythm]{display:none!important}
 `;
 document.head.append(experienceStyle);
 function setExperience(next){
  if(!['essential','pro'].includes(next))return;
  // Switching does not stop or restart metronome playback.
  if(next==='essential'&&page!=='metronome')go('metronome',true);
  if(next!==experience)rememberControls();
  experience=next;document.body.dataset.experience=experience;
  experienceSwitch.dataset.experience=experience;
  experienceToggle.setAttribute('aria-checked',String(experience==='pro'));
  try{localStorage.setItem('renax.experience.v1',experience);}catch{}
  if(page==='metronome')restoreControls(page);
  place();
 }

 nav.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const list=[...buttons.values()],i=list.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?list.length-1:(i+(event.key==='ArrowRight'?1:-1)+list.length)%list.length;list[next].click();list[next].focus();});
 const mobileViews=document.createElement('div');mobileViews.id='workspaceMobileViews';mobileViews.setAttribute('role','group');mobileViews.setAttribute('aria-label','Vue de travail');
 mobileViews.innerHTML='<button type="button" data-pane="visu">Visualisation</button><button type="button" data-pane="seq">Mesures</button>';nav.after(studioDeck);studioDeck.after(studioWorkbar);studioWorkbar.append(mobileViews);
 const nativeSwitchTab=switchTab;
 switchTab=function(name){nativeSwitchTab(name);document.body.dataset.mobilePane=name==='params'?'visu':name;if(name==='params'){visu.classList.add('mobile-active');}for(const b of mobileViews.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.pane===document.body.dataset.mobilePane));place();};
 for(const b of mobileViews.querySelectorAll('button'))b.onclick=()=>switchTab(b.dataset.pane);
 const countRow=document.getElementById('measureCount').closest('.seq-count-row');countRow.classList.add('sequence-count-row');
 const add=document.createElement('button');add.id='sequenceAddMeasure';add.type='button';add.className='multi-add sequence-add';add.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Nouvelle mesure</span>';countRow.before(add);
 // Transport choice belongs to Sequencer only; the established loop remains the default.
 const sequenceModeKey='renax.sequencePlaybackMode.v1';
 let sequencePlaybackMode='loop';
 try{if(localStorage.getItem(sequenceModeKey)==='once')sequencePlaybackMode='once';}catch{}
 // A single accessible loop icon: pressed repeats, unpressed plays once.
 const sequenceModeButton=document.createElement('button');
 sequenceModeButton.id='sequencePlaybackMode';
 sequenceModeButton.type='button';
 sequenceModeButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3l4 4-4 4M3 11V9a2 2 0 0 1 2-2h16M7 21l-4-4 4-4M21 13v2a2 2 0 0 1-2 2H3"/></svg>';
 countRow.parentElement.querySelector('.panel-title').append(sequenceModeButton);
 sequenceModeButton.addEventListener('click',()=>{
  if(playbackStarting||isPlaying)return;
  sequencePlaybackMode=sequencePlaybackMode==='loop'?'once':'loop';
  try{localStorage.setItem(sequenceModeKey,sequencePlaybackMode);}catch{}
  syncSequenceMode();
 });
 window.RENAX_SEQUENCE_TRANSPORT=Object.freeze({get mode(){return sequencePlaybackMode;},sync:syncSequenceMode});
 function syncSequenceMode(){
  const looping=sequencePlaybackMode==='loop';
  sequenceModeButton.setAttribute('aria-pressed',String(looping));
  const hint=looping?'Boucle activée : cliquer pour lire une seule fois':'Boucle désactivée : lecture seule, arrêt après la dernière mesure';
  sequenceModeButton.setAttribute('aria-label',hint);
  sequenceModeButton.title=hint;
  sequenceModeButton.disabled=playbackStarting||isPlaying;
 }
 function syncAdd(){add.disabled=playbackStarting||measures.length>=8;syncSequenceMode();}
 add.onclick=()=>{if(playbackStarting||!['metronome','polyrhythm'].includes(appMode)||window.RENAX_MULTI?.active||measures.length>=8)return;stopMetronome();measureCountSel.value=String(measures.length+1);measureCountSel.dispatchEvent(new Event('change',{bubbles:true}));activeMeasureIndex=measures.length-1;renderSequencerList();renderActiveMeasure();syncAdd();};
 measureCountSel.addEventListener('change',syncAdd);new MutationObserver(syncAdd).observe(playBtn,{attributes:true,attributeFilter:['disabled','class']});syncAdd();
 function place(){
  const group=document.querySelector('.visu-bottom');
  if(trainingSection&&trainingSection.parentNode!==trainHost)trainHost.append(trainingSection);
  // One, and only one, accessible start/stop transport regardless of pane.
  if(page==='training'){if(trainBtn.parentNode!==playBtn.parentNode)playBtn.after(trainBtn);}
  else if(trainBtn.previousSibling!==trainingButtonHome)trainingButtonHome.after(trainBtn);
  syncTrainingTransport();
  if(group){
   appendOnce(studioTransport,group);
   // Place the original live readout in the circular metronome, not a second counter.
   // Return it to the transport whenever the notation or another workspace is shown.
   const circularTimer=page==='metronome'&&!visu.classList.contains('score-view')&&(desktop.matches||document.body.dataset.mobilePane==='visu');
   appendOnce(circularTimer?visu:studioTransport,timerGroup);
   appendOnce(playBtn.parentNode,chooseTrack);
   if(studioTransport.parentNode!==footer)footer.insertBefore(studioTransport,footer.querySelector('.footer-right'));
  }
  if(stageHead.parentNode!==visu)visu.insertBefore(stageHead,dialWrapper);
  if(studioOptions.nextElementSibling!==footer)footer.before(studioOptions);
  syncTempoShortcut();syncStudioTitle();syncTrackAction();
  // Empty measures belong only to Sequencer, never to Training.
  if(silent.parentNode!==silentHome.parentNode)silentHome.after(silent);
  silent.hidden=page!=='sequence';
 }
 function sync(){if(changing)return;if(page!=='audio-lab'){if(window.RENAX_MULTI?.active)page='multi';else if(!document.getElementById('songsRoot').hidden)page='tracks';else if(appMode==='polyrhythm')page='polyrhythm';else if(!['metronome','sequence','training'].includes(page))page='sequence';}document.body.dataset.workspace=page;syncSplitter();
  const viewButton=mobileViews.querySelector('button:last-child');viewButton.dataset.pane=page==='training'?'training':'seq';const viewSource=page==='training'?'Paramètres':page==='multi'?'Pistes':page==='tracks'?'Playlist':'Mesures';const viewLabel=window.RENAX_I18N?.t(viewSource)??viewSource;if(viewButton.textContent!==viewLabel)viewButton.textContent=viewLabel;for(const b of mobileViews.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.pane===document.body.dataset.mobilePane));
  for(const [id,b] of buttons){const selected=id===page;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;}try{localStorage.setItem('renax.workspace.v1',page);}catch{}place();syncAdd();
 }
 function go(next,experienceTransition=false){if(!buttons.has(next)||experience==='essential'&&next!=='metronome'&&!experienceTransition)return;if(next===page&&shownWorkspace!==null){if(!desktop.matches&&document.body.dataset.mobilePane!=='visu')switchTab('visu');return;}rememberControls();window.RENAX_EDIT_HISTORY?.leaveWorkspace();stopMetronome();endTraining();if(nativeWorkspaces.has(page)&&!window.RENAX_MULTI?.active&&document.getElementById('songsRoot').hidden)musicalStates.set(page,captureMusic());changing=true;try{
  if(next==='tracks'){if(appMode!=='metronome')nativeMode.querySelector('[data-mode="metronome"]').click();songTabs.querySelector('[data-pane="songs"]').click();}
  else{if(window.RENAX_MULTI?.active&&next!=='multi')multiTabs.querySelector('button:first-child').click();
   if(!document.getElementById('songsRoot').hidden)songTabs.querySelector('[data-pane="sequence"]').click();
   if(next==='multi'){if(!window.RENAX_MULTI?.active)multiTabs.querySelector('button:last-child').click();}
   else if(appMode!==(next==='polyrhythm'?'polyrhythm':'metronome'))nativeMode.querySelector('[data-mode="'+(next==='polyrhythm'?'polyrhythm':'metronome')+'"]').click();
  }page=next;if(nativeWorkspaces.has(next))restoreMusic(next);if(next==='training'){silent.classList.remove('is-expanded');silentCollapse.setAttribute('aria-expanded','false');}restoreControls(next);window.RENAX_EDIT_HISTORY?.enterWorkspace(next);
  if(!desktop.matches)switchTab('visu');
 }finally{changing=false;sync();requestAnimationFrame(()=>{resizeCanvas();updateRingRadius();});}}
 const observer=new MutationObserver(sync);observer.observe(songTabs,{subtree:true,attributes:true,attributeFilter:['aria-selected']});observer.observe(multiTabs,{subtree:true,attributes:true,attributeFilter:['aria-selected']});observer.observe(nativeMode,{subtree:true,attributes:true,attributeFilter:['class']});
 new MutationObserver(place).observe(visu,{childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',place);desktop.addEventListener('change',()=>{const settingsPanel=document.getElementById('index2SettingsPanel'),settingsBackdrop=document.getElementById('index2SettingsBackdrop');const settingsOpen=settingsPanel.classList.contains('open')||settingsPanel.classList.contains('mobile-active');if(!wasDesktop&&shownWorkspace!==null)rememberControls();wasDesktop=desktop.matches;restoreControls(page);place();if(!desktop.matches)switchTab(settingsOpen?'settings':'visu');if(settingsOpen){settingsPanel.classList.toggle('open',desktop.matches);settingsBackdrop.classList.toggle('open',desktop.matches);if(desktop.matches)settingsPanel.classList.remove('mobile-active');}requestAnimationFrame(()=>{resizeCanvas();updateRingRadius();});});
 controls.addEventListener('toggle',()=>{rememberControls();syncTempoShortcut();requestAnimationFrame(()=>{resizeCanvas();updateRingRadius();});});
 new MutationObserver(()=>{place();requestAnimationFrame(()=>{resizeCanvas();updateRingRadius();});}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 shortLandscape.addEventListener('change',()=>{rememberControls();restoreControls(page);place();requestAnimationFrame(()=>{resizeCanvas();updateRingRadius();});});
 window.RENAX_WORKSPACE={go,get current(){return page;}};
 const restored=history.state?.renaxNavigation?.screen;
 const initial=restored?.workspace||(restored?.songs?.pane==='songs'?'tracks':'metronome');
 // A fresh default view already owns the native model and rendered controls.
 // Rebuilding that same model adds DOM mutations and layouts before first paint.
 const defaultScreen=!restored||(restored.workspace==='metronome'&&restored.tab==='visu'&&!restored.settings&&restored.songs?.pane==='sequence');
 const freshDefault=defaultScreen&&initial==='metronome'&&appMode==='metronome'&&!window.RENAX_MULTI?.active&&document.getElementById('songsRoot').hidden&&!isPlaying&&!playbackStarting&&!trainBtn.classList.contains('active');
 if(freshDefault){restoreControls('metronome');resetCustomizationTimer();window.RENAX_EDIT_HISTORY?.enterWorkspace('metronome');if(!desktop.matches)switchTab('visu');sync();}
 else go(experience==='essential'?'metronome':buttons.has(initial)?initial:'metronome');
 setExperience(experience);
 window.RENAX_EXPERIENCE=Object.freeze({get mode(){return experience;},set:setExperience});
 // Reveal after controls have moved and the canvas has its final dimensions.
 const reveal=()=>requestAnimationFrame(()=>{
  if(consoleActive()&&!document.documentElement.classList.contains('renax-header-ready')&&document.documentElement.hasAttribute('data-workspace-loading')){reveal();return;}
  sync();place();resizeCanvas();updateRingRadius();
  window.RENAX_RELEASE_LAYOUT?.();
 });
 reveal();window.addEventListener('load',()=>{sync();place();},{once:true});
})();

/* Four independent workspace preset libraries. Existing Multipiste/Track libraries stay untouched. */
(()=>{
 'use strict';
 const KEY='renax.workspacePresets.v1',kinds=['metronome','polyrhythm','training','sequence'];
 const deepCopy=value=>JSON.parse(JSON.stringify(value));
 const empty=()=>({version:1,libraries:Object.fromEntries(kinds.map(kind=>[kind,[]])),selected:{}});
 let database=empty(),lastRaw=null,blocked=false,notice='',pendingDelete=null;
 const draftNames=new Map(),editedNames=new Map();
 const normalizeName=value=>value.trim().normalize('NFC').toLocaleLowerCase();
 try{
  lastRaw=localStorage.getItem(KEY);
  if(lastRaw){
   if(lastRaw.length>1000000)throw Error('Sauvegarde de presets trop volumineuse');
   const stored=JSON.parse(lastRaw);
   if(stored?.version!==1||!stored.libraries||kinds.some(kind=>!Array.isArray(stored.libraries[kind])||stored.libraries[kind].length>200))throw Error('Format de presets incompatible');
   for(const kind of kinds)for(const preset of stored.libraries[kind]){
    if(typeof preset.id!=='string'||typeof preset.name!=='string'||preset.name.length>100)throw Error('Preset incorrect');
    validateState(kind,preset.state);
   }
   database={version:1,libraries:stored.libraries,selected:stored.selected||{}};
  }
 }catch(error){blocked=true;notice='Presets illisibles : la sauvegarde existante est conservée.';console.warn('RENAX presets:',error);}
 const freshLibrary=lastRaw===null&&!blocked;
 if(freshLibrary){
  database.libraries.metronome=[1,2].map(n=>({id:'renax-demo-metronome-'+n+'-v1',name:'Preset Démo '+n,state:renaxDemoState('metronome',n)}));
  for(const kind of ['polyrhythm','sequence'])database.libraries[kind]=[{id:'renax-demo-'+kind+'-v1',name:'Démo',state:renaxDemoState(kind)}];
  database.selected.sequence='renax-demo-sequence-v1';
 }
 const panel=document.createElement('details');panel.id='workspacePresetBar';panel.setAttribute('aria-label','Presets du module');
 const caption=document.createElement('summary');caption.className='workspace-preset-title';
 const content=document.createElement('div');content.className='workspace-preset-content';
 const chooser=document.createElement('select');chooser.setAttribute('aria-label','Choisir un preset');
 const name=document.createElement('input');name.type='text';name.maxLength=100;name.placeholder='Nom du preset';name.setAttribute('aria-label','Nom du preset');
 const actions=document.createElement('div');actions.className='workspace-preset-actions';
 const feedback=document.createElement('p');feedback.className='workspace-preset-feedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const buttons={};
 for(const [key,label] of [['create','Nouveau'],['load','Charger'],['save','Enregistrer'],['rename','Renommer'],['duplicate','Dupliquer'],['remove','Supprimer']]){
  const button=document.createElement('button');button.type='button';button.textContent=label;
  button.dataset.presetAction=key;buttons[key]=button;actions.append(button);
 }
 content.append(chooser,name,actions,feedback);
 panel.append(caption,content);
 const compact=matchMedia('(max-width:1100px)');
 function placePresetPanel(){
  const host=document.querySelector('.studio-options');
  if(host&&panel.parentNode!==host)host.append(panel);
 }
 placePresetPanel();
 const css=document.createElement('style');
 css.textContent=[
 '#workspacePresetBar{display:block;flex:0 0 auto;min-width:0;margin:0 0 8px;padding:0;box-sizing:border-box;background:var(--panel,#20212a);border:1px solid var(--border,#424550);border-radius:8px;box-shadow:0 3px 14px #0002}',
 '#workspacePresetBar[hidden],body[data-experience=essential] #workspacePresetBar{display:none!important}',
 '#workspaceControls{border-bottom:0}',
 '#workspaceControls>summary,#workspacePresetBar>summary{display:flex;align-items:center;gap:8px;box-sizing:border-box;margin:0;padding:6px 10px;min-height:34px;list-style:none;cursor:pointer;color:var(--text);font:600 11px/1.2 var(--font);letter-spacing:0;white-space:nowrap}',
 '#workspaceControls>summary::-webkit-details-marker,#workspacePresetBar>summary::-webkit-details-marker{display:none}',
 '#workspaceControls>summary::before,#workspacePresetBar>summary::before{content:"▸";display:inline-flex;align-items:center;justify-content:center;flex:none;width:11px;height:14px;color:var(--text-muted,var(--muted));font:600 12px/1 var(--font)}',
 '#workspaceControls[open]>summary::before,#workspacePresetBar[open]>summary::before{content:"▾"}',
 '#workspaceControls>summary:focus-visible,#workspacePresetBar>summary:focus-visible{outline:2px solid var(--cyan);outline-offset:2px;border-radius:7px}',
 '#workspacePresetBar .workspace-preset-content{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px 12px;border-top:1px solid var(--border,#424550)}',
 '@media(max-width:1100px){#workspaceControls{display:block;flex:0 0 auto;min-width:0;margin:0 0 8px;padding:0!important;border:1px solid var(--border,#424550);border-radius:8px;background:var(--panel,#20212a);box-shadow:0 3px 14px #0002}#workspaceControls>summary,#workspacePresetBar>summary{height:34px;min-height:34px;padding:6px 10px;border:0;border-radius:8px;background:transparent}#workspaceControls[open]>summary{border-radius:8px 8px 0 0}#workspaceControls[open]>.workspace-controls-grid{padding:10px 12px 12px;border-top:1px solid var(--border,#424550)}}',
 '#workspacePresetBar select,#workspacePresetBar input{min-height:36px;min-width:0;box-sizing:border-box;padding:6px 10px;background:var(--grey,#272932);color:var(--text);border:1px solid var(--border,#40444d);border-radius:7px;font:500 12px/1.2 var(--font)}',
 '#workspacePresetBar select{flex:1 1 150px;max-width:240px}#workspacePresetBar input{flex:1 1 115px;max-width:185px}',
 '#workspacePresetBar .workspace-preset-actions{display:flex;gap:5px;flex-wrap:wrap}',
 '#workspacePresetBar button{min-height:36px;padding:7px 10px;border:1px solid var(--border,#41454b);border-radius:7px;background:transparent;color:var(--text);font:600 11px/1.2 var(--font);cursor:pointer}',
 '#workspacePresetBar button[data-preset-action=load],#workspacePresetBar button[data-preset-action=create]{border-color:var(--orange);color:var(--orange)}',
 '#workspacePresetBar button:hover:not(:disabled){background:color-mix(in srgb,var(--orange) 9%,transparent)}',
 '#workspacePresetBar button:focus-visible,#workspacePresetBar select:focus-visible,#workspacePresetBar input:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}',
 '#workspacePresetBar button:disabled{opacity:.45;cursor:default}',
 '#workspacePresetBar .workspace-preset-feedback{flex:1 0 100%;margin:0;color:var(--text-muted,var(--muted));font:500 10px/1.35 var(--font)}',
 '@media(max-width:600px){#workspacePresetBar{margin:0 0 8px}#workspacePresetBar .workspace-preset-content{padding:9px;gap:7px}#workspacePresetBar select{max-width:none;flex-basis:48%}#workspacePresetBar input{max-width:none;flex-basis:42%}#workspacePresetBar .workspace-preset-actions{width:100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}#workspacePresetBar button{padding:8px 4px;font-size:10px}}'
 ].join('\n');document.head.append(css);
 const current=()=>window.RENAX_WORKSPACE?.current;
 const entries=kind=>database.libraries[kind]||[];
 const selection=kind=>draftNames.has(kind)?null:entries(kind).find(p=>p.id===database.selected[kind])||null;
 function validateState(kind,state){
  if(!state||!Array.isArray(state.measures)||state.measures.length<1||state.measures.length>8)throw Error('Nombre de mesures invalide');
  if(!Number.isSafeInteger(state.index)||state.index<0||state.index>=state.measures.length)throw Error('Index de mesure invalide');
  for(const m of state.measures){
   if(!m||!Number.isInteger(m.numerator)||m.numerator<1||m.numerator>20||!Number.isInteger(m.denominator)||m.denominator<2||m.denominator>32||!Number.isFinite(m.tempo)||m.tempo<2||m.tempo>999)throw Error('Mesure invalide');
   if(kind==='polyrhythm'){
    if(!Array.isArray(m.outerStates)||!Array.isArray(m.innerStates)||m.outerStates.length!==m.numerator||m.innerStates.length!==m.denominator)throw Error('Voix polyrythmiques invalides');
   }else if(!Array.isArray(m.beatSubdivisions)||!Array.isArray(m.beatStates)||m.beatStates.length!==m.numerator||m.beatSubdivisions.length!==m.numerator)throw Error('Rythme invalide');
  }
 }
 function capture(kind){
  const state={measures:deepCopy(measures),index:activeMeasureIndex,bank:currentBank,silent:!!silentModeEnabled,click:clickMeasures,quiet:silentMeasures};
  if(kind==='training'){
   state.training={edit:deepCopy(window.RENAX_TRAINING?.editState||{}),
    direction:document.querySelector('#dirToggle button.active')?.dataset.dir||'up',
    fields:Object.fromEntries(['trainStart','trainEnd','trainDuration','trainDurationUnit','trainStep','trainInterval','trainIntervalUnit'].map(id=>[id,document.getElementById(id)?.value||'']))};
  }
  validateState(kind,state);return state;
 }
 function apply(kind,state){
  if(isPlaying||playbackStarting||training.engaged||window.RENAX_SONGS?.loaded){notify('Arrête la lecture pour charger un preset.');return false;}
  validateState(kind,state);
  const data=deepCopy(state);
  if(kind==='polyrhythm'){polyrhythmMeasures=data.measures;measures=polyrhythmMeasures;}
  else {metronomeMeasures=data.measures;measures=metronomeMeasures;}
  activeMeasureIndex=data.index;playingMeasureIndex=data.index;currentStepInMeasure=0;
  if([...soundBankSel.options].some(option=>option.value===data.bank&&!option.hidden)){
   currentBank=data.bank;soundBankSel.value=currentBank;syncNumbox(soundBankSel);
  }
  clickMeasures=Number.isInteger(data.click)?data.click:3;
  silentMeasures=Number.isInteger(data.quiet)?data.quiet:1;
  clickMeasureCountSel.value=String(clickMeasures);silentMeasureCountSel.value=String(silentMeasures);
  syncNumbox(clickMeasureCountSel);syncNumbox(silentMeasureCountSel);setSilentMode(!!data.silent);
  if(kind==='training'&&data.training){
   const edit=data.training;
   for(const [id,value] of Object.entries(edit.fields||{})){
    const field=document.getElementById(id);
    if(field&&typeof value==='string')field.value=value;
   }
   document.getElementById('trainDurationUnit')?.dispatchEvent(new Event('change',{bubbles:true}));
   const direction=document.querySelector('#dirToggle button[data-dir="'+(edit.direction==='down'?'down':'up')+'"]');
   if(direction&&!direction.classList.contains('active'))direction.click();
   window.RENAX_TRAINING?.restoreEditState(edit.edit);
  }
  measureCountSel.value=String(measures.length);syncNumbox(measureCountSel);
  renderSequencerList();renderActiveMeasure();refreshMeasurePreviews();resetCustomizationTimer();
  notify('Preset chargé.');return true;
 }
 function notify(message){notice=message;feedback.textContent=message;}
 function write(){
  if(blocked){notify('Sauvegarde désactivée : source conservée.');return false;}
  try{
   if(localStorage.getItem(KEY)!==lastRaw){blocked=true;notify('Presets modifiés dans un autre onglet : copie locale protégée.');return false;}
   const next=JSON.stringify(database);
   if(next.length>1000000){notify('Bibliothèque de presets trop volumineuse.');return false;}
   localStorage.setItem(KEY,next);lastRaw=next;return true;
  }catch(error){blocked=true;notify('Impossible de sauvegarder les presets.');console.warn(error);return false;}
 }
 function render(){
  const kind=current();panel.hidden=!kinds.includes(kind)||document.body.dataset.experience==='essential';
  if(panel.hidden)return;
  caption.textContent='Presets';
  const list=entries(kind),selected=selection(kind);
  chooser.replaceChildren(new Option(list.length?'Choisir un preset':'Aucun preset',''));
  for(const preset of list)chooser.append(new Option(preset.name,preset.id));
  chooser.value=selected?.id||'';name.value=draftNames.has(kind)?draftNames.get(kind):(editedNames.has(kind)?editedNames.get(kind):(selected?.name||''));
  buttons.load.disabled=!selected;buttons.save.disabled=blocked;
  buttons.rename.disabled=!selected||blocked;buttons.duplicate.disabled=!selected||blocked;buttons.remove.disabled=!selected||blocked;
  buttons.create.disabled=blocked;
  buttons.remove.textContent=pendingDelete&&selected?.id===pendingDelete?'Confirmer':'Supprimer';
  feedback.textContent=notice||'Bibliothèque locale indépendante · sauvegarde explicite';
 }
 chooser.addEventListener('change',()=>{
  const kind=current();if(!kinds.includes(kind))return;
  const previousId=database.selected[kind],target=entries(kind).find(item=>item.id===chooser.value);
  // The selector must immediately restore the selected preset on mobile and desktop.
  if(target){
   try{if(!apply(kind,target.state)){render();return;}}
   catch(error){notify('Preset incompatible : '+error.message);render();return;}
  }
  draftNames.delete(kind);editedNames.delete(kind);pendingDelete=null;
  database.selected[kind]=target?.id||'';
  if(!write())database.selected[kind]=previousId;
  render();
 });
 name.addEventListener('input',()=>{
  const kind=current();
  if(draftNames.has(kind))draftNames.set(kind,name.value);
  else if(kinds.includes(kind))editedNames.set(kind,name.value);
  if(pendingDelete){pendingDelete=null;buttons.remove.textContent='Supprimer';}
 });
 function selectedOrWarn(){
  const kind=current(),preset=kinds.includes(kind)?selection(kind):null;
  if(!preset)notify('Sélectionne un preset.');return {kind,preset};
 }
 buttons.create.addEventListener('click',()=>{
  const kind=current();if(!kinds.includes(kind)||blocked)return;
  if(entries(kind).length>=200){notify('Maximum de 200 presets atteint.');return;}
  let n=1;while(entries(kind).some(item=>normalizeName(item.name)===normalizeName('Preset '+n)))n++;
  draftNames.set(kind,'Preset '+n);editedNames.delete(kind);
  pendingDelete=null;notice='Nouveau preset : indique son nom puis Enregistrer.';
  render();name.focus();name.select();
 });
 buttons.load.addEventListener('click',()=>{
  const {kind,preset}=selectedOrWarn();if(!preset)return;
  try{apply(kind,preset.state);}catch(error){notify('Preset incompatible : '+error.message);}
 });
 buttons.save.addEventListener('click',()=>{
  const kind=current();if(!kinds.includes(kind)||blocked)return;
  const requestedName=name.value.trim().slice(0,100);
  if(!requestedName){notify('Indique le nom du preset à enregistrer.');name.focus();return;}
  try{
   const snapshot=capture(kind);
   // The name is the save target: same name updates, new name creates.
   // Selecting a preset never authorizes overwriting it under a different name.
   const matches=entries(kind).filter(item=>normalizeName(item.name)===normalizeName(requestedName));
   if(matches.length>1){notify('Plusieurs presets portent ce nom. Renomme-les avant de sauvegarder.');return;}
   const previousId=database.selected[kind],existing=matches[0];
   if(existing){
    const previousState=existing.state;
    existing.state=snapshot;database.selected[kind]=existing.id;
    if(write()){draftNames.delete(kind);editedNames.delete(kind);pendingDelete=null;notice='Preset « '+existing.name+' » mis à jour.';render();}
    else {existing.state=previousState;database.selected[kind]=previousId;}
   }else{
    if(entries(kind).length>=200){notify('Maximum de 200 presets atteint.');return;}
    const created={id:crypto.randomUUID(),name:requestedName,state:snapshot};
    database.libraries[kind].push(created);database.selected[kind]=created.id;
    if(write()){draftNames.delete(kind);editedNames.delete(kind);pendingDelete=null;notice='Preset « '+requestedName+' » créé ; les autres sont conservés.';render();}
    else {database.libraries[kind].pop();database.selected[kind]=previousId;}
   }
  }catch(error){notify('Enregistrement impossible : '+error.message);}
 });
 buttons.rename.addEventListener('click',()=>{
  const {kind,preset}=selectedOrWarn();if(!preset||blocked)return;
  const text=name.value.trim().slice(0,100);
  if(!text){notify('Indique un nom de preset.');name.focus();return;}
  if(entries(kind).some(item=>item!==preset&&normalizeName(item.name)===normalizeName(text))){notify('Ce nom appartient déjà à un autre preset.');return;}
  const oldName=preset.name;preset.name=text;
  if(write()){editedNames.delete(kind);pendingDelete=null;notice='Preset renommé.';render();}
  else {preset.name=oldName;render();}
 });
 buttons.duplicate.addEventListener('click',()=>{
  const {kind,preset}=selectedOrWarn();if(!preset||blocked)return;
  if(entries(kind).length>=200){notify('Maximum de 200 presets atteint.');return;}
  let n=1,copyName;
  do{
   const suffix=n===1?' · copie':' · copie '+n;
   copyName=preset.name.slice(0,100-suffix.length)+suffix;n++;
  }while(entries(kind).some(item=>normalizeName(item.name)===normalizeName(copyName)));
  const copy={id:crypto.randomUUID(),name:copyName,state:deepCopy(preset.state)};
  database.libraries[kind].push(copy);database.selected[kind]=copy.id;
  if(write()){draftNames.delete(kind);editedNames.delete(kind);pendingDelete=null;notice='Preset dupliqué.';render();}
  else {database.libraries[kind].pop();database.selected[kind]=preset.id;render();}
 });
 buttons.remove.addEventListener('click',()=>{
  const {kind,preset}=selectedOrWarn();if(!preset||blocked)return;
  if(pendingDelete!==preset.id){
   pendingDelete=preset.id;
   buttons.remove.textContent='Confirmer';
   notify('Supprimer « '+preset.name+' » ? Appuie sur Confirmer.');
   return;
  }
  pendingDelete=null;
  const previousEntries=entries(kind),previousId=database.selected[kind];
  database.libraries[kind]=previousEntries.filter(item=>item.id!==preset.id);
  database.selected[kind]='';
  if(write()){editedNames.delete(kind);draftNames.delete(kind);notice='Preset « '+preset.name+' » supprimé.';render();}
  else {database.libraries[kind]=previousEntries;database.selected[kind]=previousId;render();}
 });
 const refreshLayout=()=>{placePresetPanel();render();};
 new MutationObserver(refreshLayout).observe(document.body,{attributes:true,attributeFilter:['data-workspace','data-mobile-pane','data-experience']});
 compact.addEventListener('change',refreshLayout);
 window.addEventListener('resize',placePresetPanel);
 window.addEventListener('storage',event=>{if(event.key===KEY&&event.newValue!==lastRaw){blocked=true;notify('Autre onglet détecté : sauvegarde verrouillée.');render();}});
 if(freshLibrary)write();
 window.RENAX_WORKSPACE_PRESETS=Object.freeze({get libraries(){return deepCopy(database.libraries);},refresh:render});
 render();
})();

/* Text fitting is presentation only; option names and handlers are preserved. */
(()=>{
 const selectors='.numbox-button,#workspaceNav button,#tapBtn,.btn,.multi-add,.training-mode-tabs button';
 const observed=new WeakSet(),original=new WeakMap(),fitted=new WeakMap();let frame=0,generation=0;
 // Restore, measure and apply in separate passes. Interleaving these operations
 // forces a document layout for every label, especially on slower phones.
 function scan(){
  frame=0;const candidates=[];
  for(const button of document.querySelectorAll(selectors)){
   if(button.closest('.console-arrival-replica'))continue;
   if(!observed.has(button)){observed.add(button);resize.observe(button);}
   if(!button.isConnected||button.clientWidth===0)continue;
   const label=button.matches('.numbox-button')?button.querySelector(':scope>span'):button;
   if(!label)continue;
   const signature=button.clientWidth+'|'+label.textContent+'|'+generation;
   if(fitted.get(button)===signature)continue;
   if(!original.has(label))original.set(label,{value:label.style.getPropertyValue('font-size'),priority:label.style.getPropertyPriority('font-size')});
   candidates.push({button,label,saved:original.get(label)});
  }
  for(const {label,saved} of candidates){
   if(label.style.getPropertyValue('font-size')!==saved.value||label.style.getPropertyPriority('font-size')!==saved.priority){
    if(saved.value)label.style.setProperty('font-size',saved.value,saved.priority);else label.style.removeProperty('font-size');
   }
  }
  const measurements=candidates.map(item=>({...item,base:parseFloat(getComputedStyle(item.label).fontSize),available:item.label.clientWidth,overflow:item.label.scrollWidth}));
  for(const {button,label,base,available,overflow} of measurements){
   if(!available||!base)continue;
   if(overflow>available+1){const size=Math.max(9,Math.min(base,base*available/overflow));label.style.setProperty('font-size',size+'px','important');}
   if(button.matches('.numbox-button')&&button.title!==label.textContent.trim())button.title=label.textContent.trim();
  }
  for(const {button,label,base,available} of measurements)if(available&&base)fitted.set(button,button.clientWidth+'|'+label.textContent+'|'+generation);
 }
 const resize=new ResizeObserver(()=>queue());
 function queue(){if(!frame)frame=requestAnimationFrame(scan);}
 new MutationObserver(queue).observe(document.body,{childList:true,subtree:true,characterData:true});
 const invalidate=()=>{generation++;queue();};
 new MutationObserver(invalidate).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','lang']});
 window.addEventListener('resize',invalidate);document.fonts?.ready.then(invalidate);queue();
})();


})();
