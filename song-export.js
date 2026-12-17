/* Isolated MP3 export. The live scheduler, library and sound banks are untouched. */
(() => {
  'use strict';
  const RATE=48000, TARGET=Math.pow(10,-1.15/20);
  const clone=value=>JSON.parse(JSON.stringify(value));
  const filename=name=>(name.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'Morceau')+'.mp3';
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  let voiceTicksPromise=null;
  async function prepareVoiceTicks(){
    if(window.RENAX_MP3_VOICE_TICKS)return;
    if(voiceTicksPromise)return voiceTicksPromise;
    voiceTicksPromise=(async()=>{
      const ticks={};
      for(let state=1;state<=3;state++)for(const first of [false,true]){
        const context=new OfflineAudioContext(1,Math.ceil(.052*RATE),RATE),oscillator=context.createOscillator(),gain=context.createGain();
        const frequency=state===3?1450:state===2?1100:820,volume=(state===3?.64:state===2?.48:.36)*(first?1.08:1);
        oscillator.type='triangle';oscillator.frequency.setValueAtTime(frequency,0);oscillator.frequency.exponentialRampToValueAtTime(frequency*.78,.018);
        gain.gain.setValueAtTime(0,0);gain.gain.linearRampToValueAtTime(volume,.001);gain.gain.exponentialRampToValueAtTime(.0001,.032);
        oscillator.connect(gain);gain.connect(context.destination);oscillator.start(0);oscillator.stop(.052);
        ticks[state+':'+(first?1:0)]=await context.startRendering();
      }
      window.RENAX_MP3_VOICE_TICKS=ticks;
    })().catch(error=>{voiceTicksPromise=null;throw error;});
    return voiceTicksPromise;
  }
  // Android browsers cannot reliably use the File System Access save picker.
  // A real, user-tappable Blob download link also works when the picker is absent.
  const isMobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const canPickFile=typeof window.showSaveFilePicker==='function'&&!isMobile;
  async function renderPCM(song,bank,volume,amorcePlan=null,onChunk=null) {
    await window.RENAX_CUSTOM_SAMPLES?.ready;
    song=RENAX_SONGS.finiteExport(song);
    RENAX_SONGS.validateLibrary({version:1,profiles:[{id:'export',name:'Export',songs:[song]}]});
    if(!SOUND_BANKS[bank]||!Number.isFinite(volume)||volume<0||volume>1)throw Error('Réglages audio incorrects.');
    if(song.amorce){amorcePlan=amorcePlan||await RENAX_AMORCE.prepare(song);song={...song,sections:amorcePlan.sections};await prepareAllVoiceAudio();}
    else song={...song,sections:RENAX_SONGS.playbackSections(song)};
    const voice=!!SOUND_BANKS[bank].isVoice;
    if(voice){await prepareAllVoiceAudio();await prepareVoiceTicks();}
    else {
      // Load the same CC0 one-shots as the live scheduler BEFORE swapping to
      // OfflineAudioContext; keep the original synth fallback if offline.
      try { await ensureInstrumentBankReady(bank); }
      catch(error) { console.warn('Instrument sample export fallback:', error); }
      if(allVoiceAudioPromise)await allVoiceAudioPromise;
    }
    if(audioCtx)await audioCtx.close();
    let duration=0;const sections=[];
    for(const section of song.sections){
      const m=section.measure,sectionDuration=RENAX_SONG_TEMPO.duration(section),barDuration=sectionDuration/section.count;
      sections.push({label:section.label,count:section.count,start:duration,barDuration,tempo:m.tempo,numerator:m.numerator,denominator:m.denominator});
      duration+=sectionDuration;
    }
    const lead=voice||amorcePlan?VOICE_MAX_ATTACK_SECONDS:0;
    // Oscillator tails are allowed to finish, just as in finite live playback.
    const tail=voice?0:(SOUND_BANKS[bank].tail??(bank==='cloche'?.44:bank==='clic808'?.22:bank==='claves'?.075:bank==='beep'?.075:.055));
    const length=Math.ceil((lead+duration+tail)*RATE);
    if(!Number.isSafeInteger(length)||length>2147483647)throw Error('Morceau trop long pour le rendu audio de ce navigateur.');
    const streamed=typeof onChunk==='function',chunked=streamed||(duration>=120&&!voice&&!amorcePlan);
    if(!chunked)audioCtx=new OfflineAudioContext(1,length,RATE);
    currentBank=bank;masterVolume=volume;
    // Personal samples are decoded per context; never export silent fallback audio.
    if(!chunked&&window.RENAX_CUSTOM_SAMPLES?.isLocalBank(bank))await ensureInstrumentBankReady(bank);
    if(amorcePlan&&!chunked)RENAX_AMORCE.begin(audioCtx,lead,amorcePlan);
    let time=lead,events=0,steps=0;
    function* grid(){
      for(const section of song.sections){
        const m=section.measure,group=voice&&m.denominator>=16?m.denominator/4:1;
        for(let bar=0;bar<section.count;bar++)for(let beat=0;beat<m.numerator;beat++){
          const beatDuration=RENAX_SONG_TEMPO.stepDuration(section,bar,beat,0,1),subdivisions=m.beatSubdivisions[beat];
          for(let sub=0;sub<subdivisions;sub++){
            const state=m.beatStates[beat][sub],first=beat===0&&sub===0;
            const event={time,state,first,countIn:!!m.countIn,beat,sub,context:{mode:'metronome',isMainBeat:sub===0,isOtherStrongBeat:isOtherStrongBeat(m,beat,sub),beatNumber:beat%group===0?Math.floor(beat/group)+1:0,subIndex:sub,beatDurationSec:beatDuration*group}};
            time+=RENAX_SONG_TEMPO.stepDuration(section,bar,beat,sub,subdivisions);steps++;if(state)events++;yield event;
          }
        }
      }
    }
    function playEvent(event,origin=0){
      const at=event.time-origin;
      if(!RENAX_AMORCE.step(at,event.state,event.first,event.sub,event.beat)&&event.state){
        if(event.countIn)playCountIn(at,event.first);else playClick(event.state,at,event.first,event.context);
      }
    }
    if(chunked){
      // Re-render only events in the preceding natural decay and the following
      // voice pre-roll. No complete event plan or PCM allocation for long exports.
      const pcm=streamed?null:new Float32Array(length),block=10*RATE;
      const voiceTail=voice||amorcePlan?Math.max(1,...Object.values(VOICE_METRONOME_BUFFERS).flatMap(group=>Object.values(group).map(buffer=>buffer.duration))):0;
      const overlap=Math.ceil(Math.max(tail,voiceTail,.1)+1)*RATE,preRoll=Math.ceil((voice||amorcePlan?Math.max(VOICE_MAX_ATTACK_SECONDS,RENAX_AMORCE.maxAttackSeconds):0)*RATE);
      const cursor=grid();let next=cursor.next(),planned=[];
      for(let offset=0;offset<length;offset+=block){
        const frames=Math.min(block,length-offset),origin=Math.max(0,offset-overlap),end=offset+frames,originSec=origin/RATE;
        audioCtx=new OfflineAudioContext(1,end-origin,RATE);
        if(window.RENAX_CUSTOM_SAMPLES?.isLocalBank(bank))await ensureInstrumentBankReady(bank);
        if(amorcePlan){const announcements=amorcePlan.announcements.filter(a=>lead+a.start<end/RATE&&lead+Math.max(a.end,a.blockStart)>originSec);RENAX_AMORCE.begin(audioCtx,lead-originSec,{...amorcePlan,announcements});}
        planned=planned.filter(event=>event.time*RATE>=origin);
        while(!next.done&&next.value.time*RATE<end+preRoll){
          if(next.value.state&&next.value.time*RATE>=origin)planned.push(next.value);
          if(steps%4096===0)await pause();next=cursor.next();
        }
        for(const event of planned)playEvent(event,originSec);
        if(voice)for(const source of scheduledVoiceSources)source.stop(Math.max(0,lead+duration-originSec));
        const rendered=await audioCtx.startRendering(),chunk=rendered.getChannelData(0).subarray(offset-origin);
        scheduledVoiceSources.clear();if(amorcePlan)RENAX_AMORCE.stop();
        if(streamed)await onChunk(chunk.slice());else pcm.set(chunk,offset);
        await pause();
      }
      // Last silent/rounding-only positions still belong to the score.
      while(!next.done){if(steps%4096===0)await pause();next=cursor.next();}
      return {pcm,rate:RATE,score:{name:song.name,duration,lead,tail,events,steps,sections}};
    }
    for(const event of grid()){playEvent(event);if(steps%4096===0)await pause();}
    if(voice)for(const source of scheduledVoiceSources)source.stop(lead+duration);
    const buffer=await audioCtx.startRendering();
    return {pcm:buffer.getChannelData(0),rate:RATE,score:{name:song.name,duration,lead,tail,events,steps,sections}};
  }
  if(new URLSearchParams(location.search).has('mp3-render')){
    window.RENAX_MP3_RENDER={renderPCM};return;
  }
  function workerClient(){
    const worker=new Worker(new URL('mp3-export-worker.js?v=20261216-streaming1',document.baseURI));
    let busy=false;
    return {close:()=>worker.terminate(),call:(message,transfer=[])=>new Promise((resolve,reject)=>{
      if(busy){reject(Error('Analyse audio déjà en cours.'));return;}busy=true;
      worker.onmessage=e=>{busy=false;e.data.error?reject(Error(e.data.error)):resolve(e.data);};
      worker.onerror=e=>{busy=false;reject(Error(e.message||'Encodeur MP3 indisponible.'));};
      worker.postMessage(message,transfer);
    })};
  }
  async function isolatedRender(song,bank,volume,onChunk=null){
    const prepared=song.amorce?await RENAX_AMORCE.prepare(song):null;
    const frame=document.createElement('iframe');frame.hidden=true;frame.title='Rendu MP3';
    const url=new URL(location.href);url.searchParams.set('mp3-render','1');frame.src=url.href;
    try{
      await new Promise((resolve,reject)=>{frame.onload=resolve;frame.onerror=()=>reject(Error('Rendu audio indisponible.'));document.body.append(frame);});
      if(!frame.contentWindow.RENAX_MP3_RENDER)throw Error('Module de rendu audio indisponible.');
      return await frame.contentWindow.RENAX_MP3_RENDER.renderPCM(song,bank,volume,prepared,onChunk);
    }finally{frame.remove();}
  }
  async function temporaryPCM(){
    const prefix='renax-mp3-temporary-',name=prefix+Date.now()+'-'+crypto.randomUUID();
    // Recover temporary files orphaned by a previous crash, not active exports.
    if(typeof indexedDB.databases==='function')try{for(const entry of await indexedDB.databases())if(entry.name?.startsWith(prefix)&&Date.now()-Number(entry.name.slice(prefix.length).split('-')[0])>86400000)indexedDB.deleteDatabase(entry.name);}catch{}
    const db=await new Promise((resolve,reject)=>{const request=indexedDB.open(name,1);request.onupgradeneeded=()=>request.result.createObjectStore('pcm');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    function request(mode,key,value){return new Promise((resolve,reject)=>{const tx=db.transaction('pcm',mode),store=tx.objectStore('pcm'),op=mode==='readwrite'?store.put(value,key):store.get(key);let result;op.onsuccess=()=>{result=op.result;};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Stockage temporaire interrompu.'));});}
    return {put:(key,value)=>request('readwrite',key,value),get:key=>request('readonly',key),close:()=>{db.close();indexedDB.deleteDatabase(name);}};
  }
  async function exportStreamed(song,bank,volume,progress,level){
    const spool=await temporaryPCM();let client;
    try{
      client=workerClient();await client.call({op:'streamAnalyzeStart'});let chunks=0,framesDone=0;
      const rendered=await isolatedRender(clone(song),bank,volume,async pcm=>{
        framesDone+=pcm.length;await spool.put(chunks++,pcm);await client.call({op:'streamAnalyze',pcm},[pcm.buffer]);
        progress('Rendu et analyse du morceau : '+Math.round(framesDone/RATE)+' s…');
      });
      const sourcePeak=(await client.call({op:'streamAnalyze',pcm:new Float32Array(0),final:true})).peak;
      progress('Gain global et limiteur…');
      const settings=await client.call({op:'streamLimitStart',rate:RATE,level,peak:sourcePeak});let limitedPeak=0,minGain=1;
      for(let i=0;i<chunks;i++){
        const pcm=await spool.get(i),limited=await client.call({op:'streamLimit',pcm,final:i===chunks-1},[pcm.buffer]);
        await spool.put(i,limited.pcm);limitedPeak=limited.peak;minGain=limited.minGain;
      }
      const firstScale=limitedPeak>TARGET?TARGET/limitedPeak:1,scales=[firstScale];
      const report={level:level==='boost'?'boost':'original',boostDb:settings.boostDb,sourceTruePeak:sourcePeak,gainDb:20*Math.log10(settings.gain),limiterMinGain:minGain,preEncodingTruePeak:Math.min(limitedPeak,TARGET)};
      for(let attempt=0;attempt<5;attempt++){
        progress('Encodage MP3 et vérification du niveau…');
        const start=await client.call({op:'streamEncodeStart',rate:RATE,scales});let parts=[],decoded=null;
        for(let i=0;i<chunks;i++){
          const pcm=await spool.get(i),result=await client.call({op:'streamEncode',pcm,final:i===chunks-1},[pcm.buffer]);
          if(result.bytes.length)parts.push(result.bytes);if(result.decoded)decoded=result.decoded;
        }
        const blob=new Blob(parts,{type:'audio/mpeg'});parts=[];
        if(!start.streamVerification){
          // Older engines lack incremental MP3 decoding. The PCM and limiter
          // still use bounded storage; retain the exact approved verification.
          const decoder=new OfflineAudioContext(1,1,RATE),audio=await decoder.decodeAudioData(await blob.arrayBuffer()),pcm=audio.getChannelData(0);
          decoded={duration:audio.duration,peak:(await client.call({op:'peak',pcm},[pcm.buffer])).peak};
        }
        if(!decoded)throw Error('Vérification du niveau MP3 indisponible.');
        if(decoded.peak<=TARGET)return {blob,report:{...report,decodedTruePeak:decoded.peak,decodedDuration:decoded.duration,score:rendered.score,bank,volume,bitrateKbps:320,rate:RATE}};
        if(attempt===4)throw Error('Le niveau du MP3 ne peut pas être validé. Aucun fichier écrit.');
        const correction=TARGET/decoded.peak*.995;scales.push(correction);report.gainDb+=20*Math.log10(correction);report.preEncodingTruePeak*=correction;
      }
    }finally{client?.close();spool.close();}
  }
  async function exportSong(song,bank,volume,progress=()=>{},level='original'){
    song=RENAX_SONGS.finiteExport(song);
    progress('Rendu du morceau complet…');
    const duration=RENAX_SONGS.playbackSections(song).reduce((sum,section)=>sum+RENAX_SONG_TEMPO.duration(section),0);
    if(duration>=120)return exportStreamed(song,bank,volume,progress,level);
    const rendered=await isolatedRender(clone(song),bank,volume),client=workerClient();
    try{
      progress('Gain global, limiteur et encodage MP3…');
      let result=await client.call({op:'prepare',pcm:rendered.pcm,rate:rendered.rate,level},[rendered.pcm.buffer]);
      let decodedPeak=0,decodedDuration=0;
      for(let attempt=0;attempt<5;attempt++){
        progress('Vérification du niveau du MP3…');
        const decoder=new OfflineAudioContext(1,1,RATE);
        const decoded=await decoder.decodeAudioData(result.bytes.buffer.slice(0));
        decodedDuration=decoded.duration;
        const pcm=decoded.getChannelData(0);
        decodedPeak=(await client.call({op:'peak',pcm},[pcm.buffer])).peak;
        if(decodedPeak<=TARGET)break;
        if(attempt===4)throw Error('Le niveau du MP3 ne peut pas être validé. Aucun fichier écrit.');
        result=await client.call({op:'encode',correction:TARGET/decodedPeak*.995});
      }
      return {blob:new Blob([result.bytes],{type:'audio/mpeg'}),report:{...result.report,decodedTruePeak:decodedPeak,decodedDuration,score:rendered.score,bank,volume,bitrateKbps:320,rate:RATE}};
    }finally{client.close();}
  }
  function playlistSongs(){const library=RENAX_SONGS.library;return library.profiles.find(p=>p.id===library.activeProfile)?.songs||[];}
  let dialog=null;
  function openExport(songId=null){
    if(dialog){dialog.showModal();return;}
    dialog=document.createElement('dialog');dialog.id='mp3ExportDialog';
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    const title=document.createElement('h2');title.textContent='EXPORTER';
    const formatLabel=document.createElement('label');formatLabel.htmlFor='songExportFormat';formatLabel.textContent='Format';
    const format=document.createElement('select');format.id='songExportFormat';
    for(const [value,text] of [['mp3','MP3 — audio'],['midi','MIDI — notes et tempo']]){const option=document.createElement('option');option.value=value;option.textContent=text;format.append(option);}
    const midiNote=document.createElement('p');midiNote.textContent='MIDI : clics sur le canal 10, note 37, trois vélocités pour les accents. Le son est choisi dans ton logiciel musical.';midiNote.hidden=true;
    format.onchange=()=>{midiNote.hidden=format.value!=='midi';credit.hidden=format.value==='midi';levelGroup.hidden=format.value==='midi';clearDownload();status.textContent='';};
    const label=document.createElement('label');label.htmlFor='mp3ExportSong';label.textContent='Morceau de la playlist';
    const select=document.createElement('select');select.id='mp3ExportSong';select.dataset.noTranslate='';
    for(const song of playlistSongs()){const option=document.createElement('option');option.value=song.id;option.textContent=song.name;select.append(option);}
    if(songId)select.value=songId;
    select.onchange=()=>{clearDownload();status.textContent='';syncContinuous();};
    const levelLabel=document.createElement('label');levelLabel.htmlFor='mp3ExportLevel';levelLabel.textContent='Volume du fichier';
    const levelSelect=document.createElement('select');levelSelect.id='mp3ExportLevel';
    for(const [value,text] of [['boost','Renforcé'],['original','Dynamique d’origine']]){const option=document.createElement('option');option.value=value;option.textContent=text;levelSelect.append(option);}
    const levelGroup=document.createElement('div');levelGroup.className='mp3-export-level';levelGroup.append(levelLabel,levelSelect);
    levelSelect.onchange=()=>{clearDownload();status.textContent='';};
    const continuousGroup=document.createElement('fieldset');continuousGroup.id='songExportContinuous';
    const continuousTitle=document.createElement('legend');continuousTitle.textContent='Clic continu';
    const policy=document.createElement('select');policy.id='songExportContinuousPolicy';policy.setAttribute('aria-label','Exporter le clic continu');
    for(const [value,text]of [['','Choisir…'],['ignore','Ignorer les sections en clic continu'],['duration','Définir une durée finie']]){const option=document.createElement('option');option.value=value;option.textContent=text;policy.append(option);}
    const durationLabel=document.createElement('label');durationLabel.textContent='Mesures par section en clic continu';
    const duration=document.createElement('input');duration.id='songExportContinuousBars';duration.type='number';duration.min='1';duration.max='1000000';duration.step='1';duration.value='4';durationLabel.append(duration);
    continuousGroup.append(continuousTitle,policy,durationLabel);
    function syncContinuous(){const song=playlistSongs().find(s=>s.id===select.value);if(song&&RENAX_SONGS.hasContinuous(song)){if(!dialog.contains(continuousGroup))formatLabel.before(continuousGroup);}else continuousGroup.remove();durationLabel.hidden=policy.value!=='duration';}
    policy.onchange=()=>{clearDownload();status.textContent='';syncContinuous();};duration.oninput=()=>{clearDownload();status.textContent='';};
    const actions=document.createElement('div');actions.className='mp3-actions';
    const save=document.createElement('button');save.id='mp3ExportSave';save.className='btn';save.textContent=canPickFile?'Choisir l’emplacement et exporter':'Préparer le téléchargement';save.type='button';
    const close=document.createElement('button');close.className='btn';close.textContent='Fermer';close.type='button';close.onclick=()=>dialog.close();
    const status=document.createElement('p');status.id='mp3ExportStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const downloadLink=document.createElement('a');downloadLink.id='mp3ExportDownload';
    downloadLink.hidden=true;downloadLink.textContent='Télécharger le fichier';
    let downloadUrl=null;
    function clearDownload(){
      downloadLink.hidden=true;downloadLink.removeAttribute('href');
      if(downloadUrl){URL.revokeObjectURL(downloadUrl);downloadUrl=null;}
    }
    function offerDownload(blob,name){
      clearDownload();
      downloadUrl=URL.createObjectURL(blob);
      downloadLink.href=downloadUrl;
      downloadLink.download=name;
      downloadLink.textContent='Télécharger '+name;
      downloadLink.hidden=false;
    }
    const credit=document.createElement('div');credit.className='mp3-credit';credit.append('MP3 : ');
    for(const [text,href] of [['LAME','https://lame.sourceforge.net/'],['lamejs','https://github.com/zhuker/lamejs']]){const a=document.createElement('a');a.textContent=text;a.href=href;a.target='_blank';a.rel='noopener';credit.append(a,' ');}
    const songs=playlistSongs();save.disabled=!songs.length;
    if(!songs.length)status.textContent='La playlist ne contient aucun morceau.';
    else if(!canPickFile)status.textContent='Le fichier sera proposé au téléchargement après sa préparation.';
    let busy=false,closeTimer=null;
    save.onclick=async()=>{
      if(closeTimer){clearTimeout(closeTimer);closeTimer=null;}
      const song=playlistSongs().find(s=>s.id===select.value);if(!song||busy)return;
      clearDownload();
      let snapshot;try{snapshot=RENAX_SONGS.finiteExport(song,policy.value,Number(duration.value));}catch(error){status.textContent=error.message;return;}
      const bank=currentBank,volume=masterVolume;
      const midi=format.value==='midi',level=levelSelect.value;
      const suggestedName=midi?filename(song.name).replace(/\.mp3$/,'.mid'):filename(song.name);
      busy=true;policy.disabled=true;duration.disabled=true;select.disabled=true;format.disabled=true;levelSelect.disabled=true;save.disabled=true;close.disabled=true;
      try{
        let handle=null,pickerError=null;
        // Ask for the destination immediately on PC while the click is still a user gesture.
        // On mobile, skip this unsupported API and generate a downloadable Blob instead.
        if(canPickFile){
          try{
            handle=await window.showSaveFilePicker({
              id:midi?'renax-midi':'renax-mp3',startIn:'music',
              suggestedName,
              types:[midi?{description:'Fichier MIDI',accept:{'audio/midi':['.mid']}}:{description:'Audio MP3',accept:{'audio/mpeg':['.mp3']}}],
              excludeAcceptAllOption:true
            });
          }catch(error){
            if(error.name==='AbortError')throw error; // Explicit cancellation: do not generate.
            pickerError=error;console.warn('[RENAX export] Sélecteur de fichiers indisponible :',error);
          }
        }
        status.textContent=midi?'Création du MIDI…':'Rendu du morceau…';
        const result=midi?RENAX_MIDI_EXPORT.exportSong(snapshot):await exportSong(snapshot,bank,volume,message=>status.textContent=message,level);
        if(handle){
          try{
            const writable=await handle.createWritable();
            try{await writable.write(result.blob);await writable.close();}
            catch(error){await writable.abort().catch(()=>{});throw error;}
          }catch(error){
            pickerError=error;handle=null;
            console.warn('[RENAX export] Enregistrement par sélecteur impossible :',error);
          }
        }
        if(handle){
          status.textContent=(midi?'MIDI':'MP3')+' enregistré : '+handle.name;
          if(!midi)closeTimer=setTimeout(()=>{if(dialog?.open&&!busy)dialog.close();},5000);
        }else{
          // A visible, native anchor preserves a NEW user gesture after a lengthy
          // MP3 render; programmatic clicks after awaits can be blocked on Android.
          offerDownload(result.blob,suggestedName);
          status.textContent=pickerError
            ?'Enregistrement direct indisponible. Appuie sur le lien Télécharger ci-dessous.'
            :'Fichier prêt. Appuie sur Télécharger ci-dessous pour l’enregistrer.';
        }
      }catch(error){
        status.textContent=error.name==='AbortError'?'Export annulé.':(error.message||'Échec de l’export.');
      }finally{
        busy=false;policy.disabled=false;duration.disabled=false;select.disabled=false;format.disabled=false;levelSelect.disabled=false;save.disabled=false;close.disabled=false;
      }
    };
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dialog.addEventListener('close',()=>{if(closeTimer)clearTimeout(closeTimer);clearDownload();dialog.remove();dialog=null;});
    actions.append(save,close);dialog.append(title,label,select,continuousGroup,formatLabel,format,levelGroup,midiNote,actions,status,downloadLink,credit);syncContinuous();document.body.append(dialog);dialog.showModal();
  }
  function install(){
    const pane=document.getElementById('songPane');if(!pane||pane.hidden||document.getElementById('mp3ExportOpen'))return;
    const playlistManager=pane.querySelector('.playlist-manager');
    const detail=RENAX_SONGS.navigation.view==='detail';
    if(!detail&&(!playlistManager||playlistManager.hidden))return;
    const actions=pane.querySelector('.song-actions');if(!actions)return;
    const button=document.createElement('button');button.id='mp3ExportOpen';button.className='btn';button.type='button';button.textContent='Export';button.onclick=()=>openExport(detail?RENAX_SONGS.navigation.song:null);
    if(detail){
      const addSection=[...pane.querySelectorAll('button')].find(b=>b.textContent==='+ Ajouter une section');
      if(!addSection)return;
      button.className=addSection.className;
      // The shared track-add-section class follows the panel width live.
      // A one-time pixel measurement clips Export when the desktop splitter moves.
      button.style.display='flex';button.style.marginTop='6px';
      addSection.after(button);
    }else actions.append(button);
  }
  const observer=new MutationObserver(install);observer.observe(document.getElementById('songsRoot'),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});install();
  window.RENAX_MP3_EXPORT={exportSong,filename,isolatedRender,workerClient};
})();
