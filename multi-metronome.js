/* Parallel measures, isolated editing and a named local preset library. */
(()=>{
 const KEY='renax.multimetro.v1',clone=x=>JSON.parse(JSON.stringify(x)),uid=()=>crypto.randomUUID(),pane=document.getElementById('sequencePane'),normalTitle=pane.querySelector('.panel-title');
 let libraryModels=[],librarySignature='',libraryView=true,nextPresetNumber=1,active=false,tracks=[],presets=[],selectedPreset='',draftTempo=tempo,saved=null,solo=null,clock=null,cursors=[],runId=0,startRequest=0,starting=0,dirtyTimer=0,undoQueue=0,baseline='',history=[],collapsedTracks=new Set(),liveOutputs=new Set();
 let storageReadOnly=false,storageError='',lastStorageRaw=null;
 const MAX_TRACKS=64;
 const defaultTrack=(name='Piste 1')=>({...createMeasure(4,4,tempo),id:uid(),name,bank:currentBank,mute:false,volume:1,beatSubdivisions:[1,1,1,1],beatStates:[[1],[1],[1],[1]]});
 function validate(t){if(!t||!Array.isArray(t))throw Error('Preset incompatible.');return t.map((m,i)=>{if(!m||!Number.isInteger(m.numerator)||m.numerator<1||m.numerator>20||![2,4,8,16,32].includes(m.denominator)||m.beatSubdivisions?.length!==m.numerator||m.beatStates?.length!==m.numerator)throw Error('Preset incompatible.');for(let b=0;b<m.numerator;b++)if(!Number.isInteger(m.beatSubdivisions[b])||m.beatSubdivisions[b]<1||m.beatSubdivisions[b]>8||m.beatStates[b]?.length!==m.beatSubdivisions[b]||m.beatStates[b].some(s=>![0,1,2,3].includes(s)))throw Error('Preset incompatible.');return {...clone(m),id:m.id||uid(),name:String(m.name||'Piste '+(i+1)).slice(0,100),bank:SOUND_BANKS[m.bank]||String(m.bank||'').startsWith('localSample:')?m.bank:'clic',mute:!!m.mute,volume:Number.isFinite(m.volume)?Math.max(0,Math.min(1,m.volume)):1};});}
 try{lastStorageRaw=localStorage.getItem(KEY);const data=JSON.parse(lastStorageRaw||'null');if(data){tracks=validate(data.tracks);draftTempo=Math.max(2,Math.min(999,Number(data.bpm||data.tracks?.[0]?.tempo)||tempo));collapsedTracks=new Set(data.collapsedTracks||[]);presets=(data.presets||[]).map(p=>({...p,tracks:validate(p.tracks)}));selectedPreset=presets.some(p=>p.id===data.selectedPreset)?data.selectedPreset:'';nextPresetNumber=Math.max(1,Number(data.nextPresetNumber)||1,...presets.map(p=>(Number(p.number)||Number(p.name.match(/^Preset\s+(\d+)$/i)?.[1])||0)+1));if(!selectedPreset&&!Object.hasOwn(data,'selectedPreset')){const matches=presets.filter(p=>p.tracks.some(t=>tracks.some(current=>current.id===t.id)));if(matches.length===1)selectedPreset=matches[0].id;}}}catch(error){storageReadOnly=true;storageError='Sauvegarde multipiste illisible : source conservée. Exportez-la avant toute récupération.';console.warn('MultiMétro: sauvegarde conservée mais non chargée',error);}
 if(lastStorageRaw===null&&!storageReadOnly){
  const specifications=[
   ['userElectric',4,.76,false,[[0,2],[0,1,1,0],[0,1,0,0],[1,0,0,1]]],
   ['gospelKick',4,1,false,[[1,0,0,1],[1],[1,0,0,1],[1]]],
   ['gospelSnare',4,1,false,[[0],[1],[0],[1]]],
   ['beep',8,.61,false,[[1],[1],[1],[2],[1,1]]],
   ['userViii',8,1,false,[[1,2],[1],[1],[3,0],[1],[1],[1,0,3,0,0,1]]],
   ['voiceMale',4,1,true,[[1],[1],[1],[1]]]
  ];
  tracks=specifications.map(([bank,denominator,volume,mute,states],i)=>({
   ...createMeasure(states.length,denominator,120),id:uid(),name:'Piste '+(i+1),bank,volume,mute,
   beatSubdivisions:states.map(beat=>beat.length),beatStates:states
  }));
  draftTempo=120;
  const demo={id:'renax-demo-multi-v1',name:'Démo',bpm:120,tracks:clone(tracks)};
  presets=[demo];selectedPreset=demo.id;
 }
 if(!tracks.length)tracks=[defaultTrack()];
 const tabs=document.createElement('div');tabs.className='multi-mode-tabs';tabs.setAttribute('role','tablist');
 const sequence=document.createElement('button'),multi=document.createElement('button');for(const [button,label] of [[sequence,'Séquenceur'],[multi,'MultiMétro']]){button.type='button';button.innerHTML=(button===multi?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M4 12h16M4 19h16M8 3v4M15 10v4M10 17v4"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h4v4H4zM10 5h4v4h-4zM16 5h4v4h-4zM4 15h16M4 19h16"/></svg>')+'<span>'+label+'</span>';button.setAttribute('role','tab');tabs.append(button);}sequence.onclick=()=>switchMode(false);multi.onclick=()=>switchMode(true);normalTitle.before(tabs);normalTitle.hidden=true;
 const controls=document.createElement('div');controls.id='multiControls';const add=button('Nouvelle piste',()=>{if(tracks.length>=MAX_TRACKS)return;stopMetronome();edit(()=>{tracks.push(defaultTrack('Piste '+(tracks.length+1)));activeMeasureIndex=tracks.length-1;});});add.className='multi-add';add.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Nouvelle piste</span>';
 const presetTitle=document.createElement('input');presetTitle.type='text';presetTitle.maxLength=100;presetTitle.className='multi-preset-name';presetTitle.setAttribute('aria-label','Nom du preset');presetTitle.style.cssText='width:100%;box-sizing:border-box;min-height:38px;padding:8px 10px';
 presetTitle.oninput=()=>{const p=presets.find(p=>p.id===selectedPreset);if(p&&presetTitle.value.trim()){p.name=presetTitle.value.trim().slice(0,100);persist();syncPresetContext();}};
 presetTitle.onchange=()=>renderPresets();
 const presetStatus=document.createElement('div');presetStatus.className='multi-preset-status';presetStatus.setAttribute('role','status');presetStatus.setAttribute('aria-live','polite');
 controls.append(presetTitle,add,presetStatus);const list=document.createElement('div');list.id='multiTracks';pane.append(controls,list);
 const library=document.createElement('div');library.id='multiPresetLibrary';pane.append(library);
 const storageNotice=document.createElement('div');storageNotice.id='multiStorageNotice';storageNotice.setAttribute('role','alert');storageNotice.hidden=true;
 const storageMessage=document.createElement('p');const recover=button('Exporter une copie multipiste',()=>{
  const raw=storageReadOnly?localStorage.getItem(KEY):JSON.stringify(storageSnapshot(),null,2);
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([raw||''],{type:'application/json'}));
  link.href=url;link.download=storageReadOnly?'renax-multipiste-source-preservee.json':'renax-multipiste-non-enregistre.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });storageNotice.append(storageMessage,recover);controls.before(storageNotice);
 const back=button('Retour aux presets',()=>{commit();libraryView=true;render();});
 back.className='btn song-back';back.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';controls.prepend(back);
 function selectPreset(p){if(selectedPreset!==p.id)loadPreset(p.id);render();}
 function openPreset(p){selectPreset(p);libraryView=false;render();}
 async function playPreset(p){if(isPlaying&&selectedPreset===p.id&&!solo){stopMetronome();return;}stopMetronome();selectPreset(p);solo=null;await startMetronome();}
 function renderLibrary(){
  library.hidden=!active||!libraryView;if(!active||!libraryView)return;const signature=JSON.stringify(presets.map(p=>[p.id,p.name,p.tracks.length]));
  if(signature===librarySignature&&presets.length===libraryModels.length&&presets.every((p,i)=>p===libraryModels[i])&&library.children.length){
   for(const card of library.querySelectorAll('.multi-preset-card')){
    const selected=card.dataset.presetId===selectedPreset;
    card.classList.toggle('active',selected);card.setAttribute('aria-current',String(selected));
    card.querySelector('.multi-preset-open').hidden=!selected;
    const play=card.querySelector('.multi-preset-play');play.innerHTML=sequenceTransportIcon(isPlaying&&selected&&!solo);play.disabled=!!starting;
   }return;
  }
  librarySignature=signature;libraryModels=presets.slice();library.replaceChildren();
  const title=document.createElement('h3');title.textContent='Presets multipistes';library.append(title);
  const create=button('Nouveau preset',()=>{stopMetronome();commit();tracks=[defaultTrack()];measures=tracks;activeMeasureIndex=0;selectedPreset='';ensureCurrentPreset();history=[];baseline=snapshot();libraryView=false;persist();choose(tracks[0]);renderPresets();});
  create.className='btn btn-cyan';create.style.width='100%';library.append(create);
  for(const p of presets){
   const card=document.createElement('div');card.className='measure-card multi-preset-card';card.dataset.presetId=p.id;card.classList.toggle('active',selectedPreset===p.id);card.tabIndex=0;card.setAttribute('role','group');card.setAttribute('aria-label',p.name);card.setAttribute('aria-current',String(selectedPreset===p.id));
   const head=document.createElement('div');head.className='multi-track-head';
   const name=document.createElement('strong');name.className='multi-track-name';name.dataset.noTranslate='';name.textContent=p.name;
   const count=document.createElement('span');count.textContent=p.tracks.length+' piste'+(p.tracks.length===1?'':'s');count.className='measure-sig';
   const open=button('Ouvrir '+p.name,()=>openPreset(p));open.className='sequence-preview-play multi-preset-open';open.hidden=selectedPreset!==p.id;open.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
   const play=button('Lire '+p.name,()=>playPreset(p));play.className='sequence-preview-play multi-preset-play';play.innerHTML=sequenceTransportIcon(isPlaying&&selectedPreset===p.id&&!solo);play.disabled=!!starting;
   const more=document.createElement('details');more.className='multi-more';
   const summary=document.createElement('summary');summary.textContent='⋯';summary.setAttribute('aria-label','Options de '+p.name);
   const menu=document.createElement('div');menu.className='multi-actions';
   menu.append(button('Ouvrir',()=>openPreset(p)),button('Renommer',async()=>{const value=await requestName('Nom du preset',p.name);if(!value)return;p.name=value;persist();renderPresets();render();}),
    button('Dupliquer',()=>{commit();presets.push({...clone(p),id:uid(),number:nextPresetNumber++,name:p.name+' · copie'});persist();renderPresets();render();}),
    button('Supprimer',async()=>{if(!(await confirmAction('Supprimer le preset « '+p.name+' » ?')))return;if(selectedPreset===p.id){stopMetronome();commit();selectedPreset='';tracks=[defaultTrack()];measures=tracks;activeMeasureIndex=0;baseline=snapshot();}presets=presets.filter(x=>x.id!==p.id);persist();renderPresets();render();}));
   more.append(summary,menu);more.addEventListener('click',e=>e.stopPropagation());head.append(name,count,open,play,more);card.append(head);
   card.onclick=e=>{if(!e.target.closest('button,details'))selectPreset(p);};card.ondblclick=e=>{if(!e.target.closest('button,details'))openPreset(p);};
   card.onkeydown=e=>{if(e.target!==card)return;if(e.key==='Enter'){e.preventDefault();openPreset(p);}else if(e.key===' '){e.preventDefault();selectPreset(p);}};
   library.append(card);
  }
  if(!presets.length){const empty=document.createElement('p');empty.textContent='Crée ton premier preset multipiste.';library.append(empty);}
 }

 function button(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',label);if(action)b.onclick=e=>{e.stopPropagation();action();};return b;}

 function modal(question,initial,confirmOnly=false){return new Promise(resolve=>{
  const overlay=document.createElement('div');overlay.className='multi-modal-overlay';
  const box=document.createElement('div');box.className='multi-modal';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');
  const heading=document.createElement('h3');heading.id='multiModalTitle';heading.textContent=question;box.setAttribute('aria-labelledby',heading.id);box.append(heading);
  const input=document.createElement('input');input.type='text';input.maxLength=100;input.setAttribute('aria-label',question);input.value=initial||'';if(!confirmOnly)box.append(input);
  const actions=document.createElement('div');actions.className='multi-modal-actions';const previous=document.activeElement;
  function done(value){overlay.remove();previous?.focus();resolve(value);}
  const cancel=button('Annuler',()=>done(null)),ok=button('Valider',()=>{if(confirmOnly)done(true);else if(input.value.trim())done(input.value.trim());});
  actions.append(cancel,ok);box.append(actions);overlay.append(box);document.body.append(overlay);
  overlay.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();done(null);}else if(e.key==='Enter'&&!confirmOnly){e.preventDefault();ok.click();}else if(e.key==='Tab'){const focusable=confirmOnly?[cancel,ok]:[input,cancel,ok];const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
  overlay.onclick=e=>{if(e.target===overlay)done(null);};(confirmOnly?ok:input).focus();if(!confirmOnly)input.select();
 });}
 const requestName=(question,initial='')=>modal(question,initial),confirmAction=question=>modal(question,'',true);

 function storageSnapshot(){return {version:1,tracks,presets,selectedPreset,nextPresetNumber,bpm:active?tempo:draftTempo,collapsedTracks:[...collapsedTracks]};}
 function syncStorageNotice(){storageNotice.hidden=!active||!storageError;storageMessage.textContent=storageError;const label=presetStatus.querySelector('span');if(label)label.textContent=storageError?'Modifications non enregistrées':'Sauvegarde automatique';}
 function persist(){
  if(storageReadOnly){storageError='Sauvegarde multipiste illisible : source conservée. Exportez-la avant toute récupération.';syncStorageNotice();return false;}
  try{
   if(localStorage.getItem(KEY)!==lastStorageRaw){storageError='Un autre onglet a modifié les presets multipistes. Exportez votre copie puis rechargez avant de continuer.';syncStorageNotice();return false;}
   const raw=JSON.stringify(storageSnapshot());localStorage.setItem(KEY,raw);
   if(localStorage.getItem(KEY)!==raw)throw Error('La sauvegarde multipiste ne peut pas être vérifiée.');
   lastStorageRaw=raw;storageError='';syncStorageNotice();return true;}
  catch(error){storageError='Modifications multipistes non enregistrées. Exportez une copie avant de quitter.';syncStorageNotice();console.warn('Stockage MultiMétro indisponible',error);return false;}
 }
 window.addEventListener('storage',event=>{if(event.key!==KEY&&event.key!==null)return;if(event.key===KEY&&event.newValue===lastStorageRaw)return;storageError='Un autre onglet a modifié les presets multipistes. Exportez votre copie puis rechargez avant de continuer.';syncStorageNotice();});
 function snapshot(){return JSON.stringify({tracks,bpm:tempo,bank:currentBank});}
 function syncUndo(){if(!active)return;const undo=document.getElementById('undoBtn');if(undo){if(undo.disabled!==!history.length)undo.disabled=!history.length;undo.setAttribute('aria-disabled',String(!history.length));}}
 window.addEventListener('renax-navigation-restored',()=>{clearTimeout(undoQueue);undoQueue=0;history=[];baseline=snapshot();syncUndo();});
 function ensureCurrentPreset(){
  if(presets.some(p=>p.id===selectedPreset))return;
  while(presets.some(p=>p.name==='Preset '+nextPresetNumber))nextPresetNumber++;
  const number=nextPresetNumber++,p={id:uid(),number,name:'Preset '+number,bpm:active?tempo:draftTempo,tracks:clone(tracks)};
  presets.push(p);selectedPreset=p.id;
 }
 function saveCurrentPreset(){const p=presets.find(p=>p.id===selectedPreset);if(p){p.bpm=tempo;p.tracks=clone(tracks);}}
 function commit(){clearTimeout(undoQueue);undoQueue=0;if(!active)return;if(!libraryView)ensureCurrentPreset();const next=snapshot();if(baseline&&next!==baseline){history.push(baseline);if(history.length>100)history.shift();}if(next!==baseline)saveCurrentPreset();baseline=next;persist();syncUndo();}
 function edit(action){if(starting)return;commit();action();measures=tracks;activeMeasureIndex=Math.min(Math.max(0,activeMeasureIndex),tracks.length-1);for(const t of tracks)t.tempo=tempo;commit();render();if(tracks.length)renderActiveMeasure();else stopMetronome();}
 function syncPresetContext(){const p=presets.find(p=>p.id===selectedPreset),t=tracks[activeMeasureIndex];if(active&&p&&t){activeMeasureLabel.dataset.presetContext=p.name;activeMeasureLabel.title=p.name+' · '+t.name;}else{delete activeMeasureLabel.dataset.presetContext;activeMeasureLabel.removeAttribute('title');}}
 function renderPresets(){syncPresetContext();
  const p=presets.find(p=>p.id===selectedPreset);
  if(document.activeElement!==presetTitle)presetTitle.value=p?.name||'';
  presetTitle.disabled=!p;presetStatus.replaceChildren();presetStatus.hidden=!p;
  if(p){const label=document.createElement('span');label.textContent=storageError?'Modifications non enregistrées':'Sauvegarde automatique';presetStatus.append(label);}syncStorageNotice();
 }
 function loadPreset(id){let p=presets.find(p=>p.id===id);if(!p)return;stopMetronome();commit();p=presets.find(p=>p.id===id);tracks=validate(p.tracks);tempo=p.bpm;draftTempo=tempo;selectedPreset=id;measures=tracks;activeMeasureIndex=0;collapsedTracks.clear();for(const t of tracks)t.tempo=tempo;history=[];baseline=snapshot();bpmSlider.value=tempo;bpmDisplay.innerHTML=tempo+' <span>BPM</span>';persist();choose(tracks[0]);renderPresets();}
 function choose(track){if(!track)return;activeMeasureIndex=tracks.indexOf(track);currentBank=track.bank;soundBankSel.value=currentBank;syncNumbox(soundBankSel);render();renderActiveMeasure();}
 function switchMode(next){if(active===next||starting)return;stopMetronome();endTraining();closeBeatEditor();if(next){window.RENAX_SONGS?.unload();if(appMode!=='metronome')setAppMode('metronome');saved={measures,metronomeMeasures,activeMeasureIndex,currentBank,tempo};active=true;tempo=draftTempo;bpmSlider.value=tempo;bpmDisplay.innerHTML=tempo+' <span>BPM</span>';measures=tracks;activeMeasureIndex=0;for(const t of tracks)t.tempo=tempo;baseline=snapshot();history=[];ensureCurrentPreset();saveCurrentPreset();persist();setSilentMode(false);}else{commit();draftTempo=tempo;active=false;delete activeMeasureLabel.dataset.noTranslate;measures=saved.measures;metronomeMeasures=saved.metronomeMeasures;activeMeasureIndex=Math.min(saved.activeMeasureIndex,measures.length-1);currentBank=saved.currentBank;tempo=saved.tempo;soundBankSel.value=currentBank;syncNumbox(soundBankSel);}
 document.body.classList.toggle('multi-mode',active);controls.hidden=list.hidden=!active;sequence.setAttribute('aria-selected',String(!active));multi.setAttribute('aria-selected',String(active));playBtn.disabled=false;if(active){choose(tracks[0]);render();renderPresets();}else{library.hidden=true;renderSequencerList();renderActiveMeasure();}updateTrainButton();syncUndo();}
 function render(){add.disabled=tracks.length>=MAX_TRACKS;add.title=add.disabled?'Limite de 64 pistes atteinte.':'';syncStorageNotice();if(!active){library.hidden=true;return;}controls.hidden=libraryView;list.hidden=libraryView;renderLibrary();list.replaceChildren();document.body.classList.toggle('multi-empty',!tracks.length);playBtn.disabled=!!starting||!tracks.length;for(const [i,t] of tracks.entries()){
  const card=document.createElement('div');card.className='measure-card multi-track';card.dataset.trackId=t.id;card.tabIndex=0;card.classList.toggle('active',i===activeMeasureIndex);card.setAttribute('aria-label',t.name);card.title='Appuyer et glisser pour déplacer · Alt + flèche pour réordonner';
  const head=document.createElement('div');head.className='multi-track-head';const name=document.createElement('strong');name.className='multi-track-name';name.dataset.noTranslate='';name.textContent=t.name;const sig=document.createElement('span');sig.className='measure-sig';sig.textContent=t.numerator+'/'+t.denominator;
  const play=button('Écouter '+t.name+' en boucle',()=>previewTrack(t));play.className='sequence-preview-play';play.innerHTML=sequenceTransportIcon(isPlaying&&solo===t.id);play.setAttribute('aria-pressed',String(isPlaying&&solo===t.id));play.disabled=!!starting;
  const more=document.createElement('details');more.className='multi-more';const summary=document.createElement('summary');summary.textContent='⋯';summary.setAttribute('aria-label','Options de '+t.name);const menu=document.createElement('div');menu.className='multi-actions';
  const duplicate=button('Dupliquer',()=>{if(tracks.length>=MAX_TRACKS)return;stopMetronome();edit(()=>{if(tracks.length>=MAX_TRACKS)return;const copy=clone(t);copy.id=uid();copy.name=t.name+' · copie';tracks.splice(tracks.indexOf(t)+1,0,copy);activeMeasureIndex=tracks.indexOf(copy);});});
  duplicate.disabled=tracks.length>=MAX_TRACKS;duplicate.title=duplicate.disabled?'Limite de 64 pistes atteinte.':'';
  menu.append(duplicate,button('Renommer',async()=>{const value=await requestName('Nom de la piste',t.name);if(value?.trim())edit(()=>t.name=value.trim().slice(0,100));}),button('Supprimer',()=>{if(isPlaying)stopMetronome();edit(()=>tracks.splice(tracks.indexOf(t),1));}));more.append(summary,menu);more.addEventListener('click',e=>e.stopPropagation());
  head.append(name,sig,play,more);const bankRow=document.createElement('div');bankRow.className='multi-bank-row';const bankLabel=document.createElement('label');bankLabel.textContent='Son';const bank=document.createElement('select');bank.setAttribute('aria-label','Banque de sons · '+t.name);for(const o of soundBankSel.options){if(o.value==='addLocalSamples')continue;const option=o.cloneNode(true);option.removeAttribute('selected');bank.append(option);}bank.value=t.bank;bank.onchange=async event=>{
   // Keep the cursor's model and the open menu in place while preparing a new sound.
   event.stopPropagation();
   const next=bank.value,previous=t.bank;
   if(next===previous)return;
   bank.disabled=true;
   try{
    if(isPlaying){await ensureInstrumentBankReady(next);await ensureVoiceMetronomeReady(next);}
    if(!tracks.includes(t)||!active)return;
    commit();t.bank=next;
    if(tracks[activeMeasureIndex]===t){currentBank=next;soundBankSel.value=next;syncNumbox(soundBankSel);}
    commit();
   }catch(error){
    bank.value=previous;numboxWidgets.get(bank)?.sync();
    console.error('MultiMétro: changement de son indisponible',error);
    window.RENAX_FEEDBACK?.error('Ce son ne peut pas être chargé. La lecture continue.',error);
   }finally{bank.disabled=false;}
  };bankLabel.append(bank);bankRow.append(bankLabel);
  const mute=button(t.mute?'Réactiver la piste':'Couper la piste',()=>toggleMuteTrack(t));mute.className='multi-mute';mute.setAttribute('aria-pressed',String(t.mute));mute.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5ZM15 8q5 4 0 8"/>'+(t.mute?'<path d="m17 3 4 4M21 3l-4 4"/>':'')+'</svg>';const soloButton=button('Solo · '+t.name,()=>toggleSoloTrack(t));soloButton.className='multi-solo';soloButton.title='Écouter cette piste seule';soloButton.setAttribute('aria-pressed',String(solo===t.id));soloButton.disabled=!!starting;soloButton.textContent='S';bankRow.append(soloButton,mute);
  const preview=document.createElement('div');preview.className='measure-preview';for(let b=0;b<t.numerator;b++){const group=document.createElement('span');group.className='preview-beat';for(const state of t.beatStates[b]){const dot=document.createElement('span');dot.className='preview-dot';dot.dataset.state=state;group.append(dot);}preview.append(group);}
  const volumeRow=document.createElement('div');volumeRow.className='multi-volume-row';
  const volumeLabel=document.createElement('label');volumeLabel.textContent='Volume · '+t.name;
  const volumeFader=document.createElement('input');volumeFader.type='range';volumeFader.min='0';volumeFader.max='100';volumeFader.step='1';volumeFader.value=String(Math.round((t.volume??1)*100));volumeFader.setAttribute('aria-label','Volume · '+t.name);
  const volumeOutput=document.createElement('output');volumeOutput.textContent=volumeFader.value+'%';
  volumeFader.addEventListener('input',()=>{t.volume=Number(volumeFader.value)/100;volumeOutput.textContent=volumeFader.value+'%';});
  volumeFader.addEventListener('change',()=>{commit();});
  volumeLabel.append(volumeFader);volumeRow.append(volumeLabel,volumeOutput);
  const folded=collapsedTracks.has(t.id);card.classList.toggle('multi-collapsed',folded);card.setAttribute('aria-expanded',String(!folded));card.setAttribute('aria-controls','multiBody-'+t.id);
  const body=document.createElement('div');body.className='multi-track-body';body.id='multiBody-'+t.id;body.hidden=folded;body.append(bankRow,volumeRow,preview);card.append(head,body);
  const toggleCard=()=>{collapsedTracks.has(t.id)?collapsedTracks.delete(t.id):collapsedTracks.add(t.id);persist();choose(t);};
  card.onclick=e=>{if(!e.target.closest('button,input,select,details,label'))toggleCard();};card.onkeydown=e=>{if(e.target!==card)return;if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const j=tracks.indexOf(t)+(e.key==='ArrowUp'?-1:1);if(j>=0&&j<tracks.length)move(t,j);}else if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleCard();}};drag(card,t);list.append(card);
 }
 if(!tracks.length){const empty=document.createElement('p');empty.className='multi-empty-message';empty.textContent='Crée une mesure pour commencer.';list.append(empty);}syncUndo();}
 function move(t,index){const selected=tracks[activeMeasureIndex];edit(()=>{tracks.splice(tracks.indexOf(t),1);tracks.splice(index,0,t);activeMeasureIndex=tracks.indexOf(selected);});}
 function drag(card,t){let g=null,hold;card.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button,select,input,label,details'))return;g={id:e.pointerId,x:e.clientX,y:e.clientY,active:false,touch:e.pointerType==='touch'};card.setPointerCapture(e.pointerId);hold=setTimeout(()=>{if(g){g.active=true;card.classList.add('dragging');}},260);});card.addEventListener('pointermove',e=>{if(!g||e.pointerId!==g.id)return;if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)>7){if(g.touch){clearTimeout(hold);g=null;return;}g.active=true;card.classList.add('dragging');}if(!g.active)return;e.preventDefault();const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.multi-track');list.querySelectorAll('.drop-target').forEach(c=>c.classList.remove('drop-target'));if(target&&target!==card){g.target=target.dataset.trackId;target.classList.add('drop-target');}const r=pane.closest('.panel').getBoundingClientRect();if(e.clientY<r.top+40)pane.closest('.panel').scrollTop-=10;if(e.clientY>r.bottom-40)pane.closest('.panel').scrollTop+=10;});const finish=(e,cancel)=>{clearTimeout(hold);if(!g)return;const done=g;g=null;card.classList.remove('dragging');list.querySelectorAll('.drop-target').forEach(c=>c.classList.remove('drop-target'));if(card.hasPointerCapture(e.pointerId))card.releasePointerCapture(e.pointerId);if(done.active){card.addEventListener('click',e=>{e.stopImmediatePropagation();e.preventDefault();},{capture:true,once:true});if(!cancel&&done.target){const j=tracks.findIndex(t=>t.id===done.target);if(j>=0)move(t,j);}}};card.addEventListener('pointerup',e=>finish(e,false));card.addEventListener('pointercancel',e=>finish(e,true));}
 async function toggleMuteTrack(t){
  if(starting)return;
  const turningOn=!t.mute,wasSolo=turningOn&&solo===t.id,wasPlaying=isPlaying;
  if(wasSolo)stopMetronome();
  edit(()=>{t.mute=!t.mute;});
  if(wasSolo&&wasPlaying)await startMetronome();
 }
 async function toggleSoloTrack(t){
  if(starting)return;
  const wasPlaying=isPlaying,next=solo===t.id?null:t.id;
  stopMetronome();if(next&&t.mute)edit(()=>{t.mute=false;});choose(t);solo=next;
  if(wasPlaying||next)await startMetronome();else render();
 }
 async function previewTrack(t){if(starting)return;if(isPlaying&&solo===t.id){stopMetronome();return;}stopMetronome();if(t.mute)edit(()=>{t.mute=false;});choose(t);solo=t.id;await startMetronome();}
 async function start(){if(isPlaying||starting||!tracks.length)return;const requested=solo,token=++startRequest;starting=token;playbackStarting=true;updateTrainButton();render();try{await window.RENAX_CUSTOM_SAMPLES?.ready;await initAudio();const playing=requested?tracks.filter(t=>t.id===requested):tracks;await Promise.all(playing.map(async t=>{await ensureInstrumentBankReady(t.bank);await ensureVoiceMetronomeReady(t.bank);}));if(!active||token!==startRequest)return;isPlaying=true;window.RENAX_PLAYBACK?.start();solo=requested;scheduledMeasureLayouts=new WeakMap();const lead=playing.some(t=>SOUND_BANKS[t.bank]?.isVoice)?VOICE_MAX_ATTACK_SECONDS:0;clock=new RenaxMultiClock.Clock(audioCtx.currentTime+.05+lead,tempo);cursors=playing.map(RenaxMultiClock.cursor);runId++;playBtn.textContent='STOP';playBtn.classList.add('btn-cyan');playBtn.classList.remove('btn-primary');resetWorkTimer();startWorkTimer();updateTimerDisplay();schedule();render();}catch(error){console.error('MultiMétro: lecture indisponible',error);stop();window.RENAX_FEEDBACK?.error('Impossible de démarrer le son. Vérifiez la sortie audio et réessayez.',error);}finally{if(token===startRequest){starting=0;playbackStarting=false;updateTrainButton();render();}}}
 function stop(){window.RENAX_PLAYBACK?.stop();++runId;++startRequest;starting=0;playbackStarting=false;isPlaying=false;solo=null;clearTimeout(timerID);timerID=null;cursors=[];clock=null;for(const src of scheduledVoiceSources){try{src.stop();}catch{}}scheduledVoiceSources.clear();for(const out of liveOutputs)out.disconnect();liveOutputs.clear();playBtn.textContent='Start';playBtn.classList.remove('btn-cyan');playBtn.classList.add('btn-primary');sequencerContainer.querySelectorAll('.active').forEach(s=>s.classList.remove('active'));particles.length=0;pulses.length=0;beatDisplay.textContent='1';beatDisplay.classList.remove('pulse');clearProgressTrail();if(pctx&&canvas)clearParticleCanvas();resetWorkTimer();updateTimerDisplay();render();updateTrainButton();}
 function schedule(){if(!active||!isPlaying||!clock)return;clock.setTempo(tempo,audioCtx.currentTime);const lead=cursors.some(c=>SOUND_BANKS[c.model.bank]?.isVoice)?VOICE_MAX_ATTACK_SECONDS:0,horizon=clock.at(audioCtx.currentTime+scheduleAheadTime+lead),generation=runId;for(const c of cursors){if(!tracks.includes(c.model))continue;RenaxMultiClock.seek(c,clock.at(audioCtx.currentTime-.015));while(c.quarter<=horizon+1e-10){const event=RenaxMultiClock.next(c),t=c.model,time=clock.when(event.quarter),m=event.layout,state=t.beatStates[event.beat]?.[event.subIndex]??m.beatStates[event.beat]?.[event.subIndex]??0,group=SOUND_BANKS[t.bank]?.isVoice&&m.denominator>=16?m.denominator/4:1;
  // An amplitude average preserves track ratios without overloading on coherent transients.
  if(state&&!t.mute){const bank=SOUND_BANKS[t.bank]||SOUND_BANKS.clic,out=audioCtx.createGain();liveOutputs.add(out);out.gain.value=masterVolume*(BANK_GAINS[t.bank]??1)*(t.volume??1)/Math.max(1,cursors.filter(x=>!x.model.mute).length);out.connect(bank.isVoice?getVoiceMixDestination(audioCtx):getAudioMixDestination(audioCtx));bank.play(out,time,state,event.beat===0&&event.subIndex===0,{mode:'metronome',isMainBeat:event.subIndex===0,isOtherStrongBeat:isOtherStrongBeat(m,event.beat,event.subIndex),beatNumber:event.beat%group===0?Math.floor(event.beat/group)+1:0,subIndex:event.subIndex,beatDurationSec:4/m.denominator*60/tempo*group});setTimeout(()=>{out.disconnect();liveOutputs.delete(out);},Math.max(0,(time-audioCtx.currentTime+(bank.tail||1)+1)*1000));}
  if(tracks[activeMeasureIndex]===t&&event.subIndex===0)window.RENAX_PLAYBACK?.recordBeat(audioCtx,time);
  if(tracks[activeMeasureIndex]===t)scheduleVisualUpdate(activeMeasureIndex,0,time,{beat:event.beat,subIndex:event.subIndex,subdivisions:event.subdivisions,voiceGroupSize:group,durationMs:event.duration*60/tempo*1000});
  const delay=Math.max(0,(clock.visualWhen(event.quarter,window.RENAX_PLAYBACK?.delayMs(audioCtx)||0)-audioCtx.currentTime)*1000);setTimeout(()=>{if(!active||!isPlaying||generation!==runId)return;const card=list.querySelector('[data-track-id="'+t.id+'"]');if(card){card.classList.add('multi-sounding');card.querySelectorAll('.preview-dot').forEach(d=>d.classList.remove('multi-hit'));const dot=card.querySelectorAll('.preview-beat')[event.beat]?.children[event.subIndex];dot?.classList.add('multi-hit');}},delay);
 }}timerID=setTimeout(()=>{try{schedule();}catch(error){reportAudioFailure(error);}},lookahead);}
 window.RENAX_MULTI={requestName,get active(){return active;},render,start,stop,schedule,get solo(){return solo;},get generation(){return runId;},changed(){if(active){clearTimeout(dirtyTimer);commit();render();}}};
 const oldRender=renderSequencerList;renderSequencerList=function(...args){if(active)return render();return oldRender.apply(this,args);};const oldPreview=refreshMeasurePreviews;refreshMeasurePreviews=function(...args){const result=oldPreview.apply(this,args);if(active){commit();render();}return result;};
 const oldTempo=getEffectiveTempo;getEffectiveTempo=function(m){return active?tempo:oldTempo(m);};const oldActive=renderActiveMeasure;renderActiveMeasure=function(...args){const r=oldActive.apply(this,args);if(active&&tracks[activeMeasureIndex]){activeMeasureLabel.dataset.noTranslate='';activeMeasureLabel.textContent=tracks[activeMeasureIndex].name;syncPresetContext();}else{delete activeMeasureLabel.dataset.presetContext;activeMeasureLabel.removeAttribute('title');}return r;};
 const oldTrain=updateTrainButton;updateTrainButton=function(...args){const r=oldTrain.apply(this,args);if(active){trainBtn.disabled=true;trainBtn.title='Entraînement disponible dans Séquenceur';}return r;};
 const oldAppMode=setAppMode;setAppMode=function(...args){if(active)switchMode(false);return oldAppMode.apply(this,args);};
 document.querySelector('.song-tabs [data-pane="songs"]').addEventListener('click',()=>{if(active)switchMode(false);},true);
 document.addEventListener('input',e=>{if(!active)return;if(e.target===bpmSlider){for(const t of tracks)t.tempo=tempo;}clearTimeout(undoQueue);commit();});document.addEventListener('renax:sound-bank-ready',e=>{if(!active||!tracks[activeMeasureIndex])return;tracks[activeMeasureIndex].bank=e.detail.bank;clearTimeout(undoQueue);commit();render();});document.addEventListener('change',()=>{if(!active)return;clearTimeout(undoQueue);commit();render();});document.addEventListener('click',e=>{if(active&&!e.target.closest('#playBtn,.sequence-preview-play,.multi-mode-tabs,#undoBtn,#panicBtn')){clearTimeout(undoQueue);undoQueue=setTimeout(commit,200);}});
 document.addEventListener('click',e=>{if(!active)return;if(e.target.closest('#panicBtn')){e.preventDefault();e.stopImmediatePropagation();stopMetronome();edit(()=>{const track=tracks[activeMeasureIndex];if(!track)return;const fresh=createMeasure(track.numerator,track.denominator,tempo);for(const key of Object.keys(track))if(!['id','name','bank','mute','volume'].includes(key))delete track[key];Object.assign(track,fresh);});}else if(e.target.closest('#undoBtn')){e.preventDefault();e.stopImmediatePropagation();commit();if(!history.length)return;stopMetronome();const state=JSON.parse(history.pop());tracks=validate(state.tracks);tempo=state.bpm;currentBank=state.bank;measures=tracks;activeMeasureIndex=0;baseline=snapshot();bpmSlider.value=tempo;saveCurrentPreset();persist();choose(tracks[0]);render();syncUndo();}},true);
 const undo=document.getElementById('undoBtn');if(undo)new MutationObserver(syncUndo).observe(undo,{attributes:true,attributeFilter:['disabled']});
 window.addEventListener('pagehide',()=>{if(active)commit();});controls.hidden=list.hidden=library.hidden=true;sequence.setAttribute('aria-selected','true');multi.setAttribute('aria-selected','false');renderPresets();
})();


