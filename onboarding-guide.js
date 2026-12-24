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
 footer.append(button);
 const tip=document.createElement('div');tip.id='renaxGuideTooltip';tip.setAttribute('role','tooltip');
 tip.setAttribute('popover','manual');tip.dataset.noTranslate='';tip.hidden=true;
 const heading=document.createElement('strong'),description=document.createElement('span');
 tip.append(heading,description);document.body.append(tip);
 // The selectors target native controls, including dynamically generated numboxes.
 const topics=[
  ['#bpmDisplay,#tempoFader,#bpmSlider','Tempo (BPM)','Le nombre de battements par minute (BPM). 120 BPM correspond à deux pulsations par seconde. Glisse le curseur ou clique sur la valeur pour régler la vitesse.'],
  ['#tempoDecrease,#tempoIncrease','Ajustement du tempo','Diminue ou augmente la vitesse d’un BPM à chaque activation.'],
  ['#tempoRangeTrigger,#tempoRangeExtend','Plage du tempo','Étends la plage du curseur jusqu’à 999 BPM ou reviens à la plage habituelle.'],
  ['#tapBtn','Tap Tempo','Tape régulièrement au rythme souhaité : le métronome calcule le tempo à partir de tes frappes.'],
  ['#activeNumerator','Numérateur','Nombre de temps dans la mesure. Par exemple, 5/8 contient cinq croches.'],
  ['#activeDenominator','Dénominateur','Unité rythmique de la mesure : 4 = noire, 8 = croche, 16 = double croche.'],
  ['#soundBank','Banque de sons','Choisis le son du clic. Dans Multipiste, chaque piste peut utiliser son propre son.'],
  ['#volumeSlider,.multi-volume-row input','Volume','Règle le niveau sonore sans modifier le tempo ou le motif rythmique.'],
  ['#scoreMetronomeBtn','Vue circulaire','Visualise les temps et leurs subdivisions autour du cercle. Le curseur suit la pulsation.'],
  ['#scorePartitionBtn','Vue partition','Affiche le motif rythmique en notation musicale.'],
  ['#panicBtn','Réinitialiser','Rétablis le rythme de la mesure active. Dans le séquenceur, seule la mesure sélectionnée est réinitialisée.'],
  ['#undoBtn','Annuler','Reviens à la dernière modification du module actif.'],
  ['.step','Éditer un temps','Sélectionne le temps pour choisir son nombre de subdivisions et régler chaque clic ou accent.'],
  ['.poly-dot','Voix polyrythmique','Sélectionne une pulsation de cet anneau pour modifier ses subdivisions, ses accents ou le son de cette voix.'],
  ['.subdivision-dot,.poly-beat-pad,.beat-editor-pad,[data-state][role="button"]','Subdivision','Les états représentent silence, clic principal, second clic et accent. Change l’état pour construire ton motif.'],
  ['#polyNumerator,#polyDenominator,[aria-label^="Pulsations"]','Nombre de pulsations','Définis le nombre de pulsations de cette voix sur le même cycle que les autres voix.'],
  ['[aria-label*="Nombre de voix"],[aria-label*="Nombre de voies"],[id*="polyVoiceCount"]','Nombre de voix','Ajoute ou retire des voix simultanées pour travailler des rapports rythmiques tels que 5:4:3.'],
  ['[aria-label^="Son de la voie"]','Son de la voix','Attribue un son distinct à cette voix pour mieux entendre chaque rythme.'],
  ['[aria-label*="Subdivisions du temps"],[aria-label*="Diviser le temps"],[aria-label*="Subdivision du temps"]','Diviser le temps','Choisis le nombre de parties égales du temps, puis active les clics souhaités.'],
  ['#trainingMode-progressive','Entraînement progressif','Le tempo évolue continuellement du BPM de départ au BPM final selon la durée et la courbe choisies.'],
  ['#trainingMode-steps','Entraînement par paliers','Le tempo évolue par étapes : définis un écart de BPM et la durée de chaque palier.'],
  ['#trainStart','Tempo de départ','Vitesse de la première étape de ton entraînement.'],
  ['#trainEnd','Tempo final','Vitesse à atteindre à la fin de ton entraînement.'],
  ['#trainDuration,#trainDurationUnit','Durée','Temps total pendant lequel le tempo progresse. Choisis l’unité et la valeur.'],
  ['#trainStep','Écart par palier','Nombre de BPM ajoutés ou retirés à chaque changement de palier.'],
  ['#trainInterval,#trainIntervalUnit','Durée du palier','Nombre de mesures, secondes ou minutes avant le prochain changement de tempo.'],
  ['#dirToggle button','Sens de variation','Choisis de commencer lentement et accélérer, ou de commencer rapidement et ralentir.'],
  ['.training-curve-select summary,.training-curve-menu button','Courbe du tempo','Détermine la façon dont la vitesse évolue pendant l’entraînement.'],
  ['#trainingCountIn','Décompte','Active un compte préparatoire avant de commencer l’entraînement.'],
  ['#trainBtn','Lancer l’entraînement','Démarre la progression avec les paramètres choisis. Appuie à nouveau pour arrêter.'],
  ['#sequenceAddMeasure,#measureCount','Nouvelle mesure','Ajoute une mesure indépendante : tu peux choisir sa signature, son tempo et ses subdivisions.'],
  ['.sequence-phase-button','Déphasage du clic','Décale les clics du bloc vers la droite d’une valeur rythmique choisie sans changer sa durée ni son tempo.'],
  ['#sequencePlaybackMode','Mode de lecture','Choisis entre la répétition en boucle et une lecture unique de la séquence.'],
  ['.sequence-more summary,.multi-more summary,.song-more','Options','Ouvre les actions propres au bloc, à la piste ou au morceau sélectionné.'],
  ['.measure-card:not(.multi-track):not(.multi-preset-card)','Mesure','Choisis ce bloc pour modifier indépendamment sa métrique, son tempo et son rythme.'],
  ['#silentToggle,.silent-collapse','Mesures vides','Alterne des mesures avec clic et des mesures silencieuses pour travailler ta pulsation interne.'],
  ['#clickMeasureCount,#silentMeasureCount','Durée du cycle','Choisis combien de mesures sont jouées et combien restent silencieuses.'],
  ['.multi-add','Nouvelle piste','Ajoute une piste indépendante avec sa propre signature, son motif et son son.'],
  ['.multi-preset-open,.multi-preset-card','Preset multipiste','Ouvre une configuration multipiste enregistrée, comme la Démo fournie.'],
  ['[aria-label^="Solo"],.multi-solo','Solo','Écoute cette piste seule pour vérifier son motif.'],
  ['.multi-bank-row select','Son de la piste','Choisis un son pour cette piste, même pendant la lecture.'],
  ['[aria-label^="Mute"],[aria-label*="Muet"],[aria-label*="Son de la piste"],.multi-mute','Piste','Choisis le son ou coupe/rétablis le clic de cette piste sans supprimer ses réglages.'],
  ['#songAmorceBtn','Guide vocal','Annonce les changements de section avant leur arrivée pour t’aider à suivre la structure du morceau.'],
  ['.song-next-toggle','Enchaîner les tracks','Permet de poursuivre automatiquement avec le morceau suivant de la playlist.'],
  ['.song-count-in-button','Décompte','Active un décompte avant le début du morceau.'],
  ['.track-create','Nouveau track','Crée un morceau puis organise ses sections avec leur propre nombre de mesures, métrique et tempo.'],
  ['.song-block-header','Section du morceau','Sélectionne un bloc pour régler son rythme, son nombre de mesures et son tempo.'],
  ['.song-playlist-card,.playlist-choice','Playlist / track','Sélectionne une playlist ou un morceau. Rouvre-le pour modifier ses sections.'],
  ['#workspacePresetBar summary,#workspacePresetBar select,#workspacePresetBar input,#workspacePresetBar button','Presets','Charge une démonstration ou enregistre tes propres réglages pour les retrouver dans ce module.'],
  ['#playBtn,.sequence-preview-play','Lecture','Démarre ou arrête la lecture. Les petits boutons de lecture permettent d’écouter un bloc ou un preset.'],
  ['#workspaceTimer,#trainTimer','Chronomètre','Affiche le temps écoulé pendant ta session de travail.'],
  ['#experienceToggle','Essential / Pro','Essential simplifie le métronome ; Pro donne accès à l’ensemble des modules et réglages.'],
  ['#fullscreenBtn','Plein écran','Affiche l’instrument en plein écran pour une meilleure lisibilité.'],
  ['#index2SettingsBtn','Paramètres','Accède aux thèmes, langues et autres réglages de l’application.'],
  ['#directAccountBtn','Compte','Gère la connexion et les sauvegardes de ton compte.'],
  ['[data-workspace="metronome"]','Métronome','Travaille ta pulsation, les subdivisions et les accents sur une mesure.'],
  ['[data-workspace="polyrhythm"]','Polyrythmie','Superpose plusieurs voix qui partagent un même cycle pour travailler des rapports de pulsations différents.'],
  ['[data-workspace="training"]','Entraînement','Fais évoluer ton tempo progressivement ou par paliers, sans interrompre l’exercice.'],
  ['[data-workspace="sequence"]','Séquenceur','Enchaîne plusieurs mesures aux signatures, tempos et rythmes indépendants.'],
  ['[data-workspace="multi"]','Multipiste','Superpose plusieurs pistes rythmiques, chacune avec ses propres paramètres.'],
  ['[data-workspace="tracks"]','Track','Construis un morceau à partir de sections, avec décompte, guide vocal et export.']
 ];
 let active=false,target=null,originalTitle=null,previousDescription=null,showTimer=0,touchTarget=null;
 const hide=()=>{
  clearTimeout(showTimer);showTimer=0;
  if(target){
   if(originalTitle!==null&&!target.hasAttribute('title'))target.setAttribute('title',originalTitle);
   if(previousDescription===null)target.removeAttribute('aria-describedby');else target.setAttribute('aria-describedby',previousDescription);
  }
  target=null;originalTitle=null;previousDescription=null;
  if(tip.matches(':popover-open'))tip.hidePopover();tip.hidden=true;
 };
 function resolve(element){
  if(!(element instanceof Element)||element.closest('#renaxGuideTooltip,.numbox-menu'))return null;
  const control=element.closest('button,input,select,summary,[role="button"],#bpmDisplay,.poly-dot,.subdivision-dot,#workspaceTimer,#trainTimer,.measure-card,.song-block-header,.song-playlist-card,.playlist-choice');
  const titled=element.closest('[title]');
  if(!active)return titled&&titled.getAttribute('title')?.trim()?{element:titled,label:titled.getAttribute('title'),detail:''}:null;
  if(!control&&!titled)return null;
  const el=control||titled;
  const native=el.matches('.numbox-button')?el.closest('.numbox-custom')?.querySelector('select'):el;
  const topic=topics.find(([sel])=>el.matches(sel)||native?.matches(sel));
  if(topic)return {element:el,label:topic[1],detail:topic[2]};
  const label=el.getAttribute('aria-label')||native?.getAttribute('aria-label')||el.getAttribute('title')||el.textContent?.trim();
  return label&&label.length<100?{element:el,label,detail:el.getAttribute('title')&&el.getAttribute('title')!==label?el.getAttribute('title'):''}:null;
 }
 function position(){
  if(!target||!target.isConnected){hide();return;}
  const r=target.getBoundingClientRect(),width=tip.offsetWidth,height=tip.offsetHeight,margin=10;
  if(!r.width||!r.height||r.bottom<0||r.top>innerHeight){hide();return;}
  const x=Math.max(margin,Math.min(innerWidth-width-margin,r.left+(r.width-width)/2));
  let y=r.bottom+8;if(y+height>innerHeight-margin)y=r.top-height-8;
  tip.style.setProperty('--guide-x',x+'px');tip.style.setProperty('--guide-y',Math.max(margin,Math.min(innerHeight-height-margin,y))+'px');
 }
 function show(info,delay=0){
  if(!info||info.element===target)return;
  hide();target=info.element;originalTitle=target.getAttribute('title');previousDescription=target.getAttribute('aria-describedby');
  if(originalTitle!==null)target.removeAttribute('title');
  heading.textContent=info.label;description.textContent=info.detail;description.hidden=!info.detail;
  const reveal=()=>{
   if(!target||!target.isConnected)return hide();
   const ids=[previousDescription,tip.id].filter(Boolean).join(' ');target.setAttribute('aria-describedby',ids);
   tip.hidden=false;if(typeof tip.showPopover==='function')tip.showPopover();position();
  };
  if(delay)showTimer=setTimeout(reveal,delay);else reveal();
 }
 function setActive(value){
  active=value;hide();touchTarget=null;
  button.setAttribute('aria-pressed',String(value));button.setAttribute('aria-label',value?'Désactiver le guide interactif':'Activer le guide interactif');
  button.title=value?'Guide activé':'Guide interactif';
  if(value)show({element:button,label:'Guide interactif activé',detail:matchMedia('(hover: none)').matches?'Touche une commande pour afficher son aide. Désactive le guide pour reprendre les réglages.':'Survole une commande ou place le focus dessus pour découvrir son rôle. Clique sur i pour quitter.'});
 }
 button.addEventListener('click',()=>setActive(!active));
 document.addEventListener('pointerover',event=>{if(event.pointerType==='touch')return;const info=resolve(event.target);if(info)show(info,active?160:450);else hide();});
 document.addEventListener('pointerout',event=>{if(event.pointerType==='touch'||!target)return;if(!target.contains(event.relatedTarget))hide();});
 document.addEventListener('focusin',event=>{const info=resolve(event.target);if(info&&(active||event.target.matches(':focus-visible')))show(info);});
 document.addEventListener('focusout',event=>{if(target&&!target.contains(event.relatedTarget))hide();});
 document.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='touch'){hide();return;}
  if(!active||button.contains(event.target)){hide();return;}
  const info=resolve(event.target);touchTarget=info?.element||null;
  if(info){event.preventDefault();event.stopImmediatePropagation();show(info);}
 },true);
 document.addEventListener('click',event=>{
  if(active&&touchTarget&&touchTarget.contains(event.target)&&event.detail!==0){event.preventDefault();event.stopImmediatePropagation();touchTarget=null;}
 },true);
 document.addEventListener('pointercancel',()=>{touchTarget=null;hide();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'){hide();touchTarget=null;}},true);
 document.addEventListener('scroll',hide,true);
 addEventListener('resize',hide);addEventListener('blur',hide);document.addEventListener('fullscreenchange',hide);
 // Preserve top-layer hit testing: never leave a tooltip over a newly opened menu.
 document.addEventListener('toggle',event=>{if(event.target!==tip)hide();},true);
 new MutationObserver(hide).observe(document.body,{attributes:true,attributeFilter:['data-workspace','data-mobile-pane']});
})();
