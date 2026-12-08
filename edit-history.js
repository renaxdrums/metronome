// Reversible edit history for this page session.
(() => {
 const clone=v=>JSON.parse(JSON.stringify(v)),wrapper=document.querySelector('.sequencer-wrapper');
 const toolbar=document.createElement('div');toolbar.className='reset-undo-tools';
 const undo=document.createElement('button');undo.type='button';undo.id='undoBtn';undo.title='Annuler la dernière modification';undo.setAttribute('aria-label',undo.title);
 undo.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12"/></svg>';
 toolbar.append(panicBtn,undo);wrapper.append(toolbar);
 const eraser='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 3 7 7-10 10H6l-4-4L14 3ZM7 11l7 7M11 20h10"/></svg>';
 function resetIcon(){const label=training.engaged?"Arrêter l'entraînement":document.body.dataset.workspace==='sequence'?'Effacer les subdivisions du bloc':'Réinitialiser';panicBtn.title=label;panicBtn.setAttribute('aria-label',label);if(panicBtn.querySelector('svg'))return;panicBtn.innerHTML=training.engaged?'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>':eraser;}
 resetIcon();new MutationObserver(resetIcon).observe(panicBtn,{childList:true});new MutationObserver(resetIcon).observe(document.body,{attributes:true,attributeFilter:['data-workspace']});
 const settings=['trainStart','trainEnd','trainDuration','trainDurationUnit','trainStep','trainInterval','trainIntervalUnit'];
 function snapshot(){const songs=window.RENAX_SONGS;return {mode:appMode,metro:clone(songs?.loaded?songs.loaded.previous:metronomeMeasures),poly:clone(polyrhythmMeasures),active:activeMeasureIndex,tempo,bank:currentBank,volume:masterVolume,silent:silentModeEnabled,clickMeasures,silentMeasures,direction:training.direction,training:window.RENAX_TRAINING?.editState,fields:Object.fromEntries(settings.map(id=>[id,document.getElementById(id)?.value])),library:songs?clone(songs.library):null,navigation:songs?.navigation};}
 function signature(s){const {active,navigation,tempo,...edit}=s;return JSON.stringify(edit);}
 let restoring=false,pending=null,baseline=snapshot(),history=[],trackTempoGroup=false;
 const workspaceHistories=new Map();let workspace='metronome';
 let identity=window.RENAX_STORAGE?.scope||'guest';
 function resetIdentity(){
  const next=window.RENAX_STORAGE?.scope||'guest';
  if(next===identity)return;
  identity=next;clearTimeout(pending);pending=null;trackTempoGroup=false;
  history=[];workspaceHistories.clear();baseline=snapshot();sync();
 }
 function resetAfterScopeSwitch(){
  identity=window.RENAX_STORAGE?.scope||'guest';clearTimeout(pending);pending=null;
  trackTempoGroup=false;history=[];workspaceHistories.clear();baseline=snapshot();sync();
 }
 window.addEventListener('renax-storage',resetIdentity);
 window.addEventListener('renax-navigation-restored',resetAfterScopeSwitch);
 function beginTrackTempo(){if(trackTempoGroup||restoring)return;commit();trackTempoGroup=true;}
 function endTrackTempo(){if(!trackTempoGroup)return;trackTempoGroup=false;commit();}
 window.RENAX_EDIT_HISTORY={beginTrackTempo,endTrackTempo,undoTrackTempo(){endTrackTempo();undo.onclick();},leaveWorkspace(){endTrackTempo();commit();workspaceHistories.set(workspace,history);},enterWorkspace(next){trackTempoGroup=false;clearTimeout(pending);pending=null;workspace=next;history=workspaceHistories.get(next)||[];baseline=snapshot();sync();}};
 function sync(){undo.disabled=!history.length;undo.setAttribute('aria-disabled',String(undo.disabled));}
 function commit(){clearTimeout(pending);pending=null;resetIdentity();if(restoring||trackTempoGroup)return;const next=snapshot();if(signature(next)!==signature(baseline)){history.push({before:baseline,after:next,identity});if(history.length>100)history.shift();}baseline=next;sync();}
 function queue(){if(restoring||trackTempoGroup)return;clearTimeout(pending);pending=setTimeout(commit,200);}
 document.addEventListener('change',queue,true);
 document.addEventListener('input',e=>{if(e.target.matches('#volumeSlider,#bpmSlider,.measure-tempo-input,.training-fields input'))queue();},true);
 document.addEventListener('click',e=>{if(!e.target.closest('#undoBtn,#playBtn,#trainBtn'))queue();},true);
 window.addEventListener('renax-library-edited',queue);
 document.addEventListener('pointerup',()=>{if(pending)queue();});
 undo.onclick=()=>{
  endTrackTempo();commit();if(!history.length)return;
  const entry=history.pop();if(entry.identity!==identity){resetAfterScopeSwitch();return;}
  restoring=true;const s=entry.before,after=entry.after,songs=window.RENAX_SONGS,now=snapshot();
  const differs=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
  const revert=key=>differs(s[key],after[key])&&!differs(now[key],after[key]);
  try{
   stopMetronome();endTraining();
   if(revert('library')&&s.library){songs?.replaceLibrary(clone(s.library),true);RENAX_STORAGE.write(s.library);window.dispatchEvent(new Event('renax-library-edited'));}
   if(revert('metro'))metronomeMeasures=clone(s.metro);
   if(revert('poly'))polyrhythmMeasures=clone(s.poly);
   if(revert('mode'))setAppMode(s.mode);
   measures=appMode==='metronome'?metronomeMeasures:polyrhythmMeasures;
   activeMeasureIndex=Math.max(0,Math.min(revert('active')?s.active:activeMeasureIndex,measures.length-1));
   if(revert('tempo'))tempo=s.tempo;
   if(revert('bank')){currentBank=s.bank;soundBankSel.value=s.bank;syncNumbox(soundBankSel);}
   if(revert('volume')){masterVolume=s.volume;volumeSlider.value=Math.round(s.volume*100);volumeValue.textContent=volumeSlider.value+'%';}
   if(revert('clickMeasures')){clickMeasures=s.clickMeasures;clickMeasureCountSel.value=String(clickMeasures);syncNumbox(clickMeasureCountSel);}
   if(revert('silentMeasures')){silentMeasures=s.silentMeasures;silentMeasureCountSel.value=String(silentMeasures);syncNumbox(silentMeasureCountSel);}
   if(revert('silent'))setSilentMode(s.silent);
   if(revert('direction')){training.direction=s.direction;dirToggle.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.dir===s.direction));}
   for(const [id,value] of Object.entries(s.fields))if(differs(value,after.fields[id])&&!differs(now.fields[id],after.fields[id])){const e=document.getElementById(id);if(e&&value!==undefined){e.value=value;if(e.tagName==='SELECT')syncNumbox(e);}}
   if(revert('training'))window.RENAX_TRAINING?.restoreEditState(s.training);
   renderSequencerList();renderActiveMeasure();refreshMeasurePreviews();syncTempoUI(measures[activeMeasureIndex]);updateVoiceGroupLabel();resetCustomizationTimer();resetIcon();
  }finally{restoring=false;baseline=snapshot();sync();}
 };
 sync();
})();
