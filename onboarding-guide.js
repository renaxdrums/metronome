/* Contextual guidance. The guide never changes musical state. */
(() => {
 'use strict';
 const footer=document.querySelector('footer');
 if(!footer)return;
 const button=document.createElement('button');
 button.id='renaxGuideToggle';button.type='button';button.setAttribute('aria-pressed','false');
 button.setAttribute('aria-label','Activer le guide interactif');
 button.title='Guide interactif';
 button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></svg>';
 // Keep the guide in the transport grid on small screens; the desktop
 // positioning remains relative to the footer.
 (footer.querySelector('.studio-transport')||footer).append(button);
 const tip=document.createElement('div');tip.id='renaxGuideTooltip';tip.setAttribute('role','tooltip');
 // Older Android WebViews have neither the Popover API nor :popover-open.
 const hasPopover=typeof tip.showPopover==='function'&&typeof tip.hidePopover==='function';
 if(hasPopover)tip.setAttribute('popover','manual');tip.dataset.noTranslate='';tip.hidden=true;
 const heading=document.createElement('strong'),description=document.createElement('span'),hint=document.createElement('small');
 hint.className='guide-touch-hint';hint.hidden=true;hint.textContent='Retouche pour utiliser cette commande.';
 tip.append(heading,description,hint);document.body.append(tip);
 // The selectors target native controls, including dynamically generated numboxes.
 const clock=document.getElementById('trainTimer');
 if(clock){clock.tabIndex=0;clock.setAttribute('aria-label','Chronomètre');}
 const topics=[
  ['#polyNumerator,#polyDenominator,[aria-label^="Pulsations"],.poly-lane-field select','Nombre de pulsations','Définis le nombre de pulsations de cette voix sur le même cycle que les autres voix.'],
  ['#bpmDisplay','Tempo (BPM)','Nombre de battements par minute. Clique sur la valeur pour saisir le tempo manuellement.'],
  ['#tempoFader,#bpmSlider','Tempo (BPM)','Nombre de battements par minute. Glisse le curseur pour régler le tempo.'],
  ['.measure-tempo-input,.song-inline-field select[aria-label="Tempo (BPM)"]','Tempo (BPM)','Nombre de battements par minute. Choisis le tempo de cette mesure ou section.'],
  ['#mobileTrainingBpm','Tempo (BPM)','Ouvre les réglages du tempo.'],
  ['#tempoDecrease,#tempoIncrease','Ajustement du tempo','Diminue ou augmente la vitesse d’un BPM à chaque activation.'],
  ['#tempoRangeTrigger,#tempoRangeExtend','Plage du tempo','Étends la plage du curseur jusqu’à 999 BPM ou reviens à la plage habituelle.'],
  ['#tapBtn','Tap Tempo','Tape régulièrement au rythme souhaité : le métronome calcule le tempo à partir de tes frappes.'],
  ['#activeNumerator,[aria-label^="Numérateur mesure"],.song-inline-field select[aria-label="Temps"]','Numérateur','Nombre de temps dans la mesure.'],
  ['#activeDenominator,[aria-label^="Dénominateur mesure"],.song-inline-field select[aria-label="Unité"]','Dénominateur','Indique la figure de note qui sert d’unité de base pour construire la mesure.'],
  ['#soundBank,.multi-bank-row select','Banque de sons','Choisis le son du clic.'],
  ['#volumeSlider,#volumeValue','Volume','Le volume général se règle sur ton appareil.'],
  ['.multi-volume-row input','Volume','Règle le niveau sonore de cette piste.'],
  ['#scoreMetronomeBtn','Vue circulaire','Visualise les temps et leurs subdivisions autour du cercle. Le curseur suit la pulsation.'],
  ['#scorePartitionBtn','Vue partition','Affiche le motif rythmique en notation musicale.'],
  ['#scoreEditBtn','Éditer la partition','Ouvre les outils de notation pour modifier les figures, les silences et les subdivisions. Touche une note pour la sélectionner.'],
  ['#scoreFreeMeasureBtn','Mesure libre','Active ou désactive le mode de saisie libre de la mesure.'],
  ['#workspaceMobileViews [data-pane=visu]','Visualisation','Affiche le séquenceur circulaire ou la partition du module actif.'],
  ['#workspaceMobileViews [data-pane=training]','Paramètres','Affiche les réglages de ton entraînement.'],
  ['#panicBtn','Réinitialiser','Rétablis le rythme de la mesure active. Dans le séquenceur, seule la mesure sélectionnée est réinitialisée.'],
  ['#undoBtn','Annuler','Reviens à la dernière modification du module actif.'],
  ['.step','Éditer un temps','Sélectionne le temps pour choisir son nombre de subdivisions et régler chaque clic ou accent.'],
  ['.poly-dot','Voix polyrythmique','Sélectionne une pulsation de cet anneau pour modifier ses subdivisions, ses accents ou le son de cette voix.'],
  ['.subdivision-dot,.poly-beat-pad,.beat-editor-pad,#beatEditorPads button,[data-state][role="button"]','Subdivision','Les états représentent silence, clic principal, second clic et accent. Change l’état pour construire ton motif.'],
  ['[aria-label*="Nombre de voix"],[aria-label*="Nombre de voies"],[id*="polyVoiceCount"]','Nombre de voix','Ajoute ou retire des voix simultanées pour travailler des rapports rythmiques tels que 5:4:3.'],
  ['[aria-label^="Son de la voie"]','Son de la voix','Attribue un son distinct à cette voix pour mieux entendre chaque rythme.'],
  ['#beatEditorDivision,[aria-label*="Subdivisions du temps"],[aria-label*="Diviser le temps"],[aria-label*="Subdivision du temps"]','Diviser le temps','Choisis le nombre de parties égales du temps, puis active les clics souhaités.'],
  ['#trainingMode-progressive','Entraînement progressif','Le tempo évolue continuellement du BPM de départ au BPM final selon la durée et la courbe choisies.'],
  ['#trainingMode-steps','Entraînement par paliers','Le tempo évolue par étapes : définis un écart de BPM et la durée de chaque palier.'],
  ['#trainStart','Tempo de départ','Vitesse de la première étape de ton entraînement.'],
  ['#trainEnd','Tempo final','Vitesse à atteindre à la fin de ton entraînement.'],
  ['#trainDuration,#trainDurationUnit','Durée','Temps total pendant lequel le tempo progresse. Choisis l’unité et la valeur.'],
  ['#trainStep','Écart par palier','Nombre de BPM ajoutés ou retirés à chaque changement de palier.'],
  ['#trainInterval,#trainIntervalUnit','Durée du palier','Nombre de mesures, secondes ou minutes avant le prochain changement de tempo.'],
  ['#dirToggle button','Sens de variation','Choisis de commencer lentement et accélérer, ou de commencer rapidement et ralentir.'],
  ['.training-curve-select summary,.training-curve-menu button','Courbe du tempo','Détermine la façon dont la vitesse évolue pendant l’entraînement.'],
  ['#trainBtn,#trainingVisualBtn','Lancer l’entraînement','Démarre la progression avec les paramètres choisis. Appuie à nouveau pour arrêter.'],
  ['#sequenceAddMeasure,#measureCount','Nouvelle mesure','Ajoute une mesure indépendante : tu peux choisir sa signature, son tempo et ses subdivisions.'],
  ['.sequence-phase-button','Déphasage du clic','Décale les clics du bloc vers la droite d’une valeur rythmique choisie sans changer sa durée ni son tempo.'],
  ['#sequencePlaybackMode','Mode de lecture','Choisis entre la répétition en boucle et une lecture unique de la séquence.'],
  ['.song-block-play,.song-direct-play,.playlist-direct-play','Lecture','Écoute uniquement le bloc, le morceau ou la playlist sélectionnés.'],
  ['.song-selected-open','Ouvrir le track','Ouvre le morceau pour modifier ses sections.'],
  ['.sequence-more summary,.multi-more summary,.song-more[aria-haspopup="menu"]','Options','Ouvre les actions propres au bloc, à la piste ou au morceau sélectionné.'],
  ['.measure-card:not(.multi-track):not(.multi-preset-card)','Mesure','Choisis ce bloc pour modifier indépendamment sa métrique, son tempo et son rythme.'],
  ['#silentToggle,.silent-collapse','Mesures vides','Alterne des mesures avec clic et des mesures silencieuses pour travailler ta pulsation interne.'],
  ['#clickMeasureCount,#silentMeasureCount','Durée du cycle','Choisis combien de mesures sont jouées et combien restent silencieuses.'],
  ['.multi-add','Nouvelle piste','Ajoute une piste indépendante avec sa propre signature, son motif et son son.'],
  ['.multi-preset-open,.multi-preset-card','Presets','Enregistre tes propres réglages pour les retrouver dans ce module.'],
  ['[aria-label^="Solo"],.multi-solo','Solo','Écoute cette piste seule pour vérifier son motif.'],
  ['[aria-label^="Mute"],[aria-label*="Muet"],.multi-mute','Couper la piste','Coupe ou rétablis le clic de cette piste sans supprimer ses réglages.'],
  ['#songAmorceBtn','Guide vocal','Annonce les changements de section avant leur arrivée pour t’aider à suivre la structure du morceau.'],
  ['.song-next-toggle','Enchaîner les tracks','Permet de poursuivre automatiquement avec le morceau suivant de la playlist.'],
  ['.song-count-in-button,#trainingCountIn','Décompte','Active un compte préparatoire avant de commencer.'],
  ['.track-create','Nouveau track','Crée un morceau puis organise ses sections avec leur propre nombre de mesures, métrique et tempo.'],
  ['.song-inline-field select[aria-label="Mesures"]','Nombre de mesures','Choisis combien de mesures dure cette section ou ce décompte.'],
  ['.song-ramp-toggle input','Variation du tempo','Active une accélération ou un ralentissement dans cette section.'],
  ['.song-ramp-target select','Tempo cible','Choisis la vitesse atteinte au terme de la variation.'],
  ['.song-curve-select summary,.song-curve-option','Courbe du tempo','Détermine la façon dont la vitesse évolue pendant la section.'],
  ['.song-block-header','Section du morceau','Sélectionne un bloc pour régler son rythme, son nombre de mesures et son tempo.'],
  ['.song-playlist-card,.playlist-choice','Playlist / track','Sélectionne une playlist ou un morceau. Rouvre-le pour modifier ses sections.'],
  ['#workspacePresetBar summary,#workspacePresetBar select,#workspacePresetBar input,#workspacePresetBar button','Presets','Enregistre tes propres réglages pour les retrouver dans ce module.'],
  ['#playBtn,.sequence-preview-play','Lecture','Démarre ou arrête la lecture. Les petits boutons de lecture permettent d’écouter un bloc ou un preset.'],
  ['#workspaceTimer,#trainTimer','Chronomètre','Indique le temps écoulé depuis le démarrage du métronome.'],
  ['#experienceToggle','Essential / Pro','Essential simplifie le métronome ; Pro donne accès à l’ensemble des modules et réglages.'],
  ['#fullscreenBtn','Plein écran','Affiche l’instrument en plein écran pour une meilleure lisibilité.'],
  ['#index2SettingsBtn','Paramètres','Accède aux thèmes, langues et autres réglages de l’application.'],
  ['#directAccountBtn','Compte','Gère la connexion et les sauvegardes de ton compte.'],
  ['#workspaceNav button[data-workspace="metronome"]','Métronome',''],
  ['#workspaceNav button[data-workspace="polyrhythm"]','Polyrythmie',''],
  ['#workspaceNav button[data-workspace="training"]','Entraînement',''],
  ['#workspaceNav button[data-workspace="sequence"]','Séquenceur',''],
  ['#workspaceNav button[data-workspace="multi"]','Multipiste',''],
  ['#workspaceNav button[data-workspace="tracks"]','Track','']
 ];
 let active=false,target=null,originalTitle=null,previousDescription=null,showTimer=0,touchTarget=null,touchPassTarget=null;
 const hide=()=>{
  clearTimeout(showTimer);showTimer=0;
  if(target){
   if(originalTitle!==null&&!target.hasAttribute('title'))target.setAttribute('title',originalTitle);
   if(previousDescription===null)target.removeAttribute('aria-describedby');else target.setAttribute('aria-describedby',previousDescription);
  }
  target=null;originalTitle=null;previousDescription=null;
  if(hasPopover&&tip.matches(':popover-open'))tip.hidePopover();tip.hidden=true;
 };
 function resolve(element){
  if(!(element instanceof Element)||element.closest('#renaxGuideTooltip,.numbox-menu,#renaxTempoDialog'))return null;
  const control=element.closest('button,input,select,summary,a,[role="button"],#bpmDisplay,.poly-dot,.subdivision-dot,#workspaceTimer,#trainTimer,#volumeValue,.measure-card,.song-block-header,.song-playlist-card,.playlist-choice');
  const titled=element.closest('[title]');
  if(!active)return titled&&titled.getAttribute('title')?.trim()?{element:titled,label:titled.getAttribute('title'),detail:''}:null;
  if(!control&&!titled)return null;
  const el=control||titled;
  const native=el.matches('.numbox-button')?el.closest('.numbox-custom')?.querySelector('select,input'):el;
  if(el.matches('#workspaceMobileViews [data-pane=seq]')){
   const pane={multi:['Pistes','Affiche les pistes : ajoute une piste, sélectionne-la et règle son rythme, son niveau et son son.'],tracks:['Playlist','Affiche la playlist et les morceaux pour modifier leurs sections.'],sequence:['Mesures','Affiche les mesures du séquenceur pour les sélectionner et les modifier.']}[document.body.dataset.workspace];
   if(pane)return {element:el,label:pane[0],detail:pane[1]};
  }
  const topic=topics.find(([sel])=>el.matches(sel)||native?.matches(sel));
  if(topic){
   if(el.id==='bpmDisplay'&&el.getAttribute('aria-disabled')==='true')return {element:el,label:topic[1],detail:'Nombre de battements par minute. La saisie manuelle est indisponible pendant le contrôle automatique du tempo.'};
   return {element:el,label:topic[1],detail:topic[2]};
  }
  const label=el.getAttribute('aria-label')||native?.getAttribute('aria-label')||el.getAttribute('title')||el.textContent?.trim();
  return label&&label.length<100?{element:el,label,detail:el.getAttribute('title')&&el.getAttribute('title')!==label?el.getAttribute('title'):''}:null;
 }
 function position(){
  if(!target||!target.isConnected){hide();return;}
  const r=target.getBoundingClientRect(),width=tip.offsetWidth,height=tip.offsetHeight,margin=10;
  if(!r.width||!r.height||r.bottom<0||r.top>innerHeight){hide();return;}
  const maxX=Math.max(margin,innerWidth-width-margin),maxY=Math.max(margin,innerHeight-height-margin),gap=8;
  const clamp=(n,max)=>Math.max(margin,Math.min(max,n));
  const visibleRect=element=>{
   if(element.closest('#renaxGuideTooltip')||getComputedStyle(element).visibility!=='visible')return null;
   const b=element.getBoundingClientRect();return b.width&&b.height&&b.right>0&&b.bottom>0&&b.left<innerWidth&&b.top<innerHeight?b:null;
  };
  // Avoid covering command rows (including the pencil and reset toolbar).
  // Search around their edges as well as the target's immediate neighbors.
  const obstacles=[...document.querySelectorAll('button,input,select,summary,a[href],[role="button"],.studio-stage-head,.studio-workbar,.studio-deck,.studio-transport')].map(visibleRect).filter(Boolean);
  const artwork=[...document.querySelectorAll('#rhythmScore,#sequencerContainer')].map(visibleRect).filter(Boolean);
  const xs=new Set([clamp(r.left+(r.width-width)/2,maxX),clamp(r.left,maxX),clamp(r.right-width,maxX),clamp(r.right+gap,maxX),clamp(r.left-width-gap,maxX),margin,maxX]);
  const ys=new Set([clamp(r.bottom+gap,maxY),clamp(r.top-height-gap,maxY),margin,maxY]);
  for(const b of [...obstacles,...artwork]){ys.add(clamp(b.bottom+gap,maxY));ys.add(clamp(b.top-height-gap,maxY));}
  const intersection=(x,y,b)=>Math.max(0,Math.min(x+width,b.right)-Math.max(x,b.left))*Math.max(0,Math.min(y+height,b.bottom)-Math.max(y,b.top));
  let best=null;
  for(const x of xs)for(const y of ys){
   const overlap=obstacles.reduce((n,b)=>n+intersection(x,y,b),0)+intersection(x,y,r)*4;
   const visual=artwork.reduce((n,b)=>n+intersection(x,y,b),0);
   const distance=Math.hypot(x+width/2-r.left-r.width/2,y+height/2-r.top-r.height/2);
   const score=overlap*10000+visual*2+distance;
   if(!best||score<best.score)best={x,y,score};
  }
  tip.style.setProperty('--guide-x',best.x+'px');tip.style.setProperty('--guide-y',best.y+'px');
 }
 function show(info,delay=0){
  if(!info||info.element===target)return;
  hide();target=info.element;originalTitle=target.getAttribute('title');previousDescription=target.getAttribute('aria-describedby');
  if(originalTitle!==null)target.removeAttribute('title');
  heading.textContent=info.label;description.textContent=info.detail;description.hidden=!info.detail;hint.hidden=!info.touchHint;
  const reveal=()=>{
   if(!target||!target.isConnected)return hide();
   const ids=[previousDescription,tip.id].filter(Boolean).join(' ');target.setAttribute('aria-describedby',ids);
   tip.hidden=false;if(hasPopover)tip.showPopover();position();
  };
  if(delay)showTimer=setTimeout(reveal,delay);else reveal();
 }
 function setActive(value){
  active=value;hide();touchTarget=null;touchPassTarget=null;
  button.setAttribute('aria-pressed',String(value));button.setAttribute('aria-label',value?'Désactiver le guide interactif':'Activer le guide interactif');
  button.title=value?'Guide activé':'Guide interactif';
  if(value)show({element:button,label:'Guide interactif activé',detail:matchMedia('(hover: none)').matches?'Touche une commande pour afficher son aide, puis retouche-la pour l’utiliser.':'Survole une commande ou place le focus dessus pour découvrir son rôle. Clique sur i pour quitter.'});
 }
 button.addEventListener('click',()=>setActive(!active));
 document.addEventListener('pointerover',event=>{if(event.pointerType==='touch')return;const info=resolve(event.target);if(info)show(info,active?160:450);else hide();});
 document.addEventListener('pointerout',event=>{if(event.pointerType==='touch'||!target)return;if(!target.contains(event.relatedTarget))hide();});
 document.addEventListener('focusin',event=>{if(touchPassTarget?.contains(event.target))return;const info=resolve(event.target);if(info&&(active||event.target.matches(':focus-visible')))show(info);});
 document.addEventListener('focusout',event=>{if(target&&!target.contains(event.relatedTarget))hide();});
 document.addEventListener('pointerdown',event=>{
  touchTarget=null;touchPassTarget=null;
  if(event.pointerType!=='touch'){hide();return;}
  if(!active||button.contains(event.target)){hide();return;}
  const info=resolve(event.target);
  if(!info){hide();return;}
  // The second tap on the explained control follows the native pointer and
  // click path. No simulated click, no change to the editor/audio handlers.
  if(target===info.element&&!tip.hidden){touchPassTarget=info.element;hide();return;}
  touchTarget=info.element;
  event.preventDefault();event.stopImmediatePropagation();show({...info,touchHint:true});
 },true);
 document.addEventListener('click',event=>{
  if(touchPassTarget?.contains(event.target)){touchPassTarget=null;hide();return;}
  if(active&&touchTarget&&touchTarget.contains(event.target)&&event.detail!==0){event.preventDefault();event.stopImmediatePropagation();}
  touchTarget=null;
 },true);
 document.addEventListener('pointercancel',()=>{touchTarget=null;touchPassTarget=null;hide();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'){hide();touchTarget=null;touchPassTarget=null;}},true);
 document.addEventListener('scroll',hide,true);
 addEventListener('resize',hide);addEventListener('blur',hide);document.addEventListener('fullscreenchange',hide);
 // Preserve top-layer hit testing: never leave a tooltip over a newly opened menu.
 document.addEventListener('toggle',event=>{if(event.target!==tip)hide();},true);
 new MutationObserver(hide).observe(document.body,{attributes:true,attributeFilter:['data-workspace','data-mobile-pane']});
})();

/* Manual tempo entry uses the same input event as the existing tempo fader. */
(() => {
 'use strict';
 const display=document.getElementById('bpmDisplay'),slider=document.getElementById('bpmSlider');
 if(!display||!slider)return;
 const dialog=document.createElement('dialog');
 dialog.id='renaxTempoDialog';dialog.setAttribute('aria-labelledby','renaxTempoLabel');
 dialog.innerHTML='<form><label id="renaxTempoLabel" for="renaxTempoInput">Tempo (BPM)</label><input id="renaxTempoInput" type="number" inputmode="numeric" min="2" max="999" step="1" required autofocus><div class="renax-tempo-actions"><button type="button" class="btn" data-tempo-cancel>Annuler</button><button type="submit" class="btn btn-primary">Valider</button></div></form>';
 document.body.append(dialog);
 const input=dialog.querySelector('input'),form=dialog.querySelector('form');
 const locked=()=>slider.disabled||training.engaged;
 const sync=()=>{
  const disabled=locked();display.setAttribute('aria-disabled',String(disabled));
  display.tabIndex=disabled?-1:0;
  display.setAttribute('aria-label',(disabled?'Tempo ':'Modifier le tempo : ')+display.textContent.trim());
  if(disabled&&dialog.open)dialog.close();
 };
 display.setAttribute('role','button');display.setAttribute('aria-haspopup','dialog');
 function open(){
  if(locked()||dialog.open)return;
  if(typeof closeAllNumboxes==='function')closeAllNumboxes();
  input.min=slider.min;input.max=slider.max;input.value=slider.value;
  (document.fullscreenElement||document.body).append(dialog);
  dialog.showModal();input.focus();input.select();
 }
 display.addEventListener('click',open);
 display.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();open();}});
 dialog.querySelector('[data-tempo-cancel]').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 form.addEventListener('submit',e=>{
  e.preventDefault();if(locked()){dialog.close();return;}
  if(!input.reportValidity())return;
  if(input.value!==slider.value){slider.value=input.value;slider.dispatchEvent(new Event('input',{bubbles:true}));}
  dialog.close();
 });
 new MutationObserver(sync).observe(display,{childList:true});
 new MutationObserver(sync).observe(slider,{attributes:true,attributeFilter:['disabled']});
 new MutationObserver(()=>{if(dialog.open)dialog.close();}).observe(document.body,{attributes:true,attributeFilter:['data-workspace']});
 sync();
})();
